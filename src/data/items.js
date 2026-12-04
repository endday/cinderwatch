// 灰烬裂隙：装备基底、稀有度、词缀、暗金与消耗品数据表（V1.3 第 1 期基础 + 第 2 期预留字段）
export const RARITY = {
  common: {
    key: 'common', name: '普通', color: '#e6dfd0', hex: 0xe6dfd0,
    rgb: [1.1, 1.05, 0.95], tint: [1.0, 1.0, 1.0],
    beamH: 1.5, beamW: 0.04, mult: 1.0, valueMult: 1, affixes: 0,
  },
  magic: {
    key: 'magic', name: '魔法', color: '#63b0ff', hex: 0x63b0ff,
    rgb: [0.45, 0.95, 2.2], tint: [0.75, 1.05, 1.55],
    beamH: 3.1, beamW: 0.065, mult: 1.15, valueMult: 3, affixes: 1,
  },
  rare: {
    key: 'rare', name: '稀有', color: '#f4c842', hex: 0xf4c842,
    rgb: [2.2, 1.7, 0.4], tint: [1.4, 1.2, 0.65],
    beamH: 4.4, beamW: 0.085, mult: 1.35, valueMult: 10, affixes: 3,
  },
  legendary: {
    key: 'legendary', name: '暗金', color: '#ff7e29', hex: 0xff7e29,
    rgb: [2.8, 1.05, 0.2], tint: [1.65, 0.9, 0.5],
    beamH: 6.2, beamW: 0.12, mult: 1.60, valueMult: 30, affixes: 3,
  },
};

export const SLOT_NAME = {
  weapon: '武器',
  shield: '副手',
  armor: '护甲',
  helm: '头盔',
  junk: '杂物',
  consumable: '消耗品',
  skillbook: '技能书',
  quest: '任务物',
};

// 第 1 期开放的 8 类武器（7 主手 + 副手盾），每类主手自带独立武技
export const WEAPON_TYPES = {
  sword:      { name: '长剑', style: 'melee',  dmgType: 'slash',  interval: 0.75, stamina: 16, dmgScale: 1.00, reach: 2.10, noise: 8,  skill: 'whirlwind' },
  greatsword: { name: '巨剑', style: 'melee',  dmgType: 'slash',  interval: 1.00, stamina: 20, dmgScale: 1.50, reach: 2.55, noise: 9,  skill: 'cleave' },
  scimitar:   { name: '弯刀', style: 'melee',  dmgType: 'slash',  interval: 0.55, stamina: 12, dmgScale: 0.85, reach: 2.05, noise: 7,  skill: 'charge', backstabBonus: 0.30 },
  hammer:     { name: '战锤', style: 'melee',  dmgType: 'blunt',  interval: 0.95, stamina: 20, dmgScale: 1.30, reach: 2.20, noise: 10, skill: 'skullcrush' },
  frostmace:  { name: '霜槌', style: 'melee',  dmgType: 'blunt',  interval: 0.85, stamina: 16, dmgScale: 1.20, reach: 2.20, noise: 9,  skill: 'frostnova', elem: 'frost' },
  bow:        { name: '短弓', style: 'ranged', dmgType: 'pierce', interval: 0.75, stamina: 0,  dmgScale: 0.90, reach: 16.0, noise: 16, skill: 'arrowrain', ammo: 'arrow' },
  staff:      { name: '法杖', style: 'spell',  dmgType: 'elem',   interval: 0.60, stamina: 6,  dmgScale: 0.80, reach: 13.0, noise: 12, skill: 'fireball' },
};

export const ITEM_BASES = {
  weapon: [
    { id: 'blade',      name: '骑士长剑', mesh: 'blade',      wClass: 'sword',      wScale: 1.08, dmg: 14, crit: 0.08, spd: 0.0, reach: 2.10 },
    { id: 'sword',      name: '余烬短刃', mesh: 'sword',      wClass: 'scimitar',   wScale: 1.05, dmg: 12, crit: 0.12, spd: 0.0, reach: 1.95 },
    { id: 'greatsword', name: '处刑巨剑', mesh: 'greatsword', wClass: 'greatsword', wScale: 1.08, dmg: 20, crit: 0.10, spd: 0.0, reach: 2.55, heavy: true },
    { id: 'khopesh',    name: '蚀日弯刀', mesh: 'khopesh',    wClass: 'scimitar',   wScale: 1.15, dmg: 15, crit: 0.14, spd: 0.0, reach: 2.15 },
    { id: 'club',       name: '碎骨战锤', mesh: 'club',       wClass: 'hammer',     wScale: 1.05, dmg: 18, crit: 0.06, spd: 0.0, reach: 2.20, heavy: true },
    { id: 'iceclub',    name: '极霜战槌', mesh: 'iceclub',    wClass: 'frostmace',  wScale: 1.08, dmg: 17, crit: 0.09, spd: 0.0, reach: 2.20, elem: 'frost' },
    { id: 'shortbow',   name: '猎人短弓', mesh: 'bow',        wClass: 'bow',        wScale: 1.05, dmg: 14, crit: 0.12, spd: 0.0, reach: 16.0 },
    { id: 'staff',      name: '风暴权杖', mesh: 'staff',      wClass: 'staff',      wScale: 1.05, dmg: 15, crit: 0.10, spd: 0.0, reach: 13.0, elem: 'storm', skillBonus: 0.20 },
    { id: 'emberstaff', name: '余烬法杖', mesh: 'staff',      wClass: 'staff',      wScale: 1.05, dmg: 15, crit: 0.10, spd: 0.0, reach: 13.0, elem: 'ember', skillBonus: 0.20 },
  ],
  shield: [
    { id: 'shieldH', name: '守望鸢盾', mesh: 'shieldH', armor: 10, hp: 28, crit: 0.0, block: 0.30 },
    { id: 'shieldR', name: '铁棘圆盾', mesh: 'shieldR', armor: 7,  hp: 18, crit: 0.05, dmg: 3, block: 0.30, thorns: 0.15 },
  ],
  armor: [
    { id: 'plate', name: '黑铁板甲', mesh: 'plate', armor: 14, hp: 42, spd: 0.0 },
    { id: 'robe',  name: '暗影战袍', mesh: 'robe',  armor: 8,  hp: 24, spd: 0.06, crit: 0.06, skillBonus: 0.18 },
  ],
  helm: [
    { id: 'helm',  name: '灰烬铁盔', mesh: 'helm',  armor: 8, hp: 24, crit: 0.03 },
    { id: 'crown', name: '古王金冠', mesh: 'crown', armor: 6, hp: 20, crit: 0.10, dmg: 5 },
    { id: 'hood',  name: '幽影兜帽', mesh: 'hood',  armor: 5, hp: 16, spd: 0.05, crit: 0.08 },
  ],
};

