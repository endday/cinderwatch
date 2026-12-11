// 可开的容器（含警报保险箱）与可搜刮尸体：V1.3 读条搜刮，打断保留一半进度。
import * as THREE from '../core/three.js';
import { TAU, clamp, rnd, rr } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { CONTAINERS, POI_CONTAINERS, RIFT_KEY, lootTimeMulOf, safeCapOf } from '../data/camp.js';
import { LEARNABLE_SKILL_IDS } from '../data/skills.js';
import { OIL_IDS, CONSUMABLES, RARITY } from '../data/items.js';
import { BH } from '../world/constants.js';
import { KIT } from '../render/rig.js';
import { FX, fxSparks, lightFlash } from '../render/fx.js';
import { G, CAMP } from './state.js';
import { fogExpAt, fogLiveAt } from './fog.js';
import { surfaceY, isWalkable } from './physics.js';
import { addFloater } from './combat-text.js';
import { dropArpgCoins } from './combat.js';
import { spawnLoot } from './loot.js';
import {
  rollItem, rollJunk, rollRandomJunk, rollConsumable, rollSkillBook, rollBossCore,
  weaponClassOf, isGearSlot, placeItemInBag, recalcHeroStats,
  addConsumableToBag, countBagConsumable, salvageValue, itemDisplayName, itemBaseSize,
  itemCellCount, bagUsedCells, BAG_CAP, clearItemGridPos,
} from './inventory.js';

const _lm = new THREE.Matrix4(), _lq = new THREE.Quaternion(), _lv = new THREE.Vector3(), _ls = new THREE.Vector3();
const _Y = new THREE.Vector3(0, 1, 0);

function heroHasBow(h) {
  if (!h) return false;
  if (h.equip && ((h.equip.weapon && weaponClassOf(h.equip.weapon) === 'bow') || (h.equip.weapon2 && weaponClassOf(h.equip.weapon2) === 'bow'))) return true;
  if (Array.isArray(h.bag)) {
    for (const it of h.bag) {
      if (it && it.slot === 'weapon' && weaponClassOf(it) === 'bow') return true;
    }
  }
  return false;
}

export function pickRandomConsumable(zone, hero = G.hero) {
  if ((zone === 'yellow' || zone === 'red') && rnd() < 0.16) {
    return rollConsumable(OIL_IDS[Math.floor(rnd() * OIL_IDS.length)], 1);
  }
  const r = rnd();
  if (heroHasBow(hero)) {
    if (r < 0.36) return rollConsumable('potion', 1);
    if (r < 0.64) return rollConsumable('torch', zone === 'red' ? 2 : 1);
    return rollConsumable('arrow', zone === 'green' ? 12 : 20);
  }
  if (r < 0.56) return rollConsumable('potion', 1);
  if (r < 0.92) return rollConsumable('torch', zone === 'red' ? 2 : 1);
  return rollConsumable('arrow', zone === 'green' ? 12 : 20);
}

function pickRandomSkillBook() {
  if (!LEARNABLE_SKILL_IDS.length) return null;
  const id = LEARNABLE_SKILL_IDS[Math.floor(rnd() * LEARNABLE_SKILL_IDS.length)];
  return rollSkillBook(id);
}

