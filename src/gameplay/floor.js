import { TAU, sat, clamp, damp, easeOut, rnd, rr, swapRemove } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { STORAGE, STORAGE_KEYS } from '../core/storage.js';
import { BIOMES } from '../data/biomes.js';
import { MON, BIOME_PACKS, AFFIX_KEYS } from '../data/monsters.js';
import { SHRINE_TYPES } from '../data/items.js';
import { CAMP_STATIONS } from '../data/camp.js';
import { getRaidMap, TURBULENCE_META } from '../data/maps.js';
import { BH, CHUNK, NCH, ROAD_HALF } from '../world/constants.js';
import { buildBoard, ensureChunksAround, setBoardCasting, disposeBoard } from '../world/terrain.js';
import { R } from '../render/post.js';
import { snapCamera } from '../render/camera.js';
import { LT, FX, lightFlash, fxPart, fxTimed, addFlame, removeFlame, clearFX } from '../render/fx.js';
import { clearDebris } from '../render/rig.js';
import { setBiomeLook, updateBiomeLook } from '../render/biome-look.js';
import { G, createLoadingState } from './state.js';
import { resetFog, revealFogDisc, updateFog, fogExpAt } from './fog.js';
import { surfaceY, isWalkable, resolveMove } from './physics.js';
import { recalcHeroStats } from './inventory.js';
import { createHero } from './hero.js';
import { spawnArpgMonster, removeArpgMonster } from './combat.js';

export function makeBoardHooks() {
  return {
    onChunkLoaded: (B, ci, cj) => activateChunkEntities(B, ci, cj),
    onChunkUnloaded: (B, ci, cj) => hibernateChunkEntities(B, ci, cj),
    canUnload: () => G.phase !== 'loading',
  };
}

export function bossTypeForFloor() {
  const b = G.B.bio.boss;
  return b[Math.floor(G.level / BIOMES.length) % b.length];
}

export function findSpawnSpot(B, nearX, nearZ, spread = 2.8) {
  for (let t = 0; t < 40; t++) {
    const a = rnd() * TAU, r = rnd() * spread;
    const x = nearX + Math.cos(a) * r, z = nearZ + Math.sin(a) * r;
    if (!isWalkable(B, x, z, 0.55)) continue;
    const probe = { x, z, y: 0, rad: 0.52 };
    resolveMove(B, probe, x, z);
    if (Math.hypot(probe.x - x, probe.z - z) < 0.25) return [x, z];
  }
  return [nearX, nearZ];
}

function chunkSpecAt(B, wx, wz) {
  if (!B.chunkStates) B.chunkStates = new Map();
  const ci = clamp(Math.floor((wx + BH) / CHUNK), 0, NCH - 1);
  const cj = clamp(Math.floor((wz + BH) / CHUNK), 0, NCH - 1);
  const key = ci + ',' + cj;
  let spec = B.chunkStates.get(key);
  if (!spec) {
    spec = { ci, cj, objectsSpawned: false, chests: [], shrines: [], packs: [] };
    B.chunkStates.set(key, spec);
  }
  return spec;
}

export function activateChunkEntities(B, ci, cj) {
  if (!B || !B.chunkStates) return;
  const spec = B.chunkStates.get(ci + ',' + cj);
  if (!spec) return;

  if (!spec.objectsSpawned) {
    spec.objectsSpawned = true;
    for (const sh of spec.shrines) {
      const [sx, sz] = findSpawnSpot(B, sh.x, sh.z, 1.5);
      const def = SHRINE_TYPES[sh.kind];
      const sy = surfaceY(B, sx, sz);
      G.shrines.push({
        kind: sh.kind, x: sx, y: sy, z: sz, ry: sh.ry,
        used: false, alive: true, lI: 34, lCol: def.hex, lx: sx, ly: sy + 2.0, lz: sz, lseed: sh.lseed,
      });
    }
    for (const ch of spec.chests) {
      const [cx, cz] = findSpawnSpot(B, ch.x, ch.z, 1.6);
      G.chests.push({ x: cx, y: surfaceY(B, cx, cz), z: cz, ry: ch.ry, broken: false });
    }
  }

  for (const pack of spec.packs) {
    if (pack.active) continue;
    pack.active = true;
    for (const mem of pack.members) {
      if (!mem.alive) continue;
      if (mem.inst && !mem.inst.dead) continue;
      const [sx, sz] = findSpawnSpot(B, mem.x, mem.z, mem.hpRatio < 1 ? 0.6 : 2.6);
      const m = spawnArpgMonster(mem.type, sx, sz, {
        elite: mem.elite,
        affixes: mem.affixes,
        packId: pack.id,
        role: mem.role,
        patrol: mem.patrol,
        yaw: mem.yaw,
        zone: mem.zone,
        homeX: mem.x,
        homeZ: mem.z,
        countsForFloor: true,
      });
      if (mem.hpRatio !== undefined && mem.hpRatio < 1) {
        m.hp = Math.max(1, Math.round(m.maxHp * mem.hpRatio));
      }
      m._packRef = pack;
      m._memRef = mem;
      mem.inst = m;
    }
  }
}

