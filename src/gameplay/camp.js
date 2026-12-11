// 营地（基地）和一局的开始、结算（V1.3：撤离价值结算经验、主线任务链、技能书学习与配置、引导局）。
import { rnd, rr, clamp } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { STORAGE, STORAGE_KEYS } from '../core/storage.js';
import { calcXpNext, calcSalvageGold, PIONEER_MAX_LVL } from '../core/formulas.js';
import {
  BASE_UPGRADES, upgradeCost, stashCapOf, safeCapOf, potionsOf, sellMultOf, RIFT_KEY,
  BOUNTIES, BOUNTY_SLOTS, BOUNTY_REROLL, BOUNTY_MAX_STATS, insuranceCost, pioneerPerkOf,
  SEAL_SHARD_REWARD, SEAL_BONUS_GOLD, SEAL_BONUS_XP, SHOP_REROLL_COST, SHOP_SUPPLIES,
} from '../data/camp.js';
import { SKILLS, LEARNABLE_SKILL_IDS, skillMaxCharges } from '../data/skills.js';
import { RARITY, CONSUMABLES, EQUIP_SLOTS, SLOT_NAME, newEquipState } from '../data/items.js';
import { RAID_MAPS, RAID_MAP_ORDER, DEFAULT_MAP_ID, getRaidMap, isMapUnlocked } from '../data/maps.js';
import { G, CAMP } from './state.js';
import { starterGear } from './hero.js';
import {
  recalcHeroStats, equipItem, salvageItem, salvageValue, addConsumableToBag,
  countBagConsumable, calcRaidLootValue, weaponClassOf, clearItemGridPos,
  rollItem, rollJunk, rollConsumable, rollSkillBook,
} from './inventory.js';
import { refillSkillCharges } from './skills.js';
import { openRiftPortal, findSpawnSpot } from './floor.js';
import { scatterContainers } from './containers.js';
import { revealFogDisc } from './fog.js';
import { surfaceY } from './physics.js';
import { checkCampQuest, checkRaidQuestOnExtract } from './quests.js';

const SLOTS = EQUIP_SLOTS;

export const CAMP_SAVE_VERSION = 4;

export function newCampState() {
  return {
    version: CAMP_SAVE_VERSION,
    gold: 0, sealShards: 0, stash: [], equip: newEquipState(),
    lastLoadout: null,
    lvl: 1, xp: 0,
    skills: [null, { id: 'warcry', rank: 1 }, null],
    learnedSkills: ['warcry'],
    skillRanks: { warcry: 1 },
    pendingPicks: 0,
    startFloor: 0, unlockedFloor: 0,
    unlockedMaps: [DEFAULT_MAP_ID],
    selectedMap: DEFAULT_MAP_ID,
    questIdx: 0, questDone: false, tutorialDone: false,
    up: {},
    runs: 0, extracts: 0, deaths: 0, deepest: 1, boardSeed: 0, boardIndex: 0, bounties: [],
    corpse: null, shopStock: [], shopRun: -1,
  };
}

const isItem = it => !!(it && typeof it === 'object' && typeof it.name === 'string' && RARITY[it.rarity] && typeof it.slot === 'string');

// 从存档恢复；低于当前大版本号的旧档自动重置，避免旧版数值成长污染当前搜打撤体验
export function loadCamp(storage = null) {
  const c = newCampState();
  const raw = STORAGE.getJSON(STORAGE_KEYS.camp, null, storage);
  const d = raw && (raw.version | 0) >= CAMP_SAVE_VERSION ? raw : null;
  if (d) {
    c.gold = Math.max(0, Math.round(+d.gold || 0));
    c.sealShards = Math.max(0, Math.round(+d.sealShards || 0));
    c.lvl = clamp(Math.round(+d.lvl || 1), 1, PIONEER_MAX_LVL);
    c.xp = Math.max(0, Math.round(+d.xp || 0));
    c.pendingPicks = 0; // V1.3 取消局内三选一
    c.unlockedFloor = clamp(Math.round(+d.unlockedFloor || 0), 0, 60);
    c.startFloor = clamp(Math.round(+d.startFloor || 0), 0, c.unlockedFloor);
    c.questIdx = clamp(Math.round(+d.questIdx || 0), 0, 20);
    c.questDone = !!d.questDone;
    c.tutorialDone = !!d.tutorialDone || (+d.extracts || 0) > 0;
    c.runs = Math.max(0, Math.round(+d.runs || 0));
    c.extracts = Math.max(0, Math.round(+d.extracts || 0));
    c.deaths = Math.max(0, Math.round(+d.deaths || 0));
    c.deepest = Math.max(1, Math.round(+d.deepest || 1));
    c.boardSeed = Math.round(+d.boardSeed || 0);
    c.boardIndex = Math.max(0, Math.round(+d.boardIndex || 0));
    c.unlockedMaps = Array.isArray(d.unlockedMaps)
      ? Array.from(new Set([DEFAULT_MAP_ID, ...d.unlockedMaps.filter(id => RAID_MAP_ORDER.includes(id))]))
      : [DEFAULT_MAP_ID];
    c.selectedMap = (d.selectedMap && RAID_MAP_ORDER.includes(d.selectedMap)) ? d.selectedMap : DEFAULT_MAP_ID;
    for (const def of BASE_UPGRADES) {
      const lv = Math.round(+((d.up && d.up[def.id]) || 0));
      if (lv > 0) c.up[def.id] = clamp(lv, 0, def.max);
    }
    c.stash = (Array.isArray(d.stash) ? d.stash : []).filter(isItem).slice(0, stashCapOf(c.up, c.lvl));
    if (d.equip && typeof d.equip === 'object') {
      for (const s of SLOTS) {
        const expected = s === 'weapon2' ? 'weapon' : s;
        c.equip[s] = isItem(d.equip[s]) && d.equip[s].slot === expected ? d.equip[s] : null;
      }
    }
    if (d.lastLoadout && typeof d.lastLoadout === 'object') {
      c.lastLoadout = {
        equip: Object.fromEntries(SLOTS.map(s => {
          const r = d.lastLoadout.equip && d.lastLoadout.equip[s];
          return [s, (r && typeof r === 'object') ? { uid: r.uid ?? null, baseId: r.baseId || null, name: r.name || '' } : null];
        })),
        skills: Array.isArray(d.lastLoadout.skills) ? d.lastLoadout.skills.slice(0, 3) : null,
      };
    }
    const learned = new Set(['warcry']);
    const ranks = { warcry: 1 };
    if (d.skillRanks && typeof d.skillRanks === 'object') {
      for (const [id, rk] of Object.entries(d.skillRanks)) {
        if (SKILLS[id] && SKILLS[id].learnable) ranks[id] = clamp(Math.round(+rk || 1), 1, 5);
      }
    }
    if (Array.isArray(d.learnedSkills)) {
      for (const id of d.learnedSkills) {
        if (SKILLS[id] && SKILLS[id].learnable) {
          learned.add(id);
          if (!ranks[id]) ranks[id] = 1;
        }
      }
    }
    if (Array.isArray(d.skills)) {
      c.skills = [0, 1, 2].map(i => {
        const s = d.skills[i];
        if (s && SKILLS[s.id] && s.rank >= 1 && s.rank <= 5) {
          if (SKILLS[s.id].learnable) {
            learned.add(s.id);
            ranks[s.id] = Math.max(ranks[s.id] || 1, Math.round(s.rank));
          }
          return { id: s.id, rank: ranks[s.id] || Math.round(s.rank) };
        }
        return i === 1 ? { id: 'warcry', rank: ranks.warcry || 1 } : null;
      });
    }
    c.learnedSkills = Array.from(learned);
    c.skillRanks = ranks;
    if (d.corpse && typeof d.corpse === 'object' && Array.isArray(d.corpse.items)) {
      const cItems = d.corpse.items.filter(isItem);
      if (cItems.length) {
        c.corpse = {
          mapId: RAID_MAP_ORDER.includes(d.corpse.mapId) ? d.corpse.mapId : DEFAULT_MAP_ID,
          x: +d.corpse.x || 0,
          z: +d.corpse.z || 0,
          items: cItems,
        };
      }
    }
    if (Array.isArray(d.shopStock)) {
      c.shopStock = d.shopStock.filter(e => e && typeof e === 'object' && e.price > 0 && (e.kind === 'skillbook' || isItem(e.item)));
      const sr = d.shopRun == null ? NaN : +d.shopRun;
      c.shopRun = Number.isFinite(sr) ? Math.round(sr) : -1;
    }
  }
  c.bounties = (Array.isArray(d && d.bounties) ? d.bounties : [])
    .filter(b => b && BOUNTIES.some(x => x.id === b.id) && b.target > 0 && b.pay > 0)
    .slice(0, BOUNTY_SLOTS);
  for (const k of Object.keys(c)) CAMP[k] = c[k];
  syncMapUnlocks();
  if (!isMapUnlocked(CAMP.selectedMap, CAMP)) CAMP.selectedMap = DEFAULT_MAP_ID;
  ensureStarterKit();
  ensureBounties();
  ensureShopStock(false);
  if (raw && !d) saveCamp(storage);
  return CAMP;
}

