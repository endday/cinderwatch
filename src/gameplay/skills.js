import { HPI, clamp, rnd, dist2 } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { calcSkillCooldown } from '../core/formulas.js';
import { SKILLS } from '../data/skills.js';
import { BH } from '../world/constants.js';
import { FX, lightFlash, fxDust, fxSparks, fxEmbers, fxBolt, fxTimed } from '../render/fx.js';
import { G } from './state.js';
import { surfaceY } from './physics.js';
import { hitArpgMonster, breakChestsAround } from './combat.js';
import { addFloater } from './combat-text.js';

export function triggerHeroAttack(aimX, aimZ, noLunge = false) {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play') return;
  if (h.dodgeT > 0 || h.spinT > 0 || h.chargeT > 0) return;
  if (h.atk >= 0) {
    if (h.atk > 0.45) h.atkBuffer = 0.22;
    return;
  }
  const dx = aimX - h.x, dz = aimZ - h.z;
  if (Math.hypot(dx, dz) > 0.1) h.yaw = Math.atan2(dx, dz);
  h.combo = h.comboReset > 0 ? (h.combo % 3) + 1 : 1;
  h.comboReset = 0.85;
  const frenzyMul = h.buffs.frenzy > 0 ? 1.35 : 1.0;
  const spdBonus = (1 + (h.equip.weapon ? Math.max(-0.15, h.equip.weapon.spd) : 0)) * frenzyMul;
  h.atkDur = (h.combo === 3 ? 0.33 : 0.23) / spdBonus;
  h.atk = 0;
  h.struck = false;
  if (!noLunge) {
    h.vx += Math.sin(h.yaw) * (h.combo === 3 ? 4.2 : 2.5);
    h.vz += Math.cos(h.yaw) * (h.combo === 3 ? 4.2 : 2.5);
  }
}

export function triggerHeroDodge(dirX, dirZ) {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play') return;
  if (h.dodgeT > 0 || h.dodgeCd > 0) return;
  let dx = dirX, dz = dirZ;
  const len = Math.hypot(dx, dz);
  if (len > 0.05) { dx /= len; dz /= len; }
  else { dx = Math.sin(h.yaw); dz = Math.cos(h.yaw); }
  h.dodgeDx = dx; h.dodgeDz = dz;
  h.yaw = Math.atan2(dx, dz);
  h.dodgeT = h.dodgeDur;
  h.invuln = Math.max(h.invuln, 0.34);
  h.dodgeCd = 1.15 * h.stats.cdr;
  h.atk = -1;
  h.moveTarget = null;
  h.targetMon = null;
  BUS.emit('sfx', { name: 'slash', x: h.x, z: h.z, gain: 0.55, p: 0.9 });
  fxDust(h.x, h.y + 0.1, h.z, 7, 0.8, { speed: 2.5 });
  fxTimed(4, h.x, h.y + 0.08, h.z, 1.8, 1.8, 1.2, 1.3, 1.6, 0.55, 0.25, { ground: true });
}

