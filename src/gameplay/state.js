import { clamp } from '../core/util.js';
import { newEquipState } from '../data/items.js';

// CAMP 是局外的持久状态（基地）：仓库、带入的装备、永久的等级和已学会的技能、主线进度、基地升级、统计。
// G.gold 在局内指向 G.raidGold（本局搜到的，撤离才入库），其它时候指向 CAMP.gold。
export const CAMP = {
  version: 4,
  gold: 0,
  sealShards: 0,
  stash: [],
  equip: newEquipState(),
  lastLoadout: null,
  lvl: 1, xp: 0,
  skills: [null, { id: 'warcry', rank: 1 }, null], // 第 1 槽由武器武技决定，第 2 槽开局自带战吼统御
  learnedSkills: ['warcry'],
  skillRanks: { warcry: 1 },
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
  corpse: null,      // 跑尸遗骸（限 1 局同图有效）
  shopStock: [],     // 营地轮换黑市货架
  shopRun: -1,
};

export const G = {
  B: null,
  t: 0,
  slain: 0,
  level: 0,      // 0-indexed Rift Floor / Map difficulty
  run: 1,
  best: 1,
  phase: 'play', // 'play' | 'loading' | 'defeat' | 'over'
  phaseT: 0,
  slowmo: 0,
  hitstop: 0,
  streak: 0,
  streakT: 0,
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
  loading: null,    // { stage: 'enter'|'ready'|'fadeOut'|'manual', t, stageT, frames, progress, alpha, enterMinT, readyMinT, fadeDur, title, subtitle, hint, accent }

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
  extractNoiseAcc: 0,
  extractAmbushCd: 0,
  extractAmbushTimer: 0,
  extractAmbushDone: false,
  sealExitActive: null,
  anomaly: null,          // 中局动态裂隙异象 { x, z, name, box, t }
  nextAnomalyT: 0,
  anomalyCount: 0,
  channel: null,          // 通用读条 { kind: 'potion'|'container'|'corpse'|'safe', t, dur, target, label, noiseR, noiseAcc }
  exits: [],              // 钥匙裂隙等撤离点
  containers: [],         // 可开的容器（含警报保险箱）
  stations: [],           // 基地里的功能点（仓库、悬赏板、升级台），走近按 E
  raidLog: null,          // 本局的计数（开箱、驻守者、拾荒者、首领、钥匙撤离、背刺、深区、地标）
  result: null,           // 结算数据
  // 引导局分步软引导：0 移动 → 1 搜刮 → 2 战斗 → 3 撤离；-1 表示本次不提示（非引导局或已跳过）
  tutorialStep: -1,
  tutorialDist: 0,        // 引导局累计移动距离（米）
  tutorialLast: null,     // 上一帧英雄位置 [x, z]，用来累计移动距离
  tutorialHit: false,     // 引导局里是否已经命中过敌人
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

export function createLoadingState(opts = {}) {
  const o = opts || {};
  return {
    stage: o.stage || 'enter',
    t: +o.t || 0,
    stageT: +o.stageT || 0,
    frames: o.frames | 0,
    progress: clamp(o.progress !== undefined ? +o.progress : 0.14, 0, 1),
    alpha: clamp(o.alpha !== undefined ? +o.alpha : 1, 0, 1),
    enterMinT: o.enterMinT !== undefined ? +o.enterMinT : 0.14,
    readyMinT: o.readyMinT !== undefined ? +o.readyMinT : 0.22,
    fadeDur: o.fadeDur !== undefined ? +o.fadeDur : 0.30,
    title: o.title || '深渊突围',
    subtitle: o.subtitle !== undefined ? o.subtitle : '正在加载...',
    hint: o.hint || '',
    accent: o.accent || '#e8b04a',
  };
}

export function showLoading(opts = {}) {
  G.loading = createLoadingState(opts);
  return G.loading;
}

export function hideLoading(immediate = false) {
  if (!G.loading) return;
  if (immediate) {
    G.loading = null;
    return;
  }
  G.loading.stage = 'fadeOut';
  G.loading.stageT = 0;
  G.loading.progress = 1;
}
