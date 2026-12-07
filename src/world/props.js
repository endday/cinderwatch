import { PI, TAU, HPI, clamp, lerp, mixC, mulC } from '../core/util.js';
import { ROAD_HALF, PATH_STEP } from './constants.js';
import {
  Soup, gTorus, gDome, gCyl, gOct, COL, WHITE, MAT,
  L_DIRT, L_ROCK, L_MASON, L_WOOD, L_CLOTH, L_METAL, L_BONE, L_SLATE, L_PLAIN,
} from '../render/gfx.js';

export function clothPanel(S, o) {
  const nx = o.nx || 4, ny = o.ny || 6, rng = o.rng, sway = o.sway === undefined ? 0.8 : o.sway;
  const yAt = j => o.yTop - o.len * j / ny, sw = j => Math.pow(j / ny, 1.3) * sway;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      if (j >= ny - 2 && rng() < (o.rag === undefined ? 0.4 : o.rag)) continue;
      if (j === ny - 1 && (i & 1)) continue;
      const xa = lerp(o.x0, o.x1, i / nx), xb = lerp(o.x0, o.x1, (i + 1) / nx);
      const emblem = o.col2 && i >= 1 && i < nx - 1 && j >= 1 && j <= 2;
      const c = mulC(emblem ? o.col2 : o.col, 0.78 + 0.3 * rng());
      const q = [[xa, yAt(j), sw(j)], [xb, yAt(j), sw(j)], [xb, yAt(j + 1), sw(j + 1)], [xa, yAt(j + 1), sw(j + 1)]];
      for (const [order, nz] of [[[0, 3, 2, 0, 2, 1], 1], [[0, 1, 2, 0, 2, 3], -1]]) {
        for (const k of order) S.v(q[k][0], q[k][1], o.z, 0, 0, nz, c[0], c[1], c[2], q[k][0] * 0.5, q[k][1] * 0.5, L_CLOTH, 0.95, q[k][2], 0);
      }
    }
  }
}

