import * as THREE from '../core/three.js';
import { PI, TAU, HPI, smooth, easeIn, easeOut, easeInOut, lerp, rr, makeRng, mulC, mixC, C, swapRemove } from '../core/util.js';
import { Soup, gTorus, gDome, gCyl, COL, MAT, L_WOOD, L_METAL, L_CLOTH, L_BONE } from './gfx.js';
import { R } from './post.js';
import { clothPanel } from '../world/props.js';

let RIG_CAPTURE = null;

export class PartBatch {
  constructor(build, cap, o = {}) {
    const S = new Soup(); build(S); const geo = S.build();
    this.cap = cap; this.n = 0;
    const m = this.mesh = new THREE.InstancedMesh(geo, MAT.inst, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.flash = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    this.flash.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aFlash', this.flash);
    m.frustumCulled = false;
    m.castShadow = o.shadow !== false;
    m.receiveShadow = true;
    m.count = 0;
    this.rad = o.rad || 0.1;
    R.scene.add(m);
    PartBatch.all.push(this);
  }
  put(mat, flash = 0, tint = null) {
    if (RIG_CAPTURE) { RIG_CAPTURE(this, mat, tint); return; }
    if (this.n >= this.cap) return;
    const i = this.n++;
    mat.toArray(this.mesh.instanceMatrix.array, i * 16);
    const c = this.mesh.instanceColor.array;
    if (tint) { c[i * 3] = tint[0]; c[i * 3 + 1] = tint[1]; c[i * 3 + 2] = tint[2]; }
    else { c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = 1; }
    this.flash.array[i] = flash;
  }
  end() {
    const m = this.mesh; m.count = this.n; m.visible = this.n > 0;
    if (this.n) {
      for (const a of [m.instanceMatrix, m.instanceColor, this.flash]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.n * a.itemSize);
        a.needsUpdate = true;
      }
    }
  }
}
PartBatch.all = [];

export function beginParts() { for (const b of PartBatch.all) b.n = 0; }
export function endParts() { for (const b of PartBatch.all) b.end(); }

const _rq = new THREE.Quaternion(), _re = new THREE.Euler(), _rv = new THREE.Vector3(), _rs = new THREE.Vector3(), _rm = new THREE.Matrix4();
export const _M = [];
for (let i = 0; i < 28; i++) _M.push(new THREE.Matrix4());

export function xf(out, parent, px, py, pz, rx, ry, rz, sx = 1, sy = 1, sz = 1) {
  _rq.setFromEuler(_re.set(rx, ry, rz, 'XYZ'));
  _rm.compose(_rv.set(px, py, pz), _rq, _rs.set(sx, sy, sz));
  if (parent) out.multiplyMatrices(parent, _rm); else out.copy(_rm);
  return out;
}

export const KIT = {};

