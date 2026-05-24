import { Role, SIDE_OF_ROLE, Side } from './roles.js';

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 10;
export const MAX_PROPOSAL_ROUNDS = 5;
export const TOTAL_MISSIONS = 5;
export const MISSIONS_TO_WIN = 3;

/** Mission team sizes by player count. Index 0 = mission 1. */
export const MISSION_TEAM_SIZE: Record<number, readonly number[]> = {
  5: [2, 3, 2, 3, 3],
  6: [2, 3, 4, 3, 4],
  7: [2, 3, 3, 4, 4],
  8: [3, 4, 4, 5, 5],
  9: [3, 4, 4, 5, 5],
  10: [3, 4, 4, 5, 5],
};

/** Number of EVIL players for a given player count. */
export const EVIL_COUNT: Record<number, number> = {
  5: 2,
  6: 2,
  7: 3,
  8: 3,
  9: 3,
  10: 4,
};

/**
 * Number of FAIL cards required to fail a mission.
 * Always 1, except mission 4 with 7+ players which requires 2.
 */
export function failsRequired(playerCount: number, missionNumber: number): number {
  if (missionNumber === 4 && playerCount >= 7) return 2;
  return 1;
}

export function teamSizeFor(playerCount: number, missionNumber: number): number {
  const sizes = MISSION_TEAM_SIZE[playerCount];
  if (!sizes) {
    throw new Error(`Unsupported player count: ${playerCount}`);
  }
  const size = sizes[missionNumber - 1];
  if (typeof size !== 'number') {
    throw new Error(`Unsupported mission number: ${missionNumber}`);
  }
  return size;
}

export interface RoleConfigValidation {
  ok: boolean;
  errors: string[];
}

/**
 * Verifies that the host-selected optional roles plus generic fillers can
 * produce a legal distribution for the current player count.
 *
 * `selectedRoles` lists the optional/special roles in play. The remaining
 * seats are filled with Loyal Servants and Minions to hit the standard
 * good/evil counts.
 */
export function validateRoleConfig(
  playerCount: number,
  selectedRoles: readonly Role[]
): RoleConfigValidation {
  const errors: string[] = [];

  if (playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    errors.push(`Player count must be between ${MIN_PLAYERS} and ${MAX_PLAYERS}.`);
  }

  const counts = new Map<Role, number>();
  for (const r of selectedRoles) counts.set(r, (counts.get(r) ?? 0) + 1);
  for (const [role, n] of counts) {
    if (n > 1) errors.push(`Role ${role} selected more than once.`);
  }

  const goodSpecials = selectedRoles.filter(
    (r) => SIDE_OF_ROLE[r] === Side.GOOD
  );
  const evilSpecials = selectedRoles.filter(
    (r) => SIDE_OF_ROLE[r] === Side.EVIL
  );

  const evilTarget = EVIL_COUNT[playerCount];
  const goodTarget =
    typeof evilTarget === 'number' ? playerCount - evilTarget : 0;

  if (typeof evilTarget === 'number') {
    if (evilSpecials.length > evilTarget) {
      errors.push(
        `Selected ${evilSpecials.length} evil specials but only ${evilTarget} evil seats.`
      );
    }
    if (goodSpecials.length > goodTarget) {
      errors.push(
        `Selected ${goodSpecials.length} good specials but only ${goodTarget} good seats.`
      );
    }
  }

  if (selectedRoles.includes(Role.PERCIVAL) && !selectedRoles.includes(Role.MERLIN)) {
    errors.push('Percival requires Merlin to be in play.');
  }

  if (selectedRoles.includes(Role.MORDRED) && !selectedRoles.includes(Role.MERLIN)) {
    errors.push('Mordred requires Merlin to be in play.');
  }

  if (selectedRoles.includes(Role.MORGANA) && !selectedRoles.includes(Role.PERCIVAL)) {
    errors.push('Morgana requires Percival to be in play.');
  }

  if (selectedRoles.includes(Role.ASSASSIN) && !selectedRoles.includes(Role.MERLIN)) {
    errors.push('Assassin requires Merlin to be in play.');
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Builds the full role list for the seated players. The selected specials are
 * included verbatim and the remainder is padded with Loyal Servants / Minions
 * to hit the canonical good/evil counts.
 */
export function buildRoleList(
  playerCount: number,
  selectedRoles: readonly Role[]
): Role[] {
  const evilTarget = EVIL_COUNT[playerCount];
  if (typeof evilTarget !== 'number') {
    throw new Error(`Unsupported player count: ${playerCount}`);
  }
  const goodTarget = playerCount - evilTarget;

  const goodSpecials = selectedRoles.filter(
    (r) => SIDE_OF_ROLE[r] === Side.GOOD
  );
  const evilSpecials = selectedRoles.filter(
    (r) => SIDE_OF_ROLE[r] === Side.EVIL
  );

  const goodFillers = Array.from(
    { length: goodTarget - goodSpecials.length },
    () => Role.LOYAL_SERVANT
  );
  const evilFillers = Array.from(
    { length: evilTarget - evilSpecials.length },
    () => Role.MINION
  );

  return [...goodSpecials, ...goodFillers, ...evilSpecials, ...evilFillers];
}
