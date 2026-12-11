import * as THREE from '../core/three.js';
import { PI, TAU, HPI, sat, lerp, vnoise, C, mixC, mulC, dist2 } from '../core/util.js';
import { BH, NCH, ROAD_HALF, PATH_STEP } from './constants.js';
import { Soup, gCyl, gDome, gOct, COL, L_ROCK, L_WOOD, L_THATCH, L_PLAIN } from '../render/gfx.js';
import { PROP, POI_BUILDERS, buildBridgeAt, buildCampFence, buildDeepBorderWall } from './props.js';

const _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _sn = new THREE.Vector3();

export function ribbon(S, a, b, c, d, col, sw) {
  _sa.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  _sb.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
  _sn.crossVectors(_sa, _sb);
  const l = _sn.length() || 1, nx = _sn.x / l, ny = _sn.y / l, nz = _sn.z / l, P = [a, b, c, d];
  for (const [order, s] of [[[0, 1, 2, 0, 2, 3], 1], [[0, 2, 1, 0, 3, 2], -1]]) {
    for (const k of order) {
      const p = P[k];
      S.v(p[0], p[1], p[2], nx * s, ny * s, nz * s, col[0], col[1], col[2], p[0] * 0.5, p[1] * 0.5, L_PLAIN, 0.8, sw[k], 0);
    }
  }
}

