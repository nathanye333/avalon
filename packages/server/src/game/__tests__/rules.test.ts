import { describe, expect, it } from 'vitest';
import {
  EVIL_COUNT,
  MISSION_TEAM_SIZE,
  Role,
  buildRoleList,
  failsRequired,
  teamSizeFor,
  validateRoleConfig,
} from '@avalon/shared';

describe('rules tables', () => {
  it('mission team sizes match Avalon canon', () => {
    expect(MISSION_TEAM_SIZE[5]).toEqual([2, 3, 2, 3, 3]);
    expect(MISSION_TEAM_SIZE[6]).toEqual([2, 3, 4, 3, 4]);
    expect(MISSION_TEAM_SIZE[7]).toEqual([2, 3, 3, 4, 4]);
    expect(MISSION_TEAM_SIZE[8]).toEqual([3, 4, 4, 5, 5]);
    expect(MISSION_TEAM_SIZE[9]).toEqual([3, 4, 4, 5, 5]);
    expect(MISSION_TEAM_SIZE[10]).toEqual([3, 4, 4, 5, 5]);
  });

  it('evil counts match Avalon canon', () => {
    expect(EVIL_COUNT[5]).toBe(2);
    expect(EVIL_COUNT[6]).toBe(2);
    expect(EVIL_COUNT[7]).toBe(3);
    expect(EVIL_COUNT[8]).toBe(3);
    expect(EVIL_COUNT[9]).toBe(3);
    expect(EVIL_COUNT[10]).toBe(4);
  });

  it('mission 4 with 7+ players requires 2 fails', () => {
    expect(failsRequired(5, 4)).toBe(1);
    expect(failsRequired(6, 4)).toBe(1);
    expect(failsRequired(7, 4)).toBe(2);
    expect(failsRequired(8, 4)).toBe(2);
    expect(failsRequired(9, 4)).toBe(2);
    expect(failsRequired(10, 4)).toBe(2);
    expect(failsRequired(7, 1)).toBe(1);
    expect(failsRequired(7, 5)).toBe(1);
  });

  it('teamSizeFor derives from the mission team size table', () => {
    expect(teamSizeFor(5, 1)).toBe(2);
    expect(teamSizeFor(7, 4)).toBe(4);
    expect(teamSizeFor(10, 5)).toBe(5);
    expect(() => teamSizeFor(4, 1)).toThrow();
    expect(() => teamSizeFor(5, 6)).toThrow();
  });
});

describe('validateRoleConfig', () => {
  it('accepts the basic config', () => {
    const v = validateRoleConfig(5, [Role.MERLIN, Role.ASSASSIN]);
    expect(v.ok).toBe(true);
  });

  it('rejects Percival without Merlin', () => {
    const v = validateRoleConfig(5, [Role.PERCIVAL, Role.ASSASSIN]);
    expect(v.ok).toBe(false);
    expect(v.errors.join(' ')).toMatch(/Percival/);
  });

  it('rejects Mordred without Merlin', () => {
    const v = validateRoleConfig(7, [Role.MORDRED, Role.ASSASSIN]);
    expect(v.ok).toBe(false);
  });

  it('rejects Morgana without Percival', () => {
    const v = validateRoleConfig(7, [Role.MERLIN, Role.MORGANA, Role.ASSASSIN]);
    expect(v.ok).toBe(false);
  });

  it('rejects Assassin without Merlin', () => {
    const v = validateRoleConfig(5, [Role.ASSASSIN]);
    expect(v.ok).toBe(false);
  });

  it('rejects too many evil specials', () => {
    // 5p has 2 evil seats; selecting 3 evil specials must fail.
    const v = validateRoleConfig(5, [
      Role.MERLIN,
      Role.ASSASSIN,
      Role.MORDRED,
      Role.MORGANA,
    ]);
    expect(v.ok).toBe(false);
  });

  it('rejects player counts outside 5..10', () => {
    expect(validateRoleConfig(4, [Role.MERLIN, Role.ASSASSIN]).ok).toBe(false);
    expect(validateRoleConfig(11, [Role.MERLIN, Role.ASSASSIN]).ok).toBe(false);
  });

  it('rejects duplicate role selection', () => {
    const v = validateRoleConfig(7, [Role.MERLIN, Role.MERLIN, Role.ASSASSIN]);
    expect(v.ok).toBe(false);
  });
});

describe('buildRoleList', () => {
  it('produces correct good/evil counts for each player count', () => {
    for (const n of [5, 6, 7, 8, 9, 10] as const) {
      const list = buildRoleList(n, [Role.MERLIN, Role.ASSASSIN]);
      expect(list.length).toBe(n);
      const evilCount = list.filter((r) =>
        [Role.MORDRED, Role.MORGANA, Role.OBERON, Role.ASSASSIN, Role.MINION].includes(r)
      ).length;
      expect(evilCount).toBe(EVIL_COUNT[n]);
    }
  });

  it('includes specified specials verbatim', () => {
    const list = buildRoleList(7, [Role.MERLIN, Role.PERCIVAL, Role.MORGANA, Role.ASSASSIN]);
    expect(list).toContain(Role.MERLIN);
    expect(list).toContain(Role.PERCIVAL);
    expect(list).toContain(Role.MORGANA);
    expect(list).toContain(Role.ASSASSIN);
  });
});
