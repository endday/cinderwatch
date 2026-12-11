import * as THREE from '../core/three.js';
import { TAU, clamp, smooth } from '../core/util.js';
import { BH } from '../world/constants.js';
import { R } from '../render/post.js';
import { G } from './state.js';

export const FOG_N = 128;
export const FOG_CELL = 0.6;
export const FOG_WIN_SPAN = FOG_N * FOG_CELL;
export const FOG_WORLD_N = Math.round((2 * BH) / FOG_CELL);

const RAY_N = 240; // 每 1.5° 一条射线，单次重算 < 1ms
const _rayDists = new Float32Array(RAY_N);

export const FOG = {
  N: FOG_N,
  cell: FOG_CELL,
  winSpan: FOG_WIN_SPAN,
  worldN: FOG_WORLD_N,
  data: new Uint8Array(FOG_N * FOG_N * 4),
  worldExp: new Uint8Array(FOG_WORLD_N * FOG_WORLD_N),
  exploredCells: 0,
  tex: null,
  winX0: 0,
  winZ0: 0,
  originX: -FOG_WIN_SPAN * 0.5,
  originZ: -FOG_WIN_SPAN * 0.5,
  version: 0,
  dirty: true,
  _lastHeroCellX: -999999,
  _lastHeroCellZ: -999999,
  _lastVisR: -1,
  _hadPortal: false,
  _rayActive: false,
  _rayToExit: false,
};

// V1.3 5.5 深区黑暗与火把可见半径计算
export function computeHeroVisionR(h, B) {
  if (!h || !B || B.kind === 'camp') return 14.5;
  const zone = B.zoneAt ? B.zoneAt(h.x, h.z) : 'green';
  if (zone !== 'red') return 14.5;
  // 首领竞技场自带祭坛火光
  if (B.mapDef && B.mapDef.arenaCenter) {
    const [ax, az] = B.mapDef.arenaCenter;
    if (Math.hypot(h.x - ax, h.z - az) <= (B.mapDef.arenaLightR || 15)) return 14.5;
  }
  // 站在场景火盆/篝火 7 米内算在火光里
  if (B.flames && B.flames.length) {
    for (let i = 0; i < B.flames.length; i++) {
      const f = B.flames[i];
      if (f && Math.hypot(h.x - f.x, h.z - f.z) <= 7.0) return 14.5;
    }
  }
  // 举火把 13.5 米；摸黑基础 6 米 + 头盔夜行/夜行者兜帽加成
  if ((h.torchT || 0) > 0) return 13.5;
  return Math.min(14.5, 6.0 + ((h.stats && h.stats.darkVision) || 0));
}

export function isHeroInDeepDark(h, B) {
  if (!h || !B || B.kind === 'camp') return false;
  const zone = B.zoneAt ? B.zoneAt(h.x, h.z) : 'green';
  if (zone !== 'red') return false;
  return !isHeroLit(h, B);
}

export function isHeroLit(h, B) {
  if (!h) return false;
  if ((h.torchT || 0) > 0) return true;
  if (B && B.mapDef && B.mapDef.arenaCenter) {
    const [ax, az] = B.mapDef.arenaCenter;
    if (Math.hypot(h.x - ax, h.z - az) <= (B.mapDef.arenaLightR || 15)) return true;
  }
  if (B && B.flames && B.flames.length) {
    for (let i = 0; i < B.flames.length; i++) {
      const f = B.flames[i];
      if (f && Math.hypot(h.x - f.x, h.z - f.z) <= 7.0) return true;
    }
  }
  return false;
}

