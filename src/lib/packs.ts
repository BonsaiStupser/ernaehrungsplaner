import type { Ingredient, RecipeIngredient } from '../types';

/**
 * Standard, ob eine angebrochene Packung im Rezept aufgebraucht werden muss: frische Zutaten (bis 14 Tage haltbar)
 * und Konserven ja; Lagerware wie Reis, Couscous oder Nudeln, Brot und Tortillas und der Grundvorrat nein.
 * Einzelne Zutaten (z. B. Kapern im Glas, Schweinefilet nach Gewicht) legen es in den Startdaten selbst fest.
 */
export function defaultUseUp(ing: Ingredient): boolean {
  if (ing.staple || ing.group === 'brot') return false;
  return ing.shop === 'Konserven' || ing.shelfDays <= 14;
}

/** Fleisch wird immer in ganzen Packungen verwendet, auch wenn sich die Menge dafür stärker ändert. */
const MEAT_GROUPS = new Set(['gefluegel', 'rind', 'lamm', 'schwein']);

/** Einstellung im Rezept vor Einstellung der Zutat vor Standard. */
export function mustUseUp(ri: Pick<RecipeIngredient, 'useUp'>, ing: Ingredient | undefined): boolean {
  if (!ing) return false;
  return ri.useUp ?? ing.useUp ?? defaultUseUp(ing);
}

export interface PackFit {
  packAmount: number;
  count: number;
  leftover: number;
}

/**
 * Passende Packungen für eine Menge: die Packungsgröße mit dem kleinsten Rest (bei Gleichstand die
 * größere Packung, also weniger Stück). 2 % Toleranz, damit 505 g keine zweite 500-g-Packung auslösen.
 */
export function packFit(ing: Ingredient, amount: number): PackFit | undefined {
  const sizes = [...new Set(ing.packs.map((p) => p.amount))].filter((a) => a > 0);
  if (!sizes.length || amount <= 0) return undefined;
  let best: PackFit | undefined;
  for (const packAmount of sizes) {
    const count = Math.max(1, Math.ceil(amount / packAmount - 0.02));
    const leftover = Math.max(0, count * packAmount - amount);
    if (
      !best ||
      leftover < best.leftover - 1e-9 ||
      (Math.abs(leftover - best.leftover) < 1e-9 && packAmount > best.packAmount)
    )
      best = { packAmount, count, leftover };
  }
  return best;
}

/**
 * Ein Rest lohnt einen Hinweis, wenn er spürbar ist (über 10 % der Packung und über 10 g), aber nicht für ein
 * weiteres Gericht dieser Größe reicht. Große Reste wandern ins nächste Rezept (bzw. in den Tiefkühler).
 */
export function noticeableLeftover(fit: PackFit | undefined, amount: number): boolean {
  return !!fit && fit.leftover > 10 && fit.leftover > fit.packAmount * 0.1 && fit.leftover < amount * 0.8;
}

/** Höchstens so viel darf eine Menge beim Anpassen an ganze Packungen nach oben oder unten wandern. */
export const MAX_PACK_CHANGE = 0.25;

export interface PackChange {
  ingredientId: string;
  from: number;
  to: number;
  packAmount: number;
  count: number;
}

export interface PackKeep {
  ingredientId: string;
  amount: number;
  leftover: number;
  /** 'reicht': Rest reicht für ein weiteres Gericht; 'zu-viel': Anpassung würde das Rezept zu stark ändern */
  reason: 'reicht' | 'zu-viel';
}

/**
 * Schlägt für ein Rezept ganze Packungen vor: Jede Zutat, die aufgebraucht werden soll, wird auf das nächste
 * Vielfache einer Packungsgröße gerundet, wenn sich die Menge dabei um höchstens 25 % ändert. Fleisch wird
 * auch darüber hinaus auf ganze Packungen aufgerundet. Andere größere Reste bleiben (im Wochenplan je Mahlzeit
 * anpassbar) und werden gemeldet.
 */
export function packAdjustments(
  ingredients: RecipeIngredient[],
  lookup: (id: string) => Ingredient | undefined,
): { changes: PackChange[]; kept: PackKeep[] } {
  const changes: PackChange[] = [];
  const kept: PackKeep[] = [];
  const counts = new Map<string, number>();
  for (const ri of ingredients) counts.set(ri.ingredientId, (counts.get(ri.ingredientId) ?? 0) + 1);
  for (const ri of ingredients) {
    const ing = lookup(ri.ingredientId);
    if (!ing || !mustUseUp(ri, ing) || counts.get(ri.ingredientId)! > 1) continue;
    const amount = ri.amount;
    const fit = packFit(ing, amount);
    if (!fit || fit.leftover <= Math.max(10, fit.packAmount * 0.05)) continue;
    let best: { to: number; packAmount: number; count: number } | undefined;
    for (const packAmount of new Set(ing.packs.map((p) => p.amount).filter((a) => a > 0))) {
      for (const count of [Math.floor(amount / packAmount), Math.ceil(amount / packAmount)]) {
        if (count < 1) continue;
        const to = count * packAmount;
        if (!best || Math.abs(to - amount) < Math.abs(best.to - amount) - 1e-9) best = { to, packAmount, count };
      }
    }
    if (best && Math.abs(best.to - amount) / amount <= MAX_PACK_CHANGE + 1e-9) {
      if (best.to !== amount) changes.push({ ingredientId: ri.ingredientId, from: amount, ...best });
    } else if (MEAT_GROUPS.has(ing.group)) {
      const up = packFit(ing, amount)!;
      changes.push({
        ingredientId: ri.ingredientId,
        from: amount,
        to: up.count * up.packAmount,
        packAmount: up.packAmount,
        count: up.count,
      });
    } else {
      kept.push({
        ingredientId: ri.ingredientId,
        amount,
        leftover: fit.leftover,
        reason: fit.leftover >= amount * 0.8 ? 'reicht' : 'zu-viel',
      });
    }
  }
  return { changes, kept };
}

/** Wendet Packungsvorschläge auf eine Zutatenliste an. */
export function applyPackChanges(ingredients: RecipeIngredient[], changes: PackChange[]): RecipeIngredient[] {
  if (!changes.length) return ingredients;
  return ingredients.map((ri) => {
    const c = changes.find((x) => x.ingredientId === ri.ingredientId && x.from === ri.amount);
    return c ? { ...ri, amount: c.to } : ri;
  });
}
