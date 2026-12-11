// 灰烬裂隙：9 部位装备基底（69 种）、稀有度（含套装）、分部位词缀（66 条）、45 件暗金、6 套 5 件套装与消耗品
// D&D SRD 5.1 (CC-BY 4.0) 与 Pathfinder 2e (ORC) 特性参考已按实时动作制与 2D 网格占格换算自译

export const RARITY = {
  common: {
    key: 'common', name: '普通', color: '#e6dfd0', hex: 0xe6dfd0,
    rgb: [1.1, 1.05, 0.95], tint: [1.0, 1.0, 1.0],
    beamH: 1.5, beamW: 0.04, mult: 1.0, valueMult: 1, affixes: 0,
  },
  magic: {
    key: 'magic', name: '魔法', color: '#63b0ff', hex: 0x63b0ff,
    rgb: [0.45, 0.95, 2.2], tint: [0.75, 1.05, 1.55],
    beamH: 3.1, beamW: 0.065, mult: 1.15, valueMult: 3, affixes: 1, maxAffixes: 2,
  },
  rare: {
    key: 'rare', name: '稀有', color: '#f4c842', hex: 0xf4c842,
    rgb: [2.2, 1.7, 0.4], tint: [1.4, 1.2, 0.65],
    beamH: 4.4, beamW: 0.085, mult: 1.35, valueMult: 10, affixes: 3,
  },
  set: {
    key: 'set', name: '套装', color: '#48e078', hex: 0x48e078,
    rgb: [0.45, 2.35, 0.85], tint: [0.70, 1.45, 0.85],
    beamH: 4.5, beamW: 0.088, mult: 1.30, valueMult: 8, affixes: 2,
  },
  legendary: {
    key: 'legendary', name: '暗金', color: '#ff7e29', hex: 0xff7e29,
    rgb: [2.8, 1.05, 0.2], tint: [1.65, 0.9, 0.5],
    beamH: 6.2, beamW: 0.12, mult: 1.60, valueMult: 30, affixes: 3,
  },
};

// 9 生效装备部位 + 副武器快速切换槽（weapon2 收起时不提供被动属性）
export const GEAR_SLOTS = ['weapon', 'shield', 'armor', 'helm', 'gloves', 'boots', 'belt', 'amulet', 'ring'];
export const EQUIP_SLOTS = [...GEAR_SLOTS, 'weapon2'];

export function newEquipState() {
  return {
    weapon: null, weapon2: null, shield: null, armor: null, helm: null,
    gloves: null, boots: null, belt: null, amulet: null, ring: null,
  };
}

export const DATA_SOURCES = {
  all: '全部',
  srd: 'SRD',
  pf2e: 'PF2e',
  original: '原创',
};

export const STAT_CAPS = {
  moveSpdAffix: 0.10,
  atkSpdAffix: 0.15,
  atkSpdGlobal: 0.30,
  resGlobal: 0.60,
  armorPenGlobal: 0.60,
  critItem: 0.45,
  critGlobal: 0.75,
  lifestealGlobal: 0.35,
  cdrFloor: 0.45,
};

export const SLOT_NAME = {
  weapon: '武器',
  weapon2: '副武器',
  shield: '副手',
  armor: '护甲',
  helm: '头盔',
  gloves: '手套',
  boots: '靴子',
  belt: '腰带',
  amulet: '项链',
  ring: '戒指',
  junk: '杂物',
  consumable: '消耗品',
  skillbook: '技能书',
  quest: '任务物',
};

// 第 1 期开放的 7 类主武器（重弩并入 bow+subClass:'crossbow'，魔典并入 staff+subClass:'tome'，维持 13 技能不破现有测试）
export const WEAPON_TYPES = {
  sword:      { name: '长剑', style: 'melee',  dmgType: 'slash',  interval: 0.75, stamina: 16, dmgScale: 1.00, reach: 2.10, noise: 8,  skill: 'whirlwind' },
  greatsword: { name: '巨剑', style: 'melee',  dmgType: 'slash',  interval: 1.00, stamina: 20, dmgScale: 1.50, reach: 2.55, noise: 9,  skill: 'cleave' },
  scimitar:   { name: '弯刀', style: 'melee',  dmgType: 'slash',  interval: 0.55, stamina: 12, dmgScale: 0.85, reach: 2.05, noise: 7,  skill: 'charge', backstabBonus: 0.30 },
  hammer:     { name: '战锤', style: 'melee',  dmgType: 'blunt',  interval: 0.95, stamina: 20, dmgScale: 1.30, reach: 2.20, noise: 10, skill: 'skullcrush' },
  frostmace:  { name: '霜槌', style: 'melee',  dmgType: 'blunt',  interval: 0.85, stamina: 16, dmgScale: 1.20, reach: 2.20, noise: 9,  skill: 'frostnova', elem: 'frost' },
  bow:        { name: '短弓', style: 'ranged', dmgType: 'pierce', interval: 0.75, stamina: 0,  dmgScale: 0.90, reach: 16.0, noise: 16, skill: 'arrowrain', ammo: 'arrow' },
  staff:      { name: '法杖', style: 'spell',  dmgType: 'elem',   interval: 0.60, stamina: 6,  dmgScale: 0.80, reach: 13.0, noise: 12, skill: 'fireball' },
};