export function humanKit(style, cap) {
  const k = {}, limb = cap * 2;
  if (style === 'skel' || style === 'giant') {
    const G = style === 'giant', bone = G ? mulC(COL.bone, 0.82) : COL.bone, bd = G ? mulC(COL.boneD, 0.8) : COL.boneD, o = () => ({ l: L_BONE, jit: 0.05 });
    k.pelvis = new PartBatch(S => {
      S.box(0.27, 0.1, 0.15, 0, 0, 0, bd, o());
      S.box(0.08, 0.13, 0.08, 0, 0.09, -0.01, bone, o());
      if (G) {
        for (const s of [-1, 1]) S.box(0.1, 0.16, 0.17, s * 0.14, -0.02, 0, bone, o());
        clothPanel(S, { x0: -0.13, x1: 0.13, yTop: -0.03, len: 0.3, z: 0.09, col: mulC(COL.clothD, 1.4), rng: makeRng(5), sway: 0, nx: 3, ny: 4 });
      }
    }, cap, { rad: 0.1 });
    k.torso = new PartBatch(S => {
      S.box(0.07, 0.43, 0.07, 0, 0.21, -0.03, bd, o());
      const ribs = G ? [0.1, 0.16, 0.22, 0.28, 0.34] : [0.15, 0.24, 0.33];
      for (const y of ribs) S.box(0.31 - (0.34 - y) * 0.25, G ? 0.04 : 0.055, 0.21, 0, y, 0.01, bone, o());
      S.box(0.39, 0.07, 0.12, 0, 0.43, 0, bone, o());
      S.box(0.06, 0.25, 0.03, 0, 0.25, 0.11, bone, o());
      if (G) {
        for (const s of [-1, 1]) {
          S.cone(0.05, 0.16, s * 0.2, 0.52, 0, bone, { n: 4, l: L_BONE });
          S.cone(0.04, 0.12, s * 0.13, 0.5, -0.04, bd, { n: 4, l: L_BONE });
        }
        for (let v = 0; v < 4; v++) S.box(0.05, 0.03, 0.06, 0, 0.1 + v * 0.09, -0.08, bone, o());
      }
    }, cap, { rad: 0.16 });
    k.head = new PartBatch(S => {
      S.sph(0.15, 0, 0.17, 0, bone, { sc: [1, 0.95, 1.08], l: L_BONE, w: 7, h: 5, smooth: false });
      S.box(0.17, 0.08, 0.14, 0, 0.04, 0.035, bd, o());
      for (const s of [-1, 1]) S.box(0.066, 0.062, 0.05, s * 0.058, 0.185, 0.132, COL.black, { jit: 0 });
      S.box(0.03, 0.04, 0.04, 0, 0.12, 0.152, COL.black, { jit: 0 });
      if (G) {
        for (const s of [-1, 1]) {
          S.seg([s * 0.12, 0.24, 0], [s * 0.27, 0.36, 0.03], 0.05, 0.035, bd, { l: L_BONE, n: 5 });
          S.seg([s * 0.27, 0.36, 0.03], [s * 0.3, 0.52, 0.1], 0.035, 0.008, bone, { l: L_BONE, n: 5 });
        }
        for (let t = -2; t <= 2; t++) S.box(0.022, 0.04, 0.02, t * 0.032, 0.005, 0.1, bone, { jit: 0 });
      }
    }, cap, { rad: 0.15 });
    k.uArm = new PartBatch(S => { S.box(0.062, 0.25, 0.062, 0, -0.125, 0, bone, o()); S.box(0.085, 0.06, 0.085, 0, -0.26, 0, bd, o()); }, limb, { rad: 0.06, shadow: false });
    k.lArm = new PartBatch(S => { S.box(0.052, 0.25, 0.052, 0, -0.125, 0, bone, o()); S.box(0.08, 0.08, 0.08, 0, -0.28, 0, bd, o()); }, limb, { rad: 0.06, shadow: false });
    k.uLeg = new PartBatch(S => { S.box(0.076, 0.27, 0.076, 0, -0.135, 0, bone, o()); S.box(0.09, 0.06, 0.09, 0, -0.28, 0, bd, o()); }, limb, { rad: 0.07, shadow: false });
    k.lLeg = new PartBatch(S => { S.box(0.062, 0.28, 0.062, 0, -0.14, 0, bone, o()); S.box(0.09, 0.05, 0.19, 0, -0.295, 0.05, bd, o()); }, limb, { rad: 0.07, shadow: false });
  } else if (style === 'foot') {
    const mail = COL.steel, cloth = mulC(COL.clothB, 1.75), lea = COL.leather;
    k.pelvis = new PartBatch(S => { S.box(0.28, 0.14, 0.19, 0, 0, 0, mulC(COL.clothD, 1.6), { l: L_CLOTH }); S.box(0.3, 0.05, 0.2, 0, 0.06, 0, lea, {}); }, cap, { rad: 0.12 });
    k.torso = new PartBatch(S => {
      S.box(0.34, 0.4, 0.22, 0, 0.21, 0, cloth, { l: L_CLOTH, jit: 0 });
      S.box(0.12, 0.34, 0.23, 0, 0.2, 0, mulC(cloth, 0.62), { l: L_CLOTH, jit: 0 });
      S.box(0.42, 0.1, 0.25, 0, 0.4, 0, mail, { l: L_METAL, rough: 0.5 });
      S.box(0.16, 0.08, 0.16, 0, 0.45, 0, COL.skin, {});
    }, cap, { rad: 0.17 });
    k.head = new PartBatch(S => {
      S.box(0.19, 0.2, 0.19, 0, 0.12, 0.0, COL.skin, { jit: 0.04 });
      S.box(0.2, 0.08, 0.1, 0, 0.06, -0.06, mulC(COL.leather, 0.7), {});
      S.add(gDome(8, 3), { s: [0.155, 0.13, 0.155], p: [0, 0.19, 0], c: mail, l: L_METAL, rough: 0.42 });
      S.cyl(0.21, 0.03, 0, 0.19, 0, mulC(mail, 0.85), { n: 8, l: L_METAL, rough: 0.42 });
      for (const s of [-1, 1]) S.box(0.03, 0.03, 0.02, s * 0.05, 0.14, 0.098, COL.black, { jit: 0 });
    }, cap, { rad: 0.14 });
    k.uArm = new PartBatch(S => { S.box(0.1, 0.26, 0.1, 0, -0.13, 0, mail, { l: L_METAL, rough: 0.5 }); S.box(0.13, 0.09, 0.13, 0, -0.03, 0, mulC(mail, 1.1), { l: L_METAL, rough: 0.45 }); }, limb, { rad: 0.07, shadow: false });
    k.lArm = new PartBatch(S => { S.box(0.085, 0.24, 0.085, 0, -0.12, 0, lea, {}); S.box(0.09, 0.08, 0.09, 0, -0.27, 0, COL.skin, {}); }, limb, { rad: 0.07, shadow: false });
    k.uLeg = new PartBatch(S => { S.box(0.115, 0.28, 0.115, 0, -0.14, 0, mulC(COL.clothD, 1.5), { l: L_CLOTH }); }, limb, { rad: 0.08, shadow: false });
    k.lLeg = new PartBatch(S => { S.box(0.1, 0.28, 0.1, 0, -0.14, 0, mulC(lea, 0.7), {}); S.box(0.11, 0.06, 0.2, 0, -0.29, 0.045, mulC(lea, 0.6), {}); }, limb, { rad: 0.08, shadow: false });
  } else {
    const sk = COL.ogre, sdk = COL.ogreD;
    k.pelvis = new PartBatch(S => {
      S.ico(0.2, 0, 0, 0, sdk, { sc: [1.15, 0.6, 0.95], d: 1 });
      clothPanel(S, { x0: -0.15, x1: 0.15, yTop: 0.02, len: 0.3, z: 0.17, col: COL.leather, rng: makeRng(3), sway: 0, nx: 3, ny: 4 });
      clothPanel(S, { x0: -0.14, x1: 0.14, yTop: 0.02, len: 0.24, z: -0.17, col: mulC(COL.leather, 0.7), rng: makeRng(4), sway: 0, nx: 3, ny: 3 });
      S.box(0.44, 0.05, 0.36, 0, 0.03, 0, mulC(COL.leather, 0.6), {});
    }, cap, { rad: 0.2 });
    k.torso = new PartBatch(S => {
      S.ico(0.27, 0, 0.17, 0.04, sk, { sc: [1.1, 0.9, 1.05], d: 1 });
      S.ico(0.25, 0, 0.37, -0.01, sk, { sc: [1.2, 0.75, 0.85], d: 1 });
      for (const s of [-1, 1]) S.ico(0.11, s * 0.27, 0.45, 0, sdk, { d: 1 });
      S.sph(0.1, -0.27, 0.5, 0, COL.iron, { l: L_METAL, w: 6, h: 4, smooth: false });
      for (let a = 0; a < 3; a++) S.cone(0.03, 0.1, -0.27 + Math.cos(a * 2.1) * 0.08, 0.6, Math.sin(a * 2.1) * 0.08, COL.ironL, { n: 4, l: L_METAL });
      S.box(0.07, 0.5, 0.03, 0.08, 0.25, 0.29, mulC(COL.leather, 0.7), { r: [0, 0, 0.5] });
    }, cap, { rad: 0.28 });
    k.head = new PartBatch(S => {
      S.ico(0.13, 0, 0.1, 0.02, sk, { sc: [1.05, 0.95, 1.0], d: 1 });
      S.box(0.19, 0.07, 0.13, 0, 0.03, 0.08, sdk, { jit: 0 });
      S.box(0.22, 0.04, 0.08, 0, 0.15, 0.09, sdk, { jit: 0 });
      for (const s of [-1, 1]) {
        S.cone(0.022, 0.09, s * 0.07, 0.08, 0.15, COL.bone, { n: 4, l: L_BONE });
        S.box(0.045, 0.03, 0.03, s * 0.055, 0.125, 0.125, COL.black, { jit: 0 });
        S.box(0.04, 0.09, 0.03, s * 0.15, 0.12, 0, sdk, { r: [0, 0, s * -0.4] });
      }
    }, cap, { rad: 0.13 });
    k.uArm = new PartBatch(S => { S.ico(0.1, 0, -0.12, 0, sk, { sc: [1, 1.5, 1], d: 1 }); }, limb, { rad: 0.1, shadow: false });
    k.lArm = new PartBatch(S => { S.ico(0.09, 0, -0.12, 0, sk, { sc: [1, 1.5, 1], d: 1 }); S.ico(0.085, 0, -0.27, 0, sdk, { d: 1 }); S.box(0.2, 0.06, 0.2, 0, -0.18, 0, COL.leather, {}); }, limb, { rad: 0.1, shadow: false });
    k.uLeg = new PartBatch(S => { S.ico(0.11, 0, -0.1, 0, sk, { sc: [1, 1.35, 1.05], d: 1 }); }, limb, { rad: 0.1, shadow: false });
    k.lLeg = new PartBatch(S => { S.ico(0.095, 0, -0.1, 0, sk, { sc: [1, 1.3, 1], d: 1 }); S.box(0.17, 0.07, 0.26, 0, -0.21, 0.05, sdk, {}); }, limb, { rad: 0.1, shadow: false });
  }
  return k;
}

