import {
  MISSIONS_TO_WIN,
  Role,
  Side,
  SIDE_OF_ROLE,
  TOTAL_MISSIONS,
  failsRequired,
  teamSizeFor,
} from '@avalon/shared';
import type { InternalGameState } from './state.js';

export {
  MISSIONS_TO_WIN,
  TOTAL_MISSIONS,
  failsRequired,
  teamSizeFor,
};

export function countMissionsByResult(state: InternalGameState) {
  let success = 0;
  let fail = 0;
  for (const m of state.missions) {
    if (m.result === 'SUCCESS') success++;
    else if (m.result === 'FAIL') fail++;
  }
  return { success, fail };
}

export function isAssassinInPlay(state: InternalGameState): boolean {
  return Object.values(state.assignments).includes(Role.ASSASSIN);
}

export function findAssassinId(state: InternalGameState): string | undefined {
  for (const [pid, role] of Object.entries(state.assignments)) {
    if (role === Role.ASSASSIN) return pid;
  }
  return undefined;
}

export function findMerlinId(state: InternalGameState): string | undefined {
  for (const [pid, role] of Object.entries(state.assignments)) {
    if (role === Role.MERLIN) return pid;
  }
  return undefined;
}

export function isMerlinInPlay(state: InternalGameState): boolean {
  return findMerlinId(state) !== undefined;
}

export function goodPlayerIds(state: InternalGameState): string[] {
  return Object.entries(state.assignments)
    .filter(([, r]) => SIDE_OF_ROLE[r] === Side.GOOD)
    .map(([pid]) => pid);
}

export function nextLeaderSeat(state: InternalGameState): number {
  return (state.currentLeaderSeat + 1) % state.players.length;
}
