export enum Role {
  MERLIN = 'MERLIN',
  PERCIVAL = 'PERCIVAL',
  LOYAL_SERVANT = 'LOYAL_SERVANT',
  MORDRED = 'MORDRED',
  MORGANA = 'MORGANA',
  OBERON = 'OBERON',
  ASSASSIN = 'ASSASSIN',
  MINION = 'MINION',
}

export enum Side {
  GOOD = 'GOOD',
  EVIL = 'EVIL',
}

export const SIDE_OF_ROLE: Record<Role, Side> = {
  [Role.MERLIN]: Side.GOOD,
  [Role.PERCIVAL]: Side.GOOD,
  [Role.LOYAL_SERVANT]: Side.GOOD,
  [Role.MORDRED]: Side.EVIL,
  [Role.MORGANA]: Side.EVIL,
  [Role.OBERON]: Side.EVIL,
  [Role.ASSASSIN]: Side.EVIL,
  [Role.MINION]: Side.EVIL,
};

export const SPECIAL_GOOD_ROLES: Role[] = [Role.MERLIN, Role.PERCIVAL];
export const SPECIAL_EVIL_ROLES: Role[] = [
  Role.ASSASSIN,
  Role.MORDRED,
  Role.MORGANA,
  Role.OBERON,
];

export type KnowledgeHint = 'EVIL' | 'MERLIN_OR_MORGANA' | 'TEAMMATE';

export interface KnownPlayer {
  playerId: string;
  hint: KnowledgeHint;
}

/**
 * Returns the playerIds visible to `viewer`, given the full role assignment.
 *
 * Rules:
 *  - Merlin sees every evil player EXCEPT Mordred (Oberon is visible to Merlin).
 *  - Percival sees Merlin and Morgana with an indistinguishable hint.
 *    If Morgana is not in play, Percival simply sees Merlin (still with the
 *    same hint so the UI does not leak the absence of Morgana).
 *  - Evil players see other evil players EXCEPT Oberon. Oberon sees nobody and
 *    is invisible to other evil.
 *  - Loyal Servants and Oberon see nobody.
 */
export function computeKnowledge(
  assignments: ReadonlyMap<string, Role>,
  viewer: string
): KnownPlayer[] {
  const myRole = assignments.get(viewer);
  if (!myRole) return [];

  const others: { playerId: string; role: Role }[] = [];
  for (const [playerId, role] of assignments) {
    if (playerId !== viewer) others.push({ playerId, role });
  }

  switch (myRole) {
    case Role.MERLIN:
      return others
        .filter(
          ({ role }) => SIDE_OF_ROLE[role] === Side.EVIL && role !== Role.MORDRED
        )
        .map(({ playerId }) => ({ playerId, hint: 'EVIL' as const }));

    case Role.PERCIVAL:
      return others
        .filter(({ role }) => role === Role.MERLIN || role === Role.MORGANA)
        .map(({ playerId }) => ({
          playerId,
          hint: 'MERLIN_OR_MORGANA' as const,
        }));

    case Role.MORDRED:
    case Role.MORGANA:
    case Role.ASSASSIN:
    case Role.MINION:
      return others
        .filter(
          ({ role }) =>
            SIDE_OF_ROLE[role] === Side.EVIL && role !== Role.OBERON
        )
        .map(({ playerId }) => ({ playerId, hint: 'TEAMMATE' as const }));

    case Role.OBERON:
    case Role.LOYAL_SERVANT:
      return [];
  }
}