export function hibernateChunkEntities(B, ci, cj) {
  if (!B || !B.chunkStates) return;
  const spec = B.chunkStates.get(ci + ',' + cj);
  if (!spec) return;
  const h = G.hero;
  for (const pack of spec.packs) {
    if (!pack.active) continue;
    let stillActive = false;
    for (const mem of pack.members) {
      const m = mem.inst;
      if (!m || m.dead) {
        mem.inst = null;
        continue;
      }
      const d = h ? Math.hypot(m.x - h.x, m.z - h.z) : 99;
      if (!m.def.boss && (!m.aggro || d > 48)) {
        mem.x = m.x;
        mem.z = m.z;
        mem.hpRatio = clamp(m.hp / Math.max(1, m.maxHp), 0.05, 1);
        mem.alive = true;
        mem.inst = null;
        removeArpgMonster(m);
        const gi = G.mons.indexOf(m);
        if (gi >= 0) swapRemove(G.mons, gi);
      } else {
        stillActive = true;
      }
    }
    pack.active = stillActive;
  }
}

// 清掉上一张地图留下的所有实体。
function clearEntities() {
  G.mons.length = 0;
  G.proj.length = 0;
  G.loot.length = 0;
  G.orbs.length = 0;
  G.shrines.length = 0;
  G.chests.length = 0;
  G.corpses.length = 0;
  G.meteors.length = 0;
  G.hazards.length = 0;
  G.floaters.length = 0;
  G.portal = null;
  G.forge = null;
  G.channel = null;
  G.exits.length = 0;
  G.containers.length = 0;
  G.stations.length = 0;
  G.floorTotal = 0;
  G.floorSlain = 0;
  G.bossSpawned = false;
  G.bossAlive = false;
  G.bossDown = false;
}

// 把英雄放在门前：没有英雄或不保留进度时新建一个，否则原地重置。
function placeHeroAt(B, hx, hz, keepHeroProgress) {
  ensureChunksAround(B, hx, hz, 1);
  const hy = surfaceY(B, hx, hz);

  if (!G.hero || !keepHeroProgress) {
    G.hero = createHero(hx, hy, hz);
  } else {
    G.hero.x = hx; G.hero.y = hy; G.hero.z = hz;
    G.hero.vx = 0; G.hero.vz = 0;
    G.hero.moveTarget = null; G.hero.targetMon = null; G.hero.lmbMode = null; G.hero.stuckT = 0;
    G.hero.chargeT = 0; G.hero.spinT = 0; G.hero.dodgeT = 0;
    G.hero.dead = false; G.hero.alive = true;
    G.hero.hp = G.hero.maxHp;
    G.hero.mana = G.hero.maxMana;
    G.hero.potions = Math.max(G.hero.potions, 3);
    recalcHeroStats(G.hero, true);
  }
}