// ---------- 技能学习、技能书升级与槽位配置 ----------

export function learnSkill(skillId) {
  if (!SKILLS[skillId] || !SKILLS[skillId].learnable) return false;
  if (!Array.isArray(CAMP.learnedSkills)) CAMP.learnedSkills = ['warcry'];
  if (!CAMP.skillRanks || typeof CAMP.skillRanks !== 'object') CAMP.skillRanks = { warcry: 1 };
  if (!CAMP.learnedSkills.includes(skillId)) {
    CAMP.learnedSkills.push(skillId);
    CAMP.skillRanks[skillId] = 1;
    // 若第 2 或已解锁的第 3 槽为空，自动装上方便直接体验
    if (!CAMP.skills[1]) CAMP.skills[1] = { id: skillId, rank: 1 };
    else if (CAMP.lvl >= 3 && !CAMP.skills[2]) CAMP.skills[2] = { id: skillId, rank: 1 };
    saveCamp();
    return true;
  }
  const curRank = CAMP.skillRanks[skillId] || 1;
  if (curRank >= 5) return false;
  const nextRank = curRank + 1;
  CAMP.skillRanks[skillId] = nextRank;
  for (let i = 1; i <= 2; i++) {
    if (CAMP.skills[i] && CAMP.skills[i].id === skillId) CAMP.skills[i].rank = nextRank;
    if (G.hero && G.hero.skillSlots && G.hero.skillSlots[i] && G.hero.skillSlots[i].id === skillId) {
      G.hero.skillSlots[i].rank = nextRank;
    }
  }
  if (G.hero && G.scene === 'camp') refillSkillCharges(G.hero);
  saveCamp();
  return 'upgraded';
}

export function equipSkillToSlot(slotIdx, skillId) {
  if (slotIdx !== 1 && slotIdx !== 2) return false; // 第 1 槽（0）绑定武器武技
  if (slotIdx === 2 && (CAMP.lvl || 1) < 3) return false;
  if (!SKILLS[skillId] || !(CAMP.learnedSkills || []).includes(skillId)) return false;
  const rank = (CAMP.skillRanks && CAMP.skillRanks[skillId]) || 1;
  CAMP.skills[slotIdx] = { id: skillId, rank };
  if (G.hero && G.scene === 'camp') {
    G.hero.skillSlots[slotIdx] = { id: skillId, rank };
    refillSkillCharges(G.hero);
  }
  saveCamp();
  return true;
}

// ---------- 地图解锁与切换 ----------

export function syncMapUnlocks() {
  if (!Array.isArray(CAMP.unlockedMaps)) CAMP.unlockedMaps = [DEFAULT_MAP_ID];
  const newly = [];
  for (const id of RAID_MAP_ORDER) {
    if (!CAMP.unlockedMaps.includes(id) && isMapUnlocked(id, CAMP)) {
      CAMP.unlockedMaps.push(id);
      newly.push(id);
    }
  }
  return newly;
}

export function selectRaidMap(mapId) {
  if (!RAID_MAP_ORDER.includes(mapId) || !isMapUnlocked(mapId, CAMP)) return false;
  CAMP.selectedMap = mapId;
  saveCamp();
  return true;
}

// ---------- 营地黑市商人 & 一键全保 ----------

export function ensureShopStock(force = false) {
  if (!force && Array.isArray(CAMP.shopStock) && CAMP.shopStock.length >= 3 && CAMP.shopRun === (CAMP.runs || 0)) {
    return CAMP.shopStock;
  }
  const stock = [];
  const fl = clamp(Math.floor((CAMP.unlockedFloor || 0) * 1.2 + (CAMP.extracts || 0) * 0.6), 0, 12);
  for (let i = 0; i < 3; i++) {
    const r = rnd();
    const rar = (fl >= 3 && r < 0.14) ? 'legendary' : (r < 0.45 ? 'rare' : 'magic');
    const it = rollItem(fl, rar);
    const price = Math.max(90, Math.round(calcSalvageGold(it) * 2.2));
    stock.push({ kind: 'gear', item: it, price, sold: false });
  }
  const unlearned = LEARNABLE_SKILL_IDS.filter(id => !(CAMP.learnedSkills || []).includes(id));
  const skPool = unlearned.length ? unlearned : LEARNABLE_SKILL_IDS;
  const skId = skPool[Math.floor(rnd() * skPool.length)];
  const sb = rollSkillBook(skId);
  if (sb) {
    stock.push({ kind: 'skillbook', skillId: skId, item: sb, name: sb.name, price: 280, sold: false });
  }
  CAMP.shopStock = stock;
  CAMP.shopRun = CAMP.runs || 0;
  return CAMP.shopStock;
}