export const PROP = {
  barrel(S, x, y, z, s = 1, rng) {
    const c = mulC(COL.wood, 0.8 + 0.3 * rng());
    S.cyl(0.2 * s, 0.27 * s, x, y + 0.135 * s, z, c, { n: 8, l: L_WOOD, rt: 1.16 });
    S.cyl(0.232 * s, 0.27 * s, x, y + 0.405 * s, z, c, { n: 8, l: L_WOOD, rt: 0.86 });
    for (const h of [0.06, 0.27, 0.48]) {
      S.cyl((h === 0.27 ? 0.242 : 0.215) * s, 0.035 * s, x, y + h * s, z, COL.iron, { n: 8, l: L_METAL, rough: 0.6 });
    }
  },
  crate(S, x, y, z, s, rng, ry = 0) {
    const c = mulC(COL.woodL, 0.75 + 0.3 * rng()), o = () => ({ l: L_WOOD, r: [0, ry, 0] });
    S.box(s, s, s, x, y + s / 2, z, c, o());
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      S.box(s * 0.12, s * 1.04, s * 0.12, x + (dx * Math.cos(ry) + dz * Math.sin(ry)) * s * 0.47, y + s / 2, z + (-dx * Math.sin(ry) + dz * Math.cos(ry)) * s * 0.47, COL.woodD, o());
    }
    S.box(s * 1.04, s * 0.1, s * 1.04, x, y + s * 0.97, z, COL.woodD, o());
  },
  tree(S, rng, h, o = {}) {
    const bark = o.bark || mulC(COL.bark, 0.8 + 0.4 * rng());
    const branch = (a, d, len, r, depth) => {
      const b = [a[0] + d[0] * len, a[1] + d[1] * len, a[2] + d[2] * len], hot = o.tipEmis && depth >= 3;
      S.seg(a, b, r, r * 0.64, hot ? o.tip : bark, { l: L_WOOD, n: depth > 1 ? 4 : 6, sway: depth >= 2 ? 0.35 + depth * 0.15 : 0, emis: hot ? o.tipEmis : 0 });
      if (depth >= 3 || len < 0.3) return;
      const kids = depth === 0 ? rng.int(2, 3) : rng.int(1, 2);
      for (let k = 0; k < kids; k++) {
        const nd = [d[0] + rng.range(-1, 1), d[1] * 0.5 + rng.range(0.05, 0.7), d[2] + rng.range(-1, 1)], l = Math.hypot(nd[0], nd[1], nd[2]);
        branch(b, [nd[0] / l, nd[1] / l, nd[2] / l], len * rng.range(0.55, 0.8), r * 0.58, depth + 1);
      }
      if (depth < 2) {
        const nd = [d[0] + rng.range(-0.3, 0.3), 1, d[2] + rng.range(-0.3, 0.3)], l = Math.hypot(nd[0], nd[1], nd[2]);
        branch(b, [nd[0] / l, nd[1] / l, nd[2] / l], len * 0.72, r * 0.64, depth + 1);
      }
    };
    S.cyl(h * 0.12, 0.3, 0, 0.1, 0, bark, { n: 6, l: L_WOOD, rt: 0.7 });
    branch([0, 0.05, 0], [rng.range(-0.15, 0.15), 1, rng.range(-0.15, 0.15)], h * 0.42, h * 0.075, 0);
  },
  stump(S, rng) {
    S.cyl(0.3, 0.45, 0, 0.2, 0, COL.bark, { n: 7, l: L_WOOD, rt: 0.8 });
    S.cyl(0.235, 0.04, 0, 0.44, 0, COL.woodL, { n: 7, l: L_WOOD });
    for (let k = 0; k < 3; k++) {
      const a = rng() * TAU;
      S.seg([Math.cos(a) * 0.2, 0.12, Math.sin(a) * 0.2], [Math.cos(a) * 0.6, -0.05, Math.sin(a) * 0.6], 0.09, 0.04, COL.bark, { l: L_WOOD, n: 5 });
    }
  },
  grave(S, rng) {
    const T = new Soup(), w = rng.range(0.44, 0.62), h = rng.range(0.62, 1.0), c = mixC(COL.stoneD, COL.stoneL, rng()), kind = rng.int(0, 3);
    if (kind === 0) { T.box(w, h * 0.8, 0.15, 0, h * 0.4, 0, c, { l: L_ROCK }); T.cyl(w / 2, 0.15, 0, h * 0.8, 0, c, { n: 8, l: L_ROCK, r: [HPI, 0, 0] }); }
    else if (kind === 1) { T.box(0.15, h * 1.15, 0.14, 0, h * 0.57, 0, c, { l: L_ROCK }); T.box(w * 1.1, 0.15, 0.14, 0, h * 0.8, 0, c, { l: L_ROCK }); }
    else if (kind === 2) { T.box(w, h * 0.9, 0.16, 0, h * 0.45, 0, c, { l: L_ROCK }); T.box(w * 0.7, 0.14, 0.16, 0, h * 0.95, 0, c, { l: L_ROCK }); T.box(w * 1.2, 0.12, 0.3, 0, 0.06, 0, mulC(c, 0.8), { l: L_ROCK }); }
    else { T.box(w * 0.9, h * 0.55, 0.15, 0, h * 0.27, 0, c, { l: L_ROCK }); T.box(w * 0.5, h * 0.2, 0.15, -w * 0.18, h * 0.62, 0, c, { l: L_ROCK, r: [0, 0, 0.3] }); }
    S.merge(T, { r: [rng.range(-0.2, 0.2), rng.range(-0.3, 0.3), rng.range(-0.16, 0.16)], ao: [0, 0.4, 0.55] });
    S.ico(0.5, 0, 0.0, 0.62, mulC(COL.earthD, 1.1), { sc: [0.75, 0.22, 1.25], l: L_DIRT, d: 1 });
  },
  cart(S, rng, broken) {
    const w = COL.wood, wd = COL.woodD, o = () => ({ l: L_WOOD });
    S.box(1.6, 0.08, 0.9, 0, 0.56, 0, w, o());
    for (const zz of [-0.45, 0.45]) {
      S.box(1.6, 0.28, 0.06, 0, 0.74, zz, w, o());
      for (const xx of [-0.7, 0, 0.7]) S.box(0.07, 0.4, 0.08, xx, 0.74, zz * 1.04, wd, o());
    }
    S.box(0.06, 0.28, 0.9, -0.8, 0.74, 0, w, o());
    const wheel = (x, z, lean) => {
      const T = new Soup();
      T.add(gTorus(10, 0.13, 4), { s: 0.4, c: wd, l: L_WOOD });
      T.cyl(0.07, 0.14, 0, 0, 0, COL.iron, { n: 6, l: L_METAL, r: [HPI, 0, 0] });
      for (let k = 0; k < 4; k++) T.box(0.74, 0.05, 0.05, 0, 0, 0, w, { l: L_WOOD, r: [0, 0, k * PI / 4] });
      S.merge(T, { p: [x, lean ? 0.12 : 0.4, z], r: [lean ? 1.35 : 0, 0, lean ? 0.3 : 0] });
    };
    wheel(-0.25, 0.56, false);
    if (!broken) wheel(-0.25, -0.56, false); else wheel(0.5, -1.0, true);
    S.box(0.08, 0.08, 1.2, -0.25, 0.4, 0, wd, o());
    for (const zz of [-0.3, 0.3]) S.seg([0.8, 0.54, zz], [2.0, broken ? 0.1 : 0.34, zz * 1.1], 0.04, 0.035, wd, { l: L_WOOD });
    S.ico(0.26, 0.35, 0.74, 0.1, COL.clothT, { sc: [1.2, 0.7, 1], l: L_CLOTH, d: 1 });
    S.ico(0.24, -0.05, 0.72, -0.18, mulC(COL.clothT, 0.8), { sc: [1, 0.7, 1.2], l: L_CLOTH, d: 1 });
    PROP.barrel(S, -0.5, 0.6, 0.12, 0.8, rng);
  },
  bones(S, rng, n = 5) {
    for (let k = 0; k < n; k++) {
      const a = rng() * TAU, l = rng.range(0.2, 0.45), x = rng.range(-0.4, 0.4), z = rng.range(-0.4, 0.4);
      S.seg([x, 0.04, z], [x + Math.cos(a) * l, 0.05 + rng() * 0.08, z + Math.sin(a) * l], 0.03, 0.03, mulC(COL.bone, 0.7 + 0.3 * rng()), { l: L_BONE, n: 5 });
    }
    if (rng() < 0.7) PROP.skull(S, rng.range(-0.2, 0.2), 0.13, rng.range(-0.2, 0.2), 0.15, rng() * TAU);
  },
  skull(S, x, y, z, r, ry) {
    const T = new Soup();
    T.sph(r, 0, 0, 0, COL.bone, { sc: [1, 0.95, 1.1], l: L_BONE, w: 7, h: 5 });
    T.box(r * 1.1, r * 0.55, r * 0.8, 0, -r * 0.65, r * 0.32, COL.boneD, { l: L_BONE });
    for (const s of [-1, 1]) T.box(r * 0.42, r * 0.38, r * 0.2, s * r * 0.42, -r * 0.05, r * 1.0, COL.black, { jit: 0 });
    S.merge(T, { p: [x, y, z], ry, ao: null });
  },
  ribcage(S, rng) {
    const b = COL.bone;
    S.seg([-1.6, 0.5, 0], [1.6, 0.7, 0], 0.1, 0.08, b, { l: L_BONE });
    for (let k = 0; k < 6; k++) {
      const x = -1.3 + k * 0.5, s = 1 - Math.abs(k - 2.5) * 0.12;
      for (const side of [-1, 1]) {
        if (rng() < 0.15) continue;
        let p = [x, 0.55, 0];
        const pts = [[x, 0.95 * s, side * 0.55 * s], [x + 0.05, 1.25 * s, side * 0.95 * s], [x + 0.1, 0.85 * s, side * 1.15 * s], [x + 0.12, 0.1, side * 1.05 * s]];
        for (const q of pts) { S.seg(p, q, 0.06, 0.05, mulC(b, 0.8 + 0.2 * rng()), { l: L_BONE, n: 5 }); p = q; }
      }
    }
    S.ico(0.5, 2.15, 0.55, 0, b, { sc: [1.35, 0.8, 0.85], l: L_BONE, d: 1 });
    S.ico(0.3, 2.85, 0.4, 0, COL.boneD, { sc: [1.3, 0.6, 0.7], l: L_BONE, d: 1 });
    for (const side of [-1, 1]) {
      S.seg([2.0, 0.8, side * 0.3], [1.7, 1.4, side * 0.75], 0.1, 0.02, b, { l: L_BONE, n: 5 });
      S.box(0.2, 0.16, 0.08, 2.3, 0.62, side * 0.4, COL.black, { jit: 0 });
    }
  },
  web(S, a, b, c) {
    const col = mulC(COL.stoneL, 1.5), th = 0.011;
    const lerp3 = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
    for (let k = 0; k <= 4; k++) S.seg(a, lerp3(b, c, k / 4), th, th, col, { n: 3, emis: 0.015, jit: 0, sway: 0.25 });
    for (let r = 1; r <= 3; r++) {
      for (let k = 0; k < 4; k++) S.seg(lerp3(a, lerp3(b, c, k / 4), r / 3.3), lerp3(a, lerp3(b, c, (k + 1) / 4), r / 3.3 - 0.04), th, th, col, { n: 3, emis: 0.015, jit: 0, sway: 0.25 });
    }
  },
  banner(S, rng, col, h = 2.8) {
    S.seg([0, 0, 0], [0, h, 0], 0.055, 0.04, COL.woodD, { l: L_WOOD });
    S.seg([-0.08, h - 0.2, 0], [0.82, h - 0.2, 0], 0.03, 0.03, COL.woodD, { l: L_WOOD, n: 5 });
    S.cone(0.07, 0.2, 0, h + 0.1, 0, COL.iron, { n: 4, l: L_METAL });
    clothPanel(S, { x0: 0.04, x1: 0.78, yTop: h - 0.23, len: 1.45, z: 0, col, col2: mulC(COL.gold, 0.6), rng });
  },
  fence(S, rng, len) {
    const nP = Math.max(2, Math.round(len) + 1);
    for (let k = 0; k < nP; k++) {
      const x = -len / 2 + k * len / (nP - 1), lean = rng.range(-0.14, 0.14), hh = rng.range(0.72, 0.95);
      S.box(0.1, hh, 0.1, x, hh / 2, 0, mulC(COL.wood, 0.7 + 0.3 * rng()), { l: L_WOOD, r: [lean, 0, rng.range(-0.12, 0.12)] });
      if (k < nP - 1) {
        for (const y of [0.36, 0.68]) {
          if (rng() < 0.22) continue;
          const drop = rng() < 0.15 ? -0.3 : 0;
          S.seg([x, y, 0], [x + len / (nP - 1), y + drop + rng.range(-0.04, 0.04), 0], 0.035, 0.035, mulC(COL.woodL, 0.7 + 0.3 * rng()), { l: L_WOOD, n: 4 });
        }
      }
    }
  },
  palisade(S, rng, len) {
    for (let x = -len / 2; x < len / 2; x += 0.27) {
      if (rng() < 0.1) continue;
      const hh = rng.range(1.25, 1.75), lean = [rng.range(-0.1, 0.1), 0, rng.range(-0.12, 0.12)], c = mulC(COL.wood, 0.65 + 0.35 * rng()), T = new Soup();
      T.cyl(0.12, hh, 0, hh / 2, 0, c, { n: 6, l: L_WOOD });
      T.cone(0.12, 0.3, 0, hh + 0.15, 0, mulC(c, 1.15), { n: 6, l: L_WOOD });
      S.merge(T, { p: [x, -0.1, rng.range(-0.04, 0.04)], r: lean, ao: [0, 0.5, 0.6] });
    }
    S.box(len, 0.09, 0.07, 0, 0.95, 0.13, COL.woodD, { l: L_WOOD });
  },
  well(S, rng) {
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * TAU;
      S.box(0.44, 0.56, 0.26, Math.cos(a) * 0.68, 0.28, Math.sin(a) * 0.68, mixC(COL.stoneD, COL.stoneL, rng()), { l: L_MASON, r: [0, -a + HPI, 0] });
    }
    S.cyl(0.6, 0.06, 0, 0.3, 0, COL.black, { n: 10, jit: 0 });
    for (const s of [-1, 1]) S.box(0.1, 1.7, 0.1, s * 0.72, 0.85, 0, COL.woodD, { l: L_WOOD });
    S.seg([-0.8, 1.45, 0], [0.8, 1.45, 0], 0.05, 0.05, COL.wood, { l: L_WOOD });
    for (const s of [-1, 1]) S.box(1.75, 0.05, 0.62, 0, 1.86, s * 0.26, COL.slate, { l: L_SLATE, r: [s * 0.62, 0, 0] });
    S.seg([0.15, 1.45, 0], [0.15, 0.75, 0], 0.012, 0.012, COL.rope, { n: 3 });
    S.cyl(0.12, 0.2, 0.15, 0.68, 0, COL.wood, { n: 7, l: L_WOOD, rt: 1.2 });
  },
  wallRun(S, rng, len, hMax) {
    let x = -len / 2, h = hMax * rng.range(0.5, 1);
    while (x < len / 2) {
      const w = rng.range(0.9, 1.4);
      h = clamp(h + rng.range(-1.1, 0.7), 0.5, hMax);
      const edge = Math.min(1, (len / 2 - Math.abs(x + w / 2)) / 1.4 + 0.25), hh = h * edge, c = mixC(COL.stoneD, COL.stone, rng());
      S.box(w, hh, 0.62, x + w / 2, hh / 2, 0, c, { l: L_MASON });
      for (let j = 0; j < 3; j++) if (rng() < 0.6) S.box(w * rng.range(0.25, 0.45), rng.range(0.2, 0.5), 0.62, x + w * (0.2 + j * 0.3), hh + 0.15, 0, mixC(COL.stoneD, COL.stoneL, rng()), { l: L_MASON });
      if (hh > 2.2 && rng() < 0.5) S.box(0.3, 0.8, 0.7, x + w / 2, hh * 0.62, 0, COL.black, { jit: 0 });
      if (rng() < 0.5) S.rock(rng.range(0.2, 0.4), x + rng.range(0, w), 0.1, rng.sign() * rng.range(0.5, 0.9), mixC(COL.stoneD, COL.stone, rng()));
      x += w;
    }
    S.box(len * 0.9, 0.22, 0.86, 0, 0.08, 0, COL.stoneD, { l: L_MASON });
  },
  towerRuin(S, rng) {
    const R = 1.35, n = 10, hs = [];
    for (let k = 0; k < n; k++) hs.push(clamp(4.4 - k * 0.42 + rng.range(-0.4, 0.4), 0.7, 4.6));
    S.cyl(R + 0.35, 0.4, 0, 0.2, 0, COL.stoneD, { n: 10, l: L_MASON });
    for (let k = 0; k < n; k++) {
      if (k === n - 1) continue;
      const a = k / n * TAU, c = mixC(COL.stoneD, COL.stone, rng());
      S.box(0.92, hs[k], 0.42, Math.cos(a) * R, hs[k] / 2 + 0.3, Math.sin(a) * R, c, { l: L_MASON, r: [0, -a + HPI, 0] });
      if (rng() < 0.7) S.box(0.4, rng.range(0.2, 0.5), 0.42, Math.cos(a + 0.1) * R, hs[k] + 0.5, Math.sin(a + 0.1) * R, mixC(COL.stoneD, COL.stoneL, rng()), { l: L_MASON, r: [0, -a + HPI, 0] });
      if (hs[k] > 2.6 && (k & 1)) S.box(0.2, 0.6, 0.5, Math.cos(a) * R, hs[k] * 0.65, Math.sin(a) * R, COL.black, { jit: 0, r: [0, -a + HPI, 0] });
    }
    for (let k = 0; k < 3; k++) {
      const a = rng() * TAU;
      S.seg([Math.cos(a) * R, 2.1, Math.sin(a) * R], [Math.cos(a + 2.4) * R * 0.6, 2.0 - rng() * 0.8, Math.sin(a + 2.4) * R * 0.6], 0.07, 0.06, COL.woodD, { l: L_WOOD, n: 4 });
    }
    for (let k = 0; k < 7; k++) {
      const a = rng() * TAU, d = rng.range(1.9, 3.0);
      S.box(rng.range(0.3, 0.6), rng.range(0.2, 0.4), rng.range(0.3, 0.5), Math.cos(a) * d, 0.12, Math.sin(a) * d, mixC(COL.stoneD, COL.stone, rng()), { l: L_MASON, r: [rng() * 0.5, rng() * 3, rng() * 0.5] });
    }
  },
  signpost(S, _rng) {
    S.box(0.1, 1.7, 0.1, 0, 0.85, 0, COL.woodD, { l: L_WOOD, r: [0, 0, 0.06] });
    S.box(0.8, 0.2, 0.05, 0.28, 1.45, 0.06, COL.woodL, { l: L_WOOD, r: [0, 0.2, -0.08] });
    S.box(0.7, 0.18, 0.05, -0.22, 1.15, 0.06, COL.wood, { l: L_WOOD, r: [0, -0.25, 0.1] });
  },
  gibbet(S, _rng) {
    S.box(0.16, 3.0, 0.16, 0, 1.5, 0, COL.woodD, { l: L_WOOD });
    S.box(1.2, 0.13, 0.13, 0.5, 2.9, 0, COL.woodD, { l: L_WOOD });
    S.seg([0, 2.2, 0], [0.6, 2.85, 0], 0.05, 0.05, COL.wood, { l: L_WOOD, n: 4 });
    S.seg([0.95, 2.85, 0], [0.95, 2.3, 0], 0.015, 0.015, COL.iron, { n: 3 });
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * TAU;
      S.seg([0.95 + Math.cos(a) * 0.2, 2.3, Math.sin(a) * 0.2], [0.95 + Math.cos(a) * 0.2, 1.5, Math.sin(a) * 0.2], 0.014, 0.014, COL.iron, { n: 3, l: L_METAL, sway: 0.12 });
    }
    for (const y of [2.3, 1.9, 1.5]) S.add(gTorus(8, 0.08, 3), { s: 0.2, p: [0.95, y, 0], r: [HPI, 0, 0], c: COL.iron, l: L_METAL, sway: 0.12 });
    PROP.skull(S, 0.95, 1.72, 0, 0.11, 1);
  },
  cairn(S, rng) {
    let y = 0, r = rng.range(0.3, 0.42);
    for (let k = 0; k < 4; k++) {
      S.rock(r, rng.range(-0.05, 0.05), y + r * 0.45, rng.range(-0.05, 0.05), mixC(COL.stoneD, COL.stoneL, rng()), { sq: 0.6 });
      y += r * 0.72;
      r *= 0.74;
    }
  },
  statue(S, _rng) {
    const c = COL.stone, m = () => ({ l: L_ROCK });
    S.box(1.1, 0.6, 1.1, 0, 0.3, 0, COL.stoneD, { l: L_MASON });
    S.box(0.9, 0.15, 0.9, 0, 0.67, 0, COL.stoneL, { l: L_MASON });
    for (const s of [-1, 1]) S.box(0.2, 0.75, 0.22, s * 0.16, 1.1, 0, c, m());
    S.box(0.62, 0.7, 0.34, 0, 1.8, 0, c, m());
    S.box(0.2, 0.7, 0.2, -0.42, 1.75, 0.05, c, { l: L_ROCK, r: [0.2, 0, 0.15] });
    S.box(0.2, 0.35, 0.2, 0.42, 1.95, 0, c, m());
    S.box(0.1, 1.3, 0.08, -0.5, 1.25, 0.2, COL.stoneL, m());
    S.rock(0.2, 0.7, 0.1, 0.5, c);
    S.rock(0.16, 0.5, 0.08, 0.75, c);
  },
  tuft(S, rng) {
    const c = mulC(mixC(COL.tuftA, COL.tuftB, rng() * 0.6), 0.8 + 0.5 * rng());
    for (let k = 0; k < rng.int(3, 5); k++) {
      const a = rng() * TAU, l = rng.range(0.22, 0.42);
      const bx = Math.cos(a) * 0.06, bz = Math.sin(a) * 0.06;
      const tx = Math.cos(a) * l * 0.5, tz = Math.sin(a) * l * 0.5, w = 0.035;
      const A = [bx - Math.sin(a) * w, 0, bz + Math.cos(a) * w];
      const Bp = [bx + Math.sin(a) * w, 0, bz - Math.cos(a) * w];
      const T = [tx, l, tz];
      for (const [p, sw] of [[A, 0], [Bp, 0], [T, 0.7], [A, 0], [T, 0.7], [Bp, 0]]) S.v(p[0], p[1], p[2], 0, 1, 0, c[0], c[1], c[2], 0, 0, L_PLAIN, 1, sw, 0);
    }
  },
  brazier(S, _rng) {
    S.cyl(0.38, 0.22, 0, 0.11, 0, COL.stoneD, { n: 8, l: L_MASON });
    S.cyl(0.22, 0.65, 0, 0.5, 0, COL.iron, { n: 8, l: L_METAL });
    S.cyl(0.48, 0.26, 0, 0.92, 0, COL.ironL, { n: 8, l: L_METAL, rt: 1.35 });
    S.cyl(0.40, 0.06, 0, 1.06, 0, COL.ember, { n: 8, emis: 0.45, jit: 0 });
  },
};

