import { describe, expect, it } from 'vitest';
import { Phase, Role, Side, MISSIONS_TO_WIN } from '@avalon/shared';
import {
  BASIC_OPTIONAL_ROLES,
  FULL_OPTIONAL_ROLES,
  approveAll,
  evilPlayerIds,
  fullMission,
  getAssassinId,
  getMerlinId,
  goodPlayerIds,
  rejectAll,
  startGameState,
  step,
  expectError,
} from './helpers.js';
import { reduce } from '../engine.js';
import { publicView, rolePacketFor } from '../view.js';

describe('engine: bootstrap', () => {
  it('cannot dispatch any non-START_GAME action when state is undefined', () => {
    expectError(
      () => reduce(undefined, { type: 'CAST_VOTE', playerId: 'p1', vote: 'APPROVE' }),
      'INVALID_PHASE'
    );
  });

  it('rejects START_GAME with too few players', () => {
    expectError(
      () =>
        reduce(undefined, {
          type: 'START_GAME',
          rngSeed: 'x',
          config: { selectedRoles: [Role.MERLIN, Role.ASSASSIN], publicMissionVotes: false },
          seating: [
            { playerId: 'a', displayName: 'A', isHost: true },
            { playerId: 'b', displayName: 'B', isHost: false },
          ],
        }),
      'INVALID_INPUT'
    );
  });

  it('rejects START_GAME with invalid role config', () => {
    expectError(
      () =>
        reduce(undefined, {
          type: 'START_GAME',
          rngSeed: 'x',
          config: { selectedRoles: [Role.PERCIVAL], publicMissionVotes: false }, // requires Merlin
          seating: Array.from({ length: 5 }, (_, i) => ({
            playerId: `p${i}`,
            displayName: `P${i}`,
            isHost: i === 0,
          })),
        }),
      'INVALID_ROLE_CONFIG'
    );
  });

  it('places the engine into TEAM_PROPOSAL with mission 1 open', () => {
    const s = startGameState(5, BASIC_OPTIONAL_ROLES);
    expect(s.phase).toBe(Phase.TEAM_PROPOSAL);
    expect(s.currentMission).toBe(1);
    expect(s.missions[0]?.proposals.length).toBe(1);
    expect(s.missions[0]?.requiredTeamSize).toBe(2);
  });

  it('produces deterministic role assignments for a given seed', () => {
    const a = startGameState(5, BASIC_OPTIONAL_ROLES, 'seed-1');
    const b = startGameState(5, BASIC_OPTIONAL_ROLES, 'seed-1');
    expect(a.assignments).toEqual(b.assignments);

    const c = startGameState(5, BASIC_OPTIONAL_ROLES, 'seed-2');
    expect(c.assignments).not.toEqual(a.assignments);
  });

  it('produces correct evil count for each player count', () => {
    for (const n of [5, 6, 7, 8, 9, 10] as const) {
      const s = startGameState(n, BASIC_OPTIONAL_ROLES);
      expect(evilPlayerIds(s).length + goodPlayerIds(s).length).toBe(n);
      expect(evilPlayerIds(s).length).toBe(n === 5 || n === 6 ? 2 : n === 10 ? 4 : 3);
    }
  });
});

