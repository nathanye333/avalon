import type { ServerToClientEvents } from '@avalon/shared';
import type { Broadcaster } from '../broadcaster.js';

export interface CapturedRoomEmit {
  scope: 'room';
  code: string;
  event: keyof ServerToClientEvents;
  args: unknown[];
}
export interface CapturedPlayerEmit {
  scope: 'player';
  playerId: string;
  event: keyof ServerToClientEvents;
  args: unknown[];
}
export type CapturedEmit = CapturedRoomEmit | CapturedPlayerEmit;

export class CapturingBroadcaster implements Broadcaster {
  public emits: CapturedEmit[] = [];

  emitToRoom<E extends keyof ServerToClientEvents>(
    code: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void {
    this.emits.push({ scope: 'room', code, event, args: [...args] });
  }

  emitToPlayer<E extends keyof ServerToClientEvents>(
    playerId: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void {
    this.emits.push({ scope: 'player', playerId, event, args: [...args] });
  }

  clear() {
    this.emits = [];
  }

  forRoom(code: string, event: keyof ServerToClientEvents) {
    return this.emits.filter(
      (e) => e.scope === 'room' && e.code === code && e.event === event
    );
  }

  forPlayer(playerId: string, event: keyof ServerToClientEvents) {
    return this.emits.filter(
      (e) => e.scope === 'player' && e.playerId === playerId && e.event === event
    );
  }
}
