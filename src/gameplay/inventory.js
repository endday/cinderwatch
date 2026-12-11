import { rnd, rr, clamp } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { calcSalvageGold, calcItemPower, calcGambleCost, calcEnhanceCost } from '../core/formulas.js';
import {
  GEAR_SLOTS, EQUIP_SLOTS, RARITY, ITEM_BASES, WEAPON_TYPES,
  CONSUMABLES, AFFIXES, LEGENDARY_UNIQUES, SET_DEFS, STAT_CAPS,
} from '../data/items.js';
import { SKILLS, skillMaxCharges } from '../data/skills.js';
import { JUNK, junkRarity, RIFT_KEY, BOSS_CORE, sellMultOf, stashCapOf } from '../data/camp.js';
import { KIT } from '../render/rig.js';
import { fxTimed, fxSparks } from '../render/fx.js';
import { G, CAMP } from './state.js';
import { addFloater } from './combat-text.js';
import { spawnLoot } from './loot.js';

let _itemUid = 1;

// 局内空间网格背包（6列 × 4行 = 24格），数组顺序兼容旧索引与遍历，每个物品额外维护 gx, gy, rot。
export const BAG_COLS = 6;
export const BAG_ROWS = 4;
export const BAG_CAP = BAG_COLS * BAG_ROWS;

export const isGearSlot = slot => GEAR_SLOTS.includes(slot);
export const isLowSalvageable = it => !!(it && !it.questItem && it.slot !== 'consumable' && it.slot !== 'skillbook' && it.junk !== RIFT_KEY.id && (it.rarity === 'common' || it.rarity === 'magic'));

export function consumableStackCap(h, cid) {
  const def = CONSUMABLES[cid];
  if (!def) return 1;
  let cap = def.stack;
  if (cid === 'arrow' && h && h.stats && h.stats.ammoCapMul) {
    cap = Math.round(def.stack * (1 + h.stats.ammoCapMul));
  } else if (cid === 'potion' && h && h.stats && h.stats.potCapBonus) {
    cap = def.stack + Math.round(h.stats.potCapBonus);
  }
  return Math.max(1, cap);
}

export function heroSkillMaxCharges(h, skillId, rank = 1) {
  const base = skillMaxCharges(skillId, rank);
  if (base <= 0) return 0;
  return base + Math.max(0, Math.round((h && h.stats && h.stats.extraCharges) || 0));
}

export function itemBaseSize(it) {
  if (!it) return [1, 1];
  if (Number.isInteger(it.gw) && it.gw > 0 && Number.isInteger(it.gh) && it.gh > 0) return [it.gw, it.gh];
  if (it.slot === 'consumable') {
    const def = CONSUMABLES[it.cid];
    return (def && def.grid) ? [def.grid[0], def.grid[1]] : [1, 1];
  }
  if (it.slot === 'skillbook') return [1, 2];
  if (it.slot === 'quest') return BOSS_CORE.grid ? [BOSS_CORE.grid[0], BOSS_CORE.grid[1]] : [2, 2];
  if (it.slot === 'junk') {
    if (it.junk === RIFT_KEY.id) return RIFT_KEY.grid ? [RIFT_KEY.grid[0], RIFT_KEY.grid[1]] : [1, 1];
    const def = JUNK.find(j => j.id === it.junk);
    return (def && def.grid) ? [def.grid[0], def.grid[1]] : [1, 1];
  }
  const pool = ITEM_BASES[it.slot];
  if (pool) {
    const base = (it.baseId && pool.find(b => b.id === it.baseId)) || (it.mesh && pool.find(b => b.mesh === it.mesh));
    if (base && base.grid) return [base.grid[0], base.grid[1]];
  }
  return [1, 1];
}

export function itemGridSize(it) {
  const [bw, bh] = itemBaseSize(it);
  return (it && it.rot) ? [bh, bw] : [bw, bh];
}

export function itemCellCount(it) {
  const [bw, bh] = itemBaseSize(it);
  return bw * bh;
}

export function itemValuePerCell(it) {
  return Math.round(salvageValue(it) / Math.max(1, itemCellCount(it)));
}

export function bagUsedCells(bag, ignoreItem = null) {
  if (!Array.isArray(bag)) return 0;
  let sum = 0;
  for (let i = 0; i < bag.length; i++) {
    const it = bag[i];
    if (it && it !== ignoreItem) sum += itemCellCount(it);
  }
  return sum;
}

export function clearItemGridPos(it) {
  if (!it) return it;
  delete it.gx;
  delete it.gy;
  delete it.rot;
  return it;
}

export function canPlaceInOcc(occ, gx, gy, w, h) {
  if (gx < 0 || gy < 0 || gx + w > BAG_COLS || gy + h > BAG_ROWS) return false;
  for (let y = gy; y < gy + h; y++) {
    const rowOff = y * BAG_COLS;
    for (let x = gx; x < gx + w; x++) {
      if (occ[rowOff + x] !== -1) return false;
    }
  }
  return true;
}

function stampOcc(occ, gx, gy, w, h, val) {
  for (let y = gy; y < gy + h; y++) {
    const rowOff = y * BAG_COLS;
    for (let x = gx; x < gx + w; x++) occ[rowOff + x] = val;
  }
}

export function buildBagOccupancy(bag, ignoreA = null, ignoreB = null) {
  const occ = new Int16Array(BAG_CAP).fill(-1);
  if (!Array.isArray(bag)) return occ;
  for (let i = 0; i < bag.length; i++) {
    const it = bag[i];
    if (!it || it === ignoreA || it === ignoreB) continue;
    if (!Number.isInteger(it.gx) || !Number.isInteger(it.gy) || it.gx < 0 || it.gy < 0) continue;
    const [w, h] = itemGridSize(it);
    if (canPlaceInOcc(occ, it.gx, it.gy, w, h)) stampOcc(occ, it.gx, it.gy, w, h, i);
  }
  return occ;
}

function findSpotInOccOrder(occ, it, allowRotate, colMajor) {
  const [bw, bh] = itemBaseSize(it);
  const curRot = !!(it && it.rot);
  const rots = (allowRotate && bw !== bh) ? [curRot, !curRot] : [curRot];
  for (const rot of rots) {
    const w = rot ? bh : bw, h = rot ? bw : bh;
    if (w > BAG_COLS || h > BAG_ROWS) continue;
    if (colMajor) {
      for (let gx = 0; gx <= BAG_COLS - w; gx++) {
        for (let gy = 0; gy <= BAG_ROWS - h; gy++) {
          if (canPlaceInOcc(occ, gx, gy, w, h)) return { gx, gy, rot };
        }
      }
    } else {
      for (let gy = 0; gy <= BAG_ROWS - h; gy++) {
        for (let gx = 0; gx <= BAG_COLS - w; gx++) {
          if (canPlaceInOcc(occ, gx, gy, w, h)) return { gx, gy, rot };
        }
      }
    }
  }
  return null;
}

export function findFreeSpotInOcc(occ, it, allowRotate = true) {
  return findSpotInOccOrder(occ, it, allowRotate, false);
}

const RAR_RANK = { common: 0, magic: 1, rare: 2, set: 3, legendary: 4 };

function packBagLayout(bag, opts = {}) {
  const items = [];
  for (let i = 0; i < bag.length; i++) {
    if (bag[i]) items.push(bag[i]);
  }
  const byAreaVal = (a, b) => {
    const ca = itemCellCount(a), cb = itemCellCount(b);
    if (cb !== ca) return cb - ca;
    const ra = RAR_RANK[a.rarity] || 0, rb = RAR_RANK[b.rarity] || 0;
    if (rb !== ra) return rb - ra;
    const va = itemValuePerCell(a), vb = itemValuePerCell(b);
    if (vb !== va) return vb - va;
    return (b.uid || 0) - (a.uid || 0);
  };
  const byMaxDim = (a, b) => {
    const [aw, ah] = itemBaseSize(a), [bw, bh] = itemBaseSize(b);
    const ma = Math.max(aw, ah), mb = Math.max(bw, bh);
    if (mb !== ma) return mb - ma;
    return byAreaVal(a, b);
  };
  const baseAttempts = [
    { order: items.slice().sort(byAreaVal), flipFirst: false, colMajor: true },
    { order: items.slice().sort(byAreaVal), flipFirst: false, colMajor: false },
    { order: items.slice().sort(byMaxDim), flipFirst: false, colMajor: false },
    { order: items.slice().sort(byAreaVal), flipFirst: true, colMajor: false },
  ];
  const plans = [];
  if (opts.keepSquarePocket && bagUsedCells(items) <= BAG_CAP - 4) {
    for (const a of baseAttempts) plans.push({ ...a, reserveSquare: true });
  }
  for (const a of baseAttempts) plans.push({ ...a, reserveSquare: false });

  let best = { placed: [], unplaced: items.slice(), cells: 0, allFit: items.length === 0 };
  for (const att of plans) {
    const occ = new Int16Array(BAG_CAP).fill(-1);
    if (att.reserveSquare) stampOcc(occ, BAG_COLS - 2, BAG_ROWS - 2, 2, 2, -2);
    const placed = [];
    const unplaced = [];
    let cells = 0;
    for (let i = 0; i < att.order.length; i++) {
      const it = att.order[i];
      const [bw, bh] = itemBaseSize(it);
      const probe = (att.flipFirst && bw !== bh) ? { gw: bw, gh: bh, rot: !it.rot } : it;
      const spot = findSpotInOccOrder(occ, probe, true, att.colMajor);
      if (spot) {
        const w = spot.rot ? bh : bw, h = spot.rot ? bw : bh;
        stampOcc(occ, spot.gx, spot.gy, w, h, placed.length);
        placed.push({ it, gx: spot.gx, gy: spot.gy, rot: spot.rot });
        cells += bw * bh;
      } else {
        unplaced.push(it);
      }
    }
    if (unplaced.length === 0) return { placed, unplaced, cells, allFit: true };
    if (placed.length > best.placed.length || (placed.length === best.placed.length && cells > best.cells)) {
      best = { placed, unplaced, cells, allFit: false };
    }
  }
  return best;
}

