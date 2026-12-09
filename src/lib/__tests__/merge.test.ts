import { describe, expect, it } from 'vitest';
import { describeConflict, mergeData } from '../merge';
import { dataFingerprint } from '../sync';
import { initialData, type AppData } from '../../state/store';

const WEEK = Object.keys(initialData().plans)[0];

/** Kopie des Startstands mit Änderungen */
function edit(change: (d: AppData) => void): AppData {
  const d = structuredClone(initialData());
  change(d);
  return d;
}

describe('Zusammenführen', () => {
  it('übernimmt Änderungen an verschiedenen Stellen von beiden Seiten', () => {
    const base = initialData();
    const mine = edit((d) => {
      d.plans[WEEK].days[0].abend = { recipeId: 'haehnchen-chili' };
      d.favorites.push('haehnchen-chili');
      d.recipes['eigen-1'] = { ...d.recipes['haehnchen-chili'], id: 'eigen-1', origin: 'eigen', name: 'Mein Chili' };
    });
    const theirs = edit((d) => {
      d.plans[WEEK].days[1].mittag = { recipeId: 'puten-wrap-hummus', cooked: true };
      d.checked['einkauf|tomate'] = true;
      d.pantry.push({ ingredientId: 'tomate', amount: 300 });
      d.ingredients.gurke = { ...d.ingredients.gurke, shelfDays: 5, modified: true };
      d.shopping.freshTripEnabled = !d.shopping.freshTripEnabled;
    });
    const { conflicts, build } = mergeData(base, mine, theirs);
    expect(conflicts).toEqual([]);
    const merged = build();
    expect(merged.plans[WEEK].days[0].abend).toEqual({ recipeId: 'haehnchen-chili' });
    expect(merged.plans[WEEK].days[1].mittag).toEqual({ recipeId: 'puten-wrap-hummus', cooked: true });
    expect(merged.favorites).toEqual(['haehnchen-chili']);
    expect(merged.recipes['eigen-1'].name).toBe('Mein Chili');
    expect(merged.checked).toEqual({ 'einkauf|tomate': true });
    expect(merged.pantry).toEqual([{ ingredientId: 'tomate', amount: 300 }]);
    expect(merged.ingredients.gurke.shelfDays).toBe(5);
    expect(merged.shopping.freshTripEnabled).toBe(theirs.shopping.freshTripEnabled);
    // alles andere unverändert
    expect(merged.persons).toEqual(base.persons);
    expect(merged.plans[WEEK].days[2]).toEqual(base.plans[WEEK].days[2]);
  });

  it('übernimmt Löschungen, wenn die andere Seite die Stelle nicht geändert hat', () => {
    const base = edit((d) => {
      d.favorites = ['a', 'b'];
      d.pantry = [{ ingredientId: 'tomate', amount: 300 }];
    });
    const mine = edit((d) => {
      d.favorites = ['b'];
      d.pantry = [{ ingredientId: 'tomate', amount: 300 }];
    });
    const theirs = edit((d) => {
      d.favorites = ['a', 'b', 'c'];
      d.pantry = [];
    });
    const merged = mergeData(base, mine, theirs).build();
    expect(merged.favorites).toEqual(['b', 'c']);
    expect(merged.pantry).toEqual([]);
  });

  it('fragt nur, wo beide dieselbe Stelle unterschiedlich geändert haben', () => {
    const base = initialData();
    const before = base.plans[WEEK].days[2].abend;
    const mine = edit((d) => {
      d.plans[WEEK].days[2].abend = { recipeId: 'haehnchen-chili', locked: true };
      d.favorites.push('x');
    });
    const theirs = edit((d) => {
      d.plans[WEEK].days[2].abend = { recipeId: 'puten-wrap-hummus' };
      d.plans[WEEK].days[3].abend = undefined;
    });
    const { conflicts, build } = mergeData(base, mine, theirs);
    expect(conflicts.map((c) => c.key)).toEqual([`meal:${WEEK}:2:abend`]);
    expect(describeConflict(conflicts[0], mine, theirs)).toEqual({
      what: expect.stringMatching(/^Mittwoch, .* – Abendessen$/),
      mine: `${mine.recipes['haehnchen-chili'].name} (gesperrt)`,
      theirs: mine.recipes['puten-wrap-hummus'].name,
    });
    expect(before).not.toEqual(mine.plans[WEEK].days[2].abend);

    const keepMine = build();
    expect(keepMine.plans[WEEK].days[2].abend).toEqual({ recipeId: 'haehnchen-chili', locked: true });
    const takeTheirs = build({ [conflicts[0].key]: 'theirs' });
    expect(takeTheirs.plans[WEEK].days[2].abend).toEqual({ recipeId: 'puten-wrap-hummus' });
    // die übrigen Änderungen sind in beiden Fällen dabei
    for (const m of [keepMine, takeTheirs]) {
      expect(m.favorites).toEqual(['x']);
      expect(m.plans[WEEK].days[3].abend).toBeUndefined();
    }
  });

  it('gleiche Änderung auf beiden Seiten ist kein Konflikt; ohne Änderungen bleibt alles gleich', () => {
    const base = initialData();
    const change = (d: AppData) => (d.plans[WEEK].days[4].mittag = { recipeId: 'haehnchen-chili', cooked: true });
    expect(mergeData(base, edit(change), edit(change)).conflicts).toEqual([]);
    expect(dataFingerprint(mergeData(base, base, base).build())).toBe(dataFingerprint(base));
  });

  it('beschreibt gelöschte Einträge und Vorrat verständlich', () => {
    const base = edit((d) => (d.pantry = [{ ingredientId: 'tomate', amount: 300 }]));
    const mine = edit((d) => (d.pantry = [{ ingredientId: 'tomate', amount: 100 }]));
    const theirs = edit((d) => (d.pantry = [{ ingredientId: 'tomate', amount: 500 }]));
    const [c] = mergeData(base, mine, theirs).conflicts;
    expect(describeConflict(c, mine, theirs)).toEqual({
      what: `Vorrat: ${mine.ingredients.tomate.name}`,
      mine: '100 g',
      theirs: '500 g',
    });
  });
});
