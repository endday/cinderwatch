import * as THREE from '../core/three.js';
import { TAU, clamp, lerp, smooth, rr, makeRng, h2, vnoise, fbm, C, mixC, mulC, dist2, swapRemove } from '../core/util.js';
import { biomeFor, BIOMES } from '../data/biomes.js';
import { BH, CHUNK, NCH, CELL, ROAD_HALF, PATH_STEP, CHUNK_LOAD_R, CHUNK_UNLOAD_R } from './constants.js';
import { genLayout, genCampLayout, genRaidLayout } from './layout.js';
import { getRaidMap } from '../data/maps.js';
import { Soup, COL, MAT, applyBiomePalette, setSoupRng, L_DIRT, L_ROCK, L_PLAIN, L_COBBLE } from '../render/gfx.js';
import { LT, addFlame, removeFlame } from '../render/fx.js';
import { buildChunkProps } from './flora.js';

const _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _sn = new THREE.Vector3();

export function chunkKey(ci, cj) { return ci + ',' + cj; }

export function insertBoxToGrid(buckets, stepSize, nGrid, minX, maxX, minZ, maxZ, val) {
  const ci0 = clamp(Math.floor((minX + BH) / stepSize), 0, nGrid - 1);
  const ci1 = clamp(Math.floor((maxX + BH) / stepSize), 0, nGrid - 1);
  const cj0 = clamp(Math.floor((minZ + BH) / stepSize), 0, nGrid - 1);
  const cj1 = clamp(Math.floor((maxZ + BH) / stepSize), 0, nGrid - 1);
  for (let cj = cj0; cj <= cj1; cj++) {
    for (let ci = ci0; ci <= ci1; ci++) buckets[cj * nGrid + ci].push(val);
  }
}

export function insertBoxToBuckets(buckets, minX, maxX, minZ, maxZ, val) {
  insertBoxToGrid(buckets, CHUNK, NCH, minX, maxX, minZ, maxZ, val);
}