Object.assign(PROP, {
  pine(S, rng, h) {
    const bark = mulC(COL.bark, 0.8 + 0.4 * rng()), lx = rng.range(-0.05, 0.05), lz = rng.range(-0.05, 0.05);
    S.seg([0, -0.1, 0], [lx * h, h * 0.94, lz * h], h * 0.05, h * 0.012, bark, { l: L_WOOD, n: 6 });
    const tiers = Math.round(4 + h * 0.55);
    for (let k = 0; k < tiers; k++) {
      const u = k / (tiers - 1), y = h * (0.2 + 0.66 * u), r = h * (0.33 - 0.23 * u) * rng.range(0.88, 1.1), hh = h * (0.3 - 0.11 * u), ph = rng() * TAU;
      const c = mulC(mixC(COL.leaf, COL.leafL, rng() * 0.6 + u * 0.25), 0.8 + 0.35 * rng());
      S.add(gCyl(9, 0), {
        s: [r, hh, r],
        p: [lx * y + rng.range(-0.03, 0.03), y + hh * 0.5, lz * y + rng.range(-0.03, 0.03)],
        r: [rng.range(-0.07, 0.07), ph, rng.range(-0.07, 0.07)],
        c,
        l: L_THATCH,
        uvs: 0.5,
        deform: v => {
          if (v.y < 0) {
            const j = 0.8 + 0.4 * vnoise(Math.atan2(v.z, v.x) * 2.2 + ph, k * 3.1, 5);
            v.x *= j; v.z *= j; v.y -= hh * 0.25 * (j - 0.8);
          }
        },
        cf: v => 0.62 + 0.38 * sat(Math.hypot(v.x, v.z) / r),
        swayf: v => 0.14 * Math.hypot(v.x, v.z) / r * (0.4 + u),
      });
    }
  },
  willow(S, rng, h) {
    const bark = mulC(COL.bark, 0.85 + 0.3 * rng());
    let p = [0, -0.1, 0], d = [rng.range(-0.25, 0.25), 1, rng.range(-0.25, 0.25)], r = h * 0.085;
    const tips = [];
    for (let k = 0; k < 4; k++) {
      const l = h * rng.range(0.15, 0.2), q = [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l];
      S.seg(p, q, r, r * 0.8, bark, { l: L_WOOD, n: 6 });
      p = q; r *= 0.8;
      d = [d[0] + rng.range(-0.4, 0.4), 1, d[2] + rng.range(-0.4, 0.4)];
      const dl = Math.hypot(d[0], d[1], d[2]);
      d = d.map(v => v / dl);
    }
    for (let k = 0; k < 4; k++) {
      const a = rng() * TAU + k * 1.6, len = h * rng.range(0.28, 0.42);
      const q = [p[0] + Math.cos(a) * len * 0.8, p[1] + len * rng.range(0.1, 0.45), p[2] + Math.sin(a) * len * 0.8];
      S.seg(p, q, r, r * 0.45, bark, { l: L_WOOD, n: 5, sway: 0.12 });
      tips.push(q);
    }
    tips.push([p[0], p[1] + h * 0.08, p[2]]);
    for (const t of tips) {
      for (let j = 0; j < 2; j++) {
        const rb = h * rng.range(0.2, 0.29), c = mulC(mixC(COL.leaf, COL.leafL, rng()), 0.75 + 0.4 * rng());
        const cx = t[0] + rng.range(-0.25, 0.25), cy = t[1] + rng.range(-0.05, 0.3), cz = t[2] + rng.range(-0.25, 0.25);
        S.ico(rb, cx, cy, cz, c, { sc: [1.15, 0.48, 1.15], d: 1, l: L_THATCH, sway: 0.2, r: [rng.range(-0.2, 0.2), rng() * TAU, rng.range(-0.2, 0.2)], cf: v => 0.6 + 0.4 * sat(v.y / (rb * 0.5) + 0.5) });
        for (let s = 0; s < 7; s++) {
          const a = rng() * TAU, rad = rb * rng.range(0.45, 1.05), x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad;
          const len = rng.range(0.5, 1.5), y0 = cy - rb * 0.1, wa = rng() * TAU, wx = Math.cos(wa) * 0.045, wz = Math.sin(wa) * 0.045;
          const cc = mulC(mixC(COL.leaf, COL.leafL, rng()), 0.6 + 0.3 * rng());
          ribbon(S, [x - wx, y0, z - wz], [x + wx, y0, z + wz], [x + wx * 0.4, y0 - len, z + wz * 0.4], [x - wx * 0.4, y0 - len, z - wz * 0.4], cc, [0.2, 0.2, 0.95, 0.95]);
        }
      }
    }
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + rng();
      S.seg([Math.cos(a) * h * 0.04, h * 0.17, Math.sin(a) * h * 0.04], [Math.cos(a) * h * 0.22, -0.1, Math.sin(a) * h * 0.22], h * 0.03, h * 0.018, bark, { l: L_WOOD, n: 5 });
    }
  },
  charred(S, rng, h) {
    PROP.tree(S, rng, h, { bark: mulC(COL.bark, 0.7 + 0.3 * rng()), tip: [0.6, 0.16, 0.03], tipEmis: 0.09 });
  },
  palm(S, rng, h) {
    const bark = mulC(C(0x6a5238), 0.85 + 0.3 * rng()), a0 = rng() * TAU, bend = rng.range(0.1, 0.3), N = 7;
    let p = [0, -0.1, 0];
    for (let k = 0; k < N; k++) {
      const u = (k + 1) / N, off = bend * h * u * u, q = [Math.cos(a0) * off, h * u, Math.sin(a0) * off], r = h * (0.052 - 0.02 * u);
      S.seg(p, q, r * (k & 1 ? 1.1 : 1), r * 0.9, mulC(bark, k & 1 ? 0.82 : 1.05), { l: L_WOOD, n: 6, sway: u > 0.6 ? 0.06 : 0 });
      p = q;
    }
    const top = p, nf = rng.int(8, 10);
    for (let f = 0; f < nf; f++) {
      const a = f / nf * TAU + rng.range(-0.25, 0.25), len = h * rng.range(0.34, 0.46), up = rng.range(0.2, 0.62);
      const c = mulC(mixC(COL.leaf, COL.leafL, rng()), 0.8 + 0.4 * rng()), M = 5;
      let prev = null;
      for (let k = 0; k <= M; k++) {
        const u = k / M, out = len * u, y = top[1] + len * (up * u - 0.95 * u * u), cx = top[0] + Math.cos(a) * out, cz = top[2] + Math.sin(a) * out;
        const w = len * 0.2 * Math.sin(Math.min(1, u * 1.1 + 0.1) * PI) + 0.015, sx = -Math.sin(a) * w, sz = Math.cos(a) * w, sw = 0.2 + 0.8 * u;
        const cur = { c: [cx, y, cz], l: [cx + sx, y - w * 0.6, cz + sz], r: [cx - sx, y - w * 0.6, cz - sz], sw };
        if (prev) {
          ribbon(S, prev.c, cur.c, cur.l, prev.l, c, [prev.sw, sw, sw, prev.sw]);
          ribbon(S, prev.c, prev.r, cur.r, prev.c, mulC(c, 0.8), [prev.sw, prev.sw, sw, sw]);
        }
        prev = cur;
      }
    }
    for (let k = 0; k < 3; k++) S.ico(h * 0.03, top[0] + rng.range(-0.12, 0.12), top[1] - 0.1, top[2] + rng.range(-0.12, 0.12), C(0x3a2a1c), { d: 0 });
  },
  cactus(S, rng) {
    const c = mulC(C(0x4f6a3c), 0.8 + 0.3 * rng()), hh = rng.range(1.0, 1.9), r = 0.17;
    S.cyl(r, hh, 0, hh / 2 - 0.05, 0, c, { n: 7 });
    S.sph(r, 0, hh - 0.05, 0, c, { sc: [1, 0.8, 1], w: 7, h: 4 });
    for (let k = 0, n = rng.int(0, 3); k < n; k++) {
      const a = rng() * TAU, y = hh * rng.range(0.35, 0.6), l = rng.range(0.26, 0.4), up = rng.range(0.3, 0.7), x = Math.cos(a) * l, z = Math.sin(a) * l;
      S.seg([0, y, 0], [x, y + 0.04, z], r * 0.62, r * 0.62, c, { n: 6 });
      S.seg([x, y, z], [x, y + up, z], r * 0.62, r * 0.58, c, { n: 6 });
      S.sph(r * 0.6, x, y + up, z, c, { w: 6, h: 4 });
    }
    if (rng() < 0.4) S.ico(0.06, 0, hh + 0.1, 0, C(0xe86a8a), { d: 0, emis: 0.03 });
  },
  reeds(S, rng) {
    for (let k = 0, n = rng.int(5, 9); k < n; k++) {
      const x = rng.range(-0.3, 0.3), z = rng.range(-0.3, 0.3), hh = rng.range(0.6, 1.35), lx = rng.range(-0.18, 0.18), lz = rng.range(-0.18, 0.18);
      const c = mulC(mixC(COL.tuftA, COL.tuftB, rng()), 0.8 + 0.4 * rng());
      S.seg([x, -0.08, z], [x + lx * 0.4, hh * 0.5, z + lz * 0.4], 0.022, 0.018, c, { n: 3, jit: 0 });
      S.seg([x + lx * 0.4, hh * 0.5, z + lz * 0.4], [x + lx, hh, z + lz], 0.018, 0.008, c, { n: 3, sway: 0.5, jit: 0 });
      if (rng() < 0.45) S.seg([x + lx * 0.8, hh * 0.8, z + lz * 0.8], [x + lx * 1.02, hh * 1.02, z + lz * 1.02], 0.042, 0.038, C(0x4a3220), { n: 5, sway: 0.5 });
    }
  },
  lily(S, rng) {
    for (let k = 0, n = rng.int(2, 4); k < n; k++) {
      const x = rng.range(-0.4, 0.4), z = rng.range(-0.4, 0.4), r = rng.range(0.13, 0.26);
      S.cyl(r, 0.012, x, 0.006, z, mulC(mixC(COL.leaf, COL.leafL, rng()), 1.1 + 0.4 * rng()), { n: 7, jit: 0.05, r: [0, rng() * TAU, 0] });
      if (rng() < 0.3) S.ico(0.05, x + r * 0.3, 0.05, z, C(0xe8c8d8), { d: 0, emis: 0.03, sc: [1, 0.7, 1] });
    }
  },
  shroom(S, rng) {
    const col = rng() < 0.5 ? C(0x4fe0c0) : C(0x7fd0ff);
    for (let k = 0, n = rng.int(3, 6); k < n; k++) {
      const x = rng.range(-0.3, 0.3), z = rng.range(-0.3, 0.3), hh = rng.range(0.14, 0.44), r = hh * rng.range(0.45, 0.7);
      S.cyl(r * 0.22, hh, x, hh / 2, z, C(0xb8c8b8), { n: 5, emis: 0.02 });
      S.add(gDome(7, 3), { s: [r, r * 0.7, r], p: [x, hh - r * 0.1, z], c: mulC(col, 0.5), emis: 0.075, jit: 0.1, smooth: true });
    }
  },
  log(S, rng) {
    const len = rng.range(1.5, 2.6), r = rng.range(0.14, 0.2), bark = mulC(COL.bark, 0.9 + 0.4 * rng());
    S.seg([-len / 2, r * 0.8, 0], [len / 2, r * 0.9, 0], r, r * 0.85, bark, { l: L_WOOD, n: 7 });
    for (const s of [-1, 1]) S.cyl(r * (s < 0 ? 0.98 : 0.83), 0.02, s * len / 2, r * (s < 0 ? 0.8 : 0.9), 0, mulC(COL.woodL, 0.7), { n: 7, l: L_WOOD, r: [0, 0, HPI] });
    for (let k = 0; k < 2; k++) {
      const x = rng.range(-len * 0.3, len * 0.3), a = rng.range(-1, 1);
      S.seg([x, r, 0], [x + rng.range(-0.15, 0.15), r + 0.35 * Math.cos(a), 0.35 * Math.sin(a)], r * 0.35, r * 0.2, bark, { l: L_WOOD, n: 5 });
    }
  },
  basalt(S, rng) {
    const n = rng.int(5, 10), R = 0.3, G = [[0, 0], [1, 0], [-1, 0], [0.5, 0.87], [-0.5, 0.87], [0.5, -0.87], [-0.5, -0.87], [1.5, 0.87], [-1.5, -0.87], [0, 1.73]];
    for (let k = 0; k < n; k++) {
      const q = G[k], hh = rng.range(0.35, 2.2) * (k < 3 ? 1.25 : 0.8), c = mulC(mixC(COL.stoneD, COL.stone, rng() * 0.7), 0.8 + 0.3 * rng());
      S.cyl(R * 1.04, hh, q[0] * R * 1.75, hh / 2 - 0.1, q[1] * R * 1.75, c, { n: 6, l: L_ROCK, r: [0, PI / 6, 0], grad: [-hh / 2, hh * 0.1, 0.65] });
      S.cyl(R * 0.9, 0.05, q[0] * R * 1.75, hh - 0.08, q[1] * R * 1.75, mulC(c, 1.3), { n: 6, l: L_ROCK, r: [0, PI / 6, 0] });
    }
  },
  spire(S, rng, hh, cols) {
    let y = 0, r = hh * rng.range(0.2, 0.28), x = 0, z = 0, k = rng.int(0, 3);
    while (y < hh && r > 0.12) {
      S.rock(r, x, y + r * 0.4, z, mulC(cols[k % cols.length], 0.8 + 0.3 * rng()), { sq: 0.62, d: 1 });
      y += r * 0.78; r *= rng.range(0.8, 0.93); x += rng.range(-0.08, 0.08); z += rng.range(-0.08, 0.08); k++;
    }
  },
  vent(S, rng) {
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * TAU + rng() * 0.3, r = rng.range(0.2, 0.34);
      S.rock(r, Math.cos(a) * 0.52, r * 0.3, Math.sin(a) * 0.52, mulC(mixC(COL.stoneD, COL.stone, rng()), 0.8), { sq: 0.8 });
    }
    S.cyl(0.4, 0.06, 0, 0.09, 0, [0.8, 0.22, 0.03], { n: 8, emis: 0.3, jit: 0 });
  },
  jar(S, rng) {
    const c = mulC(C(0x9a5a3c), 0.8 + 0.35 * rng()), s = rng.range(0.8, 1.25);
    S.cyl(0.2 * s, 0.22 * s, 0, 0.11 * s, 0, c, { n: 8, rt: 0.62 });
    S.cyl(0.2 * s, 0.2 * s, 0, 0.32 * s, 0, c, { n: 8, rt: 1.0 });
    S.cyl(0.2 * s, 0.14 * s, 0, 0.49 * s, 0, c, { n: 8, rt: 2.0 });
    S.cyl(0.09 * s, 0.1 * s, 0, 0.6 * s, 0, mulC(c, 0.9), { n: 8, rt: 1.25 });
    S.cyl(0.105 * s, 0.02 * s, 0, 0.655 * s, 0, COL.black, { n: 8, jit: 0 });
  },
  icicles(S, rng, len, n, maxH) {
    for (let k = 0; k < n; k++) {
      const x = (k + 0.5) / n * len - len / 2 + rng.range(-0.05, 0.05), h = rng.range(0.15, maxH) * (rng() < 0.2 ? 1.5 : 1);
      S.cone(0.04 + 0.035 * rng(), h, x, -h / 2, rng.range(-0.04, 0.04), COL.ice, { n: 5, r: [PI, 0, 0], rough: 0.14, emis: 0.012, jit: 0.1 });
    }
  },
  drift(S, rng, r, col) {
    S.ico(r, 0, r * 0.04, 0, col, { sc: [1.25, 0.3, 0.85], d: 2, smooth: true, rough: 0.75, jit: 0.03 });
  },
  crystal(S, rng, col, emis) {
    for (let k = 0, n = rng.int(3, 6); k < n; k++) {
      const hh = rng.range(0.3, 0.9) * (k ? 0.7 : 1.25), a = rng() * TAU, d = k ? rng.range(0.12, 0.32) : 0;
      S.add(gOct(), { s: [hh * 0.22, hh, hh * 0.22], p: [Math.cos(a) * d, hh * 0.5, Math.sin(a) * d], r: [rng.range(-0.4, 0.4), rng() * TAU, rng.range(-0.4, 0.4)], c: mulC(col, 0.8 + 0.4 * rng()), rough: 0.12, emis });
    }
  },
});

