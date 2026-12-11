import * as THREE from '../core/three.js';
import { PI, TAU, HPI, clamp, rnd, rr, swapRemove } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { RARITY, SHRINE_TYPES } from '../data/items.js';
import { RIFT_KEY } from '../data/camp.js';
import { BH } from '../world/constants.js';
import { gOct, COL, L_WOOD, L_METAL, L_MASON } from '../render/gfx.js';
import { pulseCamera } from '../render/camera.js';
import { FX, lightFlash, fxPart, fxSparks, fxEmbers, fxTimed } from '../render/fx.js';
import { KIT, PartBatch } from '../render/rig.js';
import { G } from './state.js';
import { fogExpAt } from './fog.js';
import { addFloater } from './combat-text.js';

export function initArpgKits() {
  KIT.lootChest = new PartBatch(S => {
    S.box(0.32, 0.22, 0.22, 0, 0.11, 0, COL.wood, { l: L_WOOD });
    S.box(0.34, 0.06, 0.24, 0, 0.22, 0, COL.gold, { l: L_METAL, rough: 0.35, emis: 0.18 });
    S.box(0.08, 0.12, 0.25, 0, 0.14, 0, COL.gold, { l: L_METAL, rough: 0.3, emis: 0.22 });
  }, 48, { rad: 0.18, shadow: false });

  KIT.lootGem = new PartBatch(S => {
    S.add(gOct(), { s: [0.16, 0.26, 0.16], p: [0, 0.24, 0], c: [1, 1, 1], rough: 0.2, emis: 0.42, jit: 0 });
  }, 64, { rad: 0.15, shadow: false });

  KIT.orb = new PartBatch(S => {
    S.sph(0.18, 0, 0.22, 0, [1.0, 0.16, 0.14], { w: 7, h: 5, rough: 0.2, emis: 0.55, jit: 0 });
  }, 48, { rad: 0.15, shadow: false });

  KIT.smashChest = new PartBatch(S => {
    S.box(0.76, 0.46, 0.52, 0, 0.23, 0, COL.woodD, { l: L_WOOD });
    S.box(0.80, 0.10, 0.56, 0, 0.46, 0, COL.wood, { l: L_WOOD });
    S.box(0.12, 0.32, 0.58, 0, 0.28, 0, COL.gold, { l: L_METAL, rough: 0.32, emis: 0.2 });
    S.box(0.82, 0.08, 0.08, 0, 0.32, 0.26, COL.ironL, { l: L_METAL });
    S.box(0.82, 0.08, 0.08, 0, 0.32, -0.26, COL.ironL, { l: L_METAL });
  }, 64, { rad: 0.42 });

  KIT.shrine = new PartBatch(S => {
    S.cyl(0.68, 0.24, 0, 0.12, 0, COL.stoneD, { n: 8, l: L_MASON });
    S.box(0.46, 1.35, 0.46, 0, 0.85, 0, COL.stone, { l: L_MASON });
    S.cone(0.36, 0.45, 0, 1.72, 0, COL.stoneL, { n: 4, l: L_MASON, r: [0, PI / 4, 0] });
    S.add(gOct(), { s: [0.22, 0.38, 0.22], p: [0, 2.25, 0], c: [1, 1, 1], rough: 0.15, emis: 0.55, jit: 0 });
  }, 8, { rad: 0.5 });

  KIT.forgeAnvil = new PartBatch(S => {
    S.cyl(0.85, 0.22, 0, 0.11, 0, COL.stoneD, { n: 8, l: L_MASON });
    S.box(0.42, 0.42, 0.38, 0, 0.42, 0, COL.woodD, { l: L_WOOD });
    S.box(0.62, 0.22, 0.32, 0, 0.72, 0, COL.iron, { l: L_METAL, rough: 0.45 });
    S.cone(0.16, 0.34, 0.36, 0.74, 0, COL.ironL, { n: 5, l: L_METAL, r: [0, 0, -HPI] });
    S.cyl(0.32, 0.06, -0.55, 0.24, 0.18, COL.ember, { n: 7, emis: 0.65, jit: 0 });
  }, 4, { rad: 0.65 });
}