export function syncBagGrid(bag) {
  const occ = new Int16Array(BAG_CAP).fill(-1);
  if (!Array.isArray(bag) || !bag.length) return occ;
  const needsPlace = [];
  for (let i = 0; i < bag.length; i++) {
    const it = bag[i];
    if (!it) continue;
    if (Number.isInteger(it.gx) && Number.isInteger(it.gy) && it.gx >= 0 && it.gy >= 0) {
      const [w, h] = itemGridSize(it);
      if (canPlaceInOcc(occ, it.gx, it.gy, w, h)) {
        stampOcc(occ, it.gx, it.gy, w, h, i);
        continue;
      }
    }
    needsPlace.push(i);
  }
  if (!needsPlace.length) return occ;

  let stillUnplaced = 0;
  for (let k = 0; k < needsPlace.length; k++) {
    const idx = needsPlace[k];
    const it = bag[idx];
    const spot = findFreeSpotInOcc(occ, it, true);
    if (spot) {
      it.gx = spot.gx;
      it.gy = spot.gy;
      it.rot = spot.rot;
      const [w, h] = itemGridSize(it);
      stampOcc(occ, spot.gx, spot.gy, w, h, idx);
    } else {
      it.gx = -1;
      it.gy = -1;
      it.rot = false;
      stillUnplaced++;
    }
  }

  if (stillUnplaced > 0 && bagUsedCells(bag) <= BAG_CAP) {
    const packed = packBagLayout(bag);
    if (packed.allFit) {
      occ.fill(-1);
      for (let i = 0; i < packed.placed.length; i++) {
        const p = packed.placed[i];
        p.it.gx = p.gx;
        p.it.gy = p.gy;
        p.it.rot = p.rot;
      }
      for (let i = 0; i < bag.length; i++) {
        const it = bag[i];
        if (!it) continue;
        const [w, h] = itemGridSize(it);
        if (it.gx >= 0 && canPlaceInOcc(occ, it.gx, it.gy, w, h)) stampOcc(occ, it.gx, it.gy, w, h, i);
      }
    }
  }
  return occ;
}

export function findBagFreeSpot(bag, it, ignoreItem = null, allowRotate = true) {
  if (!Array.isArray(bag) || !it) return null;
  if (bagUsedCells(bag, ignoreItem) + itemCellCount(it) > BAG_CAP) return null;
  syncBagGrid(bag);
  const occ = buildBagOccupancy(bag, ignoreItem);
  return findFreeSpotInOcc(occ, it, allowRotate);
}

export function canFitInBag(bag, it, ignoreItem = null) {
  return !!findBagFreeSpot(bag, it, ignoreItem, true);
}

export function placeItemInBag(bag, it, opts = {}) {
  if (!Array.isArray(bag) || !it) return false;
  syncBagGrid(bag);
  const prepend = opts.prepend !== false;
  let gx = opts.gx, gy = opts.gy, rot = opts.rot !== undefined ? !!opts.rot : !!it.rot;
  if (Number.isInteger(gx) && Number.isInteger(gy)) {
    const [bw, bh] = itemBaseSize(it);
    const w = rot ? bh : bw, h = rot ? bw : bh;
    const occ = buildBagOccupancy(bag);
    if (!canPlaceInOcc(occ, gx, gy, w, h)) return false;
  } else {
    const spot = findBagFreeSpot(bag, it, null, opts.allowRotate !== false);
    if (!spot) return false;
    gx = spot.gx; gy = spot.gy; rot = spot.rot;
  }
  it.gx = gx;
  it.gy = gy;
  it.rot = rot;
  if (prepend) bag.unshift(it);
  else bag.push(it);
  return true;
}

export function previewBagMove(bag, idx, tx, ty, newRot) {
  if (!Array.isArray(bag) || idx < 0 || idx >= bag.length || !bag[idx]) {
    return { kind: 'blocked', swapIdx: -1, swapPos: null };
  }
  syncBagGrid(bag);
  const it = bag[idx];
  const [bw, bh] = itemBaseSize(it);
  const rot = newRot !== undefined ? !!newRot : !!it.rot;
  const mw = rot ? bh : bw, mh = rot ? bw : bh;
  if (tx < 0 || ty < 0 || tx + mw > BAG_COLS || ty + mh > BAG_ROWS) {
    return { kind: 'blocked', swapIdx: -1, swapPos: null };
  }
  const occ = buildBagOccupancy(bag, it);
  const overlaps = [];
  for (let y = ty; y < ty + mh; y++) {
    const rowOff = y * BAG_COLS;
    for (let x = tx; x < tx + mw; x++) {
      const oi = occ[rowOff + x];
      if (oi >= 0 && !overlaps.includes(oi)) overlaps.push(oi);
    }
  }
  if (overlaps.length === 0) return { kind: 'valid', swapIdx: -1, swapPos: null };
  if (overlaps.length > 1) return { kind: 'blocked', swapIdx: -1, swapPos: null };

  const swapIdx = overlaps[0];
  const other = bag[swapIdx];
  const occBoth = buildBagOccupancy(bag, it, other);
  stampOcc(occBoth, tx, ty, mw, mh, idx);
  const [obw, obh] = itemBaseSize(other);
  const oldRot = !!other.rot;
  const tryPos = [];
  if (Number.isInteger(it.gx) && Number.isInteger(it.gy) && it.gx >= 0 && it.gy >= 0) {
    tryPos.push({ gx: it.gx, gy: it.gy, rot: oldRot });
    if (obw !== obh) tryPos.push({ gx: it.gx, gy: it.gy, rot: !oldRot });
  }
  for (const p of tryPos) {
    const ow = p.rot ? obh : obw, oh = p.rot ? obw : obh;
    if (canPlaceInOcc(occBoth, p.gx, p.gy, ow, oh)) {
      return { kind: 'swap', swapIdx, swapPos: p };
    }
  }
  const fallback = findFreeSpotInOcc(occBoth, other, true);
  if (fallback) return { kind: 'swap', swapIdx, swapPos: fallback };
  return { kind: 'blocked', swapIdx: -1, swapPos: null };
}

export function moveBagItem(bag, idx, tx, ty, newRot) {
  const res = previewBagMove(bag, idx, tx, ty, newRot);
  if (res.kind === 'blocked') return false;
  const it = bag[idx];
  const rot = newRot !== undefined ? !!newRot : !!it.rot;
  if (res.kind === 'swap' && res.swapIdx >= 0 && res.swapPos) {
    const other = bag[res.swapIdx];
    other.gx = res.swapPos.gx;
    other.gy = res.swapPos.gy;
    other.rot = res.swapPos.rot;
  }
  it.gx = tx;
  it.gy = ty;
  it.rot = rot;
  return true;
}

export function rotateBagItem(bag, idx) {
  if (!Array.isArray(bag) || idx < 0 || idx >= bag.length || !bag[idx]) return false;
  syncBagGrid(bag);
  const it = bag[idx];
  const [bw, bh] = itemBaseSize(it);
  if (bw === bh) return false;
  const nextRot = !it.rot;
  const nw = nextRot ? bh : bw, nh = nextRot ? bw : bh;
  const occ = buildBagOccupancy(bag, it);
  const curX = Number.isInteger(it.gx) && it.gx >= 0 ? it.gx : 0;
  const curY = Number.isInteger(it.gy) && it.gy >= 0 ? it.gy : 0;
  const cx = clamp(curX, 0, Math.max(0, BAG_COLS - nw));
  const cy = clamp(curY, 0, Math.max(0, BAG_ROWS - nh));
  if (canPlaceInOcc(occ, cx, cy, nw, nh)) {
    it.gx = cx; it.gy = cy; it.rot = nextRot;
    return true;
  }
  const spot = findFreeSpotInOcc(occ, { gw: bw, gh: bh, rot: nextRot }, false);
  if (spot) {
    it.gx = spot.gx; it.gy = spot.gy; it.rot = nextRot;
    return true;
  }
  return false;
}

export function sortBagGrid(bag) {
  if (!Array.isArray(bag)) return false;
  const res = packBagLayout(bag, { keepSquarePocket: true });
  for (let i = 0; i < res.placed.length; i++) {
    const p = res.placed[i];
    p.it.gx = p.gx;
    p.it.gy = p.gy;
    p.it.rot = p.rot;
  }
  for (let i = 0; i < res.unplaced.length; i++) {
    const u = res.unplaced[i];
    u.gx = -1;
    u.gy = -1;
    u.rot = false;
  }
  res.placed.sort((a, b) => (a.gy - b.gy) || (a.gx - b.gx));
  const ordered = res.placed.map(p => p.it).concat(res.unplaced);
  bag.length = 0;
  for (let i = 0; i < ordered.length; i++) bag.push(ordered[i]);
  return res.allFit;
}

export function nextItemUid() {
  return _itemUid++;
}

export function itemPower(it) {
  return calcItemPower(it);
}

// 材料与杂物（slot 为 junk）：只用来卖钱，占背包格。
export function rollJunk(junkId, floor = 0) {
  const def = junkId === RIFT_KEY.id ? RIFT_KEY : (JUNK.find(j => j.id === junkId) || JUNK[0]);
  const value = Math.round(def.value * (1 + Math.max(0, floor - (def.minFloor || 0)) * 0.12));
  const g = def.grid || [1, 1];
  return {
    uid: _itemUid++, slot: 'junk', junk: def.id, name: def.name, value,
    rarity: junkRarity(value), ilvl: floor + 1, enhance: 0, power: value,
    gw: g[0], gh: g[1],
    category: def.category || 'material',
    source: def.source || 'original',
    srcRef: def.srcRef || null,
  };
}