export function buySupply(supplyId) {
  if (G.scene !== 'camp') return false;
  const def = SHOP_SUPPLIES.find(s => s.id === supplyId);
  if (!def) return false;
  if (CAMP.gold < def.price) {
    BUS.emit('sfx', { name: 'uiDeny', gain: 0.5 });
    return false;
  }
  const cap = stashCapOf(CAMP.up, CAMP.lvl);
  if (def.kind === 'consumable') {
    const cDef = CONSUMABLES[def.cid];
    const maxStack = cDef ? cDef.stack : 5;
    let rem = def.qty || 1;
    let freeAdd = 0;
    for (const st of CAMP.stash) {
      if (st && st.slot === 'consumable' && st.cid === def.cid && (st.qty || 1) < maxStack) {
        freeAdd += maxStack - (st.qty || 1);
      }
    }
    const needSlots = rem > freeAdd ? Math.ceil((rem - freeAdd) / maxStack) : 0;
    if (CAMP.stash.length + needSlots > cap) {
      BUS.emit('sfx', { name: 'uiDeny', gain: 0.5 });
      return false;
    }
    CAMP.gold -= def.price;
    for (const st of CAMP.stash) {
      if (rem <= 0) break;
      if (st && st.slot === 'consumable' && st.cid === def.cid && (st.qty || 1) < maxStack) {
        const add = Math.min(rem, maxStack - (st.qty || 1));
        st.qty = (st.qty || 1) + add;
        if (cDef) { st.value = cDef.value * st.qty; st.power = st.value; }
        rem -= add;
      }
    }
    while (rem > 0) {
      const chunk = Math.min(rem, maxStack);
      CAMP.stash.unshift(rollConsumable(def.cid, chunk, maxStack));
      rem -= chunk;
    }
  } else if (def.kind === 'junk') {
    if (stashFree() <= 0) {
      BUS.emit('sfx', { name: 'uiDeny', gain: 0.5 });
      return false;
    }
    CAMP.gold -= def.price;
    CAMP.stash.unshift(rollJunk(def.junkId, 0));
  }
  saveCamp();
  BUS.emit('sfx', { name: 'coin', x: G.hero ? G.hero.x : 0, z: G.hero ? G.hero.z : 0, gain: 0.75, p: 0.6 });
  return true;
}

export function buyShopGear(idx) {
  if (G.scene !== 'camp') return false;
  const entry = Array.isArray(CAMP.shopStock) ? CAMP.shopStock[idx] : null;
  if (!entry || entry.sold) return false;
  if (CAMP.gold < entry.price || stashFree() <= 0) {
    BUS.emit('sfx', { name: 'uiDeny', gain: 0.5 });
    return false;
  }
  CAMP.gold -= entry.price;
  entry.sold = true;
  const item = entry.item ? { ...entry.item } : (entry.skillId ? rollSkillBook(entry.skillId) : null);
  if (item) {
    clearItemGridPos(item);
    CAMP.stash.unshift(item);
  }
  saveCamp();
  BUS.emit('sfx', { name: 'coin', x: G.hero ? G.hero.x : 0, z: G.hero ? G.hero.z : 0, gain: 0.85, p: 0.5 });
  return true;
}

export function rerollShop() {
  if (G.scene !== 'camp') return false;
  if (CAMP.gold < SHOP_REROLL_COST) {
    BUS.emit('sfx', { name: 'uiDeny', gain: 0.5 });
    return false;
  }
  CAMP.gold -= SHOP_REROLL_COST;
  ensureShopStock(true);
  saveCamp();
  BUS.emit('sfx', { name: 'uiClick', x: G.hero ? G.hero.x : 0, z: G.hero ? G.hero.z : 0, gain: 0.65 });
  return true;
}

export function insureAllCost() {
  const eq = (G.hero && G.hero.equip) || CAMP.equip;
  if (!eq) return { count: 0, cost: 0 };
  let count = 0, cost = 0;
  for (const s of SLOTS) {
    const it = eq[s];
    if (it && !it.insured) {
      count++;
      cost += insuranceCost(it, CAMP.lvl);
    }
  }
  return { count, cost };
}

export function insureAllEquipped() {
  const h = G.hero;
  if (G.scene !== 'camp' || !h || !h.equip) return { count: 0, cost: 0 };
  const info = insureAllCost();
  if (info.count <= 0 || CAMP.gold < info.cost) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    return { count: 0, cost: info.cost };
  }
  CAMP.gold -= info.cost;
  for (const s of SLOTS) {
    if (h.equip[s] && !h.equip[s].insured) h.equip[s].insured = true;
  }
  saveCamp();
  BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.8, p: 0.55 });
  return info;
}

// ---------- 开拓者永久经验（仅撤离结算发放） ----------

export function awardPioneerXp(amount) {
  const gain = Math.max(0, Math.round(amount * (1 + 0.08 * ((CAMP.up && CAMP.up.insight) || 0))));
  if (gain <= 0 || CAMP.lvl >= PIONEER_MAX_LVL) return { gain: 0, leveled: 0, unlockedPerks: [] };
  CAMP.xp += gain;
  let leveled = 0;
  const unlockedPerks = [];
  while (CAMP.lvl < PIONEER_MAX_LVL && CAMP.xp >= calcXpNext(CAMP.lvl)) {
    CAMP.xp -= calcXpNext(CAMP.lvl);
    CAMP.lvl++;
    leveled++;
    unlockedPerks.push(pioneerPerkOf(CAMP.lvl));
  }
  if (CAMP.lvl >= PIONEER_MAX_LVL) CAMP.xp = 0;
  if (G.hero) {
    G.hero.lvl = CAMP.lvl;
    G.hero.xp = CAMP.xp;
    G.hero.xpNext = calcXpNext(CAMP.lvl);
    recalcHeroStats(G.hero, false);
  }
  return { gain, leveled, unlockedPerks };
}

// ---------- 悬赏 ----------

