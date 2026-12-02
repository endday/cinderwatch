import { PI, TAU, damp, angDamp, rnd } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { FX, fxDust, fxEmbers, fxBolt } from '../render/fx.js';
import { KIT, SPEC, rigHuman } from '../render/rig.js';
import { G } from './state.js';
import { surfaceY, resolveMove } from './physics.js';
import { nextItemUid, recalcHeroStats } from './inventory.js';
import { activateShrine } from './loot.js';
import { breakChestsAround, performHeroMeleeHit, hitArpgMonster, findNearestMonster } from './combat.js';
import { triggerHeroAttack } from './skills.js';

export function createHero(x, y, z) {
  const starterWeapon = {
    uid: nextItemUid(), slot: 'weapon', rarity: 'common', ilvl: 1, enhance: 0,
    mesh: 'blade', wScale: 1.08, heavy: false, reach: 2.1,
    dmg: 16, armor: 0, hp: 0, mana: 0, manaRegen: 0, crit: 0.10, spd: 0.04,
    lifesteal: 0, skillBonus: 0, fireDmg: 0, shockDmg: 0, frostDmg: 0,
    legendaryPower: null, legendaryDesc: '', tint: [1.05, 1.05, 1.1],
    name: '守望者铁剑', power: 68,
  };
  const starterShield = {
    uid: nextItemUid(), slot: 'shield', rarity: 'common', ilvl: 1, enhance: 0,
    mesh: 'shieldH', wScale: 1, heavy: false, reach: 0,
    dmg: 0, armor: 6, hp: 20, mana: 0, manaRegen: 0, crit: 0, spd: 0,
    lifesteal: 0, skillBonus: 0, fireDmg: 0, shockDmg: 0, frostDmg: 0,
    legendaryPower: null, legendaryDesc: '', tint: [1.0, 1.0, 1.0],
    name: '旧式木鸢盾', power: 26,
  };

  const h = {
    isHero: true,
    x, y, z, vx: 0, vz: 0, yaw: 0,
    ph: 0, mv: 0, scale: 1.08, rad: 0.34, mass: 12, top: 1.4,
    hp: 155, maxHp: 155,
    mana: 100, maxMana: 100, manaRegen: 5.5,
    lvl: 1, xp: 0, xpNext: 45,
    potions: 3, maxPotions: 4,
    atk: -1, atkDur: 0.28, combo: 0, comboReset: 0, struck: false, atkBuffer: 0,
    moveTarget: null, targetMon: null, lmbMode: null, stuckT: 0,
    skillSlots: [null, null, null],
    skillCds: [0, 0, 0],
    pendingPicks: 0,
    skillChoice: null,
    spinT: 0, spinHit1: false, spinHit2: false, spinHit3: false, spinRank: 1,
    chargeT: 0, chargeDx: 0, chargeDz: 1, chargeRank: 1, chargeHitSet: null,
    dodgeT: 0, dodgeDur: 0.26, dodgeCd: 0, dodgeDx: 0, dodgeDz: 1, invuln: 0,
    outOfCombatT: 5,
    buffs: { warcry: 0, frenzy: 0, shield: 0, conduit: 0, conduitTick: 0 },
    flash: 0, flinch: 0, dead: false, alive: true,
    torch: false, flame: null,
    lI: 76, lx: x, ly: y + 1.5, lz: z, lCol: 0xffa654, lseed: 1.7,
    equip: { weapon: starterWeapon, shield: starterShield, armor: null, helm: null },
    bag: [],
    stats: {},
    weapon: null, weaponTint: null, wScale: 1,
    shield: null, shieldTint: null,
    helm: false, crown: false, hood: false, helmTint: null,
    plate: false, robe: false, plateTint: null,
    heavy: false, rollPitch: 0, jumpY: 0,
  };
  recalcHeroStats(h, true);
  return h;
}

