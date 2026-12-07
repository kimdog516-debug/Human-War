/*
 * HUMAN WAR - game configuration.
 * Every tunable number in the game lives in this one file (design doc, section 0).
 * Percentages are written as fractions: 0.25 = 25%.
 */
window.HW = window.HW || {};

HW.CONFIG = {
  version: 1,
  saveKey: 'humanwar.save.v1',

  // --- Start of game (doc 3) ---
  start: {
    males: 5,
    females: 5,
    minAge: 18,
    maxAge: 25,
    food: 15,          // not fixed by the design doc; tune freely
    stage: 'savanna'
  },

  // --- Age groups (doc 3) --- maxAge is inclusive
  ageGroups: [
    { id: 'infant', label: 'Infants',  maxAge: 4 },
    { id: 'child',  label: 'Children', maxAge: 14 },
    { id: 'adult',  label: 'Adults',   maxAge: 39 },
    { id: 'elder',  label: 'Elders',   maxAge: Infinity }
  ],

  // --- Action points per person (doc 2-2) ---
  actionPoints: { infant: 0, child: 0.5, adult: 1, elder: 0.5 },

  // --- Actions (doc 2-2) ---
  actions: {
    gather: {
      cost: 1,              // AP per unit
      step: 0.5,            // AP can be assigned in half steps
      successRate: 0.9,
      foodPerAP: 1.5
    },
    hunt: {
      cost: 2,              // AP per hunter
      successRate: 0.5,
      foodPerHunter: 4,
      deathRate: 0.03,
      elderDeathMultiplier: 2,  // 40+ years old
      eligibleGroups: ['adult', 'elder'] // who can go hunting (adults are picked first)
    }
  },

  // --- Food (doc 2-3) ---
  food: {
    consumption: { infant: 0.3, child: 0.5, adult: 1, elder: 1 },
    storagePerPerson: 3,
    starvationDeathsPerFood: 1,             // 1 death per 1 missing food (rounded up)
    starvationOrder: ['infant', 'elder', 'child', 'adult'] // who dies first
  },

  // --- Combat power (doc 2-4) --- shown now, used in stage 3
  combat: { infant: 0, child: 0.3, adult: 1, elder: 0.3 },

  // --- Natural death per year (doc 3) ---
  mortality: {
    infant: 0.03,               // design doc: 0.05, lowered for growth
    child: 0.02,
    adult: 0.015,
    elderBase: 0.05,
    elderPerYearOver40: 0.01,   // 50 years old = 5% + 10% = 15%
    elderStartAge: 40,
    max: 0.95
  },

  // --- Births per year, by mother's age (doc 3) ---
  fertility: {
    bands: [
      { minAge: 15, maxAge: 25, rate: 0.40 }   // design doc: 0.25, raised for growth,
      { minAge: 26, maxAge: 29, rate: 0.20 }   // design doc: 0.12,
      { minAge: 30, maxAge: 34, rate: 0.01 }
    ],
    needsAdultMale: true,
    lowFoodMultiplier: 0.5,     // when stored food < population
    twinRate: 0.03,
    maleRate: 0.5
  },

  // --- Stages (doc 5) --- only the savanna is playable in stage 1
  stages: [
    { id: 'savanna',   name: 'East African Savanna', popLimit: 30 },
    { id: 'levant',    name: 'Levant',               popLimit: 60 },
    { id: 'seasia',    name: 'Southeast Asian Coast', popLimit: 100 },
    { id: 'europe',    name: 'Ice Age Europe',       popLimit: 150 },
    { id: 'beringia',  name: 'Bering Land Bridge',   popLimit: 200 }
  ],

  // --- UI ---
  ui: {
    logLimit: 200,           // how many log lines are kept
    maxFiguresInScene: 60    // tribe figures drawn in the savanna picture
  }
};
