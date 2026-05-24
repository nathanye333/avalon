import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from '@avalon/shared';
import type { Server } from 'socket.io';
import type { Broadcaster } from '../rooms/broadcaster.js';

type Io = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

export const roomChannel = (code: string) => `room:${code}`;
export const playerChannel = (playerId: string) => `player:${playerId}`;

export class SocketBroadcaster implements Broadcaster {
  constructor(private readonly io: Io) {}

  emitToRoom<E extends keyof ServerToClientEvents>(
    code: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void {
    this.io.to(roomChannel(code)).emit(event, ...args);
  }

  emitToPlayer<E extends keyof ServerToClientEvents>(
    playerId: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void {
    this.io.to(playerChannel(playerId)).emit(event, ...args);
  }
}
