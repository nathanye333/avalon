import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from '@avalon/shared';

import { logger } from '../lib/logger.js';
import { SocketBroadcaster } from './SocketBroadcaster.js';
import { Room } from '../rooms/Room.js';
import { RoomManager } from '../rooms/RoomManager.js';
import { makeAuthMiddleware } from './middleware/auth.js';
import { RateLimiter } from './middleware/rateLimit.js';
import { registerLobbyHandlers } from './handlers/lobby.js';
import { registerGameHandlers } from './handlers/game.js';
import { SessionRepository } from '../persistence/repositories/sessions.js';
import { getPrisma } from '../persistence/client.js';
import { SnapshotPersister } from '../persistence/snapshot.js';
import type { Broadcaster } from '../rooms/broadcaster.js';

export interface SocketServerConfig {
  corsOrigin: string | 'reflect';
}

export function createSocketServer(httpServer: HttpServer, config: SocketServerConfig) {
  const corsOrigin =
    config.corsOrigin === 'reflect' ? true : config.corsOrigin;

  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, {
    cors: {
      origin: corsOrigin,
      credentials: true,
    },
  });

  const prisma = getPrisma();
  const sessions = new SessionRepository(prisma);
  const persister = new SnapshotPersister(prisma);
  const broadcaster = new SocketBroadcaster(io);
  const roomManager = new RoomManager(broadcaster, persister);
  const rateLimiter = new RateLimiter();

  // Best-effort: rehydrate any games that were in progress at last shutdown.
  void rehydrate(roomManager, persister, broadcaster);

  io.use(makeAuthMiddleware(sessions));

  io.on('connection', (socket) => {
    logger.info('socket connected', {
      socketId: socket.id,
      playerId: socket.data.playerId || '(anonymous)',
    });

    if (socket.data.playerId) {
      const room = roomManager.getRoomForPlayer(socket.data.playerId);
      if (room) {
        socket.data.roomCode = room.code;
        socket.join(`room:${room.code}`);
        socket.join(`player:${socket.data.playerId}`);
        room.attachSocket(socket.data.playerId, socket.id);
      }
    }

    registerLobbyHandlers(socket, { roomManager, sessions, rateLimiter });
    registerGameHandlers(socket, { roomManager, rateLimiter });

    socket.on('disconnect', (reason) => {
      logger.info('socket disconnected', { socketId: socket.id, reason });
      const room = socket.data.roomCode
        ? roomManager.getRoom(socket.data.roomCode)
        : undefined;
      if (room) {
        room.detachSocket(socket.id);
      }
      rateLimiter.forget(socket.id);
    });
  });

  return { io, roomManager };
}

async function rehydrate(
  roomManager: RoomManager,
  persister: SnapshotPersister,
  broadcaster: Broadcaster
) {
  try {
    const games = await persister.loadActiveGames();
    for (const g of games) {
      const room = new Room(g.roomCode, g.hostId, broadcaster, persister);
      room.hydrateFromSnapshot(g.state);
      roomManager.registerExisting(
        room,
        g.state.players.map((p) => p.id)
      );
      logger.info('rehydrated active game', {
        roomCode: g.roomCode,
        gameId: g.gameId,
        seq: g.sequence,
      });
    }
    if (games.length > 0) {
      logger.info(`rehydrated ${games.length} active game(s)`);
    }
  } catch (err) {
    logger.error('rehydrate failed', { err: String(err) });
  }
}