// kind 为 'camp' 建基地；'raid_fixed' 建固定布局搜打撤图；默认 'raid' 走随机图（保留兼容与裂隙乱流）
export function buildBoard(seed, index, hooks = {}, kind = 'raid', mapOpts = null) {
  const camp = kind === 'camp';
  const fixedRaid = kind === 'raid_fixed';
  const mapDef = fixedRaid ? getRaidMap(mapOpts && mapOpts.mapId) : null;
  const lay = camp ? genCampLayout(seed) : (fixedRaid ? genRaidLayout(mapDef, seed, mapOpts || {}) : genLayout(seed, index));
  const bio = camp ? BIOMES[0] : (fixedRaid ? BIOMES[mapDef.biomeIndex || 0] : biomeFor(index));
  // 基地的地势起伏压小，广场和围墙脚下更平
  const RL = camp ? [bio.relief[0] * 0.45, bio.relief[1] * 0.5, bio.relief[2], bio.relief[3]] : bio.relief;
  applyBiomePalette(bio);
  const rng = makeRng((seed * 9176 + 11) >>> 0);
  const sd = (seed * 53) % 997;

  // Deterministic macro base elevation
  const hBase = (x, z) => {
    let h = (fbm(x * 0.036 + sd, z * 0.036 + 3.1, sd, 3) - 0.5) * RL[0] * 1.15
      + (fbm(x * 0.14 + 3, z * 0.14 + 7, sd + 5, 2) - 0.5) * RL[1]
      + 0.9 * smooth(BH * 0.4, -(BH - 10), z);
    if (RL[3]) {
      const w = x * 0.34 + z * 0.18 + (fbm(x * 0.07, z * 0.07, sd + 70, 2) - 0.5) * 5;
      const r = 1 - Math.abs(Math.sin(w));
      h += RL[3] * r * r * (0.4 + 0.9 * fbm(x * 0.06 + 9, z * 0.06, sd + 71, 2));
    }
    return h;
  };

  // Assign POI elevation（基地里所有地标和门楼同一高度，广场才是平的）
  lay.keep.y = hBase(lay.keep.x, lay.keep.z) * 0.58;
  for (const poi of lay.pois) poi.y = camp ? lay.keep.y : hBase(poi.x, poi.z) * 0.62;
  lay.keep.y = hBase(lay.keep.x, lay.keep.z) * 0.58;
  lay.gate.y = lay.keep.y;

  // Compute stream water levels monotonically decreasing downstream
  const SP = lay.stream, sn = SP.length, swl = new Float32Array(sn);
  {
    const wlS = hBase(SP[0][0], SP[0][1]) - 0.55;
    const wlE = Math.min(hBase(SP[sn - 1][0], SP[sn - 1][1]) - 0.55, wlS - 0.4);
    let k = 0;
    for (let u = 0; u < sn; u++) {
      swl[u] = lerp(wlS, wlE, u / Math.max(1, sn - 1));
      k = Math.min(k, hBase(SP[u][0], SP[u][1]) - 0.42 - swl[u]);
    }
    for (let u = 0; u < sn; u++) swl[u] += k;
  }

  // Smooth elevation profiles along every road branch + lift cleanly at bridge crossings
  const yAtPoiOrGate = pid => (pid === lay.keep.id ? lay.gate.y : lay.pois[pid].y);
  for (const road of lay.roads) {
    const pts = road.pts, m = pts.length;
    const raw = new Float32Array(m), tmp = new Float32Array(m);
    const ya = yAtPoiOrGate(road.a), yb = yAtPoiOrGate(road.b);
    for (let i = 0; i < m; i++) {
      const u = i / Math.max(1, m - 1);
      const endW = smooth(0.22, 0.0, Math.min(u, 1 - u));
      raw[i] = lerp(hBase(pts[i][0], pts[i][1]) * 0.58, lerp(ya, yb, u), endW * 0.85);
    }
    for (const br of lay.bridges) {
      const bw = br.wlc = swl[clamp(br.streamIdx, 0, sn - 1)];
      for (let i = 0; i < m; i++) {
        const d = Math.hypot(pts[i][0] - br.x, pts[i][1] - br.z);
        if (d < 6.0) {
          const need = Math.max(raw[i], bw + 1.02);
          raw[i] = lerp(raw[i], need, smooth(6.0, 1.2, d));
        }
      }
    }
    let a = raw, b = tmp;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < m; i++) {
        let s = 0, c = 0;
        for (let k = -8; k <= 8; k++) { s += a[clamp(i + k, 0, m - 1)]; c++; }
        b[i] = s / c;
      }
      const t = a; a = b; b = t;
    }
    road.ys = new Float32Array(a);
    road.ys[0] = ya;
    road.ys[m - 1] = yb;
  }
  for (const br of lay.bridges) {
    const rd = lay.roads[br.roadId];
    if (rd) {
      let best = 1e9, bi = 0;
      for (let i = 0; i < rd.pts.length; i++) {
        const d = dist2(br.x, br.z, rd.pts[i][0], rd.pts[i][1]);
        if (d < best) { best = d; bi = i; }
      }
      br.y = rd.ys[bi];
      br.idx = bi;
      br.wlc = swl[clamp(br.streamIdx, 0, sn - 1)];
    }
  }

  // Spatial Buckets: 4m sub-grid (48x48) for roads/streams + 16m chunk grid for POIs/ponds
  const SUB = 4, NSUB = Math.round((2 * BH) / SUB);
  const NCELLS = NCH * NCH;
  const roadBuckets = Array.from({ length: NSUB * NSUB }, () => []);
  const streamBuckets = Array.from({ length: NSUB * NSUB }, () => []);
  const pondBuckets = Array.from({ length: NCELLS }, () => []);
  const poiByChunk = Array.from({ length: NCELLS }, () => []);
  const poiAreaBuckets = Array.from({ length: NCELLS }, () => []);
  const bridgeByChunk = Array.from({ length: NCELLS }, () => []);
  const chunkRoads = Array.from({ length: NCELLS }, () => []);
  const chunkStreamSegs = Array.from({ length: NCELLS }, () => []);

  const ownerCell = (x, z) => clamp(Math.floor((z + BH) / CHUNK), 0, NCH - 1) * NCH + clamp(Math.floor((x + BH) / CHUNK), 0, NCH - 1);

  for (const road of lay.roads) {
    const pts = road.pts, ys = road.ys;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const seg = { ax, az, bx, bz, ay: ys[i], by: ys[i + 1], road, i };
      insertBoxToGrid(roadBuckets, SUB, NSUB, Math.min(ax, bx) - 5.2, Math.max(ax, bx) + 5.2, Math.min(az, bz) - 5.2, Math.max(az, bz) + 5.2, seg);
      chunkRoads[ownerCell((ax + bx) * 0.5, (az + bz) * 0.5)].push(seg);
    }
  }

  for (let u = 0; u < sn - 1; u++) {
    const ax = SP[u][0], az = SP[u][1], bx = SP[u + 1][0], bz = SP[u + 1][1];
    const seg = { ax, az, bx, bz, wla: swl[u], wlb: swl[u + 1], u };
    insertBoxToGrid(streamBuckets, SUB, NSUB, Math.min(ax, bx) - 4.2, Math.max(ax, bx) + 4.2, Math.min(az, bz) - 4.2, Math.max(az, bz) + 4.2, seg);
    if (Math.abs(ax) <= BH + 1.5 && Math.abs(az) <= BH + 1.5) {
      chunkStreamSegs[ownerCell((ax + bx) * 0.5, (az + bz) * 0.5)].push(seg);
    }
  }

  for (const poi of lay.pois) {
    poiByChunk[ownerCell(poi.x, poi.z)].push(poi);
    const padR = poi.clearR + 5.0;
    insertBoxToBuckets(poiAreaBuckets, poi.x - padR, poi.x + padR, poi.z - padR, poi.z + padR, poi);
  }

  for (const br of lay.bridges) {
    bridgeByChunk[ownerCell(br.x, br.z)].push(br);
  }

  // O(1) Spatial Query Helpers (zero-alloc hot paths)
  const cellOf = (x, z) => clamp(Math.floor((z + BH) / CHUNK), 0, NCH - 1) * NCH + clamp(Math.floor((x + BH) / CHUNK), 0, NCH - 1);
  const subCellOf = (x, z) => clamp(Math.floor((z + BH) / SUB), 0, NSUB - 1) * NSUB + clamp(Math.floor((x + BH) / SUB), 0, NSUB - 1);

  const _roadOut = { d: 99, y: 0 };
  const roadInfoAt = (x, z) => {
    const list = roadBuckets[subCellOf(x, z)];
    if (!list.length) { _roadOut.d = 99; _roadOut.y = 0; return _roadOut; }
    let bestD2 = 1e9, bestY = 0;
    for (let k = 0; k < list.length; k++) {
      const s = list[k], dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
      const t = l2 > 0 ? clamp(((x - s.ax) * dx + (z - s.az) * dz) / l2, 0, 1) : 0;
      const cx = s.ax + dx * t, cz = s.az + dz * t;
      const d2 = (x - cx) * (x - cx) + (z - cz) * (z - cz);
      if (d2 < bestD2) { bestD2 = d2; bestY = s.ay + (s.by - s.ay) * t; }
    }
    _roadOut.d = bestD2 < 1e8 ? Math.sqrt(bestD2) : 99;
    _roadOut.y = bestY;
    return _roadOut;
  };
  const dRoadAt = (x, z) => roadInfoAt(x, z).d;

  const _streamOut = { d: 99, wl: -0.5 };
  const streamInfoAt = (x, z) => {
    const list = streamBuckets[subCellOf(x, z)];
    if (!list.length) { _streamOut.d = 99; _streamOut.wl = -0.5; return _streamOut; }
    let bestD2 = 1e9, bestWl = -0.5;
    for (let k = 0; k < list.length; k++) {
      const s = list[k], dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
      const t = l2 > 0 ? clamp(((x - s.ax) * dx + (z - s.az) * dz) / l2, 0, 1) : 0;
      const cx = s.ax + dx * t, cz = s.az + dz * t;
      const d2 = (x - cx) * (x - cx) + (z - cz) * (z - cz);
      if (d2 < bestD2) { bestD2 = d2; bestWl = s.wla + (s.wlb - s.wla) * t; }
    }
    _streamOut.d = bestD2 < 1e8 ? Math.sqrt(bestD2) : 99;
    _streamOut.wl = bestWl;
    return _streamOut;
  };
  const dStrAt = (x, z) => streamInfoAt(x, z).d;

  // Set pond base heights and insert into buckets
  const ponds = lay.ponds.map(q => {
    let minY = 1e9;
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * TAU, d = q.r + 1.5;
      minY = Math.min(minY, hBase(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d));
    }
    const pq = { x: q.x, z: q.z, r: q.r, y: Math.min(minY, hBase(q.x, q.z)) - 0.24 };
    insertBoxToBuckets(pondBuckets, pq.x - pq.r - 3.6, pq.x + pq.r + 3.6, pq.z - pq.r - 3.6, pq.z + pq.r + 3.6, pq);
    return pq;
  });

  const pondD = (q, x, z) => Math.hypot(x - q.x, z - q.z) * (0.84 + 0.32 * vnoise(x * 0.55 + q.x, z * 0.55 + q.z, sd + 60));
  const pondDistAt = (x, z) => {
    const list = pondBuckets[cellOf(x, z)];
    if (!list.length) return 99;
    let best = 99;
    for (let k = 0; k < list.length; k++) {
      const d = pondD(list[k], x, z) - list[k].r;
      if (d < best) best = d;
    }
    return best;
  };

  // Perimeter island cliff height
  const cliffAt = (x, z) => {
    if (Math.abs(x) < BH - 8.5 && Math.abs(z) < BH - 8.5) return 0;
    const edgeW = BH - Math.abs(x) + (fbm(z * 0.19 + 1.7, x * 0.1, sd + 9, 2) - 0.5) * 2.4;
    const edgeZ = BH - Math.abs(z) + (fbm(x * 0.19 + 5.1, z * 0.1, sd + 13, 2) - 0.5) * 2.4;
    const cw = edgeW < 6.0 ? smooth(6.0, 1.4, edgeW) * (2.6 + 2.0 * fbm(x * 0.18, z * 0.18, sd + 11, 2)) * RL[2] : 0;
    const cz = edgeZ < 6.0 ? smooth(6.0, 1.4, edgeZ) * (2.2 + 2.0 * fbm(x * 0.18 + 7, z * 0.18, sd + 15, 2)) * RL[2] : 0;
    let c = Math.max(cw, cz);
    if (c > 0.02) { const v = c / 1.2, f = Math.floor(v); c = (f + smooth(0.45, 0.9, v - f)) * 1.2; }
    return c;
  };

  let _cl = 0, _dr = 99, _ds = 99;
  const hAt = (x, z) => {
    let h = hBase(x, z);
    const c = cellOf(x, z);

    const si = streamInfoAt(x, z), ds = si.d;
    _ds = ds;
    if (ds < 3.6) h = Math.max(h, lerp(h, si.wl + 0.3, smooth(3.6, 2.3, ds) * smooth(0.8, 1.5, ds)));
    if (ds < 2.3) h = lerp(h, si.wl - 0.34, smooth(2.2, 0.6, ds));

    const ri = roadInfoAt(x, z), dr = ri.d;
    _dr = dr;
    if (dr < ROAD_HALF + 3.4) {
      const w = smooth(ROAD_HALF + 3.4, ROAD_HALF + 0.4, dr) * smooth(0.9, 2.3, ds);
      h = lerp(h, ri.y, w);
      if (dr < ROAD_HALF - 0.15 && ds > 2.3) h -= 0.06;
    }

    const pArea = poiAreaBuckets[c];
    for (let k = 0; k < pArea.length; k++) {
      const poi = pArea[k];
      const d = Math.hypot(x - poi.x, z - poi.z);
      if (d < poi.flatR + 3.2) h = lerp(h, poi.y, smooth(poi.flatR + 3.2, poi.flatR * 0.55, d));
    }

    const qds = pondBuckets[c];
    for (let k = 0; k < qds.length; k++) {
      const q = qds[k], d = pondD(q, x, z);
      if (d < q.r + 1.5) h = lerp(h, q.y - 0.45, smooth(q.r + 1.5, q.r * 0.4, d));
    }

    const cl = cliffAt(x, z);
    _cl = cl;
    return h + cl;
  };

  // Detect waterfall exit point where stream crosses +-BH
  let fallAt = null;
  for (let u = 1; u < sn; u++) {
    if (Math.abs(SP[u][0]) > BH || Math.abs(SP[u][1]) > BH) {
      const a = SP[u - 1], b = SP[u];
      const t = Math.abs(b[0]) > BH ? (BH - Math.abs(a[0])) / (Math.abs(b[0]) - Math.abs(a[0]) + 1e-6) : (BH - Math.abs(a[1])) / (Math.abs(b[1]) - Math.abs(a[1]) + 1e-6);
      const ex = lerp(a[0], b[0], t), ez = lerp(a[1], b[1], t);
      const ox = Math.abs(ex) > BH - 0.05 ? Math.sign(ex) : 0;
      const oz = ox ? 0 : Math.sign(ez);
      fallAt = { x: ex, y: swl[u], z: ez, ox, oz, w: 0.78, ext: 0.65, v0: 2.2 };
      break;
    }
  }

  const activeChunks = new Map();
  const group = new THREE.Group();

  const heightAt = (x, z) => {
    const ci = Math.floor((x + BH) / CHUNK), cj = Math.floor((z + BH) / CHUNK);
    if (ci >= 0 && ci < NCH && cj >= 0 && cj < NCH) {
      const ch = activeChunks.get(chunkKey(ci, cj));
      if (ch && ch.HG) {
        const CPC = Math.round(CHUNK / CELL);
        const fx = clamp((x - (-BH + ci * CHUNK)) / CELL, 0, CPC - 0.001);
        const fz = clamp((z - (-BH + cj * CHUNK)) / CELL, 0, CPC - 0.001);
        const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
        const w = CPC + 1, o = j * w + i;
        return (ch.HG[o] * (1 - u) + ch.HG[o + 1] * u) * (1 - v) + (ch.HG[o + w] * (1 - u) + ch.HG[o + w + 1] * u) * v;
      }
    }
    return hAt(x, z);
  };

  const env = [];
  if (bio.key === 'ember' && ponds.length) {
    env.push({ x: ponds[0].x, y: ponds[0].y + 0.7, z: ponds[0].z, c: 0xff5a1e, I: 40, d: 9, flick: 1 });
  }
  if (bio.key === 'ember' && lay.bridges[0]) {
    const br = lay.bridges[0];
    env.push({ x: br.x, y: br.wlc + 0.55, z: br.z, c: 0xff5a1e, I: 44, d: 9, flick: 1 });
  }
  if (bio.key === 'frost' && ponds.length) {
    env.push({ x: ponds[0].x, y: ponds[0].y + 0.9, z: ponds[0].z, c: 0x7fc8ff, I: 6, d: 7 });
  }

  // 全局大型遮挡体（密林、乱石堆、巨岩），用于射线视线遮挡与弹道拦截
  const globalOccluders = (lay.covers || []).map(c => ({ x: c.x, z: c.z, r: c.r, kind: c.kind }));

  // 深区边界石墙（仅留三条指定门洞）
  const deepBorder = (lay && lay.deepBorder) || (mapDef && mapDef.deepBorder) || null;
  const wallSegments = [];
  const wallCapsules = [];
  if (deepBorder && Number.isFinite(deepBorder.z)) {
    const z0 = deepBorder.z;
    const r = deepBorder.halfThick || 2.0;
    const gates = (deepBorder.gates || []).slice().sort((a, b) => a.x - b.x);
    let cur = -BH;
    let leftIsGate = false;
    for (const g of gates) {
      const x0 = cur, x1 = g.x - g.halfW;
      if (x1 > x0 + 0.1) {
        wallSegments.push({ x0, x1, z: z0, halfThick: r, leftIsGate, rightIsGate: true });
        const ax = leftIsGate ? x0 + r : x0;
        const bx = x1 - r;
        if (bx >= ax) wallCapsules.push({ ax, az: z0, bx, bz: z0, r });
      }
      cur = g.x + g.halfW;
      leftIsGate = true;
    }
    if (BH > cur + 0.1) {
      wallSegments.push({ x0: cur, x1: BH, z: z0, halfThick: r, leftIsGate, rightIsGate: false });
      const ax = leftIsGate ? cur + r : cur;
      const bx = BH;
      if (bx >= ax) wallCapsules.push({ ax, az: z0, bx, bz: z0, r });
    }
  }

  const isBlockedByWall = (x, z, pad = 0) => {
    for (let i = 0; i < wallCapsules.length; i++) {
      const c = wallCapsules[i];
      const cx = clamp(x, c.ax, c.bx);
      const dx = x - cx, dz = z - c.az;
      const rr = c.r + pad;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    return false;
  };

  const _span = [0, 0];
  const _subSpan = [0, 0];
  const _hit0 = new Float32Array(32);
  const _hit1 = new Float32Array(32);

  // 射线与圆的最近交点距离（未命中返回 maxDist）
  const rayCircleDist = (ox, oz, dx, dz, cx, cz, cr, maxDist) => {
    const fx = ox - cx, fz = oz - cz;
    const b = fx * dx + fz * dz;
    const c = fx * fx + fz * fz - cr * cr;
    if (c <= 0) return maxDist; // 原点在遮挡体内部时放行，避免卡死自身视野
    if (b > 0) return maxDist;
    const disc = b * b - c;
    if (disc < 0) return maxDist;
    const t = -b - Math.sqrt(disc);
    return (t >= 0 && t < maxDist) ? t : maxDist;
  };

  // 射线与圆的贯穿区间 [tEnter, tExit]（用于迷雾光线穿过遮挡体表面并挡住后方）
  const rayCircleSpan = (ox, oz, dx, dz, cx, cz, cr, maxDist, out) => {
    const fx = ox - cx, fz = oz - cz;
    const b = fx * dx + fz * dz;
    const c = fx * fx + fz * fz - cr * cr;
    if (c <= 0 || b > 0) return false;
    const disc = b * b - c;
    if (disc < 0) return false;
    const s = Math.sqrt(disc);
    const tEnter = -b - s;
    if (tEnter < 0 || tEnter >= maxDist) return false;
    out[0] = tEnter;
    out[1] = Math.min(maxDist, -b + s);
    return true;
  };

  // 射线与线段胶囊体的最近交点距离（用于地标墙/断墙）
  const rayCapsuleDist = (ox, oz, dx, dz, cap, maxDist) => {
    const mx = (cap.ax + cap.bx) * 0.5, mz = (cap.az + cap.bz) * 0.5;
    const halfLen = Math.hypot(cap.bx - cap.ax, cap.bz - cap.az) * 0.5;
    // 用 3 个沿线段分布的圆做快速近似，避免复杂二次式分支
    const r = Math.max(0.55, cap.r || 0.5);
    let best = rayCircleDist(ox, oz, dx, dz, mx, mz, r, maxDist);
    if (halfLen > 0.6) {
      best = rayCircleDist(ox, oz, dx, dz, cap.ax, cap.az, r, best);
      best = rayCircleDist(ox, oz, dx, dz, cap.bx, cap.bz, r, best);
    }
    return best;
  };

  const rayCapsuleSpan = (ox, oz, dx, dz, cap, maxDist, out) => {
    const mx = (cap.ax + cap.bx) * 0.5, mz = (cap.az + cap.bz) * 0.5;
    const halfLen = Math.hypot(cap.bx - cap.ax, cap.bz - cap.az) * 0.5;
    const r = Math.max(0.55, cap.r || 0.5);
    let hit = false, eMin = maxDist, eMax = 0;
    if (rayCircleSpan(ox, oz, dx, dz, mx, mz, r, maxDist, _subSpan)) {
      hit = true; eMin = _subSpan[0]; eMax = _subSpan[1];
    }
    if (halfLen > 0.6) {
      if (rayCircleSpan(ox, oz, dx, dz, cap.ax, cap.az, r, maxDist, _subSpan)) {
        hit = true;
        if (_subSpan[0] < eMin) eMin = _subSpan[0];
        if (_subSpan[1] > eMax) eMax = _subSpan[1];
      }
      if (rayCircleSpan(ox, oz, dx, dz, cap.bx, cap.bz, r, maxDist, _subSpan)) {
        hit = true;
        if (_subSpan[0] < eMin) eMin = _subSpan[0];
        if (_subSpan[1] > eMax) eMax = _subSpan[1];
      }
    }
    if (!hit) return false;
    out[0] = eMin;
    out[1] = Math.min(maxDist, eMax);
    return true;
  };

  // 射线与长水平边界石墙胶囊体的精确交点距离
  const rayHorizontalCapsuleDist = (ox, oz, dx, dz, cap, maxDist) => {
    const r = cap.r || 2.0;
    const cx0 = clamp(ox, cap.ax, cap.bx);
    const ddx = ox - cx0, ddz = oz - cap.az;
    if (ddx * ddx + ddz * ddz <= r * r) return maxDist; // 原点在墙体内部时放行
    let best = rayCircleDist(ox, oz, dx, dz, cap.ax, cap.az, r, maxDist);
    best = rayCircleDist(ox, oz, dx, dz, cap.bx, cap.bz, r, best);
    let tminX, tmaxX, tminZ, tmaxZ;
    if (Math.abs(dx) < 1e-8) {
      if (ox < cap.ax || ox > cap.bx) return best;
      tminX = -Infinity; tmaxX = Infinity;
    } else {
      const t1 = (cap.ax - ox) / dx, t2 = (cap.bx - ox) / dx;
      tminX = Math.min(t1, t2); tmaxX = Math.max(t1, t2);
    }
    const zMin = cap.az - r, zMax = cap.az + r;
    if (Math.abs(dz) < 1e-8) {
      if (oz < zMin || oz > zMax) return best;
      tminZ = -Infinity; tmaxZ = Infinity;
    } else {
      const t1 = (zMin - oz) / dz, t2 = (zMax - oz) / dz;
      tminZ = Math.min(t1, t2); tmaxZ = Math.max(t1, t2);
    }
    const tEnter = Math.max(tminX, tminZ);
    const tExit = Math.min(tmaxX, tmaxZ);
    if (tExit >= 0 && tEnter <= tExit && tEnter >= 0 && tEnter < best) best = tEnter;
    return best;
  };

  const rayHorizontalCapsuleSpan = (ox, oz, dx, dz, cap, maxDist, out) => {
    const r = cap.r || 2.0;
    const cx0 = clamp(ox, cap.ax, cap.bx);
    const ddx = ox - cx0, ddz = oz - cap.az;
    if (ddx * ddx + ddz * ddz <= r * r) return false;
    let hit = false, eMin = maxDist, eMax = 0;
    const addSpan = (t0, t1) => {
      if (t1 < 0 || t0 > t1) return;
      const a = Math.max(0, t0);
      if (a >= maxDist) return;
      hit = true;
      if (a < eMin) eMin = a;
      if (t1 > eMax) eMax = t1;
    };
    if (rayCircleSpan(ox, oz, dx, dz, cap.ax, cap.az, r, maxDist, _subSpan)) addSpan(_subSpan[0], _subSpan[1]);
    if (rayCircleSpan(ox, oz, dx, dz, cap.bx, cap.bz, r, maxDist, _subSpan)) addSpan(_subSpan[0], _subSpan[1]);
    let tminX, tmaxX, tminZ, tmaxZ, skip = false;
    if (Math.abs(dx) < 1e-8) {
      if (ox < cap.ax || ox > cap.bx) skip = true;
      else { tminX = -Infinity; tmaxX = Infinity; }
    } else {
      const t1 = (cap.ax - ox) / dx, t2 = (cap.bx - ox) / dx;
      tminX = Math.min(t1, t2); tmaxX = Math.max(t1, t2);
    }
    const zMin = cap.az - r, zMax = cap.az + r;
    if (!skip) {
      if (Math.abs(dz) < 1e-8) {
        if (oz < zMin || oz > zMax) skip = true;
        else { tminZ = -Infinity; tmaxZ = Infinity; }
      } else {
        const t1 = (zMin - oz) / dz, t2 = (zMax - oz) / dz;
        tminZ = Math.min(t1, t2); tmaxZ = Math.max(t1, t2);
      }
    }
    if (!skip) addSpan(Math.max(tminX, tminZ), Math.min(tmaxX, tmaxZ));
    if (!hit) return false;
    out[0] = eMin;
    out[1] = Math.min(maxDist, eMax);
    return true;
  };

  const raycastOccluder = (ox, oz, dx, dz, maxDist) => {
    let best = maxDist;
    const oList = (B && B.occluders) || globalOccluders;
    for (let i = 0; i < oList.length; i++) {
      const o = oList[i];
      // 快速包围盒过滤
      const ex = o.x - ox, ez = o.z - oz;
      if (Math.abs(ex) > best + o.r || Math.abs(ez) > best + o.r) continue;
      best = rayCircleDist(ox, oz, dx, dz, o.x, o.z, o.r, best);
    }
    const wCaps = (B && B.wallCapsules) || wallCapsules;
    for (let i = 0; i < wCaps.length; i++) {
      best = rayHorizontalCapsuleDist(ox, oz, dx, dz, wCaps[i], best);
    }
    // 兼顾周围已加载区块里的较大墙体与巨石碰撞体
    const rChunks = Math.min(2, Math.ceil(maxDist / CHUNK));
    const ci0 = clamp(Math.floor((ox + BH) / CHUNK), 0, NCH - 1);
    const cj0 = clamp(Math.floor((oz + BH) / CHUNK), 0, NCH - 1);
    for (let dj = -rChunks; dj <= rChunks; dj++) {
      const cj = cj0 + dj; if (cj < 0 || cj >= NCH) continue;
      for (let di = -rChunks; di <= rChunks; di++) {
        const ci = ci0 + di; if (ci < 0 || ci >= NCH) continue;
        const ch = activeChunks.get(ci + ',' + cj);
        if (!ch || !ch.occluders) continue;
        const ocs = ch.occluders.circles;
        for (let k = 0; k < ocs.length; k++) {
          const o = ocs[k];
          best = rayCircleDist(ox, oz, dx, dz, o.x, o.z, o.r, best);
        }
        const ops = ch.occluders.capsules;
        for (let k = 0; k < ops.length; k++) {
          best = rayCapsuleDist(ox, oz, dx, dz, ops[k], best);
        }
      }
    }
    return best;
  };

  // 迷雾射线只截断遮挡体背面（tExit），让巨石/石堆/厚墙本体先被照亮再遮挡其后方区域
  const raycastFogOccluder = (ox, oz, dx, dz, maxDist) => {
    let count = 0, bestEnter = maxDist, bestExit = maxDist;
    const record = (t0, t1) => {
      if (t0 < bestEnter) { bestEnter = t0; bestExit = t1; }
      if (count < _hit0.length) {
        _hit0[count] = t0;
        _hit1[count] = t1;
        count++;
      }
    };
    const oList = (B && B.occluders) || globalOccluders;
    for (let i = 0; i < oList.length; i++) {
      const o = oList[i];
      const ex = o.x - ox, ez = o.z - oz;
      if (Math.abs(ex) > maxDist + o.r || Math.abs(ez) > maxDist + o.r) continue;
      if (rayCircleSpan(ox, oz, dx, dz, o.x, o.z, o.r, maxDist, _span)) record(_span[0], _span[1]);
    }
    const wCaps = (B && B.wallCapsules) || wallCapsules;
    for (let i = 0; i < wCaps.length; i++) {
      if (rayHorizontalCapsuleSpan(ox, oz, dx, dz, wCaps[i], maxDist, _span)) record(_span[0], _span[1]);
    }
    const rChunks = Math.min(2, Math.ceil(maxDist / CHUNK));
    const ci0 = clamp(Math.floor((ox + BH) / CHUNK), 0, NCH - 1);
    const cj0 = clamp(Math.floor((oz + BH) / CHUNK), 0, NCH - 1);
    for (let dj = -rChunks; dj <= rChunks; dj++) {
      const cj = cj0 + dj; if (cj < 0 || cj >= NCH) continue;
      for (let di = -rChunks; di <= rChunks; di++) {
        const ci = ci0 + di; if (ci < 0 || ci >= NCH) continue;
        const ch = activeChunks.get(ci + ',' + cj);
        if (!ch || !ch.occluders) continue;
        const ocs = ch.occluders.circles;
        for (let k = 0; k < ocs.length; k++) {
          const o = ocs[k];
          if (rayCircleSpan(ox, oz, dx, dz, o.x, o.z, o.r, maxDist, _span)) record(_span[0], _span[1]);
        }
        const ops = ch.occluders.capsules;
        for (let k = 0; k < ops.length; k++) {
          if (rayCapsuleSpan(ox, oz, dx, dz, ops[k], maxDist, _span)) record(_span[0], _span[1]);
        }
      }
    }
    if (bestEnter >= maxDist) return maxDist;
    let grew = true;
    while (grew) {
      grew = false;
      for (let i = 0; i < count; i++) {
        if (_hit0[i] <= bestExit + 0.2 && _hit1[i] > bestExit) {
          bestExit = _hit1[i];
          grew = true;
        }
      }
    }
    return Math.min(maxDist, bestExit);
  };

  const hasLineOfSight = (x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.2) return true;
    const hit = raycastOccluder(x0, z0, dx / dist, dz / dist, dist);
    return hit >= dist - 0.25;
  };

  const zoneAt = (x, z) => {
    if (mapDef && mapDef.zoneAt) return mapDef.zoneAt(x, z);
    return 'green';
  };

  const B = {
    seed, index, kind, campR: lay.campR || 0, campWalkR: camp ? lay.campR - 1.2 : 0,
    mapId: lay.mapId || null, mapDef: mapDef || null, covers: lay.covers || [],
    deepBorder, wallSegments, wallCapsules, isBlockedByWall,
    occluders: globalOccluders, zoneAt, raycastOccluder, raycastFogOccluder, hasLineOfSight,
    lay, ponds, env, rng, sd, bio, hooks,
    pois: lay.pois, roads: lay.roads, bridges: lay.bridges,
    kx: lay.kx, zc: lay.cave.z, keepY: lay.keep.y, keep: lay.keep, gate: lay.gate, cave: lay.cave,
    SP, swl, fallAt, mirrored: false,
    hBase, hAt, heightAt, topAt: (x, z) => heightAt(x, z) + 2,
    dRoadAt, roadInfoAt, dStrAt, streamInfoAt, pondDistAt, cliffAt, pondD,
    roadBuckets, streamBuckets, pondBuckets, poiByChunk, poiAreaBuckets, bridgeByChunk,
    chunkRoads, chunkStreamSegs,
    group, activeChunks, pieces: [], chunkStates: new Map(), flames: [],
    beacon: { x: lay.keep.x - 2.6, y: lay.keep.y + 8.75, z: lay.keep.z + 2.05 },
    movingCast: false, lit: false, soupsDone: true,
    stats: { builtCount: 0, unloadedCount: 0, activeCount: 0 },
    getLastCl: () => _cl,
    getLastDr: () => _dr,
    getLastDs: () => _ds,
    forEachColliderNear(x, z, onCircle, onCapsule) {
      const oList = B.occluders || globalOccluders;
      if (onCircle && oList.length) {
        for (let i = 0; i < oList.length; i++) {
          const o = oList[i];
          if (Math.abs(o.x - x) <= o.r + 3 && Math.abs(o.z - z) <= o.r + 3) onCircle(o);
        }
      }
      const ci0 = clamp(Math.floor((x + BH) / CHUNK), 0, NCH - 1);
      const cj0 = clamp(Math.floor((z + BH) / CHUNK), 0, NCH - 1);
      for (let dj = -1; dj <= 1; dj++) {
        const cj = cj0 + dj; if (cj < 0 || cj >= NCH) continue;
        for (let di = -1; di <= 1; di++) {
          const ci = ci0 + di; if (ci < 0 || ci >= NCH) continue;
          const ch = activeChunks.get(ci + ',' + cj);
          if (!ch) continue;
          if (onCircle) {
            const cs = ch.colliders.circles;
            for (let k = 0; k < cs.length; k++) onCircle(cs[k]);
          }
          if (onCapsule) {
            const ps = ch.colliders.capsules;
            for (let k = 0; k < ps.length; k++) onCapsule(ps[k]);
          }
        }
      }
      if (onCapsule && wallCapsules.length) {
        for (let i = 0; i < wallCapsules.length; i++) {
          const c = wallCapsules[i];
          if (Math.abs(z - c.az) <= c.r + 3 && x >= c.ax - c.r - 3 && x <= c.bx + c.r + 3) onCapsule(c);
        }
      }
    },
  };

  // Warmup initial 3x3 region around the Keep gatehouse (and drop point if fixed raid)
  ensureChunksAround(B, lay.gate.x, lay.gate.z, 1);
  if (lay.drop) ensureChunksAround(B, lay.drop.x, lay.drop.z, 1);
  return B;
}