// 基地：没有怪、圣坛、宝箱和容器。铁砧、三个功能点和出发门是场景里的实体，走近按 E。
export function populateCamp(B) {
  clearEntities();
  B.chunkStates = new Map();
  resetFog();

  const hx = B.gate.x, hz = B.gate.z + 2.8;
  placeHeroAt(B, hx, hz, false);

  for (const poi of B.pois) {
    if (poi.type === 'keep') continue;
    ensureChunksAround(B, poi.x, poi.z, 0);
    if (poi.type === 'campForge') {
      const fy = surfaceY(B, poi.x, poi.z);
      G.forge = { x: poi.x, y: fy, z: poi.z, ry: poi.ang, alive: true, lI: 36, lx: poi.x, ly: fy + 1.0, lz: poi.z, lCol: 0xff8c38, lseed: 3.1 };
      continue;
    }
    const def = CAMP_STATIONS[poi.type];
    if (!def) continue;
    const [sx, sz] = findSpawnSpot(B, poi.ux, poi.uz, 1.2);
    const sy = surfaceY(B, sx, sz);
    G.stations.push({ kind: poi.type, x: sx, y: sy, z: sz, alive: true, lI: def.lI, lCol: def.hex, lx: sx, ly: sy + 1.8, lz: sz, lseed: rnd() * 9 });
  }

  // 出发门：门楼的门洞正前方。不走 openRiftPortal，它会随机找点。
  const pz = B.gate.z - 2.2, py = surfaceY(B, B.gate.x, pz);
  G.portal = { x: B.gate.x, y: py, z: pz, age: 0, alive: true, lI: 70, lCol: 0x9070ff, lx: B.gate.x, ly: py + 1.4, lz: pz, lseed: 4.2, deep: false };

  updateFog(hx, hz);
  // 整个基地显形：火点、世界标签、小地图地标和点光都是按探索值显示的
  revealFogDisc(0, 0, B.campR + 12, false, true);

  G.phase = 'play';
  G.phaseT = 0;
  // 营地和局内规则在监听这个事件
  BUS.emit('floor:ready', B);
}

