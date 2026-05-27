import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Phase,
  Role,
  type PublicGameState,
} from '@avalon/shared';
import { Room } from '../Room.js';
import { NullPersister } from '../../persistence/persister.js';
import { CapturingBroadcaster } from './testHelpers.js';
import { findAssassinId, findMerlinId } from '../../game/rules.js';
import { goodPlayerIds, evilPlayerIds } from '../../game/__tests__/helpers.js';

function setupLobby(playerCount: number) {
  const broadcaster = new CapturingBroadcaster();
  const persister = new NullPersister();
  const hostId = 'p1';
  const room = new Room('TEST1', hostId, broadcaster, persister);
  room.addLobbyMember({ playerId: 'p1', displayName: 'Player 1' });
  for (let i = 2; i <= playerCount; i++) {
    room.addLobbyMember({ playerId: `p${i}`, displayName: `Player ${i}` });
  }
  // Attach a socket per player.
  for (let i = 1; i <= playerCount; i++) {
    room.attachSocket(`p${i}`, `s${i}`);
  }
  return { room, broadcaster, persister };
}

async function startBasicGame(playerCount: number, rngSeed = 'recon-seed') {
  const { room, broadcaster } = setupLobby(playerCount);
  // Set the basic config (Merlin + Assassin).
  room.setConfig('p1', {
    selectedRoles: [Role.MERLIN, Role.ASSASSIN],
    publicMissionVotes: false,
  });
  await room.startGame('p1', rngSeed);
  return { room, broadcaster };
}

function publicGame(room: Room): PublicGameState {
  const g = room.publicGameState();
  if (!g) throw new Error('No game state');
  return g;
}

describe('reconnection: lobby phase', () => {
  it('socket loss in lobby flips isConnected to false; rejoin restores it', () => {
    const { room, broadcaster } = setupLobby(5);
    broadcaster.clear();
    room.detachSocket('s3');
    expect(room.publicRoomState().members.find((m) => m.id === 'p3')?.isConnected).toBe(false);
    expect(broadcaster.forRoom('TEST1', 'player:disconnected')).toHaveLength(1);

    broadcaster.clear();
    room.attachSocket('p3', 's3-new');
    expect(room.publicRoomState().members.find((m) => m.id === 'p3')?.isConnected).toBe(true);
    expect(broadcaster.forRoom('TEST1', 'player:reconnected')).toHaveLength(1);
    // Resync emits room:state to that player privately.
    expect(broadcaster.forPlayer('p3', 'room:state')).toHaveLength(1);
  });
});

describe('reconnection: TEAM_PROPOSAL', () => {
  it('mid-proposal disconnect leaves engine paused at TEAM_PROPOSAL; reconnect resyncs game state and private role packet', async () => {
    const { room, broadcaster } = await startBasicGame(5);
    expect(publicGame(room).phase).toBe(Phase.TEAM_PROPOSAL);
    const leaderId = publicGame(room).currentLeaderId;
    const otherIds = publicGame(room)
      .players.map((p) => p.id)
      .filter((id) => id !== leaderId);
    const someone = otherIds[0]!;

    broadcaster.clear();
    room.detachSocket(`s${someone.slice(1)}`);
    expect(publicGame(room).phase).toBe(Phase.TEAM_PROPOSAL);
    expect(publicGame(room).players.find((p) => p.id === someone)?.isConnected).toBe(false);
    expect(broadcaster.forRoom('TEST1', 'player:disconnected')).toHaveLength(1);

    broadcaster.clear();
    room.attachSocket(someone, `s${someone.slice(1)}-new`);
    // Phase still TEAM_PROPOSAL.
    expect(publicGame(room).phase).toBe(Phase.TEAM_PROPOSAL);
    // Resync delivers room:state, game:state and game:role_info privately.
    const privates = broadcaster.forPlayer(someone, 'game:state');
    expect(privates.length).toBeGreaterThanOrEqual(1);
    expect(broadcaster.forPlayer(someone, 'game:role_info')).toHaveLength(1);
    expect(broadcaster.forPlayer(someone, 'room:state')).toHaveLength(1);
  });
});

describe('reconnection: TEAM_VOTE with partial votes', () => {
  it('a player who already voted then disconnected has their vote retained', async () => {
    const { room } = await startBasicGame(5);
    const game = publicGame(room);
    const leaderId = game.currentLeaderId;
    const team = game.players.slice(0, 2).map((p) => p.id);
    await room.applyAction({ type: 'SUBMIT_TEAM', playerId: leaderId, team });
    expect(publicGame(room).phase).toBe(Phase.TEAM_VOTE);

    // Two players vote, then one disconnects.
    await room.applyAction({ type: 'CAST_VOTE', playerId: 'p1', vote: 'APPROVE' });
    await room.applyAction({ type: 'CAST_VOTE', playerId: 'p2', vote: 'APPROVE' });
    expect(publicGame(room).votersWhoSubmitted.sort()).toEqual(['p1', 'p2']);

    // Disconnect p2.
    room.detachSocket('s2');
    expect(publicGame(room).votersWhoSubmitted.sort()).toEqual(['p1', 'p2']);

    // Reconnect p2; vote still recorded.
    room.attachSocket('p2', 's2-new');
    expect(publicGame(room).votersWhoSubmitted.sort()).toEqual(['p1', 'p2']);

    // Cannot vote again after reconnect.
    await expect(
      room.applyAction({ type: 'CAST_VOTE', playerId: 'p2', vote: 'REJECT' })
    ).rejects.toThrow();

    // Remaining 3 players vote -> tally happens; phase advances.
    await room.applyAction({ type: 'CAST_VOTE', playerId: 'p3', vote: 'APPROVE' });
    await room.applyAction({ type: 'CAST_VOTE', playerId: 'p4', vote: 'APPROVE' });
    await room.applyAction({ type: 'CAST_VOTE', playerId: 'p5', vote: 'APPROVE' });
    expect(publicGame(room).phase).toBe(Phase.MISSION);
  });
});