export function drawBounty() {
  const def = BOUNTIES[Math.floor(rnd() * BOUNTIES.length)];
  const maxTier = Math.min(2, Math.floor((CAMP.unlockedFloor | 0) / 2));
  const tier = Math.max(0, Math.min(2, maxTier - (rnd() < 0.35 ? 1 : 0)));
  return { id: def.id, tier, target: def.tiers[tier], pay: def.pay[tier], prog: 0 };
}

export const bountyDef = b => BOUNTIES.find(x => x.id === (b && b.id)) || BOUNTIES[0];
export const bountyDesc = b => bountyDef(b).desc(b.target);

export function ensureBounties() {
  if (!Array.isArray(CAMP.bounties)) CAMP.bounties = [];
  const seen = new Set(CAMP.bounties.map(b => b.id));
  let guard = 0;
  while (CAMP.bounties.length < BOUNTY_SLOTS && guard++ < 50) {
    const b = drawBounty();
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    CAMP.bounties.push(b);
  }
  return CAMP.bounties;
}

export function rerollBounties() {
  if (CAMP.gold < BOUNTY_REROLL) {
    BUS.emit('sfx', { name: 'uiDeny', gain: 0.5 });
    return false;
  }
  CAMP.gold -= BOUNTY_REROLL;
  CAMP.bounties = [];
  ensureBounties();
  saveCamp();
  return true;
}

export function applyBounties(log) {
  const done = [];
  for (let i = 0; i < CAMP.bounties.length; i++) {
    const b = CAMP.bounties[i], def = bountyDef(b);
    const amount = Math.max(0, +log[def.stat] || 0);
    b.prog = BOUNTY_MAX_STATS.includes(def.stat) ? Math.max(b.prog, Math.min(amount, b.target)) : Math.min(b.target, b.prog + amount);
    if (b.prog >= b.target) {
      CAMP.gold += b.pay;
      done.push({ name: def.name, pay: b.pay });
      const taken = new Set(CAMP.bounties.filter((x, j) => j !== i).map(x => x.id));
      let fresh = drawBounty();
      for (let tries = 0; taken.has(fresh.id) && tries < 20; tries++) fresh = drawBounty();
      CAMP.bounties[i] = fresh;
    }
  }
  saveCamp();
  return done;
}

// ---------- 投保 ----------

export function insureEquipped(slot) {
  const h = G.hero;
  const it = h && h.equip ? h.equip[slot] : null;
  if (G.scene !== 'camp' || !it) return false;
  if (it.insured) return false;
  const cost = insuranceCost(it, CAMP.lvl);
  if (CAMP.gold < cost) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    return false;
  }
  CAMP.gold -= cost;
  it.insured = true;
  saveCamp();
  BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.7, p: 0.5 });
  return true;
}

export function saveCamp(storage = null) {
  return STORAGE.setJSON(STORAGE_KEYS.camp, CAMP, storage);
}

export function resetCamp(storage = null) {
  Object.assign(CAMP, newCampState());
  ensureStarterKit();
  ensureBounties();
  return saveCamp(storage);
}

export function ensureStarterKit() {
  if (CAMP.equip.weapon && CAMP.equip.shield) return;
  const st = starterGear();
  if (!CAMP.equip.weapon) CAMP.equip.weapon = st.weapon;
  if (!CAMP.equip.shield) CAMP.equip.shield = st.shield;
}

export const stashFree = () => stashCapOf(CAMP.up, CAMP.lvl) - CAMP.stash.length;

export function campStore(it) {
  if (!it) return false;
  clearItemGridPos(it);
  // 技能书带回营地直接学会（已学过的放仓库卖钱）
  if (it.slot === 'skillbook' && it.skillId && learnSkill(it.skillId)) {
    return true;
  }
  if (stashFree() > 0) {
    CAMP.stash.unshift(it);
    return true;
  }
  if (!it.questItem) {
    CAMP.gold += Math.round(calcSalvageGold(it) * sellMultOf(CAMP.up, CAMP.lvl));
  }
  return false;
}

export function syncHeroFromCamp(h, inCamp) {
  h.lvl = CAMP.lvl;
  h.xp = CAMP.xp;
  h.xpNext = calcXpNext(h.lvl);
  h.skillSlots = [
    null,
    CAMP.skills[1] ? { id: CAMP.skills[1].id, rank: (CAMP.skillRanks && CAMP.skillRanks[CAMP.skills[1].id]) || CAMP.skills[1].rank || 1 } : { id: 'warcry', rank: (CAMP.skillRanks && CAMP.skillRanks.warcry) || 1 },
    (CAMP.lvl >= 3 && CAMP.skills[2]) ? { id: CAMP.skills[2].id, rank: (CAMP.skillRanks && CAMP.skillRanks[CAMP.skills[2].id]) || CAMP.skills[2].rank || 1 } : null,
  ];
  h.skillCds = [0, 0, 0];
  h.pendingPicks = 0;
  h.skillChoice = null;
  if (inCamp && CAMP.equip) {
    for (const s of SLOTS) {
      if (!(s in CAMP.equip)) CAMP.equip[s] = null;
      if (CAMP.equip[s] && '_charges' in CAMP.equip[s]) delete CAMP.equip[s]._charges;
    }
  }
  h.equip = CAMP.equip;
  h.bag = inCamp ? CAMP.stash : [];
  h.safe = new Array(safeCapOf(CAMP.up)).fill(null);
  h.potions = Math.min(h.maxPotions || 5, potionsOf(CAMP.up));
  recalcHeroStats(h, true);
  refillSkillCharges(h);

  // 进局出发时补齐基础随身补给（药水、火把；主手或副手拿弓弩自带 40 支箭）
  if (!inCamp) {
    // 优先从仓库带消耗品，不够则保底发基础火把和箭矢方便开荒
    for (let i = CAMP.stash.length - 1; i >= 0; i--) {
      const it = CAMP.stash[i];
      if (it && it.slot === 'consumable') {
        const orig = it.qty || 1;
        const rem = addConsumableToBag(h, it.cid, orig);
        if (rem <= 0) {
          CAMP.stash.splice(i, 1);
        } else if (rem < orig) {
          const def = CONSUMABLES[it.cid];
          it.qty = rem;
          if (def) { it.value = def.value * rem; it.power = it.value; }
        }
      }
    }
    if (countBagConsumable(h, 'torch') < 2) addConsumableToBag(h, 'torch', 2 - countBagConsumable(h, 'torch'));
    const hasBowEquipped = weaponClassOf(h.equip.weapon) === 'bow' || (h.equip.weapon2 && weaponClassOf(h.equip.weapon2) === 'bow');
    if (hasBowEquipped && countBagConsumable(h, 'arrow') < 40) {
      addConsumableToBag(h, 'arrow', 40 - countBagConsumable(h, 'arrow'));
    }
  }
}