// 按层数/区域随机抽一种材料或高价值杂物。
export function rollRandomJunk(floor = 0, allowValuable = false, zone = null) {
  let pool = JUNK.filter(j => floor >= (j.minFloor || 0) && (allowValuable || !j.valuable));
  if (zone && pool.length) {
    const zPool = zone === 'green'
      ? pool.filter(j => !j.zone || j.zone === 'green')
      : (zone === 'yellow'
        ? pool.filter(j => j.zone === 'green' || j.zone === 'yellow')
        : pool.filter(j => j.zone === 'red' || j.zone === 'yellow'));
    if (zPool.length) {
      // 深区和腹地仍保留基础材料但高价珍宝/宝石权重翻倍
      pool = zone === 'red'
        ? zPool.concat(zPool.filter(j => j.zone === 'red'))
        : zPool;
    }
  }
  const def = pool.length ? pool[Math.floor(rnd() * pool.length)] : JUNK[0];
  return rollJunk(def.id, floor);
}

// 消耗品物品（可堆叠进背包）
export function rollConsumable(cid, qty = 1, maxStackOverride = null) {
  const def = CONSUMABLES[cid] || CONSUMABLES.potion;
  const maxStack = maxStackOverride || def.stack;
  const count = clamp(Math.round(qty || 1), 1, maxStack);
  const g = def.grid || [1, 1];
  return {
    uid: _itemUid++, slot: 'consumable', cid: def.id, name: def.name,
    qty: count, maxStack,
    value: def.value * count, rarity: cid === 'torch' ? 'common' : 'magic',
    ilvl: 1, enhance: 0, power: def.value * count,
    gw: g[0], gh: g[1],
    source: def.source || 'original',
    srcRef: def.srcRef || null,
  };
}

// 技能书（带回基地学习，或直接使用）
export function rollSkillBook(skillId) {
  const def = SKILLS[skillId];
  if (!def) return null;
  return {
    uid: _itemUid++, slot: 'skillbook', skillId: def.id,
    name: '技能书·' + def.name, value: 180,
    rarity: 'rare', ilvl: 1, enhance: 0, power: 180,
    gw: 1, gh: 2,
  };
}

// 首领核心（任务物品，不可出售、不可拆解、不可进保险箱）
export function rollBossCore() {
  const g = BOSS_CORE.grid || [2, 2];
  return {
    uid: _itemUid++, slot: 'quest', questId: BOSS_CORE.id,
    name: BOSS_CORE.name, value: BOSS_CORE.value,
    noSafe: true, questItem: true,
    rarity: 'legendary', ilvl: 1, enhance: 0, power: BOSS_CORE.value,
    gw: g[0], gh: g[1],
  };
}

// 在背包中叠加消耗品；返回剩余放不下的数量
export function addConsumableToBag(h, cid, qty = 1) {
  if (!h || !h.bag) return qty;
  const def = CONSUMABLES[cid];
  if (!def) return qty;
  const cap = consumableStackCap(h, cid);
  let rem = Math.max(0, Math.round(qty));
  for (const it of h.bag) {
    if (rem <= 0) break;
    if (it && it.slot === 'consumable' && it.cid === cid && (it.qty || 1) < cap) {
      const add = Math.min(rem, cap - (it.qty || 1));
      it.qty = (it.qty || 1) + add;
      it.value = def.value * it.qty;
      it.power = it.value;
      rem -= add;
    }
  }
  const useSpatial = h.bag !== CAMP.stash;
  while (rem > 0) {
    const chunk = Math.min(rem, cap);
    const stack = rollConsumable(cid, chunk, cap);
    if (useSpatial) {
      if (!placeItemInBag(h.bag, stack, { prepend: true })) break;
    } else {
      if (h.bag.length >= stashCapOf(CAMP.up, CAMP.lvl)) break;
      h.bag.unshift(stack);
    }
    rem -= chunk;
  }
  if (cid === 'potion') syncPotionCountFromBag(h);
  return rem;
}

export function countBagConsumable(h, cid) {
  if (!h || !h.bag) return 0;
  let total = 0;
  for (const it of h.bag) {
    if (it && it.slot === 'consumable' && it.cid === cid) total += (it.qty || 1);
  }
  return total;
}

export function consumeBagItem(h, cid, qty = 1) {
  if (!h || !h.bag) return false;
  if (countBagConsumable(h, cid) < qty) return false;
  let rem = qty;
  const def = CONSUMABLES[cid];
  for (let i = h.bag.length - 1; i >= 0 && rem > 0; i--) {
    const it = h.bag[i];
    if (!it || it.slot !== 'consumable' || it.cid !== cid) continue;
    const have = it.qty || 1;
    if (have <= rem) {
      rem -= have;
      h.bag.splice(i, 1);
    } else {
      it.qty = have - rem;
      if (def) { it.value = def.value * it.qty; it.power = it.value; }
      rem = 0;
    }
  }
  if (cid === 'potion') syncPotionCountFromBag(h);
  return true;
}

export function syncPotionCountFromBag(h) {
  if (!h) return;
  const bagPots = countBagConsumable(h, 'potion');
  if (bagPots > 0) h.potions = Math.max(h.potions || 0, bagPots);
}

// 卖出和分解的到手价：营地里有行商人脉加成。
export function salvageValue(it) {
  if (!it) return 0;
  if (it.slot === 'consumable' || it.slot === 'skillbook' || it.slot === 'quest') return it.value || 0;
  const base = calcSalvageGold(it);
  return G.scene === 'raid' ? base : Math.round(base * sellMultOf(CAMP.up, CAMP.lvl));
}

const SLOT_ROLL_WEIGHTS = [
  ['weapon', 20], ['shield', 11], ['armor', 13], ['helm', 11],
  ['gloves', 10], ['boots', 10], ['belt', 9], ['amulet', 8], ['ring', 8],
];
const SET_ELIGIBLE_SLOTS = ['helm', 'armor', 'gloves', 'boots', 'belt', 'amulet', 'ring'];
const INT_KEEP_STATS = new Set(['extraCharges', 'pierce', 'potCapBonus']);
const INT_SCALE_STATS = new Set(['armor', 'hp', 'staminaMax', 'staminaRegen', 'hitStamina', 'killStamina', 'rangeBonus']);

function pickWeightedSlot() {
  let total = 0;
  for (const [, w] of SLOT_ROLL_WEIGHTS) total += w;
  let r = rnd() * total;
  for (const [slot, w] of SLOT_ROLL_WEIGHTS) {
    r -= w;
    if (r <= 0) return slot;
  }
  return 'weapon';
}

function pickWeightedAffix(cands) {
  if (!cands.length) return null;
  let total = 0;
  for (const a of cands) total += (a.weight ?? 1);
  let r = rnd() * total;
  for (const a of cands) {
    r -= (a.weight ?? 1);
    if (r <= 0) return a;
  }
  return cands[cands.length - 1];
}

function applyStatMapToItem(item, stats, ilvl, scaleByIlvl, rollK) {
  if (!stats) return;
  const ilvlMult = scaleByIlvl ? (1 + (ilvl - 1) * 0.04) : 1;
  for (const [k, raw] of Object.entries(stats)) {
    if (k === 'dmgPct') {
      item.dmg += Math.max(1, Math.round((item.dmg || 10) * raw * rollK));
    } else if (k === 'dmgFlat') {
      item.dmg += Math.max(1, Math.round(raw * ilvlMult * rollK));
    } else if (INT_KEEP_STATS.has(k)) {
      item[k] = (item[k] || 0) + Math.round(raw);
    } else if (INT_SCALE_STATS.has(k)) {
      item[k] = (item[k] || 0) + Math.max(1, Math.round(raw * ilvlMult * rollK));
    } else {
      item[k] = +((item[k] || 0) + raw * rollK).toFixed(2);
    }
  }
}

