import type { Person, ShoppingSettings } from '../types';

/**
 * Neutrale Startwerte für den ersten Start. Die eigenen Angaben trägt man unter „Personen“ ein;
 * sie liegen danach nur in der Speicherdatei im Browser.
 */
export const DEFAULT_PERSONS: Person[] = [
  {
    id: 'p1',
    name: 'Person 1',
    sex: 'm',
    birthYear: 1990,
    heightCm: 180,
    weightKg: 80,
    pal: 1.5,
    deficitKcal: 0,
    proteinPerKg: 1.0,
    fatMinPerKg: 0.8,
    fiberTarget: 30,
    menstruating: false,
    extras: [],
    weightLog: [],
    placeholder: true,
  },
  {
    id: 'p2',
    name: 'Person 2',
    sex: 'w',
    birthYear: 1990,
    heightCm: 166,
    weightKg: 63,
    pal: 1.5,
    deficitKcal: 0,
    proteinPerKg: 1.0,
    fatMinPerKg: 0.8,
    fiberTarget: 30,
    menstruating: true,
    extras: [],
    weightLog: [],
    placeholder: true,
  },
];

export const DEFAULT_SHOPPING: ShoppingSettings = {
  store: 'günstigster',
  mainTripDay: -2,
  freshTripDay: 2,
  freshTripEnabled: true,
};

/** Erster Montag des mitgelieferten 4-Wochen-Plans */
export const BASE_PLAN_START = '2026-12-07';