// 地图开始时放置容器（固定地图按三区 80/20 分布 + 激活警报保险箱；随机图沿用兼容模式）
export function scatterContainers(B, heroX, heroZ) {
  G.containers.length = 0;
  const put = (x, z, kind, nameOverride = null) => {
    const y = B ? surfaceY(B, x, z) : 0;
    const def = CONTAINERS[kind] || CONTAINERS.crate;
    const zone = B && B.zoneAt ? B.zoneAt(x, z) : 'green';
    G.containers.push({
      x, y, z, kind, zone, ry: rnd() * TAU, opened: false, _savedProg: 0,
      customName: nameOverride || null,
      lI: 0,
      lCol: kind === 'safe' ? 0xff5a30 : (kind === 'relic' ? 0xffc060 : 0xc09050),
      lx: x, ly: y + 1.0, lz: z, lseed: rnd() * 9,
      _glow: def.glow,
    });
  };

  const pickWalkableNear = (ax, az, rMin, rMax) => {
    for (let k = 0; k < 16; k++) {
      const a = rnd() * TAU, d = rMax > rMin ? rr(rMin, rMax) : rMin;
      const cx = ax + Math.cos(a) * d, cz = az + Math.sin(a) * d;
      if (Math.abs(cx) > BH - 4 || Math.abs(cz) > BH - 4) continue;
      if (B && (!isWalkable(B, cx, cz, 0.65) || (B.isBlockedByWall && B.isBlockedByWall(cx, cz, 1.0)))) continue;
      if (G.containers.some(other => Math.hypot(other.x - cx, other.z - cz) < 1.8)) continue;
      return [cx, cz];
    }
    return null;
  };

  // 警报保险箱（固定地图每局激活 1~2 个，至少 1 个在深区，紧邻首领/精英守卫）
  if (B && B.lay && Array.isArray(B.lay.activeSafes)) {
    for (const s of B.lay.activeSafes) {
      let sx = s.x, sz = s.z;
      if (B && !isWalkable(B, sx, sz, 0.6)) {
        const spot = pickWalkableNear(sx, sz, 1.2, 2.2);
        if (spot) { sx = spot[0]; sz = spot[1]; }
      }
      put(sx, sz, 'safe', s.name);
    }
  }

  const spawns = (B && B.mapDef && B.mapDef.spawns) || [];
  for (const poi of (B && B.pois) || []) {
    if (poi.type === 'keep') continue;
    const kinds = POI_CONTAINERS[poi.type] || ['crate'];
    let guard = null;
    if (spawns.length) {
      let bd = poi.flatR + 12;
      for (const sp of spawns) {
        if (sp.role !== 'boss' && sp.role !== 'elite') continue;
        const d = Math.hypot(sp.x - poi.x, sp.z - poi.z);
        if (d < bd) { bd = d; guard = sp; }
      }
    }
    for (const kind of kinds) {
      if (kind === 'relic') {
        const ax = guard ? guard.x : poi.x;
        const az = guard ? guard.z : poi.z;
        const maxR = guard ? 5.2 : Math.min(poi.flatR * 0.45, 5.0);
        const minR = guard ? 2.8 : Math.min(poi.flatR * 0.2, 2.5);
        const spot = pickWalkableNear(ax, az, minR, maxR);
        if (spot) {
          put(spot[0], spot[1], kind);
        } else {
          const a = rnd() * TAU;
          put(ax + Math.cos(a) * 3.5, az + Math.sin(a) * 3.5, kind);
        }
      } else {
        const a = rnd() * TAU, d = rr(poi.flatR * 0.35, poi.flatR * 0.85);
        put(poi.x + Math.cos(a) * d, poi.z + Math.sin(a) * d, kind);
      }
    }
  }

  // 沿道路两侧补足容器至约 45~52 个（野路旁不出圣物匣，避免无人看守）
  let wild = 0;
  const targetWild = B && B.mapDef ? 26 : 24;
  const roads = ((B && B.roads) || []).slice().sort(() => rnd() - 0.5);
  for (const rd of roads) {
    const pts = rd.pts;
    if (!pts || pts.length < 8) continue;
    for (let k = 0; k < 3 && wild < targetWild; k++) {
      const i = Math.floor(rr(3, pts.length - 3));
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)];
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1], l = Math.hypot(dx, dz) || 1;
      const side = rnd() < 0.5 ? -1 : 1, off = rr(2.4, 5.5);
      const x = pts[i][0] - (dz / l) * side * off, z = pts[i][1] + (dx / l) * side * off;
      if (Math.hypot(x - heroX, z - heroZ) < 10) continue;
      if (Math.abs(x) > BH - 6 || Math.abs(z) > BH - 6) continue;
      if (B && B.isBlockedByWall && B.isBlockedByWall(x, z, 3.0)) continue;
      if (B && !isWalkable(B, x, z, 0.7)) continue;
      const zone = B && B.zoneAt ? B.zoneAt(x, z) : 'green';
      const kind = zone === 'red' ? (rnd() < 0.5 ? 'coffin' : 'bones')
        : (zone === 'yellow' ? (rnd() < 0.4 ? 'coffin' : 'bones')
        : (rnd() < 0.62 ? 'crate' : 'bones'));
      put(x, z, kind);
      wild++;
    }
  }
  return G.containers.length;
}

export function hasLootLeft(t) {
  return !!(t && Array.isArray(t.items) && t.items.length > 0);
}

function itemLootSortScore(it) {
  if (!it) return -1;
  if (it.questItem) return 7;
  if (it.slot === 'junk' && it.junk === RIFT_KEY.id) return 6;
  if (it.rarity === 'legendary') return 5;
  if (it.rarity === 'set') return 4;
  if (it.rarity === 'rare') return 3;
  if (it.slot === 'skillbook') return 2.5;
  if (it.slot === 'consumable') return 2;
  if (it.rarity === 'magic') return 1;
  return 0;
}

function sortLootItems(items) {
  return (items || []).filter(Boolean).sort((a, b) => {
    const da = itemLootSortScore(a), db = itemLootSortScore(b);
    if (db !== da) return db - da;
    return salvageValue(b) - salvageValue(a);
  });
}