// 69 种装备基底（含 9 部位）；保留原 16 ID 及 exact grid；SRD 项均带真实 srcRef 与换算来源
export const ITEM_BASES = {
  weapon: [
    // 长剑 (6)
    { id: 'blade',          name: '骑士长剑',   mesh: 'blade',      wClass: 'sword',      wScale: 1.08, dmg: 14, crit: 0.08, spd: 0.0, reach: 2.10, grid: [1, 3], minIlvl: 1, traits: ['versatile'], source: 'srd', srcRef: 'longsword' },
    { id: 'ash_broadsword', name: '灰烬阔剑',   mesh: 'blade',      wClass: 'sword',      wScale: 1.12, dmg: 15, crit: 0.09, reach: 2.15, grid: [1, 3], minIlvl: 2, traits: ['sweep'], source: 'original' },
    { id: 'rapier',         name: '细身刺剑',   mesh: 'blade',      wClass: 'sword',      wScale: 1.04, dmg: 15, crit: 0.13, reach: 2.15, armorPen: 0.08, grid: [1, 3], minIlvl: 2, traits: ['finesse', 'deadly'], source: 'srd', srcRef: 'rapier' },
    { id: 'battleaxe',      name: '铁脊战斧',   mesh: 'club',       wClass: 'sword',      wScale: 1.10, dmg: 16, crit: 0.08, reach: 2.10, grid: [2, 2], minIlvl: 3, traits: ['sweep'], source: 'srd', srcRef: 'battleaxe' },
    { id: 'fortress_sword', name: '要塞长剑',   mesh: 'blade',      wClass: 'sword',      wScale: 1.14, dmg: 17, crit: 0.09, reach: 2.20, grid: [1, 3], minIlvl: 4, traits: ['parry'], source: 'original' },
    { id: 'north_blade',    name: '北境骑士剑', mesh: 'blade',      wClass: 'sword',      wScale: 1.16, dmg: 18, crit: 0.11, reach: 2.25, grid: [1, 3], minIlvl: 6, traits: ['versatile', 'parry'], source: 'original' },
    // 巨剑 (4)
    { id: 'greatsword',     name: '处刑巨剑',   mesh: 'greatsword', wClass: 'greatsword', wScale: 1.08, dmg: 20, crit: 0.10, spd: 0.0, reach: 2.55, heavy: true, grid: [2, 3], minIlvl: 1, traits: ['two-handed', 'heavy'], source: 'srd', srcRef: 'greatsword' },
    { id: 'earth_gs',       name: '裂地巨剑',   mesh: 'greatsword', wClass: 'greatsword', wScale: 1.12, dmg: 21, crit: 0.09, reach: 2.60, heavy: true, grid: [2, 3], minIlvl: 3, traits: ['heavy', 'shove'], source: 'original' },
    { id: 'greataxe',       name: '断颅巨斧',   mesh: 'greatsword', wClass: 'greatsword', wScale: 1.12, dmg: 19, crit: 0.12, reach: 2.45, heavy: true, heavyDmg: 0.10, grid: [2, 3], minIlvl: 4, traits: ['heavy', 'forceful'], source: 'srd', srcRef: 'greataxe' },
    { id: 'tyrant_gs',      name: '暴君巨剑',   mesh: 'greatsword', wClass: 'greatsword', wScale: 1.15, dmg: 22, crit: 0.11, reach: 2.65, heavy: true, grid: [2, 3], minIlvl: 6, traits: ['heavy', 'forceful'], source: 'original' },
    // 弯刀与短刃 (5)
    { id: 'sword',              name: '余烬短刃', mesh: 'sword',   wClass: 'scimitar', wScale: 1.05, dmg: 12, crit: 0.12, spd: 0.0, reach: 1.95, grid: [1, 2], minIlvl: 1, traits: ['agile', 'backstabber'], source: 'original' },
    { id: 'shadow_dagger',      name: '影牙匕首', mesh: 'sword',   wClass: 'scimitar', wScale: 0.94, dmg: 12, crit: 0.15, reach: 1.80, backstabDmg: 0.12, grid: [1, 1], minIlvl: 2, traits: ['finesse', 'agile', 'backstabber'], source: 'srd', srcRef: 'dagger' },
    { id: 'sentinel_shortsword', name: '哨兵短剑', mesh: 'sword',  wClass: 'scimitar', wScale: 1.02, dmg: 14, crit: 0.13, reach: 2.00, grid: [1, 2], minIlvl: 2, traits: ['finesse', 'light'], source: 'srd', srcRef: 'shortsword' },
    { id: 'khopesh',            name: '蚀日弯刀', mesh: 'khopesh', wClass: 'scimitar', wScale: 1.15, dmg: 15, crit: 0.14, spd: 0.0, reach: 2.15, grid: [1, 2], minIlvl: 3, traits: ['finesse', 'sweep'], source: 'original' },
    { id: 'dune_scimitar',      name: '沙丘弯刀', mesh: 'khopesh', wClass: 'scimitar', wScale: 1.18, dmg: 16, crit: 0.14, reach: 2.15, grid: [1, 2], minIlvl: 5, traits: ['finesse', 'sweep'], source: 'srd', srcRef: 'scimitar' },
    // 战锤 (4)
    { id: 'club',         name: '碎骨战锤', mesh: 'club', wClass: 'hammer', wScale: 1.05, dmg: 18, crit: 0.06, spd: 0.0, reach: 2.20, heavy: true, grid: [1, 3], minIlvl: 1, traits: ['shove'], source: 'srd', srcRef: 'greatclub' },
    { id: 'morningstar',  name: '铁棘晨星', mesh: 'club', wClass: 'hammer', wScale: 1.02, dmg: 16, crit: 0.09, reach: 2.10, armorPen: 0.08, grid: [1, 2], minIlvl: 2, traits: ['shove'], source: 'srd', srcRef: 'morningstar' },
    { id: 'siege_hammer', name: '攻城战锤', mesh: 'club', wClass: 'hammer', wScale: 1.12, dmg: 19, crit: 0.07, reach: 2.25, heavy: true, grid: [2, 2], minIlvl: 4, traits: ['shove', 'forceful'], source: 'srd', srcRef: 'warhammer' },
    { id: 'storm_maul',   name: '暴风巨锤', mesh: 'club', wClass: 'hammer', wScale: 1.16, dmg: 20, crit: 0.08, reach: 2.35, heavy: true, shockDmg: 0.10, grid: [2, 3], minIlvl: 6, traits: ['heavy', 'shove'], source: 'srd', srcRef: 'maul' },
    // 霜槌 (3)
    { id: 'iceclub',     name: '极霜战槌', mesh: 'iceclub', wClass: 'frostmace', wScale: 1.08, dmg: 17, crit: 0.09, spd: 0.0, reach: 2.20, elem: 'frost', grid: [1, 3], minIlvl: 1, traits: ['frost'], source: 'original' },
    { id: 'frost_flail', name: '霜铁链枷', mesh: 'iceclub', wClass: 'frostmace', wScale: 1.04, dmg: 16, crit: 0.10, reach: 2.25, elem: 'frost', grid: [1, 2], minIlvl: 3, traits: ['sweep', 'frost'], source: 'srd', srcRef: 'flail' },
    { id: 'winter_mace', name: '永冬战槌', mesh: 'iceclub', wClass: 'frostmace', wScale: 1.14, dmg: 19, crit: 0.10, reach: 2.25, elem: 'frost', grid: [1, 3], minIlvl: 5, traits: ['frost', 'shove'], source: 'srd', srcRef: 'mace' },
    // 短弓与重弩 (7: 4 弓 + 3 重弩)
    { id: 'shortbow',     name: '猎人短弓',   mesh: 'bow', wClass: 'bow', wScale: 1.05, dmg: 14, crit: 0.12, spd: 0.0, reach: 16.0, grid: [2, 2], minIlvl: 1, traits: ['ammunition', 'two-handed'], source: 'srd', srcRef: 'shortbow' },
    { id: 'ranger_bow',   name: '游侠复合弓', mesh: 'bow', wClass: 'bow', wScale: 1.08, dmg: 15, crit: 0.13, reach: 17.5, grid: [2, 2], minIlvl: 2, traits: ['ammunition'], source: 'original' },
    { id: 'yew_longbow',  name: '紫杉长弓',   mesh: 'bow', wClass: 'bow', wScale: 1.14, dmg: 16, crit: 0.12, reach: 20.0, grid: [2, 3], minIlvl: 4, traits: ['ammunition', 'heavy'], source: 'srd', srcRef: 'longbow' },
    { id: 'gale_longbow', name: '风啸长弓',   mesh: 'bow', wClass: 'bow', wScale: 1.16, dmg: 17, crit: 0.14, reach: 21.0, rangedAtkSpd: 0.06, grid: [2, 3], minIlvl: 6, traits: ['ammunition', 'propulsive'], source: 'original' },
    { id: 'hand_xbow',    name: '手弩',       mesh: 'bow', wClass: 'bow', subClass: 'crossbow', wScale: 0.92, dmg: 14, crit: 0.12, reach: 14.0, grid: [1, 2], minIlvl: 2, traits: ['loading', 'light'], source: 'srd', srcRef: 'crossbow-hand' },
    { id: 'light_xbow',   name: '攻城轻弩',   mesh: 'bow', wClass: 'bow', subClass: 'crossbow', wScale: 1.06, dmg: 16, crit: 0.11, reach: 17.0, armorPen: 0.08, grid: [2, 2], minIlvl: 3, traits: ['loading', 'ammunition'], source: 'srd', srcRef: 'crossbow-light' },
    { id: 'heavy_xbow',   name: '穿刺重弩',   mesh: 'bow', wClass: 'bow', subClass: 'crossbow', wScale: 1.18, dmg: 18, crit: 0.12, reach: 19.0, pierce: 1, armorPen: 0.12, grid: [2, 3], minIlvl: 5, traits: ['heavy', 'loading', 'pierce'], source: 'srd', srcRef: 'crossbow-heavy' },
    // 法杖与魔典 (7: 4 法杖 + 3 魔典)
    { id: 'staff',          name: '风暴权杖', mesh: 'staff', wClass: 'staff', wScale: 1.05, dmg: 15, crit: 0.10, spd: 0.0, reach: 13.0, elem: 'storm', skillBonus: 0.20, grid: [1, 3], minIlvl: 1, traits: ['focus'], source: 'srd', srcRef: 'staff' },
    { id: 'emberstaff',     name: '余烬法杖', mesh: 'staff', wClass: 'staff', wScale: 1.05, dmg: 15, crit: 0.10, spd: 0.0, reach: 13.0, elem: 'ember', skillBonus: 0.20, grid: [1, 3], minIlvl: 1, traits: ['focus'], source: 'srd', srcRef: 'wooden-staff' },
    { id: 'frost_staff',    name: '寒冰法杖', mesh: 'staff', wClass: 'staff', wScale: 1.08, dmg: 15, crit: 0.10, reach: 13.5, elem: 'frost', skillBonus: 0.20, grid: [1, 3], minIlvl: 3, traits: ['focus', 'frost'], source: 'original' },
    { id: 'void_staff',     name: '虚空法杖', mesh: 'staff', wClass: 'staff', wScale: 1.12, dmg: 17, crit: 0.12, reach: 14.0, elem: 'storm', skillBonus: 0.25, grid: [1, 3], minIlvl: 5, traits: ['focus'], source: 'original' },
    { id: 'spell_tome',     name: '咒术书',   mesh: 'staff', wClass: 'staff', subClass: 'tome', wScale: 0.98, dmg: 14, crit: 0.11, reach: 12.5, elem: 'ember', skillBonus: 0.22, grid: [1, 2], minIlvl: 2, traits: ['tome'], source: 'srd', srcRef: 'spellbook' },
    { id: 'forbidden_tome', name: '禁忌典籍', mesh: 'staff', wClass: 'staff', subClass: 'tome', wScale: 1.02, dmg: 16, crit: 0.12, reach: 13.0, elem: 'frost', skillBonus: 0.24, extraCharges: 1, grid: [2, 2], minIlvl: 4, traits: ['tome'], source: 'original' },
    { id: 'astral_tome',    name: '星象魔典', mesh: 'staff', wClass: 'staff', subClass: 'tome', wScale: 1.06, dmg: 17, crit: 0.13, reach: 13.5, elem: 'storm', skillBonus: 0.26, extraCharges: 1, grid: [2, 2], minIlvl: 6, traits: ['tome'], source: 'original' },
  ],
  shield: [
    { id: 'shieldH',      name: '守望鸢盾', mesh: 'shieldH', armor: 10, hp: 28, crit: 0.0,  block: 0.30, grid: [2, 3], minIlvl: 1, traits: ['block'], source: 'srd', srcRef: 'shield' },
    { id: 'shieldR',      name: '铁棘圆盾', mesh: 'shieldR', armor: 7,  hp: 18, crit: 0.05, dmg: 3, block: 0.30, thorns: 0.15, grid: [2, 2], minIlvl: 1, traits: ['thorns'], source: 'original' },
    { id: 'buckler',      name: '刺甲小盾', mesh: 'shieldR', armor: 5,  hp: 14, crit: 0.06, dmg: 4, block: 0.24, thorns: 0.18, grid: [1, 2], minIlvl: 2, traits: ['parry'], source: 'original' },
    { id: 'tower_shield', name: '要塞塔盾', mesh: 'shieldH', armor: 13, hp: 42, crit: 0.0,  block: 0.38, kbResist: 0.25, grid: [2, 3], minIlvl: 4, traits: ['bulwark'], source: 'original' },
  ],
  helm: [
    { id: 'helm',      name: '灰烬铁盔', mesh: 'helm',  armor: 8,  hp: 24, crit: 0.03, grid: [2, 2], minIlvl: 1, source: 'original' },
    { id: 'crown',     name: '古王金冠', mesh: 'crown', armor: 6,  hp: 20, crit: 0.10, dmg: 5, grid: [1, 1], minIlvl: 2, source: 'original' },
    { id: 'hood',      name: '幽影兜帽', mesh: 'hood',  armor: 5,  hp: 16, crit: 0.08, noiseRed: 0.15, grid: [1, 2], minIlvl: 1, source: 'original' },
    { id: 'greathelm', name: '铁面巨盔', mesh: 'helm',  armor: 11, hp: 34, crit: 0.02, fireRes: 0.08, grid: [2, 2], minIlvl: 4, source: 'original' },
    { id: 'circlet',   name: '祭司头环', mesh: 'crown', armor: 4,  hp: 18, crit: 0.06, skillBonus: 0.12, grid: [1, 1], minIlvl: 3, source: 'original' },
  ],
  armor: [
    { id: 'plate',         name: '黑铁板甲', mesh: 'plate', armor: 14, hp: 42, grid: [2, 3], minIlvl: 2, source: 'srd', srcRef: 'plate-armor' },
    { id: 'robe',          name: '暗影战袍', mesh: 'robe',  armor: 8,  hp: 24, crit: 0.06, skillBonus: 0.18, cdrBonus: 0.05, grid: [2, 2], minIlvl: 1, source: 'srd', srcRef: 'padded-armor' },
    { id: 'leather_armor', name: '软皮护甲', mesh: 'robe',  armor: 7,  hp: 26, staminaMax: 10, grid: [2, 2], minIlvl: 1, source: 'srd', srcRef: 'leather-armor' },
    { id: 'chain_mail',    name: '锁子甲',   mesh: 'plate', armor: 12, hp: 38, grid: [2, 3], minIlvl: 2, source: 'srd', srcRef: 'chain-mail' },
    { id: 'scale_mail',    name: '锻鳞战甲', mesh: 'plate', armor: 11, hp: 34, shockRes: 0.06, grid: [2, 2], minIlvl: 3, source: 'srd', srcRef: 'scale-mail' },
    { id: 'priest_robe',   name: '祭司长袍', mesh: 'robe',  armor: 6,  hp: 22, skillBonus: 0.16, cdrBonus: 0.06, grid: [2, 2], minIlvl: 2, source: 'original' },
  ],
  gloves: [
    { id: 'leather_gloves',   name: '猎手皮手套', mesh: null, dmg: 2, critDmg: 0.08, grid: [1, 1], minIlvl: 1, source: 'original' },
    { id: 'chain_gloves',     name: '锁甲护手',   mesh: null, dmg: 3, shoveMul: 0.15, grid: [2, 1], minIlvl: 2, source: 'original' },
    { id: 'spiked_gauntlets', name: '棘刺护手',   mesh: null, dmg: 4, crit: 0.04, grid: [2, 1], minIlvl: 3, source: 'original' },
    { id: 'war_gauntlets',    name: '征战重手甲', mesh: null, dmg: 5, chargeSpd: 0.10, grid: [2, 1], minIlvl: 5, source: 'srd', srcRef: 'gauntlets-of-ogre-power' },
  ],
  boots: [
    { id: 'cloth_boots',   name: '旅人布靴', mesh: null, hp: 10, moveSpd: 0.03, grid: [1, 2], minIlvl: 1, source: 'original' },
    { id: 'leather_boots', name: '潜行皮靴', mesh: null, hp: 14, moveSpd: 0.04, dodgeCdRed: 0.06, grid: [1, 2], minIlvl: 2, source: 'srd', srcRef: 'boots-of-elvenkind' },
    { id: 'greaves',       name: '铁胫战靴', mesh: null, hp: 22, moveSpd: 0.03, dodgeInvuln: 0.04, grid: [2, 2], minIlvl: 3, source: 'srd', srcRef: 'boots-of-striding-and-springing' },
    { id: 'plate_boots',   name: '精钢重靴', mesh: null, hp: 28, moveSpd: 0.04, kbResist: 0.15, grid: [2, 2], minIlvl: 5, source: 'srd', srcRef: 'boots-of-the-winterlands' },
  ],
  belt: [
    { id: 'rope_sash',        name: '粗麻束腰',   mesh: null, hp: 12, staminaMax: 10, grid: [2, 1], minIlvl: 1, source: 'original' },
    { id: 'leather_belt',     name: '斥候皮带',   mesh: null, hp: 16, staminaMax: 14, ammoCapMul: 0.25, grid: [2, 1], minIlvl: 2, source: 'original' },
    { id: 'iron_buckle_belt', name: '铁扣战带',   mesh: null, hp: 24, staminaMax: 18, grid: [2, 1], minIlvl: 3, source: 'srd', srcRef: 'belt-of-dwarvenkind' },
    { id: 'plated_girdle',    name: '泰坦板甲束带', mesh: null, hp: 30, staminaMax: 22, potCapBonus: 1, grid: [2, 1], minIlvl: 5, source: 'srd', srcRef: 'belt-of-giant-strength-hill' },
  ],
  amulet: [
    { id: 'bone_pendant',  name: '刻骨护坠', mesh: null, skillBonus: 0.06, luck: 0.05, grid: [1, 1], minIlvl: 1, source: 'srd', srcRef: 'amulet' },
    { id: 'silver_locket', name: '银质挂坠', mesh: null, skillBonus: 0.08, cdrBonus: 0.04, grid: [1, 1], minIlvl: 2, source: 'srd', srcRef: 'brooch-of-shielding' },
    { id: 'rune_amulet',   name: '符文吊坠', mesh: null, skillBonus: 0.12, cdrBonus: 0.06, grid: [1, 1], minIlvl: 4, source: 'srd', srcRef: 'amulet-of-health' },
    { id: 'sun_medallion', name: '烈日徽章', mesh: null, skillBonus: 0.14, torchDurMul: 0.20, lootGoldMul: 0.06, grid: [1, 1], minIlvl: 6, source: 'srd', srcRef: 'medallion-of-thoughts' },
  ],
  ring: [
    { id: 'copper_ring', name: '暗铜素戒', mesh: null, crit: 0.03, critDmg: 0.08, grid: [1, 1], minIlvl: 1, source: 'srd', srcRef: 'ring-of-warmth' },
    { id: 'signet_ring', name: '骑士印戒', mesh: null, crit: 0.05, atkSpd: 0.04, grid: [1, 1], minIlvl: 2, source: 'srd', srcRef: 'signet-ring' },
    { id: 'ruby_band',   name: '红晶指环', mesh: null, crit: 0.06, fireDmg: 0.10, grid: [1, 1], minIlvl: 4, source: 'srd', srcRef: 'ring-of-protection' },
    { id: 'arcane_ring', name: '秘法玺戒', mesh: null, crit: 0.07, shockDmg: 0.08, frostDmg: 0.08, grid: [1, 1], minIlvl: 5, source: 'srd', srcRef: 'ring-of-mind-shielding' },
  ],
};

