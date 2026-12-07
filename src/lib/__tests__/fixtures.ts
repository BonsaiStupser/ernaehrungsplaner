import { SEED_INGREDIENTS, SEED_RECIPES } from '../../data/seed';
import { DEFAULT_PERSONS, DEFAULT_SHOPPING } from '../../data/defaults';
import { buildCatalog } from '../catalog';
import type { WeekPlan } from '../../types';

export const catalog = buildCatalog(SEED_INGREDIENTS, SEED_RECIPES);
export const persons = structuredClone(DEFAULT_PERSONS);
export const shopping = { ...DEFAULT_SHOPPING };

export function weekWith(days: WeekPlan['days'], weekStart = '2026-12-07'): WeekPlan {
  const all = Array.from({ length: 7 }, (_, i) => days[i] ?? {});
  return { weekStart, days: all };
}
