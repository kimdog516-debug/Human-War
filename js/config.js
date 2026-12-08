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
      foodPerAP: 1.3        // design doc: 1.5, lowered so food is tight and hunting matters
    },
    // Hunting is split in two (change requested after stage 1).
    // Hunters for both kinds come from the same people; nobody hunts twice in a year.
    hunterGroups: ['adult', 'elder'],   // who can go hunting (adults are picked first)
    elderDeathMultiplier: 2,            // 40+ years old
    smallHunt: {
      cost: 1,              // AP per hunter
      successRate: 0.6,     // gathering is 90%
      foodPerHunter: 2.5,   // gathering gives 1.2 per AP
      deathRate: 0.01,
      // A trained hunter does better (job 'hunter'):
      hunterSuccessAdd: 0.15,
      hunterFoodMultiplier: 1.4,
      hunterDeathMultiplier: 0.5
    },
    bigHunt: {
      cost: 2,              // AP per hunter
      minHunters: 4,        // a party smaller than this can't go
      successRate: 0.25,    // with the minimum party
      successPerExtraHunter: 0.05,
      maxSuccessRate: 0.7,
      onlyJob: 'hunter',    // only trained hunters can go on a big-game hunt
      food: 60,             // one big animal, shared by the whole tribe (each stage sets its own)
      deathRate: 0.08,      // per hunter, every hunt
      hunterDeathMultiplier: 1
    }
  },

  // --- Jobs and apprentices (change requested after stage 1) ---
  // There is no gatherer job: everyone without a job is a tribe member and can gather.
  // A child aged 5-14 can be made an apprentice. Apprentices eat more and work less.
  // Each job has its own minimum apprenticeship (minYears), so it must start by age 15 - minYears.
  // At 15 the apprentice takes the job for life.
  jobs: {
    apprentice: {
      minAge: 5,
      maxAge: 14,
      extraFood: 0.5,           // child eats 0.5 -> 1.0
      apMultiplier: 0.5,        // child works 0.5 -> 0.25 AP
      quitChanceOnStarvation: 0.5  // in a year someone starves, each apprentice may give up
    },
    list: {
      hunter: {
        label: 'Hunter', enabled: true, combat: 1.5, minYears: 3,   // start by age 12
        about: 'The only ones who can hunt big game. Better at small game with half the risk, combat 1.5'
      },
      toolmaker: {
        label: 'Toolmaker', enabled: true, minYears: 5,             // start by age 10
        efficiencyPer: 0.05, maxEfficiency: 0.3, combatPer: 0.03,
        about: '+5% gathering and hunting food each (max +30%), +3% combat. Needed to migrate later'
      },
      scout: {
        label: 'Scout', enabled: false, minYears: 2,   // stage 2: scouting (only scouts can scout)
        about: 'Cheaper scouting, reveals the next land'
      },
      shaman: {
        label: 'Shaman', enabled: false,  // stage 4: from age 40, predictions
        about: 'More births, fewer deaths, predicts disasters'
      }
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
      { minAge: 15, maxAge: 25, rate: 0.40 },  // design doc: 0.25, raised for growth
      { minAge: 26, maxAge: 29, rate: 0.20 },  // design doc: 0.12
      { minAge: 30, maxAge: 34, rate: 0.01 }
    ],
    needsAdultMale: true,
    lowFoodMultiplier: 0.5,     // when stored food < population
    twinRate: 0.03,
    maleRate: 0.5
  },

  // --- Stages (doc 5) --- only the savanna is playable in stage 1
  // Each stage has its own animals (real fauna of that place and time).
  // Numbers left out use the defaults in actions.smallHunt / actions.bigHunt.
  stages: [
    { id: 'savanna', name: 'East African Savanna', popLimit: 30,
      hunts: {
        smallHunt: { animal: 'hares and dik-diks' },
        bigHunt: { animal: 'giant buffalo', food: 80, successRate: 0.3, deathRate: 0.08 }
      } },
    { id: 'levant', name: 'Levant', popLimit: 60,
      hunts: {
        smallHunt: { animal: 'gazelles', successRate: 0.55, foodPerHunter: 2.8 },
        bigHunt: { animal: 'aurochs', food: 90, successRate: 0.25, deathRate: 0.09 }
      } },
    { id: 'seasia', name: 'Southeast Asian Coast', popLimit: 100,
      hunts: {
        smallHunt: { animal: 'fish and shellfish', successRate: 0.65, deathRate: 0.005 },
        bigHunt: { animal: 'Stegodon', food: 110, successRate: 0.2, deathRate: 0.09 }
      } },
    { id: 'europe', name: 'Ice Age Europe', popLimit: 150,
      hunts: {
        smallHunt: { animal: 'arctic hares', successRate: 0.55 },
        bigHunt: { animal: 'woolly mammoth', food: 150, successRate: 0.2, deathRate: 0.1 }
      } },
    { id: 'beringia', name: 'Bering Land Bridge', popLimit: 200,
      hunts: {
        smallHunt: { animal: 'ptarmigans and ground squirrels', successRate: 0.5 },
        bigHunt: { animal: 'steppe bison', food: 130, successRate: 0.25, deathRate: 0.1 }
      } }
  ],

  // --- UI ---
  ui: {
    logLimit: 200,           // how many log lines are kept
    maxFiguresInScene: 60    // tribe figures drawn in the savanna picture
  }
};