describe('engine: proposal & vote validation', () => {
  it('only the leader may submit a team', () => {
    const s = startGameState(5, BASIC_OPTIONAL_ROLES);
    const leaderId = s.players[s.currentLeaderSeat]?.id;
    const nonLeader = s.players.find((p) => p.id !== leaderId)!;
    expectError(
      () =>
        reduce(s, {
          type: 'SUBMIT_TEAM',
          playerId: nonLeader.id,
          team: [s.players[0]!.id, s.players[1]!.id],
        }),
      'NOT_LEADER'
    );
  });

  it('rejects wrong team size', () => {
    const s = startGameState(5, BASIC_OPTIONAL_ROLES);
    const leaderId = s.players[s.currentLeaderSeat]!.id;
    expectError(
      () =>
        reduce(s, {
          type: 'SUBMIT_TEAM',
          playerId: leaderId,
          team: [s.players[0]!.id],
        }),
      'INVALID_TEAM'
    );
  });

  it('rejects duplicates in team', () => {
    const s = startGameState(5, BASIC_OPTIONAL_ROLES);
    const leaderId = s.players[s.currentLeaderSeat]!.id;
    expectError(
      () =>
        reduce(s, {
          type: 'SUBMIT_TEAM',
          playerId: leaderId,
          team: [s.players[0]!.id, s.players[0]!.id],
        }),
      'INVALID_TEAM'
    );
  });

  it('cannot vote twice', () => {
    const s0 = startGameState(5, BASIC_OPTIONAL_ROLES);
    const leaderId = s0.players[s0.currentLeaderSeat]!.id;
    const s1 = step(s0, {
      type: 'SUBMIT_TEAM',
      playerId: leaderId,
      team: [s0.players[0]!.id, s0.players[1]!.id],
    });
    const s2 = step(s1, { type: 'CAST_VOTE', playerId: 'p1', vote: 'APPROVE' });
    expectError(
      () => reduce(s2, { type: 'CAST_VOTE', playerId: 'p1', vote: 'REJECT' }),
      'ALREADY_VOTED'
    );
  });

  it('rejects votes outside the TEAM_VOTE phase', () => {
    const s = startGameState(5, BASIC_OPTIONAL_ROLES);
    expectError(
      () => reduce(s, { type: 'CAST_VOTE', playerId: 'p1', vote: 'APPROVE' }),
      'INVALID_PHASE'
    );
  });

  it('hides votes until all in, then reveals', () => {
    const s0 = startGameState(5, BASIC_OPTIONAL_ROLES);
    const leaderId = s0.players[s0.currentLeaderSeat]!.id;
    const team = [s0.players[0]!.id, s0.players[1]!.id];
    let s = step(s0, { type: 'SUBMIT_TEAM', playerId: leaderId, team });
    for (let i = 0; i < 4; i++) {
      s = step(s, { type: 'CAST_VOTE', playerId: s0.players[i]!.id, vote: 'APPROVE' });
      const view = publicView(s);
      const proposal = view.missions[0]!.proposals[0]!;
      expect(proposal.votes).toBeNull();
      expect(proposal.outcome).toBeNull();
    }
    s = step(s, { type: 'CAST_VOTE', playerId: s0.players[4]!.id, vote: 'APPROVE' });
    const view = publicView(s);
    const proposal = view.missions[0]!.proposals[0]!;
    expect(proposal.outcome).toBe('APPROVED');
    expect(Object.keys(proposal.votes!).length).toBe(5);
  });

  it('reveals each vote as cast when publicMissionVotes is enabled', () => {
    const s0 = reduce(undefined, {
      type: 'START_GAME',
      rngSeed: 'test-seed',
      config: { selectedRoles: BASIC_OPTIONAL_ROLES, publicMissionVotes: true },
      seating: Array.from({ length: 5 }, (_, i) => ({
        playerId: `p${i + 1}`,
        displayName: `Player ${i + 1}`,
        isHost: i === 0,
      })),
    }).state;
    const leaderId = s0.players[s0.currentLeaderSeat]!.id;
    const team = [s0.players[0]!.id, s0.players[1]!.id];
    let s = step(s0, { type: 'SUBMIT_TEAM', playerId: leaderId, team });
    s = step(s, { type: 'CAST_VOTE', playerId: s0.players[0]!.id, vote: 'APPROVE' });
    let view = publicView(s);
    expect(view.publicMissionVotes).toBe(true);
    let proposal = view.missions[0]!.proposals[0]!;
    expect(proposal.votes).toEqual({ [s0.players[0]!.id]: 'APPROVE' });
    s = step(s, { type: 'CAST_VOTE', playerId: s0.players[1]!.id, vote: 'REJECT' });
    view = publicView(s);
    proposal = view.missions[0]!.proposals[0]!;
    expect(proposal.votes).toEqual({
      [s0.players[0]!.id]: 'APPROVE',
      [s0.players[1]!.id]: 'REJECT',
    });
  });
});

