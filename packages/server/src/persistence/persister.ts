import type { Action } from '../game/actions.js';
import type { InternalGameState } from '../game/state.js';

/**
 * Persistence hook for the Room. Concrete implementation lives in
 * `persistence/snapshot.ts` and writes to Prisma/SQLite. Tests use the
 * `NullPersister`.
 */
export interface Persister {
  /** Called after a successful engine reduce. */
  recordAction(input: {
    roomCode: string;
    action: Action;
    nextState: InternalGameState;
  }): Promise<void>;

  /** Called when a brand-new game starts (after START_GAME). */
  recordGameStarted(input: {
    roomCode: string;
    initialState: InternalGameState;
  }): Promise<void>;

  /** Called when a game terminates (Phase.GAME_OVER). */
  recordGameEnded(input: {
    roomCode: string;
    finalState: InternalGameState;
  }): Promise<void>;
}

export class NullPersister implements Persister {
  async recordAction(): Promise<void> {}
  async recordGameStarted(): Promise<void> {}
  async recordGameEnded(): Promise<void> {}
}
