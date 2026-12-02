import * as THREE from '../core/three.js';
import { PI, clamp, damp, lerp, smooth } from '../core/util.js';
import { BH } from '../world/constants.js';

export const CAM = {
  yaw: PI / 4,
  elev: 38 * PI / 180,
  dist: 90,
  x: 0, y: 0, z: 0,
  zoom: 1.52,
  targetZoom: 1.52,
  base: 27,
  aspect: 1.6,
};

const _cr = new THREE.Vector3();
const _cu = new THREE.Vector3();
const _cd = new THREE.Vector3();
const _ct = new THREE.Vector3();

export function applyCamera(R, shakeX = 0, shakeY = 0) {
  const cam = R.cam;
  const e = CAM.elev;
  const sy = Math.sin(CAM.yaw);
  const cy = Math.cos(CAM.yaw);
  _cd.set(Math.cos(e) * sy, Math.sin(e), Math.cos(e) * cy);
  _cr.set(cy, 0, -sy);
  _cu.set(-Math.sin(e) * sy, Math.cos(e), -Math.sin(e) * cy);

  const aspect = R.dw / R.dh;
  const base = Math.max(R.viewH, lerp(R.fitTall, R.fitW, smooth(0.62, 1.15, aspect)) / aspect);
  const vh = base / CAM.zoom;
  CAM.base = base;
  CAM.aspect = aspect;
  R.px = vh / R.ih;
  R.viewW = vh * aspect;
  // Keep Hero & combat arena sharp while preserving subtle miniature tilt-shift on far edges
  R.dofScale = 1.65;

  _ct.set(CAM.x, CAM.y, CAM.z)
    .addScaledVector(_cr, shakeX)
    .addScaledVector(_cu, shakeY - R.shiftY);

  // Sub-pixel snapping keeps ordered-dither pixel edges rock-steady while camera follows hero
  const u = _ct.dot(_cr);
  const v = _ct.dot(_cu);
  const us = Math.round(u / R.px) * R.px;
  const vs = Math.round(v / R.px) * R.px;
  R.sub.set((u - us) / R.px, (v - vs) / R.px);
  R.ditherOfs.set(((Math.round(us / R.px) % 8) + 8) % 8, ((Math.round(vs / R.px) % 8) + 8) % 8);
  _ct.addScaledVector(_cr, us - u).addScaledVector(_cu, vs - v);

  cam.left = -vh * aspect / 2;
  cam.right = vh * aspect / 2;
  cam.top = vh / 2;
  cam.bottom = -vh / 2;
  cam.near = 1;
  cam.far = 210;
  cam.position.copy(_ct).addScaledVector(_cd, CAM.dist);
  cam.up.set(0, 1, 0);
  cam.lookAt(_ct);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  R.focusZ = CAM.dist;
  R.dofD = 26 * (_cd.x + _cd.z) - _ct.y * _cd.y;
}

export function updateCamera(dt, ctx = {}) {
  const { phase, hero, B, uiBlocked, isTouch, moveInput, aimWorld, inside } = ctx;
  const away = phase === 'crumble' || phase === 'rise';
  let tx = hero ? hero.x : (B ? B.gate.x : 0);
  let tz = hero ? hero.z : (B ? B.gate.z : 0);
  let ty = hero ? hero.y + 0.4 : (B ? B.keepY + 0.4 : 0.4);
  if (away && phase === 'rise' && B) {
    tx = B.gate.x;
    tz = B.gate.z;
    ty = (B.keepY || 0) - 1.2;
  }
  if (!away && hero) {
    if (!uiBlocked && !hero.skillChoice && !hero.dead) {
      if (isTouch && moveInput) {
        tx += moveInput[0] * 1.35;
        tz += moveInput[1] * 1.35;
      } else if (inside && aimWorld) {
        const dx = clamp(aimWorld.x - hero.x, -8, 8);
        const dz = clamp(aimWorld.z - hero.z, -8, 8);
        tx += dx * 0.08;
        tz += dz * 0.08;
      }
    }
    const panLim = BH - 3;
    tx = clamp(tx, -panLim, panLim);
    tz = clamp(tz, -panLim, panLim);
  }
  const rate = away ? 2.2 : 6.8;
  CAM.x = damp(CAM.x, tx, rate, dt);
  CAM.z = damp(CAM.z, tz, rate, dt);
  CAM.y = damp(CAM.y, ty, 4.0, dt);
  const wantZ = away ? 0.78 : (CAM.targetZoom || 1.52);
  CAM.zoom = damp(CAM.zoom, wantZ, away ? 2.4 : 7.5, dt);
}
