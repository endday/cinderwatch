import { newEquipState } from '../data/items.js';

// CAMP 是局外的持久状态（基地）：仓库、带入的装备、永久的等级和已学会的技能、主线进度、基地升级、统计。
// G.gold 在局内指向 G.raidGold（本局搜到的，撤离才入库），其它时候指向 CAMP.gold。
export const CAMP = {
  version: 4,
  gold: 0,
  stash: [],
  equip: newEquipState(),
  lastLoadout: null,
  lvl: 1, xp: 0,
  skills: [null, { id: 'warcry', rank: 1 }, null], // 第 1 槽由武器武技决定，第 2 槽开局自带战吼统御
  learnedSkills: ['warcry'],
  pendingPicks: 0,
  startFloor: 0,
  unlockedFloor: 0,
  unlockedMaps: ['ashen_edge'],
  selectedMap: 'ashen_edge',
  questIdx: 0,       // 当前主线任务索引（0..8）
  questDone: false,
  tutorialDone: false,
  up: {},
  runs: 0, extracts: 0, deaths: 0, deepest: 1,
  boardSeed: 0, boardIndex: 0,
  bounties: [],      // 悬赏板上接着的悬赏
};

export const G = {
  B: null,
  t: 0,
  slain: 0,
  level: 0,      // 0-indexed Rift Floor / Map difficulty
  run: 1,
  best: 1,
  phase: 'play', // 'play' | 'clear' | 'crumble' | 'rise' | 'defeat' | 'over'
  phaseT: 0,
  slowmo: 0,
  paused: false,
  advance: false,
  autoEquip: false, // V1.3：默认关闭自动换装，避免局内无脑变强

  // ARPG entities
  hero: null,
  mons: [],
  proj: [],
  loot: [],
  orbs: [],
  shrines: [],
  chests: [],
  corpses: [],   // 驻守者、精英、首领的可搜刮尸体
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
  nextBoard: null,  // { seed, index, kind, mapId, tutorial }

  // 搜打撤（V1.3：20 分钟单局、风暴预警、崩塌、通用读条）
  scene: 'camp',          // 'camp' 营地 | 'raid' 局内 | 'result' 结算
  mapId: 'ashen_edge',
  raidT: 0,               // 本局已经过的秒数
  raidLimit: 1200,        // V1.3 每局限时 20 分钟
  runT: 0,                // 本局从出发算起的总秒数
  raidStep: 0,
  raidMul: 1,
  raidGold: 0,            // 本局搜到的金币
  stormWarned: false,     // 18:00 风暴预警
  collapse: false,
  collapseAcc: 0,
  extracting: 0,          // 大于 0 表示正在撤离读条，剩余秒数
  extractTarget: null,    // 读条的撤离点 { kind: 'portal' | 'exit', idx }
  channel: null,          // 通用读条 { kind: 'potion'|'container'|'corpse'|'safe', t, dur, target, label, noiseR, noiseAcc }
  exits: [],              // 钥匙裂隙等撤离点
  containers: [],         // 可开的容器（含警报保险箱）
  stations: [],           // 基地里的功能点（仓库、悬赏板、升级台），走近按 E
  raidLog: null,          // 本局的计数（开箱、驻守者、拾荒者、首领、钥匙撤离、背刺、深区、地标）
  result: null,           // 结算数据
  tutorialStep: 0,        // 引导局提示进度
};

// 金币分两种，现有代码统一读写 G.gold，这里按场景重定向。
Object.defineProperty(G, 'gold', {
  get: () => (G.scene === 'raid' ? G.raidGold : CAMP.gold),
  set: v => {
    const n = Math.max(0, Math.round(+v || 0));
    if (G.scene === 'raid') G.raidGold = n;
    else CAMP.gold = n;
  },
  enumerable: true,
  configurable: true,
});
