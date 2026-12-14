# Human War

A turn-based survival strategy browser game: lead a Homo sapiens tribe out of Africa all the way to the Americas.
The full design is in [GAME_DESIGN.md](GAME_DESIGN.md).

## Play
Open `index.html` in a browser. No build step, no server needed.

## Code layout
- `js/config.js` – every game number in one place
- `js/core.js` – random numbers, people, age groups, modifiers hook
- `js/jobs.js` – jobs, apprentices, shamans
- `js/actions.js` – automatic gathering and the hunts; actions live in `HW.ACTIONS`
- `js/travel.js` – scouting and migration
- `js/species.js` – other species: alliance, war, merging, exchange
- `js/disasters.js` – disasters, omens, shaman predictions, tribe split
- `js/score.js` – score, best score, CrazyGames SDK hooks
- `js/game.js` – game state, yearly turn phases (`HW.TURN_PHASES`), save/load
- `js/ui.js` – rendering
- `js/main.js` – boot and input

## CrazyGames
`js/score.js` calls the CrazyGames SDK v3 (gameplay start/stop, happytime) only when it is on the page.
When submitting, add the SDK script tag from the CrazyGames developer docs to `index.html` before `js/config.js`.

## Testing shortcut
Open `index.html#test-migration` to start with the savanna already 40% scouted.

## Progress
- [x] All rules in the design doc (all five lands to the Americas)
- [ ] Graphics and sound
- [ ] Balance pass
