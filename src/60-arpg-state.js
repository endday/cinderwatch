// ============================================================================
// Cinderwatch: Ashen Rift — State, Fog of War, Mana, 8-Skill Pool & Gear
// ============================================================================

const G = {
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
  speed: 1,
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
  seen: {},
  boardSeed: 4,
  boardIndex: 0,
};

// ----------------------------------------------------------------------------
// Fog of War Texture & Visibility Queries
// ----------------------------------------------------------------------------

const FOG_N = 128;
const FOG_CELL = 0.6;
const FOG_WIN_SPAN = FOG_N * FOG_CELL;
const FOG_WORLD_N = Math.round((2 * BH) / FOG_CELL);
const FOG = {
  N: FOG_N,
  cell: FOG_CELL,
  winSpan: FOG_WIN_SPAN,
  worldN: FOG_WORLD_N,
  data: new Uint8Array(FOG_N * FOG_N * 4),
  worldExp: new Uint8Array(FOG_WORLD_N * FOG_WORLD_N),
  exploredCells: 0,
  tex: null,
  winX0: 0,
  winZ0: 0,
  originX: -FOG_WIN_SPAN * 0.5,
  originZ: -FOG_WIN_SPAN * 0.5,
};

function resetFog() {
  if (!FOG.tex) {
    FOG.tex = new THREE.DataTexture(FOG.data, FOG_N, FOG_N, THREE.RGBAFormat);
    FOG.tex.minFilter = THREE.LinearFilter;
    FOG.tex.magFilter = THREE.LinearFilter;
    FOG.tex.wrapS = THREE.ClampToEdgeWrapping;
    FOG.tex.wrapT = THREE.ClampToEdgeWrapping;
    FOG.tex.flipY = false;
  }
  FOG.worldExp.fill(0);
  FOG.exploredCells = 0;
  for (let i = 0; i < FOG_N * FOG_N; i++) {
    const o = i * 4;
    FOG.data[o] = 0;
    FOG.data[o + 1] = 0;
    FOG.data[o + 2] = 0;
    FOG.data[o + 3] = 255;
  }
  FOG.winX0 = 0;
  FOG.winZ0 = 0;
  FOG.originX = -FOG_WIN_SPAN * 0.5;
  FOG.originZ = -FOG_WIN_SPAN * 0.5;
  FOG.tex.needsUpdate = true;
  if (typeof R !== 'undefined' && R.fogInfo) {
    R.fogTex = FOG.tex;
    R.fogInfo.set(FOG.originX, FOG.originZ, 1 / FOG_WIN_SPAN, 14.5);
  }
}

function revealFogDisc(wx0, wz0, rad, setLive = true, setExp = true) {
  const WN = FOG.worldN, cell = FOG_CELL;
  const cx = (wx0 + BH) / cell;
  const cz = (wz0 + BH) / cell;
  const rc = Math.ceil(rad / cell) + 2;
  const x0 = Math.max(0, Math.floor(cx - rc)), x1 = Math.min(WN - 1, Math.ceil(cx + rc));
  const z0 = Math.max(0, Math.floor(cz - rc)), z1 = Math.min(WN - 1, Math.ceil(cz + rc));
  for (let iz = z0; iz <= z1; iz++) {
    const wz = (iz + 0.5) * cell - BH;
    const lz = iz - FOG.winZ0;
    const inZ = lz >= 0 && lz < FOG_N;
    for (let ix = x0; ix <= x1; ix++) {
      const wx = (ix + 0.5) * cell - BH;
      const d = Math.hypot(wx - wx0, wz - wz0);
      if (d > rad) continue;
      const v = Math.round(smooth(rad, rad * 0.52, d) * 255);
      if (setExp) {
        const wIdx = iz * WN + ix;
        const prev = FOG.worldExp[wIdx];
        if (v > prev) {
          if (prev <= 20 && v > 20) FOG.exploredCells++;
          FOG.worldExp[wIdx] = v;
        }
      }
      if (inZ) {
        const lx = ix - FOG.winX0;
        if (lx >= 0 && lx < FOG_N) {
          const o = (lz * FOG_N + lx) * 4;
          if (setLive && v > FOG.data[o + 1]) FOG.data[o + 1] = v;
          if (setExp && v > FOG.data[o]) FOG.data[o] = v;
        }
      }
    }
  }
  if (FOG.tex && !setLive) FOG.tex.needsUpdate = true;
}

function updateFog(hx, hz, visionR = 14.5) {
  if (!FOG.tex) resetFog();
  const N = FOG_N, WN = FOG.worldN, cell = FOG_CELL;
  const hWx = Math.round((hx + BH) / cell);
  const hWz = Math.round((hz + BH) / cell);
  FOG.winX0 = clamp(hWx - (N >> 1), 0, WN - N);
  FOG.winZ0 = clamp(hWz - (N >> 1), 0, WN - N);
  FOG.originX = -BH + FOG.winX0 * cell;
  FOG.originZ = -BH + FOG.winZ0 * cell;

  // Persist exploration into world map, then slice rolling 128x128 window
  revealFogDisc(hx, hz, visionR, false, true);
  if (G.portal) revealFogDisc(G.portal.x, G.portal.z, 4.6, false, true);

  for (let lz = 0; lz < N; lz++) {
    const wRow = (FOG.winZ0 + lz) * WN + FOG.winX0;
    let dOff = lz * N * 4;
    for (let lx = 0; lx < N; lx++, dOff += 4) {
      FOG.data[dOff] = FOG.worldExp[wRow + lx];
      FOG.data[dOff + 1] = 0;
    }
  }
  revealFogDisc(hx, hz, visionR, true, false);
  FOG.tex.needsUpdate = true;
  if (typeof R !== 'undefined' && R.fogInfo) {
    R.fogTex = FOG.tex;
    R.fogInfo.set(FOG.originX, FOG.originZ, 1 / FOG_WIN_SPAN, visionR);
  }
}

function fogExpAt(x, z) {
  const WN = FOG.worldN;
  const ix = clamp(Math.floor((x + BH) / FOG_CELL), 0, WN - 1);
  const iz = clamp(Math.floor((z + BH) / FOG_CELL), 0, WN - 1);
  return FOG.worldExp[iz * WN + ix] / 255;
}

function fogLiveAt(x, z) {
  const ix = Math.floor((x + BH) / FOG_CELL) - FOG.winX0;
  const iz = Math.floor((z + BH) / FOG_CELL) - FOG.winZ0;
  if (ix < 0 || ix >= FOG_N || iz < 0 || iz >= FOG_N) return 0;
  return FOG.data[(iz * FOG_N + ix) * 4 + 1] / 255;
}

// ----------------------------------------------------------------------------
// 8-Skill Pool & Level-Up Trade-Off System (3 Active Sockets)
// ----------------------------------------------------------------------------