export function buildBridgeAt(B, ctx, br, rng) {
  const rd = B.roads[br.roadId];
  const x = br.x, z = br.z, y0 = br.y, wlc = br.wlc !== undefined ? br.wlc : (y0 - 1.0);
  const ang = br.ang || 0, T = new Soup();
  const bed = wlc - 0.5 - y0, spring = wlc + 0.08 - y0, wHalf = ROAD_HALF + 0.34, A = 1.35;
  const yd = u => {
    if (!rd) return 0;
    const ii = clamp(Math.round((br.idx || 0) + u / PATH_STEP), 0, rd.ys.length - 1);
    return rd.ys[ii] - y0;
  };
  const crown = yd(0) - 0.34;
  const yArch = u => spring + (crown - spring) * Math.sqrt(Math.max(0, 1 - (u / A) * (u / A)));
  const mc = () => mixC(COL.stoneD, COL.stoneL, rng());
  for (let k = -5; k < 5; k++) {
    const u = (k + 0.5) * 0.62, top = yd(u);
    T.box(0.64, 0.26, wHalf * 2 - 0.1, u, top - 0.16, 0, COL.stoneD, { l: L_MASON });
    for (const side of [-1, 1]) {
      const zz = side * wHalf;
      T.box(0.64, 0.52, 0.3, u, top + 0.22, zz, mc(), { l: L_MASON });
      if (k % 2 === 0) T.box(0.3, 0.14, 0.36, u, top + 0.55, zz, mc(), { l: L_MASON });
      const bot = Math.abs(u) < A ? yArch(u) : bed - 0.3;
      if (top - 0.05 - bot > 0.04) T.box(0.64, top - 0.05 - bot, 0.3, u, (top - 0.05 + bot) / 2, zz, mc(), { l: L_MASON });
    }
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k <= 8; k++) {
      const th = PI * k / 8, u = Math.cos(th) * A;
      T.box(0.42, 0.22, 0.38, u, spring + (crown - spring) * Math.sin(th) - 0.05, side * wHalf, COL.stoneL, { l: L_MASON, r: [0, 0, th - HPI] });
    }
    for (const u of [-3.25, 3.25]) {
      const t = yd(u);
      T.box(0.5, 1.25, 0.5, u, t + 0.3, side * wHalf, mc(), { l: L_MASON });
      T.box(0.62, 0.13, 0.62, u, t + 0.98, side * wHalf, COL.stoneL, { l: L_MASON });
      T.cone(0.2, 0.25, u, t + 1.15, side * wHalf, COL.stoneD, { n: 4, l: L_ROCK });
    }
  }
  if (B.bio.key === 'frost') {
    for (const side of [-1, 1]) {
      for (let u = -1.15; u <= 1.16; u += 0.21) {
        const h = rng.range(0.12, 0.55);
        T.cone(0.04 + 0.03 * rng(), h, u, yArch(u) - h / 2 - 0.04, side * (wHalf + 0.03), COL.ice, { n: 5, r: [PI, 0, 0], rough: 0.14, emis: 0.012 });
      }
    }
  }
  ctx.put(T, x, z, { y: y0, ry: -ang, ao: null });
  for (const side of [-1, 1]) {
    const cx = x + side * wHalf * Math.sin(-ang), cz = z + side * wHalf * Math.cos(-ang);
    ctx.addCapsule(cx, cz, 6.8, 0.34, -ang);
  }
}

function addCampGate(TG) {
  TG.box(2.0, 2.5, 0.04, 0, 1.25, -0.85, [0.45, 0.9, 1.5], { emis: 0.55, jit: 0, rough: 0.3 });
  for (let k = 0; k < 9; k++) {
    const th = PI * (k + 0.5) / 9;
    TG.box(0.16, 0.16, 0.1, Math.cos(th) * 0.9, 1.5 + Math.sin(th) * 0.9, -0.77, [0.8, 0.5, 1.6], { emis: 0.6, jit: 0, r: [0, 0, th - HPI] });
  }
}

