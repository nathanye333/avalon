import { Phase, Side, SIDE_OF_ROLE } from '@avalon/shared';

import type { Action, DomainEvent } from './actions.js';
import { ERROR_CODES, GameError } from './errors.js';
import { startGame } from './phases/lobby.js';
import { submitTeam } from './phases/proposal.js';
import { castVote } from './phases/vote.js';
import { submitMissionCard } from './phases/mission.js';
import { guessMerlin } from './phases/assassin.js';
import { setConnectivity } from './phases/connectivity.js';
import type { InternalGameState } from './state.js';

export interface ReduceResult {
  state: InternalGameState;
  events: DomainEvent[];
}

/**
 * Pure synchronous reducer. Throws GameError on invalid actions; the caller
 * is responsible for catching and surfacing the error to the client.
 *
 * If `state` is undefined (game not yet started), only START_GAME is valid.
 */
export function reduce(
  state: InternalGameState | undefined,
  action: Action
): ReduceResult {
  if (state === undefined) {
    if (action.type !== 'START_GAME') {
      throw new GameError(
        ERROR_CODES.INVALID_PHASE,
        `Cannot apply ${action.type} before START_GAME.`
      );
    }
    return startGame(action);
  }

  if (state.phase === Phase.GAME_OVER) {
    if (action.type === 'PLAYER_DISCONNECT' || action.type === 'PLAYER_RECONNECT') {
      return setConnectivity(state, action);
    }
    throw new GameError(
      ERROR_CODES.INVALID_PHASE,
      'The game is over; no further actions accepted.'
    );
  }

  switch (action.type) {
    case 'START_GAME':
      throw new GameError(
        ERROR_CODES.INVALID_PHASE,
        'Game already started.'
      );
    case 'SUBMIT_TEAM':
      return submitTeam(state, action);
    case 'CAST_VOTE':
      return castVote(state, action);
    case 'SUBMIT_MISSION_CARD':
      return submitMissionCard(state, action);
    case 'GUESS_MERLIN':
      return guessMerlin(state, action);
    case 'PLAYER_DISCONNECT':
    case 'PLAYER_RECONNECT':
      return setConnectivity(state, action);
  }
}

/**
 * Helper used by the assassin / game-over paths to produce a public reveal
 * payload at end of game.
 */
export function fullReveal(state: InternalGameState) {
  return Object.entries(state.assignments).map(([playerId, role]) => ({
    playerId,
    role,
  }));
}

/**
 * Convenience: returns the public side counts (used by tests & UI).
 */
export function sideCounts(state: InternalGameState) {
  let good = 0;
  let evil = 0;
  for (const role of Object.values(state.assignments)) {
    if (SIDE_OF_ROLE[role] === Side.GOOD) good++;
    else evil++;
  }
  return { good, evil };
}
