// 搜打撤的数据表：基地升级、材料、可开的容器。全是纯数据，逻辑在 gameplay/camp.js 和 gameplay/containers.js。

// 基地升级：在营地花金币购买，永久生效。
// base 是 1 级的价格，每级价格乘 1.9。
export const BASE_UPGRADES = [
  { id: 'vitality', name: '生命祝福', max: 5, base: 120, per: '生命上限 +8%' },
  { id: 'might', name: '力量祝福', max: 5, base: 140, per: '攻击 +6%' },
  { id: 'haste', name: '疾行祝福', max: 3, base: 200, per: '移动速度 +3%' },
  { id: 'insight', name: '洞察祝福', max: 3, base: 160, per: '经验获取 +8%' },
  { id: 'potions', name: '药剂架', max: 2, base: 180, per: '每次出发多带 1 瓶药水' },
  { id: 'secure', name: '保险箱扩容', max: 2, base: 260, per: '保险箱 +1 格' },
  { id: 'stash', name: '仓库扩建', max: 3, base: 150, per: '仓库容量 +12 格' },
  { id: 'trader', name: '行商人脉', max: 3, base: 220, per: '卖出价格 +10%' },
];

export const upgradeCost = (def, lvl) => Math.round(def.base * Math.pow(1.9, lvl));

// 开拓者等级里程碑（Lv.1~10）：不加任何战斗白字属性，只提供搜打撤功能、构筑与后勤增益。
export const PIONEER_PERKS = [
  { lvl: 1, title: '见习开拓者', desc: '初始解锁武器武技槽与第 2 主动技能槽' },
  { lvl: 2, title: '搜刮熟练 I', desc: '开箱、搜尸、破解保险箱读条 -10%' },
  { lvl: 3, title: '第 3 技能槽', desc: '解锁第 3 主动技能槽（F/3）' },
  { lvl: 4, title: '行会投保 I', desc: '装备投保费用 -15%' },
  { lvl: 5, title: '营地扩编 I', desc: '基地仓库容量永久 +6 格' },
  { lvl: 6, title: '搜刮熟练 II', desc: '开箱、搜尸、破解保险箱读条累计 -20%' },
  { lvl: 7, title: '行会商路', desc: '基地出售战利品价格 +8%' },
  { lvl: 8, title: '行会投保 II', desc: '装备投保费用累计 -30%' },
  { lvl: 9, title: '营地扩编 II', desc: '基地仓库容量永久累计 +12 格' },
  { lvl: 10, title: '老练开拓者', desc: '撤离读条缩短 1 秒（5s→4s），搜刮读条累计 -25%' },
];

export const pioneerPerkOf = (lvl = 1) => PIONEER_PERKS.find(p => p.lvl === lvl) || PIONEER_PERKS[0];
export const lootTimeMulOf = (lvl = 1) => (lvl >= 10 ? 0.75 : (lvl >= 6 ? 0.80 : (lvl >= 2 ? 0.90 : 1.0)));
export const insuranceDiscOf = (lvl = 1) => (lvl >= 8 ? 0.70 : (lvl >= 4 ? 0.85 : 1.0));
export const pioneerStashBonusOf = (lvl = 1) => (lvl >= 9 ? 12 : (lvl >= 5 ? 6 : 0));
export const pioneerSellBonusOf = (lvl = 1) => (lvl >= 7 ? 0.08 : 0);
export const extractTimeOf = (lvl = 1) => (lvl >= 10 ? 4 : 5);

export const stashCapOf = (up, lvl = 1) => 24 + 12 * ((up && up.stash) || 0) + pioneerStashBonusOf(lvl);
export const safeCapOf = up => 2 + ((up && up.secure) || 0);
export const potionsOf = up => 3 + ((up && up.potions) || 0);
export const sellMultOf = (up, lvl = 1) => 1 + 0.1 * ((up && up.trader) || 0) + pioneerSellBonusOf(lvl);