// V1.3 10.3：9 部位权重掉落、词缀池、45 件暗金与 6 套套装
export function rollItem(floor, forceRarity = null, forceSlot = null, forceBaseId = null) {
  let slot = forceSlot || pickWeightedSlot();
  let rarityKey = forceRarity;
  if (rarityKey === 'set' && !SET_DEFS.some(s => s.slots.includes(slot))) {
    if (!forceSlot) slot = SET_ELIGIBLE_SLOTS[Math.floor(rnd() * SET_ELIGIBLE_SLOTS.length)];
    else rarityKey = 'legendary';
  }
  if (!rarityKey) {
    const r = rnd();
    const canSet = SET_DEFS.some(s => s.slots.includes(slot));
    const setChance = canSet ? Math.min(0.085, 0.015 + (floor || 0) * 0.012) : 0;
    const legChance = Math.min(0.18, 0.04 + (floor || 0) * 0.02);
    const rareChance = Math.min(0.35, 0.18 + (floor || 0) * 0.03);
    const magicChance = 0.40;
    if (r < setChance) rarityKey = 'set';
    else if (r < setChance + legChance) rarityKey = 'legendary';
    else if (r < setChance + legChance + rareChance) rarityKey = 'rare';
    else if (r < setChance + legChance + rareChance + magicChance) rarityKey = 'magic';
    else rarityKey = 'common';
  }

  const rar = RARITY[rarityKey] || RARITY.common;
  const fullPool = ITEM_BASES[slot] || ITEM_BASES.weapon;
  const ilvl = clamp(Math.round((floor || 0) + 1), 1, 30);
  let base = forceBaseId ? fullPool.find(b => b.id === forceBaseId) : null;
  if (!base) {
    const unlocked = fullPool.filter(b => (b.minIlvl || 1) <= ilvl + 3);
    const pickPool = unlocked.length ? unlocked : fullPool;
    base = pickPool[Math.floor(rnd() * pickPool.length)];
  }
  // 线性每级 +4%（ilvl 1 = 1.0x, ilvl 30 = 2.16x）
  const scale = (1 + (ilvl - 1) * 0.04) * rar.mult * rr(0.94, 1.06);

  const item = {
    uid: _itemUid++,
    slot,
    rarity: rarityKey,
    ilvl,
    enhance: 0,
    baseId: base.id,
    wClass: base.wClass || null,
    subClass: base.subClass || null,
    elem: base.elem || null,
    traits: (base.traits || []).slice(),
    block: base.block || 0,
    thorns: base.thorns || 0,
    mesh: base.mesh || null,
    wScale: base.wScale || 1,
    heavy: !!base.heavy,
    reach: base.reach || 2.1,
    dmg: Math.round((base.dmg || 0) * scale),
    armor: Math.round((base.armor || 0) * scale),
    hp: Math.round((base.hp || 0) * scale),
    mana: 0,
    manaRegen: 0,
    staminaMax: Math.round((base.staminaMax || 0) * (1 + (ilvl - 1) * 0.03)),
    heavyDmg: base.heavyDmg || 0,
    backstabDmg: base.backstabDmg || 0,
    crit: +(base.crit || 0),
    critDmg: +(base.critDmg || 0),
    spd: +(base.spd || 0),
    moveSpd: +(base.moveSpd || 0),
    atkSpd: +(base.atkSpd || 0),
    rangedAtkSpd: +(base.rangedAtkSpd || 0),
    lifesteal: 0,
    skillBonus: base.skillBonus || 0,
    spellBoltDmg: base.spellBoltDmg || 0,
    armorPen: base.armorPen || 0,
    fireDmg: base.elem === 'ember' ? 0.15 : (base.fireDmg || 0),
    shockDmg: base.elem === 'storm' ? 0.15 : (base.shockDmg || 0),
    frostDmg: base.elem === 'frost' ? 0.15 : (base.frostDmg || 0),
    fireRes: base.fireRes || 0,
    shockRes: base.shockRes || 0,
    frostRes: base.frostRes || 0,
    darkVision: base.darkVision || 0,
    noiseRed: base.noiseRed || 0,
    stealthSpdMul: base.stealthSpdMul || 0,
    dodgeDistMul: base.dodgeDistMul || 0,
    dodgeCdRed: base.dodgeCdRed || 0,
    dodgeInvuln: base.dodgeInvuln || 0,
    kbResist: base.kbResist || 0,
    potionEff: base.potionEff || 0,
    potionSpd: base.potionSpd || 0,
    torchDurMul: base.torchDurMul || 0,
    ammoCapMul: base.ammoCapMul || 0,
    potCapBonus: base.potCapBonus || 0,
    lootGoldMul: base.lootGoldMul || 0,
    luck: base.luck || 0,
    firstStrikeDmg: 0,
    vsRoamerDmg: 0,
    vsGuardianDmg: 0,
    vsBossDmg: 0,
    hitStamina: 0,
    killStamina: 0,
    staminaRegen: 0,
    extraCharges: base.extraCharges || 0,
    cdrBonus: base.cdrBonus || 0,
    aoeMul: 0,
    rangeBonus: 0,
    spreadRed: 0,
    pierce: base.pierce || 0,
    shoveMul: base.shoveMul || 0,
    chargeSpd: base.chargeSpd || 0,
    noShield: false,
    affixList: [],
    legendaryId: null,
    legendaryPower: null,
    legendaryDesc: '',
    setId: null,
    setName: null,
    setDesc2: '',
    setDesc4: '',
    source: base.source || 'original',
    srcRef: base.srcRef || null,
    tint: rar.tint.slice(),
    name: base.name,
    gw: base.grid ? base.grid[0] : 1,
    gh: base.grid ? base.grid[1] : 1,
  };

  const wStyle = (slot === 'weapon' && base.wClass && WEAPON_TYPES[base.wClass]) ? WEAPON_TYPES[base.wClass].style : null;
  const affixPool = AFFIXES.filter(a => a.slots.includes(slot) && (!a.styles || !wStyle || a.styles.includes(wStyle)));
  const usedGroups = new Set();
  const usedIds = new Set();
  let prefixName = '';
  let suffixName = '';

  const wantedKinds = rar.affixes <= 0 ? [] : (rar.affixes === 1 ? [rnd() < 0.55 ? 'prefix' : 'suffix'] : (rar.affixes === 2 ? ['prefix', 'suffix'] : ['prefix', 'suffix', rnd() < 0.5 ? 'prefix' : 'suffix']));
  for (const kind of wantedKinds) {
    let cands = affixPool.filter(a => a.kind === kind && !usedIds.has(a.id) && !usedGroups.has(a.group));
    if (!cands.length) cands = affixPool.filter(a => !usedIds.has(a.id) && !usedGroups.has(a.group));
    const a = pickWeightedAffix(cands);
    if (!a) continue;
    usedIds.add(a.id);
    usedGroups.add(a.group);
    if (a.kind === 'prefix' && !prefixName) prefixName = a.name;
    else if (a.kind === 'suffix' && !suffixName) suffixName = a.name;
    const rollK = rr(0.65, 1.0);
    applyStatMapToItem(item, a.stats, ilvl, !!a.scaleByIlvl, rollK);
    item.affixList.push({ id: a.id, name: a.name, label: a.label, kind: a.kind, source: a.source });
  }

  // 词缀上限（在叠加暗金固定词条前执行）
  item.moveSpd = Math.min(STAT_CAPS.moveSpdAffix, +(item.moveSpd || 0).toFixed(2));
  item.atkSpd = Math.min(STAT_CAPS.atkSpdAffix, +(item.atkSpd || 0).toFixed(2));
  item.rangedAtkSpd = Math.min(STAT_CAPS.atkSpdAffix, +(item.rangedAtkSpd || 0).toFixed(2));

  if (rarityKey === 'legendary') {
    let uPool = LEGENDARY_UNIQUES[slot] || [];
    if (slot === 'weapon' && base.wClass) {
      const exact = uPool.filter(u => u.wClass === base.wClass && (!u.subClass || u.subClass === base.subClass));
      const sameClass = exact.length ? exact : uPool.filter(u => u.wClass === base.wClass);
      if (sameClass.length) uPool = sameClass;
    }
    const u = uPool[Math.floor(rnd() * uPool.length)];
    if (u) {
      item.name = u.title + '·' + base.name;
      item.legendaryId = u.id;
      item.legendaryPower = u.power;
      item.legendaryDesc = u.desc;
      item.tint = u.tint.slice();
      item.noShield = !!u.noShield;
      item.source = u.source || item.source;
      if (u.srcRef) item.srcRef = u.srcRef;
      if (u.stats) {
        for (const [k, v] of Object.entries(u.stats)) {
          if (k === 'dmgPct') {
            item.dmg = Math.max(1, Math.round((item.dmg || 10) * (1 + v)));
          } else if (typeof v === 'number' && !Number.isInteger(v)) {
            item[k] = +((item[k] || 0) + v).toFixed(2);
          } else {
            item[k] = (item[k] || 0) + v;
          }
        }
      }
    }
  } else if (rarityKey === 'set') {
    const sPool = SET_DEFS.filter(s => s.slots.includes(slot));
    const sDef = sPool[Math.floor(rnd() * sPool.length)];
    if (sDef) {
      item.setId = sDef.id;
      item.setName = sDef.name;
      item.setDesc2 = sDef.b2Desc;
      item.setDesc4 = sDef.b4Desc;
      item.name = sDef.name + '·' + base.name;
      item.tint = RARITY.set.tint.slice();
    }
  } else if (prefixName && suffixName) {
    item.name = prefixName + '的' + base.name + '·' + suffixName;
  } else if (prefixName) {
    item.name = prefixName + '的' + base.name;
  } else if (suffixName) {
    item.name = base.name + '·' + suffixName;
  }

  item.crit = Math.min(STAT_CAPS.critItem, +(item.crit || 0).toFixed(2));
  item.spd = Math.min(0.15, +(item.spd || 0).toFixed(2));
  item.power = itemPower(item);
  return item;
}

export function itemDisplayName(it) {
  if (!it) return '空';
  if (it.slot === 'consumable' && (it.qty || 1) > 1) return it.name + ' ×' + it.qty;
  return it.name + (it.enhance ? ' +' + it.enhance : '');
}

export function itemSummary(it) {
  if (!it) return '';
  if (it.slot === 'junk') return '价值 ' + (it.value || 0) + ' 金';
  if (it.slot === 'consumable') {
    const def = CONSUMABLES[it.cid];
    return (def ? def.desc : '') + ' · 数量 ' + (it.qty || 1);
  }
  if (it.slot === 'skillbook') {
    const def = SKILLS[it.skillId];
    return def ? '带回基地学习：' + def.name : '技能书';
  }
  if (it.slot === 'quest') return '任务核心（不可放保险箱）';
  const parts = [];
  if (it.wClass && WEAPON_TYPES[it.wClass]) {
    const wt = WEAPON_TYPES[it.wClass];
    const sk = SKILLS[wt.skill];
    const kind = it.subClass === 'crossbow' ? '重弩' : (it.subClass === 'tome' ? '魔典' : wt.name);
    parts.push(kind + (sk ? '·' + sk.name : ''));
  }
  if (it.dmg) parts.push('攻击+' + it.dmg);
  if (it.armor) parts.push('护甲+' + it.armor);
  if (it.hp) parts.push('生命+' + it.hp);
  if (it.staminaMax) parts.push('耐力+' + it.staminaMax);
  if (it.crit > 0.005) parts.push('暴击+' + Math.round(it.crit * 100) + '%');
  if (it.moveSpd > 0.005) parts.push('移速+' + Math.round(it.moveSpd * 100) + '%');
  if (it.atkSpd > 0.005) parts.push('攻速+' + Math.round(it.atkSpd * 100) + '%');
  if (it.rangedAtkSpd > 0.005) parts.push('射速+' + Math.round(it.rangedAtkSpd * 100) + '%');
  if (!it.moveSpd && !it.atkSpd && it.spd > 0.005) parts.push('速+' + Math.round(it.spd * 100) + '%');
  if (it.lifesteal > 0.005) parts.push('吸血+' + Math.round(it.lifesteal * 100) + '%');
  if (it.heavyDmg > 0.01) parts.push('重击+' + Math.round(it.heavyDmg * 100) + '%');
  if (it.backstabDmg > 0.01) parts.push('背刺+' + Math.round(it.backstabDmg * 100) + '%');
  if (it.armorPen > 0.01) parts.push('破甲+' + Math.round(it.armorPen * 100) + '%');
  if (it.fireDmg > 0.01) parts.push('火伤+' + Math.round(it.fireDmg * 100) + '%');
  if (it.shockDmg > 0.01) parts.push('雷伤+' + Math.round(it.shockDmg * 100) + '%');
  if (it.frostDmg > 0.01) parts.push('冰伤+' + Math.round(it.frostDmg * 100) + '%');
  if (it.extraCharges) parts.push('记忆+' + it.extraCharges);
  if (it.pierce) parts.push('穿透+' + it.pierce);
  if (it.darkVision) parts.push('夜视+' + it.darkVision + 'm');
  return parts.join('  ');
}

