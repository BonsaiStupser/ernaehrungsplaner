// Gekürzte echte Antworten von Open Food Facts (Daten unter ODbL), Stand Dezember 2026
import type { OffProduct } from '../off';

/** Produkt-API: Nutella 400 g */
export const nutella: OffProduct = {
  brands: 'Ferrero, Nutella',
  categories_tags: [
    'en:breakfasts',
    'en:desserts',
    'en:spreads',
    'en:sweet-spreads',
    'fr:pates-a-tartiner',
    'en:chocolate-spreads',
    'en:hazelnut-spreads',
    'en:cocoa-and-hazelnuts-spreads',
  ],
  code: '3017620422003',
  nutriments: {
    'added-sugars_100g': 52.13,
    carbohydrates_100g: 57.5,
    'energy-kcal_100g': 539,
    'energy-kj_100g': 2252,
    energy_100g: 2252,
    fat_100g: 30.9,
    fiber_100g: 0,
    'fruits-vegetables-legumes-estimate-from-ingredients_100g': 0,
    'fruits-vegetables-nuts-estimate-from-ingredients_100g': 13,
    'nova-group_100g': 4,
    proteins_100g: 6.3,
    salt_100g: 0.107,
    'saturated-fat_100g': 10.6,
    sodium_100g: 0.0428,
    sugars_100g: 56.3,
  },
  product_name: 'Nutella',
  product_name_de: 'Nutella',
  product_quantity: 400,
  product_quantity_unit: 'g',
  quantity: '400 g e',
};

/** Such-API: Haferflocken (Marke als Liste mit Präfix, Kategorien unter „categories“) */
export const haferflockenHit: OffProduct = {
  code: '0884671126722',
  product_name: 'Haferflocken',
  product_name_de: 'Haferflocken',
  brands: ['xx:wurzener'],
  categories: [
    'en:plant-based-foods-and-beverages',
    'en:plant-based-foods',
    'en:breakfasts',
    'en:cereals-and-potatoes',
    'en:cereals-and-their-products',
    'en:breakfast-cereals',
    'en:flakes',
    'en:cereal-flakes',
    'en:rolled-flakes',
    'en:rolled-oats',
  ],
  nutriments: {
    'energy-kcal_100g': 368.0,
    'energy-kj_100g': 1551.9,
    fat_100g: 6.5,
    'saturated-fat_100g': 1.4,
    carbohydrates_100g: 60.0,
    sugars_100g: 1.0,
    proteins_100g: 13.0,
    fiber_100g: 8.8,
    salt_100g: 0.01,
    sodium_100g: 0.004,
  },
  image_front_small_url: 'https://images.openfoodfacts.org/images/products/088/467/112/6722/front_de.5.200.jpg',
};

/** Produkt-API: Haferflocken ohne Nährwerte, Menge als Text */
export const haferflockenOhneNaehrwerte: OffProduct = {
  brands: 'Crownfield',
  categories_tags: [
    'en:plant-based-foods-and-beverages',
    'en:plant-based-foods',
    'en:breakfasts',
    'en:cereals-and-potatoes',
    'en:cereals-and-their-products',
    'en:breakfast-cereals',
    'en:flakes',
    'en:cereal-flakes',
    'en:extruded-flakes',
    'en:oats-and-their-products',
    'en:rolled-flakes',
    'en:rolled-cereal-flakes',
    'en:rolled-oats',
  ],
  code: '20223360',
  product_name: 'Haferflocken',
  product_name_de: 'Haferflocken',
  product_quantity: '500',
  product_quantity_unit: 'g',
  quantity: '500g',
};