// 材料与高价值杂物（共 52 种：原 10 种 + D&D SRD 5.1 换算 42 种）：不能穿，卖钱用，带多样占位大小形成单格收益博弈。
export const JUNK = [
  // ---- 原创基础材料与 3 种高价杂物（保留前 10 项 id/数值/占格兼容旧单测与存档） ----
  { id: 'shard',    name: '灰烬残片',   value: 12,  minFloor: 0, grid: [1, 1], category: 'material', zone: 'green', source: 'original' },
  { id: 'bone',     name: '古旧骸骨',   value: 16,  minFloor: 0, grid: [1, 1], category: 'material', zone: 'green', source: 'original' },
  { id: 'ore',      name: '黯铁矿粒',   value: 24,  minFloor: 0, grid: [1, 1], category: 'material', zone: 'green', source: 'original' },
  { id: 'talisman', name: '破损护符',   value: 42,  minFloor: 0, grid: [1, 1], category: 'material', zone: 'yellow', source: 'original' },
  { id: 'oldCoin',  name: '先王钱币',   value: 65,  minFloor: 0, grid: [1, 1], category: 'material', zone: 'yellow', source: 'original' },
  { id: 'gem',      name: '幽蓝晶石',   value: 110, minFloor: 0, grid: [1, 1], category: 'gem',      zone: 'red', source: 'original' },
  { id: 'heart',    name: '裂隙之心',   value: 180, minFloor: 0, grid: [1, 2], category: 'relic',    zone: 'red', source: 'original' },
  { id: 'watch',    name: '旧王怀表',   value: 120, minFloor: 0, grid: [1, 1], valuable: true, category: 'art',   zone: 'yellow', source: 'original' },
  { id: 'goblet',   name: '鎏金圣杯',   value: 260, minFloor: 0, grid: [1, 2], valuable: true, category: 'art',   zone: 'red', source: 'original' },
  { id: 'antique',  name: '灰烬古董匣', value: 480, minFloor: 0, grid: [2, 2], valuable: true, category: 'relic', zone: 'red', source: 'original' },

  // ---- D&D SRD 5.1 (CC-BY 4.0) 换算：外围常见器物 (14) ----
  { id: 'srd_candle',    name: '祭坛残烛',   value: 14, minFloor: 0, grid: [1, 1], category: 'gear', zone: 'green', source: 'srd', srcRef: 'candle' },
  { id: 'srd_whetstone', name: '粗磨刀石',   value: 15, minFloor: 0, grid: [1, 1], category: 'gear', zone: 'green', source: 'srd', srcRef: 'whetstone' },
  { id: 'srd_piton',     name: '岩钉',       value: 18, minFloor: 0, grid: [1, 1], category: 'gear', zone: 'green', source: 'srd', srcRef: 'piton' },
  { id: 'srd_tankard',   name: '锡制酒壶',   value: 20, minFloor: 0, grid: [1, 1], category: 'gear', zone: 'green', source: 'srd', srcRef: 'flask-or-tankard' },
  { id: 'srd_oil',       name: '圣殿灯油',   value: 22, minFloor: 0, grid: [1, 1], category: 'gear', zone: 'green', source: 'srd', srcRef: 'oil-flask' },
  { id: 'srd_parchment', name: '古旧羊皮卷', value: 24, minFloor: 0, grid: [1, 1], category: 'gear', zone: 'green', source: 'srd', srcRef: 'parchment-one-sheet' },
  { id: 'srd_wax',       name: '骑士火漆',   value: 25, minFloor: 0, grid: [1, 1], category: 'gear', zone: 'green', source: 'srd', srcRef: 'sealing-wax' },
  { id: 'srd_quiver',    name: '皮制箭袋',   value: 32, minFloor: 0, grid: [1, 2], category: 'gear', zone: 'green', source: 'srd', srcRef: 'quiver' },
  { id: 'srd_rope',      name: '麻编登山绳', value: 34, minFloor: 0, grid: [2, 2], category: 'gear', zone: 'green', source: 'srd', srcRef: 'rope-hempen-50-feet' },
  { id: 'srd_crowbar',   name: '撬锁铁棍',   value: 42, minFloor: 0, grid: [1, 3], category: 'gear', zone: 'green', source: 'srd', srcRef: 'crowbar' },
  { id: 'srd_shovel',    name: '掘墓铁锹',   value: 44, minFloor: 0, grid: [1, 3], category: 'gear', zone: 'green', source: 'srd', srcRef: 'shovel' },
  { id: 'srd_hook',      name: '飞爪铁钩',   value: 46, minFloor: 0, grid: [1, 2], category: 'gear', zone: 'green', source: 'srd', srcRef: 'grappling-hook' },
  { id: 'srd_sledge',    name: '破门大锤',   value: 48, minFloor: 0, grid: [2, 2], category: 'gear', zone: 'green', source: 'srd', srcRef: 'hammer-sledge' },
  { id: 'srd_chain',     name: '淬铁锁链',   value: 58, minFloor: 0, grid: [2, 2], category: 'gear', zone: 'green', source: 'srd', srcRef: 'chain-10-feet' },

  // ---- D&D SRD 5.1 换算：腹地高价值古董、乐器与匠具 (21) ----
  { id: 'srd_trap',      name: '锯齿捕兽夹',   value: 62,  minFloor: 0, grid: [2, 2], valuable: true, category: 'gear',  zone: 'yellow', source: 'srd', srcRef: 'hunting-trap' },
  { id: 'srd_emblem',    name: '圣堂鎏金徽',   value: 68,  minFloor: 0, grid: [1, 1], valuable: true, category: 'art',   zone: 'yellow', source: 'srd', srcRef: 'emblem' },
  { id: 'srd_lantern',   name: '铜制牛眼提灯', value: 76,  minFloor: 0, grid: [1, 2], valuable: true, category: 'gear',  zone: 'yellow', source: 'srd', srcRef: 'lantern-bullseye' },
  { id: 'srd_crystal',   name: '施法棱晶',     value: 82,  minFloor: 0, grid: [1, 1], valuable: true, category: 'gem',   zone: 'yellow', source: 'srd', srcRef: 'crystal' },
  { id: 'srd_finecloth', name: '贵族丝绸礼袍', value: 88,  minFloor: 0, grid: [2, 2], valuable: true, category: 'art',   zone: 'yellow', source: 'srd', srcRef: 'clothes-fine' },
  { id: 'srd_horn',      name: '青铜号角',     value: 92,  minFloor: 0, grid: [2, 1], valuable: true, category: 'art',   zone: 'yellow', source: 'srd', srcRef: 'horn' },
  { id: 'srd_reliquary', name: '银嵌圣骨匣',   value: 95,  minFloor: 0, grid: [1, 2], valuable: true, category: 'relic', zone: 'yellow', source: 'srd', srcRef: 'reliquary' },
  { id: 'srd_orb',       name: '占星玻璃球',   value: 108, minFloor: 0, grid: [2, 2], valuable: true, category: 'relic', zone: 'yellow', source: 'srd', srcRef: 'orb' },
  { id: 'srd_acid',      name: '炼金蚀酸瓶',   value: 108, minFloor: 0, grid: [1, 1], valuable: true, category: 'material', zone: 'yellow', source: 'srd', srcRef: 'acid-vial' },
  { id: 'srd_holywater', name: '圣殿净水瓶',   value: 112, minFloor: 0, grid: [1, 1], valuable: true, category: 'relic', zone: 'yellow', source: 'srd', srcRef: 'holy-water-flask' },
  { id: 'srd_hourglass', name: '金砂计时漏',   value: 118, minFloor: 0, grid: [1, 2], valuable: true, category: 'art',   zone: 'yellow', source: 'srd', srcRef: 'hourglass' },
  { id: 'srd_pouch',     name: '施法材料囊',   value: 122, minFloor: 0, grid: [1, 2], valuable: true, category: 'gear',  zone: 'yellow', source: 'srd', srcRef: 'component-pouch' },
  { id: 'srd_sextant',   name: '古海图六分仪', value: 126, minFloor: 0, grid: [2, 1], valuable: true, category: 'art',   zone: 'yellow', source: 'srd', srcRef: 'navigators-tools' },
  { id: 'srd_lockpicks', name: '精钢开锁器组', value: 132, minFloor: 0, grid: [2, 1], valuable: true, category: 'gear',  zone: 'yellow', source: 'srd', srcRef: 'thieves-tools' },
  { id: 'srd_jeweler',   name: '珠宝匠精雕钳', value: 135, minFloor: 0, grid: [2, 1], valuable: true, category: 'gear',  zone: 'yellow', source: 'srd', srcRef: 'jewelers-tools' },
  { id: 'srd_alchfire',  name: '炼金烈火瓶',   value: 145, minFloor: 0, grid: [1, 1], valuable: true, category: 'material', zone: 'yellow', source: 'srd', srcRef: 'alchemists-fire-flask' },
  { id: 'srd_alchkit',   name: '炼金蒸馏器',   value: 165, minFloor: 0, grid: [2, 2], valuable: true, category: 'gear',  zone: 'yellow', source: 'srd', srcRef: 'alchemists-supplies' },
  { id: 'srd_lyre',      name: '象牙竖琴',     value: 168, minFloor: 0, grid: [1, 2], valuable: true, category: 'art',   zone: 'yellow', source: 'srd', srcRef: 'lyre' },
  { id: 'srd_poisonkit', name: '黑市毒药匣',   value: 172, minFloor: 0, grid: [2, 2], valuable: true, category: 'gear',  zone: 'yellow', source: 'srd', srcRef: 'poisoners-kit' },
  { id: 'srd_loupe',     name: '水晶放大镜',   value: 188, minFloor: 0, grid: [1, 1], valuable: true, category: 'gem',   zone: 'yellow', source: 'srd', srcRef: 'magnifying-glass' },
  { id: 'srd_lute',      name: '古雅鲁特琴',   value: 210, minFloor: 0, grid: [2, 3], valuable: true, category: 'art',   zone: 'yellow', source: 'srd', srcRef: 'lute' },

  // ---- D&D SRD 5.1 换算：深区珍宝、宝石与秘宝 (7) ----
  { id: 'srd_tinker',    name: '发条精密工具匣', value: 220, minFloor: 0, grid: [2, 2], valuable: true, category: 'art',   zone: 'red', source: 'srd', srcRef: 'tinkers-tools' },
  { id: 'srd_spellbook', name: '残破奥术法典',   value: 240, minFloor: 0, grid: [1, 2], valuable: true, category: 'relic', zone: 'red', source: 'srd', srcRef: 'spellbook' },
  { id: 'srd_luckstone', name: '幸运玛瑙符石',   value: 340, minFloor: 0, grid: [1, 1], valuable: true, category: 'gem',   zone: 'red', source: 'srd', srcRef: 'stone-of-good-luck-luckstone' },
  { id: 'srd_pearl',     name: '盈能白珍珠',     value: 390, minFloor: 0, grid: [1, 1], valuable: true, category: 'gem',   zone: 'red', source: 'srd', srcRef: 'pearl-of-power' },
  { id: 'srd_spyglass',  name: '秘银单筒望远镜', value: 420, minFloor: 0, grid: [2, 1], valuable: true, category: 'art',   zone: 'red', source: 'srd', srcRef: 'spyglass' },
  { id: 'srd_elemgem',   name: '元素封印宝玉',   value: 450, minFloor: 0, grid: [1, 1], valuable: true, category: 'gem',   zone: 'red', source: 'srd', srcRef: 'elemental-gem' },
  { id: 'srd_cball',     name: '预言水晶球',     value: 580, minFloor: 0, grid: [2, 2], valuable: true, category: 'relic', zone: 'red', source: 'srd', srcRef: 'crystal-ball' },
];

