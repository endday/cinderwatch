export const MON = {
  skel:     { name: '骸骨战士', hp: 82,  spd: 2.25, rad: 0.30, mass: 1.0, xp: 13, gold: 9,  hitH: 0.75, top: 1.45, dmg: 16, atkT: 0.86, eye: [3.4, 0.9, 0.2], scale: 1.0,  death: 'bones', blade: true, armorType: 'bone' },
  rat:      { name: '巨型疫鼠', hp: 40,  spd: 3.45, rad: 0.22, mass: 0.5, xp: 8,  gold: 5,  hitH: 0.22, top: 0.55, dmg: 10, atkT: 0.62, eye: [3.2, 0.4, 0.3], scale: 1.05, death: 'fur', armorType: 'none' },
  slime:    { name: '腐沼软泥', hp: 168, spd: 1.50, rad: 0.42, mass: 2.2, xp: 18, gold: 12, hitH: 0.32, top: 0.78, dmg: 20, atkT: 1.02, eye: [1.8, 2.8, 0.4], scale: 1.0,  death: 'goo', hop: [0.95, 2.2], split: ['slimelet', 2], armorType: 'none', res: 'fire', weak: 'frost' },
  slimelet: { name: '小软泥',   hp: 60,  spd: 1.95, rad: 0.26, mass: 0.9, xp: 7,  gold: 4,  hitH: 0.20, top: 0.48, dmg: 11, atkT: 0.86, eye: [1.8, 2.8, 0.4], scale: 0.60, death: 'goo', hop: [1.2, 2.2], armorType: 'none', res: 'fire', weak: 'frost' },
  knight:   { name: '亡灵骑士', hp: 235, spd: 1.82, rad: 0.34, mass: 2.6, xp: 26, gold: 20, hitH: 0.82, top: 1.62, dmg: 26, atkT: 0.94, eye: [0.5, 1.7, 3.4], scale: 1.12, death: 'bones', blade: true, armor: 0.55, armorType: 'heavy', weak: 'shock', tint: [0.74, 0.78, 0.92] },
  ghoul:    { name: '狂躁食尸鬼', hp: 98, spd: 2.75, rad: 0.28, mass: 0.9, xp: 16, gold: 10, hitH: 0.52, top: 0.98, dmg: 19, atkT: 0.66, eye: [3.2, 2.8, 0.6], scale: 0.72, death: 'flesh', frenzy: 0.55, armorType: 'none', fastRush: true, tint: [1.24, 1.03, 1.85] },
  spider:   { name: '洞穴毒蛛', hp: 60,  spd: 3.10, rad: 0.25, mass: 0.5, xp: 10, gold: 7,  hitH: 0.20, top: 0.48, dmg: 13, atkT: 0.62, eye: [3.4, 0.3, 0.2], scale: 1.05, death: 'bug', armorType: 'none', tint: [0.6, 0.55, 0.65] },
  scarab:   { name: '噬骨圣甲虫', hp: 36, spd: 3.30, rad: 0.18, mass: 0.3, xp: 6,  gold: 4,  hitH: 0.14, top: 0.32, dmg: 8,  atkT: 0.58, eye: [1.2, 3.0, 2.6], scale: 0.55, death: 'bug', armorType: 'bone', fastRush: true, tint: [1.5, 1.15, 0.45] },
  wolf:     { name: '霜原恐狼', hp: 102, spd: 3.55, rad: 0.32, mass: 1.0, xp: 17, gold: 11, hitH: 0.42, top: 0.88, dmg: 22, atkT: 0.68, eye: [3.4, 2.6, 0.3], scale: 1.05, death: 'fur', armorType: 'none', res: 'frost', weak: 'fire', fastRush: true, tint: [0.85, 0.88, 0.98] },
  bomber:   { name: '自爆工兵', hp: 92,  spd: 2.50, rad: 0.30, mass: 1.0, xp: 18, gold: 13, hitH: 0.75, top: 1.55, dmg: 46, atkT: 0.82, eye: [3.6, 1.4, 0.2], scale: 1.05, death: 'bones', explode: { r: 2.9, dmg: 52 }, armorType: 'none', tint: [0.95, 0.85, 0.75] },
  wraith:   { name: '幽冥怨灵', hp: 136, spd: 2.15, rad: 0.30, mass: 1.0, xp: 22, gold: 16, hitH: 0.82, top: 1.55, dmg: 23, atkT: 1.32, eye: [0.8, 2.4, 3.6], scale: 1.05, death: 'ghost', armorType: 'ghost', res: 'shock', weak: 'fire', ranged: { dist: 6.5, spd: 8.6, col: [0.5, 1.5, 2.8] } },
  toad:     { name: '沼泽巨蟾', hp: 162, spd: 1.75, rad: 0.38, mass: 1.8, xp: 20, gold: 14, hitH: 0.35, top: 0.78, dmg: 22, atkT: 0.90, eye: [3.0, 2.4, 0.3], scale: 1.05, death: 'flesh', hop: [1.15, 2.4], armorType: 'none' },
  wisp:     { name: '幽火妖灵', hp: 68,  spd: 2.65, rad: 0.22, mass: 0.4, xp: 16, gold: 11, hitH: 0.8,  top: 1.2,  dmg: 18, atkT: 1.35, eye: [1, 1, 1],       scale: 1.2,  death: 'wisp', glow: 14, armorType: 'ghost', res: 'fire', weak: 'frost', ranged: { dist: 7.4, spd: 9.2, col: [1.6, 1.0, 2.6] } },
  necro:    { name: '死灵法师', hp: 192, spd: 1.55, rad: 0.32, mass: 1.5, xp: 30, gold: 24, hitH: 0.82, top: 1.85, dmg: 22, atkT: 1.50, eye: [0.6, 3.4, 1.0], scale: 1.1,  death: 'bones', armorType: 'none', res: 'frost', tint: [0.72, 0.76, 0.72], ranged: { dist: 7.6, spd: 8.2, col: [0.4, 1.6, 2.8] }, summon: { type: 'skel', n: 2, every: 8.5, max: 4 } },
  mummy:    { name: '诅咒木乃伊', hp: 235, spd: 1.62, rad: 0.32, mass: 2.0, xp: 26, gold: 20, hitH: 0.82, top: 1.58, dmg: 28, atkT: 0.98, eye: [0.6, 3.0, 2.6], scale: 1.12, death: 'bones', split: ['scarab', 3], armorType: 'none', weak: 'fire', tint: [1.08, 0.95, 0.72] },
  brute:    { name: '狂暴巨魔', hp: 420, spd: 1.62, rad: 0.50, mass: 6.0, xp: 45, gold: 34, hitH: 1.05, top: 1.98, dmg: 40, atkT: 1.18, eye: [3.4, 2.4, 0.4], scale: 1.48, death: 'flesh', heavy: true, armorType: 'none', weak: 'fire', tint: [0.83, 0.8, 1.9] },
  golem:    { name: '符文石魔', hp: 505, spd: 1.32, rad: 0.52, mass: 8.0, xp: 52, gold: 38, hitH: 1.12, top: 2.15, dmg: 43, atkT: 1.26, eye: [3.2, 2.6, 1.6], scale: 1.48, death: 'rock', heavy: true, armor: 0.55, armorType: 'heavy', res: 'fire', weak: 'frost' },
  brood:    { name: '蛛巢母体', hp: 310, spd: 1.72, rad: 0.54, mass: 4.5, xp: 38, gold: 28, hitH: 0.45, top: 1.10, dmg: 28, atkT: 0.95, eye: [3.4, 0.3, 0.2], scale: 2.15, death: 'bug', split: ['spider', 3], armorType: 'none', tint: [0.7, 0.5, 0.65] },
  giant:    { name: '骸骨巨像',   hp: 1580, spd: 1.85, rad: 0.88, mass: 36, xp: 180, gold: 160, hitH: 2.1, top: 3.9, dmg: 48, atkT: 1.22, eye: [5, 0.9, 0.2],   scale: 2.45, boss: true, death: 'bones', blade: true, slamR: 4.2, armor: 0.55, armorType: 'heavy', res: 'frost', weak: 'fire' },
  ogre:     { name: '碎颅食人魔', hp: 1650, spd: 1.90, rad: 0.92, mass: 40, xp: 180, gold: 160, hitH: 1.9, top: 3.4, dmg: 52, atkT: 1.22, eye: [4.5, 2.2, 0.3], scale: 2.35, boss: true, death: 'flesh', blade: true, slamR: 4.4, armorType: 'none', res: 'frost', weak: 'fire' },
  jotun:    { name: '寒霜约顿',   hp: 1620, spd: 1.80, rad: 0.92, mass: 40, xp: 190, gold: 170, hitH: 1.9, top: 3.6, dmg: 50, atkT: 1.26, eye: [0.8, 2.4, 4.0], scale: 2.45, boss: true, death: 'flesh', blade: true, slamR: 4.6, armor: 0.55, armorType: 'heavy', res: 'frost', weak: 'fire', tint: [1.0, 1.25, 3.2] },
  queen:    { name: '蛛后厄拉',   hp: 1550, spd: 2.05, rad: 1.0,  mass: 36, xp: 190, gold: 170, hitH: 1.0, top: 2.0, dmg: 42, atkT: 1.08, eye: [3.8, 0.3, 0.9], scale: 3.6,  boss: true, death: 'bug',   slamR: 4.0, armorType: 'none', res: 'frost', weak: 'fire', summon: { type: 'spider', n: 3, every: 8.5, max: 14 }, tint: [0.85, 0.55, 1.0] },
  colossus: { name: '熔岩巨神',   hp: 1820, spd: 1.72, rad: 0.98, mass: 50, xp: 210, gold: 185, hitH: 2.1, top: 4.1, dmg: 58, atkT: 1.28, eye: [4.0, 1.6, 0.3], scale: 2.65, boss: true, death: 'rock',  slamR: 4.8, armor: 0.55, armorType: 'heavy', res: 'fire', weak: 'frost', tint: [1.5, 0.5, 0.26] },
  king:     { name: '沉眠法老王', hp: 1740, spd: 1.85, rad: 0.88, mass: 38, xp: 210, gold: 185, hitH: 2.1, top: 4.0, dmg: 52, atkT: 1.22, eye: [0.6, 3.0, 2.6], scale: 2.45, boss: true, death: 'bones', blade: true, slamR: 4.4, armor: 0.55, armorType: 'heavy', res: 'frost', weak: 'fire', summon: { type: 'mummy', n: 2, every: 9.5, max: 12 }, tint: [1.2, 1.0, 0.55] },
};