function emitContainerRevealFx(x, y, z, items) {
  if (!items || !items.length) return;
  const top = items[0];
  if (items.some(it => it.questItem)) {
    BUS.emit('sfx', { name: 'legendaryDrop', x, z, gain: 1.0, p: 0.7 });
    BUS.emit('ui:banner', { title: '◆ 发现首领核心 · 必须活着带出！', dur: 3.0, danger: true });
    BUS.emit('ui:lootFlash', { color: '#ff7043', dur: 0.9 });
  } else if (top.rarity === 'legendary') {
    BUS.emit('sfx', { name: 'legendaryDrop', x, z, gain: 0.95, p: 0.8 });
    BUS.emit('ui:banner', { title: '★ 发现暗金 · ' + top.name, dur: 2.6, danger: false });
    BUS.emit('ui:lootFlash', { color: '#ff9f43', dur: 0.8 });
  } else if (top.rarity === 'set') {
    BUS.emit('sfx', { name: 'setDrop', x, z, gain: 0.9, p: 0.85 });
    BUS.emit('ui:banner', { title: '✦ 发现套装 · ' + top.name, dur: 2.3, danger: false });
    BUS.emit('ui:lootFlash', { color: '#5cf0a0', dur: 0.65 });
  } else if (items.some(it => it.slot === 'junk' && it.junk === RIFT_KEY.id)) {
    BUS.emit('sfx', { name: 'setDrop', x, z, gain: 0.72, p: 0.9 });
    addFloater(x, y + 1.2, z, '发现裂隙钥匙!', '#6ee7ff', 1.15);
  } else if (top.rarity === 'rare') {
    BUS.emit('sfx', { name: 'coin', x, z, gain: 0.85, p: 0.9 });
  }
}

export function nearestContainer(h, range = 2.6) {
  let best = null, bestScore = Infinity;
  for (const c of G.containers) {
    if (!c || (c.opened && !hasLootLeft(c))) continue;
    const d = Math.hypot(h.x - c.x, h.z - c.z);
    if (d >= range) continue;
    const score = d - (!c.opened ? 0.6 : 0);
    if (score < bestScore) { bestScore = score; best = c; }
  }
  return best;
}

export function nearestCorpse(h, range = 2.6) {
  let best = null, bestScore = Infinity;
  for (const cp of (G.corpses || [])) {
    if (!cp || (cp.looted && !hasLootLeft(cp))) continue;
    const d = Math.hypot(h.x - cp.x, h.z - cp.z);
    if (d >= range) continue;
    const score = d - (!cp.looted ? 0.6 : 0);
    if (score < bestScore) { bestScore = score; best = cp; }
  }
  return best;
}

