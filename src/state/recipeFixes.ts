/**
 * Textkorrekturen an Rezepten, die sowohl für die Startdaten als auch für gespeicherte (auch geänderte)
 * Rezepte gelten. Werden von der Datenmigration und vom Pflegeskript für recipes.json genutzt.
 */

/** Bulgur gibt es nicht mehr, überall Couscous: alte Rezept-ID → neue Rezept-ID */
export const BULGUR_RECIPES: Record<string, string> = {
  'kabeljau-tomatensauce-oliven-bulgur': 'kabeljau-tomatensauce-oliven-couscous',
  'schweinefilet-spiesse-bulgursalat': 'schweinefilet-spiesse-couscoussalat',
  'gefuellte-paprika-linsen-bulgur-feta': 'gefuellte-paprika-linsen-couscous-feta',
};

/** Couscous quillt in 5 statt 10 Minuten und braucht nur die gleiche Menge Wasser. */
export function bulgurToCouscous(text: string): string {
  return text
    .replace(
      /Bulgur mit der doppelten Menge Wasser und der Gemüsebrühe aufkochen, vom Herd nehmen und zugedeckt 10 Minuten quellen lassen\./,
      'Gemüsebrühe in der gleichen Menge kochendem Wasser auflösen, über den Couscous gießen, zugedeckt 5 Minuten quellen lassen und mit einer Gabel auflockern.',
    )
    .replace(
      /Bulgur mit der (?:gleichen|doppelten) Menge kochendem (Salzw|W)asser (?:übergießen und )?10 Minuten (?:zugedeckt )?quellen lassen/g,
      'Couscous mit der gleichen Menge kochendem $1asser übergießen und zugedeckt 5 Minuten quellen lassen',
    )
    .replace(/Bulgur/g, 'Couscous')
    .replace(/bulgur/g, 'couscous');
}

/** Keine Light-Produkte mehr: Frischkäse, Mozzarella und Kokosmilch in normaler Variante */
export function removeLight(text: string): string {
  return text.replace(/ light\b/g, '');
}

/** Hinweise zum Salzsparen entfallen: Rezepte werden normal gewürzt. */
export function removeSaltSaving(text: string): string {
  return text
    .replace(/\s*Salz sparen: [^.]*\./g, '')
    .replace(/\s*Aufschnitt enthält viel Salz – an diesem Tag mittags und abends sparsam salzen\.?/g, '')
    .replace(/mageres Rinderhack/g, 'Rinderhack')
    .trim();
}

/**
 * Normale Salzmengen (Version 5): Salz und Brühpulver waren in den Startrezepten um etwa 40 % gekürzt.
 * Rezept → Zutat → [bisherige Menge, normale Menge], jeweils für 2 Portionen. In geänderten Rezepten
 * wird nur angepasst, wo noch genau die bisherige Menge steht.
 */
export const NORMAL_SALT: Record<string, Record<string, [number, number]>> = {
  'ruehrei-spinat-tomate': { jodsalz: [1.2, 2] },
  'shakshuka-feta': { jodsalz: [1.2, 2] },
  'omelett-champignon-paprika-bergkaese': { jodsalz: [1.2, 2] },
  'brot-ruehrei-avocado': { jodsalz: [1.2, 2] },
  'fruehstuecks-burrito': { jodsalz: [0.6, 1] },
  'avocado-ei-toast-huettenkaese': { jodsalz: [0.6, 1] },
  'brokkoli-frittata-parmesan': { jodsalz: [1, 1.5] },
  'eier-muffins-spinat-feta': { jodsalz: [0.6, 1] },
  'brot-kraeuterquark-ei-tomate': { jodsalz: [1, 1.5] },
  'huevos-rancheros': { jodsalz: [1, 1.5] },
  'ofenlachs-zitronenkartoffeln-bohnen': { jodsalz: [1.8, 3] },
  'rinderhack-linsen-bolognese': { jodsalz: [1.8, 3] },
  'puten-wrap-hummus': { jodsalz: [1.2, 2] },
  'kabeljau-tomatensauce-oliven-couscous': { gemuesebruehe: [2, 3], jodsalz: [1, 1.5] },
  'haehnchen-chili': { jodsalz: [1.4, 2.5] },
  'rinder-koefte-couscous': { jodsalz: [1.6, 2.5] },
  'rindersteak-ofengemuese-kartoffeln': { jodsalz: [1.8, 3] },
  'haehnchen-caesar-salat': { jodsalz: [1.2, 2] },
  'schweinefilet-senf-joghurt-rosenkohl': { gemuesebruehe: [2, 3], jodsalz: [1.2, 2] },
  'rote-linsen-dal-spinat-eier': { jodsalz: [1.6, 2.5] },
  'ofen-makrele-rotebete-kartoffelsalat': { jodsalz: [1.6, 2.5] },
  'garnelen-zucchini-pasta': { jodsalz: [1.2, 2] },
  'burrito-bowl-rinderhack': { jodsalz: [1.4, 2.5] },
  'puten-gyros-tzatziki': { jodsalz: [2.2, 3.5] },
  'ofenforelle-mandeln-quinoa': { jodsalz: [1.4, 2.5] },
  'linsensalat-feta-paprika-eier': { jodsalz: [1.2, 2] },
  'rindergulasch-paprika-vknudeln': { jodsalz: [1.6, 2.5] },
  'thunfisch-bohnen-salat': { jodsalz: [0.6, 1] },
  'haehnchen-fajitas-guacamole': { jodsalz: [1.4, 2.5] },
  'gefuellte-suesskartoffel-huettenkaese': { jodsalz: [1, 1.5] },
  'schweinefilet-pilz-joghurt-spaetzle': { gemuesebruehe: [2, 3], jodsalz: [1, 1.5] },
  'haehnchen-couscous-salat-granatapfel': { jodsalz: [1.6, 2.5] },
  'seelachs-kraeuter-senf-kruste': { jodsalz: [1.2, 2] },
  'rinderhack-spitzkohl-pfanne': { jodsalz: [1.6, 2.5] },
  'putenbrust-ratatouille-hirse': { jodsalz: [1.6, 2.5] },
  'lachs-belugalinsen-fenchel': { gemuesebruehe: [2, 3], jodsalz: [1, 1.5] },
  'haehnchen-pesto-vknudeln': { jodsalz: [1.2, 2] },
  'spanische-tortilla-paprika-salat': { jodsalz: [1.6, 2.5] },
  'haehnchen-tikka-blumenkohl-naan': { jodsalz: [1.6, 2.5] },
  'pasta-con-le-sarde': { jodsalz: [1, 1.5] },
  'schweinefilet-spiesse-couscoussalat': { jodsalz: [1.6, 2.5] },
  'haehnchen-paella': { gemuesebruehe: [6, 10], jodsalz: [0.8, 1.5] },
  'seehecht-zitronen-kapern-suesskartoffel': { jodsalz: [1.2, 2] },
  'gefuellte-paprika-linsen-couscous-feta': { jodsalz: [1.2, 2] },
  'lachs-frikadellen-dill-joghurt': { jodsalz: [1.6, 2.5] },
  'bohnen-quesadillas-huettenkaese': { jodsalz: [0.6, 1] },
  'rinder-geschnetzeltes-champignons': { jodsalz: [1.2, 2] },
  'haehnchen-quinoa-salat-suesskartoffel-feta': { jodsalz: [1.2, 2] },
  'garnelen-tacos-krautsalat': { jodsalz: [1.4, 2.5] },
  'lachs-ofenpfanne-kuerbis-fenchel': { jodsalz: [1.6, 2.5] },
  'schweinefilet-apfelrotkohl-kloesse': { gemuesebruehe: [2, 3], jodsalz: [1.6, 2.5] },
  'edamame-chili': { jodsalz: [1, 1.5] },
  'eier-paprika-kraeuterdip': { jodsalz: [0.6, 1] },
  'geroestete-kichererbsen-milch': { jodsalz: [0.6, 1] },
};