const SKILLS = {
  whirlwind: {
    id: 'whirlwind', name: '旋风烈斩', icon: 'skWhirl', mana: 22, cd: 3.4, col: '#ffb55a',
    desc: r => '360° 狂暴旋转，触发 ' + (2 + Math.floor((r - 1) / 2)) + ' 段斩击，每段造成 ' + Math.round(132 + (r - 1) * 26) + '% 伤害',
  },
  storm: {
    id: 'storm', name: '风暴连锁', icon: 'skBolt', mana: 28, cd: 4.8, col: '#7fd0ff',
    desc: r => '释放高压连锁闪电弹射至多 ' + (4 + r) + ' 个敌人，造成 ' + Math.round(175 + (r - 1) * 32) + '% 雷伤并缓速',
  },
  fireball: {
    id: 'fireball', name: '爆裂火球', icon: 'skFire', mana: 32, cd: 4.4, col: '#ff7a38',
    desc: r => '投掷重型爆裂火球，轰击 ' + (3.0 + r * 0.35).toFixed(1) + ' 米范围造成 ' + Math.round(245 + (r - 1) * 40) + '% 火焰伤害',
  },
  frostnova: {
    id: 'frostnova', name: '极寒新星', icon: 'skFrost', mana: 26, cd: 5.4, col: '#9ee4ff',
    desc: r => '爆发环形霜冻冲击波，半径 ' + (4.5 + r * 0.45).toFixed(1) + ' 米造成 ' + Math.round(165 + (r - 1) * 30) + '% 冰伤并重度冰缓',
  },
  charge: {
    id: 'charge', name: '灰烬冲锋', icon: 'skCharge', mana: 20, cd: 4.0, col: '#ffaa58',
    desc: r => '无敌姿态向前猛冲，击退沿途敌人并留下炽焰尾迹，造成 ' + Math.round(190 + (r - 1) * 34) + '% 伤害',
  },
  warcry: {
    id: 'warcry', name: '战吼统御', icon: 'skCry', mana: 24, cd: 8.5, col: '#f4c842',
    desc: r => '震退周围敌人并回血 ' + (14 + r * 3) + '%，获得 +38% 攻击与 +18% 暴击持续 ' + (5 + r) + ' 秒',
  },
  fan: {
    id: 'fan', name: '暗影飞刃', icon: 'skFan', mana: 24, cd: 3.6, col: '#d8b4ff',
    desc: r => '扇形投掷 ' + (3 + r * 2) + ' 把穿透飞刃（+25% 暴击率），每刃造成 ' + Math.round(88 + (r - 1) * 16) + '% 伤害',
  },
  meteor: {
    id: 'meteor', name: '天坠陨石', icon: 'skMeteor', mana: 42, cd: 7.0, col: '#ff5d38',
    desc: r => '召唤陨石砸落指针位置（0.65s 后坠地），造成 ' + Math.round(345 + (r - 1) * 55) + '% 毁灭性火焰爆炸',
  },
};
const SKILL_IDS = Object.keys(SKILLS);

function openSkillChoice() {
  const h = G.hero;
  if (!h || h.skillChoice) return;
  const upgradeCands = [];
  const newCands = [];

  for (const id of SKILL_IDS) {
    const slotIdx = h.skillSlots.findIndex(s => s && s.id === id);
    if (slotIdx >= 0) {
      const rank = h.skillSlots[slotIdx].rank;
      if (rank < 5) upgradeCands.push({ id, isUpgrade: true, slotIdx, nextRank: rank + 1 });
    } else {
      newCands.push({ id, isUpgrade: false, slotIdx: -1, nextRank: 1 });
    }
  }

  // Shuffle helper
  const shuf = arr => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };
  shuf(upgradeCands);
  shuf(newCands);

  const ownedCount = h.skillSlots.filter(Boolean).length;
  const cards = [];
  if (ownedCount === 0) {
    // First skill pick: offer 3 distinct new skills
    for (let i = 0; i < 3 && i < newCands.length; i++) cards.push(newCands[i]);
  } else {
    // Mix upgrades and new skills so player always faces meaningful trade-offs
    if (upgradeCands.length) cards.push(upgradeCands.shift());
    if (newCands.length) cards.push(newCands.shift());
    const rest = shuf(upgradeCands.concat(newCands));
    while (cards.length < 3 && rest.length) cards.push(rest.shift());
  }

  if (!cards.length) return;
  h.pendingPicks = Math.max(0, h.pendingPicks - 1);
  h.skillChoice = {
    cards,
    replaceCard: null,
    selectedIdx: -1,
    replaceIdx: -1,
    openGrace: 0.28,
  };
  h.lmbMode = null;
  if (typeof UI !== 'undefined') {
    if (UI.dropTouches) UI.dropTouches();
    else UI.lmbDown = false;
  }
  sfx('horn', h.x, h.z, 0.75);
}

function chooseSkillCard(idx) {
  const h = G.hero;
  if (!h || !h.skillChoice) return;
  const card = h.skillChoice.cards[idx];
  if (!card) return;

  if (card.isUpgrade) {
    h.skillSlots[card.slotIdx].rank = card.nextRank;
    sfx('buildDone', h.x, h.z, 0.85, 0.5);
    addFloater(h.x, h.y + 2.0, h.z, SKILLS[card.id].name + ' Lv.' + card.nextRank, '#f4c842', 1.25);
    h.invuln = Math.max(h.invuln || 0, 0.45);
    h.skillChoice = null;
    if (h.pendingPicks > 0) openSkillChoice();
    return;
  }

  const empty = h.skillSlots.findIndex(s => !s);
  if (empty >= 0) {
    h.skillSlots[empty] = { id: card.id, rank: 1 };
    h.skillCds[empty] = 0;
    sfx('ignite', h.x, h.z, 0.8, 0.4);
    addFloater(h.x, h.y + 2.0, h.z, '习得 ' + SKILLS[card.id].name, '#ffd98e', 1.25);
    h.invuln = Math.max(h.invuln || 0, 0.45);
    h.skillChoice = null;
    if (h.pendingPicks > 0) openSkillChoice();
  } else {
    // All 3 slots full: require slot replacement trade-off!
    h.skillChoice.replaceCard = card;
    h.skillChoice.selectedIdx = -1;
    h.skillChoice.replaceIdx = -1;
    h.skillChoice.openGrace = 0.16;
    sfx('uiClick', h.x, h.z, 0.65);
  }
}

function replaceSkillSlot(slotIdx) {
  const h = G.hero;
  if (!h || !h.skillChoice || !h.skillChoice.replaceCard) return;
  if (slotIdx < 0 || slotIdx > 2) return;
  const card = h.skillChoice.replaceCard;
  h.skillSlots[slotIdx] = { id: card.id, rank: 1 };
  h.skillCds[slotIdx] = 0;
  sfx('ignite', h.x, h.z, 0.85, 0.5);
  addFloater(h.x, h.y + 2.0, h.z, '替换槽位 ' + (slotIdx + 1) + ': ' + SKILLS[card.id].name, '#ffd98e', 1.25);
  h.invuln = Math.max(h.invuln || 0, 0.45);
  h.skillChoice = null;
  if (h.pendingPicks > 0) openSkillChoice();
}

function cancelReplaceSkill() {
  const h = G.hero;
  if (h && h.skillChoice) {
    h.skillChoice.replaceCard = null;
    h.skillChoice.replaceIdx = -1;
    h.skillChoice.selectedIdx = -1;
    sfx('uiClick', h.x, h.z, 0.5);
  }
}