export const BIOME_DRESS_CHUNK = {
  ashen(X) {
    if (X.rng() < 0.4) X.drop(T => PROP.log(T, X.rng), 0.9, { far: 1.2, col: 'capsule', colLen: 2.1, colR: 0.32 });
  },
  frost(X) {
    const { B, rng, drop } = X, snow = B.bio.coverCol;
    for (let k = 0; k < 4; k++) { const r = rng.range(0.5, 1.2); drop(T => PROP.drift(T, rng, r, snow), r * 0.35, { roadMin: 0.5, ao: null, steep: true, col: 'none' }); }
    for (const q of B.pondBuckets[X.cellIdx]) {
      if (q.x >= X.xMin && q.x <= X.xMax && q.z >= X.zMin && q.z <= X.zMax) {
        const a = rng() * TAU, d = q.r + rng.range(0.9, 1.3);
        X.at(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, T => PROP.crystal(T, rng, COL.ice, 0.03), 0.5, null, 0.45);
      }
    }
    if (rng() < 0.45) drop(T => PROP.crystal(T, rng, COL.ice, 0.03), 0.5, { water: 3.4, colR: 0.45 });
    if (rng() < 0.25) drop(T => PROP.log(T, rng), 0.9, { far: 1.2, col: 'capsule', colLen: 2.1, colR: 0.32 });
  },
  fen(X) {
    const { B, chunk, rng, drop } = X;
    const sSegs = B.chunkStreamSegs[X.cellIdx];
    for (let k = 0; k < sSegs.length && k < 6; k++) {
      const sg = sSegs[k], off = rng.sign() * rng.range(1.0, 1.9);
      const dx = sg.bx - sg.ax, dz = sg.bz - sg.az, l = Math.hypot(dx, dz) || 1;
      const x = (sg.ax + sg.bx) * 0.5 - dz / l * off, z = (sg.az + sg.bz) * 0.5 + dx / l * off;
      if (x > X.xMin && x < X.xMax && z > X.zMin && z < X.zMax && B.dRoadAt(x, z) >= ROAD_HALF + 0.9) {
        X.at(x, z, T => PROP.reeds(T, rng), 0, null, 0);
      }
    }
    for (const q of B.pondBuckets[X.cellIdx]) {
      for (let k = 0; k < 4; k++) { const a = rng() * TAU, d = q.r * rng.range(0.78, 1.2); X.at(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, T => PROP.reeds(T, rng), 0, null, 0); }
      for (let k = 0; k < 2; k++) {
        const a = rng() * TAU, d = q.r * rng.range(0, 0.55), lx = q.x + Math.cos(a) * d, lz = q.z + Math.sin(a) * d;
        if (lx >= chunk.xMin && lx <= chunk.xMax && lz >= chunk.zMin && lz <= chunk.zMax) {
          const T = new Soup(); PROP.lily(T, rng); X.ctx.put(T, lx, lz, { y: q.y + 0.012, ao: null });
        }
      }
    }
    for (let k = 0; k < 2; k++) drop(T => PROP.shroom(T, rng), 0.35, { ao: null, col: 'none' });
    if (rng() < 0.45) drop(T => PROP.log(T, rng), 0.9, { far: 1.2, col: 'capsule', colLen: 2.1, colR: 0.32 });
  },
  ember(X) {
    const { rng, drop } = X, cols = [COL.stoneD, COL.stone, C(0x5a2a22), COL.stoneD];
    for (let k = 0; k < 2; k++) if (rng() < 0.7) drop(T => PROP.basalt(T, rng), 1.0, { far: 1.4, colR: 0.95 });
    if (rng() < 0.65) { const hh = rng.range(2.0, 4.0); drop(T => PROP.spire(T, rng, hh, cols), hh * 0.28, { far: 1.6, steep: true, colR: hh * 0.24 }); }
    if (rng() < 0.4) {
      const p = drop(T => PROP.vent(T, rng), 0.8, { far: 2.2, colR: 0.72 });
      if (p) X.ctx.addFire(p[0], X.H(p[0], p[1]) + 0.12, p[1], 0.5, { layers: 0, smoke: 1.3, embers: 1.1, glow: 0.55 });
    }
  },
  dunes(X) {
    const { B, rng, drop } = X, cols = B.bio.strata.map(h => C(h));
    for (let k = 0; k < 2; k++) drop(T => PROP.cactus(T, rng), 0.4, { far: 0.9, colR: 0.35 });
    if (rng() < 0.65) { const hh = rng.range(2.2, 4.4); drop(T => PROP.spire(T, rng, hh, cols), hh * 0.28, { far: 1.6, steep: true, colR: hh * 0.24 }); }
    if (rng() < 0.42) {
      drop(T => {
        PROP.jar(T, rng);
        if (rng() < 0.7) { const J = new Soup(); PROP.jar(J, rng); T.merge(J, { p: [0.42, 0, 0.1] }); }
        if (rng() < 0.4) { const J = new Soup(); PROP.jar(J, rng); T.merge(J, { p: [0.15, 0, 0.45], r: [1.3, rng() * 3, 0] }); }
      }, 0.68, { near: 12.0, colR: 0.48 });
    }
    for (const q of B.pondBuckets[X.cellIdx]) {
      for (let k = 0; k < 2; k++) { const a = rng() * TAU, d = q.r + rng.range(1.1, 1.8), h = rng.range(3, 4.2); X.at(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, T => PROP.palm(T, rng, h), 0.5, null, 0.42); }
      for (let k = 0; k < 3; k++) { const a = rng() * TAU, d = q.r * rng.range(0.8, 1.2); X.at(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, T => PROP.reeds(T, rng), 0, null, 0); }
    }
  },
};