export function populateFloor(B, keepHeroProgress) {
  clearEntities();
  B.chunkStates = new Map();

  resetFog();

  // 固定搜打撤图：按随机降落点（或引导局降落点）出生；兼容旧随机图从堡垒门前出生
  const drop = (B.lay && B.lay.drop) || { x: B.gate.x, z: B.gate.z + 2.8 };
  const [hx, hz] = findSpawnSpot(B, drop.x, drop.z, 2.0);
  placeHeroAt(B, hx, hz, keepHeroProgress);

  if (B.kind === 'raid_fixed' && B.mapDef) {
    // V1.3：固定地图按布防表放置全部 41 只怪（引导局同样保留全图守卫、精英与首领，仅清空落点附近并在前方补 1 组轻量怪），不放随机圣坛和野外铁砧
    const allSpawns = B.mapDef.spawns || [];
    const spawnList = (B.lay && B.lay.tutorial)
      ? [
          { role: 'scavenger', types: ['rat', 'rat'], x: -20, z: 88 },
          ...allSpawns.filter(sp => Math.hypot(sp.x - hx, sp.z - hz) >= 15),
        ]
      : allSpawns;

    let nextPackId = 1;
    for (const sp of spawnList) {
      const pid = nextPackId++;
      const members = [];
      for (let k = 0; k < sp.types.length; k++) {
        const ty = sp.types[k];
        const isElite = sp.role === 'elite';
        const affixes = [];
        if (isElite) {
          affixes.push(AFFIX_KEYS[Math.floor(rnd() * AFFIX_KEYS.length)]);
        }
        const ox = k === 0 ? 0 : rr(-2.2, 2.2), oz = k === 0 ? 0 : rr(-2.2, 2.2);
        const mx = clamp(sp.x + ox, -BH + 4, BH - 4);
        const mz = clamp(sp.z + oz, -BH + 4, BH - 4);
        members.push({
          type: ty,
          x: mx, z: mz,
          role: sp.role,
          patrol: sp.patrol || null,
          yaw: sp.yaw !== undefined ? sp.yaw : rnd() * TAU,
          zone: sp.zone || (B.zoneAt ? B.zoneAt(mx, mz) : 'green'),
          elite: isElite,
          affixes,
          alive: true,
          hpRatio: 1,
          inst: null,
        });
        G.floorTotal++;
      }
      if (sp.role === 'boss') G.bossSpawned = true;
      chunkSpecAt(B, sp.x, sp.z).packs.push({ id: pid, active: false, members });
    }

    for (const ch of B.activeChunks.values()) {
      activateChunkEntities(B, ch.ci, ch.cj);
    }

    updateFog(hx, hz);
    G.phase = 'play';
    G.phaseT = 0;
    BUS.emit('floor:ready', B);
    return;
  }

  const [fx, fz] = findSpawnSpot(B, hx - 3.2, hz + 2.2, 2.2);
  G.forge = {
    x: fx, y: surfaceY(B, fx, fz), z: fz, ry: rnd() * TAU,
    alive: true, lI: 36, lx: fx, ly: surfaceY(B, fx, fz) + 1.0, lz: fz, lCol: 0xff8c38, lseed: 3.1,
  };

  const pool = BIOME_PACKS[B.bio.key] || BIOME_PACKS.ashen;
  const packSpots = [];
  for (const poi of B.pois || []) {
    if (poi.type === 'keep') continue;
    const isElitePoi = poi.type === 'arena' || poi.type === 'cathedral' || poi.type === 'courtyard' || poi.type === 'graveyard' || poi.type === 'ruinTower';
    packSpots.push({ x: poi.x, z: poi.z, elite: isElitePoi, sizeBias: poi.type === 'arena' ? 2 : 1 });
  }
  const roadList = (B.roads || []).slice().sort(() => rnd() - 0.5);
  for (const rd of roadList) {
    if (packSpots.length >= 26) break;
    const pts = rd.pts;
    if (!pts || pts.length < 10) continue;
    const mi = clamp(Math.floor(pts.length * rr(0.35, 0.65)), 3, pts.length - 4);
    const rx = pts[mi][0], rz = pts[mi][1];
    if (Math.hypot(rx - hx, rz - hz) < 20) continue;
    if (packSpots.some(ps => Math.hypot(rx - ps.x, rz - ps.z) < 16)) continue;
    packSpots.push({ x: rx, z: rz, elite: packSpots.length % 3 === 0, sizeBias: 0 });
  }

  let nextPackId = 1;
  for (const spot of packSpots) {
    if (Math.hypot(spot.x - hx, spot.z - hz) < 14) continue;
    const packSize = 4 + Math.min(3, Math.floor(G.level / 2)) + spot.sizeBias;
    const mainType = pool[Math.floor(rnd() * pool.length)];
    const subType = pool[Math.floor(rnd() * pool.length)];
    const pid = nextPackId++;
    const members = [];

    for (let k = 0; k < packSize; k++) {
      const ty = k === 0 ? mainType : (rnd() < 0.6 ? mainType : subType);
      const isElite = k === 0 && spot.elite;
      const affixes = [];
      if (isElite) {
        const a1 = AFFIX_KEYS[Math.floor(rnd() * AFFIX_KEYS.length)];
        affixes.push(a1);
        if (G.level >= 1) {
          const rest = AFFIX_KEYS.filter(x => x !== a1);
          affixes.push(rest[Math.floor(rnd() * rest.length)]);
        }
      }
      const a = rnd() * TAU, rr0 = k === 0 ? 0.4 : rr(1.2, 4.2);
      members.push({
        type: ty,
        x: clamp(spot.x + Math.cos(a) * rr0, -BH + 4, BH - 4),
        z: clamp(spot.z + Math.sin(a) * rr0, -BH + 4, BH - 4),
        elite: isElite,
        affixes,
        alive: true,
        hpRatio: 1,
        inst: null,
      });
      G.floorTotal++;
    }
    chunkSpecAt(B, spot.x, spot.z).packs.push({ id: pid, active: false, members });
  }

  const shrineKinds = ['frenzy', 'shield', 'conduit', 'well'];
  let shrineIdx = 0;
  const shrineSpots = [];
  const addShrineAt = (sx, sz) => {
    const kind = shrineKinds[Math.floor(rnd() * shrineKinds.length)];
    shrineSpots.push([sx, sz]);
    chunkSpecAt(B, sx, sz).shrines.push({ kind, x: sx, z: sz, ry: rnd() * TAU, lseed: ++shrineIdx });
  };
  const okWildSpot = (x, z, rNeed, roadMin, strMin, heroMin, poisOk) => {
    if (Math.abs(x) > BH - 11 || Math.abs(z) > BH - 11) return false;
    if (Math.hypot(x - hx, z - hz) < heroMin) return false;
    if (!isWalkable(B, x, z, rNeed)) return false;
    if (B.cliffAt && B.cliffAt(x, z) > 0.45) return false;
    if (B.dRoadAt(x, z) < ROAD_HALF + roadMin) return false;
    if (B.dStrAt && B.dStrAt(x, z) < strMin) return false;
    if (!poisOk && (B.pois || []).some(p => Math.hypot(x - p.x, z - p.z) < p.clearR + 1.5)) return false;
    if ((B.bridges || []).some(br => Math.hypot(x - br.x, z - br.z) < 6.0)) return false;
    return true;
  };
  const sanctum = (B.pois || []).find(p => p.type === 'sanctum');
  if (sanctum && Math.hypot(sanctum.x - hx, sanctum.z - hz) > 16) {
    addShrineAt(sanctum.x, sanctum.z);
  }
  const flankPois = (B.pois || []).filter(p => p.type !== 'keep' && p.type !== 'sanctum' && p.type !== 'arena').sort(() => rnd() - 0.5);
  for (const poi of flankPois) {
    if (shrineIdx >= 3) break;
    if (Math.hypot(poi.x - hx, poi.z - hz) < 20) continue;
    for (let t = 0; t < 4; t++) {
      const a = rnd() * TAU, rad = poi.r * 0.65;
      const sx = poi.x + Math.cos(a) * rad, sz = poi.z + Math.sin(a) * rad;
      if (!isWalkable(B, sx, sz, 0.9)) continue;
      if (shrineSpots.some(s => Math.hypot(sx - s[0], sz - s[1]) < 24)) continue;
      addShrineAt(sx, sz);
      break;
    }
  }
  for (let t = 0; t < 360 && shrineIdx < 8; t++) {
    const sx = rr(-BH + 12, BH - 12), sz = rr(-BH + 12, BH - 12);
    const minSep = t < 160 ? 24 : 16;
    const roadMin = t < 160 ? 2.0 : 1.2;
    if (!okWildSpot(sx, sz, 1.0, roadMin, 3.0, 20, false)) continue;
    if (shrineSpots.some(s => Math.hypot(sx - s[0], sz - s[1]) < minSep)) continue;
    addShrineAt(sx, sz);
  }

  let chestCnt = 0;
  const chestSpots = [];
  const addChestAt = (cx, cz) => {
    chestSpots.push([cx, cz]);
    chunkSpecAt(B, cx, cz).chests.push({ x: cx, z: cz, ry: rnd() * TAU });
    chestCnt++;
  };
  for (const poi of B.pois || []) {
    if (poi.type === 'keep') continue;
    const num = (poi.type === 'cathedral' || poi.type === 'courtyard') ? 2 : 1;
    for (let k = 0; k < num; k++) {
      const a = rnd() * TAU, cx = poi.x + Math.cos(a) * 2.2, cz = poi.z + Math.sin(a) * 2.2;
      addChestAt(cx, cz);
    }
  }
  const rBranches = B.roads || [];
  for (let t = 0; t < 380 && chestCnt < 24; t++) {
    let cx, cz;
    if (t < 120 && rBranches.length > 0) {
      const rd = rBranches[Math.floor(rnd() * rBranches.length)];
      const pts = rd.pts;
      if (!pts || pts.length < 8) continue;
      const idx = Math.floor(rr(4, pts.length - 4));
      const p0 = pts[Math.max(0, idx - 1)], p1 = pts[Math.min(pts.length - 1, idx + 1)];
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1], l = Math.hypot(dx, dz) || 1;
      const side = rnd() < 0.5 ? -1 : 1, dOff = ROAD_HALF + rr(2.2, 5.5);
      cx = pts[idx][0] - (dz / l) * side * dOff;
      cz = pts[idx][1] + (dx / l) * side * dOff;
    } else {
      cx = rr(-BH + 12, BH - 12);
      cz = rr(-BH + 12, BH - 12);
    }
    const minSep = t < 180 ? 14 : 8;
    if (!okWildSpot(cx, cz, 0.7, 1.4, 2.2, 16, false)) continue;
    if (shrineSpots.some(s => Math.hypot(cx - s[0], cz - s[1]) < 3.5)) continue;
    if (chestSpots.some(c => Math.hypot(cx - c[0], cz - c[1]) < minSep)) continue;
    addChestAt(cx, cz);
  }

  for (const ch of B.activeChunks.values()) {
    activateChunkEntities(B, ch.ci, ch.cj);
  }

  updateFog(hx, hz);
  G.phase = 'play';
  G.phaseT = 0;
  if (G.level + 1 > G.best) {
    G.best = G.level + 1;
    STORAGE.setNumber(STORAGE_KEYS.best, G.best);
  }
  // 营地和局内规则在监听这个事件：开撤离门、放撤离点和容器、套上带入的装备
  BUS.emit('floor:ready', B);
}