function selectOrConfirmSkillCard(idx) {
  const h = G.hero;
  if (!h || !h.skillChoice || h.skillChoice.replaceCard) return false;
  const ch = h.skillChoice;
  if ((ch.openGrace || 0) > 0) return false;
  if (!ch.cards || !ch.cards[idx]) return false;
  if (ch.selectedIdx === idx) {
    chooseSkillCard(idx);
    return true;
  }
  ch.selectedIdx = idx;
  sfx('uiClick', h.x, h.z, 0.55);
  return false;
}

function selectOrConfirmReplaceSlot(slotIdx) {
  const h = G.hero;
  if (!h || !h.skillChoice || !h.skillChoice.replaceCard) return false;
  const ch = h.skillChoice;
  if ((ch.openGrace || 0) > 0) return false;
  if (slotIdx < 0 || slotIdx > 2) return false;
  if (ch.replaceIdx === slotIdx) {
    replaceSkillSlot(slotIdx);
    return true;
  }
  ch.replaceIdx = slotIdx;
  sfx('uiClick', h.x, h.z, 0.55);
  return false;
}

// ----------------------------------------------------------------------------
// Loot Rarities, Item Templates, Legendary Effects, Gamble & Enhance
// ----------------------------------------------------------------------------

const RARITY = {
  common: {
    key: 'common', name: '普通', color: '#e6dfd0', hex: 0xe6dfd0,
    rgb: [1.1, 1.05, 0.95], tint: [1.0, 1.0, 1.0],
    beamH: 1.5, beamW: 0.04, mult: 1.0, affixes: 0,
  },
  magic: {
    key: 'magic', name: '魔法', color: '#63b0ff', hex: 0x63b0ff,
    rgb: [0.45, 0.95, 2.2], tint: [0.75, 1.05, 1.55],
    beamH: 3.1, beamW: 0.065, mult: 1.32, affixes: 1,
  },
  rare: {
    key: 'rare', name: '稀有', color: '#f4c842', hex: 0xf4c842,
    rgb: [2.2, 1.7, 0.4], tint: [1.4, 1.2, 0.65],
    beamH: 4.4, beamW: 0.085, mult: 1.72, affixes: 2,
  },
  legendary: {
    key: 'legendary', name: '暗金', color: '#ff7e29', hex: 0xff7e29,
    rgb: [2.8, 1.05, 0.2], tint: [1.65, 0.9, 0.5],
    beamH: 6.2, beamW: 0.12, mult: 2.32, affixes: 3,
  },
};

const SLOT_NAME = {
  weapon: '武器',
  shield: '副手',
  armor: '护甲',
  helm: '头盔',
};

const ITEM_BASES = {
  weapon: [
    { id: 'blade',      name: '骑士长剑', mesh: 'blade',      wScale: 1.08, dmg: 14, crit: 0.08, spd: 0.06, reach: 2.05 },
    { id: 'sword',      name: '余烬短刃', mesh: 'sword',      wScale: 1.05, dmg: 12, crit: 0.14, spd: 0.14, reach: 1.95 },
    { id: 'greatsword', name: '处刑巨剑', mesh: 'greatsword', wScale: 1.08, dmg: 20, crit: 0.10, spd: -0.04, reach: 2.55, heavy: true },
    { id: 'khopesh',    name: '蚀日弯刀', mesh: 'khopesh',    wScale: 1.15, dmg: 16, crit: 0.18, spd: 0.08, reach: 2.2 },
    { id: 'club',       name: '碎骨战锤', mesh: 'club',       wScale: 1.05, dmg: 18, crit: 0.06, spd: 0.0, reach: 2.15, heavy: true },
    { id: 'iceclub',    name: '极霜战槌', mesh: 'iceclub',    wScale: 1.08, dmg: 17, crit: 0.09, spd: 0.02, reach: 2.2, elem: 'frost' },
    { id: 'staff',      name: '风暴权杖', mesh: 'staff',      wScale: 1.05, dmg: 15, crit: 0.12, spd: 0.05, reach: 2.3, elem: 'storm', skillBonus: 0.25, mana: 24 },
  ],
  shield: [
    { id: 'shieldH', name: '守望鸢盾', mesh: 'shieldH', armor: 10, hp: 28, crit: 0.0 },
    { id: 'shieldR', name: '铁棘圆盾', mesh: 'shieldR', armor: 7,  hp: 18, crit: 0.05, dmg: 3 },
  ],
  armor: [
    { id: 'plate', name: '黑铁板甲', mesh: 'plate', armor: 14, hp: 42, spd: 0.0 },
    { id: 'robe',  name: '暗影战袍', mesh: 'robe',  armor: 8,  hp: 24, spd: 0.12, crit: 0.06, skillBonus: 0.18, mana: 20, manaRegen: 1.6 },
  ],
  helm: [
    { id: 'helm',  name: '灰烬铁盔', mesh: 'helm',  armor: 8, hp: 24, crit: 0.03 },
    { id: 'crown', name: '古王金冠', mesh: 'crown', armor: 6, hp: 20, crit: 0.10, dmg: 5, mana: 15 },
    { id: 'hood',  name: '幽影兜帽', mesh: 'hood',  armor: 5, hp: 16, spd: 0.10, crit: 0.08, manaRegen: 1.5 },
  ],
};

const PREFIXES = [
  { name: '锋利',   dmg: 0.18 },
  { name: '狂怒',   crit: 0.08, dmg: 0.10 },
  { name: '坚壁',   armor: 6, hp: 18 },
  { name: '疾风',   spd: 0.12 },
  { name: '嗜血',   lifesteal: 0.06 },
  { name: '烈火',   fireDmg: 0.22 },
  { name: '雷鸣',   shockDmg: 0.22 },
  { name: '凛冬',   frostDmg: 0.20 },
  { name: '泰坦',   hp: 32, dmg: 0.12 },
  { name: '睿智',   mana: 22, manaRegen: 1.8 },
  { name: '涌泉',   manaRegen: 2.8, skillBonus: 0.12 },
];

const LEGENDARY_UNIQUES = {
  weapon: [
    { title: '焚烬者',   power: 'ember', desc: '斩击触发余烬爆燃',       tint: [2.0, 0.85, 0.35] },
    { title: '唤雷之锋', power: 'storm', desc: '攻击概率触发连锁闪电',   tint: [0.6, 1.35, 2.2] },
    { title: '霜嚎破冰', power: 'frost', desc: '斩击冰缓敌人并增伤',     tint: [0.7, 1.5, 2.1] },
    { title: '猩红渴血', power: 'vamp',  desc: '高额攻击吸血 +12%',      tint: [1.9, 0.45, 0.45] },
  ],
  shield: [
    { title: '不灭壁垒', power: 'thorns', desc: '受击反震雷电并高护甲',  tint: [1.6, 1.3, 0.6] },
    { title: '余烬圣盾', power: 'ember',  desc: '格挡激发火焰冲击波',    tint: [1.9, 0.9, 0.4] },
  ],
  armor: [
    { title: '灰烬君王甲', power: 'titan', desc: '生命与暴击伤害大幅提升', tint: [1.7, 1.15, 0.55] },
    { title: '风暴织法衣', power: 'storm', desc: '技能冷却缩短 22%',       tint: [0.7, 1.25, 2.0] },
  ],
  helm: [
    { title: '永燃之冠', power: 'ember', desc: '暴击引爆目标周围火焰',    tint: [2.0, 1.1, 0.4] },
    { title: '猎魂之眸', power: 'vamp',  desc: '暴击率 +14% 且击杀回血',  tint: [1.5, 0.65, 1.6] },
  ],
};

