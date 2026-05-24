import type { Socket } from 'socket.io';
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketAuth,
  SocketData,
} from '@avalon/shared';
import type { SessionRepository } from '../../persistence/repositories/sessions.js';
import { logger } from '../../lib/logger.js';

type S = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

/**
 * Connection-level auth. Anonymous connections (no auth) are allowed -- they
 * represent a freshly-arrived browser tab that will create or join a room
 * shortly. If credentials are supplied they MUST validate; mismatches refuse
 * the connection so a stolen-but-stale token cannot be used.
 */
export function makeAuthMiddleware(sessions: SessionRepository) {
  return async (socket: S, next: (err?: Error) => void) => {
    const auth = (socket.handshake.auth ?? {}) as SocketAuth;

    if (!auth.playerId && !auth.sessionToken) {
      socket.data.playerId = '';
      socket.data.sessionToken = '';
      return next();
    }

    if (!auth.playerId || !auth.sessionToken) {
      logger.warn('socket auth missing one of (playerId, sessionToken)');
      return next(new Error('UNAUTHORIZED'));
    }

    try {
      const session = await sessions.resolve(auth.playerId, auth.sessionToken);
      if (!session) {
        return next(new Error('UNAUTHORIZED'));
      }
      socket.data.playerId = session.playerId;
      socket.data.sessionToken = session.sessionToken;
      return next();
    } catch (err) {
      logger.error('auth middleware error', { err: String(err) });
      return next(new Error('UNAUTHORIZED'));
    }
  };
}
