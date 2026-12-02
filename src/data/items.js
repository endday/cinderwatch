export const RARITY = {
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

export const SLOT_NAME = {
  weapon: '武器',
  shield: '副手',
  armor: '护甲',
  helm: '头盔',
};

export const ITEM_BASES = {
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

export const PREFIXES = [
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

export const LEGENDARY_UNIQUES = {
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

export const SHRINE_TYPES = {
  frenzy:  { name: '狂怒圣坛', tint: [2.2, 0.7, 0.4],  rgb: [2.6, 0.85, 0.35], hex: 0xff7030, desc: '攻速暴击暴涨 18s' },
  shield:  { name: '圣盾圣坛', tint: [2.1, 1.75, 0.65], rgb: [2.4, 2.0, 0.65],  hex: 0xffd050, desc: '护体金盾免疫伤害 12s' },
  conduit: { name: '雷霆圣坛', tint: [0.65, 1.5, 2.4],  rgb: [0.65, 1.6, 2.8],  hex: 0x60c8ff, desc: '持续电击周围敌人 14s' },
  well:    { name: '生命之泉', tint: [0.6, 2.0, 0.85],  rgb: [0.55, 2.4, 0.85], hex: 0x60ff90, desc: '回满生命与法力' },
};