export function spawnFloorBoss() {
  if (G.bossSpawned) return;
  G.bossSpawned = true;
  const B = G.B, h = G.hero;
  const ty = bossTypeForFloor();

  let tx = 0, tz = 48;
  const arena = B.lay && B.lay.arena;
  if (arena && (!h || Math.hypot(h.x - arena.x, h.z - arena.z) <= 64)) {
    tx = arena.x; tz = arena.z;
  } else if (h) {
    let bestPoi = null, bestD = 1e9;
    for (const poi of B.pois || []) {
      if (poi.type === 'keep') continue;
      const d = Math.hypot(poi.x - h.x, poi.z - h.z);
      if (d >= 18 && d <= 52 && d < bestD) { bestD = d; bestPoi = poi; }
    }
    if (bestPoi) { tx = bestPoi.x; tz = bestPoi.z; }
    else if (arena) {
      const dx = arena.x - h.x, dz = arena.z - h.z, d = Math.hypot(dx, dz) || 1;
      const step = Math.min(34, d);
      tx = clamp(h.x + (dx / d) * step, -BH + 10, BH - 10);
      tz = clamp(h.z + (dz / d) * step, -BH + 10, BH - 10);
    }
  }

  ensureChunksAround(B, tx, tz, 1);
  activateChunkEntities(B, clamp(Math.floor((tx + BH) / CHUNK), 0, NCH - 1), clamp(Math.floor((tz + BH) / CHUNK), 0, NCH - 1));
  const [bx, bz] = findSpawnSpot(B, tx, tz, 3.2);
  const boss = spawnArpgMonster(ty, bx, bz, { aggro: true, countsForFloor: false });
  if (boss) {
    G.bossAlive = true;
    revealFogDisc(bx, bz, 7.0, false, true);
    BUS.emit('sfx', { name: 'hornBoss', x: bx, z: bz, gain: 1.15 });
    lightFlash(bx, boss.y + 2.0, bz, 0xff5a22, 600, 0.8, 28);
    fxTimed(4, bx, boss.y + 0.1, bz, 7.0, 7.0, 2.6, 0.5, 0.2, 0.9, 0.8, { ground: true });
    BUS.emit('ui:banner', { title: '首领降临 · ' + MON[ty].name, dur: 3.4, danger: true });
  }
}