export function updateHero(dt, input = {}) {
  const {
    moveX = 0, moveZ = 0, aimX = 0, aimZ = 0,
    holdLmb = false, standAttack = false, autoAttack = false,
    touchAtkDown = false, inside = false, isTouch = false, invOpen = false,
  } = input;

  const h = G.hero, B = G.B;
  if (!h || h.dead) return;

  h.flash = Math.max(0, h.flash - dt * 6.5);
  h.flinch = Math.max(0, h.flinch - dt * 5.0);
  h.invuln = Math.max(0, h.invuln - dt);
  h.dodgeCd = Math.max(0, h.dodgeCd - dt);
  for (let i = 0; i < 3; i++) h.skillCds[i] = Math.max(0, h.skillCds[i] - dt);
  h.comboReset = Math.max(0, h.comboReset - dt);
  h.atkBuffer = Math.max(0, h.atkBuffer - dt);
  h.outOfCombatT += dt;

  if (h.buffs.warcry > 0) h.buffs.warcry = Math.max(0, h.buffs.warcry - dt);
  if (h.buffs.frenzy > 0) h.buffs.frenzy = Math.max(0, h.buffs.frenzy - dt);
  if (h.buffs.shield > 0) {
    h.buffs.shield = Math.max(0, h.buffs.shield - dt);
    h.invuln = Math.max(h.invuln, 0.1);
  }
  if (h.buffs.conduit > 0) {
    h.buffs.conduit = Math.max(0, h.buffs.conduit - dt);
    h.buffs.conduitTick -= dt;
    if (h.buffs.conduitTick <= 0) {
      h.buffs.conduitTick = 0.55;
      const t = findNearestMonster(7.5);
      if (t) {
        fxBolt([h.x, h.y + 1.1, h.z], [t.x, t.y + t.hitH, t.z], 0.2, [0.5, 0.9, 2.2], 0.08);
        hitArpgMonster(t, h.stats.dmg * 1.15, 'shock', t.x - h.x, t.z - h.z);
        BUS.emit('sfx', { name: 'zap', x: h.x, z: h.z, gain: 0.45, p: 0.8 });
      }
    }
  }

  h.mana = Math.min(h.maxMana, h.mana + h.manaRegen * dt);
  if (h.hp < h.maxHp && h.outOfCombatT > 4.0) {
    h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.03 * dt);
  }

  for (const sh of G.shrines) {
    if (!sh.used && Math.hypot(sh.x - h.x, sh.z - h.z) < 1.35) activateShrine(sh);
  }

  if (h.chargeT > 0) {
    h.chargeT = Math.max(0, h.chargeT - dt);
    const chSpd = 18.0;
    resolveMove(B, h, h.x + h.chargeDx * chSpd * dt, h.z + h.chargeDz * chSpd * dt);
    h.mv = 1; h.ph += chSpd * dt * 2;
    if (rnd() < dt * 40) fxEmbers(h.x, h.y + 0.3, h.z, 2, 0.3);
    const dmg = h.stats.dmg * (1.9 + (h.chargeRank - 1) * 0.34 + h.stats.skillBonus);
    for (const m of G.mons) {
      if (m.dead || m.hp <= 0 || m.dying > 0 || h.chargeHitSet.has(m)) continue;
      if (Math.hypot(m.x - h.x, m.z - h.z) < m.rad + 1.45) {
        h.chargeHitSet.add(m);
        hitArpgMonster(m, dmg, 'fire', h.chargeDx * 2.4, h.chargeDz * 2.4);
      }
    }
    breakChestsAround(h.x, h.z, 1.3);
  } else if (h.dodgeT > 0) {
    h.dodgeT = Math.max(0, h.dodgeT - dt);
    const u = 1 - h.dodgeT / h.dodgeDur;
    const dashSpd = 13.0;
    resolveMove(B, h, h.x + h.dodgeDx * dashSpd * dt, h.z + h.dodgeDz * dashSpd * dt);
    h.rollPitch = u * TAU;
    h.jumpY = Math.sin(u * PI) * 0.32;
    h.mv = 0.2;
    if (rnd() < dt * 28) fxDust(h.x, h.y + 0.08, h.z, 1, 0.45, { a: 0.35 });
  } else {
    h.rollPitch = 0;
    h.jumpY = 0;

    if (h.targetMon && (h.targetMon.dead || h.targetMon.hp <= 0 || h.targetMon.dying > 0)) {
      h.targetMon = null;
    }

    const hasKeyMove = Math.hypot(moveX, moveZ) > 0.05;
    if (hasKeyMove) {
      h.moveTarget = null;
      h.targetMon = null;
      h.stuckT = 0;
    } else if (holdLmb) {
      if (standAttack) {
        h.moveTarget = null;
        h.targetMon = null;
      } else if (!h.targetMon && h.lmbMode === 'move') {
        h.moveTarget = { x: aimX, z: aimZ };
        h.stuckT = 0;
      }
    }

    let effX = moveX, effZ = moveZ;
    let wantAtk = false, atkX = aimX, atkZ = aimZ;
    if (holdLmb && standAttack) {
      wantAtk = true;
    } else if (holdLmb && touchAtkDown) {
      wantAtk = true;
    } else if (hasKeyMove) {
      if (holdLmb && h.lmbMode === 'attack') wantAtk = true;
    } else if (h.targetMon) {
      const tm = h.targetMon;
      const dx = tm.x - h.x, dz = tm.z - h.z, d = Math.hypot(dx, dz);
      const atkReach = h.stats.reach + tm.rad - 0.12;
      if (d <= atkReach) { wantAtk = true; atkX = tm.x; atkZ = tm.z; }
      else if (d > 0.01) { effX = dx / d; effZ = dz / d; }
    } else if (h.moveTarget) {
      const mt = h.moveTarget;
      const dx = mt.x - h.x, dz = mt.z - h.z, d = Math.hypot(dx, dz);
      if (d < 0.35) { h.moveTarget = null; h.stuckT = 0; }
      else { effX = dx / d; effZ = dz / d; }
    }

    let isAutoAtk = false;
    if (!wantAtk && autoAttack && h.spinT <= 0 && G.phase === 'play') {
      let autoMon = null, autoD = 1e9;
      for (const m of G.mons) {
        if (!m || m.dead || m.hp <= 0 || (m.dying || 0) > 0) continue;
        const d = Math.hypot(m.x - h.x, m.z - h.z);
        if (d <= h.stats.reach + m.rad + 0.12 && d < autoD) {
          autoD = d;
          autoMon = m;
        }
      }
      if (autoMon) {
        wantAtk = true;
        isAutoAtk = true;
        atkX = autoMon.x;
        atkZ = autoMon.z;
      }
    }

    if (h.spinT > 0) {
      h.spinT = Math.max(0, h.spinT - dt);
      h.yaw += dt * 25;
      const r = h.spinRank || 1;
      const dm = (1.32 + (r - 1) * 0.26 + h.stats.skillBonus) * (h.buffs.warcry > 0 ? 1.38 : 1.0);
      if (!h.spinHit1 && h.spinT < 0.42) { h.spinHit1 = true; performHeroMeleeHit(360, 1.42, dm, 1.4); }
      if (!h.spinHit2 && h.spinT < 0.24) { h.spinHit2 = true; performHeroMeleeHit(360, 1.44, dm, 1.5); }
      if (r >= 3 && !h.spinHit3 && h.spinT < 0.08) { h.spinHit3 = true; performHeroMeleeHit(360, 1.48, dm * 1.15, 1.8); }
    }

    const startSwing = () => {
      let noLunge = false;
      if (hasKeyMove) {
        const ml0 = Math.hypot(moveX, moveZ) || 1;
        const adx = atkX - h.x, adz = atkZ - h.z, al0 = Math.hypot(adx, adz);
        if (al0 > 0.05 && ((moveX / ml0) * (adx / al0) + (moveZ / ml0) * (adz / al0)) < -0.15) {
          noLunge = true;
        }
      }
      h.autoSwing = isAutoAtk;
      triggerHeroAttack(atkX, atkZ, noLunge);
    };

    if (h.atk >= 0) {
      h.atk += dt / h.atkDur;
      if (h.atk >= 0.44 && !h.struck) {
        h.struck = true;
        const arc = h.combo === 3 ? 195 : 140;
        const reachMul = h.combo === 3 ? 1.25 : 1.04;
        const dmgMul = h.combo === 3 ? 1.6 : h.combo === 2 ? 1.15 : 1.0;
        const kbMul = (h.combo === 3 ? 1.7 : 1.0) * (h.stats.powers.has('titan') ? 1.6 : 1.0);
        performHeroMeleeHit(arc, reachMul, dmgMul, kbMul);
      }
      if (h.atk >= 1) {
        h.atk = -1;
        if (h.atkBuffer > 0 || wantAtk) {
          h.atkBuffer = 0;
          startSwing();
        } else {
          h.autoSwing = false;
        }
      }
    } else if (wantAtk && h.spinT <= 0) {
      startSwing();
    } else {
      h.autoSwing = false;
    }

    const slowWhileAtk = h.atk >= 0 ? (h.autoSwing && hasKeyMove ? 0.68 : 0.42) : 1.0;
    const frenzySpd = h.buffs.frenzy > 0 ? 1.24 : 1.0;
    const ml = Math.hypot(effX, effZ);
    let vx = 0, vz = 0;
    if (ml > 0.05) {
      const throttle = Math.min(1, ml);
      const spd = h.stats.spd * frenzySpd * slowWhileAtk * throttle;
      vx = (effX / ml) * spd;
      vz = (effZ / ml) * spd;
      if (h.atk < 0 && h.spinT <= 0) h.yaw = angDamp(h.yaw, Math.atan2(vx, vz), 16, dt);
      h.ph += spd * dt * 2.55;
      h.mv = damp(h.mv, throttle, 14, dt);
    } else {
      h.mv = damp(h.mv, 0, 12, dt);
      if (h.atk < 0 && h.spinT <= 0 && inside && !isTouch && !invOpen) {
        const dx = aimX - h.x, dz = aimZ - h.z;
        if (Math.hypot(dx, dz) > 0.35) h.yaw = angDamp(h.yaw, Math.atan2(dx, dz), 9, dt);
      }
    }

    const kd = Math.exp(-10 * dt);
    h.vx *= kd; h.vz *= kd;
    const prevX = h.x, prevZ = h.z;
    resolveMove(B, h, h.x + (vx + h.vx) * dt, h.z + (vz + h.vz) * dt);
    if (h.moveTarget && !holdLmb) {
      if (Math.hypot(h.x - prevX, h.z - prevZ) < 0.012) {
        h.stuckT += dt;
        if (h.stuckT > 0.25) { h.moveTarget = null; h.stuckT = 0; }
      } else {
        h.stuckT = 0;
      }
    }
  }

  h.lx = h.x; h.ly = h.y + 1.55; h.lz = h.z;
}