export function nearestChestGuard(c, range = 14) {
  if (!c) return null;
  let best = null, bd = range;
  for (const m of (G.mons || [])) {
    if (!m || m.dead || m.hp <= 0 || (m.dying || 0) > 0) continue;
    const isBoss = m.role === 'boss' || (m.def && m.def.boss);
    const isElite = m.role === 'elite' || !!m.elite;
    if (!isBoss && !isElite) continue;
    const d = Math.hypot(m.x - c.x, m.z - c.z);
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}

function buildSweetSpots(kind, dur, startRatio = 0) {
  if (!(dur >= 1.2)) return null;
  const spots = kind === 'safe'
    ? [
        { pos: rr(0.26, 0.36), half: 0.08, used: false, result: null },
        { pos: rr(0.62, 0.74), half: 0.08, used: false, result: null },
      ]
    : [{ pos: rr(0.36, 0.68), half: 0.10, used: false, result: null }];
  if (startRatio > 0) {
    for (const s of spots) {
      if (s.pos + s.half <= startRatio) s.used = true;
    }
  }
  return spots;
}

function fanDropItems(cx, cy, cz, items) {
  const n = items.length;
  if (!n) return;
  const baseAng = rnd() * TAU;
  for (let i = 0; i < n; i++) {
    const it = items[i];
    if (!it) continue;
    const ang = baseAng + (i / n) * TAU + rr(-0.18, 0.18);
    const off = n > 1 ? 0.42 : 0.25;
    const drop = spawnLoot(cx + Math.cos(ang) * off, cy, cz + Math.sin(ang) * off, it);
    if (drop && n > 1) {
      const spd = rr(1.6, 2.7);
      drop.vx = Math.cos(ang) * spd;
      drop.vz = Math.sin(ang) * spd;
    }
  }
}

export function tryChannelSweetSpot() {
  const ch = G.channel;
  if (!ch || ch.kind === 'potion' || G.phase !== 'play' || !Array.isArray(ch.sweetSpots)) return null;
  const dur = Math.max(0.1, ch.dur || 1.2);
  const u = clamp(ch.t / dur, 0, 1);
  const tPos = ch.target || G.hero || { x: 0, y: 0, z: 0 };
  const tx = tPos.x || 0, ty = tPos.y || 0, tz = tPos.z || 0;

  for (const s of ch.sweetSpots) {
    if (!s.used && Math.abs(u - s.pos) <= s.half) {
      s.used = true;
      s.result = 'ok';
      ch.t = Math.min(dur, ch.t + dur * 0.25);
      ch.flashT = 0.35;
      ch.flashOk = true;
      fxSparks(tx, ty + 0.55, tz, 12, 4.2, 3.0, 2.4, 0.7, { size: 0.055, grav: 5, life: 0.45 });
      BUS.emit('sfx', { name: 'lockClick', x: tx, z: tz, gain: 0.85, p: 0.7 });
      addFloater(tx, ty + 1.45, tz, '完美撬锁! -25%', '#ffe26a', 1.12);
      return 'ok';
    }
  }
  if (ch.t < 0.12) return null;
  const nextSpot = ch.sweetSpots.find(s => !s.used && s.pos + s.half > u);
  if (!nextSpot) return null;
  nextSpot.used = true;
  nextSpot.result = 'miss';
  ch.t = Math.max(0, ch.t - 0.25);
  ch.flashT = 0.35;
  ch.flashOk = false;
  BUS.emit('noise', { x: tx, z: tz, r: 18, kind: 'lockFail' });
  BUS.emit('sfx', { name: 'uiDeny', x: tx, z: tz, gain: 0.7, p: 0.3 });
  addFloater(tx, ty + 1.45, tz, '失手惊响!', '#ff7a6a', 1.05);
  return 'miss';
}

// 开始读条开箱（支持已开残留容器直接重开、警报保险箱 6 秒破解 + 40 米拉警报，以及中断保留一半进度）
export function beginOpenContainer(c) {
  if (!c || G.channel || G.phase !== 'play') return false;
  const def = CONTAINERS[c.kind] || CONTAINERS.crate;
  if (c.opened) {
    if (!hasLootLeft(c)) return false;
    BUS.emit('sfx', { name: 'uiClick', x: c.x, z: c.z, gain: 0.55 });
    BUS.emit('ui:openLoot', { kind: 'container', target: c, name: c.customName || def.name });
    return true;
  }
  const dur = +((def.channel || 1.2) * lootTimeMulOf(CAMP.lvl || 1)).toFixed(2);
  const startT = (c._savedProg || 0) * dur;
  const chKind = c.kind === 'safe' ? 'safe' : 'container';
  G.channel = {
    kind: chKind,
    t: startT,
    dur,
    target: c,
    label: (c.kind === 'safe' ? '破解 ' : '搜刮 ') + (c.customName || def.name),
    noiseR: 6,
    noiseAcc: 0,
    sweetSpots: buildSweetSpots(chKind, dur, startT / Math.max(0.1, dur)),
    flashT: 0,
    flashOk: false,
    onDone: target => openContainer(target),
  };
  if (c.kind === 'relic' || c.kind === 'safe') {
    for (const m of (G.mons || [])) {
      if (!m || m.dead || m.hp <= 0 || (m.dying || 0) > 0) continue;
      const isBoss = m.role === 'boss' || (m.def && m.def.boss);
      const isElite = m.role === 'elite' || !!m.elite;
      const isGuard = isBoss || isElite || m.role === 'guardian';
      if (!isGuard) continue;
      if (Math.hypot(m.x - c.x, m.z - c.z) <= 16) {
        const wasCombat = m.aiState === 'combat' && m.aggro;
        m.aggro = true;
        m.aiState = 'combat';
        m.alert = 100;
        if (!wasCombat && (isBoss || isElite)) {
          addFloater(m.x, m.y + 1.6, m.z, (isBoss ? '首领' : '精英') + '惊醒！', '#ff6b4a', 1.15);
        }
      }
    }
  }
  if (c.kind === 'safe') {
    BUS.emit('noise', { x: c.x, z: c.z, r: def.alarm || 40, kind: 'alarm' });
    BUS.emit('sfx', { name: 'horn', x: c.x, z: c.z, gain: 0.95, p: 0.4 });
    BUS.emit('ui:banner', { title: '警报拉响！40 米内的敌人正在赶来', dur: 2.6, danger: true });
  } else {
    BUS.emit('noise', { x: c.x, z: c.z, r: 6, kind: 'container' });
  }
  return true;
}

export function openContainer(c) {
  if (!c || c.opened) return false;
  const def = CONTAINERS[c.kind] || CONTAINERS.crate;
  c.opened = true;
  c.lI = 0;
  c._savedProg = 0;
  if (G.raidLog) G.raidLog.boxes = (G.raidLog.boxes || 0) + 1;
  BUS.emit('sfx', { name: 'hammer', x: c.x, z: c.z, gain: 0.9, p: 0.4 });
  fxSparks(c.x, c.y + 0.35, c.z, 12, 3.6, 2.6, 2.0, 0.6, { size: 0.06 });

  const lv = G.level;
  const zone = c.zone || (G.B && G.B.zoneAt ? G.B.zoneAt(c.x, c.z) : 'green');
  const toDrop = [];
  const drop = item => {
    if (!item) return;
    toDrop.push(item);
    if (item.slot === 'weapon' && weaponClassOf(item) === 'bow') {
      toDrop.push(rollConsumable('arrow', 16));
    }
  };
  const zoneBonus = zone === 'red' ? 2 : ((zone === 'yellow' || zone === 'amber') ? 1 : 0);
  const effLv = lv + zoneBonus;
  const luck = (G.hero && G.hero.stats && G.hero.stats.luck) || 0;
  dropArpgCoins(c.x, c.y + 0.4, c.z, Math.round(rr(def.gold[0], def.gold[1]) * (1 + lv * 0.15) * (1 + ((G.hero && G.hero.stats && G.hero.stats.lootGoldMul) || 0))), 5);

  const nJunk = Math.round(rr(def.junk[0], def.junk[1]));
  for (let i = 0; i < nJunk; i++) drop(rollRandomJunk(lv, zone !== 'green' || rnd() < 0.2 + luck, zone));

  // 装备掉落：外围最高稀有；深区/高价值点有套装与暗金概率，luck 提升稀有度偏向
  const surprise = zone === 'green' && rnd() < (0.03 + luck * 0.25);
  if (surprise) {
    drop(rollItem(effLv, 'rare'));
  } else if (rnd() < def.gear + luck * 0.35) {
    if (zone !== 'green' && rnd() < (def.setChance || 0) + luck * 0.12) {
      drop(rollItem(effLv, 'set'));
    } else {
      const r = rnd() + luck * 0.45, gr = def.gearRarity;
      let rar = r < gr[0] ? 'magic' : (r < gr[0] + gr[1] ? 'rare' : 'legendary');
      if (zone === 'green' && rar === 'legendary') rar = 'rare';
      drop(rollItem(effLv, rar));
    }
  }
  if (def.bonusRares) {
    for (let k = 0; k < def.bonusRares; k++) drop(rollItem(effLv, 'rare'));
  }

  if (rnd() < (def.key || 0)) drop(rollJunk(RIFT_KEY.id, lv));
  if (rnd() < (def.consumable || 0)) drop(pickRandomConsumable(zone, G.hero));
  if (c.kind === 'safe') drop(rollConsumable('potion', 2));
  if (rnd() < (def.skillBook || 0)) drop(pickRandomSkillBook());
  c.items = sortLootItems(toDrop);
  c.lI = c.items.length ? 6 : 0;

  if (c.kind === 'relic' || c.kind === 'coffin' || c.kind === 'safe') {
    lightFlash(c.x, c.y + 1.2, c.z, c.kind === 'safe' ? 0xff7040 : 0xffc060, 300, 0.6, 16);
  }
  addFloater(c.x, c.y + 1.2, c.z, '打开 ' + (c.customName || def.name), '#f4c842', 1.05);
  emitContainerRevealFx(c.x, c.y, c.z, c.items);
  if (c.items.length > 0) {
    BUS.emit('ui:openLoot', { kind: 'container', target: c, name: c.customName || def.name });
  }
  return true;
}

// 开始读条搜刮尸体（驻守者/精英 1.5s，首领 2.0s；已有残留物时免读条直开）
export function beginLootCorpse(cp) {
  if (!cp || G.channel || G.phase !== 'play') return false;
  if (cp.looted) {
    if (!hasLootLeft(cp)) return false;
    BUS.emit('sfx', { name: 'uiClick', x: cp.x, z: cp.z, gain: 0.55 });
    BUS.emit('ui:openLoot', { kind: 'corpse', target: cp, name: cp.name || '遗骸' });
    return true;
  }
  const dur = +((cp.channel || 1.5) * lootTimeMulOf(CAMP.lvl || 1)).toFixed(2);
  const startT = (cp._savedProg || 0) * dur;
  G.channel = {
    kind: 'corpse',
    t: startT,
    dur,
    target: cp,
    label: '搜刮 ' + (cp.name || '遗骸'),
    noiseR: 6,
    noiseAcc: 0,
    sweetSpots: buildSweetSpots('corpse', dur, startT / Math.max(0.1, dur)),
    flashT: 0,
    flashOk: false,
    onDone: target => lootCorpse(target),
  };
  BUS.emit('noise', { x: cp.x, z: cp.z, r: 6, kind: 'corpse' });
  return true;
}

export function lootCorpse(cp) {
  if (!cp || cp.looted) return false;
  cp.looted = true;
  cp.lI = 0;
  cp._savedProg = 0;
  const lv = G.level;
  const toDrop = [];
  const drop = item => {
    if (!item) return;
    toDrop.push(item);
    if (item.slot === 'weapon' && weaponClassOf(item) === 'bow') {
      toDrop.push(rollConsumable('arrow', 16));
    }
  };
  BUS.emit('sfx', { name: 'hammer', x: cp.x, z: cp.z, gain: 0.85, p: 0.5 });

  const zone = G.B && G.B.zoneAt ? G.B.zoneAt(cp.x, cp.z) : 'yellow';
  const effLv = lv + (zone === 'red' ? 2 : ((zone === 'yellow' || zone === 'amber') ? 1 : 0));
  const goldMul = 1 + ((G.hero && G.hero.stats && G.hero.stats.lootGoldMul) || 0);

  if (cp.role === 'playerCorpse') {
    const h = G.hero;
    let equippedCnt = 0;
    let bagCnt = 0;
    const overflow = [];
    for (const it of (cp.playerItems || [])) {
      if (!it) continue;
      if (h && isGearSlot(it.slot) && h.equip && !h.equip[it.slot]) {
        h.equip[it.slot] = it;
        equippedCnt++;
      } else if (h && h.bag && placeItemInBag(h.bag, it, { prepend: true })) {
        bagCnt++;
      } else {
        clearItemGridPos(it);
        overflow.push(it);
      }
    }
    if (h && equippedCnt > 0) recalcHeroStats(h, false);
    cp.items = sortLootItems(overflow);
    cp.lI = cp.items.length ? 6 : 0;
    CAMP.corpse = null;
    BUS.emit('camp:save');
    BUS.emit('sfx', { name: 'buildDone', x: cp.x, z: cp.z, gain: 0.9, p: 0.6 });
    const leftHint = cp.items.length > 0 ? (' · 余 ' + cp.items.length + ' 件留遗骸中') : '';
    BUS.emit('ui:banner', { title: '✦ 已取回先遣遗骸装备（穿戴 ' + equippedCnt + ' 件 / 入袋 ' + bagCnt + ' 件' + leftHint + '）', dur: 2.8, danger: false });
    if (cp.items.length > 0) {
      BUS.emit('ui:openLoot', { kind: 'corpse', target: cp, name: cp.name || '先遣遗骸' });
    }
    return true;
  } else if (cp.role === 'boss') {
    dropArpgCoins(cp.x, cp.y + 0.6, cp.z, Math.round(180 * goldMul), 12);
    drop(rollBossCore()); // 必掉首领核心（不可进保险箱）
    drop(rollItem(effLv, rnd() < 0.25 ? 'set' : 'legendary'));
    if (rnd() < 0.5) drop(rollItem(effLv, 'legendary'));
    else drop(rollItem(effLv, 'rare'));
    drop(rollJunk(RIFT_KEY.id, lv));
    drop(pickRandomSkillBook());
    addFloater(cp.x, cp.y + 1.3, cp.z, '搜刮首领遗骸', '#ff9f43', 1.25);
  } else if (cp.role === 'elite') {
    dropArpgCoins(cp.x, cp.y + 0.5, cp.z, Math.round(rr(45, 90) * goldMul), 6);
    drop(rollItem(effLv, rnd() < 0.12 ? 'set' : (rnd() < 0.35 ? 'legendary' : 'rare')));
    if (rnd() < 0.18) drop(rollJunk(RIFT_KEY.id, lv));
    if (rnd() < 0.12) drop(pickRandomSkillBook());
    drop(rollRandomJunk(lv, true, zone));
    addFloater(cp.x, cp.y + 1.2, cp.z, '搜刮精英遗骸', '#ffd666', 1.1);
  } else {
    dropArpgCoins(cp.x, cp.y + 0.4, cp.z, Math.round(rr(18, 42) * goldMul), 4);
    if (rnd() < 0.70) drop(rollItem(effLv, rnd() < 0.40 ? 'rare' : 'magic'));
    if (rnd() < 0.50) drop(rollRandomJunk(lv, true, zone));
    addFloater(cp.x, cp.y + 1.1, cp.z, '搜刮驻守者遗骸', '#e6d5b2', 1.0);
  }
  cp.items = sortLootItems(toDrop);
  cp.lI = cp.items.length ? 8 : 0;
  emitContainerRevealFx(cp.x, cp.y, cp.z, cp.items);
  if (cp.items.length > 0) {
    BUS.emit('ui:openLoot', { kind: 'corpse', target: cp, name: cp.name || '遗骸' });
  }
  return true;
}

function syncTargetEmptyState(target) {
  if (!target) return;
  if (!hasLootLeft(target)) target.lI = 0;
}

// 塔科夫式容器拿取：支持直存保险箱、满包直接换装互换、消耗品堆叠与普通入袋
export function takeContainerItem(target, idx, opts = {}) {
  const h = G.hero;
  if (!target || !Array.isArray(target.items) || idx < 0 || idx >= target.items.length || !h) return { ok: false };
  const it = target.items[idx];
  if (!it) {
    target.items.splice(idx, 1);
    syncTargetEmptyState(target);
    return { ok: false };
  }
  const quiet = !!opts.quiet;

  if (opts.toSafe) {
    if (it.noSafe || it.questItem) {
      if (!quiet) {
        BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
        addFloater(h.x, h.y + 1.8, h.z, '该物品不可放入保险箱', '#ff9b7a', 1.0);
      }
      return { ok: false, reason: 'noSafe' };
    }
    const si = Array.isArray(h.safe) ? h.safe.findIndex(x => !x) : -1;
    if (si < 0) {
      if (!quiet) {
        BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
        addFloater(h.x, h.y + 1.8, h.z, '保险箱已满', '#ff8a7a', 1.0);
      }
      return { ok: false, reason: 'safeFull' };
    }
    clearItemGridPos(it);
    h.safe[si] = it;
    target.items.splice(idx, 1);
    syncTargetEmptyState(target);
    if (!quiet) {
      BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.72, p: 0.65 });
      addFloater(h.x, h.y + 1.8, h.z, '直存保险箱 ' + itemDisplayName(it), '#8ff2c0', 1.0);
    }
    return { ok: true, where: 'safe', item: it };
  }

  const [bw, bh] = itemBaseSize(it);

  if (it.slot === 'consumable') {
    const origQty = it.qty || 1;
    const rem = addConsumableToBag(h, it.cid, origQty);
    if (rem <= 0) {
      target.items.splice(idx, 1);
      syncTargetEmptyState(target);
      if (it.cid === 'potion') h.potions = Math.max(h.potions || 0, countBagConsumable(h, 'potion'));
      if (!quiet) {
        BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.7, p: 0.5 });
        addFloater(h.x, h.y + 1.8, h.z, '拿取 ' + itemDisplayName(it), '#9ef2b8', 0.95);
      }
      return { ok: true, where: 'bag', item: it };
    }
    if (rem < origQty) {
      const def = CONSUMABLES[it.cid];
      it.qty = rem;
      if (def) { it.value = def.value * rem; it.power = it.value; }
      if (it.cid === 'potion') h.potions = Math.max(h.potions || 0, countBagConsumable(h, 'potion'));
      syncTargetEmptyState(target);
      if (!quiet) {
        BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.55, p: 0.5 });
        addFloater(h.x, h.y + 1.8, h.z, '部分拿取 · 余 ' + rem + ' 留容器', '#ffd27a', 0.95);
      }
      return { ok: true, partial: true, where: 'bag', item: it };
    }
    if (!quiet) {
      BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
      addFloater(h.x, h.y + 1.8, h.z, '背包无 ' + bw + '×' + bh + ' 空位', '#ff8a7a', 1.0);
    }
    return { ok: false, reason: 'full' };
  }

  const equippable = isGearSlot(it.slot);
  const cur = equippable && h.equip ? h.equip[it.slot] : null;
  const shouldEquip = !!(opts.equip && equippable)
    || (!opts.noAutoEquip && equippable && G.autoEquip === true && (!cur || (it.power || 0) >= (cur.power || 0)));
  if (shouldEquip && h.equip) {
    const old = h.equip[it.slot] || null;
    clearItemGridPos(it);
    h.equip[it.slot] = it;
    if (old) {
      clearItemGridPos(old);
      target.items[idx] = old;
    } else {
      target.items.splice(idx, 1);
    }
    recalcHeroStats(h, false);
    syncTargetEmptyState(target);
    if (!quiet) {
      BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.75, p: 0.55 });
      addFloater(h.x, h.y + 1.8, h.z, (old ? '替换穿戴 ' : '装备 ') + itemDisplayName(it), RARITY[it.rarity]?.color || '#e6dfd0', 1.05);
    }
    return { ok: true, where: 'equip', item: it, swapped: old };
  }

  clearItemGridPos(it);
  if (placeItemInBag(h.bag, it, { prepend: true })) {
    target.items.splice(idx, 1);
    syncTargetEmptyState(target);
    if (!quiet) {
      BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.7, p: 0.5 });
      const val = salvageValue(it);
      addFloater(h.x, h.y + 1.8, h.z, '拿取 ' + itemDisplayName(it) + (val > 0 ? ' (+' + val + '金)' : ''), RARITY[it.rarity]?.color || '#e6dfd0', 0.98);
    }
    return { ok: true, where: 'bag', item: it };
  }

  const canFitAfterPack = bagUsedCells(h.bag) + itemCellCount(it) <= BAG_CAP;
  if (!quiet) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(
      h.x, h.y + 1.8, h.z,
      canFitAfterPack ? ('空位分散 · 点「整理」可放 (' + bw + '×' + bh + ')') : ('背包已满 · 需腾出 ' + bw + '×' + bh + ' 格'),
      '#ff8a7a', 1.0,
    );
  }
  return { ok: false, reason: canFitAfterPack ? 'fragmented' : 'full' };
}