export function resetFog() {
  if (!FOG.tex) {
    FOG.tex = new THREE.DataTexture(FOG.data, FOG_N, FOG_N, THREE.RGBAFormat);
    FOG.tex.minFilter = THREE.LinearFilter;
    FOG.tex.magFilter = THREE.LinearFilter;
    FOG.tex.wrapS = THREE.ClampToEdgeWrapping;
    FOG.tex.wrapT = THREE.ClampToEdgeWrapping;
    FOG.tex.flipY = false;
  }
  FOG.worldExp.fill(0);
  FOG.exploredCells = 0;
  for (let i = 0; i < FOG_N * FOG_N; i++) {
    const o = i * 4;
    FOG.data[o] = 0;
    FOG.data[o + 1] = 0;
    FOG.data[o + 2] = 0;
    FOG.data[o + 3] = 255;
  }
  FOG.winX0 = 0;
  FOG.winZ0 = 0;
  FOG.originX = -FOG_WIN_SPAN * 0.5;
  FOG.originZ = -FOG_WIN_SPAN * 0.5;
  FOG.dirty = true;
  FOG.version++;
  FOG._lastHeroCellX = -999999;
  FOG._lastHeroCellZ = -999999;
  FOG._lastVisR = -1;
  FOG._hadPortal = false;
  FOG._rayActive = false;
  FOG._rayToExit = false;
  FOG.tex.needsUpdate = true;
  if (R.fogInfo) {
    R.fogTex = FOG.tex;
    R.fogInfo.set(FOG.originX, FOG.originZ, 1 / FOG_WIN_SPAN, 14.5);
  }
}

function buildOcclusionRays(hx, hz, visionR, B) {
  const cast = B && B.kind !== 'camp' && (B.raycastFogOccluder || B.raycastOccluder);
  if (!cast) {
    FOG._rayActive = false;
    FOG._rayToExit = false;
    return;
  }
  FOG._rayToExit = cast === B.raycastFogOccluder;
  for (let i = 0; i < RAY_N; i++) {
    const a = (i / RAY_N) * TAU;
    _rayDists[i] = cast(hx, hz, Math.cos(a), Math.sin(a), visionR);
  }
  FOG._rayActive = true;
}

export function revealFogDisc(wx0, wz0, rad, setLive = true, setExp = true, useRays = false) {
  const WN = FOG.worldN, cell = FOG_CELL;
  const cx = (wx0 + BH) / cell;
  const cz = (wz0 + BH) / cell;
  const rc = Math.ceil(rad / cell) + 2;
  const x0 = Math.max(0, Math.floor(cx - rc)), x1 = Math.min(WN - 1, Math.ceil(cx + rc));
  const z0 = Math.max(0, Math.floor(cz - rc)), z1 = Math.min(WN - 1, Math.ceil(cz + rc));
  const rayCheck = useRays && FOG._rayActive;
  let expChanged = false;
  for (let iz = z0; iz <= z1; iz++) {
    const wz = (iz + 0.5) * cell - BH;
    const lz = iz - FOG.winZ0;
    const inZ = lz >= 0 && lz < FOG_N;
    for (let ix = x0; ix <= x1; ix++) {
      const wx = (ix + 0.5) * cell - BH;
      const dx = wx - wx0, dz = wz - wz0;
      const d = Math.hypot(dx, dz);
      if (d > rad) continue;

      let vNorm = smooth(rad, rad * 0.52, d);
      if (rayCheck && d > 0.35) {
        let ang = Math.atan2(dz, dx);
        if (ang < 0) ang += TAU;
        const fi = (ang / TAU) * RAY_N;
        const i0 = Math.floor(fi) % RAY_N;
        const i1 = (i0 + 1) % RAY_N;
        const frac = fi - Math.floor(fi);
        const maxD = _rayDists[i0] * (1 - frac) + _rayDists[i1] * frac;
        if (maxD < rad - 0.05) {
          const fadeStart = FOG._rayToExit ? (maxD - 0.1) : maxD;
          const fadeSpan = FOG._rayToExit ? 0.4 : 0.6;
          if (d > fadeStart + fadeSpan) continue; // 被障碍物挡住：完全不可见
          if (d > fadeStart) {
            const occFade = 1 - (d - fadeStart) / fadeSpan;
            vNorm = Math.min(vNorm, occFade);
          }
        }
      }

      const v = Math.round(vNorm * 255);
      if (v <= 0) continue;
      if (setExp) {
        const wIdx = iz * WN + ix;
        const prev = FOG.worldExp[wIdx];
        if (v > prev) {
          if (prev <= 20 && v > 20) FOG.exploredCells++;
          FOG.worldExp[wIdx] = v;
          expChanged = true;
        }
      }
      if (inZ) {
        const lx = ix - FOG.winX0;
        if (lx >= 0 && lx < FOG_N) {
          const o = (lz * FOG_N + lx) * 4;
          if (setLive && v > FOG.data[o + 1]) FOG.data[o + 1] = v;
          if (setExp && v > FOG.data[o]) FOG.data[o] = v;
        }
      }
    }
  }
  if (expChanged && !setLive) {
    FOG.version++;
  }
  if (FOG.tex && !setLive) FOG.tex.needsUpdate = true;
  return expChanged;
}