export function spawnLoot(x, y, z, item, opts = {}) {
  const quiet = !!(opts && opts.quiet);
  const ang = rnd() * TAU;
  const spd = quiet ? rr(0.6, 1.4) : rr(1.2, 2.8);
  const drop = {
    item,
    x, y: y + 0.4, z,
    vx: Math.cos(ang) * spd, vy: quiet ? rr(2.2, 3.4) : rr(4.2, 6.2), vz: Math.sin(ang) * spd,
    rest: false, age: 0, spin: rnd() * TAU,
    alive: true,
    lI: item.rarity === 'legendary' ? 42 : item.rarity === 'set' ? 28 : item.rarity === 'rare' ? 24 : 0,
    lCol: RARITY[item.rarity].hex,
    lx: x, ly: y + 1.0, lz: z, lseed: rnd() * 9,
  };
  G.loot.push(drop);
  if (quiet) return drop;
  if (item.questItem) {
    BUS.emit('sfx', { name: 'legendaryDrop', x, z, gain: 1.0, p: 0.7 });
    lightFlash(x, y + 1.6, z, 0xff6b2b, 420, 0.85, 22);
    fxTimed(4, x, y + 0.12, z, 5.2, 5.2, 3.0, 1.3, 0.4, 0.95, 0.55, { ground: true, grow: 1.5 });
    fxTimed(5, x, y + 0.9, z, 3.2, 3.2, 3.2, 1.6, 0.5, 1.0, 0.45);
    fxEmbers(x, y + 0.45, z, 32, 0.7, 1.0, 0.35, 0.12);
    pulseCamera(0.07);
    if (!G.slowmo) G.slowmo = 0.25;
    BUS.emit('ui:banner', { title: '◆ 首领核心 · 必须活着带出！', dur: 3.0, danger: true });
    BUS.emit('ui:lootFlash', { color: '#ff7043', dur: 0.9 });
  } else if (item.rarity === 'legendary') {
    BUS.emit('sfx', { name: 'legendaryDrop', x, z, gain: 0.95, p: 0.8 });
    lightFlash(x, y + 1.5, z, 0xff8a30, 380, 0.75, 19);
    fxTimed(4, x, y + 0.12, z, 4.6, 4.6, 2.8, 1.6, 0.45, 0.9, 0.48, { ground: true, grow: 1.4 });
    fxTimed(5, x, y + 0.85, z, 2.6, 2.6, 3.0, 1.8, 0.5, 0.95, 0.4);
    fxEmbers(x, y + 0.4, z, 28, 0.6, 1.0, 0.45, 0.12);
    pulseCamera(0.06);
    if (!G.slowmo) G.slowmo = 0.22;
    BUS.emit('ui:banner', { title: '★ 暗金掉落 · ' + item.name, dur: 2.6, danger: false });
    BUS.emit('ui:lootFlash', { color: '#ff9f43', dur: 0.8 });
  } else if (item.rarity === 'set') {
    BUS.emit('sfx', { name: 'setDrop', x, z, gain: 0.9, p: 0.85 });
    lightFlash(x, y + 1.3, z, 0x4ef29a, 300, 0.6, 15);
    fxTimed(4, x, y + 0.12, z, 3.8, 3.8, 0.45, 2.5, 1.35, 0.85, 0.45, { ground: true, grow: 1.35 });
    fxSparks(x, y + 0.35, z, 16, 4.2, 0.6, 2.6, 1.15, { size: 0.065 });
    BUS.emit('ui:banner', { title: '✦ 套装掉落 · ' + item.name, dur: 2.3, danger: false });
    BUS.emit('ui:lootFlash', { color: '#5cf0a0', dur: 0.65 });
  } else if (item.slot === 'junk' && item.junk === RIFT_KEY.id) {
    BUS.emit('sfx', { name: 'setDrop', x, z, gain: 0.72, p: 0.9 });
    fxSparks(x, y + 0.35, z, 12, 3.8, 0.6, 2.3, 2.8, { size: 0.06 });
    addFloater(x, y + 1.1, z, '裂隙钥匙!', '#6ee7ff', 1.15);
  } else if (item.rarity === 'rare') {
    BUS.emit('sfx', { name: 'coin', x, z, gain: 0.85, p: 0.9 });
    fxSparks(x, y + 0.3, z, 10, 3.5, 2.6, 2.0, 0.5, { size: 0.06 });
  }
  return drop;
}

export function spawnHealthOrb(x, y, z, healFrac = 0.22) {
  const ang = rnd() * TAU;
  G.orbs.push({
    x, y: y + 0.3, z,
    vx: Math.cos(ang) * rr(1.0, 2.2), vy: rr(3.5, 5.2), vz: Math.sin(ang) * rr(1.0, 2.2),
    healFrac, age: 0, rest: false,
  });
}