export function initKits() {
  const iron = COL.iron, rust = mixC(COL.ironL, C(0x7a4a2a), 0.45);
  KIT.skel = humanKit('skel', 96);
  KIT.foot = humanKit('foot', 4);
  KIT.giant = humanKit('giant', 2);
  KIT.ogre = humanKit('ogre', 30);
  for (const k of ['uArm', 'lArm', 'uLeg', 'lLeg']) KIT.giant[k].mesh.castShadow = true;
  const E = KIT.item = {};
  E.sword = new PartBatch(S => { S.box(0.035, 0.13, 0.035, 0, 0, 0, COL.woodD, {}); S.box(0.17, 0.03, 0.05, 0, 0.075, 0, iron, { l: L_METAL }); S.box(0.055, 0.5, 0.018, 0, 0.34, 0, rust, { l: L_METAL, rough: 0.5 }); S.cone(0.03, 0.08, 0, 0.63, 0, rust, { n: 4, l: L_METAL, rough: 0.5, rz: 0.012 }); }, 100, { rad: 0.05, shadow: false });
  E.blade = new PartBatch(S => { S.box(0.04, 0.13, 0.04, 0, 0, 0, COL.leather, {}); S.box(0.2, 0.035, 0.055, 0, 0.075, 0, COL.brass, { l: L_METAL, rough: 0.4 }); S.box(0.06, 0.52, 0.02, 0, 0.35, 0, mulC(COL.steel, 1.15), { l: L_METAL, rough: 0.3 }); S.cone(0.032, 0.09, 0, 0.655, 0, mulC(COL.steel, 1.15), { n: 4, l: L_METAL, rough: 0.3 }); }, 4, { rad: 0.05, shadow: false });
  E.bow = new PartBatch(S => {
    const w = COL.wood, wd = COL.woodD;
    S.seg([0, -0.34, 0.12], [0, -0.14, 0.03], 0.022, 0.028, w, { l: L_WOOD, n: 5 });
    S.seg([0, -0.14, 0.03], [0, 0.14, 0.03], 0.028, 0.028, wd, { l: L_WOOD, n: 5 });
    S.seg([0, 0.14, 0.03], [0, 0.34, 0.12], 0.028, 0.022, w, { l: L_WOOD, n: 5 });
    S.seg([0, -0.34, 0.12], [0, 0.34, 0.12], 0.008, 0.008, COL.bone, { n: 4 });
  }, 8, { rad: 0.08, shadow: false });
  E.torch = new PartBatch(S => { S.box(0.04, 0.42, 0.04, 0, 0.1, 0, COL.woodD, { l: L_WOOD }); S.cyl(0.06, 0.1, 0, 0.34, 0, mulC(COL.black, 3), { n: 6 }); S.cyl(0.05, 0.03, 0, 0.4, 0, COL.ember, { n: 6, emis: 0.5, jit: 0 }); }, 80, { rad: 0.05, shadow: false });
  E.shieldR = new PartBatch(S => {
    S.cyl(0.27, 0.05, 0, 0, 0, COL.woodD, { n: 8, r: [HPI, 0, 0], l: L_WOOD });
    S.add(gTorus(8, 0.13, 4), { s: 0.25, p: [0, 0, 0.01], c: iron, l: L_METAL });
    S.sph(0.075, 0, 0, 0.04, COL.ironL, { l: L_METAL, w: 6, h: 4, smooth: false });
    for (let a = 0; a < 4; a++) S.box(0.03, 0.42, 0.012, 0, 0, 0.03, iron, { l: L_METAL, r: [0, 0, a * PI / 4] });
  }, 60, { rad: 0.2, shadow: false });
  E.shieldH = new PartBatch(S => {
    const sc = mulC(COL.clothB, 1.6);
    S.box(0.36, 0.3, 0.045, 0, 0.08, 0, sc, { l: L_WOOD, jit: 0 });
    S.box(0.26, 0.12, 0.045, 0, -0.12, 0, sc, { l: L_WOOD, jit: 0 });
    S.box(0.14, 0.1, 0.045, 0, -0.22, 0, sc, { l: L_WOOD, jit: 0 });
    S.box(0.07, 0.5, 0.05, 0, -0.02, 0.004, mulC(COL.gold, 0.8), { l: L_METAL, rough: 0.45, jit: 0 });
    S.box(0.36, 0.06, 0.05, 0, 0.1, 0.004, mulC(COL.gold, 0.8), { l: L_METAL, rough: 0.45, jit: 0 });
  }, 4, { rad: 0.2, shadow: false });
  E.helm = new PartBatch(S => {
    S.add(gDome(8, 3), { s: [0.18, 0.175, 0.195], p: [0, 0.16, 0], c: iron, l: L_METAL, rough: 0.5 });
    S.box(0.035, 0.13, 0.03, 0, 0.15, 0.185, COL.ironL, { l: L_METAL });
    for (const s of [-1, 1]) S.box(0.03, 0.14, 0.13, s * 0.165, 0.1, 0.03, iron, { l: L_METAL });
    S.cone(0.03, 0.16, 0, 0.4, 0, COL.ironL, { n: 4, l: L_METAL });
  }, 60, { rad: 0.16, shadow: false });
  E.plate = new PartBatch(S => {
    S.box(0.35, 0.31, 0.25, 0, 0.27, 0, iron, { l: L_METAL, rough: 0.5 });
    S.box(0.2, 0.2, 0.26, 0, 0.29, 0.005, COL.ironL, { l: L_METAL, rough: 0.45 });
    for (const s of [-1, 1]) S.sph(0.1, s * 0.21, 0.44, 0, COL.ironL, { l: L_METAL, w: 6, h: 4, smooth: false, sc: [1, 0.8, 1.1] });
  }, 60, { rad: 0.2, shadow: false });
  E.club = new PartBatch(S => {
    S.seg([0, -0.12, 0], [0, 0.62, 0], 0.045, 0.11, COL.wood, { l: L_WOOD, n: 6 });
    S.cyl(0.12, 0.1, 0, 0.6, 0, iron, { n: 6, l: L_METAL });
    for (let a = 0; a < 6; a++) S.cone(0.03, 0.12, Math.cos(a * 1.05) * 0.13, 0.45 + (a % 2) * 0.14, Math.sin(a * 1.05) * 0.13, COL.ironL, { n: 4, l: L_METAL, r: [Math.sin(a * 1.05) * 1.57, 0, -Math.cos(a * 1.05) * 1.57] });
  }, 10, { rad: 0.1 });
  E.greatsword = new PartBatch(S => {
    const steel = mulC(mixC(COL.steel, C(0x7a4a2a), 0.22), 1.15), dark = mulC(iron, 0.85), fl = mulC(steel, 0.6);
    S.box(0.05, 0.24, 0.05, 0, -0.02, 0, COL.leather, {});
    S.ico(0.055, 0, -0.17, 0, COL.bone, { l: L_BONE, d: 1 });
    S.box(0.36, 0.05, 0.08, 0, 0.12, 0, dark, { l: L_METAL });
    for (const sg of [-1, 1]) S.box(0.05, 0.1, 0.08, sg * 0.17, 0.08, 0, dark, { l: L_METAL });
    S.box(0.12, 0.82, 0.026, 0, 0.555, 0, steel, { l: L_METAL, rough: 0.45 });
    S.box(0.035, 0.7, 0.034, 0, 0.52, 0, fl, { l: L_METAL, rough: 0.5 });
    for (const z of [0.013, -0.013]) {
      const a = [-0.06, 0.965, z], b = [0.06, 0.965, z], c = [0, 1.14, 0];
      if (z > 0) S.tri(a, b, c, steel, L_METAL, 0.45); else S.tri(a, c, b, steel, L_METAL, 0.45);
    }
    for (const [y, sg] of [[0.42, 1], [0.7, -1], [0.86, 1]]) S.box(0.03, 0.05, 0.034, sg * 0.058, y, 0, COL.black, { jit: 0 });
  }, 8, { rad: 0.1 });
  const fur = COL.rat, furD = COL.ratD;
  KIT.rat = {
    body: new PartBatch(S => {
      S.ico(0.2, 0, 0.02, 0, fur, { sc: [0.75, 0.7, 1.45], d: 1 });
      S.ico(0.12, 0, 0.0, 0.3, furD, { sc: [0.8, 0.75, 1.3], d: 1 });
      S.cone(0.045, 0.13, 0, -0.03, 0.47, C(0x8a6a62), { n: 5, r: [HPI, 0, 0] });
      for (const s of [-1, 1]) { S.box(0.07, 0.08, 0.02, s * 0.075, 0.11, 0.24, C(0x7a5a55), { r: [0, s * 0.4, 0] }); S.box(0.025, 0.025, 0.02, s * 0.05, 0.03, 0.4, COL.black, { jit: 0 }); }
    }, 90, { rad: 0.15 }),
    leg: new PartBatch(S => { S.box(0.05, 0.14, 0.05, 0, -0.07, 0, furD, {}); S.box(0.05, 0.03, 0.1, 0, -0.14, 0.03, C(0x8a6a62), {}); }, 360, { rad: 0.05, shadow: false }),
    tail: new PartBatch(S => { S.seg([0, 0, 0], [0, 0, -0.24], 0.028, 0.014, C(0x8a6a62), { n: 4 }); }, 180, { rad: 0.04, shadow: false }),
  };
  KIT.slime = {
    body: new PartBatch(S => {
      S.add(gDome(10, 5), { s: [0.5, 0.46, 0.5], p: [0, 0, 0], c: COL.slime, smooth: true, rough: 0.32, jit: 0, emis: 0.006, c2: [COL.slimeD[0], COL.slimeD[1], COL.slimeD[2], v => smooth(0.3, 0.0, v.y)] });
      S.cyl(0.5, 0.05, 0, 0.0, 0, COL.slimeD, { n: 10, rough: 0.32, rt: 0.96 });
      S.ico(0.17, 0.04, 0.16, -0.02, mulC(COL.slimeD, 0.6), { d: 1, rough: 0.4, sc: [1, 0.8, 1] });
      for (const s of [-1, 1]) S.box(0.07, 0.09, 0.03, s * 0.13, 0.2, 0.42, COL.black, { jit: 0, r: [-0.35, 0, 0] });
    }, 80, { rad: 0.3 }),
  };
  KIT.coin = new PartBatch(S => { S.cyl(0.075, 0.022, 0, 0, 0, COL.gold, { n: 8, l: L_METAL, rough: 0.35, emis: 0.16, jit: 0 }); S.cyl(0.05, 0.026, 0, 0, 0, mulC(COL.gold, 1.3), { n: 8, l: L_METAL, rough: 0.3, emis: 0.2, jit: 0 }); }, 160, { shadow: false, rad: 0.05 });
  KIT.goo = new PartBatch(S => { S.ico(0.08, 0, 0, 0, COL.slime, { d: 1, rough: 0.3, emis: 0.08 }); }, 200, { shadow: false, rad: 0.06 });
  KIT.plank = new PartBatch(S => { S.box(0.12, 0.6, 0.05, 0, 0, 0, COL.wood, { l: L_WOOD }); }, 100, { rad: 0.08 });
}