export function itemStatRows(it, compareTo) {
  if (!it) return [];
  const [bw, bh] = itemBaseSize(it);
  if (it.slot === 'junk' || it.slot === 'quest') {
    return [
      { label: '价值', valText: (it.value || 0) + ' 金', delta: 0, deltaText: '' },
      { label: '占位', valText: bw + '×' + bh + ' 格 (' + itemValuePerCell(it) + '金/格)', delta: 0, deltaText: '' },
    ];
  }
  if (it.slot === 'consumable') {
    const def = CONSUMABLES[it.cid];
    const rows = [
      { label: '数量', valText: '×' + (it.qty || 1), delta: 0, deltaText: '' },
      { label: '占位', valText: bw + '×' + bh + ' 格', delta: 0, deltaText: '' },
      { label: '用途', valText: it.cid === 'arrow' ? '需装备【猎人短弓 / 弓弩】发射' : (def ? def.desc : '消耗品'), delta: 0, deltaText: '' },
    ];
    if (it.cid === 'arrow') {
      rows.push({ label: '获取', valText: '铁砧可锻造短弓 (45金)', delta: 0, deltaText: '' });
    }
    rows.push({ label: '价值', valText: salvageValue(it) + ' 金', delta: 0, deltaText: '' });
    return rows;
  }
  if (it.slot === 'skillbook') {
    const def = SKILLS[it.skillId];
    return [
      { label: '技能', valText: def ? def.name : (it.skillId || '技能'), delta: 0, deltaText: '' },
      { label: '占位', valText: bw + '×' + bh + ' 格 (' + itemValuePerCell(it) + '金/格)', delta: 0, deltaText: '' },
      { label: '用途', valText: '带回营地仓库即可学习', delta: 0, deltaText: '' },
      { label: '价值', valText: salvageValue(it) + ' 金', delta: 0, deltaText: '' },
    ];
  }
  const specs = [
    { key: 'dmg', label: '攻击力', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'armor', label: '护甲', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'hp', label: '最大生命', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'staminaMax', label: '耐力上限', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'staminaRegen', label: '耐力回复', fmt: v => '+' + v + '/s', fmtD: d => (d > 0 ? '+' : '') + d },
    { key: 'crit', label: '暴击率', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'critDmg', label: '暴击伤害', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'moveSpd', label: '移动速度', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'atkSpd', label: '攻击速度', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'rangedAtkSpd', label: '远程攻速', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'spd', label: '移速/攻速', fmt: v => (v >= 0 ? '+' : '') + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'lifesteal', label: '生命偷取', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'heavyDmg', label: '重击伤害', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'backstabDmg', label: '背刺伤害', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'armorPen', label: '护甲穿透', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'skillBonus', label: '技能增伤', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'spellBoltDmg', label: '法术弹伤', fmt: v => (v >= 0 ? '+' : '') + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'fireDmg', label: '火焰增伤', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'shockDmg', label: '雷电增伤', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'frostDmg', label: '寒冰增伤', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'fireRes', label: '火焰抗性', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'shockRes', label: '雷电抗性', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'frostRes', label: '寒冰抗性', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'cdrBonus', label: '冷却缩减', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'extraCharges', label: '法术记忆', fmt: v => '+' + Math.round(v) + ' 次', fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'pierce', label: '箭矢穿透', fmt: v => (v >= 90 ? '全穿透' : '+' + Math.round(v)), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'rangeBonus', label: '远程射程', fmt: v => '+' + Math.round(v) + 'm', fmtD: d => (d > 0 ? '+' : '') + Math.round(d) + 'm' },
    { key: 'aoeMul', label: '技能范围', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'block', label: '举盾格挡', fmt: v => Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'thorns', label: '近战反伤', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'darkVision', label: '夜视半径', fmt: v => '+' + v + 'm', fmtD: d => (d > 0 ? '+' : '') + d + 'm' },
    { key: 'noiseRed', label: '静音降低', fmt: v => '-' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'stealthSpdMul', label: '潜行移速', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'dodgeDistMul', label: '翻滚距离', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'dodgeCdRed', label: '翻滚冷却', fmt: v => '-' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'kbResist', label: '击退抗性', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'ammoCapMul', label: '箭矢上限', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'potionEff', label: '药水疗效', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'potionSpd', label: '喝药加快', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'torchDurMul', label: '火把续航', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'lootGoldMul', label: '金币掉落', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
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

// 根据武器自动推断类别（兼容旧存档没有 wClass 字段的武器）
export function weaponClassOf(wp) {
  if (!wp) return 'sword';
  if (wp.wClass && WEAPON_TYPES[wp.wClass]) return wp.wClass;
  if (wp.mesh === 'greatsword') return 'greatsword';
  if (wp.mesh === 'khopesh' || wp.mesh === 'sword') return 'scimitar';
  if (wp.mesh === 'club') return 'hammer';
  if (wp.mesh === 'iceclub') return 'frostmace';
  if (wp.mesh === 'bow') return 'bow';
  if (wp.mesh === 'staff') return 'staff';
  return 'sword';
}

// 刷新英雄属性，并把第 1 技能槽自动绑定为当前武器的专属武技
export function recalcHeroStats(h, fullHeal = false) {
  if (!h) return;
  if (!h.equip) h.equip = {};
  const oldMax = h.maxHp || 155;
  const oldManaMax = h.maxMana || 100;
  const up = CAMP.up || {};
  // V1.3：开拓者等级不提供战斗白字属性；9 部位生效（weapon2 备用栏不参与属性加成）
  let dmg = 20 * (1 + 0.06 * (up.might || 0));
  let armor = 4;
  let armorPct = 0;
  let maxHp = 135 * (1 + 0.08 * (up.vitality || 0));
  let maxStamina = 100;
  let maxMana = 100;
  let manaRegen = 5.5;
  let crit = 0.08;
  let critDmg = 0;
  let moveMul = 1.0;
  let atkSpd = 0;
  let rangedAtkSpd = 0;
  let lifesteal = 0;
  let skillBonus = 0;
  let spellBoltDmg = 0;
  let heavyDmg = 0;
  let backstabDmg = 0;
  let armorPen = 0;
  let block = 0;
  let thorns = 0;
  let fireDmg = 0, shockDmg = 0, frostDmg = 0;
  let fireRes = 0, shockRes = 0, frostRes = 0;
  let darkVision = 0, noiseRed = 0, stealthSpdMul = 0;
  let dodgeDistMul = 0, dodgeCdRed = 0, dodgeInvuln = 0, kbResist = 0;
  let potionEff = 0, potionSpd = 0, torchDurMul = 0, ammoCapMul = 0, potCapBonus = 0;
  let lootGoldMul = 0, luck = 0;
  let firstStrikeDmg = 0, vsRoamerDmg = 0, vsGuardianDmg = 0, vsBossDmg = 0;
  let hitStamina = 0, killStamina = 0, staminaRegen = 0;
  let extraCharges = 0, cdrBonus = 0, aoeMul = 0, rangeBonus = 0, spreadRed = 0;
  let pierce = 0, shoveMul = 0, chargeSpd = 0;
  const powers = new Set();
  const uniques = [];
  const setCounts = {};

  // 先检查是否有禁盾披风（刺客斗篷）
  const shieldItem = h.equip.shield;
  const shieldDisabled = !!(shieldItem && shieldItem.noShield);

  for (const slot of GEAR_SLOTS) {
    const it = h.equip[slot];
    if (!it) continue;
    dmg += it.dmg || 0;
    armor += it.armor || 0;
    maxHp += it.hp || 0;
    maxStamina += it.staminaMax || 0;
    crit += it.crit || 0;
    critDmg += it.critDmg || 0;
    moveMul += clamp((it.moveSpd || 0) + (it.spd || 0), -0.1, 0.15);
    atkSpd += it.atkSpd || 0;
    rangedAtkSpd += it.rangedAtkSpd || 0;
    lifesteal += it.lifesteal || 0;
    skillBonus += it.skillBonus || 0;
    spellBoltDmg += it.spellBoltDmg || 0;
    heavyDmg += it.heavyDmg || 0;
    backstabDmg += it.backstabDmg || 0;
    armorPen += it.armorPen || 0;
    if (!shieldDisabled && slot === 'shield') {
      block = Math.max(block, it.block || 0.30);
    }
    thorns += it.thorns || 0;
    fireDmg += it.fireDmg || 0;
    shockDmg += it.shockDmg || 0;
    frostDmg += it.frostDmg || 0;
    fireRes += it.fireRes || 0;
    shockRes += it.shockRes || 0;
    frostRes += it.frostRes || 0;
    darkVision += it.darkVision || 0;
    noiseRed += it.noiseRed || 0;
    stealthSpdMul += it.stealthSpdMul || 0;
    dodgeDistMul += it.dodgeDistMul || 0;
    dodgeCdRed += it.dodgeCdRed || 0;
    dodgeInvuln += it.dodgeInvuln || 0;
    kbResist += it.kbResist || 0;
    potionEff += it.potionEff || 0;
    potionSpd += it.potionSpd || 0;
    torchDurMul += it.torchDurMul || 0;
    ammoCapMul += it.ammoCapMul || 0;
    potCapBonus += it.potCapBonus || 0;
    lootGoldMul += it.lootGoldMul || 0;
    luck += it.luck || 0;
    firstStrikeDmg += it.firstStrikeDmg || 0;
    vsRoamerDmg += it.vsRoamerDmg || 0;
    vsGuardianDmg += it.vsGuardianDmg || 0;
    vsBossDmg += it.vsBossDmg || 0;
    hitStamina += it.hitStamina || 0;
    killStamina += it.killStamina || 0;
    staminaRegen += it.staminaRegen || 0;
    extraCharges += it.extraCharges || 0;
    cdrBonus += it.cdrBonus || 0;
    aoeMul += it.aoeMul || 0;
    rangeBonus += it.rangeBonus || 0;
    spreadRed += it.spreadRed || 0;
    pierce += it.pierce || 0;
    shoveMul += it.shoveMul || 0;
    chargeSpd += it.chargeSpd || 0;
    if (it.legendaryPower) {
      powers.add(it.legendaryPower);
      uniques.push({ id: it.legendaryId || it.legendaryPower, power: it.legendaryPower, name: it.name, desc: it.legendaryDesc || '' });
    }
    if (it.setId) setCounts[it.setId] = (setCounts[it.setId] || 0) + 1;
  }

  // 套装 2 件 / 4 件激活计算
  const activeSets = [];
  for (const sDef of SET_DEFS) {
    const cnt = setCounts[sDef.id] || 0;
    if (cnt <= 0) continue;
    const b2 = cnt >= 2;
    const b4 = cnt >= 4;
    if (b2 && sDef.b2Stats) {
      if (sDef.b2Stats.heavyDmg) heavyDmg += sDef.b2Stats.heavyDmg;
      if (sDef.b2Stats.stealthSpdMul) stealthSpdMul += sDef.b2Stats.stealthSpdMul;
      if (sDef.b2Stats.shockDmg) shockDmg += sDef.b2Stats.shockDmg;
      if (sDef.b2Stats.fireDmg) fireDmg += sDef.b2Stats.fireDmg;
      if (sDef.b2Stats.armorPct) armorPct += sDef.b2Stats.armorPct;
      if (sDef.b2Stats.rangedAtkSpd) rangedAtkSpd += sDef.b2Stats.rangedAtkSpd;
    }
    if (b4 && sDef.b4Stats) {
      if (sDef.b4Stats.backstabDmg) backstabDmg += sDef.b4Stats.backstabDmg;
    }
    if (b4 && sDef.b4Power) powers.add(sDef.b4Power);
    if (b2) activeSets.push({ id: sDef.id, name: sDef.name, count: cnt, b2, b4, b2Desc: sDef.b2Desc, b4Desc: sDef.b4Desc });
  }

  if (armorPct > 0) armor = Math.round(armor * (1 + armorPct));

  const spd = 4.9 * (1 + 0.03 * (up.haste || 0)) * moveMul;
  const cdr = Math.max(STAT_CAPS.cdrFloor, 1 - Math.max(0, cdrBonus));
  const wp = h.equip.weapon;
  const wClass = weaponClassOf(wp);
  const wDef = WEAPON_TYPES[wClass] || WEAPON_TYPES.sword;

  h.stats = {
    dmg: Math.round(dmg),
    armor: Math.round(armor),
    maxHp: Math.round(maxHp),
    maxStamina: Math.round(maxStamina),
    maxMana: Math.round(maxMana),
    manaRegen: +manaRegen.toFixed(1),
    crit: Math.min(STAT_CAPS.critGlobal, crit),
    critMul: +(1.75 + critDmg + (powers.has('titan') && critDmg === 0 ? 0.30 : 0)).toFixed(2),
    spd: clamp(spd, 4.0, 7.6),
    atkSpd: Math.min(STAT_CAPS.atkSpdGlobal, atkSpd),
    rangedAtkSpd: Math.min(STAT_CAPS.atkSpdGlobal, rangedAtkSpd),
    lifesteal: Math.min(STAT_CAPS.lifestealGlobal, lifesteal),
    skillBonus,
    spellBoltDmg,
    heavyDmg,
    backstabDmg: backstabDmg + (wDef.backstabBonus || 0),
    armorPen: Math.min(STAT_CAPS.armorPenGlobal, armorPen),
    block: shieldDisabled ? 0 : block,
    thorns,
    fireDmg, shockDmg, frostDmg,
    fireRes: Math.min(STAT_CAPS.resGlobal, fireRes),
    shockRes: Math.min(STAT_CAPS.resGlobal, shockRes),
    frostRes: Math.min(STAT_CAPS.resGlobal, frostRes),
    darkVision, noiseRed: Math.min(0.85, noiseRed), stealthSpdMul,
    dodgeDistMul, dodgeCdRed: Math.min(0.45, dodgeCdRed), dodgeInvuln, kbResist: Math.min(0.85, kbResist),
    potionEff, potionSpd: Math.min(0.75, potionSpd), torchDurMul, ammoCapMul, potCapBonus,
    lootGoldMul, luck,
    firstStrikeDmg, vsRoamerDmg, vsGuardianDmg, vsBossDmg,
    hitStamina, killStamina, staminaRegen,
    extraCharges, cdr, aoeMul, rangeBonus, spreadRed: Math.min(0.85, spreadRed),
    pierce, shoveMul, chargeSpd: Math.min(0.60, chargeSpd),
    wClass,
    weaponStyle: wDef.style,
    weaponDef: wDef,
    reach: wp ? (wp.reach || wDef.reach) : wDef.reach,
    powers,
    uniques,
    activeSets,
    setCounts,
    power: Math.round(dmg * 3 + armor * 2 + maxHp * 0.5 + crit * 120),
  };

  h.maxHp = h.stats.maxHp;
  h.maxStamina = h.stats.maxStamina;
  h.maxMana = h.stats.maxMana;
  h.manaRegen = h.stats.manaRegen;
  h.maxPotions = consumableStackCap(h, 'potion');
  if (fullHeal) {
    h.hp = h.maxHp;
    h.stamina = h.maxStamina;
    h.mana = h.maxMana;
  } else {
    h.hp = clamp(h.hp * (h.maxHp / oldMax), 1, h.maxHp);
    h.stamina = clamp(h.stamina === undefined ? h.maxStamina : h.stamina, 0, h.maxStamina);
    h.mana = clamp((h.mana === undefined ? h.maxMana : h.mana) * (h.maxMana / oldManaMax), 0, h.maxMana);
  }

  // 第 1 槽（索引 0）自动绑定主手武器专属武技，并记住切换前该武器的剩余充能以防切武器白嫖次数
  if (h.skillSlots && wDef.skill && SKILLS[wDef.skill]) {
    const prev0 = h.skillSlots[0];
    const weaponChanged = h._lastMainWeapon !== wp;
    const rank = (prev0 && prev0.id === wDef.skill) ? prev0.rank : 1;
    const maxC = heroSkillMaxCharges(h, wDef.skill, rank);
    if (!prev0 || prev0.id !== wDef.skill) {
      h.skillSlots[0] = { id: wDef.skill, rank };
    }
    if (h.skillCharges) {
      if (wp && Number.isInteger(wp._charges)) {
        h.skillCharges[0] = clamp(wp._charges, 0, maxC);
      } else if (weaponChanged || !prev0 || prev0.id !== wDef.skill) {
        h.skillCharges[0] = maxC;
      } else {
        h.skillCharges[0] = clamp(h.skillCharges[0] ?? maxC, 0, maxC);
      }
    }
    h._lastMainWeapon = wp || null;
  }
  if (h.skillSlots && h.skillCharges) {
    for (let si = 1; si < h.skillSlots.length; si++) {
      const s = h.skillSlots[si];
      if (!s) continue;
      const mc = heroSkillMaxCharges(h, s.id, s.rank || 1);
      if (mc > 0) h.skillCharges[si] = clamp(h.skillCharges[si] ?? mc, 0, mc);
    }
  }

  const I = KIT.item;
  if (I) {
    h.weapon = wp ? (I[wp.mesh] || I.blade) : I.blade;
    h.weaponTint = wp ? wp.tint : null;
    h.wScale = wp ? wp.wScale : 1.05;
    h.heavy = !!(wp && wp.heavy);
    h.staff = wClass === 'staff';

    const sh = shieldDisabled ? null : h.equip.shield;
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

export function swapWeaponSlot() {
  const h = G.hero;
  if (!h || !h.equip) return false;
  if (G.scene === 'raid' && (h.swapCd || 0) > 0) return false;
  if (!h.equip.weapon && !h.equip.weapon2) return false;
  if (h.equip.weapon && h.skillCharges) {
    h.equip.weapon._charges = h.skillCharges[0];
  }
  const tmp = h.equip.weapon || null;
  h.equip.weapon = h.equip.weapon2 || null;
  h.equip.weapon2 = tmp;
  if (G.scene === 'camp' && CAMP.equip) {
    CAMP.equip.weapon = h.equip.weapon;
    CAMP.equip.weapon2 = h.equip.weapon2;
  }
  if (G.scene === 'raid') h.swapCd = 0.4;
  recalcHeroStats(h, false);
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.65, p: 0.35 });
  const label = h.equip.weapon ? itemDisplayName(h.equip.weapon) : '空手';
  const rar = h.equip.weapon ? (RARITY[h.equip.weapon.rarity] || RARITY.common) : RARITY.common;
  addFloater(h.x, h.y + 1.85, h.z, '切换：' + label, rar.color, 1.0);
  return true;
}

export function equipItem(item, fromBagIndex = -1, targetSlot = null) {
  const h = G.hero;
  if (!h || !item) return false;
  const destSlot = (targetSlot === 'weapon2' && item.slot === 'weapon') ? 'weapon2' : item.slot;
  if (!EQUIP_SLOTS.includes(destSlot)) return false;
  const old = h.equip[destSlot];
  if (destSlot === 'weapon' && old && h.skillCharges) {
    old._charges = h.skillCharges[0];
  }
  const inRaid = G.scene === 'raid' && h.bag !== CAMP.stash;

  if (fromBagIndex >= 0 && inRaid) {
    syncBagGrid(h.bag);
    if (old) {
      const occ = buildBagOccupancy(h.bag, item);
      const [obw, obh] = itemBaseSize(old);
      let swapSpot = null;
      if (Number.isInteger(item.gx) && Number.isInteger(item.gy) && item.gx >= 0 && item.gy >= 0) {
        if (canPlaceInOcc(occ, item.gx, item.gy, obw, obh)) swapSpot = { gx: item.gx, gy: item.gy, rot: false };
        else if (obw !== obh && canPlaceInOcc(occ, item.gx, item.gy, obh, obw)) swapSpot = { gx: item.gx, gy: item.gy, rot: true };
      }
      if (!swapSpot) swapSpot = findFreeSpotInOcc(occ, old, true);
      if (swapSpot) {
        h.bag.splice(fromBagIndex, 1);
        old.gx = swapSpot.gx; old.gy = swapSpot.gy; old.rot = swapSpot.rot;
        h.bag.unshift(old);
      } else {
        const cand = h.bag.filter(x => x !== item).concat(old);
        const packed = bagUsedCells(h.bag, item) + itemCellCount(old) <= BAG_CAP ? packBagLayout(cand) : null;
        if (packed && packed.allFit) {
          h.bag.splice(fromBagIndex, 1);
          h.bag.unshift(old);
          for (const p of packed.placed) { p.it.gx = p.gx; p.it.gy = p.gy; p.it.rot = p.rot; }
        } else {
          BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.55 });
          addFloater(h.x, h.y + 1.8, h.z, '背包空间不足，无法换下 ' + old.name, '#ff8a7a', 1.05);
          return false;
        }
      }
    } else {
      h.bag.splice(fromBagIndex, 1);
    }
    clearItemGridPos(item);
    h.equip[destSlot] = item;
  } else {
    clearItemGridPos(item);
    h.equip[destSlot] = item;
    if (fromBagIndex >= 0) h.bag.splice(fromBagIndex, 1);
    if (old) {
      clearItemGridPos(old);
      if (inRaid) {
        if (!canFitInBag(h.bag, old) && h.bag.length > 0) {
          if (bagUsedCells(h.bag) + itemCellCount(old) <= BAG_CAP) {
            const packed = packBagLayout(h.bag.concat(old));
            if (packed.allFit) {
              for (const p of packed.placed) { p.it.gx = p.gx; p.it.gy = p.gy; p.it.rot = p.rot; }
              h.bag.unshift(old);
            }
          }
          if (!h.bag.includes(old)) {
            while (!canFitInBag(h.bag, old) && h.bag.length > 0) {
              const dropped = h.bag.pop();
              clearItemGridPos(dropped);
              spawnLoot(h.x, h.y, h.z, dropped, { quiet: true });
              addFloater(h.x, h.y + 1.85, h.z, '背包已满 · 丢弃 ' + itemDisplayName(dropped), '#ffd27a', 0.95);
            }
            if (!placeItemInBag(h.bag, old, { prepend: true })) h.bag.unshift(old);
          }
        } else {
          if (!placeItemInBag(h.bag, old, { prepend: true })) h.bag.unshift(old);
        }
      } else {
        if (fromBagIndex < 0 && h.bag.length >= BAG_CAP) {
          const dropped = h.bag.pop();
          G.gold += Math.max(8, Math.round((dropped.power || 0) * 0.25));
        }
        h.bag.unshift(old);
      }
    }
  }
  recalcHeroStats(h, false);
  BUS.emit('sfx', { name: 'buildDone', x: h.x, z: h.z, gain: 0.75, p: 0.4 });
  const rar = RARITY[item.rarity] || RARITY.common;
  fxTimed(4, h.x, h.y + 0.1, h.z, 3.6, 3.6, rar.rgb[0], rar.rgb[1], rar.rgb[2], 0.85, 0.45, { ground: true });
  addFloater(h.x, h.y + 1.9, h.z, (destSlot === 'weapon2' ? '副武器 ' : '装备 ') + itemDisplayName(item), rar.color, 1.15);
  return true;
}

export function equipSecondaryWeapon(item, fromBagIndex = -1) {
  return equipItem(item, fromBagIndex, 'weapon2');
}

function stashIncoming(it) {
  if (!it) return false;
  clearItemGridPos(it);
  if (CAMP.stash.length < stashCapOf(CAMP.up, CAMP.lvl)) {
    CAMP.stash.unshift(it);
    return true;
  }
  CAMP.gold += Math.round(calcSalvageGold(it) * sellMultOf(CAMP.up, CAMP.lvl));
  return false;
}

export function pickupGroundLoot(index) {
  if (index < 0 || index >= G.loot.length) return false;
  const d = G.loot[index];
  const h = G.hero;
  if (!h || !d) return false;
  const it = d.item;
  if (G.scene !== 'raid') {
    G.loot.splice(index, 1);
    d.alive = false;
    const stored = stashIncoming(it);
    if (it) {
      BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.7, p: 0.5 });
      addFloater(h.x, h.y + 1.8, h.z, (stored ? '入库 ' : '仓库已满 卖出 ') + itemDisplayName(it), RARITY[it.rarity] ? RARITY[it.rarity].color : '#e6dfd0', 0.95);
    }
    return true;
  }
  if (!it) {
    G.loot.splice(index, 1);
    d.alive = false;
    return true;
  }

  const [bw, bh] = itemBaseSize(it);

  // 消耗品自动堆叠进背包；空间不足时保留地面掉落物以便整理背包后再拾
  if (it.slot === 'consumable') {
    const origQty = it.qty || 1;
    const rem = addConsumableToBag(h, it.cid, origQty);
    const hasBow = !!(h.equip && h.equip.weapon && weaponClassOf(h.equip.weapon) === 'bow');
    const hint = (it.cid === 'arrow' && !hasBow) ? '（需装备短弓）' : '';
    if (rem <= 0) {
      G.loot.splice(index, 1);
      d.alive = false;
      BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.7, p: 0.5 });
      addFloater(h.x, h.y + 1.8, h.z, '拾取 ' + itemDisplayName(it) + hint, '#9ef2b8', 0.95);
      return true;
    }
    if (rem < origQty) {
      const def = CONSUMABLES[it.cid] || CONSUMABLES.potion;
      it.qty = rem;
      it.value = def.value * rem;
      it.power = it.value;
      BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.55, p: 0.5 });
      addFloater(h.x, h.y + 1.8, h.z, '部分拾取 · 剩余 ' + rem + ' 个留地', '#ffd27a', 0.95);
      return true;
    }
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '需要 ' + bw + '×' + bh + ' 空位 · 按 B 整理背包', '#ff8a7a', 1.0);
    return false;
  }

  const equippable = isGearSlot(it.slot);
  const cur = equippable ? h.equip[it.slot] : null;
  // V1.3：局内默认 G.autoEquip = false，不自动换装；仅当玩家手动开启 autoEquip 时才自动穿
  const shouldAuto = equippable && G.autoEquip === true && (!cur || it.power >= cur.power);
  if (shouldAuto) {
    G.loot.splice(index, 1);
    d.alive = false;
    equipItem(it);
    return true;
  }
  if (placeItemInBag(h.bag, it, { prepend: true })) {
    G.loot.splice(index, 1);
    d.alive = false;
    BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.7, p: 0.5 });
    const val = salvageValue(it);
    addFloater(h.x, h.y + 1.8, h.z, '入袋 ' + itemDisplayName(it) + (val > 0 ? ' (+' + val + '金)' : ''), RARITY[it.rarity] ? RARITY[it.rarity].color : '#e6dfd0', 1.0);
    return true;
  }
  // 背包放不下时不自动卖掉，保留地面让玩家自己取舍/整理腾格子
  BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
  const canFitAfterPack = bagUsedCells(h.bag) + bw * bh <= BAG_CAP;
  addFloater(
    h.x, h.y + 1.8, h.z,
    canFitAfterPack
      ? ('空位分散 · 按 B 整理背包可放 (' + bw + '×' + bh + ')')
      : ('背包已满 · 需腾出 ' + bw + '×' + bh + ' 格'),
    '#ff8a7a', 1.05,
  );
  return false;
}

