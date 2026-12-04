# Cinderwatch: Ashen Rift (灰烬裂隙)

Self-contained WebGL2 dark-fantasy isometric Action-RPG built with layered ES Modules (`src/`) and bundled with `Vite` into a single dependency-free `index.html`. It plays as a dungeon extraction raid: go in with what you carry, loot, and walk it out alive or lose it.

**Design roadmap:** the planned rework of the gameplay loop is written up in [`docs/extraction-loop-design.md`](docs/extraction-loop-design.md) (Chinese): fixed maps with a dark deep zone, enemy perception, stamina-based melee, bows and spells with limited charges, loot, equipment, skills and four delivery phases. The game as it is today does not match it yet.

---

## Play / Build

- **Play directly**: open `index.html` in any WebGL2-capable desktop or mobile browser.
- **Develop**: `npm run dev` starts the Vite dev server and prints a local URL; it reloads the page whenever a file under `src/` changes. Needs Node 20.19+ or 22.12+.
- **Build bundle** (after `npm install`):
  ```bash
  npm run build             # bundles src/app/main.js -> dist/index.html, then copies it to index.html
  npm run build -- --minify # same, minified
  npm run build:check       # builds and checks dist/index.html only, leaves index.html alone
  npm run preview           # serves the built dist/ folder
  npm test                  # runs native node:test suite (tests/unit.test.mjs)
  ```
- **Python wrapper**: `python3 tools/build.py [--check] [--minify]` delegates to `tools/build.mjs`.

## The loop: raid, extract or lose it

Every descent is a raid. What you find is yours only if you walk it out.

- **Base.** You start inside a walled base: its own small map, with no monsters. Walk up to a building and press `E`: the stash (carry, sell, insure), the anvil (gamble, enhance), the bounty board and the upgrade altar. The departure gate is the keep gatehouse at the north end; at the gate you pick the starting floor and leave. The same panels also open from the keyboard (`B` stash, `U` upgrades, `J` bounties, `G` departure). Level and skills are permanent.
- **Loot.** Monsters drop gear and salvage. Supply crates, bone urns, burial caskets and reliquaries open with `E`; the valuable ones sit by the arena and the cathedral. Elites and bosses can drop a rift key.
- **Pressure.** Each floor has an 8-minute limit. Monsters grow stronger every 30 seconds, and when the clock runs out the rift collapses and drains your health.
- **Extract.** The gate rift is open from the start: stand still for 4 seconds to leave with your bag, your secure container and whatever you are wearing. Two wilderness rifts need a rift key. Killing the floor boss opens a rift where it fell and unlocks going one floor deeper.
- **Lose it.** Dying drops everything you carried in and found during that run. Only the secure container comes home (2 slots, more with upgrades).
- **Bounties.** The board in camp (`J`) holds three contracts: kill N monsters in one raid, open N containers, bring back N salvage, reach floor N, and so on. Progress only counts when you extract alive. A finished contract pays out on the result screen and is replaced.
- **Insurance.** In the stash panel you can insure a worn item for a small fee. If you die with it, it is returned to the stash. The cover lasts one raid, whether you extract or die.

In a raid, open the bag with `B` or `I` and put your most valuable finds into the secure container before you push on. Worn items count too: right-click a worn item to **unequip** it to the bag or to put it **straight into the secure container** (you have to take it back out to wear it again).

Right-click any item in the bag panel or the base stash panel for what you can do with it: in a raid, equip, move to the secure container or salvage; in the base, move between stash and loadout, or insure. An entry that cannot be used is greyed out with the reason next to it. On a phone the same actions are buttons under the item details.

The world map (`N`) marks rifts and extraction points once you have been near them, and reliquaries that are still unopened on explored ground. Monsters only show on the map while they are in your sight; the floor boss always does.

On a phone, walk up to a building and tap the prompt that appears; the console's bag button opens the stash while in the base. At the departure gate, tap the prompt, tap the floor button to change the starting floor, then tap the departure button.

### Controls

