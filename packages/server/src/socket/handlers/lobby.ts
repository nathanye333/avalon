import {
  ERROR_CODES,
  type RoomCreateInput,
  type RoomJoinInput,
  type RoomConfigureInput,
} from '@avalon/shared';
import { GameError } from '../../game/errors.js';
import { playerChannel, roomChannel } from '../SocketBroadcaster.js';
import type { RoomManager } from '../../rooms/RoomManager.js';
import type { SessionRepository } from '../../persistence/repositories/sessions.js';
import type { RateLimiter } from '../middleware/rateLimit.js';
import {
  ackErr,
  ensureAuthed,
  safeHandler,
  type S,
} from './common.js';

const MAX_DISPLAY_NAME = 24;

function sanitizeName(raw: string): string {
  const trimmed = raw.trim().slice(0, MAX_DISPLAY_NAME);
  if (trimmed.length === 0) {
    throw new GameError(ERROR_CODES.INVALID_INPUT, 'Display name required.');
  }
  return trimmed;
}

export function registerLobbyHandlers(
  socket: S,
  deps: {
    roomManager: RoomManager;
    sessions: SessionRepository;
    rateLimiter: RateLimiter;
  }
) {
  const { roomManager, sessions, rateLimiter } = deps;

  socket.on('room:create', (input: RoomCreateInput, ack) => {
    if (!rateLimiter.allow(socket.id, 'room:create')) {
      return ack(ackErr(ERROR_CODES.RATE_LIMITED, 'Too many room creations.'));
    }
    safeHandler(
      socket,
      'room:create',
      async () => {
        const displayName = sanitizeName(input.displayName);

        let session = socket.data.playerId
          ? await sessions.resolve(socket.data.playerId, socket.data.sessionToken)
          : null;
        if (!session) {
          session = await sessions.createGuest(displayName);
        } else if (session.displayName !== displayName) {
          await sessions.updateDisplayName(session.playerId, displayName);
          session = { ...session, displayName };
        }
        socket.data.playerId = session.playerId;
        socket.data.sessionToken = session.sessionToken;

        const room = roomManager.createRoom({
          hostId: session.playerId,
          displayName,
        });
        if (input.config) {
          room.setConfig(session.playerId, input.config);
        }
        socket.data.roomCode = room.code;

        await socket.join(roomChannel(room.code));
        await socket.join(playerChannel(session.playerId));
        room.attachSocket(session.playerId, socket.id);

        return { code: room.code, session };
      },
      ack
    );
  });

  socket.on('room:join', (input: RoomJoinInput, ack) => {
    if (!rateLimiter.allow(socket.id, 'room:join')) {
      return ack(ackErr(ERROR_CODES.RATE_LIMITED, 'Too many room joins.'));
    }
    safeHandler(
      socket,
      'room:join',
      async () => {
        const displayName = sanitizeName(input.displayName);
        const code = (input.code || '').toUpperCase().trim();
        if (code.length === 0) {
          throw new GameError(ERROR_CODES.INVALID_INPUT, 'Room code required.');
        }

        let session = socket.data.playerId
          ? await sessions.resolve(socket.data.playerId, socket.data.sessionToken)
          : null;
        if (!session) {
          session = await sessions.createGuest(displayName);
        } else if (session.displayName !== displayName) {
          await sessions.updateDisplayName(session.playerId, displayName);
          session = { ...session, displayName };
        }
        socket.data.playerId = session.playerId;
        socket.data.sessionToken = session.sessionToken;

        const room = roomManager.joinRoom({
          code,
          playerId: session.playerId,
          displayName,
        });
        socket.data.roomCode = room.code;

        await socket.join(roomChannel(room.code));
        await socket.join(playerChannel(session.playerId));
        room.attachSocket(session.playerId, socket.id);

        return { code: room.code, session };
      },
      ack
    );
  });

  socket.on('room:leave', (ack) => {
    if (!rateLimiter.allow(socket.id, 'room:leave')) {
      return ack(ackErr(ERROR_CODES.RATE_LIMITED, 'Too many leave attempts.'));
    }
    safeHandler(
      socket,
      'room:leave',
      async () => {
        const { playerId } = ensureAuthed(socket);
        const room = roomManager.getRoomForPlayer(playerId);
        if (!room) return {};
        room.detachSocket(socket.id);
        roomManager.leaveRoom(playerId);
        await socket.leave(roomChannel(room.code));
        socket.data.roomCode = undefined;
        return {};
      },
      ack
    );
  });

  socket.on('room:configure', (input: RoomConfigureInput, ack) => {
    if (!rateLimiter.allow(socket.id, 'room:configure')) {
      return ack(ackErr(ERROR_CODES.RATE_LIMITED, 'Too many config updates.'));
    }
    safeHandler(
      socket,
      'room:configure',
      async () => {
        const { playerId } = ensureAuthed(socket);
        const room = roomManager.getRoomForPlayer(playerId);
        if (!room) {
          throw new GameError(ERROR_CODES.ROOM_NOT_FOUND, 'Not in a room.');
        }
        room.setConfig(playerId, {
          selectedRoles: input.selectedRoles,
          publicMissionVotes: input.publicMissionVotes,
        });
        return {};
      },
      ack
    );
  });

  socket.on('room:start_game', (ack) => {
    if (!rateLimiter.allow(socket.id, 'room:start_game')) {
      return ack(ackErr(ERROR_CODES.RATE_LIMITED, 'Too many start attempts.'));
    }
    safeHandler(
      socket,
      'room:start_game',
      async () => {
        const { playerId } = ensureAuthed(socket);
        const room = roomManager.getRoomForPlayer(playerId);
        if (!room) {
          throw new GameError(ERROR_CODES.ROOM_NOT_FOUND, 'Not in a room.');
        }
        await room.startGame(playerId);
        return {};
      },
      ack
    );
  });

  socket.on('room:replay', (ack) => {
    if (!rateLimiter.allow(socket.id, 'room:replay')) {
      return ack(ackErr(ERROR_CODES.RATE_LIMITED, 'Too many replay attempts.'));
    }
    safeHandler(
      socket,
      'room:replay',
      async () => {
        const { playerId } = ensureAuthed(socket);
        const room = roomManager.getRoomForPlayer(playerId);
        if (!room) {
          throw new GameError(ERROR_CODES.ROOM_NOT_FOUND, 'Not in a room.');
        }
        room.replayToLobby(playerId);
        return {};
      },
      ack
    );
  });

  socket.on('connection:resync', (ack) => {
    if (!rateLimiter.allow(socket.id, 'connection:resync')) {
      return ack(ackErr(ERROR_CODES.RATE_LIMITED, 'Too many resync attempts.'));
    }
    safeHandler(
      socket,
      'connection:resync',
      async () => {
        const { playerId } = ensureAuthed(socket);
        const room = roomManager.getRoomForPlayer(playerId);
        if (!room) {
          throw new GameError(ERROR_CODES.ROOM_NOT_FOUND, 'Not in a room.');
        }
        room.attachSocket(playerId, socket.id);
        return {};
      },
      ack
    );
  });
}
