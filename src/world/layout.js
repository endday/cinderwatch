import { PI, HPI, clamp, lerp, sat, angDiff, makeRng } from '../core/util.js';
import { BH, ROAD_HALF, PATH_STEP, POI_META } from './constants.js';

export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = sat(t);
  const cx = ax + dx * t, cz = az + dz * t;
  return Math.hypot(px - cx, pz - cz);
}

export function segInter(a, b, c, d) {
  const r0 = b[0] - a[0], r1 = b[1] - a[1], s0 = d[0] - c[0], s1 = d[1] - c[1], den = r0 * s1 - r1 * s0;
  if (Math.abs(den) < 1e-9) return -1;
  const t = ((c[0] - a[0]) * s1 - (c[1] - a[1]) * s0) / den;
  const u = ((c[0] - a[0]) * r1 - (c[1] - a[1]) * r0) / den;
  return (t >= 0 && t <= 1 && u >= 0 && u <= 1) ? t : -1;
}

export function resample(raw, step) {
  const out = [raw[0].slice()];
  let acc = 0;
  for (let i = 1; i < raw.length; i++) {
    let ax = raw[i - 1][0], az = raw[i - 1][1];
    const bx = raw[i][0], bz = raw[i][1];
    let seg = Math.hypot(bx - ax, bz - az);
    if (seg < 1e-6) continue;
    while (acc + seg >= step) {
      const t = (step - acc) / seg;
      ax = ax + (bx - ax) * t;
      az = az + (bz - az) * t;
      out.push([ax, az]);
      seg = Math.hypot(bx - ax, bz - az);
      acc = 0;
    }
    acc += seg;
  }
  const l = raw[raw.length - 1], o = out[out.length - 1];
  if (Math.hypot(l[0] - o[0], l[1] - o[1]) > step * 0.4) out.push(l.slice());
  return out;
}

export function catmull(pts, step) {
  const raw = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < 24; k++) {
      const t = k / 24, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      raw.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  raw.push(pts[pts.length - 1].slice());
  return resample(raw, step);
}

export function relax(poly, iters) {
  for (let k = 0; k < iters; k++) {
    for (let i = 1; i < poly.length - 1; i++) {
      poly[i][0] = poly[i][0] * 0.5 + (poly[i - 1][0] + poly[i + 1][0]) * 0.25;
      poly[i][1] = poly[i][1] * 0.5 + (poly[i - 1][1] + poly[i + 1][1]) * 0.25;
    }
  }
  return poly;
}

export function polyMinDist(poly, x, z, i0 = 0, i1 = poly.length - 1) {
  let best = 1e9, bi = 0;
  for (let i = i0; i < i1; i++) {
    const d = segDist(x, z, poly[i][0], poly[i][1], poly[i + 1][0], poly[i + 1][1]);
    if (d < best) { best = d; bi = i; }
  }
  return [best, bi];
}