export function buildKeepAt(B, ctx, poi, rng) {
  const kx = poi.x, ky = poi.y, oz = poi.z + 3.0;
  const TG = new Soup(), TT = new Soup();
  const st = COL.stone, sdk = COL.stoneD, sl = COL.stoneL;
  const mc = () => mixC(sdk, sl, rng() * 0.8 + 0.1);
  const mas = (S, w, h, d, x, y, z, c, o = {}) => S.box(w, h, d, x, y, z, c || mc(), Object.assign({ l: L_MASON }, o));
  mas(TG, 10.6, 0.5, 6.0, 0, -0.2, -2.9, sdk);
  for (let k = 0; k < 9; k++) mas(TG, 1.1, 0.16, 0.55, -4.4 + k * 1.1, 0.1, 0.25, mc());
  const tower = (x, z, w, h, broken) => {
    mas(TG, w + 0.34, 0.6, w + 0.34, x, 0.3, z, sdk);
    mas(TG, w, h, w, x, h / 2, z, st, { jit: 0.03 });
    for (let c = 0; c < 4; c++) mas(TG, w + 0.04, 0.22, w + 0.04, x, 0.9 + c * (h - 1.2) / 3.2, z, mc());
    mas(TG, w + 0.36, 0.3, w + 0.36, x, h + 0.12, z, sl);
    for (const [dx, dz] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
      if (broken && rng() < 0.55) continue;
      mas(TG, 0.42, broken ? rng.range(0.2, 0.5) : 0.48, 0.42, x + dx * (w / 2 - 0.05), h + 0.5, z + dz * (w / 2 - 0.05));
    }
    TG.box(0.14, 0.8, 0.1, x, h * 0.62, z + w / 2 + 0.01, COL.black, { jit: 0 });
    TG.box(0.1, 0.8, 0.14, x + w / 2 + 0.01, h * 0.5, z, COL.black, { jit: 0 });
    if (broken) for (let k = 0; k < 3; k++) TG.rock(rng.range(0.22, 0.4), x + rng.range(-1.2, 1.4), 0.15, z + rng.range(0.9, 1.6), mc());
  };
  tower(2.3, -0.75, 1.95, 3.9, true);
  mas(TG, 2.7, 1.25, 1.3, 0, 3.2, -0.75, st);
  for (let k = 0; k <= 8; k++) {
    const th = PI * k / 8;
    mas(TG, 0.4, 0.3, 1.4, Math.cos(th) * 1.12, 1.5 + Math.sin(th) * 1.12, -0.75, sl, { r: [0, 0, th - HPI] });
  }
  for (const s of [-1, 1]) { mas(TG, 0.5, 0.9, 1.3, s * 1.12, 2.3, -0.75, st); mas(TG, 0.3, 1.5, 1.34, s * 1.2, 0.75, -0.75, sl); }
  TG.box(2.2, 2.7, 0.2, 0, 1.35, -1.3, COL.black, { jit: 0 });
  TG.box(2.2, 0.2, 1.2, 0, 2.75, -0.8, COL.black, { jit: 0 });
  for (const bx of [-0.8, -0.4, 0, 0.4, 0.8]) {
    TG.box(0.07, 0.95, 0.07, bx, 2.15, -0.3, COL.iron, { l: L_METAL });
    TG.cone(0.06, 0.16, bx, 1.6, -0.3, COL.iron, { n: 4, l: L_METAL, r: [PI, 0, 0] });
  }
  for (const by of [1.95, 2.4]) TG.box(2.0, 0.07, 0.07, 0, by, -0.3, COL.iron, { l: L_METAL });
  for (const bx of [-1.02, -0.34, 0.34, 1.02]) mas(TG, 0.42, 0.44, 0.42, bx, 4.05, -0.3);
  if (B.kind === 'camp') addCampGate(TG);
  mas(TG, 2.9, 0.2, 1.5, 0, 3.9, -0.75, sl);
  const run = (x0, dir, hs) => hs.forEach((h, k) => {
    const x = x0 + dir * (k + 0.5) * 1.35;
    mas(TG, 1.35, h, 0.95, x, h / 2, -0.95, k & 1 ? st : mc());
    if (h > 2.4) { mas(TG, 1.45, 0.2, 1.1, x, h + 0.1, -0.95, sl); for (const dx of [-0.4, 0.4]) mas(TG, 0.4, 0.42, 0.3, x + dx, h + 0.4, -0.55); }
    else for (let j = 0; j < 3; j++) if (rng() < 0.7) mas(TG, rng.range(0.3, 0.55), rng.range(0.2, 0.6), 0.9, x + rng.range(-0.4, 0.4), h + 0.15, -0.95);
    if (h < 1.6) for (let j = 0; j < 3; j++) TG.rock(rng.range(0.2, 0.42), x + rng.range(-0.7, 0.7), 0.12, rng.range(-0.2, 0.9) - 0.5, mc());
  });
  run(-3.3, -1, [3.1, 3.1, 2.3, 1.3, 0.6]);
  run(3.3, 1, [3.0, 2.0, 1.1]);
  for (let k = 0; k < 5; k++) {
    const h = [3.4, 2.4, 3.6, 1.6, 2.8][k], x = -4.7 + k * 1.3;
    mas(TG, 1.3, h, 0.7, x, h / 2, -5.3);
    if (h > 3) TG.box(0.36, 1.0, 0.74, x, h * 0.62, -5.3, COL.black, { jit: 0 });
  }
  mas(TG, 0.7, 2.6, 3.4, -5.0, 1.3, -3.4);
  mas(TG, 0.7, 1.2, 1.0, -5.0, 0.6, -1.5);
  for (let k = 0; k < 4; k++) TG.seg([-4.6, 2.5 - k * 0.12, -4.9 + k * 0.7], [-1.6 + rng() * 0.8, 1.2 + rng(), -4.6 + k * 0.7], 0.08, 0.07, COL.woodD, { l: L_WOOD, n: 4 });
  PROP.barrel(TG, -3.6, 0.05, -2.2, 1.1, rng);
  PROP.barrel(TG, -3.1, 0.05, -2.6, 1, rng);
  PROP.crate(TG, -3.9, 0.05, -3.2, 0.55, rng, 0.4);
  clothPanel(TG, { x0: 1.85, x1: 2.75, yTop: 3.2, len: 1.6, z: 0.25, col: COL.clothR, col2: mulC(COL.gold, 0.6), rng, sway: 0.5, rag: 0.7 });
  for (const s of [-1, 1]) {
    TG.seg([s * 1.32, 1.9, -0.08], [s * 1.32, 2.1, 0.32], 0.035, 0.03, COL.iron, { l: L_METAL, n: 4 });
    TG.cyl(0.09, 0.14, s * 1.32, 2.14, 0.34, COL.iron, { n: 6, l: L_METAL, rt: 1.4 });
    ctx.addFire(kx + s * 1.32, ky + 2.3, oz + 0.34, 0.42);
  }
  TG.cyl(1.5, 2.4, 2.4, 1.2, -4.2, sdk, { n: 8, l: L_MASON, rt: 0.92 });
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) / 8 * TAU, h = rng.range(0.2, 1.3);
    if (rng() < 0.3) continue;
    mas(TG, 0.9, h, 0.4, 2.4 + Math.cos(a) * 1.2, 2.4 + h / 2, -4.2 + Math.sin(a) * 1.2, null, { r: [0, -a + HPI, 0] });
  }
  const bx = -2.6, bz = -0.95, bh = 7.3;
  TT.cyl(1.9, 1.3, bx, 0.65, bz, sdk, { n: 8, l: L_MASON, rt: 0.84 });
  TT.cyl(1.52, bh, bx, bh / 2, bz, st, { n: 8, l: L_MASON, rt: 0.9, jit: 0.03 });
  for (let c = 0; c < 6; c++) TT.cyl(1.54 - c * 0.027, 0.2, bx, 1.7 + c * 1.0, bz, mc(), { n: 8, l: L_MASON });
  TT.cyl(1.42, 0.55, bx, bh - 0.15, bz, sl, { n: 8, l: L_MASON, rt: 1.26 });
  TT.cyl(1.82, 0.22, bx, bh + 0.22, bz, st, { n: 8, l: L_MASON });
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) / 8 * TAU;
    if (k === 1) continue;
    mas(TT, 0.6, 0.5, 0.32, bx + Math.cos(a) * 1.6, bh + 0.58, bz + Math.sin(a) * 1.6, null, { r: [0, -a + HPI, 0] });
  }
  for (let k = 0; k < 4; k++) {
    const a = k / 4 * TAU + 0.4;
    TT.box(0.12, 0.9, 0.12, bx + Math.cos(a) * 1.45, bh * (0.4 + (k & 1) * 0.22), bz + Math.sin(a) * 1.45, COL.black, { jit: 0, r: [0, -a, 0] });
  }
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * TAU + 0.2;
    TT.seg([bx + Math.cos(a) * 1.4, bh - 0.55, bz + Math.sin(a) * 1.4], [bx + Math.cos(a) * 2.2, bh - 0.4, bz + Math.sin(a) * 2.2], 0.07, 0.06, COL.woodD, { l: L_WOOD, n: 4 });
  }
  TT.cyl(0.6, 0.55, bx, bh + 0.6, bz, sdk, { n: 8, l: L_MASON });
  TT.cyl(0.72, 0.4, bx, bh + 1.06, bz, COL.iron, { n: 8, l: L_METAL, rt: 1.4, rough: 0.7 });
  for (let k = 0; k < 4; k++) {
    const a = k / 4 * TAU + 0.5;
    TT.seg([bx + Math.cos(a) * 0.72, bh + 0.35, bz + Math.sin(a) * 0.72], [bx + Math.cos(a) * 0.96, bh + 1.22, bz + Math.sin(a) * 0.96], 0.04, 0.04, COL.iron, { l: L_METAL, n: 4 });
  }
  TT.cyl(0.9, 0.1, bx, bh + 1.24, bz, COL.ember, { n: 8, emis: 0.5, jit: 0 });
  for (let k = 0; k < 4; k++) {
    const a = k * 1.3;
    TT.seg([bx + Math.cos(a) * 0.7, bh + 1.28, bz + Math.sin(a) * 0.7], [bx - Math.cos(a) * 0.6, bh + 1.48, bz - Math.sin(a) * 0.6], 0.1, 0.09, mulC(COL.bark, 0.7), { l: L_WOOD, n: 5, emis: 0.05 });
  }
  clothPanel(TT, { x0: bx - 0.45, x1: bx + 0.45, yTop: 5.2, len: 2.3, z: bz + 1.5, col: COL.clothR, col2: mulC(COL.gold, 0.6), rng, sway: 0.45 });
  ctx.put(TG, kx, oz, { y: ky, ao: [0, 0.9, 0.7] });
  ctx.put(TT, kx, oz, { y: ky, ao: [0, 1.4, 0.65] });
  B.beacon = { x: kx + bx, y: ky + bh + 1.45, z: oz + bz };
  ctx.addCircle(kx + bx, oz + bz, 2.05);
  ctx.addCircle(kx + 2.3, oz - 0.75, 1.38);
  ctx.addCircle(kx + 2.4, oz - 4.2, 1.68);
  ctx.addCapsule(kx, oz - 0.55, 2.8, 0.48, 0);
  ctx.addCapsule(kx - 6.4, oz - 0.95, 6.8, 0.68, 0);
  ctx.addCapsule(kx + 5.0, oz - 0.95, 4.6, 0.68, 0);
  ctx.addCapsule(kx, oz - 5.2, 10.6, 0.78, 0);
  ctx.addCapsule(kx - 5.0, oz - 3.0, 4.4, 0.6, HPI);
}