/**
 * Kleinere Fleischpackungen (Version 8): Pute gab es nur als 800-g-, Hähnchen als 600-g-Packung, und Fleisch wird
 * immer als ganze Packung verbraucht – das ergab 400 g bzw. 300 g pro Person. Jetzt je 400 g für 2 Portionen.
 * Zutat → [bisherige Menge, neue Menge]; in geänderten Rezepten nur, wo noch genau die bisherige Menge steht.
 */
export const SMALLER_MEAT: Record<string, [number, number]> = {
  putenbrust: [800, 400],
  haehnchenbrust: [600, 400],
};

/** Putenhack gibt es nicht mehr (Version 9): Das Chili wird mit Hähnchenbrust in kleinen Würfeln gekocht. */
export const NO_TURKEY_MINCE = { from: 'putenhack', to: 'haehnchenbrust' } as const;

export function turkeyMinceToChicken(text: string): string {
  return text
    .replace(/Putenhack krümelig anbraten/g, 'Hähnchenwürfel rundum anbraten')
    .replace(/Putenhackfleisch|Putenhack/g, 'Hähnchen');
}

/**
 * Griechischer Joghurt im 150-g-Becher (Version 10): Die Joghurt-Snacks haben 300 statt 500 g (150 g pro Person),
 * andere Rezepte sind auf ganze Becher gerundet (höchstens ±25 %). Rezept → [bisherige Menge, neue Menge] für
 * 2 Portionen; in geänderten Rezepten nur, wo noch genau die bisherige Menge steht.
 */
export const YOGURT_CUPS: { pack: { amount: number; price: number }; recipes: Record<string, [number, number]> } = {
  pack: { amount: 150, price: 0.59 },
  recipes: {
    'shakshuka-feta': [160, 150],
    'joghurt-quark-bowl-birne-pekan': [250, 300],
    'haehnchen-chili': [120, 150],
    'rinder-koefte-couscous': [200, 150],
    'schweinefilet-senf-joghurt-rosenkohl': [120, 150],
    'puten-gyros-tzatziki': [200, 150],
    'schweinefilet-pilz-joghurt-spaetzle': [120, 150],
    'rinderhack-spitzkohl-pfanne': [120, 150],
    'haehnchen-tikka-blumenkohl-naan': [120, 150],
    'gefuellte-paprika-linsen-couscous-feta': [200, 150],
    'lachs-frikadellen-dill-joghurt': [160, 150],
    'rinder-geschnetzeltes-champignons': [120, 150],
    'garnelen-tacos-krautsalat': [120, 150],
    'griech-joghurt-mandarine-kuerbiskerne': [500, 300],
    'griech-joghurt-walnuss-zimt': [500, 300],
    'griech-joghurt-honig-pistazien': [500, 300],
    'griech-joghurt-apfel-zimt': [500, 300],
  },
};