export function genLayout(seed, index = 0) {
  const rng = makeRng((seed * 7919 + 13) >>> 0);
  const flipX = (index & 1) === 1;

  // 1. Place 16 POIs on a 4x4 macro sector grid within [-(BH - 14), BH - 14]
  const GN = 4, GS = Math.round(BH * 0.46), LIM = BH - 14;
  const arenaSx = 1 + rng.int(0, 1);
  const baseKinds = ['cathedral', 'courtyard', 'graveyard', 'sanctum', 'cave', 'crossroads', 'ruinTower'];
  const otherKinds = baseKinds.concat(baseKinds);
  for (let i = otherKinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = otherKinds[i]; otherKinds[i] = otherKinds[j]; otherKinds[j] = t;
  }

  const pois = [];
  let otherIdx = 0;
  for (let sz = 0; sz < GN; sz++) {
    for (let sx = 0; sx < GN; sx++) {
      const baseX = (sx - (GN - 1) * 0.5) * GS, baseZ = (sz - (GN - 1) * 0.5) * GS;
      let type, px, pz;
      if (sx === 1 && sz === 0) {
        type = 'keep';
        px = baseX + rng.range(-12, 12);
        pz = baseZ + rng.range(-3, 2);
      } else if (sz === GN - 1 && sx === arenaSx) {
        type = 'arena';
        px = clamp(baseX + rng.range(-10, 10), -LIM, LIM);
        pz = clamp(baseZ + rng.range(-4, 10), -LIM, LIM);
      } else {
        type = otherKinds[otherIdx++];
        px = clamp(baseX + rng.range(-12, 12), -LIM, LIM);
        pz = clamp(baseZ + rng.range(-12, 12), -LIM, LIM);
      }
      if (flipX) px = -px;
      const meta = POI_META[type];
      pois.push({
        id: pois.length,
        type,
        name: meta.name,
        x: px,
        z: pz,
        y: 0,
        r: meta.r,
        flatR: meta.flatR,
        clearR: meta.clearR,
        ang: 0,
        discovered: type === 'keep',
      });
    }
  }

  // Ensure minimum 34m separation between any two POIs
  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < pois.length; i++) {
      if (pois[i].type === 'keep') continue;
      for (let j = 0; j < pois.length; j++) {
        if (i === j) continue;
        const dx = pois[i].x - pois[j].x, dz = pois[i].z - pois[j].z;
        const d = Math.hypot(dx, dz) || 1;
        if (d < 34) {
          const push = (34 - d) * 0.5;
          pois[i].x = clamp(pois[i].x + (dx / d) * push, -LIM, LIM);
          pois[i].z = clamp(pois[i].z + (dz / d) * push, -(BH - 20), LIM);
        }
      }
    }
  }

  const keep = pois.find(p => p.type === 'keep');
  const arena = pois.find(p => p.type === 'arena');
  const cave = pois.find(p => p.type === 'cave') || pois[3];
  const gate = { x: keep.x, z: keep.z + 6.2, y: 0 };

  const anchorOf = p => (p.type === 'keep' ? [gate.x, gate.z] : [p.x, p.z]);

  // 2. Build Multi-Branch Road Graph: Prim MST + up to 3 Loop Edges
  const N = pois.length;
  const inTree = new Uint8Array(N);
  const edges = [];
  const edgeSet = new Set();
  const deg = new Uint8Array(N);
  inTree[keep.id] = 1;
  for (let step = 1; step < N; step++) {
    let bestU = -1, bestV = -1, bestD = 1e9;
    for (let u = 0; u < N; u++) {
      if (!inTree[u]) continue;
      for (let v = 0; v < N; v++) {
        if (inTree[v]) continue;
        const d = Math.hypot(pois[u].x - pois[v].x, pois[u].z - pois[v].z);
        if (d < bestD) { bestD = d; bestU = u; bestV = v; }
      }
    }
    if (bestU >= 0 && bestV >= 0) {
      inTree[bestV] = 1;
      const a = Math.min(bestU, bestV), b = Math.max(bestU, bestV);
      edgeSet.add(a + ':' + b);
      edges.push([bestU, bestV]);
      deg[bestU]++; deg[bestV]++;
    }
  }

  // Candidate loop edges
  const candPairs = [];
  for (let u = 0; u < N; u++) {
    for (let v = u + 1; v < N; v++) {
      if (edgeSet.has(u + ':' + v)) continue;
      const d = Math.hypot(pois[u].x - pois[v].x, pois[u].z - pois[v].z);
      if (d > BH * 1.05) continue;
      let blocked = false;
      for (let k = 0; k < N; k++) {
        if (k === u || k === v) continue;
        if (segDist(pois[k].x, pois[k].z, pois[u].x, pois[u].z, pois[v].x, pois[v].z) < 15) { blocked = true; break; }
      }
      if (!blocked) candPairs.push({ u, v, d });
    }
  }
  candPairs.sort((a, b) => a.d - b.d);
  let loopsAdded = 0;
  for (const c of candPairs) {
    if (loopsAdded >= 3) break;
    if (deg[c.u] >= 4 || deg[c.v] >= 4) continue;
    edges.push([c.u, c.v]);
    deg[c.u]++; deg[c.v]++;
    loopsAdded++;
  }

  const roads = [];
  const adj = Array.from({ length: N }, () => []);
  for (let ei = 0; ei < edges.length; ei++) {
    const u = edges[ei][0], v = edges[ei][1];
    const pu = pois[u], pv = pois[v];
    const A = anchorOf(pu), B = anchorOf(pv);
    const dx = B[0] - A[0], dz = B[1] - A[1], len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    const ctrl = [A];
    if (pu.type === 'keep') ctrl.push([A[0] + nx * rng.range(-4, 4), A[1] + 5.5]);
    const bend1 = rng.range(-10, 10) * Math.min(1.2, len / 55);
    const bend2 = rng.range(-10, 10) * Math.min(1.2, len / 55);
    if (len > 48) {
      ctrl.push([
        clamp(lerp(A[0], B[0], 0.34) + nx * bend1, -BH + 10, BH - 10),
        clamp(lerp(A[1], B[1], 0.34) + nz * bend1, -BH + 10, BH - 10),
      ]);
      ctrl.push([
        clamp(lerp(A[0], B[0], 0.68) + nx * bend2, -BH + 10, BH - 10),
        clamp(lerp(A[1], B[1], 0.68) + nz * bend2, -BH + 10, BH - 10),
      ]);
    } else {
      ctrl.push([
        clamp(lerp(A[0], B[0], 0.5) + nx * bend1, -BH + 10, BH - 10),
        clamp(lerp(A[1], B[1], 0.5) + nz * bend1, -BH + 10, BH - 10),
      ]);
    }
    if (pv.type === 'keep') ctrl.push([B[0] + nx * rng.range(-4, 4), B[1] + 5.5]);
    ctrl.push(B);

    let poly = relax(catmull(ctrl, PATH_STEP), 3);
    poly = resample(poly, PATH_STEP);
    const road = { id: ei, a: u, b: v, pts: poly, L: (poly.length - 1) * PATH_STEP };
    roads.push(road);
    adj[u].push({ to: v, road, rev: false });
    adj[v].push({ to: u, road, rev: true });
  }

  // Aim cave entrance along its primary connected road
  if (adj[cave.id] && adj[cave.id].length > 0) {
    const er = adj[cave.id][0];
    const rpts = er.road.pts;
    const pA = er.rev ? rpts[rpts.length - 1] : rpts[0];
    const pB = er.rev ? rpts[Math.max(0, rpts.length - 5)] : rpts[Math.min(rpts.length - 1, 4)];
    cave.ang = Math.atan2(pB[1] - pA[1], pB[0] - pA[0]);
  }

  // 3. Meandering River & Stone Bridges
  let bestStream = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    const K = BH / 96; // 河道的起止范围随地图大小等比放大
    const z0 = rng.range(-36 * K, 26 * K);
    const exitFront = rng.chance(0.45);
    const p0 = [-BH - 2, z0];
    const p4 = exitFront ? [rng.range(-48 * K, 56 * K), BH + 2] : [BH + 2, rng.range(-26 * K, 46 * K)];
    const mid1 = [lerp(p0[0], p4[0], 0.30) + rng.range(-12, 12), lerp(p0[1], p4[1], 0.30) + rng.range(-22, 22)];
    const mid2 = [lerp(p0[0], p4[0], 0.66) + rng.range(-12, 12), lerp(p0[1], p4[1], 0.66) + rng.range(-22, 22)];
    const sp = catmull([p0, mid1, mid2, p4], 1.2);
    if (sp.length < 30) continue;

    // Reject if river cuts right through any POI plaza core
    let hitsPoi = false;
    for (const poi of pois) {
      if (polyMinDist(sp, poi.x, poi.z)[0] < poi.flatR + 2.4) { hitsPoi = true; break; }
    }
    if (hitsPoi) continue;

    const bridges = [];
    for (const road of roads) {
      const rp = road.pts;
      for (let i = 0; i < sp.length - 1; i += 2) {
        const si1 = Math.min(sp.length - 1, i + 2);
        for (let j = 0; j < rp.length - 1; j += 2) {
          const rj1 = Math.min(rp.length - 1, j + 2);
          const tt = segInter(sp[i], sp[si1], rp[j], rp[rj1]);
          if (tt < 0) continue;
          const bx = sp[i][0] + (sp[si1][0] - sp[i][0]) * tt;
          const bz = sp[i][1] + (sp[si1][1] - sp[i][1]) * tt;
          const sa = Math.atan2(sp[si1][1] - sp[i][1], sp[si1][0] - sp[i][0]);
          const ra = Math.atan2(rp[rj1][1] - rp[j][1], rp[rj1][0] - rp[j][0]);
          let rel = Math.abs(angDiff(sa, ra));
          if (rel > HPI) rel = PI - rel;
          if (rel < 0.62) continue;
          if (Math.abs(bx) > BH - 9 || Math.abs(bz) > BH - 9) continue;
          if (pois.some(p => Math.hypot(bx - p.x, bz - p.z) < p.clearR + 3.2)) continue;
          if (bridges.some(b => Math.hypot(bx - b.x, bz - b.z) < 16)) continue;
          bridges.push({ x: bx, z: bz, y: 0, ang: ra, roadId: road.id, roadIdx: j, streamIdx: i });
        }
      }
    }
    if (bridges.length >= 1) {
      bestStream = { pts: sp, bridges: bridges.slice(0, 4) };
      break;
    }
    if (!bestStream) bestStream = { pts: sp, bridges };
  }
  if (!bestStream) {
    bestStream = { pts: catmull([[-BH - 2, 10], [-20, 14], [30, 8], [BH + 2, 20]], 1.2), bridges: [] };
  }

  // 4. Ponds in wilderness pockets
  const nearRoadAny = (x, z, rMin) => {
    for (const r of roads) {
      for (let i = 0; i < r.pts.length - 1; i += 2) {
        if (segDist(x, z, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]) < rMin) return true;
      }
    }
    return false;
  };
  const ponds = [];
  for (let t = 0; t < 640 && ponds.length < Math.round(BH * 0.16); t++) {
    const r = rng.range(1.9, 3.3);
    const x = rng.range(-BH + 10 + r, BH - 10 - r);
    const z = rng.range(-BH + 10 + r, BH - 10 - r);
    if (pois.some(p => Math.hypot(x - p.x, z - p.z) < p.clearR + r + 2.5)) continue;
    if (nearRoadAny(x, z, ROAD_HALF + r + 3.2)) continue;
    if (polyMinDist(bestStream.pts, x, z)[0] < 5.5 + r) continue;
    if (ponds.some(q => Math.hypot(x - q.x, z - q.z) < q.r + r + 8.5)) continue;
    ponds.push({ x, z, r, y: 0 });
  }

  return {
    seed, index, pois, keep, arena, cave, gate, kx: keep.x,
    roads, stream: bestStream.pts, bridges: bestStream.bridges,
    ponds, mirrored: false,
  };
}