export function buildCaveAt(B, ctx, poi, rng) {
  const ox = poi.x, y0 = poi.y, zc = poi.z, ang = poi.ang || 0, ry = -ang;
  const T = new Soup(), D = new Soup();
  const rk = (r, x, y, z, o = {}) => T.rock(r, x, y, z, mixC(COL.stoneD, COL.stone, rng() * 0.7), o);
  for (const s of [-1, 1]) {
    rk(1.3, 0.1, 0.65, s * 2.45); rk(1.1, 0.2, 1.9, s * 2.3); rk(0.95, 0.2, 2.95, s * 1.95);
    rk(0.62, 1.0, 0.3, s * 2.15); rk(0.45, 1.5, 0.2, s * 1.95);
    rk(1.4, -1.6, 0.8, s * 2.35, { sq: 0.72 }); rk(1.5, -2.9, 1.0, s * 2.25, { sq: 0.7 }); rk(1.3, -2.3, 2.3, s * 1.9, { sq: 0.65 });
  }
  rk(1.35, 0.15, 3.65, 0, { sq: 0.55 });
  rk(1.05, 0.25, 3.55, -1.05, { sq: 0.6 });
  rk(1.05, 0.25, 3.55, 1.05, { sq: 0.6 });
  for (let k = 0; k < 4; k++) rk(2.3, -1.2 - k * 0.85, 4.3 + k * 0.3, rng.range(-0.6, 0.6), { sq: 0.58 });
  rk(2.0, -4.1, 1.1, 0, { sq: 0.65 });
  for (const sz of [-1.45, 1.45]) rk(1.65, -3.9, 0.9, sz, { sq: 0.7 });
  rk(1.75, -3.7, 2.6, 0, { sq: 0.6 });
  for (const zz of [-1.25, -0.75, -0.2, 0.35, 0.9, 1.3]) T.cone(0.15 + rng() * 0.06, 0.45 + rng() * 0.5, 0.3 + rng() * 0.2, 2.85, zz, mulC(COL.stoneL, 0.9), { n: 5, l: L_ROCK, r: [PI, 0, 0] });
  if (B.bio.key === 'frost') {
    for (let zz = -1.4; zz <= 1.41; zz += 0.2) {
      const h = rng.range(0.2, 0.75);
      T.cone(0.045 + 0.03 * rng(), h, 0.62 + rng() * 0.1, 2.9 - h / 2, zz, COL.ice, { n: 5, r: [PI, 0, 0], rough: 0.14, emis: 0.012 });
    }
  }
  T.box(3.8, 0.2, 3.7, -1.9, 3.05, 0, COL.black, { jit: 0 });
  T.box(0.2, 3.4, 3.7, -3.45, 1.5, 0, COL.black, { jit: 0 });
  for (const s of [-1, 1]) T.box(3.8, 3.2, 0.2, -1.9, 1.5, s * 1.82, mulC(COL.stoneD, 0.25), { l: L_ROCK, jit: 0 });
  for (const s of [-1, 1]) {
    T.seg([1.7, 0, s * 2.5], [1.78, 1.6, s * 2.55], 0.055, 0.035, COL.woodD, { l: L_WOOD });
    PROP.skull(T, 1.78, 1.72, s * 2.55, 0.17, s * 0.5 + 1.2);
  }
  const Bn = new Soup(); PROP.bones(Bn, rng, 6); T.merge(Bn, { p: [2.2, 0.02, 2.2], ao: null });
  const Bn2 = new Soup(); PROP.bones(Bn2, rng, 5); T.merge(Bn2, { p: [2.6, 0.02, -2.3], ao: null });
  for (const xx of [-0.35, -0.95, -1.55, -2.2, -2.85]) D.quad([xx, 0, 1.8], [xx, 0, -1.8], [xx, 3.0, -1.8], [xx, 3.0, 1.8], WHITE, L_PLAIN, 1);

  ctx.put(T, ox, zc, { y: y0, ry, ao: null });
  ctx.addExtra(D, ox, y0, zc, ry, MAT.dark, 2);

  const cs = Math.cos(ry), sn = Math.sin(ry);
  const wPt = (lx, lz) => [ox + lx * cs + lz * sn, zc - lx * sn + lz * cs];
  for (const side of [-1, 1]) {
    const p = wPt(0.2, side * 2.45);
    ctx.addCircle(p[0], p[1], 1.45);
    const w = wPt(-1.9, side * 1.95);
    ctx.addCapsule(w[0], w[1], 3.8, 0.6, ry);
  }
  const bk = wPt(-3.3, 0);
  ctx.addCapsule(bk[0], bk[1], 3.8, 0.55, ry + HPI);
  const bm = wPt(-4.0, 0);
  ctx.addCircle(bm[0], bm[1], 1.85);
}

export function buildCathedralAt(B, ctx, poi, rng) {
  const ox = poi.x, y0 = poi.y, oz = poi.z, ry = rng.range(-0.35, 0.35);
  const T = new Soup(), mc = () => mixC(COL.stoneD, COL.stoneL, rng());
  T.box(10.6, 0.32, 12.6, 0, 0.14, 0, COL.stoneD, { l: L_MASON });
  T.box(9.4, 0.24, 11.4, 0, 0.30, 0, COL.stone, { l: L_MASON });
  T.box(6.4, 0.45, 3.2, 0, 0.52, -4.2, mc(), { l: L_MASON });
  T.box(2.6, 0.85, 1.2, 0, 1.05, -4.3, COL.stoneL, { l: L_MASON });
  T.box(2.9, 0.18, 1.45, 0, 1.52, -4.3, COL.stoneD, { l: L_MASON });
  T.box(6.6, 4.4, 0.72, 0, 2.2, -5.8, mc(), { l: L_MASON });
  for (const bx of [-1.8, 0, 1.8]) T.box(0.7, 1.8, 0.78, bx, 2.5, -5.8, COL.black, { jit: 0 });
  const cs = Math.cos(ry), sn = Math.sin(ry);
  const wPt = (lx, lz) => [ox + lx * cs + lz * sn, oz - lx * sn + lz * cs];
  for (const pz of [-2.4, 0.6, 3.6]) {
    for (const sx of [-1, 1]) {
      const lx = sx * 3.1, broken = rng() < 0.45, h = broken ? rng.range(1.6, 2.7) : rng.range(4.2, 5.2);
      T.box(1.1, 0.4, 1.1, lx, 0.55, pz, COL.stoneD, { l: L_MASON });
      T.cyl(0.46, h, lx, 0.7 + h * 0.5, pz, mc(), { n: 8, l: L_MASON });
      T.box(1.05, 0.26, 1.05, lx, 0.7 + h, pz, COL.stoneL, { l: L_MASON });
      if (broken) for (let r = 0; r < 3; r++) T.rock(rng.range(0.2, 0.36), lx + rng.range(-0.7, 0.7), 0.45, pz + rng.range(-0.7, 0.7), mc());
      const wp = wPt(lx, pz);
      ctx.addCircle(wp[0], wp[1], 0.68);
    }
  }
  for (const sx of [-1, 1]) {
    for (const segZ of [-4.2, -0.2, 4.0]) {
      const len = 3.2, h = rng.range(2.2, 3.6), wx = sx * 4.8;
      const W = new Soup();
      PROP.wallRun(W, rng, len, h);
      T.merge(W, { p: [wx, 0.35, segZ], ry: HPI });
      const wp = wPt(wx, segZ);
      ctx.addCapsule(wp[0], wp[1], len, 0.45, ry + HPI);
    }
  }
  const bkp = wPt(0, -5.8);
  ctx.addCapsule(bkp[0], bkp[1], 6.6, 0.55, ry);
  const alt = wPt(0, -4.3);
  ctx.addCapsule(alt[0], alt[1], 2.8, 0.75, ry);
  for (const sx of [-1, 1]) {
    const Bnr = new Soup(); PROP.banner(Bnr, rng, COL.clothR, 3.1); T.merge(Bnr, { p: [sx * 2.4, 0.72, -3.4] });
    const Brz = new Soup(); PROP.brazier(Brz, rng); T.merge(Brz, { p: [sx * 2.1, 0.36, 4.4] });
    const fp = wPt(sx * 2.1, 4.4);
    ctx.addFire(fp[0], y0 + 1.5, fp[1], 0.48);
    ctx.addCircle(fp[0], fp[1], 0.55);
  }
  ctx.put(T, ox, oz, { y: y0, ry, ao: [0, 0.9, 0.7] });
}

export function buildCourtyardAt(B, ctx, poi, rng) {
  const ox = poi.x, y0 = poi.y, oz = poi.z, ry = rng.range(-0.5, 0.5);
  const T = new Soup();
  const cs = Math.cos(ry), sn = Math.sin(ry);
  const wPt = (lx, lz) => [ox + lx * cs + lz * sn, oz - lx * sn + lz * cs];

  T.box(10.0, 0.25, 10.0, 0, 0.1, 0, COL.stoneD, { l: L_MASON });
  const twX = -3.8, twZ = -3.8;
  T.box(2.5, 0.5, 2.5, twX, 0.35, twZ, COL.stoneD, { l: L_MASON });
  T.box(2.1, 4.1, 2.1, twX, 2.3, twZ, COL.stone, { l: L_MASON });
  T.box(2.4, 0.28, 2.4, twX, 4.4, twZ, COL.stoneL, { l: L_MASON });
  const twp = wPt(twX, twZ);
  ctx.addCircle(twp[0], twp[1], 1.45);

  const walls = [
    [1.6, -4.6, 5.2, 0],
    [-1.8, 4.6, 4.6, 0],
    [-4.6, 1.5, 4.8, HPI],
    [4.6, -1.6, 4.8, HPI],
  ];
  for (const [wx, wz, len, a] of walls) {
    const W = new Soup(); PROP.wallRun(W, rng, len, rng.range(2.2, 3.0));
    T.merge(W, { p: [wx, 0.22, wz], ry: a });
    const wp = wPt(wx, wz);
    ctx.addCapsule(wp[0], wp[1], len, 0.48, ry + a);
  }
  const Pal = new Soup(); PROP.palisade(Pal, rng, 3.0); T.merge(Pal, { p: [4.6, 0.22, 3.0], ry: HPI });
  const pp = wPt(4.6, 3.0); ctx.addCapsule(pp[0], pp[1], 3.0, 0.34, ry + HPI);
  PROP.barrel(T, -2.1, 0.22, -2.5, 1.05, rng);
  PROP.barrel(T, -1.55, 0.22, -2.7, 0.95, rng);
  PROP.crate(T, -2.2, 0.22, -1.7, 0.6, rng, 0.3);
  const cp = wPt(-2.0, -2.3); ctx.addCircle(cp[0], cp[1], 0.9);
  const Brz = new Soup(); PROP.brazier(Brz, rng); T.merge(Brz, { p: [0.4, 0.22, -0.4] });
  const fp = wPt(0.4, -0.4);
  ctx.addFire(fp[0], y0 + 1.35, fp[1], 0.52);
  ctx.addCircle(fp[0], fp[1], 0.58);
  for (const [bx, bz, col] of [[2.8, -3.9, COL.clothB], [-2.5, 3.8, COL.clothR]]) {
    const Bnr = new Soup(); PROP.banner(Bnr, rng, col, 2.7); T.merge(Bnr, { p: [bx, 0.22, bz] });
  }
  ctx.put(T, ox, oz, { y: y0, ry, ao: [0, 0.85, 0.65] });
}

