import type { Slot, WeekPlan } from '../types';

/** Der ursprüngliche 4-Wochen-Plan (Frühstück, Mittag, Abend, Snack je Tag). */
const WEEKS: [string, string, string, string][][] = [
  [
    [
      'skyr-bowl-heidelbeer-walnuss',
      'haehnchen-gemuese-pfanne-vollkornreis',
      'ofenlachs-zitronenkartoffeln-bohnen',
      'magerquark-apfel-zimt',
    ],
    ['ruehrei-spinat-tomate', 'rinderhack-linsen-bolognese', 'tofu-erdnuss-curry', 'huettenkaese-gurke-radieschen'],
    ['overnight-oats-himbeer-chia', 'puten-wrap-hummus', 'kabeljau-tomatensauce-oliven-couscous', 'edamame-chili'],
    ['protein-pancakes-beeren', 'putenhack-chili', 'rinder-koefte-couscous', 'skyr-kiwi'],
    [
      'brot-huettenkaese-raeucherlachs',
      'quinoa-bowl-garnelen-avocado',
      'rindersteak-ofengemuese-kartoffeln',
      'eier-paprika-kraeuterdip',
    ],
    ['shakshuka-feta', 'haehnchen-caesar-salat', 'schweinefilet-senf-joghurt-rosenkohl', 'schoko-quark-himbeer'],
    [
      'protein-porridge-banane-erdnuss',
      'rote-linsen-dal-spinat-eier',
      'ofen-makrele-rotebete-kartoffelsalat',
      'griech-joghurt-mandarine-kuerbiskerne',
    ],
  ],
  [
    ['bircher-muesli-apfel-haselnuss', 'haehnchen-teriyaki', 'garnelen-zucchini-pasta', 'skyr-kirschen'],
    [
      'omelett-champignon-paprika-bergkaese',
      'burrito-bowl-rinderhack',
      'sesam-tofu-pakchoi-soba',
      'huettenkaese-ananas',
    ],
    [
      'skyr-mango-granatapfel-pistazie',
      'puten-gyros-tzatziki',
      'ofenforelle-mandeln-quinoa',
      'huettenkaese-kraeuterdip-gemuesesticks',
    ],
    [
      'brot-ruehrei-avocado',
      'linsensalat-feta-paprika-eier',
      'rindergulasch-paprika-vknudeln',
      'magerquark-kakao-banane',
    ],
    ['hafer-quark-waffeln-erdbeer', 'thunfisch-bohnen-salat', 'haehnchen-fajitas-guacamole', 'proteinshake-milch'],
    ['fruehstuecks-burrito', 'gefuellte-suesskartoffel-huettenkaese', 'lachs-poke-bowl', 'griech-joghurt-walnuss-zimt'],
    [
      'protein-porridge-birne-walnuss',
      'haehnchen-gemuese-suppe-graupen',
      'schweinefilet-pilz-joghurt-spaetzle',
      'geroestete-kichererbsen-milch',
    ],
  ],
  [
    [
      'skyr-pfirsich-mandel',
      'haehnchen-couscous-salat-granatapfel',
      'seelachs-kraeuter-senf-kruste',
      'magerquark-beeren-leinsamen',
    ],
    [
      'avocado-ei-toast-huettenkaese',
      'rinderhack-spitzkohl-pfanne',
      'tempeh-bowl-erdnussdressing',
      'huettenkaese-tomate-basilikum',
    ],
    ['chia-skyr-pudding-kiwi', 'putenbrust-ratatouille-hirse', 'lachs-belugalinsen-fenchel', 'eier-senf-radieschen'],
    [
      'overnight-oats-schoko-kirsch',
      'minestrone-weisse-bohnen-huettenkaese-brot',
      'rinder-stir-fry-cashews-reisnudeln',
      'skyr-granatapfel',
    ],
    [
      'brokkoli-frittata-parmesan',
      'haehnchen-pesto-vknudeln',
      'garnelen-curry-kokos-zuckerschoten',
      'kakao-proteinshake',
    ],
    [
      'broetchen-frischkaese-putenbrust',
      'spanische-tortilla-paprika-salat',
      'haehnchen-tikka-blumenkohl-naan',
      'griech-joghurt-honig-pistazien',
    ],
    [
      'banana-bread-porridge',
      'pasta-con-le-sarde',
      'schweinefilet-spiesse-couscoussalat',
      'putenroellchen-frischkaese-gurke',
    ],
  ],
  [
    [
      'skyr-granola-banane-leinsamen',
      'haehnchen-paella',
      'seehecht-zitronen-kapern-suesskartoffel',
      'skyr-heidelbeeren',
    ],
    [
      'eier-muffins-spinat-feta',
      'rindfleisch-pho',
      'gefuellte-paprika-linsen-couscous-feta',
      'huettenkaese-paprika-leinoel',
    ],
    [
      'overnight-oats-apfel-zimt-walnuss',
      'haehnchen-satay-gurkensalat',
      'lachs-frikadellen-dill-joghurt',
      'quark-schoko-mousse-orange',
    ],
    [
      'brot-kraeuterquark-ei-tomate',
      'bohnen-quesadillas-huettenkaese',
      'rinder-geschnetzeltes-champignons',
      'eier-kirschtomaten-huettenkaese',
    ],
    [
      'protein-porridge-heidelbeer-mandelmus',
      'haehnchen-quinoa-salat-suesskartoffel-feta',
      'garnelen-tacos-krautsalat',
      'edamame-sesam',
    ],
    ['huevos-rancheros-light', 'gebratener-reis-ei-tofu', 'vollkornpizza-haehnchen', 'griech-joghurt-apfel-zimt'],
    [
      'joghurt-quark-bowl-birne-pekan',
      'lachs-ofenpfanne-kuerbis-fenchel',
      'schweinefilet-apfelrotkohl-kloesse',
      'kakao-proteinshake',
    ],
  ],
];

const SLOT_ORDER: Slot[] = ['fruehstueck', 'mittag', 'abend', 'snack'];

/** Erzeugt den 4-Wochen-Plan ab dem angegebenen Montag. */
export function buildBasePlan(firstMonday: string, addDays: (iso: string, n: number) => string): WeekPlan[] {
  return WEEKS.map((week, w) => ({
    weekStart: addDays(firstMonday, w * 7),
    note: `Woche ${w + 1} aus dem 4-Wochen-Plan`,
    days: week.map((ids) => Object.fromEntries(ids.map((recipeId, i) => [SLOT_ORDER[i], { recipeId }]))),
  }));
}