export function syncHeroToCamp(h) {
  if (!h) return;
  CAMP.lvl = h.lvl;
  CAMP.xp = h.xp;
  CAMP.skills = [
    null,
    h.skillSlots && h.skillSlots[1] ? { id: h.skillSlots[1].id, rank: h.skillSlots[1].rank } : CAMP.skills[1],
    h.skillSlots && h.skillSlots[2] ? { id: h.skillSlots[2].id, rank: h.skillSlots[2].rank } : CAMP.skills[2],
  ];
  CAMP.pendingPicks = 0;
}

function enterCampMode() {
  syncHeroFromCamp(G.hero, true);
  G.scene = 'camp';
  G.level = 0;
  G.slain = 0;
  G.raidGold = 0;
  G.runT = 0;
  G.raidT = 0;
  G.raidStep = 0;
  G.raidMul = 1;
  G.hitstop = 0;
  G.streak = 0;
  G.streakT = 0;
  G.stormWarned = false;
  G.collapse = false;
  G.extracting = 0;
  G.extractTarget = null;
  G.extractNoiseAcc = 0;
  G.extractAmbushCd = 0;
  G.extractAmbushTimer = 0;
  G.extractAmbushDone = false;
  G.sealExitActive = null;
  G.anomaly = null;
  G.nextAnomalyT = 0;
  G.anomalyCount = 0;
  G.channel = null;
  G.result = null;
  G.raidLog = null;
  resetTutorial(false);
  if (!CAMP.boardSeed) CAMP.boardSeed = G.B.seed;
  syncMapUnlocks();
  ensureShopStock(false);
  saveCamp();
  BUS.emit('ui:closeModals');
  if (CAMP.runs === 0 && CAMP.extracts === 0 && CAMP.deaths === 0) {
    BUS.emit('ui:banner', { title: '灰烬营地 · 走近建筑即可交互，北面出发门进入灰烬边陲', dur: 5, danger: false });
  }
}

// ── 引导局分步软引导 ──────────────────────────────────────────────
// 只在引导局（B.lay.tutorial）里出现，不锁屏、不强制，可以跳过。
// G.tutorialStep：0 移动 → 1 搜刮 → 2 战斗 → 3 撤离；-1 表示本次不提示。
// 每帧由 HUD（drawTutorialHint）调用 updateTutorial() 推进：做了当前步骤就往后走，
// 已经做了后面的事（比如先开了箱）会一口气跳到还没做的那一步。
const TUTORIAL_MOVE_DIST = 5;
const TUTORIAL_DONE_TXT = ['移动', '开箱搜刮', '战斗'];

export function resetTutorial(active) {
  G.tutorialStep = active ? 0 : -1;
  G.tutorialDist = 0;
  G.tutorialLast = null;
  G.tutorialHit = false;
}

export function tutorialActive() {
  return G.tutorialStep >= 0 && G.scene === 'raid' && G.phase === 'play'
    && !!(G.B && G.B.lay && G.B.lay.tutorial);
}

export function skipTutorial() {
  G.tutorialStep = -1;
}

export function updateTutorial() {
  if (!tutorialActive() || G.paused) return;
  const h = G.hero;
  if (!h || h.dead) return;
  if (G.tutorialLast) G.tutorialDist += Math.hypot(h.x - G.tutorialLast[0], h.z - G.tutorialLast[1]);
  G.tutorialLast = [h.x, h.z];
  if (!G.tutorialHit && G.floaters) {
    for (const f of G.floaters) {
      if (f && f.isDmg && !f.isHero) { G.tutorialHit = true; break; }
    }
  }
  const done = [
    G.tutorialDist >= TUTORIAL_MOVE_DIST,
    !!((G.raidLog && G.raidLog.boxes > 0) || G.containers.some(c => c && c.opened)),
    G.tutorialHit || G.slain > 0,
  ];
  let s = G.tutorialStep;
  while (s < 3 && done[s]) s++;
  if (s !== G.tutorialStep) {
    G.tutorialStep = s;
    BUS.emit('ui:banner', {
      title: s >= 3 ? '✦ 最后一步：活着撤离' : ('✓ 已完成：' + TUTORIAL_DONE_TXT[s - 1]),
      dur: 1.6,
      danger: false,
    });
  }
}

function startRaidFloor(B) {
  const first = G.runT === 0;
  if (first) {
    syncHeroFromCamp(G.hero, false);
    G.slain = 0;
    G.raidGold = 0;
    G.hitstop = 0;
    G.streak = 0;
    G.streakT = 0;
    G.raidLog = { boxes: 0, scavengers: 0, guardians: 0, boss: 0, keyExit: 0, backstabs: 0, visitedRed: 0, pois: 0 };
  }
  G.raidLimit = 1200;
  G.raidT = 0;
  G.raidStep = 0;
  G.raidMul = 1;
  G.stormWarned = false;
  G.collapse = false;
  G.collapseAcc = 0;
  G.extracting = 0;
  G.extractTarget = null;
  G.extractNoiseAcc = 0;
  G.extractAmbushCd = 0;
  G.extractAmbushTimer = 0;
  G.extractAmbushDone = false;
  G.sealExitActive = null;
  G.anomaly = null;
  G.anomalyCount = 0;
  G.nextAnomalyT = (B && B.kind === 'raid_fixed' && !(B.lay && B.lay.tutorial)) ? (105 + Math.floor(rnd() * 45)) : 0;
  G.channel = null;
  BUS.emit('ui:closeModals');
  const isTut = !!(B && B.lay && B.lay.tutorial);
  resetTutorial(isTut);
  const mapName = (B && B.mapDef && B.mapDef.name) || (G.mapId === 'turbulence' ? '裂隙乱流' : '灰烬边陲');
  const title = isTut
    ? '引导局 · 开一个箱子，沿路前往北境堡垒回响之门撤离'
    : '进入' + mapName + ' · 限时 20 分钟 · 带着战利品活着撤离';
  BUS.emit('ui:banner', { title, dur: 4.0, danger: false });
}