// 营地里卖出和分解背包物品；局内禁止直接变现，需丢弃或带回营地
export function salvageItem(bagIndex) {
  const h = G.hero;
  if (!h || bagIndex < 0 || bagIndex >= h.bag.length) return false;
  if (G.scene === 'raid') {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '局内不可出售 · 请丢弃或带回营地卖', '#ff9b7a', 1.0);
    return false;
  }
  const it = h.bag[bagIndex];
  if (!it || it.questItem) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    return false;
  }
  h.bag.splice(bagIndex, 1);
  const val = salvageValue(it);
  G.gold += val;
  BUS.emit('sfx', { name: 'sell', x: h.x, z: h.z, gain: 0.65 });
  addFloater(h.x, h.y + 1.8, h.z, '+' + val + ' 金币', '#f4c842', 1.0);
  return true;
}

export function salvageLowRarity() {
  const h = G.hero;
  if (!h || !h.bag.length) return false;
  if (G.scene === 'raid') {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '局内不可分解 · 请使用丢弃腾格', '#ff9b7a', 1.0);
    return false;
  }
  let total = 0, cnt = 0;
  for (let i = h.bag.length - 1; i >= 0; i--) {
    const it = h.bag[i];
    if (isLowSalvageable(it)) {
      total += calcSalvageGold(it);
      h.bag.splice(i, 1);
      cnt++;
    }
  }
  if (cnt > 0) {
    G.gold += Math.round(total * sellMultOf(CAMP.up, CAMP.lvl));
    BUS.emit('sfx', { name: 'sell', x: h.x, z: h.z, gain: 0.8 });
    addFloater(h.x, h.y + 1.9, h.z, '分解 ' + cnt + ' 件 +' + total + '金', '#f4c842', 1.1);
    return true;
  }
  BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.4 });
  return false;
}