export function takeAllContainerItems(target) {
  const h = G.hero;
  if (!target || !Array.isArray(target.items) || !h) return { taken: 0, left: 0 };
  let i = 0;
  let taken = 0;
  while (i < target.items.length) {
    const beforeLen = target.items.length;
    const res = takeContainerItem(target, i, { quiet: true, noAutoEquip: G.autoEquip !== true });
    if (res && res.ok) {
      taken++;
      if (target.items.length === beforeLen) i++; // 部分堆叠未清完时继续下一格
    } else {
      i++;
    }
  }
  syncTargetEmptyState(target);
  const left = target.items.length;
  if (taken > 0) {
    BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.8, p: 0.6 });
    addFloater(h.x, h.y + 1.85, h.z, '一键拿取 ' + taken + ' 件' + (left ? (' · 余 ' + left + ' 件放不下') : ''), left ? '#ffd27a' : '#8ff2c0', 1.05);
  } else if (left > 0) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.85, h.z, '背包已满 · 请先整理或将低价物放入容器', '#ff8a7a', 1.0);
  }
  return { taken, left };
}

export function putBagItemToContainer(target, bagIdx) {
  const h = G.hero;
  if (!target || !h || !h.bag || bagIdx < 0 || bagIdx >= h.bag.length) return null;
  const it = h.bag[bagIdx];
  if (!it || it.questItem) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    if (it && it.questItem) addFloater(h.x, h.y + 1.8, h.z, '任务核心不可放回容器', '#ff9b7a', 1.0);
    return null;
  }
  h.bag.splice(bagIdx, 1);
  clearItemGridPos(it);
  if (it.slot === 'consumable' && it.cid === 'potion') {
    h.potions = countBagConsumable(h, 'potion');
  }
  if (!Array.isArray(target.items)) target.items = [];
  target.items.push(it);
  target.lI = Math.max(target.lI || 0, 6);
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.55 });
  addFloater(h.x, h.y + 1.8, h.z, '放入容器 ' + itemDisplayName(it), '#d6c6ac', 0.95);
  return it;
}