export const SPEC = {
  skel: { hip: 0.6, pelvisH: 0.12, torsoH: 0.46, shX: 0.21, shY: 0.42, uArm: 0.27, lArm: 0.29, hipX: 0.085, uLeg: 0.29, lLeg: 0.3, stride: 0.62, lean: 0.12, stoop: 0.1, eyeX: 0.058, eyeY: 0.185, eyeZ: 0.15, top: 1.42 },
  foot: { hip: 0.59, pelvisH: 0.1, torsoH: 0.46, shX: 0.23, shY: 0.4, uArm: 0.27, lArm: 0.27, hipX: 0.09, uLeg: 0.29, lLeg: 0.29, stride: 0.55, lean: 0.06, stoop: 0, eyeX: 0, eyeY: 0, eyeZ: 0, top: 1.4 },
  ogre: { hip: 0.43, pelvisH: 0.08, torsoH: 0.5, shX: 0.3, shY: 0.43, uArm: 0.25, lArm: 0.3, hipX: 0.12, uLeg: 0.21, lLeg: 0.21, stride: 0.5, lean: 0.1, stoop: 0.14, eyeX: 0.055, eyeY: 0.125, eyeZ: 0.15, top: 1.2 },
};

export const RIGOUT = { headM: _M[3], handR: new THREE.Vector3(), handL: new THREE.Vector3(), base: new THREE.Vector3(), tip: new THREE.Vector3(), torch: new THREE.Vector3() };