export const junkRarity = value => (value >= 180 ? 'legendary' : value >= 60 ? 'rare' : value >= 22 ? 'magic' : 'common');

// 裂隙钥匙：带着它才能用钥匙裂隙撤离，用掉就没了；带回营地也能卖。
export const RIFT_KEY = { id: 'riftKey', name: '裂隙钥匙', value: 250, grid: [1, 1] };

// 首领核心：任务物品，不可出售、不可拆解、不可放进保险箱（防自杀撤离逃课）
export const BOSS_CORE = { id: 'bossCore', name: '首领核心', value: 300, noSafe: true, questItem: true, grid: [2, 2] };

// 可开的容器（含读条时长 channel，以及新增的警报保险箱 safe）；gearRarity 保持 3 项和为 1.0，套装由 setChance 独立抽取。
export const CONTAINERS = {
  crate:  { name: '补给木箱',   channel: 1.2, tint: [0.95, 0.8, 0.6],  glow: 0.10, gold: [10, 30],  junk: [1, 2], gear: 0.0,  gearRarity: [0.65, 0.35, 0.0],  setChance: 0.0,  key: 0,    consumable: 0.40, skillBook: 0 },
  bones:  { name: '封存骨匣',   channel: 1.5, tint: [1.15, 1.1, 1.0],  glow: 0.08, gold: [15, 40],  junk: [1, 3], gear: 0.25, gearRarity: [0.60, 0.35, 0.05], setChance: 0.0,  key: 0.02, consumable: 0.15, skillBook: 0 },
  coffin: { name: '殉葬宝匣',   channel: 2.0, tint: [0.8, 0.65, 1.05], glow: 0.16, gold: [30, 80],  junk: [1, 2], gear: 0.60, gearRarity: [0.40, 0.50, 0.10], setChance: 0.14, key: 0.06, consumable: 0.20, skillBook: 0.03 },
  relic:  { name: '圣物匣',     channel: 2.0, tint: [1.5, 1.25, 0.55], glow: 0.26, gold: [60, 150], junk: [1, 3], gear: 1.0,  gearRarity: [0.0,  0.60, 0.40], setChance: 0.22, key: 0.20, consumable: 0,    skillBook: 0.08 },
  safe:   { name: '警报保险箱', channel: 6.0, alarm: 40, tint: [2.0, 0.65, 0.35], glow: 0.34, gold: [200, 450], junk: [2, 3], gear: 1.0, gearRarity: [0.0, 0.0, 1.0], setChance: 0.30, bonusRares: 2, key: 0.50, consumable: 1.0, skillBook: 0.15 },
};