// 基地：一张固定的小地图。北面是堡垒门楼（出发门），四个功能建筑围着中央广场，外面一圈栅栏。
export const CAMP_R = 30;
export const CAMP_USE_DIST = 3.5;

export function genCampLayout(seed) {
  const spots = [['keep', 0, -19], ['campDepot', -15, -6], ['campForge', 15, -6], ['campBoard', -11, 9], ['campAltar', 11, 9]];
  const pois = spots.map(([type, x, z], id) => {
    const meta = POI_META[type];
    // 正面朝向广场中心；门楼固定朝 +z（gate 在 keep.z + 6.2）
    const ang = type === 'keep' ? 0 : Math.atan2(-x, -z);
    return {
      id, type, name: meta.name, x, z, y: 0,
      r: meta.r, flatR: meta.flatR,
      // 门楼在广场北端，清除半径收小一点才不出围墙；基地里植被本来就整体排除
      clearR: type === 'keep' ? 9.5 : meta.clearR,
      ang, discovered: true,
      // 使用点：中心沿正面方向偏 3.5 米，玩家站在这里按 E
      ux: x + Math.sin(ang) * CAMP_USE_DIST, uz: z + Math.cos(ang) * CAMP_USE_DIST,
    };
  });
  const keep = pois[0];
  const gate = { x: keep.x, z: keep.z + 6.2, y: 0 };
  const anchorOf = p => (p.type === 'keep' ? [gate.x, gate.z] : [p.ux, p.uz]);
  const links = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 3], [3, 4], [4, 2]];
  const roads = links.map(([a, b], id) => {
    const poly = resample(relax(catmull([anchorOf(pois[a]), anchorOf(pois[b])], PATH_STEP), 3), PATH_STEP);
    return { id, a, b, pts: poly, L: (poly.length - 1) * PATH_STEP };
  });
  return {
    seed, index: 0, kind: 'camp', campR: CAMP_R,
    pois, keep, arena: null, cave: pois[1], gate, kx: keep.x,
    roads,
    // 建图要求溪流至少有 1 个点；放一个远离基地的点，不会产生河
    stream: [[-70, 80]], bridges: [], ponds: [], mirrored: false,
  };
}