let _itemUid = 1;

function rollItem(floor, forceRarity = null, forceSlot = null) {
  const slots = ['weapon', 'shield', 'armor', 'helm'];
  const slot = forceSlot || slots[Math.floor(rnd() * slots.length)];

  let rarityKey = forceRarity;
  if (!rarityKey) {
    const r = rnd();
    const legChance = Math.min(0.22, 0.06 + floor * 0.028);
    const rareChance = Math.min(0.38, 0.22 + floor * 0.03);
    const magicChance = 0.42;
    if (r < legChance) rarityKey = 'legendary';
    else if (r < legChance + rareChance) rarityKey = 'rare';
    else if (r < legChance + rareChance + magicChance) rarityKey = 'magic';
    else rarityKey = 'common';
  }

  const rar = RARITY[rarityKey];
  const pool = ITEM_BASES[slot];
  const base = pool[Math.floor(rnd() * pool.length)];
  const ilvl = floor + 1;
  const scale = (1 + floor * 0.28) * rar.mult * rr(0.92, 1.1);

  const item = {
    uid: _itemUid++,
    slot,
    rarity: rarityKey,
    ilvl,
    enhance: 0,
    mesh: base.mesh,
    wScale: base.wScale || 1,
    heavy: !!base.heavy,
    reach: base.reach || 2.05,
    dmg: Math.round((base.dmg || 0) * scale),
    armor: Math.round((base.armor || 0) * scale),
    hp: Math.round((base.hp || 0) * scale),
    mana: Math.round((base.mana || 0) * (1 + floor * 0.15)),
    manaRegen: +(base.manaRegen || 0),
    crit: +(base.crit || 0),
    spd: +(base.spd || 0),
    lifesteal: 0,
    skillBonus: base.skillBonus || 0,
    fireDmg: base.elem === 'ember' ? 0.15 : 0,
    shockDmg: base.elem === 'storm' ? 0.15 : 0,
    frostDmg: base.elem === 'frost' ? 0.15 : 0,
    legendaryPower: null,
    legendaryDesc: '',
    tint: rar.tint.slice(),
    name: base.name,
  };

  const used = new Set();
  let firstPrefix = '';
  for (let i = 0; i < rar.affixes; i++) {
    const p = PREFIXES[Math.floor(rnd() * PREFIXES.length)];
    if (used.has(p.name)) continue;
    used.add(p.name);
    if (!firstPrefix) firstPrefix = p.name;
    if (p.dmg) item.dmg += Math.max(2, Math.round((item.dmg || 10) * p.dmg + floor * 1.8));
    if (p.crit) item.crit += p.crit;
    if (p.armor) item.armor += Math.round(p.armor * (1 + floor * 0.22));
    if (p.hp) item.hp += Math.round(p.hp * (1 + floor * 0.25));
    if (p.spd) item.spd += p.spd;
    if (p.lifesteal) item.lifesteal += p.lifesteal;
    if (p.fireDmg) item.fireDmg += p.fireDmg;
    if (p.shockDmg) item.shockDmg += p.shockDmg;
    if (p.frostDmg) item.frostDmg += p.frostDmg;
    if (p.mana) item.mana += Math.round(p.mana * (1 + floor * 0.15));
    if (p.manaRegen) item.manaRegen += p.manaRegen;
    if (p.skillBonus) item.skillBonus += p.skillBonus;
  }

  if (rarityKey === 'legendary') {
    const uPool = LEGENDARY_UNIQUES[slot];
    const u = uPool[Math.floor(rnd() * uPool.length)];
    item.name = u.title + '·' + base.name;
    item.legendaryPower = u.power;
    item.legendaryDesc = u.desc;
    item.tint = u.tint.slice();
    if (u.power === 'vamp') { item.lifesteal += 0.12; item.crit += 0.08; }
    if (u.power === 'ember') { item.fireDmg += 0.30; }
    if (u.power === 'storm') { item.shockDmg += 0.30; item.skillBonus += 0.2; item.mana += 20; }
    if (u.power === 'frost') { item.frostDmg += 0.30; }
    if (u.power === 'titan') { item.hp += 45 + floor * 15; item.crit += 0.1; }
    if (u.power === 'thorns') { item.armor += 14 + floor * 4; }
  } else if (firstPrefix) {
    item.name = firstPrefix + '的' + base.name;
  }

  item.crit = Math.min(0.45, +item.crit.toFixed(2));
  item.spd = +item.spd.toFixed(2);
  item.manaRegen = +item.manaRegen.toFixed(1);
  item.power = itemPower(item);
  return item;
}

function itemPower(it) {
  if (!it) return 0;
  return Math.round(
    it.dmg * 3.2 +
    it.armor * 2.1 +
    it.hp * 0.65 +
    (it.mana || 0) * 0.4 +
    (it.manaRegen || 0) * 5 +
    it.crit * 140 +
    it.spd * 75 +
    it.lifesteal * 180 +
    (it.fireDmg + it.shockDmg + it.frostDmg) * 45 +
    (it.skillBonus || 0) * 60 +
    (it.legendaryPower ? 35 : 0)
  );
}

function itemDisplayName(it) {
  if (!it) return '空';
  return it.name + (it.enhance ? ' +' + it.enhance : '');
}

function itemSummary(it) {
  const parts = [];
  if (it.dmg) parts.push('攻击+' + it.dmg);
  if (it.armor) parts.push('护甲+' + it.armor);
  if (it.hp) parts.push('生命+' + it.hp);
  if (it.mana) parts.push('法力+' + it.mana);
  if (it.manaRegen > 0.1) parts.push('回蓝+' + it.manaRegen.toFixed(1));
  if (it.crit > 0.005) parts.push('暴击+' + Math.round(it.crit * 100) + '%');
  if (it.spd > 0.005) parts.push('移速+' + Math.round(it.spd * 100) + '%');
  if (it.lifesteal > 0.005) parts.push('吸血+' + Math.round(it.lifesteal * 100) + '%');
  if (it.fireDmg > 0.01) parts.push('火伤+' + Math.round(it.fireDmg * 100) + '%');
  if (it.shockDmg > 0.01) parts.push('雷伤+' + Math.round(it.shockDmg * 100) + '%');
  if (it.frostDmg > 0.01) parts.push('冰伤+' + Math.round(it.frostDmg * 100) + '%');
  return parts.join('  ');
}