// 每种地标旁放什么容器。
export const POI_CONTAINERS = {
  arena: ['relic', 'coffin', 'coffin'],
  cathedral: ['relic', 'coffin', 'crate'],
  courtyard: ['bones', 'crate', 'crate'],
  graveyard: ['coffin', 'bones', 'bones'],
  ruinTower: ['coffin', 'crate', 'bones'],
  cave: ['bones', 'bones', 'crate'],
  crossroads: ['crate', 'crate'],
  sanctum: ['relic', 'crate'],
};

// 基地里的功能点：走到跟前按 E 打开哪个面板。铁砧不在这里，它一直走 G.forge。
export const CAMP_STATIONS = {
  campDepot: { tab: 'stash', name: '仓库', label: '整理装备 / 出售 / 投保', color: '#e6c07a', hex: 0xe6c07a, lI: 30 },
  campBoard: { tab: 'bounty', name: '悬赏板', label: '接取悬赏', color: '#8ff2dc', hex: 0x8ff2dc, lI: 26 },
  campAltar: { tab: 'upgrade', name: '升级台', label: '基地升级', color: '#b89cf0', hex: 0xb89cf0, lI: 26 },
};

// 悬赏：营地里接，完成自动领赏并换一张新的。单局类的目标只在成功撤离后计入。
// tiers 是三档的目标数，pay 是对应的赏金；解锁的层数越深，越容易抽到高档。
export const BOUNTY_SLOTS = 3;
export const BOUNTY_REROLL = 40;
export const BOUNTIES = [
  { id: 'slay', name: '清剿令', stat: 'guardians', tiers: [2, 4, 8], pay: [110, 220, 420], desc: n => '单局击杀 ' + n + ' 只驻守者并撤离' },
  { id: 'loot', name: '搜刮令', stat: 'boxes', tiers: [6, 12, 20], pay: [80, 180, 380], desc: n => '单局打开 ' + n + ' 个容器并撤离' },
  { id: 'salvage', name: '拾荒令', stat: 'junk', tiers: [4, 8, 14], pay: [90, 200, 400], desc: n => '单局带回 ' + n + ' 件材料或杂物' },
  { id: 'gold', name: '敛财令', stat: 'gold', tiers: [150, 400, 900], pay: [100, 220, 450], desc: n => '单局带回 ' + n + ' 金币' },
  { id: 'extract', name: '生还者', stat: 'raids', tiers: [2, 5, 10], pay: [120, 280, 560], desc: n => '成功撤离 ' + n + ' 次' },
  { id: 'boss', name: '猎首令', stat: 'boss', tiers: [1, 3, 6], pay: [260, 700, 1500], desc: n => '击杀 ' + n + ' 个首领并撤离' },
  { id: 'deep', name: '深潜令', stat: 'visitedRed', tiers: [1, 2, 4], pay: [160, 360, 720], desc: n => '进入深区并活着撤离 ' + n + ' 次' },
  { id: 'keyExit', name: '钥匙客', stat: 'keyExit', tiers: [1, 2, 4], pay: [220, 500, 1000], desc: n => '用裂隙钥匙撤离 ' + n + ' 次' },
  { id: 'backstab', name: '暗影令', stat: 'backstabs', tiers: [3, 6, 12], pay: [130, 260, 520], desc: n => '单局背刺击杀 ' + n + ' 只怪并撤离' },
  { id: 'goldLoot', name: '摸金令', stat: 'legendaryGear', tiers: [1, 2, 3], pay: [240, 520, 1100], desc: n => '带回 ' + n + ' 件暗金装备' },
];