export function updateFog(hx, hz, visionR = 14.5, board = null) {
  if (!FOG.tex) resetFog();
  const B = board || G.B;
  const N = FOG_N, WN = FOG.worldN, cell = FOG_CELL;
  const hWx = Math.round((hx + BH) / cell);
  const hWz = Math.round((hz + BH) / cell);
  const hasPortal = !!G.portal;

  if (
    !FOG.dirty &&
    hWx === FOG._lastHeroCellX &&
    hWz === FOG._lastHeroCellZ &&
    Math.abs(visionR - FOG._lastVisR) < 0.01 &&
    hasPortal === FOG._hadPortal
  ) {
    return false;
  }

  FOG.winX0 = clamp(hWx - (N >> 1), 0, WN - N);
  FOG.winZ0 = clamp(hWz - (N >> 1), 0, WN - N);
  FOG.originX = -BH + FOG.winX0 * cell;
  FOG.originZ = -BH + FOG.winZ0 * cell;

  buildOcclusionRays(hx, hz, visionR, B);
  revealFogDisc(hx, hz, visionR, false, true, true);
  if (G.portal) revealFogDisc(G.portal.x, G.portal.z, 4.6, false, true, false);

  for (let lz = 0; lz < N; lz++) {
    const wRow = (FOG.winZ0 + lz) * WN + FOG.winX0;
    let dOff = lz * N * 4;
    for (let lx = 0; lx < N; lx++, dOff += 4) {
      FOG.data[dOff] = FOG.worldExp[wRow + lx];
      FOG.data[dOff + 1] = 0;
    }
  }
  revealFogDisc(hx, hz, visionR, true, false, true);
  FOG.dirty = false;
  FOG.version++;
  FOG._lastHeroCellX = hWx;
  FOG._lastHeroCellZ = hWz;
  FOG._lastVisR = visionR;
  FOG._hadPortal = hasPortal;
  FOG.tex.needsUpdate = true;
  if (R.fogInfo) {
    R.fogTex = FOG.tex;
    R.fogInfo.set(FOG.originX, FOG.originZ, 1 / FOG_WIN_SPAN, visionR);
  }
  return true;
}

export function fogExpAt(x, z) {
  const WN = FOG.worldN;
  const ix = clamp(Math.floor((x + BH) / FOG_CELL), 0, WN - 1);
  const iz = clamp(Math.floor((z + BH) / FOG_CELL), 0, WN - 1);
  return FOG.worldExp[iz * WN + ix] / 255;
}

export function fogLiveAt(x, z) {
  const ix = Math.floor((x + BH) / FOG_CELL) - FOG.winX0;
  const iz = Math.floor((z + BH) / FOG_CELL) - FOG.winZ0;
  if (ix < 0 || ix >= FOG_N || iz < 0 || iz >= FOG_N) return 0;
  return FOG.data[(iz * FOG_N + ix) * 4 + 1] / 255;
}