export const ELITE_AFFIXES = {
  swift:      { name: '迅捷', col: '#78e0ff' },
  frost:      { name: '冰冻', col: '#8cd4ff' },
  molten:     { name: '熔火', col: '#ff7b38' },
  shock:      { name: '电击', col: '#a896ff' },
  juggernaut: { name: '强韧', col: '#e2ba58' },
};

export const AFFIX_KEYS = Object.keys(ELITE_AFFIXES);

export const BIOME_PACKS = {
  ashen: ['skel', 'ghoul', 'knight', 'wraith', 'necro', 'rat', 'bomber'],
  frost: ['wolf', 'skel', 'golem', 'wraith', 'knight', 'brute'],
  fen:   ['toad', 'spider', 'slime', 'wisp', 'brood', 'ghoul'],
  ember: ['bomber', 'golem', 'skel', 'knight', 'wisp', 'brute'],
  dunes: ['mummy', 'scarab', 'skel', 'bomber', 'ghoul', 'necro'],
};

export const SKEL_EYE = [0.058, 0.185, 0.152, 0.07];
export const OGRE_EYE = [0.055, 0.125, 0.15, 0.06];
export const BUG_EYE = [0.05, 0.055, 0.19, 0.035];

export const EYES = {
  skel: SKEL_EYE, knight: SKEL_EYE, giant: [0.058, 0.185, 0.152, 0.075], ogre: OGRE_EYE,
  rat: [0.05, 0.03, 0.42, 0.05], slime: [0.13, 0.2, 0.44, 0.08], slimelet: [0.13, 0.2, 0.44, 0.08],
  ghoul: OGRE_EYE, brute: OGRE_EYE, jotun: OGRE_EYE, golem: [0.04, 0.1, 0.17, 0.05], colossus: [0.04, 0.1, 0.17, 0.05],
  necro: SKEL_EYE, bomber: SKEL_EYE, mummy: SKEL_EYE, king: [0.058, 0.185, 0.152, 0.075],
  spider: BUG_EYE, scarab: BUG_EYE, brood: [0.05, 0.055, 0.19, 0.022], queen: [0.05, 0.055, 0.19, 0.016],
  wolf: [0.05, 0.27, 0.63, 0.04], wraith: [0.045, 1.04, 0.17, 0.055], toad: [0.125, 0.345, 0.285, 0.035], wisp: null,
};
