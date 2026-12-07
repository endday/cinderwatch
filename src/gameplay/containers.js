// 可开的容器（含警报保险箱）与可搜刮尸体：V1.3 读条搜刮，打断保留一半进度。
import * as THREE from '../core/three.js';
import { TAU, rnd, rr } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { CONTAINERS, POI_CONTAINERS, RIFT_KEY, lootTimeMulOf } from '../data/camp.js';
import { LEARNABLE_SKILL_IDS } from '../data/skills.js';
import { BH } from '../world/constants.js';
import { KIT } from '../render/rig.js';
import { FX, fxSparks, lightFlash } from '../render/fx.js';
import { G, CAMP } from './state.js';
import { fogExpAt, fogLiveAt } from './fog.js';
import { surfaceY, isWalkable } from './physics.js';
import { addFloater } from './combat-text.js';
import { dropArpgCoins } from './combat.js';
import { spawnLoot } from './loot.js';
import { rollItem, rollJunk, rollRandomJunk, rollConsumable, rollSkillBook, rollBossCore, weaponClassOf } from './inventory.js';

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

export function nearestContainer(h, range = 2.6) {
  let best = null, bd = range;
  for (const c of G.containers) {
    if (c.opened) continue;
    const d = Math.hypot(h.x - c.x, h.z - c.z);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

export function nearestCorpse(h, range = 2.6) {
  let best = null, bd = range;
  for (const cp of (G.corpses || [])) {
    if (!cp || cp.looted) continue;
    const d = Math.hypot(h.x - cp.x, h.z - cp.z);
    if (d < bd) { bd = d; best = cp; }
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

// 开始读条开箱（支持警报保险箱 6 秒破解 + 40 米拉警报，圣物匣/保险箱惊醒附近守卫，以及中断保留一半进度）
export function beginOpenContainer(c) {
  if (!c || c.opened || G.channel || G.phase !== 'play') return false;
  const def = CONTAINERS[c.kind] || CONTAINERS.crate;
  const dur = +((def.channel || 1.2) * lootTimeMulOf(CAMP.lvl || 1)).toFixed(2);
  const startT = (c._savedProg || 0) * dur;
  G.channel = {
    kind: c.kind === 'safe' ? 'safe' : 'container',
    t: startT,
    dur,
    target: c,
    label: (c.kind === 'safe' ? '破解 ' : '搜刮 ') + (c.customName || def.name),
    noiseR: 6,
    noiseAcc: 0,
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
  const drop = item => {
    if (!item) return;
    spawnLoot(c.x + rr(-0.7, 0.7), c.y + 0.35, c.z + rr(-0.6, 0.6), item);
    if (item.slot === 'weapon' && weaponClassOf(item) === 'bow') {
      spawnLoot(c.x + rr(-0.7, 0.7), c.y + 0.35, c.z + rr(-0.6, 0.6), rollConsumable('arrow', 16));
    }
  };
  const zoneBonus = zone === 'red' ? 2 : (zone === 'amber' ? 1 : 0);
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

  if (c.kind === 'relic' || c.kind === 'coffin' || c.kind === 'safe') {
    lightFlash(c.x, c.y + 1.2, c.z, c.kind === 'safe' ? 0xff7040 : 0xffc060, 300, 0.6, 16);
  }
  addFloater(c.x, c.y + 1.2, c.z, '打开 ' + (c.customName || def.name), '#f4c842', 1.05);
  return true;
}

// 开始读条搜刮尸体（驻守者/精英 1.5s，首领 2.0s）
export function beginLootCorpse(cp) {
  if (!cp || cp.looted || G.channel || G.phase !== 'play') return false;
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
  const drop = item => {
    if (!item) return;
    spawnLoot(cp.x + rr(-0.7, 0.7), cp.y + 0.35, cp.z + rr(-0.6, 0.6), item);
    if (item.slot === 'weapon' && weaponClassOf(item) === 'bow') {
      spawnLoot(cp.x + rr(-0.7, 0.7), cp.y + 0.35, cp.z + rr(-0.6, 0.6), rollConsumable('arrow', 16));
    }
  };
  BUS.emit('sfx', { name: 'hammer', x: cp.x, z: cp.z, gain: 0.85, p: 0.5 });

  const zone = G.B && G.B.zoneAt ? G.B.zoneAt(cp.x, cp.z) : 'amber';
  const effLv = lv + (zone === 'red' ? 2 : (zone === 'amber' ? 1 : 0));
  const goldMul = 1 + ((G.hero && G.hero.stats && G.hero.stats.lootGoldMul) || 0);

  if (cp.role === 'boss') {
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
  return true;
}

// 每帧调用：画出探索过且离英雄不远的容器和尸体。
export function drawContainers() {
  const h = G.hero;
  for (const c of G.containers) {
    // 拐角后面看不见未开容器；去过且开过的留在已探索记忆里
    const vis = c.opened ? fogExpAt(c.x, c.z) : Math.max(fogLiveAt(c.x, c.z), fogExpAt(c.x, c.z) * 0.5);
    if (vis < 0.14) continue;
    if (h && Math.hypot(c.x - h.x, c.z - h.z) > 70) continue;
    const def = CONTAINERS[c.kind] || CONTAINERS.crate;
    c.lx = c.x; c.ly = c.y + 1.0; c.lz = c.z;
    c.lI = c.opened ? 0 : (c.kind === 'safe' ? 30 : c.kind === 'relic' ? 22 : c.kind === 'coffin' ? 12 : 0);
    _lq.setFromAxisAngle(_Y, c.ry);
    _lm.compose(_lv.set(c.x, c.y, c.z), _lq, _ls.set(c.kind === 'safe' ? 1.25 : 1, c.kind === 'safe' ? 1.25 : 1, c.kind === 'safe' ? 1.25 : 1));
    if (KIT.smashChest) {
      KIT.smashChest.put(_lm, c.opened ? 0 : 0.12 + 0.12 * Math.sin(G.t * 4 + c.x), c.opened ? [0.45, 0.45, 0.5] : def.tint);
    }
    if (!c.opened && fogLiveAt(c.x, c.z) >= 0.14) {
      const p = 0.75 + 0.25 * Math.sin(G.t * 4 + c.z);
      FX.add.push(c.x, c.y + 0.45, c.z, 1.1 * p, 1.1 * p, 0, 0, def.tint[0] * 1.6, def.tint[1] * 1.6, def.tint[2] * 1.6, 0.22, 2, 0, 0, 0);
      FX.segs.push(c.x, c.y + 0.08, c.z, 0.05 * p, c.x, c.y + 0.4 + def.glow * 14, c.z, 0.012, def.tint[0] * 1.5, def.tint[1] * 1.5, def.tint[2] * 1.5, 0.5);
    }
  }

  for (const cp of (G.corpses || [])) {
    if (!cp || cp.looted) continue;
    if (fogLiveAt(cp.x, cp.z) < 0.14) continue;
    const p = 0.78 + 0.22 * Math.sin(G.t * 5 + cp.lseed);
    const col = cp.role === 'boss' ? [2.8, 1.4, 0.3] : (cp.role === 'elite' ? [2.4, 1.8, 0.5] : [1.8, 1.5, 0.9]);
    FX.add.push(cp.x, cp.y + 0.12, cp.z, 1.25 * p, 1.25 * p, 0, 0, col[0], col[1], col[2], 0.65, 4, 0, 0.5, 1);
    FX.segs.push(cp.x, cp.y + 0.1, cp.z, 0.05, cp.x, cp.y + (cp.role === 'boss' ? 2.4 : 1.3), cp.z, 0.015, col[0], col[1], col[2], 0.6);
  }
}