// 固定布局的搜打撤地图（V1.3 图 1 灰烬边陲）：固定地标、掩体与三层区域，点位池每局按种子随机抽取
export function genRaidLayout(mapDef, seed, opts = {}) {
  const rng = makeRng((seed * 7919 + 31) >>> 0);
  const pois = mapDef.pois.map((p, id) => {
    const meta = POI_META[p.type];
    return {
      id,
      type: p.type,
      name: meta.name,
      x: p.x,
      z: p.z,
      y: 0,
      zone: p.zone,
      r: meta.r,
      flatR: meta.flatR,
      clearR: meta.clearR,
      ang: 0,
      discovered: p.type === 'keep',
    };
  });
  const keep = pois.find(p => p.type === 'keep') || pois[0];
  const arena = pois.find(p => p.type === 'arena') || pois[pois.length - 1];
  const cave = pois.find(p => p.type === 'cave') || pois[1];
  const gate = { x: keep.x, z: keep.z + 6.2, y: 0 };
  const anchorOf = p => (p.type === 'keep' ? [gate.x, gate.z] : [p.x, p.z]);

  const roads = (mapDef.links || []).map(([a, b], id) => {
    const pa = anchorOf(pois[a]), pb = anchorOf(pois[b]);
    const mid = [(pa[0] + pb[0]) * 0.5, (pa[1] + pb[1]) * 0.5];
    const poly = resample(relax(catmull([pa, mid, pb], PATH_STEP), 3), PATH_STEP);
    return { id, a, b, pts: poly, L: (poly.length - 1) * PATH_STEP };
  });

  // 每局从点位池抽取：1 个降落点、2 个钥匙裂隙、1~2 个警报保险箱（至少 1 个在深区）
  const drop = opts.tutorial
    ? { x: mapDef.tutorialDrop.x, z: mapDef.tutorialDrop.z, name: '南境前哨' }
    : mapDef.drops[Math.floor(rng() * mapDef.drops.length)];

  const keyPool = mapDef.keyExits.slice();
  for (let i = keyPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = keyPool[i]; keyPool[i] = keyPool[j]; keyPool[j] = t;
  }
  const activeKeyExits = keyPool.slice(0, 2);

  const redSafes = mapDef.safeCandidates.filter(s => s.zone === 'red');
  const otherSafes = mapDef.safeCandidates.filter(s => s.zone !== 'red');
  const activeSafes = [];
  if (redSafes.length) activeSafes.push(redSafes[Math.floor(rng() * redSafes.length)]);
  if (rng() < 0.65 && otherSafes.length) activeSafes.push(otherSafes[Math.floor(rng() * otherSafes.length)]);

  const sealPool = Array.isArray(mapDef.sealCandidates) ? mapDef.sealCandidates : [];
  const activeSealExit = sealPool.length ? { ...sealPool[Math.floor(rng() * sealPool.length)] } : null;

  const covers = (mapDef.covers || []).map(c => ({ ...c }));

  const deepBorder = mapDef.deepBorder ? {
    z: mapDef.deepBorder.z,
    halfThick: mapDef.deepBorder.halfThick || 2.0,
    gates: (mapDef.deepBorder.gates || []).map(g => ({ ...g })),
  } : null;

  return {
    seed, index: mapDef.biomeIndex || 0, kind: 'raid_fixed',
    mapId: mapDef.id, mapDef,
    pois, keep, arena, cave, gate, kx: keep.x,
    roads,
    stream: [[-120, 120]], bridges: [], ponds: [], mirrored: false,
    covers, deepBorder, drop, activeKeyExits, activeSafes, activeSealExit,
    tutorial: !!opts.tutorial,
  };
}