export function castSkillSlot(slotIdx, aimX, aimZ) {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play' || h.skillChoice) return false;
  const slot = h.skillSlots[slotIdx];
  if (!slot) return false;
  const def = SKILLS[slot.id];
  if (!def) return false;
  if (h.skillCds[slotIdx] > 0.02) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.45 });
    return false;
  }
  if (h.mana < def.mana) {
    BUS.emit('ui:manaDeny', 0.75);
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.55 });
    addFloater(h.x, h.y + 1.85, h.z, '法力不足', '#6eb4ff', 1.0);
    return false;
  }

  const rank = slot.rank || 1;
  h.mana -= def.mana;
  h.skillCds[slotIdx] = calcSkillCooldown(def, rank, h.stats.cdr);
  h.outOfCombatT = 0;

  const dx = aimX - h.x, dz = aimZ - h.z;
  const dl = Math.hypot(dx, dz) || 1;
  const nx = dx / dl, nz = dz / dl;
  const rankDmgMul = 1 + (rank - 1) * 0.20 + h.stats.skillBonus;

  if (slot.id === 'whirlwind') {
    h.spinT = 0.48;
    h.spinHit1 = false;
    h.spinHit2 = false;
    h.spinHit3 = false;
    h.spinRank = rank;
    h.atk = -1;
    BUS.emit('sfx', { name: 'slash', x: h.x, z: h.z, gain: 0.95, p: 0.2 });
    fxEmbers(h.x, h.y + 0.6, h.z, 16, 0.8);
  } else if (slot.id === 'storm') {
    const range = 10.5;
    const targets = G.mons
      .filter(m => !m.dead && m.hp > 0 && Math.hypot(m.x - h.x, m.z - h.z) < range)
      .sort((a, b) => dist2(a.x, a.z, h.x, h.z) - dist2(b.x, b.z, h.x, h.z))
      .slice(0, 4 + rank);
    BUS.emit('sfx', { name: 'zap', x: h.x, z: h.z, gain: 1.0, p: 0.5 });
    lightFlash(h.x, h.y + 1.4, h.z, 0x80c8ff, 440, 0.35, 18);
    fxTimed(4, h.x, h.y + 0.1, h.z, 7.2, 7.2, 0.55, 1.1, 2.5, 0.85, 0.42, { ground: true });
    FX.shake = Math.min(1.0, FX.shake + 0.35);
    const dmg = h.stats.dmg * (1.75 + h.stats.shockDmg) * rankDmgMul;
    let prev = [h.x, h.y + 1.1, h.z];
    for (let i = 0; i < targets.length; i++) {
      const m = targets[i], cur = [m.x, m.y + m.hitH, m.z];
      fxBolt(prev, cur, 0.32, [0.55, 0.9, 2.0], 0.11);
      fxTimed(5, cur[0], cur[1], cur[2], 2.2, 2.2, 0.6, 1.2, 2.6, 0.9, 0.25);
      const mdx = m.x - h.x, mdz = m.z - h.z, mdl = Math.hypot(mdx, mdz) || 1;
      hitArpgMonster(m, dmg * (1 - i * 0.07), 'shock', mdx / mdl, mdz / mdl);
      m.slowF = Math.max(m.slowF, 0.48); m.slowT = Math.max(m.slowT, 2.4);
      prev = cur;
    }
    if (!targets.length) {
      for (let k = 0; k < 4; k++) {
        const a = k * HPI + rnd() * 0.6;
        fxBolt([h.x, h.y + 1.0, h.z], [h.x + Math.cos(a) * 4.5, h.y + 0.3, h.z + Math.sin(a) * 4.5], 0.24, [0.5, 0.85, 1.9], 0.08);
      }
    }
  } else if (slot.id === 'fireball') {
    h.yaw = Math.atan2(nx, nz);
    BUS.emit('sfx', { name: 'cannon', x: h.x, z: h.z, gain: 0.78, p: 0.6 });
    BUS.emit('sfx', { name: 'ignite', x: h.x, z: h.z, gain: 0.78, p: 0.8 });
    fxEmbers(h.x + nx * 0.6, h.y + 0.9, h.z + nz * 0.6, 14, 0.3);
    G.proj.push({
      friendly: true, kind: 'fireball',
      x: h.x + nx * 0.6, y: h.y + 0.85, z: h.z + nz * 0.6,
      vx: nx * 14.0, vz: nz * 14.0,
      dmg: h.stats.dmg * (2.45 + h.stats.fireDmg) * rankDmgMul,
      splash: 3.0 + rank * 0.35, life: 1.15, col: [2.8, 1.15, 0.25], rad: 0.48,
    });
  } else if (slot.id === 'frostnova') {
    const r = 4.5 + rank * 0.45;
    BUS.emit('sfx', { name: 'splash', x: h.x, z: h.z, gain: 0.95, p: 0.2 });
    BUS.emit('sfx', { name: 'zap', x: h.x, z: h.z, gain: 0.55, p: 0.9 });
    lightFlash(h.x, h.y + 1.3, h.z, 0x8ad8ff, 480, 0.45, 22);
    fxTimed(4, h.x, h.y + 0.1, h.z, r * 2.1, r * 2.1, 0.65, 1.75, 2.9, 0.95, 0.48, { ground: true });
    fxSparks(h.x, h.y + 0.7, h.z, 22, 6.2, 0.8, 1.8, 3.0, { size: 0.075, grav: 5 });
    FX.shake = Math.min(0.9, FX.shake + 0.32);
    const dmg = h.stats.dmg * (1.65 + h.stats.frostDmg) * rankDmgMul;
    for (const m of G.mons) {
      if (m.dead || m.hp <= 0 || m.dying > 0) continue;
      const md = Math.hypot(m.x - h.x, m.z - h.z);
      if (md <= r + m.rad) {
        const mdx = (m.x - h.x) / (md || 1), mdz = (m.z - h.z) / (md || 1);
        hitArpgMonster(m, dmg, 'frost', mdx * 1.4, mdz * 1.4);
        m.slowF = Math.max(m.slowF, 0.72);
        m.slowT = Math.max(m.slowT, 3.0);
      }
    }
    breakChestsAround(h.x, h.z, r * 0.9);
  } else if (slot.id === 'charge') {
    h.yaw = Math.atan2(nx, nz);
    h.chargeDx = nx; h.chargeDz = nz;
    h.chargeT = 0.28;
    h.chargeRank = rank;
    h.chargeHitSet = new Set();
    h.invuln = Math.max(h.invuln, 0.36);
    h.atk = -1; h.moveTarget = null; h.targetMon = null;
    BUS.emit('sfx', { name: 'ignite', x: h.x, z: h.z, gain: 0.9, p: 0.4 });
    fxDust(h.x, h.y + 0.1, h.z, 10, 1.1, { speed: 3 });
  } else if (slot.id === 'warcry') {
    const r = 4.4;
    const heal = Math.round(h.maxHp * (0.14 + rank * 0.03));
    h.hp = Math.min(h.maxHp, h.hp + heal);
    h.buffs.warcry = 5 + rank;
    BUS.emit('sfx', { name: 'horn', x: h.x, z: h.z, gain: 0.9, p: 0.8 });
    lightFlash(h.x, h.y + 1.5, h.z, 0xffd058, 460, 0.5, 18);
    fxTimed(4, h.x, h.y + 0.1, h.z, r * 2.1, r * 2.1, 2.5, 1.9, 0.45, 0.9, 0.5, { ground: true });
    FX.shake = Math.min(0.9, FX.shake + 0.35);
    addFloater(h.x, h.y + 1.9, h.z, '战吼 +' + heal + ' HP', '#f4c842', 1.2);
    for (const m of G.mons) {
      if (m.dead || m.hp <= 0 || m.dying > 0) continue;
      const md = Math.hypot(m.x - h.x, m.z - h.z);
      if (md <= r + m.rad) {
        const mdx = (m.x - h.x) / (md || 1), mdz = (m.z - h.z) / (md || 1);
        hitArpgMonster(m, h.stats.dmg * 0.8 * rankDmgMul, 'sword', mdx * 2.4, mdz * 2.4);
      }
    }
  } else if (slot.id === 'fan') {
    const baseYaw = Math.atan2(nx, nz);
    h.yaw = baseYaw;
    const count = 3 + rank * 2;
    const spread = 0.82;
    const dmg = h.stats.dmg * 0.88 * rankDmgMul;
    BUS.emit('sfx', { name: 'bow', x: h.x, z: h.z, gain: 0.9, p: 0.7 });
    for (let i = 0; i < count; i++) {
      const a = baseYaw + (count > 1 ? ((i / (count - 1)) - 0.5) * spread : 0);
      const sx = Math.sin(a), sz = Math.cos(a);
      G.proj.push({
        friendly: true, kind: 'dagger',
        x: h.x + sx * 0.5, y: h.y + 0.85, z: h.z + sz * 0.5,
        vx: sx * 16.5, vz: sz * 16.5,
        dmg, bonusCrit: 0.25, pierce: true, hitSet: new Set(),
        life: 0.72, col: [1.85, 1.2, 2.8], rad: 0.36,
      });
    }
  } else if (slot.id === 'meteor') {
    h.yaw = Math.atan2(nx, nz);
    const tx = clamp(aimX, -BH + 2, BH - 2), tz = clamp(aimZ, -BH + 2, BH - 2);
    const ty = surfaceY(G.B, tx, tz);
    BUS.emit('sfx', { name: 'charge', x: tx, z: tz, gain: 0.85, p: 0.3 });
    G.meteors.push({
      x: tx, y: ty, z: tz,
      t: 0.65, maxT: 0.65,
      r: 3.8 + rank * 0.38,
      dmg: h.stats.dmg * (3.45 + h.stats.fireDmg) * rankDmgMul,
    });
  }
  return true;
}

export function useHealthPotion() {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play') return;
  if (h.potions <= 0 || h.hp >= h.maxHp - 1) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    return;
  }
  h.potions--;
  const heal = Math.round(h.maxHp * 0.48);
  h.hp = Math.min(h.maxHp, h.hp + heal);
  BUS.emit('sfx', { name: 'ignite', x: h.x, z: h.z, gain: 0.65, p: 0.2 });
  fxTimed(4, h.x, h.y + 0.1, h.z, 3.2, 3.2, 0.35, 2.4, 0.7, 0.85, 0.45, { ground: true });
  addFloater(h.x, h.y + 1.8, h.z, '+' + heal + ' HP', '#7ef28e', 1.15);
}