function itemStatRows(it, compareTo) {
  if (!it) return [];
  const specs = [
    { key: 'dmg', label: '攻击力', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'armor', label: '护甲', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'hp', label: '最大生命', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'mana', label: '最大法力', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'manaRegen', label: '法力回复', fmt: v => '+' + v.toFixed(1) + '/s', fmtD: d => (d > 0 ? '+' : '') + d.toFixed(1) },
    { key: 'crit', label: '暴击率', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'spd', label: '攻移速', fmt: v => (v >= 0 ? '+' : '') + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'lifesteal', label: '生命偷取', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'skillBonus', label: '技能增伤', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'fireDmg', label: '火焰增伤', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'shockDmg', label: '雷电增伤', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'frostDmg', label: '寒冰增伤', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
  ];
  const rows = [];
  for (const sp of specs) {
    const v = it[sp.key] || 0;
    const cv = compareTo ? (compareTo[sp.key] || 0) : 0;
    if (Math.abs(v) <= 0.001 && (!compareTo || Math.abs(cv) <= 0.001)) continue;
    const delta = compareTo ? (v - cv) : 0;
    const deltaText = (compareTo && Math.abs(delta) > 0.001) ? sp.fmtD(delta) : '';
    rows.push({
      label: sp.label,
      valText: Math.abs(v) > 0.001 ? sp.fmt(v) : '+0',
      delta,
      deltaText,
    });
  }
  return rows;
}

// ----------------------------------------------------------------------------
// Hero Creation & Stat Recalculation
// ----------------------------------------------------------------------------

function createHero(x, y, z) {
  const starterWeapon = {
    uid: _itemUid++, slot: 'weapon', rarity: 'common', ilvl: 1, enhance: 0,
    mesh: 'blade', wScale: 1.08, heavy: false, reach: 2.1,
    dmg: 16, armor: 0, hp: 0, mana: 0, manaRegen: 0, crit: 0.10, spd: 0.04,
    lifesteal: 0, skillBonus: 0, fireDmg: 0, shockDmg: 0, frostDmg: 0,
    legendaryPower: null, legendaryDesc: '', tint: [1.05, 1.05, 1.1],
    name: '守望者铁剑', power: 68,
  };
  const starterShield = {
    uid: _itemUid++, slot: 'shield', rarity: 'common', ilvl: 1, enhance: 0,
    mesh: 'shieldH', wScale: 1, heavy: false, reach: 0,
    dmg: 0, armor: 6, hp: 20, mana: 0, manaRegen: 0, crit: 0, spd: 0,
    lifesteal: 0, skillBonus: 0, fireDmg: 0, shockDmg: 0, frostDmg: 0,
    legendaryPower: null, legendaryDesc: '', tint: [1.0, 1.0, 1.0],
    name: '旧式木鸢盾', power: 26,
  };

  const h = {
    isHero: true,
    x, y, z, vx: 0, vz: 0, yaw: 0,
    ph: 0, mv: 0, scale: 1.08, rad: 0.34, mass: 12,
    hp: 155, maxHp: 155,
    mana: 100, maxMana: 100, manaRegen: 5.5,
    lvl: 1, xp: 0, xpNext: 45,
    potions: 3, maxPotions: 4,
    // Combat & skills (start with 0 active skills -> unlock on level up!)
    atk: -1, atkDur: 0.28, combo: 0, comboReset: 0, struck: false, atkBuffer: 0,
    moveTarget: null, targetMon: null, lmbMode: null, stuckT: 0,
    skillSlots: [null, null, null],
    skillCds: [0, 0, 0],
    pendingPicks: 0,
    skillChoice: null,
    spinT: 0, spinHit1: false, spinHit2: false, spinRank: 1,
    chargeT: 0, chargeDx: 0, chargeDz: 1, chargeRank: 1, chargeHitSet: null,
    dodgeT: 0, dodgeDur: 0.26, dodgeCd: 0, dodgeDx: 0, dodgeDz: 1, invuln: 0,
    outOfCombatT: 5,
    buffs: { warcry: 0, frenzy: 0, shield: 0, conduit: 0, conduitTick: 0 },
    flash: 0, flinch: 0, dead: false, alive: true,
    // Personal lantern light
    torch: false, flame: null,
    lI: 76, lx: x, ly: y + 1.5, lz: z, lCol: 0xffa654, lseed: 1.7,
    // Gear
    equip: { weapon: starterWeapon, shield: starterShield, armor: null, helm: null },
    bag: [],
    stats: {},
    // Rig render fields
    weapon: null, weaponTint: null, wScale: 1,
    shield: null, shieldTint: null,
    helm: false, crown: false, hood: false, helmTint: null,
    plate: false, robe: false, plateTint: null,
    heavy: false, rollPitch: 0, jumpY: 0,
  };
  recalcHeroStats(h, true);
  return h;
}

function recalcHeroStats(h, fullHeal = false) {
  if (!h) return;
  const oldMax = h.maxHp || 155;
  const oldManaMax = h.maxMana || 100;
  let dmg = 11 + (h.lvl - 1) * 4;
  let armor = 4 + (h.lvl - 1) * 2;
  let maxHp = 135 + (h.lvl - 1) * 24;
  let maxMana = 100 + (h.lvl - 1) * 8;
  let manaRegen = 5.5 + (h.lvl - 1) * 0.35;
  let crit = 0.08;
  let spd = 4.9;
  let lifesteal = 0;
  let skillBonus = 0;
  let fireDmg = 0, shockDmg = 0, frostDmg = 0;
  let cdr = 1.0;
  const powers = new Set();

  for (const slot of ['weapon', 'shield', 'armor', 'helm']) {
    const it = h.equip[slot];
    if (!it) continue;
    dmg += it.dmg || 0;
    armor += it.armor || 0;
    maxHp += it.hp || 0;
    maxMana += it.mana || 0;
    manaRegen += it.manaRegen || 0;
    crit += it.crit || 0;
    spd *= (1 + (it.spd || 0));
    lifesteal += it.lifesteal || 0;
    skillBonus += it.skillBonus || 0;
    fireDmg += it.fireDmg || 0;
    shockDmg += it.shockDmg || 0;
    frostDmg += it.frostDmg || 0;
    if (it.legendaryPower) {
      powers.add(it.legendaryPower);
      if (it.slot === 'armor' && it.legendaryPower === 'storm') cdr *= 0.78;
    }
  }

  const wp = h.equip.weapon;
  h.stats = {
    dmg: Math.round(dmg),
    armor: Math.round(armor),
    maxHp: Math.round(maxHp),
    maxMana: Math.round(maxMana),
    manaRegen: +manaRegen.toFixed(1),
    crit: Math.min(0.75, crit),
    critMul: powers.has('titan') ? 2.25 : 1.75,
    spd: clamp(spd, 4.0, 8.0),
    lifesteal: Math.min(0.35, lifesteal),
    skillBonus,
    fireDmg, shockDmg, frostDmg,
    cdr,
    reach: wp ? wp.reach : 2.05,
    powers,
    power: Math.round(dmg * 3 + armor * 2 + maxHp * 0.5 + crit * 120),
  };

  h.maxHp = h.stats.maxHp;
  h.maxMana = h.stats.maxMana;
  h.manaRegen = h.stats.manaRegen;
  if (fullHeal) {
    h.hp = h.maxHp;
    h.mana = h.maxMana;
  } else {
    h.hp = clamp(h.hp * (h.maxHp / oldMax), 1, h.maxHp);
    h.mana = clamp(h.mana * (h.maxMana / oldManaMax), 0, h.maxMana);
  }

  const I = KIT.item;
  if (I) {
    h.weapon = wp ? (I[wp.mesh] || I.blade) : I.blade;
    h.weaponTint = wp ? wp.tint : null;
    h.wScale = wp ? wp.wScale : 1.05;
    h.heavy = !!(wp && wp.heavy);

    const sh = h.equip.shield;
    h.shield = sh ? (I[sh.mesh] || I.shieldH) : null;
    h.shieldTint = sh ? sh.tint : null;

    const ar = h.equip.armor;
    h.plate = !!(ar && ar.mesh === 'plate');
    h.robe = !!(ar && ar.mesh === 'robe');
    h.plateTint = ar ? ar.tint : null;

    const hm = h.equip.helm;
    h.helm = !!(hm && hm.mesh === 'helm');
    h.crown = !!(hm && hm.mesh === 'crown');
    h.hood = !!(hm && hm.mesh === 'hood');
    h.helmTint = hm ? hm.tint : null;
  }
}

function equipItem(item, fromBagIndex = -1) {
  const h = G.hero;
  if (!h || !item) return;
  const old = h.equip[item.slot];
  h.equip[item.slot] = item;
  if (fromBagIndex >= 0) h.bag.splice(fromBagIndex, 1);
  if (old) {
    if (h.bag.length < 16) h.bag.unshift(old);
    else {
      const dropped = h.bag.pop();
      G.gold += Math.max(8, Math.round(dropped.power * 0.25));
      h.bag.unshift(old);
    }
  }
  recalcHeroStats(h, false);
  sfx('buildDone', h.x, h.z, 0.75, 0.4);
  const rar = RARITY[item.rarity];
  fxTimed(4, h.x, h.y + 0.1, h.z, 3.6, 3.6, rar.rgb[0], rar.rgb[1], rar.rgb[2], 0.85, 0.45, { ground: true });
  addFloater(h.x, h.y + 1.9, h.z, '装备 ' + itemDisplayName(item), rar.color, 1.15);
}

function salvageItem(bagIndex) {
  const h = G.hero;
  if (!h || bagIndex < 0 || bagIndex >= h.bag.length) return;
  const it = h.bag.splice(bagIndex, 1)[0];
  const val = Math.max(10, Math.round(it.power * 0.35));
  G.gold += val;
  sfx('sell', h.x, h.z, 0.65);
  addFloater(h.x, h.y + 1.8, h.z, '+' + val + ' 金币', '#f4c842', 1.0);
}

function salvageLowRarity() {
  const h = G.hero;
  if (!h || !h.bag.length) return;
  let total = 0, cnt = 0;
  for (let i = h.bag.length - 1; i >= 0; i--) {
    const it = h.bag[i];
    if (it.rarity === 'common' || it.rarity === 'magic') {
      total += Math.max(10, Math.round(it.power * 0.35));
      h.bag.splice(i, 1);
      cnt++;
    }
  }
  if (cnt > 0) {
    G.gold += total;
    sfx('sell', h.x, h.z, 0.8);
    addFloater(h.x, h.y + 1.9, h.z, '分解 ' + cnt + ' 件 +' + total + '金', '#f4c842', 1.1);
  } else {
    sfx('uiDeny', h.x, h.z, 0.4);
  }
}

function gambleItem() {
  const h = G.hero;
  if (!h) return false;
  const cost = 80 + G.level * 35;
  if (G.gold < cost) { sfx('uiDeny', h.x, h.z, 0.6); return false; }
  G.gold -= cost;
  const r = rnd();
  const rar = r < 0.16 ? 'legendary' : (r < 0.60 ? 'rare' : 'magic');
  const item = rollItem(G.level, rar);
  const fx = G.forge ? G.forge.x : h.x;
  const fz = G.forge ? G.forge.z : h.z;
  const fy = G.forge ? G.forge.y : h.y;
  spawnLoot(fx + rr(-0.6, 0.6), fy + 0.4, fz + rr(0.6, 1.3), item);
  sfx('hammer', fx, fz, 0.9, 0.6);
  addFloater(h.x, h.y + 2.0, h.z, '打造出 ' + item.name, RARITY[rar].color, 1.2);
  return true;
}

function enhanceEquipped(slot) {
  const h = G.hero;
  if (!h) return false;
  const it = h.equip[slot];
  if (!it || it.enhance >= 5) { sfx('uiDeny', h.x, h.z, 0.5); return false; }
  const cost = 60 + it.enhance * 55;
  if (G.gold < cost) { sfx('uiDeny', h.x, h.z, 0.6); return false; }
  G.gold -= cost;
  it.enhance++;
  if (it.dmg) it.dmg = Math.round(it.dmg * 1.18 + 2);
  if (it.armor) it.armor = Math.round(it.armor * 1.18 + 1);
  if (it.hp) it.hp = Math.round(it.hp * 1.18 + 6);
  it.power = itemPower(it);
  recalcHeroStats(h, false);
  sfx('hammer', h.x, h.z, 0.95, 0.8);
  fxSparks(h.x, h.y + 1.0, h.z, 16, 4.5, 2.8, 2.1, 0.6, { size: 0.06 });
  addFloater(h.x, h.y + 2.0, h.z, '强化成功 ' + itemDisplayName(it), '#ffd260', 1.2);
  return true;
}

// ----------------------------------------------------------------------------
// 3D Ground Loot, Orbs, Shrines, Smashable Chests & Ash Forge
// ----------------------------------------------------------------------------

function initArpgKits() {
  KIT.lootChest = new PartBatch(S => {
    S.box(0.32, 0.22, 0.22, 0, 0.11, 0, COL.wood, { l: L_WOOD });
    S.box(0.34, 0.06, 0.24, 0, 0.22, 0, COL.gold, { l: L_METAL, rough: 0.35, emis: 0.18 });
    S.box(0.08, 0.12, 0.25, 0, 0.14, 0, COL.gold, { l: L_METAL, rough: 0.3, emis: 0.22 });
  }, 48, { rad: 0.18, shadow: false });

  KIT.lootGem = new PartBatch(S => {
    S.add(gOct(), { s: [0.16, 0.26, 0.16], p: [0, 0.24, 0], c: [1, 1, 1], rough: 0.2, emis: 0.42, jit: 0 });
  }, 64, { rad: 0.15, shadow: false });

  KIT.orb = new PartBatch(S => {
    S.sph(0.18, 0, 0.22, 0, [1.0, 0.16, 0.14], { w: 7, h: 5, rough: 0.2, emis: 0.55, jit: 0 });
  }, 48, { rad: 0.15, shadow: false });

  KIT.smashChest = new PartBatch(S => {
    S.box(0.76, 0.46, 0.52, 0, 0.23, 0, COL.woodD, { l: L_WOOD });
    S.box(0.80, 0.10, 0.56, 0, 0.46, 0, COL.wood, { l: L_WOOD });
    S.box(0.12, 0.32, 0.58, 0, 0.28, 0, COL.gold, { l: L_METAL, rough: 0.32, emis: 0.2 });
    S.box(0.82, 0.08, 0.08, 0, 0.32, 0.26, COL.ironL, { l: L_METAL });
    S.box(0.82, 0.08, 0.08, 0, 0.32, -0.26, COL.ironL, { l: L_METAL });
  }, 24, { rad: 0.42 });

  KIT.shrine = new PartBatch(S => {
    S.cyl(0.68, 0.24, 0, 0.12, 0, COL.stoneD, { n: 8, l: L_MASON });
    S.box(0.46, 1.35, 0.46, 0, 0.85, 0, COL.stone, { l: L_MASON });
    S.cone(0.36, 0.45, 0, 1.72, 0, COL.stoneL, { n: 4, l: L_MASON, r: [0, PI / 4, 0] });
    S.add(gOct(), { s: [0.22, 0.38, 0.22], p: [0, 2.25, 0], c: [1, 1, 1], rough: 0.15, emis: 0.55, jit: 0 });
  }, 8, { rad: 0.5 });

  KIT.forgeAnvil = new PartBatch(S => {
    S.cyl(0.85, 0.22, 0, 0.11, 0, COL.stoneD, { n: 8, l: L_MASON });
    S.box(0.42, 0.42, 0.38, 0, 0.42, 0, COL.woodD, { l: L_WOOD });
    S.box(0.62, 0.22, 0.32, 0, 0.72, 0, COL.iron, { l: L_METAL, rough: 0.45 });
    S.cone(0.16, 0.34, 0.36, 0.74, 0, COL.ironL, { n: 5, l: L_METAL, r: [0, 0, -HPI] });
    S.cyl(0.32, 0.06, -0.55, 0.24, 0.18, COL.ember, { n: 7, emis: 0.65, jit: 0 });
  }, 4, { rad: 0.65 });
}

function addFloater(x, y, z, text, color = '#efe4cd', scale = 1.0) {
  if (G.floaters.length > 48) G.floaters.shift();
  G.floaters.push({ x, y, z, text, color, scale, t: 0, dur: 0.95, vy: 1.55 });
}

function spawnLoot(x, y, z, item) {
  const ang = rnd() * TAU;
  const spd = rr(1.2, 2.8);
  const drop = {
    item,
    x, y: y + 0.4, z,
    vx: Math.cos(ang) * spd, vy: rr(4.2, 6.2), vz: Math.sin(ang) * spd,
    rest: false, age: 0, spin: rnd() * TAU,
    alive: true,
    lI: item.rarity === 'legendary' ? 42 : item.rarity === 'rare' ? 24 : 0,
    lCol: RARITY[item.rarity].hex,
    lx: x, ly: y + 1.0, lz: z, lseed: rnd() * 9,
  };
  G.loot.push(drop);
  if (item.rarity === 'legendary') {
    sfx('ignite', x, z, 0.9, 0.8);
    lightFlash(x, y + 1.5, z, 0xff8a30, 360, 0.7, 18);
    fxEmbers(x, y + 0.4, z, 28, 0.6, 1.0, 0.45, 0.12);
    UI.banner('暗金掉落 · ' + item.name, 2.6, false);
  } else if (item.rarity === 'rare') {
    sfx('coin', x, z, 0.85, 0.9);
    fxSparks(x, y + 0.3, z, 10, 3.5, 2.6, 2.0, 0.5, { size: 0.06 });
  }
  return drop;
}

function spawnHealthOrb(x, y, z, healFrac = 0.22) {
  const ang = rnd() * TAU;
  G.orbs.push({
    x, y: y + 0.3, z,
    vx: Math.cos(ang) * rr(1.0, 2.2), vy: rr(3.5, 5.2), vz: Math.sin(ang) * rr(1.0, 2.2),
    healFrac, age: 0, rest: false,
  });
}

function pickupGroundLoot(index) {
  if (index < 0 || index >= G.loot.length) return false;
  const d = G.loot.splice(index, 1)[0];
  if (d) d.alive = false;
  const h = G.hero;
  if (!h || !d) return false;
  const cur = h.equip[d.item.slot];
  const shouldAuto = G.autoEquip !== false && (!cur || d.item.power >= cur.power);
  if (shouldAuto) {
    equipItem(d.item);
  } else {
    if (h.bag.length < 16) {
      h.bag.unshift(d.item);
      sfx('coin', h.x, h.z, 0.7, 0.5);
      addFloater(h.x, h.y + 1.8, h.z, '入袋 ' + d.item.name, RARITY[d.item.rarity].color, 0.95);
    } else {
      const val = Math.max(10, Math.round(d.item.power * 0.35));
      G.gold += val;
      sfx('sell', h.x, h.z, 0.65);
      addFloater(h.x, h.y + 1.8, h.z, '背包已满 分解 +' + val + '金', '#f4c842', 0.95);
    }
  }
  return true;
}

const SHRINE_TYPES = {
  frenzy:  { name: '狂怒圣坛', tint: [2.2, 0.7, 0.4],  rgb: [2.6, 0.85, 0.35], hex: 0xff7030, desc: '攻速暴击暴涨 18s' },
  shield:  { name: '圣盾圣坛', tint: [2.1, 1.75, 0.65], rgb: [2.4, 2.0, 0.65],  hex: 0xffd050, desc: '护体金盾免疫伤害 12s' },
  conduit: { name: '雷霆圣坛', tint: [0.65, 1.5, 2.4],  rgb: [0.65, 1.6, 2.8],  hex: 0x60c8ff, desc: '持续电击周围敌人 14s' },
  well:    { name: '生命之泉', tint: [0.6, 2.0, 0.85],  rgb: [0.55, 2.4, 0.85], hex: 0x60ff90, desc: '回满生命与法力' },
};

function activateShrine(sh) {
  const h = G.hero;
  if (!h || !sh || sh.used) return;
  sh.used = true;
  sh.alive = false;
  sh.lI = 0;
  const def = SHRINE_TYPES[sh.kind];
  sfx('horn', sh.x, sh.z, 0.85, 0.3);
  lightFlash(sh.x, sh.y + 1.8, sh.z, def.hex, 450, 0.65, 20);
  fxTimed(4, sh.x, sh.y + 0.1, sh.z, 5.2, 5.2, def.rgb[0], def.rgb[1], def.rgb[2], 0.9, 0.55, { ground: true });
  if (sh.kind === 'frenzy') h.buffs.frenzy = 18;
  else if (sh.kind === 'shield') { h.buffs.shield = 12; h.invuln = Math.max(h.invuln, 12); }
  else if (sh.kind === 'conduit') h.buffs.conduit = 14;
  else if (sh.kind === 'well') {
    h.hp = h.maxHp;
    h.mana = h.maxMana;
    h.potions = h.maxPotions;
  }
  addFloater(h.x, h.y + 2.0, h.z, def.name + ' · ' + def.desc, '#ffe280', 1.25);
}

const _lm = new THREE.Matrix4(), _lq = new THREE.Quaternion(), _lv = new THREE.Vector3(), _ls = new THREE.Vector3();
const _lyAxis = new THREE.Vector3(0, 1, 0);

function updateAndDrawLoot(dt) {
  const B = G.B, h = G.hero;
  // Ground Gear Drops
  for (let i = G.loot.length - 1; i >= 0; i--) {
    const d = G.loot[i];
    d.age += dt;
    if (!d.rest) {
      d.vy -= 14 * dt;
      d.x = clamp(d.x + d.vx * dt, -BH + 1.6, BH - 1.6);
      d.z = clamp(d.z + d.vz * dt, -BH + 1.6, BH - 1.6);
      d.y += d.vy * dt;
      const gy = B.heightAt(d.x, d.z) + 0.04;
      if (d.y < gy) {
        d.y = gy;
        if (Math.abs(d.vy) < 1.3) { d.rest = true; d.vy = 0; }
        else { d.vy = -d.vy * 0.38; d.vx *= 0.55; d.vz *= 0.55; }
      }
    }
    d.lx = d.x; d.ly = d.y + 1.1; d.lz = d.z;
    if (fogExpAt(d.x, d.z) < 0.14) continue;

    const rar = RARITY[d.item.rarity];
    const bob = Math.sin(G.t * 3.4 + d.spin) * 0.08;
    _lq.setFromAxisAngle(_lyAxis, G.t * 2.0 + d.spin);
    _lm.compose(_lv.set(d.x, d.y + 0.14 + bob, d.z), _lq, _ls.set(1.1, 1.1, 1.1));
    if (d.item.rarity === 'legendary' || d.item.rarity === 'rare') {
      KIT.lootChest.put(_lm, 0.25 + 0.2 * Math.sin(G.t * 6 + d.spin), rar.tint);
    } else {
      KIT.lootGem.put(_lm, 0.2, rar.tint);
    }

    const c = rar.rgb;
    const pulse = 0.78 + 0.22 * Math.sin(G.t * 5 + d.spin);
    FX.segs.push(
      d.x, d.y + 0.08, d.z, rar.beamW * pulse,
      d.x, d.y + rar.beamH, d.z, rar.beamW * 0.18,
      c[0], c[1], c[2], d.item.rarity === 'common' ? 0.38 : 0.82
    );
    FX.add.push(d.x, d.y + 0.07, d.z, 1.35 + 0.2 * pulse, 1.35 + 0.2 * pulse, 0, 0, c[0] * 0.7, c[1] * 0.7, c[2] * 0.7, 0.45 * pulse, 4, 0, 0.45, 1);
    if (d.item.rarity === 'legendary' && rnd() < dt * 7) {
      fxPart(d.x + rr(-0.25, 0.25), d.y + 0.15, d.z + rr(-0.25, 0.25), rr(-0.1, 0.1), rr(1.2, 2.4), rr(-0.1, 0.1), rr(0.6, 1.1), 0.055, c[0] * 1.2, c[1] * 1.1, c[2], { drag: 0.2 });
    }
  }

  // Health Orbs
  for (let i = G.orbs.length - 1; i >= 0; i--) {
    const o = G.orbs[i];
    o.age += dt;
    if (!o.rest) {
      o.vy -= 13 * dt;
      o.x = clamp(o.x + o.vx * dt, -BH + 1.5, BH - 1.5);
      o.z = clamp(o.z + o.vz * dt, -BH + 1.5, BH - 1.5);
      o.y += o.vy * dt;
      const gy = B.heightAt(o.x, o.z) + 0.05;
      if (o.y < gy) {
        o.y = gy;
        if (Math.abs(o.vy) < 1.1) { o.rest = true; o.vy = 0; }
        else { o.vy = -o.vy * 0.4; o.vx *= 0.5; o.vz *= 0.5; }
      }
    }
    if (h && !h.dead && o.age > 0.28) {
      const dx = h.x - o.x, dz = h.z - o.z, dist = Math.hypot(dx, dz);
      if (dist < 3.6 && h.hp < h.maxHp) {
        const pull = 7.8 * dt / Math.max(0.25, dist);
        o.x += dx * pull; o.z += dz * pull;
        o.y = B.heightAt(o.x, o.z) + 0.12;
      }
      if (dist < 0.85 && h.hp < h.maxHp) {
        const heal = Math.round(h.maxHp * o.healFrac);
        h.hp = Math.min(h.maxHp, h.hp + heal);
        sfx('coin', h.x, h.z, 0.5, 0.2);
        fxTimed(4, h.x, h.y + 0.1, h.z, 2.4, 2.4, 0.4, 2.2, 0.7, 0.75, 0.35, { ground: true });
        addFloater(h.x, h.y + 1.6, h.z, '+' + heal, '#7ef28e', 1.0);
        swapRemove(G.orbs, i);
        continue;
      }
    }
    if (fogExpAt(o.x, o.z) < 0.14) continue;
    const bob = Math.sin(G.t * 4 + i) * 0.07;
    _lq.identity();
    _lm.compose(_lv.set(o.x, o.y + 0.08 + bob, o.z), _lq, _ls.set(1, 1, 1));
    KIT.orb.put(_lm, 0.2, null);
    FX.add.push(o.x, o.y + 0.28 + bob, o.z, 0.95, 0.95, 0, 0, 2.4, 0.35, 0.3, 0.45, 2, 0, 0, 0);
  }

  // Smashable Chests
  for (const ch of G.chests) {
    if (ch.broken || fogExpAt(ch.x, ch.z) < 0.14) continue;
    _lq.setFromAxisAngle(_lyAxis, ch.ry);
    _lm.compose(_lv.set(ch.x, ch.y, ch.z), _lq, _ls.set(1, 1, 1));
    KIT.smashChest.put(_lm, 0.1 + 0.15 * Math.sin(G.t * 4 + ch.x), null);
    FX.add.push(ch.x, ch.y + 0.35, ch.z, 1.3, 1.3, 0, 0, 1.8, 1.3, 0.4, 0.25, 2, 0, 0, 0);
  }

  // Shrines
  for (const sh of G.shrines) {
    if (fogExpAt(sh.x, sh.z) < 0.14) continue;
    const def = SHRINE_TYPES[sh.kind];
    _lq.setFromAxisAngle(_lyAxis, sh.ry);
    _lm.compose(_lv.set(sh.x, sh.y, sh.z), _lq, _ls.set(1, 1, 1));
    KIT.shrine.put(_lm, sh.used ? 0 : 0.35, sh.used ? [0.4, 0.4, 0.45] : def.tint);
    if (!sh.used) {
      const p = 0.8 + 0.2 * Math.sin(G.t * 4.5 + sh.x);
      FX.add.push(sh.x, sh.y + 2.25, sh.z, 1.8 * p, 1.8 * p, 0, 0, def.rgb[0], def.rgb[1], def.rgb[2], 0.55, 2, 0, 0, 0);
      FX.add.push(sh.x, sh.y + 0.08, sh.z, 2.3 * p, 2.3 * p, 0, 0, def.rgb[0] * 0.7, def.rgb[1] * 0.7, def.rgb[2] * 0.7, 0.42, 4, 0, 0.5, 1);
    }
  }

  // Ash Forge Altar in Keep Courtyard
  if (G.forge && fogExpAt(G.forge.x, G.forge.z) >= 0.14) {
    const fg = G.forge;
    _lq.setFromAxisAngle(_lyAxis, fg.ry);
    _lm.compose(_lv.set(fg.x, fg.y, fg.z), _lq, _ls.set(1.1, 1.1, 1.1));
    KIT.forgeAnvil.put(_lm, 0.2, null);
    FX.add.push(fg.x - 0.45, fg.y + 0.4, fg.z + 0.18, 1.6, 1.6, 0, 0, 2.4, 1.0, 0.35, 0.35, 2, 0, 0, 0);
    if (rnd() < dt * 6) {
      fxPart(fg.x - 0.5, fg.y + 0.35, fg.z + 0.18, rr(-0.2, 0.2), rr(0.7, 1.6), rr(-0.2, 0.2), rr(0.5, 0.9), 0.05, 2.8, 1.2, 0.25, { drag: 0.4 });
    }
  }
}
