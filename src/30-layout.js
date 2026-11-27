
const BH = 96, CHUNK = 16, NCH = 12, CELL = 0.8, ROAD_HALF = 1.6, PATH_STEP = 1.2;
const CHUNK_LOAD_R = 2, CHUNK_UNLOAD_R = 3;

const POI_META = {
  keep:       { key: 'keep',       name: '北境堡垒',   r: 11.0, flatR: 9.5,  clearR: 12.8 },
  arena:      { key: 'arena',      name: '仪式竞技场', r: 11.5, flatR: 10.0, clearR: 13.0 },
  cathedral:  { key: 'cathedral',  name: '破败教堂',   r: 9.2,  flatR: 8.2,  clearR: 11.2 },
  courtyard:  { key: 'courtyard',  name: '废弃哨所',   r: 8.8,  flatR: 7.8,  clearR: 10.6 },
  graveyard:  { key: 'graveyard',  name: '古代陵墓',   r: 8.0,  flatR: 6.8,  clearR: 9.5 },
  crossroads: { key: 'crossroads', name: '荒野驿站',   r: 7.0,  flatR: 5.8,  clearR: 8.4 },
  ruinTower:  { key: 'ruinTower',  name: '残破高塔',   r: 7.2,  flatR: 6.0,  clearR: 8.8 },
  sanctum:    { key: 'sanctum',    name: '远古圣坛',   r: 7.2,  flatR: 6.0,  clearR: 8.8 },
  cave:       { key: 'cave',       name: '幽暗洞窟',   r: 7.0,  flatR: 5.6,  clearR: 8.6 },
};

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0; t = sat(t);
  const cx = ax + dx * t, cz = az + dz * t;
  return Math.hypot(px - cx, pz - cz);
}
function segInter(a, b, c, d) {
  const r0 = b[0] - a[0], r1 = b[1] - a[1], s0 = d[0] - c[0], s1 = d[1] - c[1], den = r0 * s1 - r1 * s0;
  if (Math.abs(den) < 1e-9) return -1;
  const t = ((c[0] - a[0]) * s1 - (c[1] - a[1]) * s0) / den, u = ((c[0] - a[0]) * r1 - (c[1] - a[1]) * r0) / den;
  return (t >= 0 && t <= 1 && u >= 0 && u <= 1) ? t : -1;
}
function catmull(pts, step) {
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
function resample(raw, step) {
  const out = [raw[0].slice()]; let acc = 0;
  for (let i = 1; i < raw.length; i++) {
    let ax = raw[i - 1][0], az = raw[i - 1][1]; const bx = raw[i][0], bz = raw[i][1];
    let seg = Math.hypot(bx - ax, bz - az);
    if (seg < 1e-6) continue;
    while (acc + seg >= step) {
      const t = (step - acc) / seg; ax = ax + (bx - ax) * t; az = az + (bz - az) * t; out.push([ax, az]);
      seg = Math.hypot(bx - ax, bz - az); acc = 0;
    }
    acc += seg;
  }
  const l = raw[raw.length - 1], o = out[out.length - 1];
  if (Math.hypot(l[0] - o[0], l[1] - o[1]) > step * 0.4) out.push(l.slice());
  return out;
}
function relax(poly, iters) {
  for (let k = 0; k < iters; k++) for (let i = 1; i < poly.length - 1; i++) {
    poly[i][0] = poly[i][0] * 0.5 + (poly[i - 1][0] + poly[i + 1][0]) * 0.25;
    poly[i][1] = poly[i][1] * 0.5 + (poly[i - 1][1] + poly[i + 1][1]) * 0.25;
  }
  return poly;
}
function polyMinDist(poly, x, z, i0 = 0, i1 = poly.length - 1) {
  let best = 1e9, bi = 0;
  for (let i = i0; i < i1; i++) { const d = segDist(x, z, poly[i][0], poly[i][1], poly[i + 1][0], poly[i + 1][1]); if (d < best) { best = d; bi = i; } }
  return [best, bi];
}

function genLayout(seed, index = 0) {
  const rng = makeRng((seed * 7919 + 13) >>> 0);
  const flipX = (index & 1) === 1;

  // 1. Place 9 POIs on a 3x3 macro sector grid within [-76, 76]
  const arenaSx = [-1, 0, 1][rng.int(0, 2)];
  const otherKinds = ['cathedral', 'courtyard', 'graveyard', 'sanctum', 'cave', 'crossroads', 'ruinTower'];
  for (let i = otherKinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = otherKinds[i]; otherKinds[i] = otherKinds[j]; otherKinds[j] = t;
  }

  const pois = [];
  let otherIdx = 0;
  for (let sz = -1; sz <= 1; sz++) {
    for (let sx = -1; sx <= 1; sx++) {
      let type;
      let px, pz;
      if (sx === 0 && sz === -1) {
        type = 'keep';
        px = rng.range(-14, 14);
        pz = rng.range(-77, -72);
      } else if (sz === 1 && sx === arenaSx) {
        type = 'arena';
        px = clamp(sx * 54 + rng.range(-12, 12), -74, 74);
        pz = rng.range(54, 70);
      } else {
        type = otherKinds[otherIdx++];
        const baseX = sx * 54, baseZ = sz * 54;
        px = clamp(baseX + rng.range(-13, 13), -74, 74);
        pz = clamp(baseZ + rng.range(-12, 12), -74, 74);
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

  // Ensure minimum 32m separation between any two POIs
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < pois.length; i++) {
      if (pois[i].type === 'keep') continue;
      for (let j = 0; j < pois.length; j++) {
        if (i === j) continue;
        const dx = pois[i].x - pois[j].x, dz = pois[i].z - pois[j].z;
        const d = Math.hypot(dx, dz) || 1;
        if (d < 34) {
          const push = (34 - d) * 0.5;
          pois[i].x = clamp(pois[i].x + (dx / d) * push, -74, 74);
          pois[i].z = clamp(pois[i].z + (dz / d) * push, -66, 74);
        }
      }
    }
  }

  const keep = pois.find(p => p.type === 'keep');
  const arena = pois.find(p => p.type === 'arena');
  const cave = pois.find(p => p.type === 'cave') || pois[3];
  const gate = { x: keep.x, z: keep.z + 6.2, y: 0 };

  const anchorOf = p => (p.type === 'keep' ? [gate.x, gate.z] : [p.x, p.z]);

  // 2. Build Multi-Branch Road Graph: Prim MST + 2~3 Loop Edges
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
      if (d > 95) continue;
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
    let A = anchorOf(pu), B = anchorOf(pv);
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
    const z0 = rng.range(-36, 26);
    const exitFront = rng.chance(0.45);
    const p0 = [-BH - 2, z0];
    const p4 = exitFront ? [rng.range(-48, 56), BH + 2] : [BH + 2, rng.range(-26, 46)];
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
  for (let t = 0; t < 420 && ponds.length < 12; t++) {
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