// 局内丢弃物品到脚下（不产生金币、可重新拾取）
export function dropBagItem(bagIndex) {
  const h = G.hero;
  if (!h || !h.bag || bagIndex < 0 || bagIndex >= h.bag.length) return null;
  const it = h.bag[bagIndex];
  if (!it || it.questItem) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    if (it && it.questItem) addFloater(h.x, h.y + 1.8, h.z, '任务核心不可丢弃', '#ff9b7a', 1.0);
    return null;
  }
  h.bag.splice(bagIndex, 1);
  clearItemGridPos(it);
  if (it.slot === 'consumable' && it.cid === 'potion') {
    h.potions = countBagConsumable(h, 'potion');
  }
  spawnLoot(h.x, h.y, h.z, it, { quiet: true });
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.5 });
  addFloater(h.x, h.y + 1.8, h.z, '丢弃 ' + itemDisplayName(it), '#d6c6ac', 0.95);
  return it;
}

// 一键丢弃背包里的普通/魔法低价值战利品到脚下（绝不丢裂隙钥匙、消耗品、技能书与任务物）
export function dropLowRarity() {
  const h = G.hero;
  if (!h || !h.bag || !h.bag.length) return 0;
  let cnt = 0;
  for (let i = h.bag.length - 1; i >= 0; i--) {
    const it = h.bag[i];
    if (!isLowSalvageable(it)) continue;
    h.bag.splice(i, 1);
    clearItemGridPos(it);
    const a = cnt * 1.15;
    spawnLoot(h.x + Math.cos(a) * 0.4, h.y, h.z + Math.sin(a) * 0.4, it, { quiet: true });
    cnt++;
  }
  if (cnt > 0) {
    BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.6 });
    addFloater(h.x, h.y + 1.9, h.z, '丢弃 ' + cnt + ' 件低价物品到地面', '#d6c6ac', 1.05);
  } else {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.4 });
  }
  return cnt;
}