describe('reconnection: MISSION with partial cards', () => {
  it('team member disconnect after submitting card preserves their card', async () => {
    const { room } = await startBasicGame(5);
    const game0 = publicGame(room);
    const leaderId = game0.currentLeaderId;
    // Pick a team that's likely entirely good. With basic roles only Merlin
    // is special, so we just pick the leader and another non-leader; we'll
    // gracefully handle if either is evil by playing SUCCESS only.
    const team = [game0.players[0]!.id, game0.players[1]!.id];
    await room.applyAction({ type: 'SUBMIT_TEAM', playerId: leaderId, team });
    // Approve.
    for (const p of game0.players) {
      await room.applyAction({ type: 'CAST_VOTE', playerId: p.id, vote: 'APPROVE' });
    }
    expect(publicGame(room).phase).toBe(Phase.MISSION);

    // First team member submits, then disconnects.
    await room.applyAction({
      type: 'SUBMIT_MISSION_CARD',
      playerId: team[0]!,
      card: 'SUCCESS',
    });
    expect(publicGame(room).missionPlayersWhoSubmitted).toEqual([team[0]]);

    room.detachSocket(`s${team[0]!.slice(1)}`);
    expect(publicGame(room).missionPlayersWhoSubmitted).toEqual([team[0]]);
    expect(publicGame(room).phase).toBe(Phase.MISSION);

    // Reconnect; they cannot submit again.
    room.attachSocket(team[0]!, `s${team[0]!.slice(1)}-new`);
    await expect(
      room.applyAction({
        type: 'SUBMIT_MISSION_CARD',
        playerId: team[0]!,
        card: 'SUCCESS',
      })
    ).rejects.toThrow();

    // Second submits; mission concludes.
    await room.applyAction({
      type: 'SUBMIT_MISSION_CARD',
      playerId: team[1]!,
      card: 'SUCCESS',
    });
    // Phase advances out of MISSION (either MISSION_REVEAL briefly, then on to next phase).
    expect(publicGame(room).phase).not.toBe(Phase.MISSION);
  });
});

describe('reconnection: ASSASSIN', () => {
  it('Assassin disconnect during assassin phase resumes cleanly on reconnect', async () => {
    const { room } = await startBasicGame(5);
    // Force Good wins x3 by always sending good-only teams + SUCCESS cards.
    const engine = room.getEngineState();
    expect(engine).toBeDefined();
    const goods = goodPlayerIds(engine!);
    const evils = evilPlayerIds(engine!);
    expect(evils.length).toBeGreaterThan(0);

    for (let m = 0; m < 3; m++) {
      const game = publicGame(room);
      const required = game.missions[game.currentMission - 1]!.requiredTeamSize;
      const team = goods.slice(0, required);
      const leaderId = game.currentLeaderId;
      // The current leader may not be Good. We loop rejections until the
      // current leader is Good so they can propose their good-only team.
      // Simpler: let *any* leader propose the good team; that's still legal.
      await room.applyAction({ type: 'SUBMIT_TEAM', playerId: leaderId, team });
      for (const p of game.players) {
        await room.applyAction({
          type: 'CAST_VOTE',
          playerId: p.id,
          vote: 'APPROVE',
        });
      }
      const teamCards = publicGame(room);
      const proposalTeam =
        teamCards.missions[teamCards.currentMission - 1]!.proposals[0]!.team!;
      for (const tid of proposalTeam) {
        await room.applyAction({
          type: 'SUBMIT_MISSION_CARD',
          playerId: tid,
          card: 'SUCCESS',
        });
      }
    }
    expect(publicGame(room).phase).toBe(Phase.ASSASSIN);

    const assassinId = findAssassinId(room.getEngineState()!)!;
    const merlinId = findMerlinId(room.getEngineState()!)!;

    // Disconnect the assassin.
    room.detachSocket(`s${assassinId.slice(1)}`);
    expect(publicGame(room).phase).toBe(Phase.ASSASSIN);
    expect(publicGame(room).players.find((p) => p.id === assassinId)?.isConnected).toBe(false);

    // Reconnect.
    room.attachSocket(assassinId, `s${assassinId.slice(1)}-new`);
    expect(publicGame(room).players.find((p) => p.id === assassinId)?.isConnected).toBe(true);

    // Assassin can still strike; game ends.
    await room.applyAction({
      type: 'GUESS_MERLIN',
      playerId: assassinId,
      targetId: merlinId,
    });
    expect(publicGame(room).phase).toBe(Phase.GAME_OVER);
  });
});

describe('multi-tab: dropping one of two sockets keeps player online', () => {
  it('disconnecting one of two sockets does NOT mark the player disconnected', async () => {
    const { room, broadcaster } = await startBasicGame(5);
    broadcaster.clear();
    room.attachSocket('p3', 's3-extra'); // a second tab
    broadcaster.clear();
    room.detachSocket('s3'); // close the original tab; one tab still alive
    expect(publicGame(room).players.find((p) => p.id === 'p3')?.isConnected).toBe(true);
    expect(broadcaster.forRoom('TEST1', 'player:disconnected')).toHaveLength(0);
  });
});

let _broadcaster: CapturingBroadcaster | null = null;
beforeEach(() => {
  _broadcaster = new CapturingBroadcaster();
});
afterEach(() => {
  _broadcaster = null;
});