describe('engine: mission card validation', () => {
  it('rejects FAIL from a Good player', () => {
    const s0 = startGameState(5, BASIC_OPTIONAL_ROLES);
    const leaderId = s0.players[s0.currentLeaderSeat]!.id;
    const goodId = goodPlayerIds(s0)[0]!;
    const s1 = approveAll(s0, [goodId, goodPlayerIds(s0)[1]!]);
    expect(s1.phase).toBe(Phase.MISSION);
    expectError(
      () =>
        reduce(s1, { type: 'SUBMIT_MISSION_CARD', playerId: goodId, card: 'FAIL' }),
      'INVALID_CARD'
    );
    void leaderId;
  });

  it('non-team member cannot submit a card', () => {
    const s0 = startGameState(5, BASIC_OPTIONAL_ROLES);
    const team = [s0.players[0]!.id, s0.players[1]!.id];
    const s1 = approveAll(s0, team);
    const outsider = s0.players[2]!.id;
    expectError(
      () =>
        reduce(s1, { type: 'SUBMIT_MISSION_CARD', playerId: outsider, card: 'SUCCESS' }),
      'UNAUTHORIZED'
    );
  });
});

describe('engine: vote-track exhaustion', () => {
  it('5 rejections in a row on the first mission ends the game with EVIL win', () => {
    let s = startGameState(5, BASIC_OPTIONAL_ROLES);
    for (let i = 0; i < 5; i++) {
      const team = [s.players[0]!.id, s.players[1]!.id];
      s = rejectAll(s, team);
    }
    expect(s.phase).toBe(Phase.GAME_OVER);
    expect(s.winner).toBe(Side.EVIL);
    expect(s.endReason).toBe('FIVE_REJECTIONS');
  });

  it('rejections rotate the leader and increment the proposal round', () => {
    const s0 = startGameState(5, BASIC_OPTIONAL_ROLES);
    const team = [s0.players[0]!.id, s0.players[1]!.id];
    const s1 = rejectAll(s0, team);
    expect(s1.phase).toBe(Phase.TEAM_PROPOSAL);
    const m1 = s1.missions[0]!;
    expect(m1.proposals.length).toBe(2);
    expect(m1.proposals[0]!.outcome).toBe('REJECTED');
    expect(m1.proposals[1]!.roundNumber).toBe(2);
    expect(s1.currentLeaderSeat).toBe((s0.currentLeaderSeat + 1) % 5);
  });
});

