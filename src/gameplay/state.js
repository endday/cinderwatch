export const G = {
  B: null,
  t: 0,
  gold: 0,
  slain: 0,
  level: 0,      // 0-indexed Rift Floor
  run: 1,
  best: 1,
  phase: 'play', // 'play' | 'clear' | 'crumble' | 'rise' | 'defeat'
  phaseT: 0,
  slowmo: 0,
  paused: false,
  advance: false,
  autoEquip: true,

  // ARPG entities
  hero: null,
  mons: [],
  proj: [],
  loot: [],
  orbs: [],
  shrines: [],
  chests: [],
  forge: null,
  meteors: [],
  hazards: [],
  floaters: [],
  hbars: [],
  portal: null,

  // Floor objective tracking
  floorTotal: 0,
  floorSlain: 0,
  bossSpawned: false,
  bossAlive: false,
  bossDown: false,
  boardSeed: 4,
  boardIndex: 0,
};
