import { describe, expect, it } from 'vitest';
import { Phase, Role, RoomStatus } from '@avalon/shared';
import { GameError } from '../../game/errors.js';
import { NullPersister } from '../../persistence/persister.js';
import { Room } from '../Room.js';
import { CapturingBroadcaster } from './testHelpers.js';
import { rejectAll, startGameState } from '../../game/__tests__/helpers.js';

function roomWithFinishedGame(playerCount = 5) {
  const broadcaster = new CapturingBroadcaster();
  const room = new Room('RPLY1', 'p1', broadcaster, new NullPersister());
  for (let i = 1; i <= playerCount; i++) {
    room.addLobbyMember({ playerId: `p${i}`, displayName: `Player ${i}` });
  }
  return { room, broadcaster };
}

/** Run a minimal game to GAME_OVER via five proposal rejections. */
function endGameQuickly(room: Room) {
  let s = startGameState(5, [Role.MERLIN, Role.ASSASSIN], 'replay-seed');
  for (let i = 0; i < 5; i++) {
    const team = [s.players[0]!.id, s.players[1]!.id];
    s = rejectAll(s, team);
  }
  room.hydrateFromSnapshot(s);
}

describe('Room.replayToLobby', () => {
  it('host can return a completed game to the lobby', () => {
    const { room, broadcaster } = roomWithFinishedGame();
    endGameQuickly(room);
    expect(room.publicRoomState().status).toBe(RoomStatus.COMPLETED);
    expect(room.publicGameState()?.phase).toBe(Phase.GAME_OVER);

    room.replayToLobby('p1');

    expect(room.publicRoomState().status).toBe(RoomStatus.LOBBY);
    expect(room.publicGameState()).toBeUndefined();
    expect(room.publicRoomState().members).toHaveLength(5);
    expect(broadcaster.forRoom('RPLY1', 'game:cleared')).toHaveLength(1);
  });

  it('non-host cannot replay', () => {
    const { room } = roomWithFinishedGame();
    endGameQuickly(room);
    expect(() => room.replayToLobby('p2')).toThrow(GameError);
  });

  it('cannot replay while still in progress', () => {
    const { room } = roomWithFinishedGame();
    let s = startGameState(5, [Role.MERLIN, Role.ASSASSIN]);
    room.hydrateFromSnapshot(s);
    expect(() => room.replayToLobby('p1')).toThrow(GameError);
  });
});

describe('Room.replay then start', () => {
  it('host can start a new game after replay', async () => {
    const { room } = roomWithFinishedGame();
    endGameQuickly(room);
    room.replayToLobby('p1');
    await room.startGame('p1', 'replay-round-2');
    expect(room.publicRoomState().status).toBe(RoomStatus.IN_GAME);
    expect(room.publicGameState()?.phase).toBe(Phase.TEAM_PROPOSAL);
  });
});
