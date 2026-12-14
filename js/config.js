/*
 * HUMAN WAR - game configuration.
 * Every tunable number in the game lives in this one file (design doc, section 0).
 * Percentages are written as fractions: 0.25 = 25%.
 */
window.HW = window.HW || {};

HW.CONFIG = {
  version: 2,
  saveKey: 'humanwar.save.v2',

  // --- Start of game (doc 3) ---
  start: {
    // 10 people (change requested): 7 adults, 2 infants, 1 child
    males: 3,            // adults
    females: 4,          // adults (more women so the small band can grow)
    minAge: 18,
    maxAge: 25,
    infants: 2,          // age 0-4, random sex
    children: 1,         // age 5-14, random sex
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

  // --- Gathering work per person (replaces action points, which were removed) ---
  // Everyone who is not out hunting gathers automatically each year.
  work: { infant: 0, child: 0.5, adult: 1, elder: 0.5 },

  // --- Actions (doc 2-2) ---
  actions: {
    gather: {
      successRate: 0.85,    // design doc: 0.9, lowered so the game is not too easy
      foodPerWork: 2.0      // food per adult who stays home (design doc: 1.5; raised once disasters were added)
    },
    // Hunting is split in two (change requested after stage 1).
    // Hunters for both kinds come from the same people; nobody hunts twice in a year.
    hunterGroups: ['adult', 'elder'],   // who can go hunting (adults are picked first)
    elderDeathMultiplier: 2,            // 40+ years old
    smallHunt: {
      successRate: 0.55,
      foodPerHunter: 3.3,   // a hunter does not gather that year
      deathRate: 0.01,
      // A trained hunter does better (job 'hunter'):
      hunterSuccessAdd: 0.2,      // 75%
      hunterFoodMultiplier: 1.6,  // 5.3 food
      hunterDeathMultiplier: 0.5
    },
    bigHunt: {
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
      extraFood: 0.5,           // child eats 0.7 -> 1.2
      workMultiplier: 0.5,      // child gathers 0.5 -> 0.25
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
        label: 'Scout', enabled: true, minYears: 2,    // start by age 13
        about: 'Scouts far more safely and finds more, and shows what the next land holds'
      },
      shaman: {
        label: 'Shaman', enabled: true, adultTraining: true,  // trained from adult members, not children (change requested)
        minAge: 40,               // a shaman is at least 40 when training ends
        yearsFirst: 10,           // training years when the tribe has no shaman
        yearsWithShaman: 6,       // training years when a shaman already teaches
        apprenticeFoodMult: 2,    // an apprentice eats 2x an adult and gathers, hunts or scouts nothing
        max: 3,                   // shamans + shaman apprentices
        requiredAbovePop: 150,    // above this, a tribe without a shaman splits
        birthBonus: 0.03,         // per shaman
        deathReduction: 0.005,    // per shaman
        epidemicReduction: 0.05,  // per shaman
        predictBase: 0.2, predictPerExtra: 0.05, predictMax: 0.3,
        about: 'Trained from adult members. Each: +3% births, -0.5% deaths, softens epidemics, may foresee disasters'
      }
    }
  },

  // --- The land dries out (change requested): food from the land shrinks the longer you stay ---
  land: {
    graceYears: 10,         // full yield for this many years in a stage
    declinePerYear: 0.02,   // then -2% per year
    minYield: 0.5,          // never below 50%
    warnEveryYears: 5,      // the chronicle mentions the drying land this often
    warnings: [
      'The rains come later each year. The land is drying.',
      'Waterholes are shrinking, and the herds are thinning.',
      'The grass turns to dust. Food is harder to find.',
      'Elders say the land was greener when they were young.'
    ]
  },

  // --- Scouting (doc 2-2) --- per-stage numbers are in stages[].scouting
  scouting: {
    membersCanScoutIn: ['savanna'],   // plain tribe members may scout only here (change requested)
    memberDeathMultiplier: 3,         // savanna: 6% x 3 = 18%
    scoutDeathMultiplier: 0.5,        // savanna: 6% x 0.5 = 3%
    scoutBonusGain: 1,                // a trained scout adds +1% progress (doc)
    groups: ['adult']                 // who can go scouting
  },

  // --- Migration (doc 2-2, 5) --- the whole tribe moves; no hunting or gathering that year
  migration: {
    baseDeath: 0.3,             // design doc: 0.5, lowered (change requested)
    reductionPer10Over: 0.05,   // -5% for each 10% of scouting above the requirement
    minDeath: 0.1               // design doc: 0.3
  },

  // --- Food (doc 2-3) ---
  food: {
    consumption: { infant: 0.4, child: 0.7, adult: 1, elder: 0.8 },  // design doc: 0.3 / 0.5 / 1 / 1
    storagePerPerson: 3,
    starvationDeathsPerFood: 1,             // 1 death per 1 missing food (rounded up)
    starvationOrder: ['infant', 'elder', 'child', 'adult'] // who dies first
  },

  // --- Combat power (doc 2-4) --- shown now, used in stage 3
  combat: { infant: 0, child: 0.3, adult: 1, elder: 0.3 },

  // --- Natural death per year (doc 3) ---
  mortality: {
    infant: 0.03,               // design doc: 0.05, lowered for growth
    child: 0.015,               // design doc: 0.02
    adult: 0.01,                // design doc: 0.015
    elderBase: 0.05,
    elderPerYearOver40: 0.01,   // 50 years old = 5% + 10% = 15%
    elderStartAge: 40,
    max: 0.95
  },

  // --- Births per year, by mother's age (doc 3) ---
  fertility: {
    bands: [
      { minAge: 15, maxAge: 25, rate: 0.5 },   // design doc: 0.25, raised so tribes can fill the later lands
      { minAge: 26, maxAge: 29, rate: 0.3 },   // design doc: 0.12
      { minAge: 30, maxAge: 34, rate: 0.1 }    // design doc: 0.01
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
      scouting: { success: 0.7, gainMin: 4, gainMax: 5, death: 0.06 },
      hunts: {
        smallHunt: { animal: 'hares and dik-diks' },
        bigHunt: { animal: 'giant buffalo', food: 80, successRate: 0.3, deathRate: 0.08 }
      } },
    { id: 'levant', name: 'Levant', popLimit: 60,
      requires: { scouting: 30 },   // scouting of the previous land
      scouting: { success: 0.6, gainMin: 3, gainMax: 5, death: 0.07 },
      hunts: {
        smallHunt: { animal: 'gazelles', successRate: 0.5, foodPerHunter: 3.6 },
        bigHunt: { animal: 'aurochs', food: 90, successRate: 0.25, deathRate: 0.09 }
      } },
    { id: 'seasia', name: 'Southeast Asian Coast', popLimit: 100,
      requires: { scouting: 40, toolmakers: 3 },
      scouting: { success: 0.5, gainMin: 2, gainMax: 4, death: 0.08 },
      hunts: {
        smallHunt: { animal: 'fish and shellfish', successRate: 0.6, deathRate: 0.005 },
        bigHunt: { animal: 'Stegodon', food: 110, successRate: 0.2, deathRate: 0.09 }
      } },
    { id: 'europe', name: 'Ice Age Europe', popLimit: 150,
      requires: { scouting: 50, toolmakers: 4 },
      scouting: { success: 0.45, gainMin: 2, gainMax: 4, death: 0.09 },
      hunts: {
        smallHunt: { animal: 'arctic hares', successRate: 0.5 },
        bigHunt: { animal: 'woolly mammoth', food: 150, successRate: 0.2, deathRate: 0.1 }
      } },
    { id: 'beringia', name: 'Bering Land Bridge', popLimit: 200,
      requires: { scouting: 60, toolmakers: 5 },
      scouting: { success: 0.4, gainMin: 1, gainMax: 3, death: 0.1 },
      hunts: {
        smallHunt: { animal: 'ptarmigans and ground squirrels', successRate: 0.45 },
        bigHunt: { animal: 'steppe bison', food: 130, successRate: 0.25, deathRate: 0.1 }
      } }
  ],

  // Crossing into the Americas wins the game (doc 5).
  finalMigration: { name: 'the Americas', requires: { scouting: 80, toolmakers: 5, hunters: 15 }, baseDeath: 0.4 },  // design doc: 0.6

  // --- Population limit (doc 6) ---
  popLimit: {
    turnsToLose: 3,           // at or over the limit this many years in a row: game over
    warnFrom: 2               // warn from the 2nd year
  },

  // --- Cold (doc 2-3) --- food use multiplier in cold lands
  cold: {
    stages: ['europe', 'beringia'],
    mult: 1.3,
    neanderthalWarMult: 1.2,    // after beating Neanderthals in war
    neanderthalMergeMult: 1.1   // after merging with Neanderthals
  },

  // --- Other species (doc 4) ---
  encounters: {
    baseChance: 0.15,           // when scouting succeeds
    per10Scouting: 0.03,        // +3% per 10% scouting
    allianceTurns: 3,
    allianceFoodMult: 0.8,      // -20% food use
    allianceDeathReduction: 0.01,
    mergeRatio: 3,              // need 3x their number to merge
    war: {
      maxTurns: 5,
      loserLossMin: 0.15, loserLossMax: 0.25,
      winBelow: 0.5,            // they lose when down to 50%
      hunterLossMultiplier: 0.5,
      winFood: 30,
      loseFoodShare: 0.5        // they take half the stored food; forced migration next year
    }
  },
  species: {
    neanderthal: {
      name: 'Neanderthals', combat: 1.8, encounterMult: 1,
      sizes: { levant: [8, 12], europe: [20, 30] },
      warFood: 50,
      mergeText: 'Your tribe has merged with the Neanderthals. Today, about 2% of the DNA of people outside Africa comes from Neanderthals.',
      warBonus: 'Their hunting tools and meat are yours. Cold costs you less food (1.3x to 1.2x).',
      mergeBonus: 'Hunters bring in 20% more food. Cold costs you much less food (1.3x to 1.1x).'
    },
    erectus: {
      name: 'Homo erectus', combat: 0.7, encounterMult: 1,
      sizes: { seasia: [20, 30] },
      mergeText: 'The Homo erectus band has joined your tribe. Yet no trace of their DNA has been found in humans today.',
      mergeBonus: 'Gathering gives 20% more food.'
    },
    floresiensis: {
      name: 'Homo floresiensis', combat: 0.5, encounterMult: 0.5, fleeChance: 0.3,
      sizes: { seasia: [6, 10] },
      warFood: 10,
      mergeText: 'The small people of Flores have joined your tribe. Their bloodline did not survive into modern humans.',
      mergeBonus: 'Scouts find 1% more each time, and your next migration is 10% safer.'
    },
    denisovan: {
      name: 'Denisovans', exchangeOnly: true,
      appearsAtLimitShare: 0.8,   // shows up in Beringia when the tribe reaches 80% of the limit
      stages: ['beringia'],
      exchangeFood: 40, exchangeToolmakers: 1,
      mergeText: 'You have exchanged with the Denisovans. Up to 5% of the DNA of Papua New Guineans comes from Denisovans, and Tibetans carry their high-altitude genes.',
      mergeBonus: 'The crossing to the Americas is 20% safer, and harsh winters cost less (1.6x to 1.3x).'
    }
  },
  speciesBonus: {
    neanderthalHunterFood: 0.2,
    erectusGather: 0.2,
    floresScoutGain: 1,
    floresMigration: 0.1,
    denisovanAmerica: 0.2,
    denisovanWinterMult: 1.3
  },

  // --- Disasters (doc 7) --- rolled each year for 5 years ahead (so shamans can foresee them)
  disasters: {
    leadYears: 5,
    list: {
      drought:  { name: 'Drought', chance: 0.06, turns: 3, gatherMult: 0.5 },
      epidemic: { name: 'Epidemic', chance: 0.03, chanceBigTribe: 0.05, bigTribe: 100, extraDeath: 0.25 },
      predator: { name: 'Predator attack', chance: 0.05, omen: ['The game has vanished.'], omenYears: [2, 3],
                  defendShare: 0.15, hunterDeath: 0.05, victimShare: 0.2 },
      winter:   { name: 'Harsh winter', chance: 0.1, stages: ['europe', 'beringia'], turns: [3, 5], mult: 1.6, toolmakerMult: 1.3, toolmakersNeeded: 3 },
      volcano:  { name: 'Volcanic eruption', chance: 0.01, oncePerGame: true, omen: ['The ground trembles.', 'A strange smell fills the air.'],
                  omenYears: [2, 3], deathShare: 0.5 },
      flood:    { name: 'Flood', chance: 0.07, stages: ['seasia'], foodLoss: 0.3, epidemicChance: 0.5 }
    },
    split: { share: 0.1 }       // over the shaman limit with no shaman: 10% leave each year
  },

  // --- Score (doc 1-1) ---
  score: {
    perPerson: 10, perSpecies: 100, perStage: 200, win: 1000,
    fastYears: 150, perYearUnder: 5,
    bestKey: 'humanwar.best.v1'
  },

  // --- UI ---
  ui: {
    logLimit: 200,           // how many log lines are kept
    maxFiguresInScene: 60    // tribe figures drawn in the savanna picture
  }
};