export function buildArenaAt(B, ctx, poi, rng) {
  const ox = poi.x, y0 = poi.y, oz = poi.z, T = new Soup();
  const mc = () => mixC(COL.stoneD, COL.stoneL, rng());
  T.cyl(8.8, 0.36, 0, 0.16, 0, COL.stoneD, { n: 16, l: L_MASON });
  T.cyl(7.2, 0.22, 0, 0.38, 0, COL.stone, { n: 16, l: L_MASON });
  T.cyl(5.2, 0.06, 0, 0.49, 0, COL.stoneD, { n: 12, l: L_MASON, emis: 0.025 });
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * TAU;
    T.box(1.15, 0.05, 0.34, Math.cos(a) * 4.2, 0.51, Math.sin(a) * 4.2, COL.ember, { l: L_METAL, emis: 0.22, r: [0, -a + HPI, 0] });
  }
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) / 8 * TAU, px = Math.cos(a) * 8.1, pz = Math.sin(a) * 8.1;
    const tilt = (k % 3 === 1) ? rng.range(-0.14, 0.14) : 0;
    const h = rng.range(3.2, 4.6);
    T.box(1.3, 0.45, 1.3, px, 0.4, pz, COL.stoneD, { l: L_MASON, r: [0, -a, 0] });
    T.box(0.95, h, 0.95, px, 0.5 + h * 0.5, pz, mc(), { l: L_MASON, r: [tilt, -a, 0] });
    T.box(1.18, 0.25, 1.18, px, 0.5 + h, pz, COL.stoneL, { l: L_MASON, r: [tilt, -a, 0] });
    ctx.addCircle(ox + px, oz + pz, 0.85);
  }
  for (let k = 0; k < 4; k++) {
    const a = k * HPI + PI / 4, fx = Math.cos(a) * 6.0, fz = Math.sin(a) * 6.0;
    const Brz = new Soup(); PROP.brazier(Brz, rng); T.merge(Brz, { p: [fx, 0.48, fz] });
    ctx.addFire(ox + fx, y0 + 1.62, oz + fz, 0.55);
    ctx.addCircle(ox + fx, oz + fz, 0.56);
  }
  ctx.put(T, ox, oz, { y: y0, ao: [0, 0.8, 0.65] });
}

export function buildGraveyardAt(B, ctx, poi, rng) {
  const ox = poi.x, y0 = poi.y, oz = poi.z, ry = rng() * TAU;
  const T = new Soup(), cs = Math.cos(ry), sn = Math.sin(ry);
  const wPt = (lx, lz) => [ox + lx * cs + lz * sn, oz - lx * sn + lz * cs];
  T.box(4.2, 0.35, 2.8, 0, 0.18, -3.8, COL.stoneD, { l: L_MASON });
  T.box(3.4, 2.5, 2.1, 0, 1.45, -4.0, COL.stone, { l: L_MASON });
  T.box(3.8, 0.25, 2.4, 0, 2.75, -4.0, COL.stoneL, { l: L_MASON });
  T.box(1.4, 1.9, 0.25, 0, 1.1, -2.9, COL.black, { jit: 0 });
  const cp = wPt(0, -4.0); ctx.addCapsule(cp[0], cp[1], 3.6, 1.25, ry);

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      if (rng() < 0.22) continue;
      const lx = (c - 1.5) * 1.4 + rng.range(-0.15, 0.15), lz = (r - 0.5) * 1.8 + rng.range(-0.15, 0.15);
      const Gv = new Soup(); PROP.grave(Gv, rng);
      T.merge(Gv, { p: [lx, 0, lz], ry: rng.range(-0.2, 0.2) });
      const wp = wPt(lx, lz); ctx.addCircle(wp[0], wp[1], 0.42);
    }
  }
  for (const [lx, lz, a, len] of [[0, 4.4, 0, 4.2], [-3.8, 0, HPI, 6.2], [3.8, 0, HPI, 6.2]]) {
    if (lx === 0) continue;
    const Fn = new Soup(); PROP.fence(Fn, rng, len); T.merge(Fn, { p: [lx, 0, lz], ry: a });
    const wp = wPt(lx, lz); ctx.addCapsule(wp[0], wp[1], len, 0.28, ry + a);
  }
  for (const [tx, tz] of [[-2.6, -2.6], [2.8, 2.2]]) {
    const Tr = new Soup(); PROP.tree(Tr, rng, 3.8); T.merge(Tr, { p: [tx, 0, tz] });
    const wp = wPt(tx, tz); ctx.addCircle(wp[0], wp[1], 0.48);
  }
  ctx.put(T, ox, oz, { y: y0, ry, ao: [0, 0.65, 0.7] });
}

export function buildCrossroadsAt(B, ctx, poi, rng) {
  const ox = poi.x, y0 = poi.y, oz = poi.z, ry = rng() * TAU;
  const T = new Soup(), cs = Math.cos(ry), sn = Math.sin(ry);
  const wPt = (lx, lz) => [ox + lx * cs + lz * sn, oz - lx * sn + lz * cs];

  const Brz = new Soup(); PROP.brazier(Brz, rng); T.merge(Brz, { p: [0, 0, 0] });
  ctx.addFire(ox, y0 + 1.15, oz, 0.46);
  ctx.addCircle(ox, oz, 0.55);

  const sg = new Soup(); PROP.signpost(sg, rng); T.merge(sg, { p: [2.2, 0, -1.8], ry: 0.4 });
  const sp = wPt(2.2, -1.8); ctx.addCircle(sp[0], sp[1], 0.28);

  const c1 = new Soup(); PROP.cart(c1, rng, false); T.merge(c1, { p: [-2.6, 0, 1.4], ry: 0.5 });
  const cp1 = wPt(-2.6, 1.4); ctx.addCapsule(cp1[0], cp1[1], 2.1, 0.65, ry + 0.5);

  const gb = new Soup(); PROP.gibbet(gb, rng); T.merge(gb, { p: [-2.4, 0, -2.4], ry: -0.4 });
  const gp = wPt(-2.4, -2.4); ctx.addCircle(gp[0], gp[1], 0.4);

  PROP.barrel(T, 2.4, 0, 1.8, 1.05, rng); PROP.crate(T, 2.9, 0, 2.1, 0.55, rng, 0.2);
  const bp = wPt(2.6, 1.9); ctx.addCircle(bp[0], bp[1], 0.75);

  ctx.put(T, ox, oz, { y: y0, ry, ao: [0, 0.6, 0.7] });
}

export function buildRuinTowerAt(B, ctx, poi, rng) {
  const ox = poi.x, y0 = poi.y, oz = poi.z, ry = rng() * TAU;
  const T = new Soup(), cs = Math.cos(ry), sn = Math.sin(ry);
  const wPt = (lx, lz) => [ox + lx * cs + lz * sn, oz - lx * sn + lz * cs];

  const Tr = new Soup(); PROP.towerRuin(Tr, rng); T.merge(Tr, { p: [0, 0, 0] });
  ctx.addCircle(ox, oz, 1.85);

  const Wr = new Soup(); PROP.wallRun(Wr, rng, 5.2, 2.6); T.merge(Wr, { p: [0, 0, -3.5], ry: 0.15 });
  const wp = wPt(0, -3.5); ctx.addCapsule(wp[0], wp[1], 5.2, 0.5, ry + 0.15);

  const St = new Soup(); PROP.statue(St, rng); T.merge(St, { p: [2.8, 0, 2.2], ry: -0.6 });
  const sp = wPt(2.8, 2.2); ctx.addCircle(sp[0], sp[1], 0.85);

  ctx.put(T, ox, oz, { y: y0, ry, ao: [0, 0.75, 0.65] });
}

export function buildSanctumAt(B, ctx, poi, rng) {
  const ox = poi.x, y0 = poi.y, oz = poi.z, T = new Soup();
  const mc = () => mixC(COL.stoneD, COL.stoneL, rng());
  T.cyl(5.0, 0.28, 0, 0.14, 0, COL.stoneD, { n: 8, l: L_MASON, r: [0, PI / 8, 0] });
  T.cyl(3.8, 0.18, 0, 0.34, 0, COL.stone, { n: 8, l: L_MASON, r: [0, PI / 8, 0] });
  for (let k = 0; k < 4; k++) {
    const a = k * HPI + PI / 4, px = Math.cos(a) * 4.2, pz = Math.sin(a) * 4.2, h = rng.range(2.6, 3.6);
    T.box(0.82, h, 0.82, px, 0.3 + h * 0.5, pz, mc(), { l: L_MASON, r: [0, -a, 0] });
    T.cone(0.55, 0.7, px, 0.3 + h + 0.35, pz, COL.stoneL, { n: 4, l: L_MASON, r: [0, -a + PI / 4, 0] });
    ctx.addCircle(ox + px, oz + pz, 0.68);
  }
  for (const sx of [-1, 1]) {
    const Brz = new Soup(); PROP.brazier(Brz, rng); T.merge(Brz, { p: [sx * 2.5, 0.42, 0] });
    ctx.addFire(ox + sx * 2.5, y0 + 1.54, oz, 0.46);
    ctx.addCircle(ox + sx * 2.5, oz, 0.52);
  }
  ctx.put(T, ox, oz, { y: y0, ao: [0, 0.75, 0.65] });
}