export function rigHuman(kit, sp, e) {
  const s = e.scale || 1, mv = e.mv, ph = e.ph, fl = e.flash || 0, tint = e.tint || null, fz = e.flinch || 0;
  const sw = Math.sin(ph) * sp.stride * mv, cw = Math.cos(ph);
  let twist = Math.sin(ph) * 0.12 * mv, lean = sp.lean * mv + sp.stoop, lunge = 0, dip = 0;
  let shR = 0.25 * sw - 0.15, elR = -0.35, bladeA = 0.55, shL = -0.7 * sw - 0.1, elL = -0.3, rzR = -0.1, rzL = 0.1;
  if (e.shamble) { shR = -1.0 + 0.12 * Math.sin(ph); elR = -0.7; shL = -0.75 + 0.2 * Math.sin(ph + 1); elL = -0.5; bladeA = 0.2; }
  if (e.shield) { shL = -0.55; elL = -1.25; rzL = 0.2; }
  if (e.torch) { shL = -1.25 + 0.06 * Math.sin(ph * 2); elL = -0.5; }
  if (e.heavy) { shR = -0.3 + 0.3 * sw; elR = -0.5; bladeA = 1.9; shL = -0.2 - 0.5 * sw; elL = -0.6; }
  if (e.claw) { shR = -1.25 + 0.45 * sw; elR = -0.55; shL = -1.25 - 0.45 * sw; elL = -0.55; }
  if (e.staff) { shR = -0.75; elR = -0.95; bladeA = 0.12; }
  if (e.cast > 0) { const u = easeInOut(Math.min(1, e.cast * 1.6)); shR = lerp(shR, -2.7, u); elR = lerp(elR, -0.25, u); shL = lerp(shL, -2.3, u); elL = lerp(elL, -0.4, u); }
  const atk = e.atk;
  if (atk >= 0) {
    const t = atk;
    const c = e.atkCharged ? 3 : (e.combo || 1);
    const dir = c === 2 ? -1 : 1;
    const amp = c === 3 ? 1.24 : 1.0;
    const ba0 = c === 2 ? -1.85 : -2.95, ba1 = c === 2 ? 1.45 : 1.75;
    if (t < 0.38) {
      const u = easeInOut(t / 0.38);
      shR = lerp(shR, -3.35, u); elR = lerp(elR, -0.95, u); bladeA = lerp(bladeA, ba0, u);
      twist = lerp(twist, -0.42 * dir * amp, u); lean = lerp(lean, -0.12 * amp, u);
      if (c === 2) rzR = lerp(rzR, 0.45, u);
    } else if (t < 0.52) {
      const u = easeIn((t - 0.38) / 0.14);
      shR = lerp(-3.35, -0.85, u); elR = lerp(-0.95, -0.12, u); bladeA = lerp(ba0, ba1, u);
      twist = lerp(-0.42 * dir * amp, 0.42 * dir * amp, u); lean = lerp(-0.12 * amp, 0.26 * amp, u);
      if (c === 2) rzR = lerp(0.45, -0.35, u);
      lunge = (c === 3 ? 0.19 : 0.14) * u; dip = (c === 3 ? 0.07 : 0.05) * u;
    } else {
      const u = easeOut((t - 0.52) / 0.48);
      shR = lerp(-0.85, shR, u); elR = lerp(-0.12, elR, u); bladeA = lerp(ba1, bladeA, u);
      twist = lerp(0.42 * dir * amp, twist, u); lean = lerp(0.26 * amp, lean, u);
      if (c === 2) rzR = lerp(-0.35, rzR, u);
      lunge = (c === 3 ? 0.19 : 0.14) * (1 - u); dip = (c === 3 ? 0.07 : 0.05) * (1 - u);
    }
  } else if (e.charging) {
    const u = easeOut(Math.min(1, 0.18 + (e.chargeProg || 0) * 0.82));
    if (e.isBow) {
      const trem = e.chargeReady ? Math.sin((e._chargeAnimT || 0) * 34) * 0.02 : 0;
      shR = lerp(shR, -1.48, u) + trem;
      elR = lerp(elR, -0.18, u);
      bladeA = lerp(bladeA, 1.52, u);
      shL = lerp(shL, -1.38, u);
      elL = lerp(elL, -1.22, u);
      twist = lerp(twist, -0.26, u);
      dip += 0.03 * u;
    } else {
      const trem = e.chargeReady ? Math.sin((e._chargeAnimT || 0) * 38) * 0.035 : 0;
      shR = lerp(shR, -2.55, u) + trem;
      elR = lerp(elR, -0.82, u);
      bladeA = lerp(bladeA, -2.25, u);
      rzR = lerp(rzR, -0.22, u) + trem * 0.6;
      twist = lerp(twist, -0.34, u);
      lean = lerp(lean, -0.10, u);
      dip += 0.04 * u;
    }
  }
  if (e.stealth) {
    lean += atk < 0 ? 0.28 : 0.12;
    dip += atk < 0 ? 0.14 : 0.06;
  }
  const bob = -sp.uLeg * (1 - Math.cos(sw)) - dip + (e.heavy ? Math.abs(Math.sin(ph)) * 0.035 * mv : Math.abs(Math.sin(ph)) * 0.02 * mv);
  const rollPitch = e.rollPitch || 0, jumpY = e.jumpY || 0;
  const M0 = xf(_M[0], null, e.x, e.y + jumpY, e.z, rollPitch, e.yaw, 0, s, s, s);
  const M1 = xf(_M[1], M0, 0, sp.hip + bob, lunge - fz * 0.06, lean * 0.4 - fz * 0.18, twist * 0.5, e.shamble ? Math.sin(ph) * 0.05 * mv : 0);
  kit.pelvis.put(M1, fl, tint);
  const M2 = xf(_M[2], M1, 0, sp.pelvisH, 0, lean * 0.6 - fz * 0.4, twist, 0);
  kit.torso.put(M2, fl, tint);
  const M3 = xf(_M[3], M2, 0, sp.torsoH, 0, -lean * 0.6 - fz * 0.35 + (e.shamble ? Math.sin(ph * 2) * 0.05 : 0), -twist * 0.8, e.shamble ? Math.sin(ph) * 0.1 * mv : 0);
  kit.head.put(M3, fl, tint);
  const M4 = xf(_M[4], M2, sp.shX, sp.shY, 0, shL + fz * 0.5, 0, rzL + fz * 0.3), M5 = xf(_M[5], M4, 0, -sp.uArm, 0, elL, 0, 0);
  kit.uArm.put(M4, fl, tint); kit.lArm.put(M5, fl, tint);
  const M6 = xf(_M[6], M2, -sp.shX, sp.shY, 0, shR + fz * 0.4, 0, rzR - fz * 0.3), M7 = xf(_M[7], M6, 0, -sp.uArm, 0, elR, 0, 0);
  kit.uArm.put(M6, fl, tint); kit.lArm.put(M7, fl, tint);
  RIGOUT.handR.set(0, -sp.lArm, 0).applyMatrix4(M7);
  RIGOUT.handL.set(0, -sp.lArm, 0).applyMatrix4(M5);
  const I = KIT.item, psiR = shR + elR + fz * 0.4, psiL = shL + elL + fz * 0.5;
  if (e.weapon) {
    const M8 = xf(_M[8], M7, 0, -sp.lArm, 0, bladeA - psiR, 0, 0, e.wScale || 1, e.wScale || 1, e.wScale || 1);
    const wFl = Math.max(fl, e.weaponFlash || 0);
    e.weapon.put(M8, wFl, e.weaponGlowTint || e.weaponTint || null);
    const bl = e.weaponBaseLocal || [0, 0.08, 0];
    const tl = e.weaponTipLocal || [0, 0.6, 0];
    RIGOUT.base.set(bl[0], bl[1], bl[2]).applyMatrix4(M8);
    RIGOUT.tip.set(tl[0], tl[1], tl[2]).applyMatrix4(M8);
  }
  if (e.shield) { const M9 = xf(_M[9], M5, 0.04, -sp.lArm * 0.6, 0.06, -psiL + 0.05, 0.25, 0); e.shield.put(M9, fl, e.shieldTint || null); }
  if (e.torch) { const M9 = xf(_M[9], M5, 0, -sp.lArm, 0, 0.25 - psiL, 0, 0); I.torch.put(M9, 0, null); RIGOUT.torch.set(0, 0.46, 0).applyMatrix4(M9); }
  if (e.helm) I.helm.put(M3, fl, e.helmTint || null);
  if (e.plate) I.plate.put(M2, fl, e.plateTint || null);
  if (e.hood) I.hood.put(M3, fl, e.helmTint || null);
  if (e.robe) I.robe.put(M2, fl, e.plateTint || null);
  if (e.keg) I.keg.put(M2, fl, null);
  if (e.wraps) { I.wraps.put(M2, fl, null); I.wrapHead.put(M3, fl, null); }
  if (e.crown) I.crown.put(M3, fl, e.helmTint || null);
  const kL = Math.max(0, cw) * 1.0 * mv, kR = Math.max(0, -cw) * 1.0 * mv;
  const M10 = xf(_M[10], M1, sp.hipX, 0, 0, -sw - kL * 0.25, 0, 0), M11 = xf(_M[11], M10, 0, -sp.uLeg, 0, kL, 0, 0);
  const M12 = xf(_M[12], M1, -sp.hipX, 0, 0, sw - kR * 0.25, 0, 0), M13 = xf(_M[13], M12, 0, -sp.uLeg, 0, kR, 0, 0);
  kit.uLeg.put(M10, fl, tint); kit.lLeg.put(M11, fl, tint); kit.uLeg.put(M12, fl, tint); kit.lLeg.put(M13, fl, tint);
  return M3;
}

