import type { Action, DomainEvent } from '../actions.js';
import type { InternalGameState } from '../state.js';

export function setConnectivity(
  state: InternalGameState,
  action:
    | Extract<Action, { type: 'PLAYER_DISCONNECT' }>
    | Extract<Action, { type: 'PLAYER_RECONNECT' }>
): { state: InternalGameState; events: DomainEvent[] } {
  const isConnected = action.type === 'PLAYER_RECONNECT';
  const players = state.players.map((p) =>
    p.id === action.playerId ? { ...p, isConnected } : p
  );
  const next: InternalGameState = { ...state, players };
  return {
    state: next,
    events: [
      { type: 'PLAYER_CONNECTIVITY', playerId: action.playerId, isConnected },
    ],
  };
}