export const BASIC_WEAPON_COST = 45;
const BASIC_WEAPON_IDS = new Set(['shortbow', 'greatsword', 'emberstaff', 'club', 'blade']);

// 在营地灰烬铁砧直购指定基础白装（定价高于最高回收价，避免倒卖刷金）
export function craftBasicWeapon(baseId = 'shortbow') {
  const h = G.hero;
  if (!h || G.scene !== 'camp' || !BASIC_WEAPON_IDS.has(baseId)) return null;
  if (CAMP.stash.length >= stashCapOf(CAMP.up, CAMP.lvl)) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.55 });
    addFloater(h.x, h.y + 1.8, h.z, '仓库已满，无法锻造', '#ff8a7a', 1.05);
    return null;
  }
  if (G.gold < BASIC_WEAPON_COST) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.55 });
    addFloater(h.x, h.y + 1.8, h.z, '金币不足 ' + BASIC_WEAPON_COST, '#ff8a7a', 1.05);
    return null;
  }
  G.gold -= BASIC_WEAPON_COST;
  const item = rollItem(0, 'common', 'weapon', baseId);
  CAMP.stash.unshift(item);
  BUS.emit('sfx', { name: 'hammer', x: h.x, z: h.z, gain: 0.85, p: 0.5 });
  addFloater(h.x, h.y + 2.0, h.z, '锻造 ' + itemDisplayName(item), RARITY.common.color, 1.15);
  return item;
}

export function gambleItem() {
  const h = G.hero;
  if (!h) return null;
  const inCamp = G.scene !== 'raid';
  const lv = inCamp ? (CAMP.unlockedFloor | 0) : G.level;
  const cost = calcGambleCost(lv);
  if (G.gold < cost) { BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.6 }); return null; }
  G.gold -= cost;
  const r = rnd();
  const rar = r < 0.06 ? 'set' : (r < 0.20 ? 'legendary' : (r < 0.62 ? 'rare' : 'magic'));
  const item = rollItem(lv, rar);
  if (inCamp) {
    const stored = stashIncoming(item);
    BUS.emit('sfx', { name: 'hammer', x: h.x, z: h.z, gain: 0.9, p: 0.6 });
    addFloater(h.x, h.y + 2.0, h.z, (stored ? '铸出 ' : '仓库已满 卖出 ') + item.name, RARITY[rar].color, 1.2);
    return item;
  }
  const fx = G.forge ? G.forge.x : h.x;
  const fz = G.forge ? G.forge.z : h.z;
  const fy = G.forge ? G.forge.y : h.y;
  spawnLoot(fx + rr(-0.6, 0.6), fy + 0.4, fz + rr(0.6, 1.3), item);
  BUS.emit('sfx', { name: 'hammer', x: fx, z: fz, gain: 0.9, p: 0.6 });
  addFloater(h.x, h.y + 2.0, h.z, '打造出 ' + item.name, RARITY[rar].color, 1.2);
  return item;
}

export function enhanceEquipped(slot) {
  const h = G.hero;
  if (!h || !EQUIP_SLOTS.includes(slot)) return false;
  const it = h.equip[slot];
  if (!it || it.enhance >= 5) { BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 }); return false; }
  const cost = calcEnhanceCost(it.enhance);
  if (G.gold < cost) { BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.6 }); return false; }
  G.gold -= cost;
  it.enhance++;
  if (it.dmg) it.dmg = Math.round(it.dmg * 1.15 + 2);
  if (it.armor) it.armor = Math.round(it.armor * 1.15 + 1);
  if (it.hp) it.hp = Math.round(it.hp * 1.15 + 6);
  if (!it.dmg && !it.armor && !it.hp) {
    if (it.staminaMax) it.staminaMax += 4;
    else if (it.skillBonus) it.skillBonus = +(it.skillBonus + 0.03).toFixed(2);
    else if (it.crit) it.crit = Math.min(STAT_CAPS.critItem, +(it.crit + 0.02).toFixed(2));
    else it.hp = 12;
  }
  it.power = itemPower(it);
  recalcHeroStats(h, false);
  BUS.emit('game:enhanced', { slot, item: it });
  BUS.emit('sfx', { name: 'hammer', x: h.x, z: h.z, gain: 0.95, p: 0.8 });
  fxSparks(h.x, h.y + 1.0, h.z, 16, 4.5, 2.8, 2.1, 0.6, { size: 0.06 });
  addFloater(h.x, h.y + 2.0, h.z, '强化成功 ' + itemDisplayName(it), '#ffd260', 1.2);
  return true;
}

export function unequipToBag(slot) {
  const h = G.hero;
  const it = h && h.equip ? h.equip[slot] : null;
  if (G.scene !== 'raid' || !it || !h.bag) return false;
  if (slot === 'weapon' && h.skillCharges) it._charges = h.skillCharges[0];
  if (!placeItemInBag(h.bag, it, { prepend: true })) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    const [bw, bh] = itemBaseSize(it);
    addFloater(h.x, h.y + 1.8, h.z, '背包空间不足 (' + bw + '×' + bh + ')', '#ff8a7a', 1.0);
    return false;
  }
  h.equip[slot] = null;
  recalcHeroStats(h, false);
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.55 });
  return true;
}

export function safeStoreEquip(slot) {
  const h = G.hero;
  const it = h && h.equip ? h.equip[slot] : null;
  if (G.scene !== 'raid' || !it || !h.safe) return false;
  if (slot === 'weapon' && h.skillCharges) it._charges = h.skillCharges[0];
  if (it.noSafe) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '任务核心不可放入保险箱', '#ff8a7a', 1.05);
    return false;
  }
  const free = h.safe.indexOf(null);
  if (free < 0) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '保险箱已满', '#ff8a7a', 1.0);
    return false;
  }
  h.equip[slot] = null;
  clearItemGridPos(it);
  h.safe[free] = it;
  recalcHeroStats(h, false);
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.55 });
  return true;
}

// 保险箱：阵亡时只有放在这里面的东西能带回营地；首领核心等关键任务物（noSafe）不可放入。
export function safeStore(bagIdx) {
  const h = G.hero;
  const it = h && h.bag ? h.bag[bagIdx] : null;
  if (G.scene !== 'raid' || !it || !h.safe) return false;
  if (it.noSafe) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '任务核心不可放入保险箱', '#ff8a7a', 1.05);
    return false;
  }
  const slot = h.safe.indexOf(null);
  if (slot < 0) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '保险箱已满', '#ff8a7a', 1.0);
    return false;
  }
  h.bag.splice(bagIdx, 1);
  clearItemGridPos(it);
  h.safe[slot] = it;
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.55 });
  return true;
}

export function safeTake(safeIdx) {
  const h = G.hero;
  const it = h && h.safe ? h.safe[safeIdx] : null;
  if (G.scene !== 'raid' || !it) return false;
  if (!placeItemInBag(h.bag, it, { prepend: true })) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    const [bw, bh] = itemBaseSize(it);
    addFloater(h.x, h.y + 1.8, h.z, '背包空间不足 (' + bw + '×' + bh + ')', '#ff8a7a', 1.0);
    return false;
  }
  h.safe[safeIdx] = null;
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.55 });
  return true;
}

// 计算本局带出战利品总值（背包 + 保险箱 + 局内金币），用于右上角 HUD 与撤离经验结算
export function calcRaidLootValue(h) {
  let total = G.raidGold || 0;
  if (!h) return total;
  for (const it of (h.bag || [])) if (it) total += salvageValue(it);
  for (const it of (h.safe || [])) if (it) total += salvageValue(it);
  return Math.round(total);
}