export function rigRat(e) {
  const K = KIT.rat, ph = e.ph, s = e.scale || 1, fl = e.flash || 0, mv = e.mv;
  const M0 = xf(_M[0], null, e.x, e.y + (0.2 + Math.abs(Math.sin(ph * 2)) * 0.035 * mv) * s, e.z, Math.sin(ph * 2) * 0.07 * mv - (e.flinch || 0) * 0.5, e.yaw, 0, s, s, s);
  K.body.put(M0, fl, e.tint);
  for (let i = 0; i < 4; i++) {
    const fr = i < 2, sd = (i & 1) ? -1 : 1, a = Math.sin(ph * 2 + (fr === (sd > 0) ? 0 : PI)) * 0.9 * mv;
    K.leg.put(xf(_M[4 + i], M0, sd * 0.12, -0.04, fr ? 0.16 : -0.16, a, 0, sd * 0.15), fl, e.tint);
  }
  const T1 = xf(_M[8], M0, 0, 0.03, -0.26, 0.25, Math.sin(ph + 1) * 0.4, 0);
  K.tail.put(T1, fl, e.tint);
  K.tail.put(xf(_M[9], T1, 0, 0, -0.24, -0.2, Math.sin(ph + 2.2) * 0.6, 0, 0.8, 0.8, 1), fl, e.tint);
  return M0;
}

