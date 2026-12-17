# Discovery Merge — Game Design Document (running spec)

This document describes Discovery Merge as it ships today. Present tense throughout; anything the design wants but the code does not yet do is collected under "Design intent not yet implemented" at the end.

## 1. Overview

**Pitch:** tap brass Field Kits to produce curiosities, merge identical ones up a six-tier discovery chain, and hand the right tier to the cabinet keeper's request cards — every finished board restores a little more of an explorer's cabinet diorama.

| | |
|---|---|
| Genre | Solo merge/discovery puzzle with request goals |
| Players | 1; per-device daily board |
| Session length | Journey stage 1–4 min; Daily 5–10 min; Learn lesson under a minute |
| Platforms | StarHermit engine 1.62.0 script game: natively in the StarHermit client, and in desktop and mobile browsers (portrait and landscape) by the engine's web runtime; a full 2D board option |
| Rendering | `starhermit:scene` tabletop diorama (three.js-like); `starhermit:ui` immediate-mode menus, HUD and dialogs, with every cell an accessibility target |
| Backend | `score-script.js` (platform game script) posts ranked totals to the `high-score` board; fully playable as a guest and offline |

### File map

| Path | Responsibility |
|---|---|
| `starhermit.txt` | Manifest: `launch=index.html`, `engine.api=1`, `engine.entry=native/main.ts`, `engine.version=1.62.0`, `engine.minor=62`, capabilities `platform,storage,clipboard`, `server=score-script.js`, the `control.*` keys and `engine.gamepad.*` buttons |
| `index.html`, `starhermit-files.json` | The engine's web loader and the package's file index, written by `npm run package` (`starhermit package --web .`); never edited by hand |
| `native/main.ts` | Entry module: screen flow, rounds and their snapshot, the play controller (selection, merges, moves, deliveries, drags, lesson gating), events → sounds and announcements, Undo / Hint / camera, results, progression, achievements, the device's daily board, score posting, input actions, the fixed-step clock and the lifecycle |
| `native/screens.ts` | Every screen, the HUD (rails or drawers and the thumb tray, the lesson banner, the 2D board), the dialogs and toasts (`starhermit:ui`); layouts by window size |
| `native/render.ts` | The cabinet on `starhermit:scene`: tray, cells, item meshes and label tiles, diorama props, lantern, sparks and motes, rings, camera framed into the playfield, picking, the graphics look |
| `native/quality.ts` | The engine level's effects (`levelSettings()`) plus the old presets' art and budgets keyed by the runtime's quality tier |
| `native/platform.ts` | The save (engine `saves`, foreign-save migration, conflict merge), the `localStorage` shim, the game's options (engine `settings`, legacy settings migration), the player, invite link, platform clock, leaderboard posting |
| `native/audio.ts` | Clips on the runtime's buses, the rendered ambience bed and music notes |
| `native/i18n.ts`, `native/style.ts`, `native/icons.ts` | Locale from the runtime's language; the converted style sheet, theme and high-contrast tokens; the emoji icons drawn as font text |
| `src/engine/rules.js`, `src/engine/rng.js` | Pure deterministic rules (`createGame`, `legalActions`, `applyCommand`, scoring, terminal checks, `replay`) and the seeded streams/hashes |
| `src/content.js` | Chains, five themes, 40 journey stages, daily/practice/challenge generators, four lessons, `validateLevel` |
| `src/session.js` | `GameSession`: command log, undo stack, elapsed clock (`clock.now`, the engine's fixed steps), replay envelope, snapshots |
| `src/persist.js` | Checksummed save document, board snapshot, guest id, `ACHIEVEMENTS`, `DEFAULT_SETTINGS`, `mergeSaves` |
| `assets/strings.json` | The engine string tables: en-US (English keys), en-GB, es-419, es-ES, de-DE, fr-FR, fr-CA, pt-BR and it-IT (en-GB lists only spelling differences) |
| `score-script.js` | StarHermit platform script (`server=`): range-checks a finished round's total and posts it to the `high-score` leaderboard (canonical copy, games repo `tools/score-script.js`) |
| `assets/` | `key-art.webp`, `cabinet-restored.webp`, `cabinet-locked.webp`, `ui-style.json` (converted styles) |
| `sfx/` | 15 Opus clips, `manifest.txt` (canonical), `manifest.json`, `manifest.md` |
| `tools/` | `ui-style.css` + `css.mjs` (styles), `package-web.mjs`, `gen-plays.mjs` (play scripts from the rules), `browser-play.mjs` (GPU Chrome check) |
| `tests/` | `rules.test.mjs`, `save.test.mjs`, `i18n.test.mjs` + `i18n-keys.mjs` (node --test), `native.mjs` + `native/*.play` (engine checks) |
| `coverart.png`, `cover.jpg`, `icon.png`, `LICENSE.md` | Distribution metadata |

## 2. Vision and design pillars

Discovery Merge is a quiet cabinet-keeper fantasy: a lamp-lit desk, a felt-lined tray, and the small joy of turning two pebbles into a fossil. The pillars below decide every rule and effect in the game.

1. **Every tap is a discovery, never a chore.** Generators are infinite and free; the only cost of a tap is board space and one action. Rules in: unlimited Field Kit charges in every authored level, tier-0 discovery points on the very first spawn. Rules out: energy, cooldowns, timers that stop play, paid boosts.
2. **The board is the only truth.** Anything that matters is visible on the tray: crates, cobwebs, tier pips on every piece, the selected piece's legal merge targets outlined in green. Rules in: `legalActions()` drives hints, tutorials and the deliver buttons alike. Rules out: hidden modifiers, off-board inventory, random surprise effects.
3. **Requests give merging a destination.** The win condition is fulfilling request cards, not reaching a top tier; the score rewards the finished card far more than the merge. Rules in: 150-point completion bonus, "Deliver" as a first-class action with drag-to-card. Rules out: infinite score chase inside a board, merging for its own sake.
4. **Fair, replayable, inspectable.** Every level is a seed plus visible parameters; every round is an ordered command log that replays exactly (`replay`). Rules in: seeds printed on the setup and results screens, deterministic ids, exact hash matching. Rules out: hidden difficulty scaling, undo in ranked modes.
5. **A cabinet you can operate blind.** The 3D tray is a presentation of a semantic grid that stays keyboard- and screen-reader-operable at all times. Rules in: a named target per cell (or the 2D board's cell buttons), announcements for every event. Rules out: canvas-only controls, hover-only information, audio-only cues.

## 3. Player experience

**Target player:** someone who likes tidy, low-stress puzzle sessions (merge games, sorting games) and enjoys collecting; comfortable on a phone, happy on a desktop.

**First 60 seconds.** The title screen shows the key art, one big Play button and three cards (Daily Cabinet, Journey, Curator Profile). Play opens the mode grid where Learn is first. On a first visit, Journey stage 1 shows the tap → merge → deliver line above the board, and stages 6 and 7 explain crates and cobwebs. Learn runs four lessons that each introduce one rule and gate input until the player performs it (`tutorialAllows` in `native/main.ts`): 1 tap the Field Kit, 2 merge a pair, 3 deliver to a request, 4 clear a cobweb. Each step shows in the lesson panel (the Requests rail when wide, a banner above the board when compact) and is announced; any other action plays the invalid cue and repeats the step text. Journey stage 1 ("First Shelf") is a 5×5 board with one chain and two tier-1 requests, so a player who skips Learn still meets only tap, merge and deliver. Every setup screen states board size, mechanics in play, request count, expected minutes, seed, move limit if any and whether the round is ranked before the player commits.

**Session shape.** Setup → 3-beat Ready/Set/Go countdown (skipped under reduced motion) → play until every request card is complete or the board locks → results with a component breakdown, achievements and Next stage / Retry / Home. Journey stages unlock sequentially; completed ones stay replayable for a better score.

**Emotional beat.** The "request complete" stamp: a card that has been sitting in the rail flips to done, the stamp-and-bell cue plays, and the board suddenly has room again. Winning layers the brass fanfare, a particle burst and the "Cabinet restored!" illustration on top of that.

## 4. Core loop and rules contract

All rules live in `src/engine/rules.js`; nothing else mutates state. `applyCommand(state, cmd)` returns `{ ok, state, events }` or `{ ok:false, error, events:[{type:'invalid', reason}] }` and never throws or mutates its input.

### Board and entities (`createGame`)

- Grid of `cols × rows` cells (5×5 to 7×7), indexed row-major; cell `i` is row `floor(i/cols)`, column `i % cols`.
- **Generator** ("Field Kit"): `{ kind:'generator', chain, spawn:[[tier, weight]], charges }`. All authored levels use `charges:-1` (infinite) and the default spawn table `[[0,1]]`, so a tap always produces tier 0.
- **Piece**: `{ kind:'piece', chain, tier, webbed }`. Four chains × six tiers (`CHAINS` in `content.js`): Expedition Tools, Sunken Relics, Verdant Specimens, Curious Oddities.
- **Crate**: permanent blocker; never moves, never merges.
- **Cobweb**: a `webbed` piece cannot move, be delivered, or be the source of a merge; merging a matching free piece onto it produces the next tier unwebbed (`applyMerge`, `unwebbed:true` in the event).
- **Requests**: `{ id, needs:[{chain, tier, count}], progress:[], done }`.

### Legal actions (`legalActions`)

Returns `{ taps, merges, delivers, movesCount, canAct }`. Taps need a generator with charges and at least one free cell. Merges need two pieces of the same chain and tier below the chain's max tier, not both webbed; the non-webbed one is the source. Delivers need an unwebbed piece matching an unmet need. Moves: any unwebbed piece to any free cell. Hints, tutorials, the e2e solver and the server all use this same function.

### Commands and resolution order (`applyCommand`)

Shape check → status must be `active` → move limit not exhausted → per-command validation → clone state, `tick += 1` → mutate → score → `movesUsed += 1` → `checkTerminal`.

| Command | Validation (reason on failure) | Effect |
|---|---|---|
| `tap {cell}` | in bounds, is generator (`not-generator`), charges (`no-charges`), free cell exists (`board-full`) | Roll tier from spawn table via the rules RNG, pick a uniformly random free cell via the RNG, place a new piece; `spawn` then possibly `discover` events |
| `merge {from,to}` | bounds, `same-cell`, source is piece (`no-piece`), target is piece (`target-empty`), source not webbed (`webbed`), same chain and tier (`mismatch`), below max (`max-tier`) | Target becomes tier+1 (unwebbed), source cleared; `merge` then possibly `discover` |
| `move {from,to}` | bounds, `same-cell`, piece at source, not webbed, target empty (`target-occupied`) | Relocate; `move` event |
| `deliver {cell,request}` | piece exists, not webbed, request open (`bad-request`), matches an unmet need (`no-matching-need`) | Increment that need's progress, remove the piece; `deliver` and possibly `request-complete` |

Rejected commands do not enter the log; `GameSession.dispatch` calls `noteInvalid` so `stats.invalid` increments (the tie-break stat).

### Scoring (`state.score` components, all integers)

| Component | Rule | Owner |
|---|---|---|
| merge | `10 × resulting tier`; ranked cabinets stop counting at what their requests need (`mergeBudget`) | `applyMerge` |
| discovery | `25 × (tier+1)` the first time this round a chain reaches that tier (initial pieces count silently); ranked cabinets pay only up to the highest requested tier of each requested chain (`discoveryCap`) | `noteDiscovery` |
| request | `5 × (tier+1)` per delivered piece, plus `150 + Σ 20 × tier × count` when a card completes | `applyDeliver` |
| bonus | on a win: `5 × unused actions` with a move limit; otherwise, in ranked cabinets, `10 × (ceil(1.5 × parActions) − actions)` when positive | `checkTerminal` |
| time bonus | `min(500, 2 × (par − elapsed))` if under par on a win; results only, not in the replay hash | `timeBonus`, `GameSession.results` |

`totalScore = merge + discovery + request + bonus + penalty` (penalty is always 0 today).

**Worked example (Journey stage 1, as played by the e2e test):** two requests each need one Surveyor's Pick (tools tier 1). Tap ×2 → first tier-0 spawn discovers tier 0 (+25). Merge → tier 1: +10 merge, +50 discovery. Deliver: +10, card completes: +150 + 20×1×1 = +170. Repeat tap, tap, merge, deliver for the second card: +10 merge (no new discovery), +180 request, and the action bonus 10 × (12 − 8) = 40. Components: Merges 20, Discoveries 75, Requests 360, Move bonus 40 = 495 after 8 actions; finishing in 5 s against a 26 s par adds a 42-point time bonus → 537.

**Stars.** `parActions` is the fewest actions the requests need. A win earns three stars at or under it, two within 125 %, else one. The target shows during play (status rail, or under the request strip), on the results and beside each restored Journey stage.

### Terminal states (`checkTerminal`, run after every accepted command)

1. All requests done → `won`, reason `requests-complete` (move-limit bonus applied here).
2. `moveLimit` reached → `lost`, `out-of-moves`.
3. `legalActions().canAct === false` → `lost`, `no-legal-moves` (a full board with no merge or delivery available).
Lessons 1 and 2 have no requests and end when the player presses Finish lesson (`finishLevel(true)` marks them won with reason `lesson-complete`).

### RNG and seeding

`createRng(seed)` is mulberry32 (`rng.js`); the rules stream is part of the serialized state so replays are bit-exact. Level layout uses a separate stream seeded `seed ^ 0x9e3779b9` (`content.js derive`). Journey seeds are `hashString("journey:<index>")`, dailies `hashString("daily:YYYY-MM-DD")`, challenges `hashString("challenge:<name>")`, practice `hashString("practice:" + <platform ms> + ":" + <frame>)`. Item ids are `seed:t<tick>` / `seed:init:<cell>` / `seed:gen:<cell>` so hashes are stable across processes.

### Undo and hints

Undo (`GameSession.undo`) pops a serialized pre-command state; allowed only when `allowUndo` (Practice and Learn), never enters the log, capped at 200 entries. Hint (`GameSession.hint`) priority: first legal delivery → highest-tier merge → first tap; shown for 2.6 s as a pulsing ring in 3D and a sky outline in 2D, announced and toasted, with the `hint` cue; hidden when Hints enabled is off.

## 5. Modes and progression

| Mode | Content | Undo | Ranked | Board |
|---|---|---|---|---|
| Learn | 4 authored lessons (`tutorialLevels`), 4×4/5×5, tools chain only | yes | no | atelier |
| Journey | 40 stages (`journeyLevel(i)`), 8 per theme, stage 8 of each wing is a mastery stage with a move limit | no | yes (local best per stage) | theme by wing |
| Daily | `dailyLevel(date)`: one seed per UTC day from the platform's clock | no | yes; posts to the high-score board | random theme |
| Fortnight Cabinet | A new seeded cabinet every 14 days at midnight UTC. Coastal Finds and Night Sky alternate, with a local best for each period. A paused board can still be finished after the rotation. | no | no | theme follows the chain |
| Practice | easy / medium / hard (`PRACTICE_DIFFICULTIES`), fresh seed each time | yes | no | theme by hash of difficulty |
| Challenge | Frugal Hands (move limit 1.3× minimum), Brisk Catalog (par-clock chase, observatory), Crowded Shelves (5×5, 6 crates, 3 cobweb pairs, ember) | no | yes; posts to the high-score board | fixed |
| Three-alike challenge | Two fixed cabinets that promote only when three curiosities of the same chain and tier are available | no | no | fixed |
| Sealed Drawers challenge | Discovering a higher tier earns a credit. Tap a sealed drawer to spend a credit and add a cell to the cabinet. Both drawers are needed to make the requested compass. | no | no | fixed |

The Curator Profile keeps two resident side requests and one visitor request that changes at midnight UTC. An unranked cabinet accepts a side request when its chain is present and no main request asks for the same item. Completing a side request saves it immediately and sets an undo checkpoint.

In a three-alike cabinet, choose a piece and its destination. The game takes the first other free matching piece in row order and creates the higher-tier curiosity at the destination. If only two match, both stay in place. The mode shows the three-piece rule in setup and hints.
| Hidden panel | Three authored 4×4 compartments with cobwebbed curiosities and collectible statues | no | no | atelier, conservatory, tidepool |
| Score Chase | Today's daily board (this device); copy today's seed; play another day's cabinet by its date (unranked, records nothing) | — | — | — |

**Journey curve** (all from `journeyLevel`): board 5×5 for stages 1–8, 6×6 for 9–24, 7×7 for 25–40. Chains 1 (stages 1–2), 2 (3–14), 3 (15+). Stages 3–12 end on their hardest item and ask for something new on each earlier card where they can; stages 4–10 have a third request. A card never lists the same item twice. Chains are ordered per theme so each wing leads with a different chain. Crates from stage 6, rising to 6 by stage 33. Cobweb pairs from stage 7, up to 4 by stage 28. Request tiers 1–2 early, minimum tier 2 from stage 15, maximum tier 5 from stage 25 (mastery stages add +1 earlier). Two-need requests from stage 21, double counts from stage 29. Mastery stages get one extra request and `moveLimit = ceil(1.45 × minimum actions)`. Par seconds are always `ceil(3.2 × minimum actions)` where a tier-t piece costs `2^(t+1) − 1` actions plus one delivery (`minActionsForNeeds`).

**Daily**: 6–7 cells square, 3 of the 4 chains, 2–4 crates, 1–3 cobweb pairs, 4 requests of 1–2 needs up to tier 3–4. The UTC day comes from the platform's clock (`serverNow`), else the device's clock offline. A day's first win is stored in `save.dailies[date]` and added to the local board; later wins update the local best only.

**Hidden panel**: restoring First Shelf exposes the panel on the results and title screens. Restoring each compartment opens the next. Clearing the cobweb covering a statue records it in the Codex immediately. Statues and completed compartments join across cloud saves.

**Unlocks**: journey stages unlock strictly in order; the diorama's eight pedestal props appear at `round(8 × completed/40)`. The Codex modal shows the highest tier ever created per chain (`save.codex`). Six achievements (`persist.js ACHIEVEMENTS`): First Restoration, Deep Discovery (tier-5 item), Web Clearer (10 cobwebs), Steady Hands (3 daily days), Mastery Archivist (all 5 mastery stages), Grand Curator (all 40).

## 6. Controls and interaction

Actions (`starhermit.txt`; players rebind keys and pads in the runtime's Options, or from Settings → Change keys and buttons):

| Action | Keys | Gamepad | Pointer / touch |
|---|---|---|---|
| Move board focus | arrows | D-pad, left stick | — |
| Select / confirm the focused cell (`select`) | Enter, Space | A (South) | tap or click a cell |
| Cancel selection, close a drawer, else pause (`cancel`) | Escape | B (East) | tap the selected piece again |
| Pause (`pause`) | P | Start | tray / rail Pause |
| Undo, Practice and Learn only (`undo`) | U | Y (North) | Undo button |
| Hint (`hint`) | H | X (West) | Hint button |
| Reset camera (`camera`) | C | right stick press | Reset camera button |

A request is delivered in one tap: its card (rail) or chip (compact strip) hands over the selected matching piece, else the first matching one. Tapping one that cannot be filled yet shows its recipe (Field Kit and the item chain with tier pips) along the top of the board and lights the kit and the pieces on the way. Tapping a piece of another kind or tier moves the selection to it (outside lessons). Drags work on both boards.

On the board: tap a Field Kit to produce an item; select a piece, then tap an identical piece to merge or an empty cell to move; with a piece selected, a request card's "Deliver selected piece" delivers it. On the 3D board a drag of a free piece past 12 px selects it and drops it on a piece (merge), an empty cell (move) or a request card (deliver); the green ring follows the cell under the finger. Keyboard and pad players move a focus ring (green) over the cells; Enter acts on the focused cell as a tap would. With the 2D board on, every cell is a button widget (Tab and arrows reach them; Enter or a tap activates). On compact layouts a press on the board closes an open drawer. Escape on the modes, journey and set-up screens goes back. F1 opens the runtime's menu.

**Input locking**: after any accepted command input is locked for 260 ms (the non-interruptible resolution phase); the results open 700 ms after a terminal event; both count the runtime's fixed steps. Duplicate command ids are rejected idempotently in `GameSession.dispatch`.

**Feedback for every input**: tap → `tap` cue and spawn pop; select → `select` cue, gold ground ring (3D) / gold outline (2D), an announcement listing what can be done; legal merge targets outlined green on the 2D board; invalid → `invalid` cue, a short vibration (Haptics on, devices that have one), cell shake in 3D, an assertive announcement and a toast from `INVALID_TEXT`; crates announce "A crate blocks that cell."

## 7. Screens and UI flow

`title ⇄ modes ⇄ {journey | setup} → play ⇄ pause dialog → results → (title | next stage | retry)`. Each screen focuses its main control a frame after it opens (Play, the first mode, stage 1, Start or the first list card, Retry). Dialogs (pause, Codex, How to play, Curator Profile, Settings, the erase check) are modal; Settings and Help opened from the pause dialog return to it, the erase check to Settings; Escape closes the top one (never on the frame that opened it). A hidden window pauses the round and stores its snapshot; "Resume paused board" shows on the title while a snapshot exists.

- **Top bar**: compass and "Discovery Merge", the status line ("Local play — fully playable" as a guest, else "Playing as <name> · progress synced / saving… / cloud sync unavailable"), Help, Codex, Settings. Below 560 px (or when it does not fit) the buttons and the status go to their own rows.
- **Title**: key art (cover-fitted, at most 42 % of the height and leaving room for the menu; panel colour while it loads), tagline, Play, Next stage: <name> (once a Journey stage is restored), Daily Cabinet / Journey / Curator Profile cards (they wrap), Sign in with StarHermit (guests) and Invite a friend (signed in), Resume paused board.
- **Modes**: six cards in an auto-fill grid (min 240 px) with one-line rule summaries and ranked flags; Back.
- **Journey**: five theme groups of eight stage buttons (min 136 px); locked stages disabled; names announce stage, best, locked and mastery.
- **Set-up**: level name, rules summary, the ⏱ minutes / 👤 players / 🎲 seed / 🎯 action-limit marks (emoji icons), Ranked/Unranked badge, the daily note, Start. Also hosts the Learn, Practice and Challenge lists and Score Chase (this device's daily table, Copy today's challenge seed, and a Shared seed date field with Play seed: another day's cabinet, unranked).
- **Play**, wide (≥ 1024 px, not short landscape): left rail Requests + lesson panel (240–304 px), the board between, right rail score / actions / timer / Pause / Undo / Hint / Reset camera (208–256 px); Left-handed layout swaps the rails. Compact: the board fills the window above the thumb tray (Pause, Undo, Hint, Requests, Score; reversed when left-handed, wrapping on phones); Requests and Score open drawers over the board (≤ 320 px); a lesson's step and its Finish lesson button sit in a banner above the board. The 3D board is framed into the playfield (`setViewOffset`); the page colour paints around it.
- **Request strip** (compact): the open requests stay above the board as chips with icons, names and progress, ready ones outlined with a tick; below them the action count, limit and star target. A delivered item flies from its cell to its request (not under reduced motion).
- **2D board**: cells up to 86 px; a Field Kit is a gear with its product in the corner and a chain-coloured bar.
- **Challenge cards** show the saved best score and its actions (`save.challenges`, merged across devices by the better score).
- **Countdown**: Ready, Set, Go! (0.48 s each) over the board; skipped with reduced motion.
- **Results** (centred): headline (won green / lost red); a won Journey stage shows its wing's shelf holding each restored stage's top item, the newest dropping into place, other rounds the illustration (`cabinet-restored.webp` / `cabinet-locked.webp`); stars, personal best, requests done on a loss; breakdown, actions / invalid (when any) / elapsed / par / seed line, achievement lines, leaderboard line; Next stage (journey wins, focused), Retry and Home in a footer pinned to the bottom. The Codex fills as discoveries happen.

Must never be cut off: the Play button, the deliver buttons, the tray, the countdown, the results buttons. Pages taller than the window scroll; dialogs scroll their body and keep their buttons below it. Toasts (2.6 s, at most three) sit bottom-centre, above the tray in a round.

## 8. Art direction

**Hero**: the tray. The camera (`_frameCamera`) is an authored 38° perspective from the front-top, distance `span × 1.18` (landscape) or `× 1.5` (portrait, pushed back further when needed so the tray's full width fits the horizontal field of view), with an optional "top" tilt; the board is centred and rails never overlap it on desktop.

**Palette** (CSS tokens): background `#171310`, panel `#241d17`, panel-2 `#2e251d`, ink `#f2e9da`, ink-dim `#c4b6a2`, accent amber `#e0a458`, accent-2 sky `#8ecfff`, ok `#9fe08a`, danger `#ff7a6b`. Chains: tools `#c98f3d`, relics `#8d6bc9`, flora `#4d9e5f`, curios `#3d8fc9`. Themes (`THEMES`): Atelier of Dawn (sky `#2a2018`, key `#ffd9a0`, board `#8a6b4a`), Verdant Conservatory (`#16251c`, `#d8ffd2`, `#4f6b4a`), Midnight Observatory (`#0e1226`, `#aec4ff`, `#39406b`), Tidepool Grotto (`#0f2226`, `#a8f0e6`, `#3d6b6b`), Ember Archive (`#241317`, `#ffb08a`, `#6b4438`). High-contrast mode swaps to black panels, white ink, `#ffd24d` / `#66c2ff` accents.

**Shape language**: rounded felt cells in alternating tones on a walnut base; pieces are low rounded slabs carrying a chain-coloured label tile with the tier glyph and 1–6 pips; generators are brass-ringed cylinders with a slowly spinning torus; crates are dark banded boxes; cobwebs a translucent radial web decal. Selection is a gold ground ring, drag target green, hint blue and pulsing. Key art and illustrations are painterly lamp-lit miniatures in the same amber/walnut/cream palette.

**Graphics.** StarHermit Options provides the Auto and Custom modes. The runtime manages browser GPU timing, adaptive resolution and the device graphics budget. The cabinet uses ACES tone mapping (exposure 1.18), a key directional light with an orthographic shadow box fitted to the tray and prop ring, and a hemisphere fill (the browser build's three r160 intensities). At the detailed tiers the tray is walnut-grained with a brass inlay rim, cells are speckled felt on rounded slabs, pieces are rounded clear-coated slabs, generators gain a softly pulsing glowing gem band and an idle bob, crates show planks and metal bands, the back wall shows panelling, and a hanging brass lantern adds a warm flickering point light. Image-based lighting (`RoomEnvironment` through `PMREMGenerator`) gives the materials restrained reflections. Post-processing is the renderer's: ambient occlusion, bloom (threshold 0.92, so only the gem bands, lantern glass and bright highlights bloom), the colour grade with vignette in display space, and FXAA/SMAA/MSAA. Dust motes drift through the lamplight on the higher tiers. Ambient motion stops under the runtime's reduced-motion option.

**Graphics levels.** The runtime's Options choose the graphics level (Auto from the device, or a level), the render scale, adaptive resolution, the frame-rate limit and readout; `native/quality.ts` takes the engine-owned effects from the level (`levelSettings()`: shadows and the key light's map size, AO resolution and samples, bloom resolution, grade, anti-aliasing, the textures' anisotropy) and maps the runtime's quality tier (`frame().quality`) to the old preset's art and budget; the level's particle budget over the tier's anchor (×2 a level) scales sparks and motes up to 4× (capped at the pools). The table shows the anchor levels (quantum, molecular, terrestrial, galactic); the levels between take their own effects (e.g. atomic FXAA and the grade, planetary and stellar 4096² shadows). The old per-effect overrides are not offered. Changing the level rebuilds the tray, diorama and item meshes when the asset variants differ. Gameplay is identical at every level.

| Look | Low | Balanced | High | Ultra |
|---|---|---|---|---|
| Shadows | off | 1024² | 2048² | 4096² |
| Ambient occlusion / bloom / grade | off / off / off | off / ½-res / on | ½-res 8 / ½-res / on | full 16 / full / on |
| Anti-aliasing | None (the level's "off") | FXAA | SMAA | MSAA |
| Reflections, motes, detailed surfaces | off | on | on | on |
| Materials (tray, cells, pieces, crates, props) | Lambert | Standard | Physical (clearcoat pieces) | Physical |
| Rounded-box segments of pieces (cells/crates half) | 1 | 2 | 4 | 6 |
| Pedestal / torus-knot artefact segments | 8 | 12 | 20 | 32 |
| Sparks per merge burst (pool 240; low particles ≤ 18) | 12 | 20 | 40 | 60 |
| Dust motes (pool 90) | 16 | 30 | 60 | 90 |

**Typography**: the runtime's serif face (`ui.setFont({ family: "serif" })`) at 16 px; the runtime's interface and text size options scale it. Headings are 700 weight in the style sheet (the generic serif face may draw them regular).

**Motion**: spawn scale-in 0.28 s, merge pulse 0.22 s, move slide 0.25 s ease-in-out, camera reframe 0.6 s, win/lose camera pulse 0.5 s, particle bursts of 40 from a 240-point pool. Reduced motion (the runtime's option) snaps every tween to its end state, disables shakes, pulses, ring spin and bursts except the win burst, and skips the countdown. The countdown is drawn at 96 px, capped at 240 window pixels on high-DPI screens (the web runtime leaves out taller glyphs).

**Visual assets the design calls for**: title key art, win illustration, lock-up illustration, cover art, favicon/icon — all shipped (see §15). Board geometry stays procedural by design; no external models. Item icons are the browser build's emoji, drawn as text in the engine's StarHermit Emoji font (a system face that has one draws it first; ⛏️ ⚙️ 🕸️ ⏱️ are text-style there, drawn in the ink colour); the 3D label tiles bake them once the font has loaded.

## 9. Audio direction

Everything is short, wooden, brass and glass — cabinet sounds, not arcade sounds. Sounds play on the runtime's buses, whose volumes, mute and voice limit are in its Options: the music on `music`, effects and the ambience bed on `effects`; the old default bus levels (music 60 % × 0.5, effects 80 %, ambience 50 % × 0.35) are folded into each sound's gain. A hidden window or the pause dialog holds the ambience and music. In browsers audio starts at the first press. Music is a seeded minor-pentatonic sine arpeggio (root 196 Hz, one note every 620 ms, now and then an octave up), its notes rendered once into clips; the ambience is two seconds of seeded noise low-passed at 320 Hz, rendered into a looping clip. Clips load one at a time once the mixer runs; a cue whose clip is still loading is silent (the browser build's synthesized stand-ins are not ported: live synthesis graphs make clip loads fail on the web runtime).

### SFX event table (source of `sfx/manifest.txt`)

| Event id | File | Sound | Usage |
|---|---|---|---|
| tap | ui-tap.opus | crisp single wooden knock | tapping a Field Kit; tapping an empty cell with nothing selected |
| select | ui-select.opus | soft brass latch click | piece selected/deselected |
| spawn | item-spawn.opus | cork pop with airy fizz | rules `spawn` event |
| move | item-move.opus | wooden piece sliding on felt | rules `move` event |
| invalid | move-invalid.opus | dull double thud on a hollow box | any rejected command, tutorial-gated action, unavailable undo |
| merge | merge-success.opus | marble clink into a rising chime | rules `merge` event |
| discover | discovery-sparkle.opus | tiny bells over a harp glissando | rules `discover` event |
| deliver | deliver-parcel.opus | parcel slide, thump, stamp | rules `deliver` event |
| requestComplete | request-complete.opus | ink seal stamp and bell ding | rules `request-complete` event |
| win | win-fanfare.opus | small warm brass fanfare | rules `win` event |
| lose | lose-sting.opus | descending marimba, music box winding down | rules `lost` event |
| undo | undo-whoosh.opus | reversed page-flip whoosh | undo performed |
| hint | hint-glimmer.opus | two-note glass glimmer with a compass tick | hint shown |
| webClear | web-clear.opus | cobweb tearing with a dusty puff | merge onto a cobwebbed twin (layered under merge) |
| achievement | achievement-medal.opus | medal set on velvet, one ceremonial bell | results screen lists a new achievement |

## 10. Localization

All player-facing text ships in the nine locales: en-US, en-GB, es-419, es-ES, de-DE, fr-FR, fr-CA, pt-BR, it-IT. Strings are authored in US English and looked up by that text (`T('Play')`, `{name}` placeholders) through the engine's `strings` (`native/i18n.ts`); `assets/strings.json` holds the tables (en-GB lists only spelling differences); the account lines are the engine's `starhermit.*` keys. Content tables (`src/content.js` chain, tier, theme, stage, challenge and lesson texts; `ACHIEVEMENTS`; `INVALID_TEXT`) keep the English keys and are translated at display time, so saves and board snapshots stay language-neutral.

**Language source.** The runtime's interface language (`preferences().language`: Options → Language, else the account's preferred language, else the device's) picks the nearest shipped locale (the engine's locale chain); the old in-game Language selector is gone. A change re-renders everything at once (the UI is immediate mode); the round, its clock and the save are untouched. Layout allowances: text that does not fit wraps (`ui.paragraph`), buttons wrap their label or their row, cards wrap.

## 11. Accessibility

- **Keyboard and pad path**: title → Play → mode card → set-up → Start → arrows move the board focus → Enter taps/selects → Tab reaches the Deliver buttons (wide) or the tray's Requests drawer (compact) → results buttons. Escape cancels, closes or pauses.
- **Screen readers**: every widget has a name; in 3D each cell is a named target (`ui.target`, the old `describeCell` text: item, tier, cobweb state, row and column); on the 2D board each cell is a button with that name. Announcements: screen and step changes, selections, discoveries, request completion, hints (polite); invalid actions and the results headline and total (assertive).
- **Contrast and colour**: ink on panel exceeds 10:1; chain colour is reinforced by the icon and tier pips, plus a chain-letter badge on the 2D board in colour-vision-safe mode; the runtime's high-contrast option swaps the palette (black panels, white ink, `#ffd24d` / `#66c2ff` accents) and the label tiles.
- **Options**: reduced motion, high contrast, interface and text size, volumes and mute in the runtime's Options; in Settings: Left-handed layout, Use 2D board, Camera tilt (default / top-down), Colour-vision-safe palette, Haptics (a short vibration on refused actions), Hints enabled (hides the Hint button and the key), Replay tutorials, Change keys and buttons, Erase local progress.
- **Targets**: every button ≥ 44 logical px tall; 2D cells 41.6–67.2 px.

## 12. StarHermit integration

The game is an engine script game; all platform access goes through the runtime (`starhermit:platform`, `starhermit:storage`); the game never sees a token.

- **Player**: `player()` (signed in or a guest); the top bar and Curator Profile show the display name; guests keep the local `guest-…` id (engine storage). Guests sign in through the runtime's Account dialog (title → Sign in with StarHermit, `requestSignIn`).
- **Save**: persist.js's checksummed document is the game's save (`saves`, schema 1) on the device and in the account's cloud slot. A conflict between two devices merges both with `mergeSaves` (better journey score per stage, daily completion OR and higher score, union of streak days and lessons, max codex tier and lifetime stats, earliest achievement unlock, de-duplicated device daily board). When the account's copy replaces the device's it is merged in. **Migration**: the browser build's slot (`game:<slug>`, the JS SDK's `saveJSON` of the same document) shows as foreign; it is parsed (`parseSave`), merged with the device's progress and saved over once (`replaceForeign`). Guests' old browser `localStorage` progress cannot migrate.
- **Options**: the game's options (above) are `settings` keys (synced with the account). Their first values come from the browser build's account settings (its mirrored save settings, read through `settings.legacy`) or, failing those, from the save document's `settings`; then the old keys (the save-settings keys, `graphics`, `quality`, `ui.language`, `audio.options`, `graphics.gpu.*`) are removed.
- **Clock**: the daily cabinet's date is the platform's clock (`serverNow`), else the device's UTC date when offline.
- Signed-in Journey, Daily, and ranked Challenge rounds post through `score-script.js`. The script accepts totals from 0 to 100,000 and posts them to `high-score`, where higher totals rank first. Results show the rank or submission status. Three-alike challenges, Learn, Practice, shared seeds, and guest rounds omit submission.
- **Invite link**: signed in, the title shows "Invite a friend": copies the platform invite link (shown in a toast if copying is blocked).
- **Cabinet visits** use private two-seat platform rooms. A persistent game session stores the trays and applies gifts to both trays together in the server script.
- **Controls**: the `control.*` / `engine.gamepad.*` actions above; rebinding is the runtime's.
- **Report a problem, crash reports, sound and frame-rate options, language, graphics**: the runtime's own.

## 13. Technical architecture

- **Rules** are pure; the session is the only writer of rules state; `render.ts` and `screens.ts` read snapshots and event lists. UI state (selection, focus, drawers, dialogs) never touches simulation state.
- **Time**: the runtime's fixed steps (60 Hz) drive the session clock, the countdown, the input lock, the hint's 2.6 s, the results delay and the tweens, so play scripts replay exactly; ambient motion follows the rendered frame.
- **Determinism/replay**: `replayEnvelope()` = schema 1, rules and content versions, level id, seed, initial hash, ordered commands, per-command hashes, result; `replay(level, commands)` rebuilds any round.
- **Persistence**: the save document (engine save); the paused board's snapshot (`discovery-merge.snapshot.v1`, engine storage, written after each action, every 5 s, on pause, on a hidden window and on quit); the guest id. persist.js keeps calling `localStorage`, a shim in `native/platform.ts`.
- **Rendering**: one scene; the camera is active only in a round. Geometries are shared; meshes and materials are disposed when replaced. A full 7×7 board is ≈ 170–200 meshes and one 240-point spark cloud.
- **Pure logic as ES modules**: `src/` is imported by the TypeScript (`allowJs`) and by the node tests unchanged.

## 14. Testing and acceptance criteria

`npm test` runs:
- `npm run test:unit` (node --test): `rules.test.mjs` (spawn determinism, charges, merge/mismatch/max-tier, cobweb and move rules, delivery and win, move-limit and no-legal-moves losses, serialization, replay hashes, scoring, time bonus, malformed-command fuzz, `validateLevel` on every stage, greedy winnability), `save.test.mjs` (the browser build's cloud document parses, `mergeSaves` keeps the better side and seals again, the injectable session clock), `i18n.test.mjs` (every `T`/`N` key in `src/` and `native/` and every content string exists in all locales with the same placeholders; no stale keys).
- `npm run test:native` (`tests/native.mjs`): the web index matches the files, `tsc` (no `skipLibCheck`), `starhermit check .` with no warnings, and every `tests/native/*.play` as a signed-out render check driving the real UI: `journey-stages.play` (generated by `tools/gen-plays.mjs`: stage 1 played by keys to "Cabinet restored!", deliveries through the Requests drawer, Next stage plays stage 2, Home shows 2 / 40), `learn-lesson.play` (Lesson 1 by keys, Finish lesson, results), `practice-board2d.play` (Settings → Use 2D board, a Practice board by clicks: Field Kit, Undo, Hint, Escape pauses, Leave round, Resume paused board restores it), `screens.play` (Help, Codex, Profile, the Daily set-up, Score Chase, a Challenge round with a touch on a cell target, Pause → Help → Resume, the Score drawer).
- `npm run test:browser` (`tools/browser-play.mjs`): the packaged loader in Chrome on the GPU at desktop 1366×768, phone 390×844 (DPR 3) and phone landscape 844×390 — Play, Learn, Lesson 1, the Field Kit tapped twice (keys on desktop, taps on the phones) — failing on console errors or warnings or the runtime's error screen.

`tests/playtest/` holds exploratory playtest scripts on the shared harness `lib.mjs` (not part of `npm test`).

QA bar: no console errors or warnings; no text or control clipped at 1366×768, 960×540, 390×844 or 844×390; every feature reachable by visible UI.

## 15. Asset inventory

| Path | Purpose | Source | Status |
|---|---|---|---|
| `assets/key-art.webp` (1200×672, 68 KB) | Title-screen hero | FLUX.2 klein, seed 2020, 28 steps | generated in this pass, wired |
| `assets/cabinet-restored.webp` (640×400, 26 KB) | Results illustration on a win | FLUX.2 klein, seed 2021 | generated in this pass, wired |
| `assets/cabinet-locked.webp` (640×400, 24 KB) | Results illustration on a loss | FLUX.2 klein, seed 2022 | generated in this pass, wired |
| `coverart.png` (1200×675, 356 KB) | Platform cover | key art scaled and palettised | replaced in this pass (previous file was a generic placeholder) |
| `icon.png` | Platform icon | authored | shipped |
| `sfx/*.opus` × 12 (tap … undo) | Core cues, see §9 | MOSS-SoundEffect v2.0 | shipped |
| `sfx/hint-glimmer.opus`, `sfx/web-clear.opus`, `sfx/achievement-medal.opus` | hint, webClear, achievement cues | MOSS-SoundEffect v2.0, 100 steps | generated in this pass, wired |
| `sfx/manifest.txt` | Canonical clip → event → description → usage list | hand-written | added in this pass |
| Board, pieces, generators, crates, cobwebs, diorama props | In-game 3D | procedural (`native/render.ts`), canvas-drawn label tiles | shipped |
| 3D models / character animation | — | not called for (no hero prop, no humanoid) | n/a |

## 16. Known limitations

- The daily board is per-device only; there is no shared daily ranking.
- Leaderboard scores are client-reported totals, range-checked by `score-script.js` (the platform's policy for solo games).
- `legalActions` lists one direction per mergeable pair (lower cell → higher cell) so hints never suggest merging onto the lower cell, although `applyMerge` accepts either direction when the player chooses it.
- Stage 5 lists "crates block cells" in its rules summary but its crate count is 0; crates first appear on stage 6.
- "Brisk Catalog" differs from a standard 6×6 board only by theme; its speed target is the ordinary par-clock time bonus.
- Practice seeds come from the platform clock and the frame count and cannot be shared or replayed after the round.
- Erase local progress saves a fresh document, which also replaces the account's cloud copy.
- Guests' progress kept in the old browser build's `localStorage` does not carry over (cloud saves do).
- Music and ambience are synthesized; there are no authored music stems.
- On the web runtime a glyph taller than about 256 window pixels is dropped from the overlay; the countdown is capped to stay under it.

## Design intent not yet implemented

- Per-locale number and time formatting.
- Friends filter on the daily board; platform achievement unlocks mirroring the six local ones.
- Enumerating both merge directions in `legalActions` so hints can free the more useful cell.
- Distinct "speed" rules for Brisk Catalog (tighter par, visible countdown).
- Haptic pulses on merge and request completion.

<!-- regional-localization:start -->

### Regional interface languages

The string tables include complete regional variants for `fr-BE`, `de-BE`, `en-SG`, `en-HK`, `en-BQ`, `es-CO`, `de-IT`, `fr-IT`, `es-CL`, `es-AR`, `es-EC`, `de-BR`. These reuse the corresponding existing translations in their language family. The runtime can resolve the exact regional tag. Language selection is available from Settings → Language or F2 and is saved per player in `ui.language`. Changes apply during play. Additional national, regional and indigenous language packs are only shipped once every English message has a translation with intact placeholders and markup. Complete additional language tables: `ja-JP`, `nl-BE`, `zh-SG`, `ms-SG`, `ta-SG`, `zh-HK`, `yue-HK`, `nl-NL`, `fi-FI`, `sv-FI`, `et-EE`, `id-ID`, `vi-VN`, `ru-FI`, `ru-EE`, `su-ID`, `da-DE`, `lb-BE`, `co-FR`, `eu-FR`, `ca-FR`, `oc-FR`, `sl-IT`, `fur-IT`, `ca-IT`, `oc-IT`, `ca-ES`, `eu-ES`, `gl-ES`, `bew-ID`, `km-VN`.

<!-- regional-localization:end -->

## Engine 1.62.0

Browser play uses the StarHermit 1.62.0 web runtime on WebGPU, or WebGL 2 where WebGPU is missing. Automatic ray-traced shadows are enabled on supported Vulkan devices, with mapped-shadow fallbacks elsewhere. Packaging creates block-compressed runtime textures and compressed glTF copies, retaining original image fallbacks.

The help screen replays through retained native UI while its contents, options, layout and key bindings are unchanged.

Browser rendering uses the engine's asynchronous pipeline creation so newly encountered materials do not stall the page. The runtime now translates reduced native shader stages when a frame needs them.

**Frame rate.** The game caps itself at 30 frames a second on the title (its page covers the window and the cabinet does not draw there) and, under a finger (`primaryPointer() === "coarse"`), on the phone graphics levels (`levelIndex` ≤ 3), where even 33 ms frames replace uneven ones; elsewhere there is no game cap. The round clock stays 60 fixed steps a second whatever the frame rate. The engine sets the cap aside while its menus are open, and the player's Frame rate limit still applies.

**Still scenery.** The tray (its base, brass rim and cells, as one group), the cabinet floor and back wall, and the restoration pedestals are `movable = false`, so the renderer caches them in shadow maps from the first frame and the scene's sync skips their transforms. Items, the turning artefacts on the pedestals, the swaying lantern, the rings, motes and sparks stay movable.

Higher graphics tiers use native per-object motion blur for moving pieces and effects. Camera motion stays sharp, lower tiers omit the effect, and the runtime's Motion blur and Reduce motion preferences remain authoritative.

On engine 1.53.0 and later, browser play through WebGL 2 compiles a frame's shader programs together and holds that frame until they are linked, blends skinned meshes in one pass, reuses the window pass's depth, and uses a hardware WebGL 2 context when WebGPU's adapter is software.

Slow mobile devices use the engine’s per-GPU throughput calibration. WebGPU Auto uses GPU timings where available. On untimed backends, Auto keeps the render scale when lowering it fails to improve frame delivery.

## Furnishings

Completing the first Journey board opens Furnishings from the title. Eight exhibits unlock as Journey restoration progresses. Three upgrade as more stages are restored and keep their placement. Pick an exhibit and touch a point on the gallery floor, or focus the floor and use the arrow keys or D-pad. The next board shows the restored gallery behind the tray. Placements persist in local and cloud saves, with the latest edit applied per exhibit.

## Apprentice Cabinet

This unranked challenge starts with two apprentices. Their Collect buttons assign reachable, completed curiosities from the tray. The apprentices walk around crates, carry the curiosities home, and deliver them to the request. They return any now-unneeded curiosity to its reserved cell. Merge idle apprentices to reach a farther shelf with the combined apprentice. The route and carried piece survive pausing and resuming, and each successful delivery counts as one action.

## Expanded Catalog

The five catalog workshops add 30 collection families with six objects each. Each family has a commission, a two-family workshop and a deeper exhibition, adding 90 boards to the original 40-stage Journey. The first board in each wing is open from Play. Restorations unlock the next board in that wing, retain a personal best and add discovered objects to the Codex. The catalog has its own progress record, merges best results across devices, and uses unranked scoring.

## Cabinet visits

Signed-in players can create a private visit, share its join code, and explore each other's visit cabinets. Each participant can merge items in their own tray and leave one crafted curiosity in an open square on the other tray. Both players see the same transfer. A full receiving tray keeps the selected item with its owner. An active visit can be reopened from the list; either member can end it. Visit trays are separate from ranked play and the local Journey save.