export function activateShrine(sh) {
  const h = G.hero;
  if (!h || !sh || sh.used) return;
  sh.used = true;
  sh.alive = false;
  sh.lI = 0;
  const def = SHRINE_TYPES[sh.kind];
  BUS.emit('sfx', { name: 'horn', x: sh.x, z: sh.z, gain: 0.85, p: 0.3 });
  lightFlash(sh.x, sh.y + 1.8, sh.z, def.hex, 450, 0.65, 20);
  fxTimed(4, sh.x, sh.y + 0.1, sh.z, 5.2, 5.2, def.rgb[0], def.rgb[1], def.rgb[2], 0.9, 0.55, { ground: true });
  if (sh.kind === 'frenzy') h.buffs.frenzy = 18;
  else if (sh.kind === 'shield') { h.buffs.shield = 12; h.invuln = Math.max(h.invuln, 12); }
  else if (sh.kind === 'conduit') h.buffs.conduit = 14;
  else if (sh.kind === 'well') {
    h.hp = h.maxHp;
    h.mana = h.maxMana;
    h.potions = h.maxPotions;
  }
  addFloater(h.x, h.y + 2.0, h.z, def.name + ' · ' + def.desc, '#ffe280', 1.25);
}

const _lm = new THREE.Matrix4(), _lq = new THREE.Quaternion(), _lv = new THREE.Vector3(), _ls = new THREE.Vector3();
const _lyAxis = new THREE.Vector3(0, 1, 0);