export function rigSlime(e) {
  const s = e.scale || 1, h = e.hop || 0, fl = e.flash || 0;
  let sy = 1, y = 0;
  if (h < 0.22) sy = 1 - 0.3 * easeOut(h / 0.22);
  else if (h < 0.6) { const u = (h - 0.22) / 0.38; sy = 0.7 + 0.62 * Math.sin(Math.min(1, u * 1.6) * HPI) - 0.12 * u; y = Math.sin(u * PI) * 0.34; }
  else if (h < 0.76) { const u = (h - 0.6) / 0.16; sy = 1.2 - 0.5 * Math.sin(u * PI) - 0.2 * u; }
  else sy = 1 + 0.04 * Math.sin((h - 0.76) / 0.24 * TAU);
  sy *= 1 - (e.flinch || 0) * 0.25;
  const sx = 1 / Math.sqrt(Math.max(0.4, sy));
  const M0 = xf(_M[0], null, e.x, e.y + y * s, e.z, 0, e.yaw, 0, s * sx, s * sy, s * sx);
  KIT.slime.body.put(M0, fl, e.tint);
  return M0;
}

export const DEB = [];
const _dq = new THREE.Quaternion(), _ds = new THREE.Vector3(), _dm = new THREE.Matrix4();

export function addDebris(batch, mat, tint, vx, vy, vz, spin, life, o = {}) {
  if (!batch || DEB.length > 520) return null;
  const d = {
    batch, p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(),
    vx, vy, vz, w: new THREE.Vector3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize(),
    ws: spin, life, max: life, tint: tint ? tint.slice() : null, rad: o.rad || batch.rad,
    rest: false, coin: o.coin || 0, bounce: o.bounce === undefined ? 0.32 : o.bounce,
    flash: o.flash || 0, goo: o.goo || 0, hold: o.hold || 0,
  };
  mat.decompose(d.p, d.q, d.s);
  d.rad *= Math.max(d.s.x, d.s.y);
  DEB.push(d);
  return d;
}