// 第 1 期核心消耗品 + 元素武器涂油
export const CONSUMABLES = {
  potion:    { id: 'potion',    name: '治疗药水', stack: 5,  price: 15, value: 15, channel: 1.2, healRatio: 0.45, grid: [1, 1], desc: '读条 1.2 秒，回复 45% 生命', source: 'srd', srcRef: 'antitoxin-vial' },
  torch:     { id: 'torch',     name: '火把',     stack: 5,  price: 10, value: 10, duration: 90, grid: [1, 2], desc: '燃烧 90 秒，深区可见 13.5 米并消除黑暗惩罚', source: 'srd', srcRef: 'torch' },
  arrow:     { id: 'arrow',     name: '箭矢',     stack: 40, price: 20, value: 1,  grid: [1, 2], desc: '需装备【猎人短弓 / 弓弩】发射（营地铁砧可锻造短弓），每箭消耗 1 支', source: 'srd', srcRef: 'arrow' },
  oil_fire:  { id: 'oil_fire',  name: '烈焰涂油', stack: 3,  price: 55, value: 25, duration: 60, elem: 'fire',  bonusRatio: 0.25, grid: [1, 1], desc: '60秒武器附魔：攻击附加 +25% 火焰伤害', source: 'original' },
  oil_shock: { id: 'oil_shock', name: '雷鸣涂油', stack: 3,  price: 55, value: 25, duration: 60, elem: 'shock', bonusRatio: 0.25, grid: [1, 1], desc: '60秒武器附魔：攻击附加 +25% 雷电伤害', source: 'original' },
  oil_frost: { id: 'oil_frost', name: '凛冬涂油', stack: 3,  price: 55, value: 25, duration: 60, elem: 'frost', bonusRatio: 0.25, grid: [1, 1], desc: '60秒武器附魔：攻击附加 +25% 寒冰伤害并冰缓', source: 'original' },
};