export function buildCampDepotAt(B, ctx, poi, rng) {
  const ox = poi.x, y0 = poi.y, oz = poi.z, ry = poi.ang || 0, T = new Soup();
  const cs = Math.cos(ry), sn = Math.sin(ry);
  const wPt = (lx, lz) => [ox + lx * cs + lz * sn, oz - lx * sn + lz * cs];
  const yP = 0.25, wd = COL.woodD, wc = () => mulC(COL.wood, 0.7 + 0.3 * rng());
  T.box(7.0, 0.25, 6.0, 0, 0.125, 0, COL.stoneD, { l: L_MASON });
  for (let k = 0; k < 4; k++) T.box(1.64, 0.05, 1.34, -2.46 + k * 1.64, 0.26, 0, mixC(COL.stone, COL.stoneL, rng()), { l: L_MASON });
  const wall = (len, x, z, a) => {
    const W = new Soup();
    W.box(len, 0.9, 0.4, 0, 0.45, 0, mixC(COL.stoneD, COL.stone, rng()), { l: L_MASON });
    for (let k = 0; k < 3; k++) W.box(len, 0.56, 0.3, 0, 1.18 + k * 0.56, 0, wc(), { l: L_WOOD });
    T.merge(W, { p: [x, yP, z], ry: a });
    const wp = wPt(x, z);
    ctx.addCapsule(wp[0], wp[1], len, 0.3, ry + a);
  };
  wall(6.5, 0, -2.8, 0);
  wall(5.6, -3.25, 0, HPI);
  wall(5.6, 3.25, 0, HPI);
  for (const [px, pz] of [[-3.25, -2.8], [3.25, -2.8], [-3.25, 2.8], [3.25, 2.8]]) T.box(0.5, 2.65, 0.5, px, yP + 1.325, pz, wd, { l: L_WOOD });
  for (const rx of [-3.15, -1.05, 1.05, 3.15]) T.box(0.14, 0.14, 7.0, rx, yP + 2.53, 0, wd, { l: L_WOOD });
  for (const rz of [-3.25, 3.25]) T.box(7.7, 0.16, 0.12, 0, yP + 2.52, rz, wd, { l: L_WOOD });
  T.box(7.8, 0.15, 6.8, 0, yP + 2.675, 0, mulC(COL.woodD, 1.1), { l: L_WOOD });
  clothPanel(T, { x0: -2.6, x1: 2.6, yTop: yP + 2.45, len: 0.5, z: 3.33, col: COL.clothT, rng, sway: 0.3, rag: 0.5 });
  T.box(6.2, 0.9, 0.6, 0, yP + 0.45, 2.2, wc(), { l: L_WOOD });
  T.box(6.4, 0.1, 0.78, 0, yP + 0.95, 2.2, COL.woodL, { l: L_WOOD });
  T.box(0.44, 0.26, 0.32, -1.7, yP + 1.13, 2.2, COL.clothT, { l: L_CLOTH, r: [0, 0.2, 0] });
  T.box(0.5, 0.14, 0.36, 0.3, yP + 1.07, 2.25, COL.woodL, { l: L_WOOD });
  T.box(0.3, 0.2, 0.26, 1.3, yP + 1.1, 2.15, COL.boneD, { l: L_BONE, r: [0, -0.3, 0] });
  PROP.crate(T, -2.0, yP, -1.4, 0.7, rng, 0.3);
  PROP.crate(T, -1.9, yP + 0.7, -1.5, 0.5, rng, 0.1);
  PROP.barrel(T, 2.1, yP, -1.6, 1.0, rng);
  PROP.barrel(T, 1.5, yP, -2.1, 0.9, rng);
  PROP.crate(T, 2.6, yP, 0.3, 0.6, rng, -0.4);
  T.ico(0.32, -2.7, yP + 0.22, 0.5, mulC(COL.clothT, 0.9), { sc: [1, 0.72, 0.9], l: L_CLOTH, d: 1 });
  PROP.barrel(T, 4.0, 0, 1.5, 1.0, rng);
  PROP.crate(T, 4.1, 0, 2.4, 0.6, rng, 0.5);
  const ep = wPt(4.05, 1.95); ctx.addCircle(ep[0], ep[1], 0.75);
  const Bn = new Soup(); PROP.banner(Bn, rng, COL.clothT, 2.7); T.merge(Bn, { p: [-4.2, 0, 2.9], ry: PI });
  const bp = wPt(-4.2, 2.9); ctx.addCircle(bp[0], bp[1], 0.18);
  const cp = wPt(0, 2.2); ctx.addCapsule(cp[0], cp[1], 6.2, 0.35, ry);
  ctx.put(T, ox, oz, { y: y0, ry, ao: [0, 0.75, 0.65] });
}

export function buildCampForgeAt(B, ctx, poi, rng) {
  const ox = poi.x, y0 = poi.y, oz = poi.z, ry = poi.ang || 0, T = new Soup();
  const cs = Math.cos(ry), sn = Math.sin(ry);
  const wPt = (lx, lz) => [ox + lx * cs + lz * sn, oz - lx * sn + lz * cs];
  const wd = COL.woodD;
  for (const [px, pz] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) {
    T.box(0.44, 0.2, 0.44, px, 0.1, pz, COL.stoneD, { l: L_MASON });
    T.seg([px, 0.15, pz], [px, 3.0, pz], 0.15, 0.11, wd, { l: L_WOOD, n: 6 });
    const wp = wPt(px, pz);
    ctx.addCircle(wp[0], wp[1], 0.25);
  }
  for (const [a, b] of [[[-2.2, -2.2], [2.2, -2.2]], [[-2.2, 2.2], [2.2, 2.2]], [[-2.2, -2.2], [-2.2, 2.2]], [[2.2, -2.2], [2.2, 2.2]]]) T.seg([a[0], 2.86, a[1]], [b[0], 2.86, b[1]], 0.08, 0.08, wd, { l: L_WOOD, n: 4 });
  T.seg([-2.6, 3.52, 0], [2.6, 3.52, 0], 0.09, 0.09, wd, { l: L_WOOD, n: 4 });
  for (const rfx of [-2.2, 0, 2.2]) {
    T.seg([rfx, 2.9, -2.3], [rfx, 3.44, 0], 0.06, 0.06, wd, { l: L_WOOD, n: 4 });
    T.seg([rfx, 3.44, 0], [rfx, 2.9, 2.3], 0.06, 0.06, wd, { l: L_WOOD, n: 4 });
  }
  for (const s of [-1, 1]) T.box(5.4, 0.1, 2.9, 0, 3.2, s * 1.42, mulC(COL.woodD, 1.15), { l: L_WOOD, r: [s * 0.2, 0, 0] });
  for (let k = 0; k < 7; k++) {
    const a = rng() * TAU, d = rng.range(1.3, 2.0), gx = Math.cos(a) * d, gz = Math.sin(a) * d;
    if (gz > 1.2 && Math.abs(gx) < 1.2) continue;
    T.rock(rng.range(0.1, 0.2), gx, 0.06, gz, mixC(COL.stoneD, COL.stone, rng()));
  }
  for (let k = 0; k < 6; k++) {
    const a = rng() * TAU, d = rng.range(1.2, 2.2);
    T.box(0.1, 0.06, 0.1, Math.cos(a) * d, 0.03, Math.sin(a) * d, mulC(COL.iron, 0.6), { r: [0, rng() * TAU, 0] });
  }
  const tbx = 1.9, tbz = -0.5;
  T.box(0.8, 0.1, 2.2, tbx, 0.95, tbz, COL.wood, { l: L_WOOD });
  T.box(0.7, 0.06, 2.0, tbx, 0.35, tbz, mulC(COL.wood, 0.8), { l: L_WOOD });
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) T.box(0.12, 0.9, 0.12, tbx + dx * 0.3, 0.45, tbz + dz * 0.95, wd, { l: L_WOOD });
  for (const [ix, iz, ic] of [[0.12, -0.6, COL.ironL], [-0.1, -0.45, COL.ironL], [0.05, -0.3, COL.steel], [-0.12, -0.15, COL.bronze], [0.1, 0.3, COL.iron]]) T.box(0.24, 0.09, 0.12, tbx + ix, 1.045, tbz + iz, ic, { l: L_METAL, rough: 0.5, r: [0, rng.range(-0.3, 0.3), 0] });
  T.box(0.3, 0.22, 0.2, tbx + 0.1, 1.11, tbz + 0.75, wd, { l: L_WOOD });
  const tb = wPt(tbx, tbz);
  ctx.addCapsule(tb[0], tb[1], 2.2, 0.42, ry + HPI);
  const fx = -2.0, fz = 1.0;
  T.box(1.1, 0.85, 0.9, fx, 0.425, fz, COL.stoneD, { l: L_MASON });
  T.box(0.5, 0.4, 0.1, fx, 0.45, fz + 0.41, COL.black, { jit: 0 });
  T.box(0.4, 0.26, 0.04, fx, 0.38, fz + 0.42, COL.ember, { emis: 0.35, jit: 0 });
  T.box(0.7, 0.06, 0.5, fx, 0.88, fz, COL.ember, { emis: 0.5, jit: 0 });
  T.cyl(0.55, 0.6, fx, 1.6, fz, COL.iron, { n: 4, l: L_METAL, rt: 0.5, r: [0, PI / 4, 0], rough: 0.7 });
  T.box(0.3, 1.4, 0.3, fx, 2.55, fz, COL.stoneD, { l: L_MASON });
  const ff = wPt(fx, fz);
  ctx.addCircle(ff[0], ff[1], 0.6);
  ctx.addFire(ff[0], y0 + 1.0, ff[1], 0.4);
  PROP.barrel(T, -1.8, 0, -1.7, 1.0, rng);
  T.cyl(0.19, 0.02, -1.8, 0.55, -1.7, COL.crystal, { n: 8, rough: 0.1, jit: 0, emis: 0.03 });
  const qq = wPt(-1.8, -1.7); ctx.addCircle(qq[0], qq[1], 0.34);
  const wx = 0.8, wz = -2.05;
  for (const s of [-1, 1]) T.box(0.1, 1.5, 0.1, wx + s * 0.6, 0.75, wz, wd, { l: L_WOOD });
  for (const y of [1.35, 0.5]) T.box(1.3, 0.08, 0.08, wx, y, wz, COL.wood, { l: L_WOOD });
  for (const [dx, ic] of [[-0.38, COL.ironL], [0.02, COL.bronze]]) {
    T.box(0.05, 1.45, 0.05, wx + dx, 0.72, wz + 0.1, ic, { l: L_METAL, rough: 0.5, r: [-0.16, 0, 0] });
    T.box(0.2, 0.05, 0.06, wx + dx, 1.17, wz + 0.03, COL.iron, { l: L_METAL, r: [-0.16, 0, 0] });
  }
  T.box(0.05, 1.7, 0.05, wx + 0.38, 0.85, wz + 0.12, wd, { l: L_WOOD, r: [-0.16, 0, 0] });
  T.cone(0.05, 0.26, wx + 0.38, 1.82, wz - 0.04, COL.steel, { n: 4, l: L_METAL, rough: 0.5, r: [-0.16, 0, 0] });
  const rk = wPt(wx, wz);
  ctx.addCapsule(rk[0], rk[1], 1.3, 0.3, ry);
  ctx.put(T, ox, oz, { y: y0, ry, ao: [0, 0.75, 0.65] });
}

