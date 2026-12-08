import { describe, expect, it } from 'vitest';
import {
  offBrand,
  offNutrients,
  offPackGrams,
  offToIngredient,
  placementFromCategories,
  suggestTemplates,
} from '../off';
import { catalog } from './fixtures';
import { haferflockenHit, haferflockenOhneNaehrwerte, nutella } from './offFixtures';

const ingredients = [...catalog.ingredients.values()];
const hafer = catalog.ingredients.get('haferflocken')!;

describe('Open Food Facts: Nährwerte', () => {
  it('übernimmt Makros und rechnet Natrium von g in mg um', () => {
    const n = offNutrients(nutella);
    expect(n).toMatchObject({ kcal: 539, protein: 6.3, fat: 30.9, carbs: 57.5, sugar: 56.3, satFat: 10.6, fiber: 0 });
    expect(n.sodium).toBeCloseTo(42.8, 3);
    expect(n.vitC).toBeUndefined();
  });

  it('nimmt Salz / 2,5, wenn Natrium fehlt, und kJ, wenn kcal fehlt', () => {
    const n = offNutrients({ code: '1', nutriments: { 'energy-kj_100g': 418.4, salt_100g: 1 } });
    expect(n.kcal).toBe(100);
    expect(n.sodium).toBe(400);
  });

  it('rechnet Vitamine und Mineralstoffe in mg bzw. µg um', () => {
    const n = offNutrients({
      code: '1',
      nutriments: {
        'vitamin-c_100g': 0.012,
        'vitamin-d_100g': 0.0000025,
        folates_100g: 0.0002,
        calcium_100g: '0.12',
        'eicosapentaenoic-acid_100g': 0.5,
        'docosahexaenoic-acid_100g': 1,
      },
    });
    expect(n).toMatchObject({ vitC: 12, vitD: 2.5, folate: 200, calcium: 120, epaDha: 1500 });
  });
});

describe('Open Food Facts: Zutat übernehmen', () => {
  it('ohne Vorlage: fehlende Mikronährstoffe als unvollständig markiert', () => {
    const { ingredient, missing, packGrams } = offToIngredient(nutella);
    expect(ingredient).toMatchObject({
      id: '',
      name: 'Nutella (Ferrero)',
      barcode: '3017620422003',
      custom: true,
      partialNutrients: true,
      group: 'sonstiges',
      packs: [],
    });
    expect(ingredient.source).toContain('Open Food Facts 3017620422003');
    expect(missing).toContain('vitC');
    expect(missing).not.toContain('kcal');
    expect(ingredient.nutrients.vitC).toBe(0);
    expect(packGrams).toBe(400);
  });

  it('mit Vorlage: Packungswerte haben Vorrang, der Rest kommt von der Vorlage', () => {
    const { ingredient, missing } = offToIngredient(haferflockenHit, hafer);
    expect(missing).toEqual([]);
    expect(ingredient.partialNutrients).toBeUndefined();
    expect(ingredient.nutrients.kcal).toBe(368);
    expect(ingredient.nutrients.protein).toBe(13);
    expect(ingredient.nutrients.iron).toBe(hafer.nutrients.iron);
    expect(ingredient.group).toBe(hafer.group);
    expect(ingredient.shelfDays).toBe(hafer.shelfDays);
    expect(ingredient.name).toBe('Haferflocken (wurzener)');
    expect(ingredient.source).toContain(`wie ${hafer.name}`);
  });

  it('schlägt passende Startzutaten als Vorlage vor', () => {
    expect(suggestTemplates(haferflockenHit, ingredients)[0].id).toBe('haferflocken');
  });

  it('ordnet über Kategorien ein (Tiefkühl und Dose beachten)', () => {
    expect(placementFromCategories(['en:dairies', 'en:cheeses'])?.group).toBe('kaese');
    expect(placementFromCategories(['en:cereals-and-potatoes', 'en:rolled-oats', 'en:breakfast-cereals'])).toEqual({
      group: 'getreide',
      shop: 'Trockenware',
      shelfDays: 365,
    });
    expect(placementFromCategories(['en:vegetables', 'en:frozen-foods'])).toMatchObject({
      group: 'gemuese',
      shop: 'Tiefkühl',
    });
    expect(placementFromCategories(['en:beans', 'en:canned-foods'])).toMatchObject({ shop: 'Konserven' });
    expect(placementFromCategories(['en:spreads'])).toBeNull();
  });

  it('liest Packungsgröße und Marke aus beiden API-Formaten', () => {
    expect(offPackGrams(haferflockenOhneNaehrwerte)).toBe(500);
    expect(offPackGrams({ code: '1', product_quantity: 1, product_quantity_unit: 'kg' })).toBe(1000);
    expect(offPackGrams({ code: '1', product_quantity: 6, product_quantity_unit: 'pcs' })).toBeUndefined();
    expect(offBrand(haferflockenOhneNaehrwerte)).toBe('Crownfield');
    expect(offBrand(haferflockenHit)).toBe('wurzener');
  });
});
