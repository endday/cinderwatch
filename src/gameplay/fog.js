import * as THREE from '../core/three.js';
import { clamp, smooth } from '../core/util.js';
import { BH } from '../world/constants.js';
import { R } from '../render/post.js';
import { G } from './state.js';

export const FOG_N = 128;
export const FOG_CELL = 0.6;
export const FOG_WIN_SPAN = FOG_N * FOG_CELL;
export const FOG_WORLD_N = Math.round((2 * BH) / FOG_CELL);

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
};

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
  FOG.tex.needsUpdate = true;
  if (R.fogInfo) {
    R.fogTex = FOG.tex;
    R.fogInfo.set(FOG.originX, FOG.originZ, 1 / FOG_WIN_SPAN, 14.5);
  }
}

export function revealFogDisc(wx0, wz0, rad, setLive = true, setExp = true) {
  const WN = FOG.worldN, cell = FOG_CELL;
  const cx = (wx0 + BH) / cell;
  const cz = (wz0 + BH) / cell;
  const rc = Math.ceil(rad / cell) + 2;
  const x0 = Math.max(0, Math.floor(cx - rc)), x1 = Math.min(WN - 1, Math.ceil(cx + rc));
  const z0 = Math.max(0, Math.floor(cz - rc)), z1 = Math.min(WN - 1, Math.ceil(cz + rc));
  let expChanged = false;
  for (let iz = z0; iz <= z1; iz++) {
    const wz = (iz + 0.5) * cell - BH;
    const lz = iz - FOG.winZ0;
    const inZ = lz >= 0 && lz < FOG_N;
    for (let ix = x0; ix <= x1; ix++) {
      const wx = (ix + 0.5) * cell - BH;
      const d = Math.hypot(wx - wx0, wz - wz0);
      if (d > rad) continue;
      const v = Math.round(smooth(rad, rad * 0.52, d) * 255);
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
  if (setExp && !setLive) {
    // External call (when not inside updateFog's live pass) marks dirty if live window wasn't rebuilt
  }
  if (FOG.tex && !setLive) FOG.tex.needsUpdate = true;
  return expChanged;
}

export function updateFog(hx, hz, visionR = 14.5) {
  if (!FOG.tex) resetFog();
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

  revealFogDisc(hx, hz, visionR, false, true);
  if (G.portal) revealFogDisc(G.portal.x, G.portal.z, 4.6, false, true);

  for (let lz = 0; lz < N; lz++) {
    const wRow = (FOG.winZ0 + lz) * WN + FOG.winX0;
    let dOff = lz * N * 4;
    for (let lx = 0; lx < N; lx++, dOff += 4) {
      FOG.data[dOff] = FOG.worldExp[wRow + lx];
      FOG.data[dOff + 1] = 0;
    }
  }
  revealFogDisc(hx, hz, visionR, true, false);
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