export const BOUNTY_MAX_STATS = [];

// 投保：给带入的装备花一笔小钱，阵亡后这件东西赔回仓库。按战力的一成二算，最少 25 金；受开拓者等级折扣影响。
export const insuranceCost = (it, lvl = 1) => {
  const base = Math.max(25, Math.round(((it && it.power) || 0) * 0.12));
  return Math.max(20, Math.round(base * insuranceDiscOf(lvl)));
};

// 封印祭坛撤离奖励与营地商人配置（所有售价均高于最大卖价 sellMult=1.38 倍，杜绝倒卖刷金）
export const SEAL_SHARD_REWARD = 3;
export const SEAL_BONUS_GOLD = 120;
export const SEAL_BONUS_XP = 60;
export const SHOP_REROLL_COST = 45;

export const SHOP_SUPPLIES = [
  { id: 'potion', kind: 'consumable', cid: 'potion', qty: 1, name: '治疗药水 ×1', price: 35, desc: '读条 1.2s 回复 45% 生命' },
  { id: 'torch', kind: 'consumable', cid: 'torch', qty: 2, name: '火把 ×2', price: 36, desc: '深区照明 90s，消除摸黑惩罚' },
  { id: 'arrow', kind: 'consumable', cid: 'arrow', qty: 20, name: '箭矢 ×20', price: 32, desc: '短弓 / 重弩弹药补给' },
  { id: 'oil_fire', kind: 'consumable', cid: 'oil_fire', qty: 1, name: '烈焰涂油 ×1', price: 55, desc: '60s 附加 +25% 火伤（克木乃伊/怨灵/巨像）' },
  { id: 'oil_shock', kind: 'consumable', cid: 'oil_shock', qty: 1, name: '雷鸣涂油 ×1', price: 55, desc: '60s 附加 +25% 雷伤（克亡灵骑士）' },
  { id: 'oil_frost', kind: 'consumable', cid: 'oil_frost', qty: 1, name: '凛冬涂油 ×1', price: 55, desc: '60s 附加 +25% 冰伤+冰缓（克石魔/熔岩巨神）' },
  { id: 'riftKey', kind: 'junk', junkId: RIFT_KEY.id, qty: 1, name: '裂隙钥匙 ×1', price: 380, desc: '开启钥匙裂隙静默近道撤离（不刷拦截波）' },
];