describe('engine: full plays', () => {
  it('Good wins by 3 successful missions (no Merlin in play -> no assassin)', () => {
    let s = startGameState(5, []); // no specials
    for (let m = 0; m < 3; m++) {
      const team = [s.players[0]!.id, s.players[1]!.id, s.players[2]!.id].slice(
        0,
        s.missions[s.currentMission - 1]!.requiredTeamSize
      );
      const cards: Record<string, 'SUCCESS' | 'FAIL'> = {};
      for (const id of team) cards[id] = 'SUCCESS';
      s = fullMission(s, team, cards);
    }
    expect(s.phase).toBe(Phase.GAME_OVER);
    expect(s.winner).toBe(Side.GOOD);
    expect(s.endReason).toBe('THREE_MISSIONS_GOOD');
  });

  it('Evil wins by 3 failed missions', () => {
    let s = startGameState(5, BASIC_OPTIONAL_ROLES);
    const evilA = evilPlayerIds(s)[0]!;
    for (let m = 0; m < 3; m++) {
      const required = s.missions[s.currentMission - 1]!.requiredTeamSize;
      const others = s.players
        .map((p) => p.id)
        .filter((id) => id !== evilA)
        .slice(0, required - 1);
      const team = [evilA, ...others];
      const cards: Record<string, 'SUCCESS' | 'FAIL'> = {};
      for (const id of team) cards[id] = id === evilA ? 'FAIL' : 'SUCCESS';
      s = fullMission(s, team, cards);
    }
    expect(s.phase).toBe(Phase.GAME_OVER);
    expect(s.winner).toBe(Side.EVIL);
    expect(s.endReason).toBe('THREE_MISSIONS_EVIL');
  });

  it('Mission 4 with 7 players requires 2 fails', () => {
    let s = startGameState(7, BASIC_OPTIONAL_ROLES);
    // Mission 1: Good (success). Mission 2: Evil (fail). Mission 3: Good (success).
    // Score after mission 3 = 2-1, so mission 4 still happens.
    const playMission = (kind: 'GOOD' | 'EVIL') => {
      const required = s.missions[s.currentMission - 1]!.requiredTeamSize;
      let team: string[];
      let cards: Record<string, 'SUCCESS' | 'FAIL'> = {};
      if (kind === 'GOOD') {
        team = goodPlayerIds(s).slice(0, required);
        for (const id of team) cards[id] = 'SUCCESS';
      } else {
        const evilA = evilPlayerIds(s)[0]!;
        team = [evilA, ...goodPlayerIds(s).slice(0, required - 1)];
        for (const id of team) cards[id] = id === evilA ? 'FAIL' : 'SUCCESS';
      }
      s = fullMission(s, team, cards);
    };
    playMission('GOOD');
    playMission('EVIL');
    playMission('GOOD');
    expect(s.currentMission).toBe(4);
    expect(s.missions[3]!.requiredFailsToFail).toBe(2);

    // One evil on the team, plays FAIL — should still pass with only 1 fail.
    const evilA = evilPlayerIds(s)[0]!;
    const team = [evilA, ...goodPlayerIds(s).slice(0, 3)];
    const cards: Record<string, 'SUCCESS' | 'FAIL'> = {};
    for (const id of team) cards[id] = id === evilA ? 'FAIL' : 'SUCCESS';
    s = fullMission(s, team, cards);
    expect(s.missions[3]!.result).toBe('SUCCESS');
  });

  it('Assassin wins by hitting Merlin', () => {
    let s = startGameState(5, BASIC_OPTIONAL_ROLES);
    // Force 3 Good missions.
    for (let m = 0; m < 3; m++) {
      const required = s.missions[s.currentMission - 1]!.requiredTeamSize;
      const team = goodPlayerIds(s).slice(0, required);
      const cards: Record<string, 'SUCCESS' | 'FAIL'> = {};
      for (const id of team) cards[id] = 'SUCCESS';
      s = fullMission(s, team, cards);
    }
    expect(s.phase).toBe(Phase.ASSASSIN);

    const assassinId = getAssassinId(s)!;
    const merlinId = getMerlinId(s)!;
    s = step(s, {
      type: 'GUESS_MERLIN',
      playerId: assassinId,
      targetId: merlinId,
    });
    expect(s.phase).toBe(Phase.GAME_OVER);
    expect(s.winner).toBe(Side.EVIL);
    expect(s.endReason).toBe('ASSASSIN_HIT');
  });

  it('Assassin missing Merlin gives Good the win', () => {
    let s = startGameState(7, BASIC_OPTIONAL_ROLES);
    for (let m = 0; m < 3; m++) {
      const required = s.missions[s.currentMission - 1]!.requiredTeamSize;
      const team = goodPlayerIds(s).slice(0, required);
      const cards: Record<string, 'SUCCESS' | 'FAIL'> = {};
      for (const id of team) cards[id] = 'SUCCESS';
      s = fullMission(s, team, cards);
    }
    expect(s.phase).toBe(Phase.ASSASSIN);

    const assassinId = getAssassinId(s)!;
    const merlinId = getMerlinId(s)!;
    const wrongTarget = goodPlayerIds(s).find((id) => id !== merlinId)!;
    s = step(s, {
      type: 'GUESS_MERLIN',
      playerId: assassinId,
      targetId: wrongTarget,
    });
    expect(s.phase).toBe(Phase.GAME_OVER);
    expect(s.winner).toBe(Side.GOOD);
    expect(s.endReason).toBe('ASSASSIN_MISS');
  });

  it('targeting an evil player as Assassin is invalid', () => {
    let s = startGameState(5, BASIC_OPTIONAL_ROLES);
    for (let m = 0; m < 3; m++) {
      const required = s.missions[s.currentMission - 1]!.requiredTeamSize;
      const team = goodPlayerIds(s).slice(0, required);
      const cards: Record<string, 'SUCCESS' | 'FAIL'> = {};
      for (const id of team) cards[id] = 'SUCCESS';
      s = fullMission(s, team, cards);
    }
    const assassinId = getAssassinId(s)!;
    const evilOther = evilPlayerIds(s).find((id) => id !== assassinId)!;
    expectError(
      () => reduce(s, { type: 'GUESS_MERLIN', playerId: assassinId, targetId: evilOther }),
      'INVALID_TARGET'
    );
  });

  it('Good wins by 3 missions WITHOUT Merlin in play skips assassin phase', () => {
    let s = startGameState(7, []); // No Merlin & no Assassin: generic fillers only
    for (let m = 0; m < 3; m++) {
      const required = s.missions[s.currentMission - 1]!.requiredTeamSize;
      const team = goodPlayerIds(s).slice(0, required);
      const cards: Record<string, 'SUCCESS' | 'FAIL'> = {};
      for (const id of team) cards[id] = 'SUCCESS';
      s = fullMission(s, team, cards);
    }
    expect(s.phase).toBe(Phase.GAME_OVER);
    expect(s.winner).toBe(Side.GOOD);
    expect(s.endReason).toBe('THREE_MISSIONS_GOOD');
  });
});