export function updateAndDrawLoot(dt) {
  const B = G.B, h = G.hero;
  for (let i = G.loot.length - 1; i >= 0; i--) {
    const d = G.loot[i];
    d.age += dt;
    if (!d.rest) {
      d.vy -= 14 * dt;
      d.x = clamp(d.x + d.vx * dt, -BH + 1.6, BH - 1.6);
      d.z = clamp(d.z + d.vz * dt, -BH + 1.6, BH - 1.6);
      d.y += d.vy * dt;
      const gy = B.heightAt(d.x, d.z) + 0.04;
      if (d.y < gy) {
        d.y = gy;
        if (Math.abs(d.vy) < 1.3) { d.rest = true; d.vy = 0; }
        else { d.vy = -d.vy * 0.38; d.vx *= 0.55; d.vz *= 0.55; }
      }
    }
    d.lx = d.x; d.ly = d.y + 1.1; d.lz = d.z;
    if (fogExpAt(d.x, d.z) < 0.14) continue;

    const rar = RARITY[d.item.rarity];
    const bob = Math.sin(G.t * 3.4 + d.spin) * 0.08;
    _lq.setFromAxisAngle(_lyAxis, G.t * 2.0 + d.spin);
    _lm.compose(_lv.set(d.x, d.y + 0.14 + bob, d.z), _lq, _ls.set(1.1, 1.1, 1.1));
    if (d.item.rarity === 'legendary' || d.item.rarity === 'rare' || d.item.rarity === 'set') {
      KIT.lootChest.put(_lm, 0.25 + 0.2 * Math.sin(G.t * 6 + d.spin), rar.tint);
    } else {
      KIT.lootGem.put(_lm, 0.2, rar.tint);
    }

    const c = rar.rgb;
    const pulse = 0.78 + 0.22 * Math.sin(G.t * 5 + d.spin);
    FX.segs.push(
      d.x, d.y + 0.08, d.z, rar.beamW * pulse,
      d.x, d.y + rar.beamH, d.z, rar.beamW * 0.18,
      c[0], c[1], c[2], d.item.rarity === 'common' ? 0.38 : 0.82
    );
    FX.add.push(d.x, d.y + 0.07, d.z, 1.35 + 0.2 * pulse, 1.35 + 0.2 * pulse, 0, 0, c[0] * 0.7, c[1] * 0.7, c[2] * 0.7, 0.45 * pulse, 4, 0, 0.45, 1);
    if (d.item.rarity === 'legendary' && rnd() < dt * 7) {
      fxPart(d.x + rr(-0.25, 0.25), d.y + 0.15, d.z + rr(-0.25, 0.25), rr(-0.1, 0.1), rr(1.2, 2.4), rr(-0.1, 0.1), rr(0.6, 1.1), 0.055, c[0] * 1.2, c[1] * 1.1, c[2], { drag: 0.2 });
    }
  }

  for (let i = G.orbs.length - 1; i >= 0; i--) {
    const o = G.orbs[i];
    o.age += dt;
    if (!o.rest) {
      o.vy -= 13 * dt;
      o.x = clamp(o.x + o.vx * dt, -BH + 1.5, BH - 1.5);
      o.z = clamp(o.z + o.vz * dt, -BH + 1.5, BH - 1.5);
      o.y += o.vy * dt;
      const gy = B.heightAt(o.x, o.z) + 0.05;
      if (o.y < gy) {
        o.y = gy;
        if (Math.abs(o.vy) < 1.1) { o.rest = true; o.vy = 0; }
        else { o.vy = -o.vy * 0.4; o.vx *= 0.5; o.vz *= 0.5; }
      }
    }
    if (h && !h.dead && o.age > 0.28) {
      const dx = h.x - o.x, dz = h.z - o.z, dist = Math.hypot(dx, dz);
      if (dist < 3.6 && h.hp < h.maxHp) {
        const pull = 7.8 * dt / Math.max(0.25, dist);
        o.x += dx * pull; o.z += dz * pull;
        o.y = B.heightAt(o.x, o.z) + 0.12;
      }
      if (dist < 0.85 && h.hp < h.maxHp) {
        const heal = Math.round(h.maxHp * o.healFrac);
        h.hp = Math.min(h.maxHp, h.hp + heal);
        BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.5, p: 0.2 });
        fxTimed(4, h.x, h.y + 0.1, h.z, 2.4, 2.4, 0.4, 2.2, 0.7, 0.75, 0.35, { ground: true });
        addFloater(h.x, h.y + 1.6, h.z, '+' + heal, '#7ef28e', 1.0);
        swapRemove(G.orbs, i);
        continue;
      }
    }
    if (fogExpAt(o.x, o.z) < 0.14) continue;
    const bob = Math.sin(G.t * 4 + i) * 0.07;
    _lq.identity();
    _lm.compose(_lv.set(o.x, o.y + 0.08 + bob, o.z), _lq, _ls.set(1, 1, 1));
    KIT.orb.put(_lm, 0.2, null);
    FX.add.push(o.x, o.y + 0.28 + bob, o.z, 0.95, 0.95, 0, 0, 2.4, 0.35, 0.3, 0.45, 2, 0, 0, 0);
  }

  for (const ch of G.chests) {
    if (ch.broken || fogExpAt(ch.x, ch.z) < 0.14) continue;
    _lq.setFromAxisAngle(_lyAxis, ch.ry);
    _lm.compose(_lv.set(ch.x, ch.y, ch.z), _lq, _ls.set(1, 1, 1));
    KIT.smashChest.put(_lm, 0.1 + 0.15 * Math.sin(G.t * 4 + ch.x), null);
    FX.add.push(ch.x, ch.y + 0.35, ch.z, 1.3, 1.3, 0, 0, 1.8, 1.3, 0.4, 0.25, 2, 0, 0, 0);
  }

  for (const sh of G.shrines) {
    if (fogExpAt(sh.x, sh.z) < 0.14) continue;
    const def = SHRINE_TYPES[sh.kind];
    _lq.setFromAxisAngle(_lyAxis, sh.ry);
    _lm.compose(_lv.set(sh.x, sh.y, sh.z), _lq, _ls.set(1, 1, 1));
    KIT.shrine.put(_lm, sh.used ? 0 : 0.35, sh.used ? [0.4, 0.4, 0.45] : def.tint);
    if (!sh.used) {
      const p = 0.8 + 0.2 * Math.sin(G.t * 4.5 + sh.x);
      FX.add.push(sh.x, sh.y + 2.25, sh.z, 1.8 * p, 1.8 * p, 0, 0, def.rgb[0], def.rgb[1], def.rgb[2], 0.55, 2, 0, 0, 0);
      FX.add.push(sh.x, sh.y + 0.08, sh.z, 2.3 * p, 2.3 * p, 0, 0, def.rgb[0] * 0.7, def.rgb[1] * 0.7, def.rgb[2] * 0.7, 0.42, 4, 0, 0.5, 1);
    }
  }

  if (G.forge && fogExpAt(G.forge.x, G.forge.z) >= 0.14) {
    const fg = G.forge;
    _lq.setFromAxisAngle(_lyAxis, fg.ry);
    _lm.compose(_lv.set(fg.x, fg.y, fg.z), _lq, _ls.set(1.1, 1.1, 1.1));
    KIT.forgeAnvil.put(_lm, 0.2, null);
    FX.add.push(fg.x - 0.45, fg.y + 0.4, fg.z + 0.18, 1.6, 1.6, 0, 0, 2.4, 1.0, 0.35, 0.35, 2, 0, 0, 0);
    if (rnd() < dt * 6) {
      fxPart(fg.x - 0.5, fg.y + 0.35, fg.z + 0.18, rr(-0.2, 0.2), rr(0.7, 1.6), rr(-0.2, 0.2), rr(0.5, 0.9), 0.05, 2.8, 1.2, 0.25, { drag: 0.4 });
    }
  }
}
