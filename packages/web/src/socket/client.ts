import { io, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketAuth,
} from '@avalon/shared';
import { loadSession } from '../lib/session.js';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * Socket target URL.
 * - `VITE_SERVER_URL` overrides (split dev or custom deploy).
 * - Otherwise use the page origin (single-port host / tunnel mode).
 */
export function resolveServerUrl(): string {
  const envUrl = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (envUrl && envUrl.length > 0) return envUrl;
  if (typeof window !== 'undefined') return window.location.origin;
  return 'http://localhost:4000';
}

let _socket: AppSocket | null = null;

export function getSocket(): AppSocket {
  if (_socket) return _socket;

  const session = loadSession();
  const auth: SocketAuth = session
    ? { playerId: session.playerId, sessionToken: session.sessionToken }
    : {};

  _socket = io(resolveServerUrl(), {
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
    reconnectionDelayMax: 5_000,
    auth,
  });

  return _socket;
}

/**
 * Reconfigure auth (e.g., after a fresh `room:create` returns a new session).
 * Forces the socket to reconnect with the new credentials so the auth
 * middleware re-resolves on the next handshake.
 */
export function refreshSocketAuth(playerId: string, sessionToken: string): void {
  const s = getSocket();
  s.auth = { playerId, sessionToken };
}

/**
 * Promise-based emit wrapper. Surfaces structured errors as rejections so
 * components can use try/catch.
 */
export function emit<E extends keyof ClientToServerEvents>(
  socket: AppSocket,
  event: E,
  ...args: ClientToServerEmitArgs<E>
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const ack = (res: unknown) => {
      const r = res as { ok?: boolean; data?: unknown; error?: unknown };
      if (r && r.ok === true) resolve(r.data);
      else reject(r?.error ?? { code: 'UNKNOWN', message: 'Unknown error' });
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (socket.emit as any)(event, ...args, ack);
  });
}

// Helper type: drops the trailing ack callback from the parameters.
type DropLast<T extends unknown[]> = T extends [...infer Head, unknown]
  ? Head
  : [];

type ClientToServerEmitArgs<E extends keyof ClientToServerEvents> = DropLast<
  Parameters<ClientToServerEvents[E]>
>;
