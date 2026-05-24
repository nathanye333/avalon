import type { ServerToClientEvents } from '@avalon/shared';

/**
 * Wire-level fan-out abstraction. Implemented by the Socket.IO server in
 * production; stubbed in tests to capture emissions.
 */
export interface Broadcaster {
  emitToRoom<E extends keyof ServerToClientEvents>(
    code: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void;

  emitToPlayer<E extends keyof ServerToClientEvents>(
    playerId: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void;
}

export class NullBroadcaster implements Broadcaster {
  emitToRoom(): void {}
  emitToPlayer(): void {}
}
