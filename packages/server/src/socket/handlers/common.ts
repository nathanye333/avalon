import { ERROR_CODES, type ErrorCode } from '@avalon/shared';
import type { Socket } from 'socket.io';
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from '@avalon/shared';
import { GameError } from '../../game/errors.js';
import { logger } from '../../lib/logger.js';

export type S = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

export function ackErr(code: ErrorCode, message: string) {
  return { ok: false as const, error: { code, message } };
}

export function ackOk<T>(data: T) {
  return { ok: true as const, data };
}

/**
 * Wraps a handler so that GameError is converted to a structured ack and
 * uncaught errors become INTERNAL_ERROR. This keeps each handler body focused
 * on the happy path.
 */
export function safeHandler<T>(
  socket: S,
  event: string,
  fn: () => Promise<T> | T,
  ack: (res: { ok: true; data: T } | { ok: false; error: { code: string; message: string } }) => void
) {
  Promise.resolve()
    .then(fn)
    .then((data) => ack(ackOk(data)))
    .catch((err) => {
      if (err instanceof GameError) {
        return ack(ackErr(err.code, err.message));
      }
      logger.error('handler crashed', { event, err: String(err) });
      socket.emit('error', {
        code: ERROR_CODES.INTERNAL_ERROR,
        message: 'Internal error.',
      });
      return ack(ackErr(ERROR_CODES.INTERNAL_ERROR, 'Internal error.'));
    });
}

export function ensureAuthed(socket: S): { playerId: string; sessionToken: string } {
  if (!socket.data.playerId || !socket.data.sessionToken) {
    throw new GameError(ERROR_CODES.UNAUTHORIZED, 'Not authenticated.');
  }
  return { playerId: socket.data.playerId, sessionToken: socket.data.sessionToken };
}