export function drawHero(hoverMon = null) {
  const h = G.hero;
  if (!h || h.dead) return;
  rigHuman(KIT.foot, SPEC.foot, h);
  const pulse = 0.8 + 0.2 * Math.sin(G.t * 4);
  if (h.buffs.shield > 0) {
    FX.add.push(h.x, h.y + 0.08, h.z, 2.2 * pulse, 2.2 * pulse, 0, 0, 2.4, 2.0, 0.7, 0.85, 4, 0, 0.5, 1);
  } else {
    FX.add.push(h.x, h.y + 0.06, h.z, 1.15, 1.15, 0, 0, 0.9, 1.35, 1.9, h.invuln > 0 ? 0.85 : 0.35, 4, 0, 0.55, 1);
  }
  FX.add.push(h.x, h.y + 1.0, h.z, 2.6, 2.6, 0, 0, 1.1, 0.72, 0.32, 0.14 * pulse, 2, 0, 0, 0);

  if (h.moveTarget) {
    const mt = h.moveTarget;
    const my = surfaceY(G.B, mt.x, mt.z) + 0.08;
    const mp = 0.75 + 0.25 * Math.sin(G.t * 8);
    FX.add.push(mt.x, my, mt.z, 1.05 * mp, 1.05 * mp, 0, 0, 0.85, 2.0, 1.15, 0.65, 4, 0, 0.45, 1);
  }
  if (h.targetMon && !h.targetMon.dead) {
    const tm = h.targetMon;
    const rp = 0.8 + 0.2 * Math.sin(G.t * 10);
    FX.add.push(tm.x, tm.y + 0.08, tm.z, tm.rad * 4.4 * rp, tm.rad * 4.4 * rp, 0, 0, 2.6, 0.45, 0.35, 0.78, 4, 0, 0.52, 1);
  }
  if (hoverMon && !hoverMon.dead && hoverMon !== h.targetMon) {
    FX.add.push(hoverMon.x, hoverMon.y + 0.08, hoverMon.z, hoverMon.rad * 4.1, hoverMon.rad * 4.1, 0, 0, 2.4, 0.65, 0.45, 0.45, 4, 0, 0.5, 1);
  }
}