export const OIL_IDS = ['oil_fire', 'oil_shock', 'oil_frost'];

// 66 条按部位与武器流派过滤的词缀池（前后缀分池且同 group 互斥）
// 规则：移速只在靴子出（随机 <=10%）；攻速只在戒指（近战迅捷 <=15%）和远程（轻弦 <=15%）出
export const AFFIXES = [
  // ---- 武器前缀 ----
  { id: 'w_sharp',     name: '锋利', kind: 'prefix', group: 'wp_dmg',   slots: ['weapon'], styles: ['melee', 'ranged', 'spell'], stats: { dmgPct: 0.18 }, label: '武器攻击百分比', source: 'pf2e' },
  { id: 'w_brutal',    name: '残酷', kind: 'prefix', group: 'wp_flat',  slots: ['weapon'], styles: ['melee'], stats: { dmgFlat: 6 }, scaleByIlvl: true, label: '近战固定攻击', source: 'original' },
  { id: 'w_fury',      name: '狂怒', kind: 'prefix', group: 'crit',     slots: ['weapon'], styles: ['melee', 'ranged'], stats: { crit: 0.08, dmgPct: 0.08 }, label: '暴击率与攻击', source: 'original' },
  { id: 'w_vamp',      name: '嗜血', kind: 'prefix', group: 'leech',    slots: ['weapon'], styles: ['melee', 'ranged'], stats: { lifesteal: 0.06 }, label: '生命偷取', source: 'original' },
  { id: 'w_fire',      name: '烈火', kind: 'prefix', group: 'elem_dmg', slots: ['weapon'], styles: ['melee', 'ranged', 'spell'], stats: { fireDmg: 0.22 }, label: '火焰增伤', source: 'pf2e' },
  { id: 'w_shock',     name: '雷鸣', kind: 'prefix', group: 'elem_dmg', slots: ['weapon'], styles: ['melee', 'ranged', 'spell'], stats: { shockDmg: 0.22 }, label: '雷电增伤', source: 'pf2e' },
  { id: 'w_frost',     name: '凛冬', kind: 'prefix', group: 'elem_dmg', slots: ['weapon'], styles: ['melee', 'ranged', 'spell'], stats: { frostDmg: 0.20 }, label: '寒冰增伤', source: 'pf2e' },
  { id: 'w_heavy',     name: '沉重', kind: 'prefix', group: 'heavy',    slots: ['weapon'], styles: ['melee'], stats: { heavyDmg: 0.25 }, label: '蓄力重击伤害', source: 'original' },
  { id: 'w_venom',     name: '淬毒', kind: 'prefix', group: 'backstab', slots: ['weapon'], styles: ['melee'], stats: { backstabDmg: 0.30 }, label: '背刺伤害', source: 'pf2e' },
  { id: 'w_arcane',    name: '秘法', kind: 'prefix', group: 'skill',    slots: ['weapon'], styles: ['spell'], stats: { skillBonus: 0.22 }, label: '法术技能增伤', source: 'original' },
  { id: 'w_focus',     name: '聚晶', kind: 'prefix', group: 'bolt',     slots: ['weapon'], styles: ['spell'], stats: { spellBoltDmg: 0.24 }, label: '法术弹伤害', source: 'original' },
  { id: 'w_lightstr',  name: '轻弦', kind: 'prefix', group: 'r_spd',    slots: ['weapon'], styles: ['ranged'], stats: { rangedAtkSpd: 0.15 }, label: '远程攻速', source: 'original' },
  // ---- 武器后缀 ----
  { id: 'w_sunder',    name: '破甲', kind: 'suffix', group: 'armorpen', slots: ['weapon'], styles: ['melee', 'ranged'], stats: { armorPen: 0.22 }, label: '削减重甲减免', source: 'original' },
  { id: 'w_reclaim',   name: '回气', kind: 'suffix', group: 'hitstam',  slots: ['weapon'], styles: ['melee'], stats: { hitStamina: 3 }, label: '近战命中回耐', source: 'original' },
  { id: 'w_behead',    name: '斩首', kind: 'suffix', group: 'critdmg',  slots: ['weapon'], styles: ['melee', 'ranged'], stats: { critDmg: 0.28 }, label: '暴击伤害', source: 'pf2e' },
  { id: 'w_farshot',   name: '远射', kind: 'suffix', group: 'range',    slots: ['weapon'], styles: ['ranged'], stats: { rangeBonus: 5 }, label: '远程射程', source: 'pf2e' },
  { id: 'w_steady',    name: '稳固', kind: 'suffix', group: 'spread',   slots: ['weapon'], styles: ['ranged'], stats: { spreadRed: 0.50 }, label: '缩小散布', source: 'original' },
  { id: 'w_pierce',    name: '穿透', kind: 'suffix', group: 'pierce',   slots: ['weapon'], styles: ['ranged'], weight: 0.5, stats: { pierce: 1 }, label: '额外穿透 1 目标', source: 'original' },
  { id: 'w_deepmem',   name: '深忆', kind: 'suffix', group: 'charges',  slots: ['weapon'], styles: ['spell'], weight: 0.4, stats: { extraCharges: 1 }, label: '法术记忆 +1', source: 'original' },
  { id: 'w_wide',      name: '广域', kind: 'suffix', group: 'aoe',      slots: ['weapon'], styles: ['melee', 'ranged', 'spell'], stats: { aoeMul: 0.18 }, label: '范围扩展', source: 'pf2e' },
  { id: 'w_swiftcd',   name: '迅思', kind: 'suffix', group: 'cdr',      slots: ['weapon'], styles: ['melee', 'ranged', 'spell'], stats: { cdrBonus: 0.12 }, label: '冷却缩减', source: 'original' },

  // ---- 副手盾 ----
  { id: 's_bulwark',   name: '铁壁', kind: 'prefix', group: 'block',    slots: ['shield'], stats: { block: 0.12, armor: 4 }, scaleByIlvl: true, label: '格挡效率与护甲', source: 'original' },
  { id: 's_fortress',  name: '坚固', kind: 'prefix', group: 'arm',      slots: ['shield'], stats: { armor: 7 }, scaleByIlvl: true, label: '护甲', source: 'original' },
  { id: 's_vital',     name: '生机', kind: 'prefix', group: 'hp',       slots: ['shield'], stats: { hp: 26 }, scaleByIlvl: true, label: '最大生命', source: 'original' },
  { id: 's_reflect',   name: '反震', kind: 'suffix', group: 'thorns',   slots: ['shield'], stats: { thorns: 0.20 }, label: '近战反伤', source: 'original' },
  { id: 's_anchored',  name: '磐石', kind: 'suffix', group: 'kbres',    slots: ['shield'], stats: { kbResist: 0.35 }, label: '击退抗性', source: 'original' },

  // ---- 头盔 ----
  { id: 'h_bastion',   name: '坚壁', kind: 'prefix', group: 'arm',      slots: ['helm'], stats: { armor: 6 }, scaleByIlvl: true, label: '护甲', source: 'original' },
  { id: 'h_life',      name: '长生', kind: 'prefix', group: 'hp',       slots: ['helm'], stats: { hp: 24 }, scaleByIlvl: true, label: '最大生命', source: 'original' },
  { id: 'h_night',     name: '夜行', kind: 'prefix', group: 'vision',   slots: ['helm'], stats: { darkVision: 3.0 }, label: '暗区视野', source: 'srd' },
  { id: 'h_silent',    name: '静默', kind: 'suffix', group: 'noise',    slots: ['helm'], stats: { noiseRed: 0.35 }, label: '降低行动噪音', source: 'pf2e' },
  { id: 'h_insight',   name: '洞察', kind: 'suffix', group: 'crit',     slots: ['helm'], stats: { crit: 0.06 }, label: '暴击率', source: 'original' },

  // ---- 胸甲 ----
  { id: 'a_thick',     name: '厚甲', kind: 'prefix', group: 'arm',      slots: ['armor'], stats: { armor: 9 }, scaleByIlvl: true, label: '护甲', source: 'original' },
  { id: 'a_titan',     name: '泰坦', kind: 'prefix', group: 'hp',       slots: ['armor'], stats: { hp: 38 }, scaleByIlvl: true, label: '最大生命', source: 'original' },
  { id: 'a_endure',    name: '坚韧', kind: 'suffix', group: 'stam',     slots: ['armor'], stats: { staminaMax: 20 }, label: '耐力上限', source: 'original' },
  { id: 'a_alchemist', name: '药师', kind: 'suffix', group: 'poteff',   slots: ['armor'], stats: { potionEff: 0.25 }, label: '药水回复加成', source: 'original' },
  { id: 'a_barbed',    name: '荆棘', kind: 'suffix', group: 'thorns',   slots: ['armor'], stats: { thorns: 0.14 }, label: '近战反伤', source: 'original' },

  // ---- 盾 / 头 / 胸甲 共享元素抗性 ----
  { id: 'd_fireres',   name: '抗火', kind: 'suffix', group: 'res',      slots: ['shield', 'helm', 'armor'], stats: { fireRes: 0.22 }, label: '火焰抗性', source: 'srd' },
  { id: 'd_shockres',  name: '抗雷', kind: 'suffix', group: 'res',      slots: ['shield', 'helm', 'armor'], stats: { shockRes: 0.22 }, label: '雷电抗性', source: 'srd' },
  { id: 'd_frostres',  name: '抗冰', kind: 'suffix', group: 'res',      slots: ['shield', 'helm', 'armor'], stats: { frostRes: 0.22 }, label: '寒冰抗性', source: 'srd' },

  // ---- 手套 (主攻) ----
  { id: 'g_power',     name: '猛力', kind: 'prefix', group: 'dmg',      slots: ['gloves'], stats: { dmgFlat: 5 }, scaleByIlvl: true, label: '攻击力', source: 'srd' },
  { id: 'g_quickchg',  name: '迅蓄', kind: 'prefix', group: 'chg',      slots: ['gloves'], stats: { chargeSpd: 0.25 }, label: '缩短蓄力时间', source: 'original' },
  { id: 'g_shove',     name: '震退', kind: 'suffix', group: 'shove',    slots: ['gloves'], stats: { shoveMul: 0.40 }, label: '推撞击退距离', source: 'pf2e' },
  { id: 'g_lethal',    name: '致命', kind: 'suffix', group: 'critdmg',  slots: ['gloves'], stats: { critDmg: 0.26 }, label: '暴击伤害', source: 'pf2e' },
  { id: 'g_precise',   name: '精准', kind: 'suffix', group: 'crit',     slots: ['gloves'], stats: { crit: 0.06 }, label: '暴击率', source: 'original' },

  // ---- 靴子 (功能 · 移速随机上限 +10% 仅出在此处) ----
  { id: 'b_fleet',     name: '疾行', kind: 'prefix', group: 'mspd',     slots: ['boots'], stats: { moveSpd: 0.10 }, label: '移动速度 (≤10%)', source: 'srd' },
  { id: 'b_steady',    name: '稳步', kind: 'prefix', group: 'hp',       slots: ['boots'], stats: { hp: 22 }, scaleByIlvl: true, label: '最大生命', source: 'original' },
  { id: 'b_evade',     name: '灵跃', kind: 'suffix', group: 'dinv',     slots: ['boots'], stats: { dodgeInvuln: 0.12 }, label: '延长翻滚无敌', source: 'original' },
  { id: 'b_feather',   name: '轻步', kind: 'suffix', group: 'dcd',      slots: ['boots'], stats: { dodgeCdRed: 0.20 }, label: '缩短翻滚冷却', source: 'original' },
  { id: 'b_muffled',   name: '静步', kind: 'suffix', group: 'noise',    slots: ['boots'], stats: { noiseRed: 0.25 }, label: '降低移动噪音', source: 'pf2e' },

  // ---- 腰带 (功能) ----
  { id: 'bl_abundant', name: '充沛', kind: 'prefix', group: 'stam',     slots: ['belt'], stats: { staminaMax: 25 }, label: '耐力上限', source: 'original' },
  { id: 'bl_hardy',    name: '强体', kind: 'prefix', group: 'hp',       slots: ['belt'], stats: { hp: 28 }, scaleByIlvl: true, label: '最大生命', source: 'srd' },
  { id: 'bl_quiver',   name: '箭囊', kind: 'suffix', group: 'ammo',     slots: ['belt'], stats: { ammoCapMul: 0.50 }, label: '箭矢堆叠上限', source: 'original' },
  { id: 'bl_pouch',    name: '药袋', kind: 'suffix', group: 'potcap',   slots: ['belt'], stats: { potCapBonus: 2 }, label: '药水携带上限', source: 'original' },
  { id: 'bl_potent',   name: '增效', kind: 'suffix', group: 'poteff',   slots: ['belt'], stats: { potionEff: 0.25 }, label: '药水回复效果', source: 'original' },

  // ---- 项链 (功能) ----
  { id: 'n_arcane',    name: '聚灵', kind: 'prefix', group: 'skill',    slots: ['amulet'], stats: { skillBonus: 0.20 }, label: '技能增伤', source: 'original' },
  { id: 'n_fortune',   name: '幸运', kind: 'prefix', group: 'luck',     slots: ['amulet'], stats: { luck: 0.22 }, label: '提高稀有掉率', source: 'srd' },
  { id: 'n_plunder',   name: '掠夺', kind: 'prefix', group: 'gold',     slots: ['amulet'], stats: { lootGoldMul: 0.15 }, label: '战利品金币', source: 'original' },
  { id: 'n_lucid',     name: '清醒', kind: 'suffix', group: 'cdr',      slots: ['amulet'], stats: { cdrBonus: 0.14 }, label: '冷却缩减', source: 'original' },
  { id: 'n_vigil',     name: '守火', kind: 'suffix', group: 'torch',    slots: ['amulet'], stats: { torchDurMul: 0.35 }, label: '火把续航', source: 'original' },

  // ---- 戒指 (主攻 · 近战攻速上限 15%) ----
  { id: 'r_swift',     name: '迅捷', kind: 'prefix', group: 'aspd',     slots: ['ring'], stats: { atkSpd: 0.15 }, label: '近战攻速 (≤15%)', source: 'original' },
  { id: 'r_vigor',     name: '活气', kind: 'prefix', group: 'sreg',     slots: ['ring'], stats: { staminaRegen: 4 }, label: '耐力回复', source: 'original' },
  { id: 'r_fire',      name: '炽焰', kind: 'suffix', group: 'elem_dmg', slots: ['ring'], stats: { fireDmg: 0.16 }, label: '火焰增伤', source: 'original' },
  { id: 'r_shock',     name: '雷纹', kind: 'suffix', group: 'elem_dmg', slots: ['ring'], stats: { shockDmg: 0.16 }, label: '雷电增伤', source: 'original' },
  { id: 'r_frost',     name: '霜印', kind: 'suffix', group: 'elem_dmg', slots: ['ring'], stats: { frostDmg: 0.16 }, label: '寒冰增伤', source: 'original' },
  { id: 'r_deep',      name: '蕴魔', kind: 'suffix', group: 'charges',  slots: ['ring'], weight: 0.35, stats: { extraCharges: 1 }, label: '法术记忆 +1 (稀有)', source: 'original' },

  // ---- 任意部位通用（较低权重） ----
  { id: 'x_ambush',    name: '先手', kind: 'prefix', group: 'first',    slots: GEAR_SLOTS, weight: 0.35, stats: { firstStrikeDmg: 0.25 }, label: '对未进战首击增伤', source: 'original' },
  { id: 'x_reap',      name: '收割', kind: 'suffix', group: 'killstam', slots: GEAR_SLOTS, weight: 0.35, stats: { killStamina: 8 }, label: '击杀回复耐力', source: 'original' },
  { id: 'x_quaff',     name: '急饮', kind: 'suffix', group: 'potspd',   slots: GEAR_SLOTS, weight: 0.35, stats: { potionSpd: 0.25 }, label: '缩短喝药读条', source: 'original' },
  { id: 'x_hunter',    name: '猎游', kind: 'suffix', group: 'vsrole',   slots: GEAR_SLOTS, weight: 0.3,  stats: { vsRoamerDmg: 0.18 }, label: '对游荡者增伤', source: 'original' },
  { id: 'x_breaker',   name: '破卫', kind: 'suffix', group: 'vsrole',   slots: GEAR_SLOTS, weight: 0.3,  stats: { vsGuardianDmg: 0.18 }, label: '对驻守者增伤', source: 'original' },
  { id: 'x_slayer',    name: '弑王', kind: 'suffix', group: 'vsrole',   slots: GEAR_SLOTS, weight: 0.3,  stats: { vsBossDmg: 0.18 }, label: '对精英与首领增伤', source: 'original' },
];