export function buildChunk(B, ci, cj) {
  const key = chunkKey(ci, cj);
  if (B.activeChunks.has(key)) return B.activeChunks.get(key);

  const crng = makeRng((B.seed * 73856093 ^ (ci * 19349663) ^ (cj * 83492791) ^ 0x517cc1b7) >>> 0);
  setSoupRng(makeRng((B.seed * 131 + ci * 97 + cj * 389 + 5) >>> 0));

  const sd = B.sd, bio = B.bio;
  const cx = -BH + (ci + 0.5) * CHUNK;
  const cz = -BH + (cj + 0.5) * CHUNK;
  const xMin = -BH + ci * CHUNK, xMax = xMin + CHUNK;
  const zMin = -BH + cj * CHUNK, zMax = zMin + CHUNK;

  const CPC = Math.round(CHUNK / CELL);
  const GW = CPC + 1;
  const VX = new Float32Array(GW * GW);
  const VZ = new Float32Array(GW * GW);
  const VY = new Float32Array(GW * GW);
  const VC = new Float32Array(GW * GW);
  const VDR = new Float32Array(GW * GW);
  const VDS = new Float32Array(GW * GW);
  const HG = new Float32Array(GW * GW);
  const hasPondHere = B.pondBuckets[cj * NCH + ci].length > 0;

  for (let lj = 0; lj < GW; lj++) {
    const gj = cj * CPC + lj;
    for (let li = 0; li < GW; li++) {
      const gi = ci * CPC + li;
      const o = lj * GW + li;
      const gx0 = -BH + gi * CELL, gz0 = -BH + gj * CELL;
      HG[o] = B.hAt(gx0, gz0);
      let x = gx0, z = gz0;
      if (gi % CPC !== 0 && gj % CPC !== 0) {
        x += (h2(gi, gj, sd) - 0.5) * 0.26;
        z += (h2(gi, gj, sd + 1) - 0.5) * 0.26;
        VY[o] = B.hAt(x, z);
      } else {
        VY[o] = HG[o];
      }
      VX[o] = x; VZ[o] = z; VC[o] = B.getLastCl(); VDR[o] = B.getLastDr(); VDS[o] = B.getLastDs();
    }
  }

  const chunk = {
    key, ci, cj, cx, cz, xMin, xMax, zMin, zMax, kind: 'chunk',
    soup: new Soup(), water: new Soup(), extras: [],
    colliders: { circles: [], capsules: [] },
    occluders: { circles: [], capsules: [] },
    fires: [], flames: [], HG, mesh: null, casterMesh: null, piece: null,
  };

  const tcol = (x, z, ny, cl, dr, ds0) => {
    const n1 = vnoise(x * 0.35 + sd, z * 0.35, 3), n2 = h2(Math.floor(x * 2 + 99), Math.floor(z * 2 + 99), sd + 2);
    if (cl > 0.5 || ny < 0.8) {
      let c = mixC(COL.stoneD, COL.stone, n1 * 0.9 + 0.1);
      if (ny > 0.93 && n1 > 0.5) c = mixC(c, COL.grassD, 0.4);
      return [mulC(c, 0.82 + 0.32 * n2), L_ROCK, 0.96];
    }
    let ds = ds0;
    if (hasPondHere) {
      const pds = B.pondDistAt(x, z);
      if (pds < 90) ds = Math.min(ds, Math.max(0, pds) + 0.55);
    }
    const glow = bio.bankGlow ? smooth(3.0, 1.1, ds) : 0;
    if (ds < 1.25) return [mixC(mulC(mixC(COL.mud, COL.earthD, n1), 0.6 + 0.25 * n2), [0.42, 0.09, 0.02], glow * 0.16), L_DIRT, glow ? 0.9 : 0.5, glow * 0.012];
    let c = mixC(COL.earth, COL.grass, smooth(0.4, 0.62, n1));
    if (dr < 5.0) c = mixC(c, COL.earthD, smooth(2.4, 0.5, dr - ROAD_HALF) * 0.55);
    return [mixC(mulC(c, 0.84 + 0.3 * n2), [0.42, 0.09, 0.02], glow * 0.1), L_DIRT, 0.97, glow * 0.007];
  };

  const S = chunk.soup;
  const vtx = o => [VX[o], VY[o], VZ[o]];
  for (let lj = 0; lj < CPC; lj++) {
    for (let li = 0; li < CPC; li++) {
      const oa = lj * GW + li, a = vtx(oa), b = vtx(oa + 1), c = vtx(oa + GW + 1), d = vtx(oa + GW);
      const cl = Math.max(VC[oa], VC[oa + 1], VC[oa + GW], VC[oa + GW + 1]);
      const dr = (VDR[oa] + VDR[oa + 1] + VDR[oa + GW] + VDR[oa + GW + 1]) * 0.25;
      const ds = Math.min(VDS[oa], VDS[oa + 1], VDS[oa + GW], VDS[oa + GW + 1]);
      const gi = ci * CPC + li, gj = cj * CPC + lj;
      const tris = ((gi + gj) & 1) ? [[a, d, c], [a, c, b]] : [[a, d, b], [b, d, c]];
      for (const t of tris) {
        _sa.set(t[1][0] - t[0][0], t[1][1] - t[0][1], t[1][2] - t[0][2]);
        _sb.set(t[2][0] - t[0][0], t[2][1] - t[0][1], t[2][2] - t[0][2]);
        _sn.crossVectors(_sa, _sb).normalize();
        const m = tcol((t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3, _sn.y, cl, dr, ds);
        S.tri(t[0], t[1], t[2], m[0], m[1], m[2], m[3] ? { emis: m[3] } : undefined);
      }
    }
  }

  // Outer Cliff Strata & Interior Chunk Skirts
  const facing = (a, b, c, d, ox, oz, col, layer, rough, o) => {
    _sa.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _sb.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    _sn.crossVectors(_sa, _sb);
    if (_sn.x * ox + _sn.z * oz + _sn.y * 1e-3 >= 0) S.quad(a, b, c, d, col, layer, rough, o);
    else S.quad(a, d, c, b, col, layer, rough, o);
  };
  const SC = bio.strata.map(h => C(h));
  const strataCol = k => k === 0 ? mulC(COL.earthD, 1.1) : mulC(SC[(k * 3 + Math.floor(h2(k, 7, sd + 40) * 3)) % SC.length], 0.8 + 0.35 * h2(k, 3, sd + 41));
  const LV = []; { let y = 13, i = 0; while (y > -11) { LV.push(y); y -= 0.5 + 0.95 * h2(i++, 9, sd + 47); } LV.push(-99); }
  const insetBase = (y, k) => y > -0.5 ? -(k & 1) * 0.1 : -(Math.min(1.0, (-0.5 - y) * 0.2) + (k & 1) * 0.16) + (y < -4.0 ? (-4.0 - y) * 0.6 : 0);
  const inset = (y, k, t) => insetBase(y, k) + (vnoise(t * 0.8, k * 3.1, sd + 45) - 0.5) * 0.14;
  const wallColumn = (ax, az, ay, bx, bz, by, ox, oz, outer, t0, t1) => {
    if (!outer) { facing([ax, ay, az], [ax, -4.6, az], [bx, -4.6, bz], [bx, by, bz], ox, oz, mulC(COL.stoneD, 0.7), L_ROCK, 1); return; }
    const bot = t => -5.0 - 2.2 * fbm(t * 0.45, 1.7, sd + 43, 2) - (h2(Math.floor(t * 2), 5, sd + 44) > 0.8 ? 1.3 : 0);
    const botA = bot(t0), botB = bot(t1);
    let yA = ay, yB = by, inA = 0, inB = 0, lvl = Math.min(ay, by) - 0.32, j = 0;
    while (LV[j] > lvl - 0.3) j++;
    for (let step = 0; step < 26; step++) {
      const wob = step ? 0.2 : 0;
      const loA = Math.max(lvl + wob * (vnoise(t0 * 1.3, j, sd + 46) - 0.5), botA);
      const loB = Math.max(lvl + wob * (vnoise(t1 * 1.3, j, sd + 46) - 0.5), botB);
      const vk = bio.vein && step > 0 && (j % 6) === 2 ? smooth(0.5, 0.68, vnoise(t0 * 0.35, j * 1.7, sd + 48)) : 0, vein = vk > 0.01;
      const col = vein ? mixC(strataCol(j + 3), [0.5, 0.11, 0.02], vk) : strataCol(step === 0 ? 0 : j + 3);
      const a1 = [ax - ox * inA, yA, az - oz * inA], a2 = [ax - ox * inA, loA, az - oz * inA], b2 = [bx - ox * inB, loB, bz - oz * inB], b1 = [bx - ox * inB, yB, bz - oz * inB];
      const glow = { emis: vein ? 0.008 + 0.075 * vk : 0.03 * smooth(-7.5, -1, (loA + yA) * 0.5) + 0.008 };
      if (yA - loA > 0.01 || yB - loB > 0.01) facing(a1, a2, b2, b1, ox, oz, col, step === 0 ? L_DIRT : L_ROCK, 0.97, glow);
      if (lvl <= botA && lvl <= botB) break;
      const nl = LV[j++], nA = inset(nl + 0.4, j, t0), nB = inset(nl + 0.4, j, t1);
      const l1 = [ax - ox * nA, loA, az - oz * nA], l2 = [bx - ox * nB, loB, bz - oz * nB];
      S.quad(a2, l1, l2, b2, mulC(col, 1.3), L_ROCK, 0.97, glow);
      S.quad(a2, b2, l2, l1, mulC(col, 0.45), L_ROCK, 0.97);
      yA = loA; yB = loB; inA = nA; inB = nB; lvl = nl;
    }
  };
  const buildEdge = (outer, getIdx, ox, oz, tOff) => {
    const st = outer ? 1 : 4;
    for (let k = 0; k < CPC; k += st) {
      const o1 = getIdx(k), o2 = getIdx(Math.min(CPC, k + st));
      const t0 = (ox === 0 ? VX[o1] : VZ[o1]) + tOff;
      const t1 = (ox === 0 ? VX[o2] : VZ[o2]) + tOff;
      wallColumn(VX[o1], VZ[o1], VY[o1], VX[o2], VZ[o2], VY[o2], ox, oz, outer, t0, t1);
    }
  };
  buildEdge(cj === 0, k => k, 0, -1, 0);
  buildEdge(cj === NCH - 1, k => CPC * GW + k, 0, 1, 50);
  buildEdge(ci === 0, k => k * GW, -1, 0, 100);
  buildEdge(ci === NCH - 1, k => k * GW + CPC, 1, 0, 150);
  const inx = (ci === 0 ? 2.1 : 0) - (ci === NCH - 1 ? 2.1 : 0), inz = (cj === 0 ? 2.1 : 0) - (cj === NCH - 1 ? 2.1 : 0);
  S.rock((inx || inz) ? 2.6 : 4.2, cx + inx, (inx || inz) ? -6.4 : -5.2, cz + inz, mulC(COL.stoneD, 0.7), { sq: 0.65, d: 0, jit: 0.1 });

  // Cobble Roads belonging to this chunk
  const cellIdx = cj * NCH + ci;
  const rSegs = B.chunkRoads[cellIdx];
  const OFF = [-1.72, -1.30, -0.86, -0.44, 0, 0.44, 0.86, 1.30, 1.72];
  const roadVertAt = (rd, idx, k) => {
    const pts = rd.pts, ys = rd.ys, len = pts.length;
    const ii = clamp(idx, 0, len - 1);
    const a = pts[Math.max(0, ii - 1)], b = pts[Math.min(len - 1, ii + 1)];
    const ddx = b[0] - a[0], ddz = b[1] - a[1], dl = Math.hypot(ddx, ddz) || 1;
    const ttx = ddx / dl, ttz = ddz / dl;
    const off = OFF[k], s = ii * PATH_STEP;
    const wj = Math.abs(off) > 1.38 ? 1 + (fbm(s * 0.5, k, sd + 20, 2) - 0.5) * 0.24 : 1;
    const x = pts[ii][0] - ttz * off * wj, z = pts[ii][1] + ttx * off * wj;
    let y = ys[ii] + 0.04 * (1 - (off / 1.35) * (off / 1.35));
    const nz = fbm(x * 0.45, z * 0.45, sd + 21, 2);
    let c = mulC(COL.road, 0.78 + 0.42 * nz), rough = 0.6;
    const rut = Math.abs(Math.abs(off) - 0.64) < 0.28 ? smooth(0.38, 0.62, fbm(s * 0.22, off > 0 ? 3 : 9, sd + 23, 2)) : 0;
    c = mixC(c, COL.roadD, rut * 0.75); y -= rut * 0.022;
    if (Math.abs(off) > 1.38) { c = mixC(c, COL.earth, 0.8); rough = 0.95; y = B.hAt(x, z) + 0.015; }
    return [x, y, z, c, rough];
  };
  const waterV = (x, y, z, u, w, flow, rough) => chunk.water.v(x, y, z, 0, 1, 0, 1, 1, 1, u, w, 0, rough, flow, 0);

  for (let rs = 0; rs < rSegs.length; rs++) {
    const seg = rSegs[rs];
    const rowA = OFF.map((_, k) => roadVertAt(seg.road, seg.i, k));
    const rowB = OFF.map((_, k) => roadVertAt(seg.road, seg.i + 1, k));
    for (let k = 0; k < OFF.length - 1; k++) {
      const a = rowA[k], b = rowA[k + 1], c = rowB[k + 1], d = rowB[k];
      for (const v of [a, b, c, a, c, d]) {
        S.v(v[0], v[1], v[2], 0, 1, 0, v[3][0], v[3][1], v[3][2], v[0] * 0.25, v[2] * 0.25, L_COBBLE, v[4]);
      }
    }
    if (bio.puddles > 0 && crng() < 0.06 && B.dStrAt(seg.ax, seg.az) > 4.2) {
      const px0 = lerp(seg.ax, seg.bx, 0.5) + crng.range(-0.6, 0.6);
      const pz0 = lerp(seg.az, seg.bz, 0.5) + crng.range(-0.6, 0.6);
      const py0 = (seg.ay + seg.by) * 0.5 + 0.044, rr0 = crng.range(0.36, 0.72);
      for (let k = 0; k < 9; k++) {
        const a0 = k / 9 * TAU, a1 = (k + 1) / 9 * TAU;
        const p1 = [px0 + Math.cos(a0) * rr0, pz0 + Math.sin(a0) * rr0];
        const p2 = [px0 + Math.cos(a1) * rr0, pz0 + Math.sin(a1) * rr0];
        waterV(px0, py0, pz0, px0, pz0, 0, 0.16);
        waterV(p2[0], py0, p2[1], p2[0], p2[1], 0, 0.16);
        waterV(p1[0], py0, p1[1], p1[0], p1[1], 0, 0.16);
      }
    }
  }

  // Stream water quads belonging to this chunk
  const sSegs = B.chunkStreamSegs[cellIdx];
  for (let ss = 0; ss < sSegs.length; ss++) {
    const sg = sSegs[ss];
    const u = sg.u, SP = B.SP, sn = SP.length;
    const prevP = SP[Math.max(0, u - 1)], nextP = SP[Math.min(sn - 1, u + 2)];
    const d0x = sg.bx - prevP[0], d0z = sg.bz - prevP[1], l0 = Math.hypot(d0x, d0z) || 1;
    const d1x = nextP[0] - sg.ax, d1z = nextP[1] - sg.az, l1 = Math.hypot(d1x, d1z) || 1;
    const wa = 0.76 + 0.14 * Math.sin(u * 0.7);
    const wb = 0.76 + 0.14 * Math.sin((u + 1) * 0.7);
    const n0x = -d0z / l0 * wa, n0z = d0x / l0 * wa;
    const n1x = -d1z / l1 * wb, n1z = d1x / l1 * wb;
    const u0 = u * 0.6, u1 = (u + 1) * 0.6;
    const q = [
      [sg.ax - n0x, sg.wla, sg.az - n0z, -wa, u0],
      [sg.ax + n0x, sg.wla, sg.az + n0z, wa, u0],
      [sg.bx + n1x, sg.wlb, sg.bz + n1z, wb, u1],
      [sg.bx - n1x, sg.wlb, sg.bz - n1z, -wb, u1],
    ];
    for (const k of [0, 1, 2, 0, 2, 3]) waterV(q[k][0], q[k][1], q[k][2], q[k][3], q[k][4], 1.25, 0.24);
  }

  // Ponds overlapping this chunk
  const pondsHere = B.pondBuckets[cellIdx];
  for (let qp = 0; qp < pondsHere.length; qp++) {
    const q = pondsHere[qp], R2 = q.r + 0.6;
    const ix0 = Math.max(Math.floor(xMin), Math.floor(q.x - R2));
    const ix1 = Math.min(Math.ceil(xMax), Math.ceil(q.x + R2));
    const iz0 = Math.max(Math.floor(zMin), Math.floor(q.z - R2));
    const iz1 = Math.min(Math.ceil(zMax), Math.ceil(q.z + R2));
    for (let z = iz0; z < iz1; z++) {
      for (let x = ix0; x < ix1; x++) {
        if (x + 0.5 < xMin || x + 0.5 >= xMax || z + 0.5 < zMin || z + 0.5 >= zMax) continue;
        if (Math.hypot(x + 0.5 - q.x, z + 0.5 - q.z) > R2 + 0.8) continue;
        for (const [dx, dz] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
          waterV(x + dx, q.y, z + dz, (x + dx) * 0.8, (z + dz) * 0.8, 0.02, 0.14);
        }
      }
    }
  }

  // Ember glowing lava cracks
  if (bio.key === 'ember') {
    for (let q = 0; q < 5; q++) {
      let x = crng.range(xMin + 1.5, xMax - 1.5), z = crng.range(zMin + 1.5, zMax - 1.5), a = crng.range(0, TAU);
      if (B.dRoadAt(x, z) < ROAD_HALF + 0.8 || B.dStrAt(x, z) < 1.5 || B.dStrAt(x, z) > 10) continue;
      if (Math.abs(B.hAt(x + 0.6, z) - B.hAt(x - 0.6, z)) > 0.3) continue;
      for (let sgm = 0, m = crng.int(4, 7); sgm < m; sgm++) {
        a += crng.range(-0.8, 0.8);
        const l = crng.range(0.25, 0.6), x2 = clamp(x + Math.cos(a) * l, xMin + 0.2, xMax - 0.2), z2 = clamp(z + Math.sin(a) * l, zMin + 0.2, zMax - 0.2);
        const wd = crng.range(0.02, 0.05), wx = -Math.sin(a) * wd, wz = Math.cos(a) * wd;
        const y1 = B.hAt(x, z) + 0.03, y2 = B.hAt(x2, z2) + 0.03, o = { emis: crng.range(0.12, 0.3) }, col = [0.75, 0.2, 0.03];
        S.quad([x - wx, y1, z - wz], [x + wx, y1, z + wz], [x2 + wx, y2, z2 + wz], [x2 - wx, y2, z2 - wz], col, L_PLAIN, 1, o);
        S.quad([x - wx, y1, z - wz], [x2 - wx, y2, z2 - wz], [x2 + wx, y2, z2 + wz], [x + wx, y1, z + wz], col, L_PLAIN, 1, o);
        x = x2; z = z2;
      }
    }
  }

  buildChunkProps(B, chunk, crng);

  const shiftSoup = sp => {
    const P = sp.P;
    for (let i = 0; i < P.length; i += 3) { P[i] -= cx; P[i + 2] -= cz; }
  };
  shiftSoup(chunk.soup);
  if (chunk.water && chunk.water.verts) shiftSoup(chunk.water);
  for (const ex of chunk.extras) shiftSoup(ex.soup);

  {
    const sp = chunk.soup.P, ss = chunk.soup.S, n = sp.length;
    const CP = new Float32Array(n);
    let o = 0;
    for (let i = 0; i < n; i += 9) {
      if (Math.max(sp[i + 1], sp[i + 4], sp[i + 7]) < -1.3) continue;
      const v = i / 3 * 4;
      if (ss[v] === L_PLAIN && Math.max(ss[v + 2], ss[v + 6], ss[v + 10]) >= 0.6) continue;
      for (let k = 0; k < 9; k++) CP[o++] = sp[i + k];
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.BufferAttribute(CP.subarray(0, o), 3));
    cg.computeBoundingSphere();
    const cm = chunk.casterMesh = new THREE.Mesh(cg, MAT.caster);
    cm.castShadow = true;
    cm.frustumCulled = true;
    cm.visible = !B.movingCast;
  }

  const mesh = chunk.mesh = new THREE.Mesh(chunk.soup.build(), MAT.world);
  mesh.castShadow = !!B.movingCast;
  mesh.receiveShadow = true;
  mesh.position.set(cx, 0, cz);
  mesh.add(chunk.casterMesh);

  if (chunk.water && chunk.water.verts) {
    const wm = new THREE.Mesh(chunk.water.build(), MAT.water);
    wm.receiveShadow = true;
    mesh.add(wm);
  }
  for (const ex of chunk.extras) {
    const em = new THREE.Mesh(ex.soup.build(), ex.mat);
    em.renderOrder = ex.order || 0;
    mesh.add(em);
  }

  if (B.fallAt && B.fallAt.x >= xMin - 0.5 && B.fallAt.x <= xMax + 0.5 && B.fallAt.z >= zMin - 0.5 && B.fallAt.z <= zMax + 0.5) {
    const f = B.fallAt, ex = -f.oz, ez = f.ox, w = f.w * 1.05;
    const NR = 12, pos = [], uv = [], idx = [];
    for (let r = 0; r <= NR; r++) {
      const v = r / NR, tau = 1.3 * v, out = f.ext + f.v0 * tau, dy = -4.5 * tau * tau, ww = w * (1 + 0.35 * v);
      for (const sd2 of [-1, 1]) {
        pos.push(f.x + f.ox * out + ex * ww * sd2 - cx, f.y + dy, f.z + f.oz * out + ez * ww * sd2 - cz);
        uv.push(sd2 * 0.5 + 0.5, v);
      }
    }
    for (let i = 0; i < NR; i++) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    fg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    fg.setIndex(idx);
    const fm = new THREE.Mesh(fg, MAT.fall);
    fm.renderOrder = 2;
    mesh.add(fm);
  }

  const piece = chunk.piece = {
    mesh, cx, cy: 0, cz, kind: 'chunk', ci, cj, t: 0, delay: 0,
    spin: new THREE.Vector3(rr(-1, 1), rr(-1, 1), rr(-1, 1)),
  };
  B.group.add(mesh);
  B.pieces.push(piece);
  B.activeChunks.set(key, chunk);

  if (B.lit && chunk.fires.length) {
    for (const f of chunk.fires) {
      const fl = addFlame(Object.assign({ x: f.x, y: f.y, z: f.z, size: f.size, embers: 0.5, glow: 0.8, on: LT.beaconOn || 1 }, f.fx));
      chunk.flames.push(fl);
      B.flames.push(fl);
    }
  }

  chunk.soup = chunk.water = null;
  chunk.extras.length = 0;
  B.stats.builtCount++;
  B.stats.activeCount = B.activeChunks.size;
  return chunk;
}

export function unloadChunk(B, key) {
  const chunk = B.activeChunks.get(key);
  if (!chunk) return false;
  if (B.hooks && B.hooks.onChunkUnloaded) B.hooks.onChunkUnloaded(B, chunk.ci, chunk.cj);
  if (chunk.mesh) {
    if (chunk.mesh.parent) chunk.mesh.parent.remove(chunk.mesh);
    chunk.mesh.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
  for (const fl of chunk.flames) {
    removeFlame(fl);
    const bi = B.flames.indexOf(fl);
    if (bi >= 0) B.flames.splice(bi, 1);
  }
  chunk.flames.length = 0;
  const pi = B.pieces.indexOf(chunk.piece);
  if (pi >= 0) swapRemove(B.pieces, pi);
  B.activeChunks.delete(key);
  B.stats.unloadedCount++;
  B.stats.activeCount = B.activeChunks.size;
  return true;
}

export function ensureChunksAround(B, wx, wz, radius = 1) {
  if (!B || !B.activeChunks) return;
  const hci = clamp(Math.floor((wx + BH) / CHUNK), 0, NCH - 1);
  const hcj = clamp(Math.floor((wz + BH) / CHUNK), 0, NCH - 1);
  for (let dj = -radius; dj <= radius; dj++) {
    const cj = hcj + dj; if (cj < 0 || cj >= NCH) continue;
    for (let di = -radius; di <= radius; di++) {
      const ci = hci + di; if (ci < 0 || ci >= NCH) continue;
      buildChunk(B, ci, cj);
    }
  }
}

export function updateChunkStreaming(B, hx, hz, budget = 2) {
  if (!B || !B.activeChunks) return 0;
  const hci = clamp(Math.floor((hx + BH) / CHUNK), 0, NCH - 1);
  const hcj = clamp(Math.floor((hz + BH) / CHUNK), 0, NCH - 1);
  const missing = [];
  for (let dj = -CHUNK_LOAD_R; dj <= CHUNK_LOAD_R; dj++) {
    const cj = hcj + dj; if (cj < 0 || cj >= NCH) continue;
    for (let di = -CHUNK_LOAD_R; di <= CHUNK_LOAD_R; di++) {
      const ci = hci + di; if (ci < 0 || ci >= NCH) continue;
      if (!B.activeChunks.has(chunkKey(ci, cj))) {
        const cx = -BH + (ci + 0.5) * CHUNK, cz = -BH + (cj + 0.5) * CHUNK;
        missing.push({ ci, cj, d2: dist2(cx, cz, hx, hz) });
      }
    }
  }
  missing.sort((a, b) => a.d2 - b.d2);
  let built = 0;
  for (let i = 0; i < Math.min(budget, missing.length); i++) {
    const m = missing[i];
    buildChunk(B, m.ci, m.cj);
    if (B.hooks && B.hooks.onChunkLoaded) B.hooks.onChunkLoaded(B, m.ci, m.cj);
    built++;
  }
  const canUnload = !B.hooks || !B.hooks.canUnload || B.hooks.canUnload(B);
  if (canUnload) {
    const toUnload = [];
    for (const [k, ch] of B.activeChunks) {
      if (Math.max(Math.abs(ch.ci - hci), Math.abs(ch.cj - hcj)) > CHUNK_UNLOAD_R) toUnload.push(k);
    }
    for (let i = 0; i < toUnload.length; i++) unloadChunk(B, toUnload[i]);
  }
  return built;
}

export function setBoardCasting(B, moving) {
  if (!B || !B.activeChunks) return;
  B.movingCast = !!moving;
  for (const ch of B.activeChunks.values()) {
    if (ch.casterMesh) ch.casterMesh.visible = !moving;
    if (ch.mesh) ch.mesh.castShadow = !!moving;
  }
}

export function disposeBoard(B) {
  if (!B || !B.activeChunks) return;
  const keys = Array.from(B.activeChunks.keys());
  for (const k of keys) unloadChunk(B, k);
  if (B.group && B.group.parent) B.group.parent.remove(B.group);
}
