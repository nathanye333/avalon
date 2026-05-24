import {
  ERROR_CODES,
  type AssassinGuessInput,
  type MissionSubmitInput,
  type ProposalSubmitInput,
  type VoteCastInput,
} from '@avalon/shared';

import { GameError } from '../../game/errors.js';
import type { RoomManager } from '../../rooms/RoomManager.js';
import type { RateLimiter } from '../middleware/rateLimit.js';
import {
  ackErr,
  ensureAuthed,
  safeHandler,
  type S,
} from './common.js';

function getCurrentRoom(socket: S, roomManager: RoomManager) {
  const { playerId } = ensureAuthed(socket);
  const room = roomManager.getRoomForPlayer(playerId);
  if (!room) {
    throw new GameError(ERROR_CODES.ROOM_NOT_FOUND, 'Not in a room.');
  }
  return { playerId, room };
}

export function registerGameHandlers(
  socket: S,
  deps: { roomManager: RoomManager; rateLimiter: RateLimiter }
) {
  const { roomManager, rateLimiter } = deps;

  socket.on('proposal:submit_team', (input: ProposalSubmitInput, ack) => {
    if (!rateLimiter.allow(socket.id, 'proposal:submit_team')) {
      return ack(ackErr(ERROR_CODES.RATE_LIMITED, 'Slow down.'));
    }
    safeHandler(
      socket,
      'proposal:submit_team',
      async () => {
        const { playerId, room } = getCurrentRoom(socket, roomManager);
        await room.applyAction({
          type: 'SUBMIT_TEAM',
          playerId,
          team: input.playerIds,
        });
        return {};
      },
      ack
    );
  });

  socket.on('vote:cast', (input: VoteCastInput, ack) => {
    if (!rateLimiter.allow(socket.id, 'vote:cast')) {
      return ack(ackErr(ERROR_CODES.RATE_LIMITED, 'Slow down.'));
    }
    safeHandler(
      socket,
      'vote:cast',
      async () => {
        const { playerId, room } = getCurrentRoom(socket, roomManager);
        await room.applyAction({
          type: 'CAST_VOTE',
          playerId,
          vote: input.vote,
        });
        return {};
      },
      ack
    );
  });

  socket.on('mission:submit_action', (input: MissionSubmitInput, ack) => {
    if (!rateLimiter.allow(socket.id, 'mission:submit_action')) {
      return ack(ackErr(ERROR_CODES.RATE_LIMITED, 'Slow down.'));
    }
    safeHandler(
      socket,
      'mission:submit_action',
      async () => {
        const { playerId, room } = getCurrentRoom(socket, roomManager);
        await room.applyAction({
          type: 'SUBMIT_MISSION_CARD',
          playerId,
          card: input.card,
        });
        return {};
      },
      ack
    );
  });

  socket.on('assassin:guess_merlin', (input: AssassinGuessInput, ack) => {
    if (!rateLimiter.allow(socket.id, 'assassin:guess_merlin')) {
      return ack(ackErr(ERROR_CODES.RATE_LIMITED, 'Slow down.'));
    }
    safeHandler(
      socket,
      'assassin:guess_merlin',
      async () => {
        const { playerId, room } = getCurrentRoom(socket, roomManager);
        await room.applyAction({
          type: 'GUESS_MERLIN',
          playerId,
          targetId: input.targetPlayerId,
        });
        return {};
      },
      ack
    );
  });
}