// 每帧调用：画出探索过且离英雄不远的容器和尸体。
export function drawContainers() {
  const h = G.hero;
  for (const c of G.containers) {
    // 拐角后面看不见未开容器；已开有余留物保持弱提示，已空留在已探索记忆里
    const hasLeft = !!(c.opened && hasLootLeft(c));
    const vis = (c.opened && !hasLeft) ? fogExpAt(c.x, c.z) : Math.max(fogLiveAt(c.x, c.z), fogExpAt(c.x, c.z) * 0.5);
    if (vis < 0.14) continue;
    if (h && Math.hypot(c.x - h.x, c.z - h.z) > 70) continue;
    const def = CONTAINERS[c.kind] || CONTAINERS.crate;
    c.lx = c.x; c.ly = c.y + 1.0; c.lz = c.z;
    c.lI = (c.opened && !hasLeft) ? 0 : (hasLeft ? 6 : (c.kind === 'safe' ? 30 : c.kind === 'relic' ? 22 : c.kind === 'coffin' ? 12 : 0));
    _lq.setFromAxisAngle(_Y, c.ry);
    _lm.compose(_lv.set(c.x, c.y, c.z), _lq, _ls.set(c.kind === 'safe' ? 1.25 : 1, c.kind === 'safe' ? 1.25 : 1, c.kind === 'safe' ? 1.25 : 1));
    if (KIT.smashChest) {
      const tint = !c.opened ? def.tint : (hasLeft ? [0.85, 0.75, 0.55] : [0.45, 0.45, 0.5]);
      KIT.smashChest.put(_lm, (c.opened && !hasLeft) ? 0 : 0.12 + 0.12 * Math.sin(G.t * 4 + c.x), tint);
    }
    if (fogLiveAt(c.x, c.z) >= 0.14) {
      if (!c.opened) {
        const p = 0.75 + 0.25 * Math.sin(G.t * 4 + c.z);
        FX.add.push(c.x, c.y + 0.45, c.z, 1.1 * p, 1.1 * p, 0, 0, def.tint[0] * 1.6, def.tint[1] * 1.6, def.tint[2] * 1.6, 0.22, 2, 0, 0, 0);
        FX.segs.push(c.x, c.y + 0.08, c.z, 0.05 * p, c.x, c.y + 0.4 + def.glow * 14, c.z, 0.012, def.tint[0] * 1.5, def.tint[1] * 1.5, def.tint[2] * 1.5, 0.5);
      } else if (hasLeft) {
        FX.segs.push(c.x, c.y + 0.08, c.z, 0.032, c.x, c.y + 0.9, c.z, 0.01, 1.1, 0.9, 0.5, 0.34);
      }
    }
  }

  for (const cp of (G.corpses || [])) {
    const hasLeft = !!(cp && cp.looted && hasLootLeft(cp));
    if (!cp || (cp.looted && !hasLeft)) continue;
    if (cp.role !== 'playerCorpse' && fogLiveAt(cp.x, cp.z) < 0.14) continue;
    const p = 0.78 + 0.22 * Math.sin(G.t * 5 + cp.lseed);
    const col = cp.role === 'playerCorpse'
      ? [0.7, 2.5, 2.9]
      : (cp.role === 'boss' ? [2.8, 1.4, 0.3] : (cp.role === 'elite' ? [2.4, 1.8, 0.5] : [1.8, 1.5, 0.9]));
    if (!cp.looted) {
      FX.add.push(cp.x, cp.y + 0.12, cp.z, 1.25 * p, 1.25 * p, 0, 0, col[0], col[1], col[2], 0.65, 4, 0, 0.5, 1);
      FX.segs.push(cp.x, cp.y + 0.1, cp.z, 0.05, cp.x, cp.y + (cp.role === 'playerCorpse' ? 2.8 : (cp.role === 'boss' ? 2.4 : 1.3)), cp.z, 0.015, col[0], col[1], col[2], 0.6);
    } else {
      FX.segs.push(cp.x, cp.y + 0.1, cp.z, 0.032, cp.x, cp.y + 0.85, cp.z, 0.01, col[0] * 0.7, col[1] * 0.7, col[2] * 0.7, 0.36);
    }
  }
}