function spawnPlayerCorpseIfMatching(B) {
  if (!CAMP.corpse || !Array.isArray(CAMP.corpse.items) || !CAMP.corpse.items.length) return;
  const curMapId = (B && B.mapId) || G.mapId || DEFAULT_MAP_ID;
  if (CAMP.corpse.mapId !== curMapId) {
    CAMP.corpse = null;
    saveCamp();
    return;
  }
  const [cx, cz] = findSpawnSpot(B, CAMP.corpse.x || 0, CAMP.corpse.z || 0, 2.0);
  const cy = surfaceY(B, cx, cz);
  G.corpses.push({
    x: cx, y: cy, z: cz,
    role: 'playerCorpse',
    name: '先遣遗骸 (' + CAMP.corpse.items.length + '件)',
    channel: 1.5,
    looted: false,
    playerItems: CAMP.corpse.items.map(x => ({ ...x })),
    lI: 34,
    lCol: 0x7ef2ff,
    lx: cx, ly: cy + 0.8, lz: cz, lseed: 2.7,
  });
}

export function onFloorReady(B) {
  if (B.kind === 'camp' || G.scene !== 'raid') {
    enterCampMode();
    return;
  }
  G.exits.length = 0;
  if (B.kind === 'raid_fixed' && B.mapDef) {
    // 回响之门在北境堡垒门洞前（离深区最远、无条件撤离）
    const ge = B.mapDef.gateExit || { x: B.gate.x, z: B.gate.z + 3.4 };
    openRiftPortal(ge.x, ge.z, true);
    // 激活 2 个钥匙裂隙（腹地外侧靠近深区）
    for (const ke of (B.lay && B.lay.activeKeyExits) || []) {
      const [x, z] = findSpawnSpot(B, ke.x, ke.z, 2.5);
      G.exits.push({
        x, y: surfaceY(B, x, z), z, kind: 'key', need: 'key', name: ke.name || '钥匙裂隙', alive: true,
        lI: 26, lCol: 0x5cf0a0, lx: x, ly: 0, lz: z, lseed: rnd() * 9,
      });
    }
    // 激活 1 个封印祭坛（免费守点撤离，奖励封印碎片）
    if (B.lay && B.lay.activeSealExit) {
      const se = B.lay.activeSealExit;
      const [sx, sz] = findSpawnSpot(B, se.x, se.z, 2.5);
      G.exits.push({
        x: sx, y: surfaceY(B, sx, sz), z: sz,
        kind: 'seal', need: null, name: se.name || '封印祭坛', alive: true,
        active: false, holdR: 8.0, holdDur: 16, holdT: 0, waveStage: 0, noiseAcc: 0, inRing: false,
        lI: 32, lCol: 0xffb84d, lx: sx, ly: 0, lz: sz, lseed: rnd() * 9,
      });
    }
    const hx = G.hero ? G.hero.x : B.gate.x;
    const hz = G.hero ? G.hero.z : B.gate.z;
    scatterContainers(B, hx, hz);
    spawnPlayerCorpseIfMatching(B);
    startRaidFloor(B);
    return;
  }

  // 兼容随机图模式（裂隙乱流 / 旧单测）
  const gx = B.gate.x, gz = B.gate.z;
  openRiftPortal(gx, gz + 3.4, true);
  scatterContainers(B, gx, gz);
  const far = (B.pois || [])
    .filter(p => p.type !== 'keep')
    .map(p => ({ p, d: Math.hypot(p.x - gx, p.z - gz) }))
    .sort((a, b) => b.d - a.d)
    .slice(0, 2);
  for (const f of far) {
    const away = Math.hypot(f.p.x - gx, f.p.z - gz) || 1;
    const d = f.p.clearR + 3;
    const [x, z] = findSpawnSpot(B, f.p.x - (f.p.x - gx) / away * d, f.p.z - (f.p.z - gz) / away * d, 2.5);
    G.exits.push({
      x, y: surfaceY(B, x, z), z, kind: 'key', need: 'key', name: '钥匙裂隙', alive: true,
      lI: 26, lCol: 0x5cf0a0, lx: x, ly: 0, lz: z, lseed: rnd() * 9,
    });
  }
  if (B.pois && B.pois.length >= 4) {
    const midPoi = (B.pois || [])
      .filter(p => p.type !== 'keep')
      .map(p => ({ p, d: Math.hypot(p.x - gx, p.z - gz) }))
      .sort((a, b) => b.d - a.d)[2];
    if (midPoi) {
      const [sx, sz] = findSpawnSpot(B, midPoi.p.x + 3.5, midPoi.p.z + 3.5, 2.5);
      G.exits.push({
        x: sx, y: surfaceY(B, sx, sz), z: sz,
        kind: 'seal', need: null, name: '封印祭坛', alive: true,
        active: false, holdR: 8.0, holdDur: 16, holdT: 0, waveStage: 0, noiseAcc: 0, inRing: false,
        lI: 32, lCol: 0xffb84d, lx: sx, ly: 0, lz: sz, lseed: rnd() * 9,
      });
    }
  }
  spawnPlayerCorpseIfMatching(B);
  startRaidFloor(B);
}

export function onBossDefeated(e) {
  if (G.scene !== 'raid') return;
  if (G.raidLog) G.raidLog.boss = (G.raidLog.boss || 0) + 1;
  const x = e && e.x !== undefined ? e.x : 0, z = e && e.z !== undefined ? e.z : 0;
  revealFogDisc(x, z, 6.0, false, true);
  BUS.emit('sfx', { name: 'horn', x, z, gain: 0.95 });
  BUS.emit('ui:banner', { title: '驻区首领已倒下！搜刮遗骸带走首领核心并撤离！', dur: 3.8, danger: false });
}

export function onGearEnhanced() {
  if (G.scene === 'camp') {
    checkCampQuest('enhance', campStore, learnSkill, saveCamp);
  }
}