export const PREFIXES = AFFIXES.filter(a => a.kind === 'prefix');

// 45 件暗金（含 §10.5 全部 43 件 + 2 件 SRD 戒指），每件都有改变打法的专属机制
export const LEGENDARY_UNIQUES = {
  weapon: [
    // 长剑 (2)
    { id: 'thunder_edge',     title: '唤雷之锋',     wClass: 'sword', power: 'storm', desc: '每第 3 下轻击触发连锁闪电', tint: [0.6, 1.35, 2.2], stats: { shockDmg: 0.25 }, source: 'original' },
    { id: 'nightwatch_oath',  title: '守夜人的誓言', wClass: 'sword', power: 'omni_backstab', desc: '对未入战敌人无论从何方向攻击皆触发背刺', tint: [1.3, 1.35, 1.9], stats: { backstabDmg: 0.20 }, source: 'srd', srcRef: 'sun-blade' },
    // 巨剑 (2)
    { id: 'cinder_cleaver',   title: '焚烬者',       wClass: 'greatsword', power: 'ember', desc: '裂地斩路径留下持续 4 秒的灼烧火径', tint: [2.0, 0.85, 0.35], stats: { fireDmg: 0.25 }, source: 'srd', srcRef: 'flame-tongue' },
    { id: 'ripper_gs',        title: '撕裂者',       wClass: 'greatsword', power: 'bleed', desc: '蓄力重击命中后令敌人流血 6 秒', tint: [1.85, 0.42, 0.38], stats: { heavyDmg: 0.25 }, source: 'srd', srcRef: 'vicious-weapon' },
    // 弯刀 (2)
    { id: 'crimson_thirst',   title: '猩红渴血',     wClass: 'scimitar', power: 'vamp', desc: '暴击/吸血 +10%，背刺额外吸取 20% 伤害生命', tint: [1.9, 0.45, 0.45], stats: { lifesteal: 0.10, crit: 0.08 }, source: 'srd', srcRef: 'scimitar-of-speed' },
    { id: 'crescent_shade',   title: '月牙影刃',     wClass: 'scimitar', power: 'backstab_stam', desc: '背刺击杀后立即回满全部耐力', tint: [1.2, 1.45, 2.1], stats: { backstabDmg: 0.25 }, source: 'original' },
    // 战锤 (2)
    { id: 'executioner_hm',   title: '处刑者',       wClass: 'hammer', power: 'exec', desc: '对满血敌人第一击伤害额外 +100%（同区加算）', tint: [2.1, 0.7, 0.4], stats: { armorPen: 0.15 }, source: 'srd', srcRef: 'hammer-of-thunderbolts' },
    { id: 'sunlight_hm',      title: '圣光战锤',     wClass: 'hammer', power: 'kill_heal', desc: '击杀敌人回复 10% 最大生命', tint: [2.1, 1.85, 0.75], stats: { fireDmg: 0.15 }, source: 'srd', srcRef: 'mace-of-disruption' },
    // 霜槌 (2)
    { id: 'frosthowl',        title: '霜嚎破冰',     wClass: 'frostmace', power: 'frost', desc: '攻击冰缓敌人并对其造成伤害 +40%', tint: [0.7, 1.5, 2.1], stats: { frostDmg: 0.25 }, source: 'srd', srcRef: 'frost-brand' },
    { id: 'permafrost_mc',    title: '永冻',         wClass: 'frostmace', power: 'frost_burst', desc: '击杀冰缓敌人时冻住周围 3 米其他敌人 2 秒', tint: [0.8, 1.8, 2.5], stats: { frostDmg: 0.25 }, source: 'original' },
    // 短弓 (3)
    { id: 'moonshadow_bow',   title: '月影长弓',     wClass: 'bow', subClass: 'bow', power: 'stealth_snipe', desc: '潜行时射出的第一箭伤害 ×2 且完全无声', tint: [0.95, 1.25, 2.1], stats: { crit: 0.08 }, source: 'srd', srcRef: 'oathbow' },
    { id: 'nightfall_bow',    title: '夜幕之弓',     wClass: 'bow', subClass: 'bow', power: 'quiet_shot', desc: '所有射击产生的噪音减半', tint: [0.85, 1.0, 1.7], stats: {}, source: 'original' },
    { id: 'eagle_beak',       title: '鹰喙',         wClass: 'bow', subClass: 'bow', power: 'far_eagle', desc: '射程 +8 米，对 14 米外目标伤害 +30%', tint: [1.7, 1.35, 0.6], stats: { rangeBonus: 8 }, source: 'original' },
    // 重弩 (2)
    { id: 'thunder_xbow',     title: '雷霆连弩',     wClass: 'bow', subClass: 'crossbow', power: 'rapid_xbow', desc: '装填间隔 -40%，单发伤害 -20%', tint: [0.85, 1.5, 2.2], stats: { dmgPct: -0.20 }, source: 'original' },
    { id: 'siegebreaker_xbow', title: '破城者',      wClass: 'bow', subClass: 'crossbow', power: 'pierce_shield', desc: '弩矢穿透所有目标，且无视驻守者正面举盾减伤', tint: [2.0, 1.25, 0.45], stats: { pierce: 99, armorPen: 0.20 }, source: 'original' },
    // 法杖 (3)
    { id: 'cinder_staff',     title: '焚烬者·杖',   wClass: 'staff', subClass: 'staff', power: 'ember', desc: '法术弹命中后点燃目标并引燃余烬', tint: [2.2, 0.85, 0.3], stats: { fireDmg: 0.25 }, source: 'srd', srcRef: 'staff-of-fire' },
    { id: 'storm_scepter',    title: '风暴权杖·真名', wClass: 'staff', subClass: 'staff', power: 'storm', desc: '技能冷却时间 -20%', tint: [0.65, 1.4, 2.3], stats: { shockDmg: 0.25, cdrBonus: 0.20, skillBonus: 0.20 }, source: 'srd', srcRef: 'staff-of-thunder-and-lightning' },
    { id: 'frost_abyss',      title: '寒渊',         wClass: 'staff', subClass: 'staff', power: 'frost_freeze', desc: '法术弹冰缓目标；对已冰缓者有 20% 概率冻结 1 秒', tint: [0.65, 1.8, 2.5], stats: { frostDmg: 0.25 }, source: 'srd', srcRef: 'staff-of-frost' },
    // 魔典 (2)
    { id: 'void_tome',        title: '虚空典籍',     wClass: 'staff', subClass: 'tome', power: 'spell_ricochet', desc: '法术弹额外弹射至 4.5 米内下一个目标', tint: [1.35, 0.75, 2.3], stats: { skillBonus: 0.20 }, source: 'srd', srcRef: 'tome-of-clear-thought' },
    { id: 'frostwhisper_tome', title: '霜语典籍',    wClass: 'staff', subClass: 'tome', power: 'deep_whisper', desc: '所有法术记忆次数 +2，但法术弹伤害 -30%', tint: [0.8, 1.65, 2.3], stats: { extraCharges: 2, spellBoltDmg: -0.30 }, source: 'original' },
  ],
  shield: [
    { id: 'undying_bulwark', title: '不灭壁垒', power: 'thorns', desc: '格挡与受击向周围释放连锁闪电，护甲大幅提高', tint: [1.6, 1.3, 0.6], stats: { armor: 14 }, source: 'srd', srcRef: 'animated-shield' },
    { id: 'ember_aegis',     title: '余烬圣盾', power: 'ember_shield', desc: '每成功格挡 3 次放出一圈火焰冲击波', tint: [1.9, 0.9, 0.4], stats: { fireDmg: 0.15 }, source: 'srd', srcRef: 'spellguard-shield' },
    { id: 'assassin_cloak',  title: '刺客斗篷', power: 'shove_stun', noShield: true, desc: '副手不持盾，推撞伤害 ×3 并击晕 1 秒', tint: [0.8, 0.75, 1.35], stats: { crit: 0.06 }, source: 'srd', srcRef: 'cloak-of-elvenkind' },
  ],
  helm: [
    { id: 'everburn_crown',   title: '永燃之冠',   power: 'ember_crit', desc: '暴击时引爆并点燃目标周围敌人', tint: [2.0, 1.1, 0.4], stats: { fireDmg: 0.20 }, source: 'srd', srcRef: 'helm-of-brilliance' },
    { id: 'soulhunter_eye',   title: '猎魂之眸',   power: 'vamp', desc: '暴击率 +14%，击杀回复 6% 生命', tint: [1.5, 0.65, 1.6], stats: { crit: 0.14 }, source: 'original' },
    { id: 'nightwalker_hood', title: '夜行者兜帽', power: 'nightwalker', desc: '黑暗中视野半径 +4 米，潜行移速 +20%', tint: [0.85, 0.95, 1.5], stats: { darkVision: 4.0, stealthSpdMul: 0.20 }, source: 'srd', srcRef: 'goggles-of-night' },
    { id: 'deathmask',        title: '亡者面甲',   power: 'kill_stam_regen', desc: '击杀后 4 秒内耐力回复翻倍', tint: [1.2, 1.3, 1.5], stats: { staminaMax: 15 }, source: 'original' },
  ],
  armor: [
    { id: 'ashen_king_plate', title: '灰烬君王甲', power: 'titan', desc: '最大生命 +80，暴击伤害 +30%', tint: [1.7, 1.15, 0.55], stats: { hp: 80, critDmg: 0.30 }, source: 'original' },
    { id: 'stormweaver_robe', title: '风暴织法衣', power: 'storm_cdr', desc: '技能冷却缩短 22%', tint: [0.7, 1.25, 2.0], stats: { cdrBonus: 0.22, shockDmg: 0.20, skillBonus: 0.20 }, source: 'original' },
    { id: 'hunter_leather',   title: '猎手皮甲',   power: 'stationary_ranged', desc: '站定 1 秒后远程伤害 +25%', tint: [0.9, 1.45, 0.8], stats: { crit: 0.05 }, source: 'original' },
    { id: 'thorn_mail',       title: '荆棘锁甲',   power: 'thorn_reflect', desc: '被近战击中时反弹 15% 伤害', tint: [1.5, 1.0, 0.7], stats: { thorns: 0.15, armor: 8 }, source: 'srd', srcRef: 'adamantine-armor' },
  ],
  gloves: [
    { id: 'ironwall_gauntlets',  title: '铁壁护手', power: 'heavy_kb', desc: '推撞与蓄力重击的击退距离 +50%', tint: [1.5, 1.3, 0.85], stats: { shoveMul: 0.50 }, source: 'srd', srcRef: 'gauntlets-of-ogre-power' },
    { id: 'quickshot_gloves',    title: '疾射手套', power: 'ranged_haste', desc: '远程攻击间隔 -15%', tint: [0.85, 1.6, 1.0], stats: { rangedAtkSpd: 0.15 }, source: 'srd', srcRef: 'bracers-of-archery' },
    { id: 'arcane_hands',        title: '奥术之手', power: 'arcane_hands', desc: '所有法术记忆次数 +1', tint: [0.8, 1.25, 2.2], stats: { extraCharges: 1 }, source: 'original' },
  ],
  boots: [
    { id: 'shadowstep_boots', title: '影步之靴', power: 'long_dodge', desc: '翻滚距离 +30%', tint: [0.9, 0.85, 1.65], stats: { dodgeDistMul: 0.30 }, source: 'srd', srcRef: 'boots-of-striding-and-springing' },
    { id: 'steadfast_boots',  title: '稳固战靴', power: 'steadfast', desc: '后退不减速；蓄力重击不会被受击硬直打断', tint: [1.65, 1.35, 0.75], stats: { kbResist: 0.30 }, source: 'original' },
    { id: 'gale_boots',       title: '疾风长靴', power: 'gale_spd', desc: '移动速度 +12%（全暗金唯一移速）', tint: [0.85, 1.75, 1.85], stats: { moveSpd: 0.12 }, source: 'srd', srcRef: 'boots-of-speed' },
  ],
  belt: [
    { id: 'hunter_belt',     title: '猎人腰带', power: 'double_ammo', desc: '箭矢与弹药堆叠上限翻倍', tint: [1.1, 1.55, 0.75], stats: { ammoCapMul: 1.0 }, source: 'original' },
    { id: 'titan_belt',      title: '巨力腰带', power: 'titan_stam', desc: '耐力上限 +40', tint: [1.85, 1.15, 0.55], stats: { staminaMax: 40 }, source: 'srd', srcRef: 'belt-of-giant-strength-hill' },
    { id: 'apothecary_belt', title: '药师腰带', power: 'quick_pot', desc: '药水回复效果 +30%，喝药读条时间减半', tint: [0.75, 1.85, 1.1], stats: { potionEff: 0.30, potionSpd: 0.50 }, source: 'original' },
  ],
  amulet: [
    { id: 'nightwatch_amulet', title: '守夜人护符', power: 'nightwatch_charm', desc: '黑暗中暴击率不受减半惩罚，火把燃烧时间 +50%', tint: [1.75, 1.45, 0.7], stats: { torchDurMul: 0.50 }, source: 'srd', srcRef: 'lantern-of-revealing' },
    { id: 'plunderer_amulet',  title: '掠夺者项链', power: 'plunder', desc: '本局掉落金币 +15%', tint: [2.2, 1.8, 0.45], stats: { lootGoldMul: 0.15, luck: 0.10 }, source: 'srd', srcRef: 'stone-of-good-luck-luckstone' },
    { id: 'blood_pendant',     title: '血坠',       power: 'lowhp_dr', desc: '生命低于 30% 时，受到的所有伤害 -30%', tint: [2.0, 0.45, 0.5], stats: { hp: 25 }, source: 'srd', srcRef: 'periapt-of-wound-closure' },
  ],
  ring: [
    { id: 'ring_spell_store', title: '储法秘戒', power: 'spell_store', desc: '技能冷却 -10%，法术记忆次数 +1', tint: [0.85, 1.4, 2.3], stats: { extraCharges: 1, cdrBonus: 0.10 }, source: 'srd', srcRef: 'ring-of-spell-storing' },
    { id: 'ring_evasion',     title: '灵影之戒', power: 'evasion_crit', desc: '翻滚冷却 -25%，翻滚后 2 秒内暴击率 +20%', tint: [0.9, 1.8, 1.4], stats: { dodgeCdRed: 0.25 }, source: 'srd', srcRef: 'ring-of-evasion' },
  ],
};

