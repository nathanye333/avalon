import { describe, expect, it } from 'vitest';
import { Role, computeKnowledge } from '@avalon/shared';

function mkAssignments(entries: [string, Role][]): Map<string, Role> {
  return new Map(entries);
}

describe('computeKnowledge', () => {
  it('Merlin sees evil except Mordred (Oberon visible)', () => {
    const a = mkAssignments([
      ['merlin', Role.MERLIN],
      ['percival', Role.PERCIVAL],
      ['servant', Role.LOYAL_SERVANT],
      ['assassin', Role.ASSASSIN],
      ['mordred', Role.MORDRED],
      ['oberon', Role.OBERON],
    ]);
    const known = computeKnowledge(a, 'merlin').map((k) => k.playerId).sort();
    expect(known).toEqual(['assassin', 'oberon']);
  });

  it('Percival sees Merlin and Morgana indistinguishably', () => {
    const a = mkAssignments([
      ['merlin', Role.MERLIN],
      ['percival', Role.PERCIVAL],
      ['morgana', Role.MORGANA],
      ['minion', Role.MINION],
      ['servant', Role.LOYAL_SERVANT],
    ]);
    const known = computeKnowledge(a, 'percival');
    expect(known.map((k) => k.playerId).sort()).toEqual(['merlin', 'morgana']);
    for (const k of known) expect(k.hint).toBe('MERLIN_OR_MORGANA');
  });

  it('Percival sees only Merlin if Morgana not in play (still hinted)', () => {
    const a = mkAssignments([
      ['merlin', Role.MERLIN],
      ['percival', Role.PERCIVAL],
      ['assassin', Role.ASSASSIN],
      ['minion', Role.MINION],
      ['servant', Role.LOYAL_SERVANT],
    ]);
    const known = computeKnowledge(a, 'percival');
    expect(known.map((k) => k.playerId)).toEqual(['merlin']);
    expect(known[0]?.hint).toBe('MERLIN_OR_MORGANA');
  });

  it('Loyal Servant sees nobody', () => {
    const a = mkAssignments([
      ['merlin', Role.MERLIN],
      ['servant', Role.LOYAL_SERVANT],
      ['assassin', Role.ASSASSIN],
    ]);
    expect(computeKnowledge(a, 'servant')).toEqual([]);
  });

  it('Evil players see other evil except Oberon; Oberon sees nobody', () => {
    const a = mkAssignments([
      ['merlin', Role.MERLIN],
      ['percival', Role.PERCIVAL],
      ['servant', Role.LOYAL_SERVANT],
      ['assassin', Role.ASSASSIN],
      ['morgana', Role.MORGANA],
      ['oberon', Role.OBERON],
      ['mordred', Role.MORDRED],
    ]);
    const assassinKnows = computeKnowledge(a, 'assassin').map((k) => k.playerId).sort();
    expect(assassinKnows).toEqual(['mordred', 'morgana']);

    const morganaKnows = computeKnowledge(a, 'morgana').map((k) => k.playerId).sort();
    expect(morganaKnows).toEqual(['assassin', 'mordred']);

    const oberonKnows = computeKnowledge(a, 'oberon');
    expect(oberonKnows).toEqual([]);
  });
});