export function shatter(rigFn, e, impulse, o = {}) {
  const ix = impulse[0], iy = impulse[1], iz = impulse[2], spread = o.spread === undefined ? 1.6 : o.spread;
  RIG_CAPTURE = (batch, mat, tint) => {
    addDebris(batch, mat, tint, ix + rr(-spread, spread), iy + rr(0.4, 2.2) * (o.up || 1), iz + rr(-spread, spread), rr(3, 11), rr(3.2, 5.5) * (o.life || 1), { hold: o.hold ? rr(0, o.hold) : 0 });
  };
  try { rigFn(e); } finally { RIG_CAPTURE = null; }
}

export function updateDebris(dt, groundAt, onCoin) {
  for (let i = DEB.length - 1; i >= 0; i--) {
    const d = DEB[i];
    d.life -= dt;
    if (d.life <= 0) { swapRemove(DEB, i); continue; }
    if (d.hold > 0) { d.hold -= dt; }
    else if (!d.rest) {
      d.vy -= 13 * dt; d.p.x += d.vx * dt; d.p.y += d.vy * dt; d.p.z += d.vz * dt;
      _dq.setFromAxisAngle(d.w, d.ws * dt);
      d.q.premultiply(_dq);
      const gy = groundAt(d.p.x, d.p.z) + d.rad;
      if (d.p.y < gy) {
        d.p.y = gy;
        if (d.goo) { d.life = 0; continue; }
        if (Math.abs(d.vy) < 1.2) { d.rest = true; d.vy = 0; } else { d.vy = -d.vy * d.bounce; }
        d.vx *= 0.55; d.vz *= 0.55; d.ws *= 0.5;
      }
    } else if (d.life < 0.9 && !d.coin) { d.p.y -= dt * 0.22; }
    if (d.coin && d.max - d.life > d.coin) { onCoin(d); swapRemove(DEB, i); continue; }
    let sc = 1;
    if (!d.coin && d.life < 0.5) sc = Math.max(0.01, d.life / 0.5);
    _dm.compose(d.p, d.q, _ds.copy(d.s).multiplyScalar(sc));
    d.batch.put(_dm, d.flash, d.tint);
  }
}

export function clearDebris() { DEB.length = 0; }
