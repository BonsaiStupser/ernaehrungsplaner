/**
 * Rechnet den mitgelieferten 4-Wochen-Plan für beide Standardpersonen durch und gibt
 * Tageswerte und Wochenschnitte gegenüber den Referenzwerten aus.
 *
 *   npx tsx scripts/analyze-plan.ts            # Übersicht
 *   npx tsx scripts/analyze-plan.ts --days     # zusätzlich jeder Tag
 */
import { SEED_INGREDIENTS, SEED_RECIPES } from '../src/data/seed';
import { buildBasePlan } from '../src/data/basePlan';
import { BASE_PLAN_START, DEFAULT_PERSONS } from '../src/data/defaults';
import { buildCatalog } from '../src/lib/catalog';
import { addDays } from '../src/lib/dates';
import { NUTRIENT_META, zeroNutrients, addInto } from '../src/lib/nutrition';
import { computeWeek } from '../src/lib/portions';
import { NUTRIENT_KEYS } from '../src/types';

const catalog = buildCatalog(SEED_INGREDIENTS, SEED_RECIPES);
const missing = SEED_RECIPES.flatMap((r) =>
  r.ingredients.filter((i) => !catalog.ingredients.has(i.ingredientId)).map((i) => `${r.id}: ${i.ingredientId}`),
);
if (missing.length) {
  console.error('Unbekannte Zutaten:', missing);
  process.exit(1);
}

const plans = buildBasePlan(BASE_PLAN_START, addDays);
const showDays = process.argv.includes('--days');

for (const person of DEFAULT_PERSONS) {
  const total = zeroNutrients();
  let n = 0;
  console.log(`\n=== ${person.name} ===`);
  for (const plan of plans) {
    const week = computeWeek(plan, DEFAULT_PERSONS, catalog);
    addInto(total, week.average[person.id], week.plannedDays[person.id]);
    n += week.plannedDays[person.id];
    const avg = week.average[person.id];
    console.log(
      `${plan.weekStart}: ${Math.round(avg.kcal)} kcal, P ${Math.round(avg.protein)} g, F ${Math.round(avg.fat)} g, KH ${Math.round(avg.carbs)} g, Bal ${Math.round(avg.fiber)} g, Na ${Math.round(avg.sodium)} mg`,
    );
    if (showDays) {
      for (const d of week.days) {
        const pd = d.persons.find((x) => x.personId === person.id)!;
        console.log(
          `   ${d.date} ${Math.round(pd.nutrients.kcal)}/${pd.targets.kcal} kcal  P ${Math.round(pd.nutrients.protein)}/${pd.targets.protein}  Teller ${Math.round(pd.share * 100)} %${pd.limited ? '  BEGRENZT' : ''}`,
        );
      }
    }
  }
  const avg = addInto(zeroNutrients(), total, 1 / n);
  const targets = (await import('../src/lib/targets')).computeTargets(person, BASE_PLAN_START);
  console.log(`\nZiel: ${targets.kcal} kcal, ${targets.protein} g Protein (BMR ${targets.bmr}, TDEE ${targets.tdee})`);
  console.log('4-Wochen-Schnitt pro Tag:');
  for (const k of NUTRIENT_KEYS) {
    const t = targets.nutrients[k];
    const meta = NUTRIENT_META[k];
    const v = avg[k];
    const pct = t?.min ? ` (${Math.round((v / t.min) * 100)} % von ${t.min.toFixed(meta.decimals)})` : '';
    const over = t?.max && v > t.max ? `  ÜBER MAX ${t.max.toFixed(0)}` : '';
    const low = t?.min && v < t.min * 0.9 ? '  NIEDRIG' : '';
    console.log(`  ${meta.label.padEnd(24)} ${v.toFixed(meta.decimals).padStart(8)} ${meta.unit}${pct}${low}${over}`);
  }
}
