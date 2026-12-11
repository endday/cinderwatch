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
  zoomPulse: 0,
  base: 27,
  aspect: 1.6,
};

const _cr = new THREE.Vector3();
const _cu = new THREE.Vector3();
const _cd = new THREE.Vector3();
const _ct = new THREE.Vector3();

export function pulseCamera(amount = 0.05) {
  CAM.zoomPulse = Math.min(0.14, Math.max(CAM.zoomPulse || 0, amount));
}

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

export function snapCamera(hero, B) {
  let tx = hero ? hero.x : (B ? B.gate.x : 0);
  let tz = hero ? hero.z : (B ? B.gate.z : 0);
  const ty = hero ? hero.y + 0.4 : (B ? B.keepY + 0.4 : 0.4);
  if (hero) {
    const panLim = BH - 3;
    tx = clamp(tx, -panLim, panLim);
    tz = clamp(tz, -panLim, panLim);
  }
  CAM.x = tx;
  CAM.y = ty;
  CAM.z = tz;
  CAM.zoomPulse = 0;
  CAM.zoom = CAM.targetZoom || 1.52;
}

export function updateCamera(dt, ctx = {}) {
  const { phase, hero, uiBlocked, isTouch, moveInput, aimWorld, inside } = ctx;
  if (phase === 'loading' || !hero) return;
  let tx = hero.x;
  let tz = hero.z;
  const ty = hero.y + 0.4;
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
  CAM.x = damp(CAM.x, tx, 6.8, dt);
  CAM.z = damp(CAM.z, tz, 6.8, dt);
  CAM.y = damp(CAM.y, ty, 4.0, dt);
  CAM.zoomPulse = damp(CAM.zoomPulse || 0, 0, 14, dt);
  const wantZ = (CAM.targetZoom || 1.52) + CAM.zoomPulse;
  CAM.zoom = damp(CAM.zoom, wantZ, CAM.zoomPulse > 0.005 ? 18 : 7.5, dt);
}