export function buildChunkProps(B, chunk, rng) {
  const cellIdx = chunk.cj * NCH + chunk.ci;
  const H = B.heightAt;
  const ctx = {
    B, chunk, rng, H,
    put(T, x, z, o = {}) {
      const y = o.y === undefined ? H(x, z) + (o.dy || 0) : o.y;
      chunk.soup.merge(T, {
        p: [x, y, z], ry: o.ry || 0, r: o.r, s: o.s, tint: o.tint,
        ao: o.ao === undefined ? [0, 0.55, 0.6] : o.ao,
      });
    },
    addExtra(soup, x, y, z, ry, mat, order = 0) {
      const s2 = new Soup();
      s2.merge(soup, { p: [x, y, z], ry: ry || 0, ao: null });
      chunk.extras.push({ soup: s2, mat, order });
    },
    addCircle(x, z, r) { if (r > 0.12) chunk.colliders.circles.push({ x, z, r }); },
    addCapsule(cx, cz, len, r, ry = 0) {
      const half = Math.max(0.05, len * 0.5);
      const dx = Math.cos(ry) * half, dz = -Math.sin(ry) * half;
      chunk.colliders.capsules.push({ ax: cx - dx, az: cz - dz, bx: cx + dx, bz: cz + dz, r });
    },
    addFire(x, y, z, size, fx) { chunk.fires.push({ x, y, z, size, fx }); },
  };

  // 1. Bridges & POIs owned by this chunk
  const bridgesHere = B.bridgeByChunk[cellIdx];
  for (let i = 0; i < bridgesHere.length; i++) buildBridgeAt(B, ctx, bridgesHere[i], rng);

  const poisHere = B.poiByChunk[cellIdx];
  for (let i = 0; i < poisHere.length; i++) {
    const poi = poisHere[i];
    const fn = POI_BUILDERS[poi.type];
    if (fn) fn(B, ctx, poi, rng);
  }

  // 基地的围墙：每个区块只建落在自己范围内的那一段（碰撞体存在建造它的区块里）
  if (B.kind === 'camp') buildCampFence(B, ctx, chunk, rng);
  // 深区边界石墙与三座城门
  if (B.deepBorder) buildDeepBorderWall(B, ctx, chunk, rng);

  // 2. Deterministic Per-Chunk Wilderness Scattering
  const xMin = chunk.xMin + 0.8, xMax = chunk.xMax - 0.8;
  const zMin = chunk.zMin + 0.8, zMax = chunk.zMax - 0.8;
  const placed = [];
  const nearPois = B.poiAreaBuckets[cellIdx];
  const pondsHere = B.pondBuckets[cellIdx];

  const free = (x, z, r, roadMin = 0.65) => {
    if (x < -BH + 2.2 + r || x > BH - 2.2 - r || z < -BH + 2.2 + r || z > BH - 2.2 - r) return false;
    // 基地的围墙里面不长野外的杂物
    if (B.campR && Math.hypot(x, z) < B.campR + r + 1) return false;
    if (B.isBlockedByWall && B.isBlockedByWall(x, z, r + 1.0)) return false;
    if (B.cliffAt(x, z) > 0.55) return false;
    if (B.dRoadAt(x, z) < ROAD_HALF + roadMin + r) return false;
    if (B.dStrAt(x, z) < 1.6 + r) return false;
    for (let k = 0; k < nearPois.length; k++) {
      const p = nearPois[k];
      if (dist2(x, z, p.x, p.z) < (p.clearR + r) * (p.clearR + r)) return false;
    }
    for (let k = 0; k < B.bridges.length; k++) {
      const br = B.bridges[k];
      if (dist2(x, z, br.x, br.z) < (4.2 + r) * (4.2 + r)) return false;
    }
    for (let k = 0; k < pondsHere.length; k++) {
      const q = pondsHere[k];
      if (dist2(x, z, q.x, q.z) < (q.r * 1.2 + 0.9 + r) * (q.r * 1.2 + 0.9 + r)) return false;
    }
    for (let k = 0; k < placed.length; k++) {
      const q = placed[k];
      if (dist2(x, z, q[0], q[1]) < (q[2] + r) * (q[2] + r)) return false;
    }
    return true;
  };
  const waterD = (x, z) => Math.min(B.dStrAt(x, z), B.pondDistAt(x, z));
  const slope = (x, z) => Math.abs(H(x + 0.5, z) - H(x - 0.5, z)) + Math.abs(H(x, z + 0.5) - H(x, z - 0.5));
  const find = (r, o = {}) => {
    for (let t = 0; t < 28; t++) {
      const x = rng.range(xMin, xMax), z = rng.range(zMin, zMax);
      if (!free(x, z, r, o.roadMin)) continue;
      if (!o.steep && slope(x, z) > (o.maxSlope || 0.38)) continue;
      const dr = B.dRoadAt(x, z);
      if (o.near && dr > o.near) continue;
      if (o.far && dr < o.far) continue;
      if (o.water && waterD(x, z) > o.water) continue;
      return [x, z];
    }
    return null;
  };
  const drop = (build, r, o = {}) => {
    const p = o.at || find(r, o);
    if (!p) return null;
    const ry = o.ry === undefined ? rng() * TAU : o.ry;
    const T = new Soup(); build(T);
    ctx.put(T, p[0], p[1], { ry, s: o.s, r: o.r, dy: o.dy, ao: o.ao });
    placed.push([p[0], p[1], r]);
    if (o.col === 'capsule') {
      ctx.addCapsule(p[0], p[1], o.colLen || r * 2, o.colR || 0.42, ry);
      if (chunk.occluders && o.occlude === true) {
        const hl = (o.colLen || r * 2) * 0.5;
        const ca = Math.cos(ry), sa = Math.sin(ry);
        chunk.occluders.capsules.push({ ax: p[0] - ca * hl, az: p[1] + sa * hl, bx: p[0] + ca * hl, bz: p[1] - sa * hl, r: o.colR || 0.42 });
      }
    } else if (o.col !== 'none') {
      const cr = o.colR !== undefined ? o.colR : r * 0.88;
      ctx.addCircle(p[0], p[1], cr);
      if (chunk.occluders && cr >= 1.2) chunk.occluders.circles.push({ x: p[0], z: p[1], r: cr });
    }
    return p;
  };
  const at = (x, z, build, r, T0, colR) => {
    if (x < chunk.xMin + 0.2 || x > chunk.xMax - 0.2 || z < chunk.zMin + 0.2 || z > chunk.zMax - 0.2) return;
    if (B.cliffAt(x, z) > 0.65) return;
    const T = T0 || new Soup();
    if (!T0) build(T);
    ctx.put(T, x, z, { ry: rng() * TAU });
    if (r) placed.push([x, z, r]);
    if (colR > 0) ctx.addCircle(x, z, colR);
  };

  // 固定地图的自然掩体结构（密林、乱石堆、巨岩）：在结构内部密植，做出不能进入且挡视线的“建筑墙”
  if (B.covers && B.covers.length) {
    const cx0 = chunk.xMin, cx1 = chunk.xMax, cz0 = chunk.zMin, cz1 = chunk.zMax;
    for (const cv of B.covers) {
      if (cv.x + cv.r < cx0 || cv.x - cv.r > cx1 || cv.z + cv.r < cz0 || cv.z - cv.r > cz1) continue;
      if (cv.kind === 'forest') {
        const step = 2.1;
        for (let ox = -cv.r; ox <= cv.r; ox += step) {
          for (let oz = -cv.r; oz <= cv.r; oz += step) {
            if (ox * ox + oz * oz > (cv.r - 0.6) * (cv.r - 0.6)) continue;
            const tx = cv.x + ox + rng.range(-0.55, 0.55);
            const tz = cv.z + oz + rng.range(-0.55, 0.55);
            if (tx < cx0 || tx >= cx1 || tz < cz0 || tz >= cz1) continue;
            if (B.isBlockedByWall && B.isBlockedByWall(tx, tz, 1.0)) continue;
            const h = rng.range(3.8, 6.2);
            const T = new Soup();
            PROP.pine(T, rng, h);
            ctx.put(T, tx, tz, { ry: rng() * TAU });
            placed.push([tx, tz, 1.1]);
          }
        }
      } else if (cv.kind === 'rocks') {
        const nR = Math.max(6, Math.round(cv.r * 1.8));
        for (let k = 0; k < nR; k++) {
          const a = (k / nR) * TAU + rng.range(-0.3, 0.3);
          const dist = k === 0 ? 0 : rng.range(0.3, cv.r * 0.78);
          const rx = cv.x + Math.cos(a) * dist, rz = cv.z + Math.sin(a) * dist;
          if (rx < cx0 || rx >= cx1 || rz < cz0 || rz >= cz1) continue;
          const rr0 = rng.range(1.3, 2.5);
          const T = new Soup();
          T.rock(rr0, 0, rr0 * 0.55, 0, mixC(COL.stoneD, COL.stone, rng()), { sc: [1.1, 1.35, 1.1] });
          ctx.put(T, rx, rz, { ry: rng() * TAU, ao: [0, rr0 * 0.7, 0.7] });
          placed.push([rx, rz, rr0]);
        }
      } else if (cv.kind === 'boulder') {
        if (cv.x >= cx0 && cv.x < cx1 && cv.z >= cz0 && cv.z < cz1) {
          const T = new Soup();
          T.rock(cv.r * 0.92, 0, cv.r * 0.62, 0, mixC(COL.stoneD, COL.stone, 0.45), { sc: [1.05, 1.45, 1.0] });
          ctx.put(T, cv.x, cv.z, { ry: rng() * TAU, ao: [0, cv.r * 0.75, 0.75] });
          placed.push([cv.x, cv.z, cv.r]);
        }
      }
    }
  }

  // Minor Wilderness Landmarks
  if (rng() < 0.28) {
    const len = rng.range(3.6, 5.8);
    drop(T => PROP.wallRun(T, rng, len, rng.range(1.6, 2.8)), len * 0.48, { far: 1.8, col: 'capsule', colLen: len, colR: 0.45, occlude: true });
  }
  if (rng() < 0.14) drop(T => PROP.well(T, rng), 1.3, { near: 9.0, far: 2.5, colR: 1.0 });
  else if (rng() < 0.14) drop(T => PROP.statue(T, rng), 1.2, { near: 9.0, far: 2.4, colR: 0.82 });
  else if (rng() < 0.12) drop(T => PROP.ribcage(T, rng), 2.2, { far: 2.8, col: 'capsule', colLen: 4.0, colR: 0.9, occlude: true });

  if (rng() < 0.35) drop(T => PROP.cairn(T, rng), 0.45, { colR: 0.4 });
  if (rng() < 0.45) drop(T => PROP.bones(T, rng, rng.int(3, 5)), 0.4, { ao: null, col: 'none' });

  // Roadside furniture on chunk's road segments
  const rSegs = B.chunkRoads[cellIdx];
  if (rSegs.length > 0) {
    const mid = rSegs[Math.floor(rSegs.length * 0.5)];
    const ddx = mid.bx - mid.ax, ddz = mid.bz - mid.az, dl = Math.hypot(ddx, ddz) || 1;
    const ra = Math.atan2(ddz, ddx), side = rng.sign();
    const rx0 = (mid.ax + mid.bx) * 0.5 - (ddz / dl) * side * (ROAD_HALF + 1.05);
    const rz0 = (mid.az + mid.bz) * 0.5 + (ddx / dl) * side * (ROAD_HALF + 1.05);
    if (free(rx0, rz0, 0.4, 0.25)) {
      const roll = rng();
      if (roll < 0.22) drop(T => PROP.banner(T, rng, rng() < 0.5 ? COL.clothR : COL.clothB), 0.3, { at: [rx0, rz0], ry: -ra + HPI * side, colR: 0.25 });
      else if (roll < 0.38) {
        const len = rng.range(2.4, 3.8);
        drop(T => PROP.fence(T, rng, len), 0.9, { at: [rx0, rz0], ry: -ra, col: 'capsule', colLen: len, colR: 0.25 });
      } else if (roll < 0.50) {
        drop(T => PROP.cart(T, rng, rng() < 0.5), 1.05, { at: [rx0, rz0], ry: -ra, col: 'capsule', colLen: 2.0, colR: 0.62 });
      } else if (roll < 0.68) {
        drop(T => {
          PROP.barrel(T, 0, 0, 0, 1, rng);
          if (rng() < 0.65) PROP.crate(T, -0.1, 0, 0.55, 0.5, rng, rng());
        }, 0.62, { at: [rx0, rz0], colR: 0.58 });
      }
    }
    for (let k = 0; k < 5; k++) {
      const sg = rSegs[rng.int(0, rSegs.length - 1)];
      const lx = lerp(sg.ax, sg.bx, rng()), lz = lerp(sg.az, sg.bz, rng());
      const sd2 = rng.sign(), d = ROAD_HALF + rng.range(0.12, 0.42);
      const gx = lx - (sg.bz - sg.az) / PATH_STEP * sd2 * d, gz = lz + (sg.bx - sg.ax) / PATH_STEP * sd2 * d;
      if (gx > xMin && gx < xMax && gz > zMin && gz < zMax && B.dStrAt(gx, gz) >= 2.2 && !(B.campR && Math.hypot(gx, gz) < B.campR)) {
        const rr0 = rng.range(0.08, 0.16), T = new Soup();
        T.rock(rr0, 0, rr0 * 0.3, 0, mixC(COL.roadD, COL.stone, rng()), { d: 0 });
        ctx.put(T, gx, gz, { ao: null });
      }
    }
  }

  // Biome Dressing
  const bio = B.bio;
  if (BIOME_DRESS_CHUNK[bio.key]) {
    BIOME_DRESS_CHUNK[bio.key]({ B, chunk, ctx, rng, drop, find, free, at, H, slope, xMin, xMax, zMin, zMax, cellIdx });
  }

  // Trees & Webs
  const treeScale = 0.18;
  const trees = [];
  for (const [kind, cnt, h0, h1] of bio.trees) {
    const nTrees = Math.floor(cnt * treeScale + (rng() < ((cnt * treeScale) % 1) ? 1 : 0));
    for (let k = 0; k < nTrees; k++) {
      const h = rng.range(h0, h1);
      const p = drop(T => PROP[kind](T, rng, h), kind === 'tree' || kind === 'charred' ? 0.65 : 0.85, { far: 1.0, water: kind === 'palm' && k === 0 ? 7.5 : 0, colR: 0.45 });
      if (p && kind === 'tree') trees.push([p, h]);
    }
  }
  if (bio.webs > 0 && trees.length > 0 && rng() < 0.35) {
    const [p, h] = trees[0], y = H(p[0], p[1]), a = rng() * TAU, T = new Soup();
    PROP.web(T, [0, h * 0.42, 0], [Math.cos(a) * 0.9, h * 0.55, Math.sin(a) * 0.9], [Math.cos(a) * 0.7, h * 0.18, Math.sin(a) * 0.7]);
    ctx.put(T, p[0], p[1], { y, ao: null });
  }

  // Stumps
  const nStumps = Math.floor(bio.stumps * 0.22 + (rng() < 0.35 ? 1 : 0));
  for (let k = 0; k < nStumps; k++) drop(T => PROP.stump(T, rng), 0.45, { colR: 0.38 });

  // Rocks
  const nRocks = Math.max(2, Math.round(bio.rocks * 0.065));
  for (let k = 0; k < nRocks; k++) {
    const r = rng() < 0.2 ? rng.range(0.6, 1.25) : rng.range(0.16, 0.52);
    drop(T => T.rock(r, 0, r * 0.28, 0, mixC(COL.stoneD, COL.stone, rng()), r < 0.45 ? { d: 0 } : undefined), r * 0.8, {
      steep: true, roadMin: 0.25, ao: [0, r * 0.6, 0.6], col: r >= 0.28 ? 'circle' : 'none', colR: r * 0.88,
    });
  }

  // Grass tufts
  const nTufts = Math.max(2, Math.round(bio.tufts * 0.03));
  for (let k = 0; k < nTufts; k++) {
    const x = rng.range(xMin, xMax), z = rng.range(zMin, zMax);
    if (B.cliffAt(x, z) > 0.6 || B.dRoadAt(x, z) < ROAD_HALF + 0.35 || waterD(x, z) < 1.1 || slope(x, z) > 0.5) continue;
    if (nearPois.some(p => dist2(x, z, p.x, p.z) < p.flatR * p.flatR)) continue;
    if (B.campR && Math.hypot(x, z) < B.campR) continue;
    const T = new Soup(); PROP.tuft(T, rng);
    ctx.put(T, x, z, { ao: null, s: rng.range(0.8, 1.5) });
  }
}