describe('view projector', () => {
  it('hides role assignments from the public view', () => {
    const s = startGameState(7, FULL_OPTIONAL_ROLES);
    const view = publicView(s);
    expect((view as unknown as { assignments?: unknown }).assignments).toBeUndefined();
  });

  it('reveals all roles only after GAME_OVER', () => {
    let s = startGameState(5, BASIC_OPTIONAL_ROLES);
    expect(publicView(s).fullReveal).toBeUndefined();

    for (let i = 0; i < 5; i++) {
      const team = [s.players[0]!.id, s.players[1]!.id];
      s = rejectAll(s, team);
    }
    const view = publicView(s);
    expect(view.fullReveal).toBeDefined();
    expect(view.fullReveal!.length).toBe(5);
  });

  it('rolePacketFor produces correct knowledge for Merlin', () => {
    const s = startGameState(7, FULL_OPTIONAL_ROLES);
    const merlinId = getMerlinId(s)!;
    const packet = rolePacketFor(s, merlinId);
    expect(packet.role).toBe(Role.MERLIN);
    expect(packet.side).toBe(Side.GOOD);
    // Merlin sees evil except Mordred.
    const knownIds = new Set(packet.knownPlayers.map((k) => k.playerId));
    for (const evilId of evilPlayerIds(s)) {
      if (s.assignments[evilId] === Role.MORDRED) {
        expect(knownIds.has(evilId)).toBe(false);
      } else {
        expect(knownIds.has(evilId)).toBe(true);
      }
    }
  });
});

describe('engine: connectivity', () => {
  it('PLAYER_DISCONNECT marks player offline without changing phase', () => {
    const s = startGameState(5, BASIC_OPTIONAL_ROLES);
    const phase = s.phase;
    const next = step(s, { type: 'PLAYER_DISCONNECT', playerId: s.players[2]!.id });
    expect(next.phase).toBe(phase);
    expect(next.players.find((p) => p.id === s.players[2]!.id)?.isConnected).toBe(false);
  });

  it('PLAYER_RECONNECT restores online status', () => {
    let s = startGameState(5, BASIC_OPTIONAL_ROLES);
    s = step(s, { type: 'PLAYER_DISCONNECT', playerId: 'p3' });
    s = step(s, { type: 'PLAYER_RECONNECT', playerId: 'p3' });
    expect(s.players.find((p) => p.id === 'p3')?.isConnected).toBe(true);
  });
});

describe('engine: assertion that 3-success-then-assassin fires only when Merlin & Assassin both present', () => {
  it('assassin not in play -> direct GAME_OVER on third success', () => {
    let s = startGameState(7, [Role.MERLIN]); // Merlin but no Assassin
    for (let m = 0; m < MISSIONS_TO_WIN; m++) {
      const required = s.missions[s.currentMission - 1]!.requiredTeamSize;
      const team = goodPlayerIds(s).slice(0, required);
      const cards: Record<string, 'SUCCESS' | 'FAIL'> = {};
      for (const id of team) cards[id] = 'SUCCESS';
      s = fullMission(s, team, cards);
    }
    expect(s.phase).toBe(Phase.GAME_OVER);
    expect(s.winner).toBe(Side.GOOD);
  });
});
