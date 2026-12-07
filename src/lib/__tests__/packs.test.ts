import { describe, expect, it } from 'vitest';
import { applyPackChanges, defaultUseUp, mustUseUp, noticeableLeftover, packAdjustments, packFit } from '../packs';
import type { RecipeIngredient } from '../../types';
import { catalog } from './fixtures';

const ing = (id: string) => catalog.ingredients.get(id)!;

describe('Packungen aufbrauchen', () => {
  it('braucht Frisches und Konserven auf, Lagerware und Grundvorrat nicht', () => {
    expect(defaultUseUp(ing('rinderhack'))).toBe(true);
    expect(defaultUseUp(ing('passiertetomaten'))).toBe(true);
    expect(defaultUseUp(ing('basmati'))).toBe(false);
    expect(defaultUseUp(ing('jodsalz'))).toBe(false);
    expect(defaultUseUp(ing('tortilla'))).toBe(false);
    expect(mustUseUp({}, ing('kapern'))).toBe(false);
    expect(mustUseUp({}, ing('schweinefilet'))).toBe(false);
    expect(mustUseUp({ useUp: false }, ing('rinderhack'))).toBe(false);
    expect(mustUseUp({}, { ...ing('basmati'), useUp: true })).toBe(true);
  });

  it('wählt die Packung mit dem kleinsten Rest und meldet nur unbrauchbare Reste', () => {
    const hack = ing('rinderhack');
    expect(packFit(hack, 500)).toMatchObject({ count: 1, leftover: 0 });
    expect(packFit(hack, 505)).toMatchObject({ count: 1, leftover: 0 });
    const fit = packFit(hack, 400)!;
    expect(fit.leftover).toBe(100);
    expect(noticeableLeftover(fit, 400)).toBe(true);
    // 240 g Rest reichen für ein weiteres Gericht mit 260 g
    expect(noticeableLeftover(packFit(hack, 260), 260)).toBe(false);
  });

  it('rundet auf ganze Packungen: Frisches höchstens ±25 %, Fleisch immer', () => {
    const list: RecipeIngredient[] = [
      { ingredientId: 'zucchini', amount: 400, role: 'veg' },
      { ingredientId: 'haehnchenbrust', amount: 300, role: 'protein' },
      { ingredientId: 'paprika', amount: 300, role: 'veg' },
      { ingredientId: 'basmati', amount: 150, role: 'carb' },
      { ingredientId: 'rucola', amount: 100, role: 'veg', useUp: false },
    ];
    const { changes, kept } = packAdjustments(list, ing);
    expect(changes.map((c) => [c.ingredientId, c.to])).toEqual([
      ['zucchini', 500],
      ['haehnchenbrust', 600],
    ]);
    expect(kept.map((k) => k.ingredientId)).toEqual(['paprika']);
    expect(applyPackChanges(list, changes).map((i) => i.amount)).toEqual([500, 600, 300, 150, 100]);
  });
});