export function settleRaid(kind, opts = {}) {
  const h = G.hero;
  const bag = h && h.bag ? h.bag.slice() : [];
  const safe = h && h.safe ? h.safe.filter(Boolean) : [];
  const gear = h && h.equip ? SLOTS.map(s => h.equip[s]).filter(Boolean) : [];
  const raidValue = calcRaidLootValue(h);
  const report = {
    kind,
    floor: G.level + 1,
    time: Math.round(G.runT),
    kills: Math.max(0, G.slain),
    lvl: CAMP.lvl,
    xpGain: 0,
    leveled: 0,
    unlockedPerks: [],
    unlockedMaps: [],
    raidValue,
    gold: 0,
    goldLost: 0,
    viaSeal: !!opts.viaSeal,
    sealGold: 0,
    sealShards: 0,
    sealXp: 0,
    greedBonusPct: 0,
    grade: 'C',
    hasCorpse: false,
    kept: [],
    lost: [],
    safe,
    bounties: [],
    questDone: null,
    insured: [],
  };
  CAMP.runs++;
  const L = G.raidLog || {};
  if (kind === 'extract') {
    CAMP.corpse = null;
    // 先判定主线任务（需要读取当前包里的稀有装备/首领核心）
    report.questDone = checkRaidQuestOnExtract(L, h, campStore, learnSkill);

    for (const it of bag) campStore(it);
    for (const it of safe) campStore(it);
    const sealGold = opts.viaSeal ? SEAL_BONUS_GOLD : 0;
    const sealShards = opts.viaSeal ? SEAL_SHARD_REWARD : 0;
    const sealXp = opts.viaSeal ? SEAL_BONUS_XP : 0;
    CAMP.gold += G.raidGold + sealGold;
    CAMP.sealShards = (CAMP.sealShards || 0) + sealShards;
    report.gold = G.raidGold + sealGold;
    report.sealGold = sealGold;
    report.sealShards = sealShards;
    report.sealXp = sealXp;

    const rarOrder = { common: 0, magic: 1, rare: 2, set: 3, legendary: 4 };
    report.kept = bag.concat(safe).sort((a, b) => {
      const ra = a.questItem ? 5 : (rarOrder[a.rarity] ?? 0);
      const rb = b.questItem ? 5 : (rarOrder[b.rarity] ?? 0);
      return ra - rb || (a.power || 0) - (b.power || 0);
    });
    CAMP.extracts++;
    CAMP.tutorialDone = true;
    CAMP.deepest = Math.max(CAMP.deepest, G.level + 1);
    CAMP.unlockedFloor = Math.max(CAMP.unlockedFloor, G.level + 1);

    // V1.3 4.3：撤离结算经验 + 满载胆识加成 + 封印守点奖励
    const valCap = G.level === 0 ? 200 : (G.level === 1 ? 350 : 500);
    const greedMul = raidValue >= 1200 ? 1.30 : (raidValue >= 650 ? 1.15 : 1.0);
    report.greedBonusPct = Math.round((greedMul - 1) * 100);
    const baseXp = 30 + Math.min(valCap, Math.round(raidValue * 0.10)) + (report.questDone ? 50 : 0);
    const rawXp = Math.round(baseXp * greedMul) + sealXp;
    const xpRes = awardPioneerXp(rawXp);
    report.xpGain = xpRes.gain;
    report.leveled = xpRes.leveled;
    report.unlockedPerks = xpRes.unlockedPerks || [];
    report.lvl = CAMP.lvl;

    const score = raidValue + (L.boss ? 500 : 0) + (opts.viaSeal ? 250 : 0) + (L.backstabs || 0) * 40 + (L.guardians || 0) * 45;
    report.grade = score >= 1200 ? 'S' : (score >= 650 ? 'A' : (score >= 280 ? 'B' : 'C'));

    const allBrought = bag.concat(safe);
    report.bounties = applyBounties({
      kills: Math.max(0, G.slain),
      guardians: L.guardians || 0,
      backstabs: L.backstabs || 0,
      visitedRed: L.visitedRed || 0,
      boxes: L.boxes || 0,
      boss: L.boss || 0,
      keyExit: L.keyExit || 0,
      floor: G.level + 1,
      gold: G.raidGold,
      raids: 1,
      junk: allBrought.filter(it => it.slot === 'junk').length,
      legendaryGear: allBrought.filter(it => it.rarity === 'legendary' && it.slot !== 'quest').length,
    });
    report.unlockedMaps = syncMapUnlocks();
    BUS.emit('sfx', { name: 'extractDone', gain: 0.95, p: 1 });
  } else {
    const insured = gear.filter(it => it.insured);
    const lostGear = gear.filter(it => !it.insured);
    report.lost = lostGear.concat(bag);
    for (const it of insured) { it.insured = false; campStore(it); }
    report.insured = insured;
    report.goldLost = G.raidGold;
    for (const it of safe) campStore(it);
    CAMP.deaths++;
    CAMP.equip = newEquipState();
    for (const it of lostGear) {
      it.insured = false;
      if ('_charges' in it) delete it._charges;
    }
    CAMP.corpse = lostGear.length
      ? { mapId: G.mapId || DEFAULT_MAP_ID, x: h ? h.x : 0, z: h ? h.z : 0, items: lostGear.map(x => ({ ...x })) }
      : null;
    report.hasCorpse = !!(CAMP.corpse && CAMP.corpse.items.length);
  }
  for (const it of gear.concat(bag, safe)) {
    if (!it) continue;
    it.insured = false;
    if ('_charges' in it) delete it._charges;
  }
  syncHeroToCamp(h);
  ensureStarterKit();
  ensureShopStock(true);
  CAMP.startFloor = clamp(CAMP.startFloor, 0, CAMP.unlockedFloor);
  saveCamp();
  G.extracting = 0;
  G.extractTarget = null;
  G.extractNoiseAcc = 0;
  G.extractAmbushTimer = 0;
  G.sealExitActive = null;
  G.channel = null;
  resetTutorial(false);
  G.scene = 'result';
  G.result = report;
  BUS.emit('ui:closeModals');
  BUS.emit('game:setPhase', 'over');
  return report;
}

export function departRaid() {
  if (G.scene !== 'camp' || G.phase !== 'play' || !G.hero) return false;
  ensureStarterKit();
  CAMP.lastLoadout = {
    equip: Object.fromEntries(SLOTS.map(s => {
      const it = CAMP.equip[s];
      return [s, it ? { uid: it.uid ?? null, baseId: it.baseId || null, name: it.name || '' } : null];
    })),
    skills: Array.isArray(CAMP.skills) ? CAMP.skills.map(s => (s ? { id: s.id, rank: s.rank } : null)) : null,
  };
  CAMP.runs++;
  const selId = isMapUnlocked(CAMP.selectedMap, CAMP) ? CAMP.selectedMap : DEFAULT_MAP_ID;
  CAMP.selectedMap = selId;
  CAMP.startFloor = clamp(CAMP.startFloor | 0, 0, CAMP.unlockedFloor | 0);
  saveCamp();
  G.mapId = selId;
  G.runT = 0;
  G.hero = null;
  if (selId === 'turbulence') {
    G.level = Math.max(2, CAMP.startFloor);
    const turbBiomeIdx = (CAMP.runs % 2 === 0) ? 1 : 2;
    G.nextBoard = {
      seed: G.boardSeed++,
      index: turbBiomeIdx,
      kind: 'raid',
      mapOpts: null,
    };
  } else {
    const md = getRaidMap(selId);
    G.level = md.tierLevel !== undefined ? Math.max(md.tierLevel, CAMP.startFloor) : CAMP.startFloor;
    G.nextBoard = {
      seed: G.boardSeed++,
      index: md.biomeIndex || 0,
      kind: 'raid_fixed',
      mapOpts: { mapId: md.id, tutorial: md.id === 'ashen_edge' && !CAMP.tutorialDone },
    };
  }
  G.scene = 'raid';
  BUS.emit('ui:closeModals');
  BUS.emit('game:setPhase', 'loading');
  return true;
}