- **Desktop**:
  - `WASD` / Arrow keys or Left-Click drag to move; click/hold Left-Click to strike (`Shift` + Left-Click to attack in place).
  - Right-Click: on an item in the bag or stash panel, opens its action menu; elsewhere it casts the first skill.
  - `1` `2` `3`: cast learned active skills; `Space`: dodge roll; `Q`: drink healing potion; `E`: interact (buildings and the departure gate in the base; shrines, loot, containers and rifts in a raid).
  - `B` / `I`: Inventory & Skill loadout (in the base it opens the stash); `N`: World Map; `Esc` / `P`: Pause; `R`: return to the base after a raid ends.
- **Mobile / Touch**: virtual left thumbstick + right action cluster (Attack, Dodge, Potion, Interact, Skills, Auto-attack toggle, Bag & Map).
- **URL Hash Flags** (`index.html#key=val&...`): `seed=<n>`, `floor=<n>`, `biome=<n>`, `q=<0.4..2>`, `lite=1`, `nodof=1`, `noopt=1`, `rotate=0|1|-1`. Debug: `camp=0` starts straight in a raid, `raid=<s>` fast-forwards the floor timer, `gold=<n>`, `reset=1` wipes the camp save.

---

## Module Architecture (`src/`)

Strict downward-only dependency graph (`core -> data -> render/audio/world -> gameplay -> ui -> app`):

| Layer | Directory / Files | Responsibility |
| :--- | :--- | :--- |
| **Core** | `src/core/three.js`, `util.js`, `bus.js`, `formulas.js`, `storage.js` | Three.js entry, math/noise/RNG utilities, `BUS` event bus, shared ARPG formulas, `localStorage` persistence wrapper |
| **Data** | `src/data/biomes.js`, `monsters.js`, `skills.js`, `items.js` | Biome palettes & weather presets, monster stats/elite affixes/eyes, skill catalog, item bases/prefixes/uniques/shrines |
| **Render & Audio** | `src/render/camera.js`, `gfx.js`, `post.js`, `fx.js`, `weather.js`, `biome-look.js`, `rig.js`, `bestiary.js`, `src/audio/synth.js` | Isometric snapped camera, custom instanced/soup materials, multi-pass post FX (SSAO, mist, DoF, bloom, pixel-grid upsample), pooled lights/sprites/debris, procedural Web Audio SFX & music |
| **World** | `src/world/constants.js`, `layout.js`, `props.js`, `flora.js`, `terrain.js` | Deterministic POI & road graph generation (`genLayout`), landmarks & bridges, biome props/foliage, chunked terrain streaming (`buildBoard`, `updateChunkStreaming`) |
| **Gameplay** | `src/gameplay/state.js`, `fog.js`, `combat-text.js`, `physics.js`, `loot.js`, `inventory.js`, `skill-tree.js`, `combat.js`, `skills.js`, `hero.js`, `monsters.js`, `floor.js` | Game state `G`, dirty-tracked fog of war, crit/elemental damage floaters, capsule terrain collision, loot/shrines/forging, skill drafting, combat/boss logic, hero & monster AI, floor transitions |
| **UI** | `src/ui/pixelfont.js`, `context.js`, `primitives.js`, `orbs.js`, `minimap.js`, `hud-desktop.js`, `hud-mobile.js`, `modals.js`, `world-overlay.js`, `input.js`, `index.js` | 5×7 pixel font + icons, cached HP/Mana orbs (`ImageData`), cached minimap & world map, desktop & mobile HUDs, modals (pause/altar/forge/bag/defeat), floating damage numbers & world tooltips |
| **App** | `src/app/main.js`, `src/index.html` | Composition root wiring `BUS` events, saved preferences, frame loop (`step`/`boot`/`start`/`window.__cw`), and the Vite entry page |
| **Extraction loop** | `src/data/camp.js`, `src/gameplay/camp.js`, `raid.js`, `containers.js`, `item-actions.js`, `src/ui/camp.js`, `item-menu.js` | Base upgrade, salvage and container tables; the persistent base (stash, loadout, gold, upgrades); raid rules (timer, frenzy, extraction channel, rifts); openable containers; what can be done with an item and why not (`itemActions`); stash, departure and result screens; the item context menu and its buttons |
| **Base map** | `genCampLayout` in `src/world/layout.js`, `buildBoard(..., 'camp')` in `src/world/terrain.js`, the base buildings and fence in `src/world/props.js`, `populateCamp` in `src/gameplay/floor.js` | A fixed small map in Ashen Pass: the keep gatehouse as the departure gate, four function buildings around a plaza, a fence ring; no monsters |
