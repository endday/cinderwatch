# Cinderwatch: Ashen Rift (灰烬裂隙)

Self-contained WebGL2 dark-fantasy isometric Action-RPG built with layered ES Modules (`src/`) and bundled via `esbuild` into a single dependency-free `index.html`.

---

## Play / Build

- **Play directly**: open `index.html` in any WebGL2-capable desktop or mobile browser.
- **Build bundle**:
  ```bash
  npm run build        # bundles src/app/main.js -> index.html via esbuild
  npm run build:check  # verifies source builds cleanly without stale artifacts
  npm run watch        # rebuilds automatically on edits to src/
  npm test             # runs native node:test suite (tests/unit.test.mjs)
  ```
- **Python wrapper**: `python3 tools/build.py [--check]` delegates to `tools/build.mjs` (plus optional minification).

### Controls

- **Desktop**:
  - `WASD` / Arrow keys or Left-Click drag to move; click/hold Left-Click to strike (`Shift` + Left-Click to attack in place).
  - `1` `2` `3`: cast learned active skills; `Space`: dodge roll; `Q`: drink healing potion; `E`: interact (shrines, loot, anvil forge, rift portal).
  - `B` / `I`: Inventory & Skill loadout; `Tab` / `M`: World Map; `Esc` / `P`: Pause; `R`: Quick retry after defeat.
- **Mobile / Touch**: virtual left thumbstick + right action cluster (Attack, Dodge, Potion, Interact, Skills, Auto-attack toggle, Bag & Map).
- **URL Hash Flags** (`index.html#key=val&...`): `seed=<n>`, `floor=<n>`, `biome=<n>`, `q=<0.4..2>`, `lite=1`, `nodof=1`, `noopt=1`, `rotate=0|1|-1`.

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
| **App** | `src/app/main.js`, `src/shell.html` | Composition root wiring `BUS` events, saved preferences, frame loop (`step`/`boot`/`start`/`window.__cw`), and HTML shell template |