export function returnToCamp() {
  if (G.scene !== 'result') return false;
  G.scene = 'camp';
  G.level = 0;
  G.hero = null;
  G.result = null;
  G.nextBoard = { seed: CAMP.boardSeed, index: 0, kind: 'camp' };
  BUS.emit('ui:closeModals');
  BUS.emit('game:setPhase', 'loading');
  return true;
}

export function equipFromStash(idx) {
  const h = G.hero, it = h && h.bag ? h.bag[idx] : null;
  if (G.scene !== 'camp' || !it) return false;
  if (it.slot === 'skillbook' && it.skillId) {
    const res = learnSkill(it.skillId);
    if (res) {
      h.bag.splice(idx, 1);
      const rk = (CAMP.skillRanks && CAMP.skillRanks[it.skillId]) || 1;
      const msg = res === 'upgraded'
        ? ('技能升级：' + SKILLS[it.skillId].name + ' Lv.' + rk)
        : ('学会技能：' + SKILLS[it.skillId].name);
      BUS.emit('ui:banner', { title: msg, dur: 2.2, danger: false });
      return true;
    }
    return false;
  }
  if (it.slot === 'junk' || it.slot === 'consumable' || it.slot === 'quest') return false;
  equipItem(it, idx);
  return true;
}

export function unequipToStash(slot) {
  const h = G.hero;
  const it = h && h.equip ? h.equip[slot] : null;
  if (G.scene !== 'camp' || !it) return false;
  if (stashFree() <= 0) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    return false;
  }
  h.equip[slot] = null;
  if ('_charges' in it) delete it._charges;
  CAMP.stash.unshift(it);
  recalcHeroStats(h, false);
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.5 });
  return true;
}

export function sellFromStash(idx) {
  if (G.scene !== 'camp') return false;
  return salvageItem(idx);
}

// 一键卖出仓库中的所有非任务杂物（绝不触碰裂隙钥匙与首领核心）
export function sellAllJunkInStash() {
  if (G.scene !== 'camp') return { count: 0, gold: 0 };
  let count = 0;
  let gold = 0;
  for (let i = CAMP.stash.length - 1; i >= 0; i--) {
    const it = CAMP.stash[i];
    if (!it || it.slot !== 'junk' || it.questItem || it.noSafe || it.junk === RIFT_KEY.id) continue;
    const val = salvageValue(it);
    gold += val;
    count++;
    CAMP.stash.splice(i, 1);
  }
  if (count > 0) {
    CAMP.gold += gold;
    saveCamp();
    const h = G.hero;
    BUS.emit('sfx', { name: 'coin', x: h ? h.x : 0, z: h ? h.z : 0, gain: 0.85, p: 0.55 });
  }
  return { count, gold };
}

// 一键从仓库复原上一次出发时的 10 槽配装与技能配置
export function restoreLastLoadout() {
  if (G.scene !== 'camp' || !G.hero || !CAMP.lastLoadout) return { restored: 0, missing: [] };
  const savedEquip = CAMP.lastLoadout.equip || {};
  const matchRef = (it, ref) => {
    if (!it || !ref) return false;
    if (ref.uid != null && it.uid != null) return it.uid === ref.uid;
    return it.name === ref.name && (!ref.baseId || it.baseId === ref.baseId);
  };
  let restored = 0;
  const missing = [];
  for (const s of SLOTS) {
    const ref = savedEquip[s];
    if (!ref) continue;
    if (matchRef(CAMP.equip[s], ref)) continue;
    const alt = s === 'weapon' ? 'weapon2' : (s === 'weapon2' ? 'weapon' : null);
    if (alt && matchRef(CAMP.equip[alt], ref)) {
      const tmp = CAMP.equip[s] || null;
      CAMP.equip[s] = CAMP.equip[alt];
      CAMP.equip[alt] = tmp;
      restored++;
      continue;
    }
    const idx = CAMP.stash.findIndex(it => matchRef(it, ref));
    if (idx >= 0) {
      const found = CAMP.stash.splice(idx, 1)[0];
      const old = CAMP.equip[s];
      if (old) CAMP.stash.push(old);
      CAMP.equip[s] = found;
      restored++;
    } else {
      missing.push({ slot: s, name: ref.name, slotLabel: SLOT_NAME[s] || s });
    }
  }
  if (Array.isArray(CAMP.lastLoadout.skills)) {
    for (const i of [1, 2]) {
      const sk = CAMP.lastLoadout.skills[i];
      if (sk && SKILLS[sk.id] && (CAMP.learnedSkills || []).includes(sk.id)) {
        if (i === 1 || (CAMP.lvl || 1) >= 3) {
          CAMP.skills[i] = { id: sk.id, rank: sk.rank || 1 };
          if (G.hero.skillSlots) G.hero.skillSlots[i] = { id: sk.id, rank: sk.rank || 1 };
        }
      }
    }
  }
  G.hero.equip = CAMP.equip;
  recalcHeroStats(G.hero, false);
  refillSkillCharges(G.hero);
  saveCamp();
  if (restored > 0) {
    BUS.emit('sfx', { name: 'buildDone', x: G.hero.x, z: G.hero.z, gain: 0.8, p: 0.45 });
  }
  return { restored, missing };
}

export function buyUpgrade(id) {
  const def = BASE_UPGRADES.find(u => u.id === id);
  if (!def) return false;
  const lvl = CAMP.up[id] || 0;
  if (lvl >= def.max) return false;
  const cost = upgradeCost(def, lvl);
  if (CAMP.gold < cost) {
    BUS.emit('sfx', { name: 'uiDeny', gain: 0.5 });
    return false;
  }
  CAMP.gold -= cost;
  CAMP.up[id] = lvl + 1;
  saveCamp();
  const h = G.hero;
  if (h && G.scene === 'camp') recalcHeroStats(h, false);
  BUS.emit('sfx', { name: 'buildDone', x: h ? h.x : 0, z: h ? h.z : 0, gain: 0.8, p: 0.5 });
  return true;
}

export function setStartFloor(n) {
  CAMP.startFloor = clamp(Math.round(n), 0, Math.max(0, CAMP.unlockedFloor | 0));
}

export function onHeroDied() {
  if (G.scene === 'raid') settleRaid('death');
  else BUS.emit('game:setPhase', 'defeat');
}
