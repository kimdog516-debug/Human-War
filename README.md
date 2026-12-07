# Human War

A turn-based survival strategy browser game: lead a Homo sapiens tribe out of Africa all the way to the Americas.
The full design is in [GAME_DESIGN.md](GAME_DESIGN.md).

## Play
Open `index.html` in a browser. No build step, no server needed.

## Code layout
- `js/config.js` – every game number in one place
- `js/core.js` – random numbers, people, age groups, modifiers hook
- `js/actions.js` – player actions (gather, hunt); new actions are added to `HW.ACTIONS`
- `js/game.js` – game state, yearly turn phases (`HW.TURN_PHASES`), save/load
- `js/ui.js` – rendering
- `js/main.js` – boot and input

## Progress
- [x] Stage 1: savanna, births, aging, death, food, gathering, hunting, turn log
- [ ] Stage 2: jobs, scouting, migration, 5 stages, population limit
- [ ] Stage 3: other species, alliance, war, merging
- [ ] Stage 4: disasters, omens, shaman predictions
- [ ] Stage 5: score, balance, CrazyGames SDK