export function buildCampBoardAt(B, ctx, poi, rng) {
  const ox = poi.x, y0 = poi.y, oz = poi.z, ry = poi.ang || 0, T = new Soup();
  const cs = Math.cos(ry), sn = Math.sin(ry);
  const wPt = (lx, lz) => [ox + lx * cs + lz * sn, oz - lx * sn + lz * cs];
  const wd = COL.woodD;
  for (const px of [-1.6, 1.6]) {
    T.box(0.5, 0.2, 0.5, px, 0.1, 0, COL.stoneD, { l: L_MASON });
    T.box(0.18, 2.8, 0.18, px, 1.4, 0, wd, { l: L_WOOD });
    const wp = wPt(px, 0);
    ctx.addCircle(wp[0], wp[1], 0.22);
  }
  T.box(3.2, 1.8, 0.12, 0, 1.8, 0.05, mulC(COL.wood, 0.85), { l: L_WOOD });
  T.box(3.6, 0.08, 0.5, 0, 2.88, 0.1, wd, { l: L_WOOD, r: [0.25, 0, 0] });
  const slots = [0, 1, 2, 3, 4, 5, 6, 7, 8], nP = rng.int(6, 9);
  for (let k = 8; k > 0; k--) { const j = rng.int(0, k), t = slots[k]; slots[k] = slots[j]; slots[j] = t; }
  for (let k = 0; k < nP; k++) {
    const s = slots[k], px = (s % 3 - 1) * 1.0 + rng.range(-0.12, 0.12), py = 2.3 - Math.floor(s / 3) * 0.48 + rng.range(-0.06, 0.06);
    T.box(0.28 + rng() * 0.12, 0.34 + rng() * 0.1, 0.02, px, py, 0.125, rng() < 0.6 ? COL.bone : COL.boneD, { r: [0, 0, rng.range(-0.14, 0.14)] });
  }
  for (const [bx, bz, col] of [[-2.5, 0.1, COL.clothB], [2.5, 0.1, COL.clothR]]) {
    const Bn = new Soup(); PROP.banner(Bn, rng, col, 2.6); T.merge(Bn, { p: [bx, 0, bz], ry: bx < 0 ? PI : 0 });
  }
  for (const sx of [-1, 1]) {
    T.box(0.9, 0.4, 0.9, sx * 3.9, 0.2, 0.5, COL.stoneD, { l: L_MASON });
    const Brz = new Soup(); PROP.brazier(Brz, rng); T.merge(Brz, { p: [sx * 3.9, 0.4, 0.5] });
    const fp = wPt(sx * 3.9, 0.5);
    ctx.addFire(fp[0], y0 + 1.54, fp[1], 0.46);
    ctx.addCircle(fp[0], fp[1], 0.5);
  }
  const bp = wPt(0, 0.05);
  ctx.addCapsule(bp[0], bp[1], 3.2, 0.3, ry);
  ctx.put(T, ox, oz, { y: y0, ry, ao: [0, 0.75, 0.65] });
}

export function buildCampAltarAt(B, ctx, poi, rng) {
  const ox = poi.x, y0 = poi.y, oz = poi.z, ry = poi.ang || 0, T = new Soup();
  const cs = Math.cos(ry), sn = Math.sin(ry);
  const wPt = (lx, lz) => [ox + lx * cs + lz * sn, oz - lx * sn + lz * cs];
  const rot = (x, z) => wPt(x - ox, z - oz);
  buildSanctumAt(B, Object.assign({}, ctx, {
    put: (S, x, z, o = {}) => ctx.put(S, x, z, Object.assign({}, o, { ry })),
    addCircle: (x, z, r) => { const p = rot(x, z); ctx.addCircle(p[0], p[1], r); },
    addCapsule: (x, z, len, r, a = 0) => { const p = rot(x, z); ctx.addCapsule(p[0], p[1], len, r, ry + a); },
    addFire: (x, y, z, s) => { const p = rot(x, z); ctx.addFire(p[0], y, p[1], s); },
  }), poi, rng);
  T.box(0.8, 0.9, 0.8, 0, 0.88, 0, COL.stone, { l: L_MASON, jit: 0.03 });
  T.box(0.96, 0.1, 0.96, 0, 1.38, 0, COL.stoneL, { l: L_MASON });
  T.box(0.96, 0.1, 0.96, 0, 0.48, 0, COL.stoneL, { l: L_MASON });
  for (let k = 0; k < 4; k++) {
    const a = k * HPI;
    T.box(0.14, 0.36, 0.02, Math.cos(a) * 0.42, 0.92, Math.sin(a) * 0.42, [0.75, 0.6, 1.5], { emis: 0.4, jit: 0, r: [0, -a + HPI, 0] });
  }
  T.add(gOct(), { s: [0.24, 0.46, 0.24], p: [0, 1.9, 0], c: [0.75, 0.6, 1.5], emis: 0.5, jit: 0, rough: 0.25 });
  ctx.put(T, ox, oz, { y: y0, ao: [0, 0.75, 0.65] });
  ctx.addCircle(ox, oz, 0.6);
}

export function buildCampFence(B, ctx, chunk, rng) {
  const R = B.campR, T = new Soup();
  const inC = (x, z) => x >= chunk.xMin && x < chunk.xMax && z >= chunk.zMin && z < chunk.zMax;
  const nS = Math.round(TAU * R / 2.4), nP = Math.round(TAU * R / 0.5), torch = [];
  for (let k = 0; k < nS; k += 8) torch.push(k / nS * TAU);
  for (let k = 0; k < nP; k++) {
    const a = k / nP * TAU, px = Math.cos(a) * R, pz = Math.sin(a) * R;
    if (!inC(px, pz)) continue;
    if (torch.some(t => { const d = Math.abs(a - t); return Math.min(d, TAU - d) * R < 0.4; })) continue;
    const py = ctx.H(px, pz) - 0.05, hh = rng.range(1.4, 1.8), c = mulC(COL.wood, 0.65 + 0.35 * rng());
    T.cyl(0.12, hh, px, py + hh / 2, pz, c, { n: 6, l: L_WOOD, grad: [-hh / 2, 0, 0.6], r: [rng.range(-0.04, 0.04), 0, rng.range(-0.04, 0.04)] });
    T.cone(0.12, 0.3, px, py + hh + 0.15, pz, mulC(c, 1.15), { n: 6, l: L_WOOD });
  }
  for (let k = 0; k < nS; k++) {
    const ax = Math.cos(k / nS * TAU) * R, az = Math.sin(k / nS * TAU) * R, bx = Math.cos((k + 1) / nS * TAU) * R, bz = Math.sin((k + 1) / nS * TAU) * R;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az), both = inC(ax, az) && inC(bx, bz), mid = inC(mx, mz);
    if (k % 8 === 0 && inC(ax, az)) {
      const ty = ctx.H(ax, az) - 0.05;
      T.cyl(0.11, 2.2, ax, ty + 1.1, az, COL.woodD, { n: 6, l: L_WOOD, grad: [-1.1, 0, 0.6] });
      T.cyl(0.16, 0.1, ax, ty + 2.1, az, COL.iron, { n: 6, l: L_METAL });
      T.box(0.14, 0.14, 0.14, ax, ty + 2.2, az, COL.ember, { emis: 0.5, jit: 0 });
      ctx.addFire(ax, ty + 2.1, az, 0.4);
    }
    if (!both && !mid) continue;
    const ay = ctx.H(ax, az), by = ctx.H(bx, bz);
    for (const h of [0.55, 1.25]) T.seg([ax, ay + h, az], [bx, by + h, bz], 0.06, 0.06, COL.woodD, { l: L_WOOD, n: 4 });
    if (mid) ctx.addCapsule(mx, mz, len, 0.3, Math.atan2(-(bz - az), bx - ax));
  }
  ctx.put(T, 0, 0, { y: 0, ao: null });
}

// 深区边界要塞石墙：按区块裁剪渲染高墙垛口与三座城门的火盆石柱
export function buildDeepBorderWall(B, ctx, chunk, rng) {
  const db = B.deepBorder;
  if (!db || !B.wallSegments || !B.wallSegments.length) return;
  const z0 = db.z;
  const halfThick = db.halfThick || 2.0;
  if (chunk.zMax < z0 - halfThick - 3 || chunk.zMin > z0 + halfThick + 3) return;

  const T = new Soup();
  const thick = halfThick * 2;
  for (const seg of B.wallSegments) {
    const sx0 = Math.max(seg.x0, chunk.xMin);
    const sx1 = Math.min(seg.x1, chunk.xMax);
    if (sx1 <= sx0 + 0.05) continue;
    const bays = Math.max(1, Math.round((sx1 - sx0) / 4.0));
    const bw = (sx1 - sx0) / bays;
    for (let k = 0; k < bays; k++) {
      const mx = sx0 + (k + 0.5) * bw;
      const y = ctx.H(mx, z0);
      const wh = rng.range(4.0, 4.8);
      const c = mixC(COL.stoneD, COL.stone, rng() * 0.45);
      // 城墙主体（向下延展 1.4m 贴合坡地）
      T.box(bw + 0.14, wh + 1.4, thick * 0.92, mx, y + (wh - 1.4) * 0.5, z0, c, { l: L_MASON, jit: 0.04 });
      // 墙顶垛口齿
      if ((Math.round(mx) & 1) === 0 || bw > 2.6) {
        T.box(Math.min(1.5, bw * 0.55), 0.75, 0.55, mx, y + wh + 0.35, z0 + halfThick * 0.65, mulC(c, 1.08), { l: L_MASON, jit: 0.03 });
        T.box(Math.min(1.5, bw * 0.55), 0.75, 0.55, mx, y + wh + 0.35, z0 - halfThick * 0.65, mulC(c, 1.08), { l: L_MASON, jit: 0.03 });
      }
      // 墙脚扶壁巨石，防止穿帮
      if (k % 2 === 0) {
        T.rock(0.95, mx, y + 0.35, z0 + halfThick * 0.9, mulC(COL.stoneD, 0.85), { sq: 0.7 });
        T.rock(0.95, mx, y + 0.35, z0 - halfThick * 0.9, mulC(COL.stoneD, 0.85), { sq: 0.7 });
      }
    }
  }

  for (const gate of (db.gates || [])) {
    for (const side of [-1, 1]) {
      const px = gate.x + side * (gate.halfW + 1.05);
      if (px < chunk.xMin || px >= chunk.xMax) continue;
      const py = ctx.H(px, z0);
      // 城门石柱底座、柱身、柱帽
      T.box(2.3, 1.4, thick + 0.6, px, py + 0.3, z0, COL.stoneD, { l: L_MASON, jit: 0.03 });
      T.box(1.9, 4.4, thick + 0.2, px, py + 3.0, z0, mulC(COL.stone, 0.92), { l: L_MASON, jit: 0.03 });
      T.box(2.35, 0.45, thick + 0.65, px, py + 5.3, z0, COL.stoneL, { l: L_MASON });
      // 柱顶铁火盆
      T.cyl(0.55, 0.28, px, py + 5.65, z0, COL.iron, { n: 8, l: L_METAL, rt: 1.3 });
      T.box(0.55, 0.16, 0.55, px, py + 5.82, z0, COL.ember, { emis: 0.65, jit: 0 });
      ctx.addFire(px, py + 5.85, z0, 0.75);
    }
  }
  ctx.put(T, 0, 0, { y: 0, ao: null });
}

export const POI_BUILDERS = {
  keep: buildKeepAt,
  cave: buildCaveAt,
  cathedral: buildCathedralAt,
  courtyard: buildCourtyardAt,
  arena: buildArenaAt,
  graveyard: buildGraveyardAt,
  crossroads: buildCrossroadsAt,
  ruinTower: buildRuinTowerAt,
  sanctum: buildSanctumAt,
  campDepot: buildCampDepotAt,
  campForge: buildCampForgeAt,
  campBoard: buildCampBoardAt,
  campAltar: buildCampAltarAt,
};