// 6 套 5 件套装：每集齐 2 件和 4 件各激活一层效果
export const SET_DEFS = [
  {
    id: 'ashen_conqueror', name: '灰烬征服者',
    slots: ['helm', 'armor', 'gloves', 'boots', 'belt'],
    b2Desc: '蓄力重击伤害 +25%',
    b4Desc: '蓄力重击命中后回复 20 点耐力',
    b2Stats: { heavyDmg: 0.25 },
    b4Power: 'set_conq_4',
    source: 'original',
  },
  {
    id: 'shadow_hunter', name: '暗影猎手',
    slots: ['helm', 'armor', 'gloves', 'boots', 'amulet'],
    b2Desc: '潜行时移速 +15%',
    b4Desc: '背刺伤害 +50%',
    b2Stats: { stealthSpdMul: 0.15 },
    b4Stats: { backstabDmg: 0.50 },
    source: 'original',
  },
  {
    id: 'storm_fury', name: '风暴之怒',
    slots: ['helm', 'armor', 'gloves', 'boots', 'ring'],
    b2Desc: '雷电增伤 +20%',
    b4Desc: '连锁闪电额外多弹射 2 次',
    b2Stats: { shockDmg: 0.20 },
    b4Power: 'set_storm_4',
    source: 'original',
  },
  {
    id: 'everburn_flame', name: '永燃之焰',
    slots: ['helm', 'armor', 'gloves', 'boots', 'amulet'],
    b2Desc: '火焰增伤 +20%',
    b4Desc: '火焰攻击附加可叠加 2 层的灼热烙印',
    b2Stats: { fireDmg: 0.20 },
    b4Power: 'set_fire_4',
    source: 'original',
  },
  {
    id: 'ironwall_guard', name: '铁壁守卫',
    slots: ['helm', 'armor', 'gloves', 'boots', 'belt'],
    b2Desc: '护甲 +15%',
    b4Desc: '成功正面格挡后，下次推撞不耗耐力',
    b2Stats: { armorPct: 0.15 },
    b4Power: 'set_guard_4',
    source: 'original',
  },
  {
    id: 'hawkeye_ranger', name: '鹰眼游侠',
    slots: ['helm', 'armor', 'gloves', 'boots', 'ring'],
    b2Desc: '远程攻击间隔 -10%',
    b4Desc: '蓄力箭蓄力时间 -35%，且额外穿透 1 个目标',
    b2Stats: { rangedAtkSpd: 0.10 },
    b4Power: 'set_hawkeye_4',
    source: 'original',
  },
];

// 第 1 期移除野外随机圣坛；保留定义兼容旧模块/单测
export const SHRINE_TYPES = {
  frenzy:  { name: '狂怒圣坛', tint: [2.2, 0.7, 0.4],  rgb: [2.6, 0.85, 0.35], hex: 0xff7030, desc: '攻速暴击暴涨 18s' },
  shield:  { name: '圣盾圣坛', tint: [2.1, 1.75, 0.65], rgb: [2.4, 2.0, 0.65],  hex: 0xffd050, desc: '护体金盾免疫伤害 12s' },
  conduit: { name: '雷霆圣坛', tint: [0.65, 1.5, 2.4],  rgb: [0.65, 1.6, 2.8],  hex: 0x60c8ff, desc: '持续电击周围敌人 14s' },
  well:    { name: '生命之泉', tint: [0.6, 2.0, 0.85],  rgb: [0.55, 2.4, 0.85], hex: 0x60ff90, desc: '回满生命' },
};