// quiet：开局就有的撤离门不播音效。
export function openRiftPortal(px0, pz0, quiet = false) {
  const B = G.B, h = G.hero;
  const ax = px0 !== undefined ? px0 : (h ? h.x : B.gate.x);
  const az = pz0 !== undefined ? pz0 : (h ? h.z + 3 : B.gate.z);
  const [px, pz] = findSpawnSpot(B, ax, az, 3.2);
  const py = surfaceY(B, px, pz);
  G.portal = {
    x: px, y: py, z: pz, age: 0,
    alive: true, lI: 70, lCol: 0x9070ff, lx: px, ly: py + 1.4, lz: pz, lseed: 4.2,
    deep: false,
  };
  revealFogDisc(px, pz, 5.5, false, true);
  if (!quiet) {
    BUS.emit('sfx', { name: 'horn', x: px, z: pz, gain: 0.95 });
    lightFlash(px, py + 1.6, pz, 0x9f7aff, 550, 0.9, 26);
  }
}

export function enterRiftPortal() {
  if (!G.portal || G.phase !== 'play') return;
  G.advance = true;
  BUS.emit('sfx', { name: 'ignite', x: G.portal.x, z: G.portal.z, gain: 1.1, p: 0.6 });
  setPhase('loading');
}

export function updatePortalAndObjective(dt) {
  if (G.phase !== 'play') return;

  // V1.3：固定搜打撤图取消"清剿 55% 刷首领"，首领已固定驻守深区竞技场
  if (G.B && G.B.kind !== 'raid_fixed') {
    if (!G.bossSpawned && (G.floorSlain >= Math.max(1, Math.floor(G.floorTotal * 0.55)) || G.floorSlain >= 35)) {
      spawnFloorBoss();
    }
  }

  if (G.portal) {
    const p = G.portal;
    p.age += dt;
    const pulse = 0.85 + 0.15 * Math.sin(G.t * 5);
    FX.add.push(p.x, p.y + 0.1, p.z, 3.8 * pulse, 3.8 * pulse, 0, 0, 1.3, 0.75, 2.8, 0.82, 4, 0, 0.52, 1);
    FX.add.push(p.x, p.y + 0.12, p.z, 2.3, 2.3, 0, 0, 2.2, 1.5, 3.2, 0.65, 4, 0, (G.t * 0.8) % 1, 1);
    FX.segs.push(p.x, p.y + 0.1, p.z, 0.24 * pulse, p.x, p.y + 4.8, p.z, 0.06, 1.2, 0.7, 2.8, 0.75);
    if (rnd() < dt * 14) {
      const a = rnd() * TAU;
      fxPart(p.x + Math.cos(a) * 1.1, p.y + 0.1, p.z + Math.sin(a) * 1.1, -Math.cos(a) * 0.4, rr(1.4, 3.0), -Math.sin(a) * 0.4, rr(0.6, 1.1), 0.07, 1.5, 0.85, 3.0, { drag: 0.3 });
    }
  }
}