// 第 1 期核心消耗品（取消净化香、法力晶石、奥术卷轴、诱饵图腾）
export const CONSUMABLES = {
  potion: { id: 'potion', name: '治疗药水', stack: 5,  price: 15, value: 15, channel: 1.2, healRatio: 0.45, desc: '读条 1.2 秒，回复 45% 生命' },
  torch:  { id: 'torch',  name: '火把',     stack: 5,  price: 10, value: 10, duration: 90, desc: '燃烧 90 秒，深区可见 13.5 米并消除黑暗惩罚' },
  arrow:  { id: 'arrow',  name: '箭矢',     stack: 40, price: 20, value: 1,  desc: '短弓弹药，每箭消耗 1 支' },
};

export const PREFIXES = [
  { name: '锋利',   dmg: 0.16 },
  { name: '狂怒',   crit: 0.08, dmg: 0.08 },
  { name: '坚壁',   armor: 6, hp: 18 },
  { name: '迅捷',   spd: 0.08 },
  { name: '嗜血',   lifesteal: 0.05 },
  { name: '烈火',   fireDmg: 0.20 },
  { name: '雷鸣',   shockDmg: 0.20 },
  { name: '凛冬',   frostDmg: 0.18 },
  { name: '泰坦',   hp: 30, dmg: 0.10 },
  { name: '沉重',   heavyDmg: 0.20 },
  { name: '淬毒',   backstabDmg: 0.25 },
  { name: '回气',   staminaMax: 15 },
];

export const LEGENDARY_UNIQUES = {
  weapon: [
    { title: '焚烬者',   power: 'ember', desc: '攻击触发余烬爆燃',       tint: [2.0, 0.85, 0.35] },
    { title: '唤雷之锋', power: 'storm', desc: '攻击概率触发连锁闪电',   tint: [0.6, 1.35, 2.2] },
    { title: '霜嚎破冰', power: 'frost', desc: '冰缓敌人并对其增伤 +30%', tint: [0.7, 1.5, 2.1] },
    { title: '猩红渴血', power: 'vamp',  desc: '高额吸血 +10%，背刺回血', tint: [1.9, 0.45, 0.45] },
    { title: '处刑者',   power: 'exec',  desc: '对满血怪第一击额外 +100%（同区加算）', tint: [2.1, 0.7, 0.4] },
  ],
  shield: [
    { title: '不灭壁垒', power: 'thorns', desc: '格挡受击反震雷电并高护甲',  tint: [1.6, 1.3, 0.6] },
    { title: '余烬圣盾', power: 'ember',  desc: '格挡激发火焰冲击波',        tint: [1.9, 0.9, 0.4] },
  ],
  armor: [
    { title: '灰烬君王甲', power: 'titan', desc: '生命 +60 与暴击伤害 +30%', tint: [1.7, 1.15, 0.55] },
    { title: '风暴织法衣', power: 'storm', desc: '技能冷却缩短 22%',         tint: [0.7, 1.25, 2.0] },
  ],
  helm: [
    { title: '永燃之冠', power: 'ember', desc: '暴击引爆目标周围火焰',      tint: [2.0, 1.1, 0.4] },
    { title: '猎魂之眸', power: 'vamp',  desc: '暴击率 +14% 且击杀回血',    tint: [1.5, 0.65, 1.6] },
  ],
};

// 第 1 期移除野外随机圣坛；保留定义兼容旧模块/单测
export const SHRINE_TYPES = {
  frenzy:  { name: '狂怒圣坛', tint: [2.2, 0.7, 0.4],  rgb: [2.6, 0.85, 0.35], hex: 0xff7030, desc: '攻速暴击暴涨 18s' },
  shield:  { name: '圣盾圣坛', tint: [2.1, 1.75, 0.65], rgb: [2.4, 2.0, 0.65],  hex: 0xffd050, desc: '护体金盾免疫伤害 12s' },
  conduit: { name: '雷霆圣坛', tint: [0.65, 1.5, 2.4],  rgb: [0.65, 1.6, 2.8],  hex: 0x60c8ff, desc: '持续电击周围敌人 14s' },
  well:    { name: '生命之泉', tint: [0.6, 2.0, 0.85],  rgb: [0.55, 2.4, 0.85], hex: 0x60ff90, desc: '回满生命' },
};
