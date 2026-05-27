import {
  Phase,
  Role,
  type MissionCard,
  type RoomConfig,
  type Vote,
} from '@avalon/shared';
import { reduce, type ReduceResult } from '../engine.js';
import type { Action } from '../actions.js';
import type { InternalGameState } from '../state.js';
import { findAssassinId, findMerlinId } from '../rules.js';
import { GameError } from '../errors.js';

export interface TestPlayer {
  playerId: string;
  displayName: string;
}

export function makePlayers(n: number): TestPlayer[] {
  return Array.from({ length: n }, (_, i) => ({
    playerId: `p${i + 1}`,
    displayName: `Player ${i + 1}`,
  }));
}

export function startGameState(
  playerCount: number,
  selectedRoles: Role[],
  rngSeed = 'test-seed'
): InternalGameState {
  const players = makePlayers(playerCount);
  const config: RoomConfig = { selectedRoles, publicMissionVotes: false };
  const result = reduce(undefined, {
    type: 'START_GAME',
    config,
    rngSeed,
    seating: players.map((p, idx) => ({
      playerId: p.playerId,
      displayName: p.displayName,
      isHost: idx === 0,
    })),
  });
  return result.state;
}

export function dispatch(
  state: InternalGameState,
  action: Action
): ReduceResult {
  return reduce(state, action);
}

/** Apply an action and return only the state, asserting it doesn't throw. */
export function step(
  state: InternalGameState,
  action: Action
): InternalGameState {
  return reduce(state, action).state;
}

export function expectError(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (e) {
    if (e instanceof GameError) {
      if (e.code !== code) {
        throw new Error(`Expected GameError ${code}, got ${e.code}: ${e.message}`);
      }
      return;
    }
    throw e;
  }
  throw new Error(`Expected GameError ${code} but no error was thrown`);
}

/** Submit a team and run all votes with the given vote map. */
export function runProposal(
  state: InternalGameState,
  team: string[],
  votes: Record<string, Vote>
): InternalGameState {
  const leaderId = state.players[state.currentLeaderSeat]?.id;
  if (!leaderId) throw new Error('No leader');
  let s = step(state, { type: 'SUBMIT_TEAM', playerId: leaderId, team });
  for (const player of s.players) {
    const v = votes[player.id];
    if (!v) throw new Error(`Missing vote for ${player.id}`);
    s = step(s, { type: 'CAST_VOTE', playerId: player.id, vote: v });
  }
  return s;
}

export function approveAll(state: InternalGameState, team: string[]): InternalGameState {
  const votes: Record<string, Vote> = {};
  for (const p of state.players) votes[p.id] = 'APPROVE';
  return runProposal(state, team, votes);
}

export function rejectAll(state: InternalGameState, team: string[]): InternalGameState {
  const votes: Record<string, Vote> = {};
  for (const p of state.players) votes[p.id] = 'REJECT';
  return runProposal(state, team, votes);
}

/**
 * Simulate a mission with a specific success/fail outcome by deciding which
 * team members play SUCCESS vs FAIL. Caller must supply a team consistent
 * with their evil count desired.
 */
export function runMission(
  state: InternalGameState,
  cardsByPlayer: Record<string, MissionCard>
): InternalGameState {
  let s = state;
  for (const [playerId, card] of Object.entries(cardsByPlayer)) {
    s = step(s, { type: 'SUBMIT_MISSION_CARD', playerId, card });
  }
  return s;
}

export function evilPlayerIds(state: InternalGameState): string[] {
  return Object.entries(state.assignments)
    .filter(([, r]) => isEvilRole(r))
    .map(([pid]) => pid);
}

export function goodPlayerIds(state: InternalGameState): string[] {
  return Object.entries(state.assignments)
    .filter(([, r]) => !isEvilRole(r))
    .map(([pid]) => pid);
}

function isEvilRole(r: Role): boolean {
  return (
    r === Role.MORDRED ||
    r === Role.MORGANA ||
    r === Role.OBERON ||
    r === Role.ASSASSIN ||
    r === Role.MINION
  );
}

export function pickTeam(
  state: InternalGameState,
  size: number,
  prefer: 'GOOD' | 'EVIL' | 'MIXED'
): string[] {
  const good = goodPlayerIds(state);
  const evil = evilPlayerIds(state);
  switch (prefer) {
    case 'GOOD':
      return good.slice(0, size);
    case 'EVIL':
      return evil.slice(0, size);
    case 'MIXED': {
      const half = Math.ceil(size / 2);
      return [...evil.slice(0, half), ...good.slice(0, size - half)];
    }
  }
}

/** Run an entire mission start-to-finish: propose & approve `team`, play cards. */
export function fullMission(
  state: InternalGameState,
  team: string[],
  cards: Record<string, MissionCard>
): InternalGameState {
  const approved = approveAll(state, team);
  if (approved.phase !== Phase.MISSION) {
    throw new Error(`Expected MISSION phase after approval, got ${approved.phase}`);
  }
  return runMission(approved, cards);
}

export function getMerlinId(state: InternalGameState): string | undefined {
  return findMerlinId(state);
}

export function getAssassinId(state: InternalGameState): string | undefined {
  return findAssassinId(state);
}

export const FULL_OPTIONAL_ROLES: Role[] = [
  Role.MERLIN,
  Role.PERCIVAL,
  Role.ASSASSIN,
  Role.MORDRED,
  Role.MORGANA,
];

export const BASIC_OPTIONAL_ROLES: Role[] = [Role.MERLIN, Role.ASSASSIN];
