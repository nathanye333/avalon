import { Phase, Role, Side, SIDE_OF_ROLE } from '@avalon/shared';

import type { Action, DomainEvent } from '../actions.js';
import { ERROR_CODES, GameError } from '../errors.js';
import { findMerlinId } from '../rules.js';
import type { InternalGameState } from '../state.js';

export function guessMerlin(
  state: InternalGameState,
  action: Extract<Action, { type: 'GUESS_MERLIN' }>
): { state: InternalGameState; events: DomainEvent[] } {
  if (state.phase !== Phase.ASSASSIN) {
    throw new GameError(ERROR_CODES.INVALID_PHASE, 'Not in ASSASSIN phase.');
  }
  if (state.assignments[action.playerId] !== Role.ASSASSIN) {
    throw new GameError(
      ERROR_CODES.UNAUTHORIZED,
      'Only the Assassin may guess Merlin.'
    );
  }
  const targetRole = state.assignments[action.targetId];
  if (!targetRole) {
    throw new GameError(ERROR_CODES.INVALID_TARGET, 'Unknown target.');
  }
  if (SIDE_OF_ROLE[targetRole] !== Side.GOOD) {
    throw new GameError(
      ERROR_CODES.INVALID_TARGET,
      'Target must be a Good player.'
    );
  }

  const merlinId = findMerlinId(state);
  const hit = action.targetId === merlinId;

  const next: InternalGameState = {
    ...state,
    phase: Phase.GAME_OVER,
    winner: hit ? Side.EVIL : Side.GOOD,
    endReason: hit ? 'ASSASSIN_HIT' : 'ASSASSIN_MISS',
  };

  const events: DomainEvent[] = [
    { type: 'PHASE_CHANGED', phase: Phase.GAME_OVER },
    {
      type: 'GAME_ENDED',
      winner: hit ? 'EVIL' : 'GOOD',
      reason: hit ? 'ASSASSIN_HIT' : 'ASSASSIN_MISS',
    },
  ];

  return { state: next, events };
}