export function activateBoard(B, lit) {
  B.flames = [];
  const b = B.beacon;
  B.beaconFlame = addFlame({ x: b.x, y: b.y - 0.12, z: b.z, size: 2.3, layers: 3, embers: 2.6, glow: 1.1, smoke: 5, on: lit ? 1 : 0 });
  B.flames.push(B.beaconFlame);
  for (const ch of B.activeChunks.values()) {
    for (const f of ch.fires) {
      const fl = addFlame(Object.assign({ x: f.x, y: f.y, z: f.z, size: f.size, embers: 0.5, glow: 0.8, on: lit ? 1 : 0 }, f.fx));
      ch.flames.push(fl);
      B.flames.push(fl);
    }
  }
  B.lit = !!lit;
  LT.beaconPos = b;
  LT.beaconOn = lit ? 1 : 0;
  LT.beaconLevel = 1;
  LT.envSrc = B.env.slice(0, LT.env.length);
  LT.envK = lit ? 1 : 0;
  setBiomeLook(B, lit);
  FX.groundAt = B.heightAt;
}

const LOAD_ENTER_MIN_T = 0.14;
const LOAD_READY_MIN_T = 0.22;
const LOAD_FADE_OUT_T = 0.30;

export function resolveLoadingMeta(pick) {
  const p = pick || {};
  if (p.kind === 'camp') {
    return {
      title: '灰烬营地',
      subtitle: '正在返回营地...',
      hint: '整理战利品、强化装备并补充物资',
      accent: '#e8b04a',
    };
  }
  if (p.kind === 'raid_fixed' || (p.mapOpts && p.mapOpts.mapId)) {
    const md = getRaidMap((p.mapOpts && p.mapOpts.mapId) || G.mapId);
    return {
      title: md.name,
      subtitle: (p.mapOpts && p.mapOpts.tutorial) ? '引导战区 · 正在潜入...' : (md.riskLabel + ' · 正在前往战区...'),
      hint: md.desc,
      accent: md.riskCol || '#e8b04a',
    };
  }
  if (G.mapId === 'turbulence') {
    return {
      title: TURBULENCE_META.name,
      subtitle: TURBULENCE_META.riskLabel + ' · 正在进入裂隙...',
      hint: TURBULENCE_META.desc,
      accent: TURBULENCE_META.riskCol || '#c69cff',
    };
  }
  const idx = ((p.index != null ? p.index : G.boardIndex) % BIOMES.length + BIOMES.length) % BIOMES.length;
  const bio = BIOMES[idx];
  const floorNum = G.level + (G.advance ? 2 : 1);
  return {
    title: (bio && bio.name) || '深渊战区',
    subtitle: '第 ' + floorNum + ' 层 · 正在加载地图...',
    hint: '搜刮高价值物资并活着抵达撤离点',
    accent: '#e8b04a',
  };
}

export function setPhase(p) {
  G.phase = p;
  G.phaseT = 0;
  if (p === 'defeat') {
    BUS.emit('ui:banner', { title: '你倒在了灰烬之中 · 按 R 重试', dur: 6.0, danger: true });
    BUS.emit('sfx', { name: 'beaconOut', x: G.B.beacon.x, z: G.B.beacon.z, gain: 1.0 });
  }
  if (p === 'loading') startLoading();
}

export function startLoading() {
  const meta = resolveLoadingMeta(G.nextBoard);
  G.paused = false;
  FX.shake = 0;
  BUS.emit('ui:dropTouches');
  G.loading = createLoadingState(meta);
}

function swapToNextBoard() {
  for (const m of G.mons) {
    if (m && !m.dead) removeArpgMonster(m);
  }
  if (G.B) {
    if (G.B.flames) {
      for (const f of G.B.flames) removeFlame(f);
      G.B.flames.length = 0;
    }
    clearDebris();
    disposeBoard(G.B);
  }
  clearFX();
  if (G.advance) {
    G.level++;
    G.advance = false;
  }

  // nextBoard 指定了种子和类型就用它（回基地时地图不变），否则开一张新的随机地图
  const pick = G.nextBoard || {};
  G.nextBoard = null;
  const keepHero = !!G.hero;
  const B = G.B = buildBoard(
    pick.seed != null ? pick.seed : G.boardSeed++,
    pick.index != null ? pick.index : G.boardIndex++,
    makeBoardHooks(),
    pick.kind || 'raid_fixed',
    pick.mapOpts || null
  );
  if (R.scene) R.scene.add(B.group);
  activateBoard(B, true);
  setBoardCasting(B, false);
  if (B.kind === 'camp') populateCamp(B);
  else populateFloor(B, keepHero);
  snapCamera(G.hero, B);
  // 保持 loading 状态，等新地图稳态缓冲完成后再切入 play 淡出遮罩
  G.phase = 'loading';
  G.phaseT = 0;
}

