import { buildRoleList, type Role, type RoomConfig } from '@avalon/shared';
import { shuffle, type Rng } from '../rng.js';

export interface SeatedPlayer {
  playerId: string;
}

/**
 * Pure deterministic role assignment.
 *
 *  1. Build the canonical role list (specials + generic fillers) for the
 *     player count and selected optional roles.
 *  2. Shuffle the role list with the seeded RNG.
 *  3. Assign role[i] to seated[i].
 *
 * Reproducible from (rngSeed, config, seated order) alone.
 */
export function assignRoles(
  seated: readonly SeatedPlayer[],
  config: RoomConfig,
  rng: Rng
): Record<string, Role> {
  const roles = buildRoleList(seated.length, config.selectedRoles);
  if (roles.length !== seated.length) {
    throw new Error(
      `Role list (${roles.length}) does not match seat count (${seated.length}).`
    );
  }
  const shuffled = shuffle(roles, rng);
  const out: Record<string, Role> = {};
  seated.forEach((s, i) => {
    const role = shuffled[i];
    if (!role) throw new Error('Role assignment underflow');
    out[s.playerId] = role;
  });
  return out;
}