export function updatePhase(dt) {
  G.phaseT += dt;
  if (G.phase === 'loading') {
    if (!G.loading) startLoading();
    const ld = G.loading;
    ld.t += dt;
    ld.stageT += dt;
    ld.frames++;
    const enterMin = ld.enterMinT !== undefined ? ld.enterMinT : LOAD_ENTER_MIN_T;
    const readyMin = ld.readyMinT !== undefined ? ld.readyMinT : LOAD_READY_MIN_T;
    const fadeDur = Math.max(0.01, ld.fadeDur !== undefined ? ld.fadeDur : LOAD_FADE_OUT_T);
    if (ld.stage === 'enter') {
      ld.progress = damp(ld.progress, 0.54, 8, dt);
      if (ld.frames >= 2 && ld.stageT >= enterMin) {
        swapToNextBoard();
        ld.stage = 'ready';
        ld.stageT = 0;
        ld.frames = 0;
        ld.progress = Math.max(ld.progress, 0.72);
      }
    } else if (ld.stage === 'ready') {
      ld.progress = damp(ld.progress, 1, 14, dt);
      if (ld.frames >= 2 && ld.stageT >= readyMin) {
        ld.stage = 'fadeOut';
        ld.stageT = 0;
        ld.progress = 1;
        ld.alpha = 1;
        G.phase = 'play';
        G.phaseT = 0;
        snapCamera(G.hero, G.B);
      }
    } else if (ld.stage === 'fadeOut') {
      const u = sat(ld.stageT / fadeDur);
      ld.alpha = 1 - easeOut(u);
      if (u >= 1) {
        G.loading = null;
        G.phase = 'play';
        G.phaseT = 0;
      }
    }
  } else if (G.loading) {
    const ld = G.loading;
    if (ld.stage === 'fadeOut') {
      ld.t += dt;
      ld.stageT += dt;
      const fadeDur = Math.max(0.01, ld.fadeDur !== undefined ? ld.fadeDur : LOAD_FADE_OUT_T);
      const u = sat(ld.stageT / fadeDur);
      ld.alpha = 1 - easeOut(u);
      if (u >= 1) G.loading = null;
    } else if (ld.stage === 'manual') {
      ld.t += dt;
      ld.stageT += dt;
    } else {
      G.loading = null;
    }
  }

  const B = G.B;
  updateBiomeLook(dt);
  LT.envK = damp(LT.envK, 1, 2, dt);
  if (!B) return;
  LT.beaconMul = damp(LT.beaconMul, B.bio.beacon || 1, 2, dt);
  const want = G.phase === 'defeat' ? 0.25 : 1;
  LT.beaconOn = damp(LT.beaconOn, want, want ? 3 : 1.6, dt);
  LT.beaconLevel = damp(LT.beaconLevel, G.hero ? sat(G.hero.hp / G.hero.maxHp * 0.6 + 0.4) : 0.4, 3, dt);
  if (B.beaconFlame) {
    const f = B.beaconFlame, lv = LT.beaconLevel;
    f.on = LT.beaconOn;
    f.size = 2.3 * (0.5 + 0.5 * lv);
    f.embers = 1.2 + 1.8 * lv;
  }
  for (let i = 1; i < B.flames.length; i++) {
    const fl = B.flames[i];
    fl.on = fogExpAt(fl.x, fl.z) > 0.16 ? LT.beaconOn : 0;
  }
  if (G.phase === 'play' && B.pois) {
    for (const poi of B.pois) {
      if (!poi.discovered && fogExpAt(poi.x, poi.z) > 0.20) {
        poi.discovered = true;
        if (G.scene === 'raid') {
          if (G.raidLog) G.raidLog.pois = (G.raidLog.pois || 0) + 1;
          if (poi.name && (G.runT || 0) > 1.0) {
            BUS.emit('ui:banner', { title: '发现地标 · ' + poi.name, dur: 2.0, danger: false });
          }
        }
      }
    }
  }
}
