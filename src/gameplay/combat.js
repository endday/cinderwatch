import * as THREE from '../core/three.js';
import { PI, TAU, sat, rnd, rr, clamp } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { calcArmorMitigation, calcXpNext } from '../core/formulas.js';
import { MON, ELITE_AFFIXES, SKEL_EYE, OGRE_EYE, BUG_EYE, EYES } from '../data/monsters.js';
import { RIFT_KEY, extractTimeOf } from '../data/camp.js';
import { CAM, pulseCamera } from '../render/camera.js';
import { FX, lightFlash, fxSparks, fxDust, fxExplosion, fxBolt, fxEmbers, fxTimed, addFlame, removeFlame } from '../render/fx.js';
import { KIT, SPEC, rigHuman, rigRat, rigSlime, addDebris, shatter } from '../render/rig.js';
import { rigSpider, rigWolf, rigWraith, rigWisp, rigToad } from '../render/bestiary.js';
import { G, CAMP } from './state.js';
import { fogLiveAt, isHeroInDeepDark } from './fog.js';
import { surfaceY } from './physics.js';
import { spawnLoot, spawnHealthOrb } from './loot.js';
import { rollItem, recalcHeroStats, rollJunk, rollRandomJunk } from './inventory.js';
import { addFloater, spawnDamageNumber } from './combat-text.js';
import { initMonsterAI, alertNearbyAllies, onMonsterShotFromAfar } from './ai.js';

export { EYES, ELITE_AFFIXES };

const _lq = new THREE.Quaternion(), _lm = new THREE.Matrix4(), _lv = new THREE.Vector3(), _ls = new THREE.Vector3();

export const RIGS = {
  skel(m)     { m.weapon = KIT.item.sword; m.shamble = true; return rigHuman(KIT.skel, SPEC.skel, m); },
  knight(m)   { m.weapon = KIT.item.sword; m.wScale = 1.2; m.shield = KIT.item.shieldR; m.helm = true; m.plate = true; return rigHuman(KIT.skel, SPEC.skel, m); },
  giant(m)    { m.weapon = KIT.item.greatsword; m.wScale = 1.1; m.heavy = true; return rigHuman(KIT.giant, SPEC.skel, m); },
  ogre(m)     { m.weapon = KIT.item.club; m.wScale = 1.2; m.heavy = true; return rigHuman(KIT.ogre, SPEC.ogre, m); },
  rat: rigRat, slime: rigSlime, slimelet: rigSlime,
  ghoul(m)    { m.claw = true; return rigHuman(KIT.ogre, SPEC.ogre, m); },
  brute(m)    { m.weapon = KIT.item.club; m.wScale = 1.1; m.heavy = true; return rigHuman(KIT.ogre, SPEC.ogre, m); },
  jotun(m)    { m.weapon = KIT.item.iceclub; m.wScale = 1.3; m.heavy = true; return rigHuman(KIT.ogre, SPEC.ogre, m); },
  golem(m)    { m.heavy = true; return rigHuman(KIT.golem, SPEC.golem, m); },
  colossus(m) { m.heavy = true; return rigHuman(KIT.golem, SPEC.golem, m); },
  necro(m)    { m.weapon = KIT.item.staff; m.staff = true; m.hood = true; m.robe = true; return rigHuman(KIT.skel, SPEC.skel, m); },
  bomber(m)   { m.keg = true; return rigHuman(KIT.skel, SPEC.skel, m); },
  mummy(m)    { m.shamble = true; m.wraps = true; return rigHuman(KIT.skel, SPEC.skel, m); },
  king(m)     { m.weapon = KIT.item.khopesh; m.wScale = 1.25; m.heavy = true; m.crown = true; m.wraps = true; return rigHuman(KIT.giant, SPEC.skel, m); },
  spider: rigSpider, scarab: rigSpider, brood: rigSpider, queen: rigSpider,
  wolf: rigWolf, wraith: rigWraith, toad: rigToad,
  wisp(m) { const y0 = m.y; m.y += 0.85 + Math.sin(G.t * 3.2 + m.lseed) * 0.14; const r = rigWisp(m); m.y = y0; return r; },
};

export function rigMonster(m) {
  return RIGS[m.type](m);
}

export function dropArpgCoins(x, y, z, goldAmount, count) {
  G.gold += goldAmount;
  if (!KIT.coin) return;
  const each = goldAmount / Math.max(1, count);
  for (let i = 0; i < count; i++) {
    _lq.set(rr(-1, 1), rr(-1, 1), rr(-1, 1), 1).normalize();
    _lm.compose(_lv.set(x + rr(-0.2, 0.2), y + 0.3, z + rr(-0.2, 0.2)), _lq, _ls.set(1, 1, 1));
    const d = addDebris(KIT.coin, _lm, null, rr(-2.2, 2.2), rr(3.8, 6.4), rr(-2.2, 2.2), rr(8, 16), 3, { coin: rr(0.45, 0.75), bounce: 0.5 });
    if (d) d.value = each;
  }
}

export function breakChestsAround(cx, cz, radius) {
  for (const ch of G.chests) {
    if (ch.broken) continue;
    if (Math.hypot(ch.x - cx, ch.z - cz) <= radius + 0.55) {
      ch.broken = true;
      BUS.emit('sfx', { name: 'hammer', x: ch.x, z: ch.z, gain: 0.95, p: 0.3 });
      fxDust(ch.x, ch.y + 0.2, ch.z, 10, 1.1, { speed: 2.8 });
      fxSparks(ch.x, ch.y + 0.3, ch.z, 12, 4.2, 2.8, 2.0, 0.5, { size: 0.06 });
      for (let k = 0; k < 4; k++) {
        _lq.set(rr(-1, 1), rr(-1, 1), rr(-1, 1), 1).normalize();
        _lm.compose(_lv.set(ch.x + rr(-0.2, 0.2), ch.y + 0.3, ch.z + rr(-0.2, 0.2)), _lq, _ls.set(1, 1, 1));
        addDebris(KIT.plank, _lm, null, rr(-2.5, 2.5), rr(3.0, 5.5), rr(-2.5, 2.5), rr(4, 12), 2.5);
      }
      const gold = Math.round((16 + G.level * 8) * rr(0.85, 1.35) * (1 + ((G.hero && G.hero.stats && G.hero.stats.lootGoldMul) || 0)));
      dropArpgCoins(ch.x, ch.y + 0.4, ch.z, gold, 5);
      if (rnd() < 0.42) {
        const rar = rnd() < 0.52 ? 'rare' : 'magic';
        spawnLoot(ch.x, ch.y, ch.z, rollItem(G.level, rar));
      }
      addFloater(ch.x, ch.y + 1.2, ch.z, '开启宝箱', '#f4c842', 1.05);
    }
  }
}

export function performHeroMeleeHit(arcDeg, reachMul, dmgMul, knockMul = 1.0, opts = {}) {
  const h = G.hero;
  const reach = (h.stats.reach || 2.1) * reachMul;
  const halfCos = Math.cos((arcDeg * 0.5) * PI / 180);
  const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);

  const rx = Math.cos(CAM.yaw), rz = -Math.sin(CAM.yaw);
  const se = Math.sin(CAM.elev), ux = -se * Math.sin(CAM.yaw), uz = -se * Math.cos(CAM.yaw);
  const combo = opts.combo || 0;
  const isFinisher = !opts.charged && combo === 3;
  const rot = Math.atan2(fx * ux + fz * uz, fx * rx + fz * rz) + (combo === 2 ? 0.52 : (isFinisher ? -0.22 : 0));
  const isFire = h.stats.fireDmg > 0.1 || h.stats.powers.has('ember');
  const isStorm = h.stats.shockDmg > 0.1 || h.stats.powers.has('storm');
  const isFrost = h.stats.frostDmg > 0.1 || h.stats.powers.has('frost');
  const br = isFinisher ? 1.18 : 1.0;
  const sr = (opts.charged ? 3.0 : (isFire ? 2.8 : isStorm ? 1.1 : isFrost ? 0.9 : 2.3)) * br;
  const sg = (opts.charged ? 1.9 : (isFire ? 1.25 : isStorm ? 1.8 : isFrost ? 1.9 : 2.15)) * br;
  const sb = (opts.charged ? 0.4 : (isFire ? 0.35 : isStorm ? 2.9 : isFrost ? 2.7 : 1.75)) * br;
  const sz = reach * (arcDeg > 240 ? 2.05 : 1.55) * (isFinisher ? 1.18 : (combo === 2 ? 1.05 : 1.0));
  fxTimed(7, h.x + fx * (arcDeg > 240 ? 0.1 : 0.7), h.y + 0.9, h.z + fz * (arcDeg > 240 ? 0.1 : 0.7), sz, sz, sr, sg, sb, isFinisher ? 1.0 : 0.95, 0.22, { rot });
  if (opts.charged) {
    lightFlash(h.x + fx * 0.9, h.y + 1.0, h.z + fz * 0.9, 0xffc864, 340, 0.28, 14);
    fxSparks(h.x + fx * 0.9, h.y + 0.95, h.z + fz * 0.9, 14, 5.2, sr, sg, sb, { size: 0.065, grav: 5, life: 0.55 });
  } else if (isFinisher) {
    lightFlash(h.x + fx * 0.85, h.y + 0.95, h.z + fz * 0.85, 0xffe296, 200, 0.18, 10);
    fxSparks(h.x + fx * 0.85, h.y + 0.9, h.z + fz * 0.85, 8, 4.2, sr, sg, sb, { size: 0.055, grav: 6, life: 0.42 });
  }
  BUS.emit('sfx', { name: 'slash', x: h.x, z: h.z, gain: opts.charged ? 0.95 : (isFinisher ? 0.88 : 0.75), p: isFinisher ? 0.25 : (combo === 2 ? 0.78 : rnd()) });

  breakChestsAround(h.x + fx * (arcDeg > 240 ? 0 : 0.8), h.z + fz * (arcDeg > 240 ? 0 : 0.8), reach);

  const warcryMul = h.buffs.warcry > 0 ? 1.35 : 1.0;
  const wDef = (h.stats && h.stats.weaponDef) || { dmgType: 'slash' };
  const dmgKind = wDef.dmgType === 'blunt' ? 'blunt' : 'sword';
  let hits = 0;

  for (const m of G.mons) {
    if (m.dead || m.hp <= 0 || m.dying > 0) continue;
    const dx = m.x - h.x, dz = m.z - h.z;
    const dist = Math.hypot(dx, dz);
    if (dist > reach + m.rad) continue;
    if (arcDeg < 300 && dist > 0.35) {
      const dot = (dx * fx + dz * fz) / dist;
      if (dot < halfCos) continue;
    }
    const nx = dist > 0.01 ? dx / dist : fx;
    const nz = dist > 0.01 ? dz / dist : fz;
    const dealt = hitArpgMonster(m, h.stats.dmg * dmgMul * warcryMul, dmgKind, nx * knockMul, nz * knockMul, 0, {
      charged: !!opts.charged,
      heavy: !!opts.charged,
      fromX: h.x,
      fromZ: h.z,
    });
    hits++;

    if (dealt > 0 && h.stats.lifesteal > 0) {
      const leech = Math.max(1, Math.round(dealt * h.stats.lifesteal));
      h.hp = Math.min(h.maxHp, h.hp + leech);
    }
    if (opts.charged && h.stats.powers.has('bleed') && m.hp > 0) {
      m.bleedT = Math.max(m.bleedT || 0, 6.0);
      m.bleedTick = m.bleedTick || 0.5;
      m.bleedDps = Math.max(4, Math.round(h.stats.dmg * 0.35));
    }
    if (h.stats.powers.has('frost') || h.stats.frostDmg > 0.1 || (h.stats.wClass === 'frostmace')) {
      m.slowF = Math.max(m.slowF, 0.4); m.slowT = Math.max(m.slowT, 2.0);
    }
    if (h.stats.powers.has('ember') && rnd() < 0.45) {
      fxExplosion(m.x, m.y + 0.3, m.z, 0.48);
      for (const o of G.mons) {
        if (o !== m && !o.dead && o.hp > 0 && Math.hypot(o.x - m.x, o.z - m.z) < 2.2) {
          hitArpgMonster(o, h.stats.dmg * 0.6, 'fire', (o.x - m.x) * 0.5, (o.z - m.z) * 0.5);
        }
      }
    }
    if (h.stats.powers.has('storm') && h.stats.wClass !== 'sword' && rnd() < 0.38) {
      const near = G.mons.find(o => o !== m && !o.dead && o.hp > 0 && Math.hypot(o.x - m.x, o.z - m.z) < 4.8);
      if (near) {
        fxBolt([m.x, m.y + m.hitH, m.z], [near.x, near.y + near.hitH, near.z], 0.22, [0.55, 0.9, 2.0], 0.08);
        hitArpgMonster(near, h.stats.dmg * 0.7, 'shock', 0, 0);
      }
    }
  }

  if (hits > 0) {
    // 唤雷之锋：每第 3 下轻击触发连锁闪电
    if (!opts.isSkill && !opts.charged && h.stats.wClass === 'sword' && h.stats.powers.has('storm')) {
      h._lightHitCount = (h._lightHitCount || 0) + 1;
      if (h._lightHitCount % 3 === 0) {
        const maxJump = 3 + (h.stats.powers.has('set_storm_4') ? 2 : 0);
        const chain = G.mons.filter(o => !o.dead && o.hp > 0 && Math.hypot(o.x - h.x, o.z - h.z) < 7.5).slice(0, maxJump);
        let prev = [h.x, h.y + 1.1, h.z];
        const lDmg = h.stats.dmg * 0.75 * (1 + (h.stats.shockDmg || 0));
        BUS.emit('sfx', { name: 'zap', x: h.x, z: h.z, gain: 0.7, p: 0.9 });
        for (const t of chain) {
          fxBolt(prev, [t.x, t.y + t.hitH, t.z], 0.24, [0.55, 1.1, 2.4], 0.09);
          hitArpgMonster(t, lDmg, 'shock', 0, 0);
          prev = [t.x, t.y + t.hitH, t.z];
        }
      }
    }
    // 灰烬征服者 4 件：蓄力重击命中后回复 20 点耐力
    if (opts.charged && h.stats.powers.has('set_conq_4')) {
      h.stamina = Math.min(h.maxStamina, (h.stamina || 0) + 20);
      addFloater(h.x, h.y + 1.9, h.z, '+20 耐力', '#f6c860', 0.95);
    }
    // V1.3 7.4：近战普攻命中回复 4 点耐力 + 回气后缀加成
    if (!opts.isSkill) {
      h.stamina = Math.min(h.maxStamina, (h.stamina || 0) + 4 + ((h.stats && h.stats.hitStamina) || 0));
    }
    h.outOfCombatT = 0;
    FX.shake = Math.min(0.85, FX.shake + (opts.charged || arcDeg > 240 ? 0.28 : 0.12));
  }
}

export function pickMonsterAt(wx, wz, screenX, screenY, projectFn = null) {
  if (G.scene === 'camp') return null;
  let best = null;
  let bestScore = 1e9;
  for (const m of G.mons) {
    if (m.dead || m.hp <= 0 || m.dying > 0) continue;
    if (fogLiveAt(m.x, m.z) < 0.08 && !m.aggro) continue;
    const wd = Math.hypot(m.x - wx, m.z - wz);
    let sd = 1e9;
    if (screenX !== undefined && screenY !== undefined && projectFn) {
      const p = projectFn(m.x, m.y + m.hitH * 0.6, m.z);
      if (p) sd = Math.hypot(p.x - screenX, p.y - screenY);
    }
    const scrLim = m.def.boss ? 68 : 42;
    const wLim = m.rad + 1.05;
    if (sd < scrLim || wd < wLim) {
      const score = sd < scrLim ? sd : wd * 30 + 500;
      if (score < bestScore) { bestScore = score; best = m; }
    }
  }
  return best;
}

export function findNearestMonster(maxDist = 14) {
  const h = G.hero;
  if (!h) return null;
  let best = null, bd = maxDist;
  for (const m of G.mons) {
    if (m.dead || m.hp <= 0 || m.dying > 0) continue;
    const d = Math.hypot(m.x - h.x, m.z - h.z);
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}

export function hitHero(dmg, kx, kz, opts = {}) {
  const h = G.hero;
  if (!h || h.dead || h.skillChoice || G.phase !== 'play') return;
  if (h.invuln > 0) {
    if (h.dodgeT > 0 && (h.perfectDodgeCd || 0) <= 0 && G.scene === 'raid' && !opts.noPerfectDodge) {
      h.perfectDodgeCd = 0.45;
      h.stamina = Math.min(h.maxStamina || 100, (h.stamina || 0) + 20);
      h.staminaExhausted = false;
      if (h.buffs) h.buffs.counter = 2.4;
      G.hitstop = Math.max(G.hitstop || 0, 0.048);
      pulseCamera(0.05);
      FX.shake = Math.min(0.85, FX.shake + 0.16);
      fxTimed(4, h.x, h.y + 0.12, h.z, 3.6, 3.6, 0.6, 2.3, 2.9, 0.9, 0.3, { ground: true, grow: 1.4 });
      fxSparks(h.x, h.y + 0.9, h.z, 12, 4.8, 0.7, 2.3, 3.0, { size: 0.055, grav: 4, life: 0.45 });
      lightFlash(h.x, h.y + 1.0, h.z, 0x6af2ff, 260, 0.22, 12);
      BUS.emit('sfx', { name: 'perfectDodge', x: h.x, z: h.z, gain: 0.85, p: 0.5 });
      addFloater(h.x, h.y + 2.05, h.z, '极限闪避! +20耐', '#7af4ff', 1.2);
    }
    return;
  }

  // V1.3 9.1：撤离读条受击不直接归零——普通受击倒退 1.5 秒进度，重击/击退才打断
  if (G.extracting > 0) {
    if (opts.heavy) {
      G.extracting = 0;
      G.extractTarget = null;
      BUS.emit('ui:banner', { title: '重击打断了撤离！', dur: 1.5, danger: true });
    } else {
      const maxT = opts.extractMax || extractTimeOf(CAMP.lvl || 1);
      G.extracting = Math.min(maxT, G.extracting + 1.5);
      addFloater(h.x, h.y + 2.0, h.z, '撤离受阻 -1.5s', '#ff9b7a', 1.0);
    }
  }

  const powers = (h.stats && h.stats.powers) || new Set();
  // 硬直打断蓄力重击（稳固战靴免疫硬直打断）
  if (h.charging && !powers.has('steadfast')) {
    h.charging = false;
    h.chargeReady = false;
    h.atkHoldT = 0;
    h.chargeBurstT = 0;
    h.chargePartAcc = 0;
  }

  const mitigation = calcArmorMitigation(h.stats.armor);
  // 盾牌正面格挡
  let blockMul = 1.0;
  let blockedFront = false;
  if (h.stats && h.stats.block > 0 && (kx || kz)) {
    const hfx = Math.sin(h.yaw), hfz = Math.cos(h.yaw);
    const kl = Math.hypot(kx, kz) || 1;
    if (((kx / kl) * hfx + (kz / kl) * hfz) < -0.25) {
      blockMul = 1 - h.stats.block;
      blockedFront = true;
    }
  }
  if (blockedFront) {
    h._blockCount = (h._blockCount || 0) + 1;
    BUS.emit('sfx', { name: 'shieldBlock', x: h.x, z: h.z, gain: 0.78, p: rnd() });
    fxSparks(h.x, h.y + 1.0, h.z, 6, 3.6, 1.4, 2.0, 2.8, { size: 0.05, grav: 7 });
    if (powers.has('set_guard_4')) {
      h.buffs.freeShove = true;
    }
    if (powers.has('ember_shield') && h._blockCount % 3 === 0) {
      BUS.emit('sfx', { name: 'explode', x: h.x, z: h.z, gain: 0.75, p: 0.8 });
      fxTimed(4, h.x, h.y + 0.1, h.z, 7.2, 7.2, 2.8, 1.1, 0.3, 0.9, 0.4, { ground: true });
      fxEmbers(h.x, h.y + 0.6, h.z, 18, 1.1);
      const sDmg = h.stats.dmg * 1.4 * (1 + (h.stats.fireDmg || 0));
      for (const m of G.mons) {
        if (!m.dead && m.hp > 0 && Math.hypot(m.x - h.x, m.z - h.z) < 4.2 + m.rad) {
          hitArpgMonster(m, sDmg, 'fire', m.x - h.x, m.z - h.z);
        }
      }
    }
  }

  // 三系抗性减免（单系最高 60%）
  let resMul = 1.0;
  if (opts.elem === 'fire') resMul = 1 - Math.min(0.60, h.stats.fireRes || 0);
  else if (opts.elem === 'shock') resMul = 1 - Math.min(0.60, h.stats.shockRes || 0);
  else if (opts.elem === 'frost') resMul = 1 - Math.min(0.60, h.stats.frostRes || 0);

  // 血坠：生命 <=30% 全减伤 -30%
  const lowHpMul = (powers.has('lowhp_dr') && h.hp <= h.maxHp * 0.30) ? 0.70 : 1.0;
  // 深区摸黑易伤 +15%
  const darkMul = isHeroInDeepDark(h, G.B) ? 1.15 : 1.0;
  const rawTaken = Math.max(2, Math.round(dmg * mitigation * blockMul * resMul * lowHpMul * darkMul));
  let taken = rawTaken;

  // 奥术屏障护盾吸收
  if (h.buffs && h.buffs.barrier > 0 && h.buffs.barrierHp > 0) {
    const abs = Math.min(taken, h.buffs.barrierHp);
    h.buffs.barrierHp -= abs;
    taken -= abs;
    if (abs > 0) addFloater(h.x, h.y + 1.9, h.z, '吸收 ' + abs, '#80e0ff', 0.95);
    if (h.buffs.barrierHp <= 0) h.buffs.barrier = 0;
  }

  if (taken > 0) {
    h.hp -= taken;
    h.flash = 1;
    h.flinch = 0.85;
    h.invuln = 0.18;
    h.outOfCombatT = 0;
    BUS.emit('ui:hurt', 0.9);
    FX.shake = Math.min(1.0, FX.shake + 0.35);
    const kbMul = 1 - clamp((h.stats && h.stats.kbResist) || 0, 0, 0.85);
    h.vx += (kx || 0) * 3.8 * kbMul;
    h.vz += (kz || 0) * 3.8 * kbMul;
    if (!blockedFront) BUS.emit('sfx', { name: 'clash', x: h.x, z: h.z, gain: 0.8, p: rnd() });
    spawnDamageNumber(h, taken, { isHero: true });
  }

  if ((h.stats.thorns || 0) > 0 && opts.attacker && !opts.attacker.dead && opts.attacker.hp > 0) {
    const refDmg = Math.max(2, Math.round(rawTaken * h.stats.thorns));
    hitArpgMonster(opts.attacker, refDmg, 'blunt', 0, 0, 0, { reflect: true });
  }

  if (powers.has('thorns')) {
    for (const m of G.mons) {
      if (!m.dead && m.hp > 0 && Math.hypot(m.x - h.x, m.z - h.z) < 3.5) {
        fxBolt([h.x, h.y + 0.9, h.z], [m.x, m.y + m.hitH, m.z], 0.18, [1.8, 1.4, 0.5], 0.06);
        hitArpgMonster(m, h.stats.dmg * 0.65 * (1 + (h.stats.shockDmg || 0)), 'shock', m.x - h.x, m.z - h.z);
      }
    }
  }

  if (h.hp <= 0) heroDie();
}

export function heroDie() {
  const h = G.hero;
  if (!h || h.dead) return;
  h.hp = 0;
  h.dead = true;
  h.alive = false;
  h.charging = false;
  h.chargeReady = false;
  h.atkHoldT = 0;
  h.chargeBurstT = 0;
  h.chargePartAcc = 0;
  h.weaponFlash = 0;
  h.weaponGlowTint = null;
  G.extracting = 0;
  G.extractTarget = null;
  G.channel = null;
  G.slowmo = 0.9;
  shatter(e => rigHuman(KIT.foot, SPEC.foot, e), h, [0, 2.0, 0], { spread: 1.8, life: 1.4 });
  BUS.emit('sfx', { name: 'footmanDie', x: h.x, z: h.z, gain: 1.1 });
  BUS.emit('game:heroDied');
}

// V1.3 4.2：局内击杀不再给经验，也不弹技能三选一；经验只在撤离结算时由 awardPioneerXp 发放
export function gainXp() {
  return 0;
}

export function spawnArpgMonster(type, x, z, o = {}) {
  const B = G.B, def = MON[type];
  if (!def) return null;
  // V1.3 6.3：怪物强度由地图风险系数与深区系数决定，不再随 30 秒狂暴或楼层盲目膨胀
  const riskMul = o.riskMul || (B && B.mapDef ? B.mapDef.riskMul : (1 + G.level * 0.35));
  const zone = o.zone || (B && B.zoneAt ? B.zoneAt(x, z) : 'green');
  const deepMul = (zone === 'red' && B && B.mapDef) ? (B.mapDef.deepMul || 1.15) : 1.0;
  const elite = !!o.elite || o.role === 'elite';
  const affixes = o.affixes || [];
  const hpMul = (o.hpMul || 1) * riskMul * deepMul * (elite ? 2.2 : 1);
  const dmgMul = riskMul * deepMul * (elite ? 1.25 : 1);
  const sc = def.scale * (elite ? 1.25 : rr(0.95, 1.06));
  const bt = B && B.bio ? B.bio.tints : null;

  const isSwift = affixes.includes('swift');
  const m = {
    type, def, elite, affixes,
    role: o.role || (def.boss ? 'boss' : (elite ? 'elite' : 'scavenger')),
    packId: o.packId || 0,
    hp: Math.round(def.hp * hpMul),
    maxHp: Math.round(def.hp * hpMul),
    dmg: Math.round(def.dmg * dmgMul),
    x, y: B ? surfaceY(B, x, z) : 0, z,
    vx: 0, vz: 0, yaw: o.yaw !== undefined ? o.yaw : rnd() * TAU,
    ph: rnd() * 6, mv: 0,
    spdMul: rr(0.95, 1.05) * (isSwift ? 1.30 : 1.0),
    atkSpdMul: isSwift ? 1.25 : 1.0,
    slowT: 0, slowF: 0,
    flash: 0, flinch: 0,
    atk: -1, cd: rr(0.2, 0.6), struck: false,
    teleT: 0, teleDur: 0, teleR: 0, teleKind: null,
    affixT: rr(1.8, 3.8), moltenT: 0.4, shockCd: 0,
    bossPhase2: false, bossBarrageT: 5.5,
    aggro: !!o.aggro,
    hop: rnd(), rad: def.rad * (elite ? 1.18 : 1), mass: def.mass * (elite ? 2.0 : 1),
    hitH: def.hitH * (elite ? 1.18 : 1),
    scale: sc,
    dead: false, dying: 0, alive: true,
    tint: elite ? [1.55, 1.18, 0.55] : ((bt && bt[type]) || def.tint || null),
    torch: false, flame: null,
    lI: elite ? 28 : (def.glow || 0),
    lCol: elite ? 0xffb840 : ((B && B.bio && B.bio.wispHex) || 0xb0a0ff),
    lx: x, ly: 1, lz: z, lseed: rnd() * 9,
    step: 0, cast: 0, sumN: 0, sumT: def.summon ? def.summon.every * 0.6 : 0,
    countsForFloor: o.countsForFloor !== false,
  };

  initMonsterAI(m, o);

  if (type === 'skel' && rnd() < 0.25) {
    m.torch = true;
    m.flame = addFlame({ x, y: -50, z, size: 0.34, embers: 0.4, glow: 0.8 });
    m.lI = 28; m.lCol = 0xff9a50;
  }
  if (type === 'bomber') {
    m.torch = true;
    m.flame = addFlame({ x, y: -50, z, size: 0.3, embers: 0.7, glow: 0.7 });
    m.lI = 26; m.lCol = 0xff7030;
  }

  G.mons.push(m);
  return m;
}

// 兼容导出名，内部改为 12 米半径内同伴警觉（不再拉整群）
export function aggroPack(packId, srcMon = null) {
  if (srcMon) return alertNearbyAllies(srcMon, 12);
  if (!packId) return 0;
  const pivot = G.mons.find(m => !m.dead && m.packId === packId);
  return pivot ? alertNearbyAllies(pivot, 12) : 0;
}

export function removeArpgMonster(m) {
  m.dead = true;
  m.alive = false;
  if (m.flame) { removeFlame(m.flame); m.flame = null; }
}

// 判断攻击是否命中怪物背后 120°（用于背刺）
function isAttackFromBehind(m, fromX, fromZ) {
  const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
  const vx = fromX - m.x, vz = fromZ - m.z;
  const vl = Math.hypot(vx, vz);
  if (vl < 0.05) return false;
  // 攻击来源在怪的背后 120° 内：cos(120°/2) = 0.5 -> dot < -0.5
  return ((vx * fx + vz * fz) / vl) < -0.5;
}

// 判断攻击是否打在怪的正面（用于驻守者举盾正面减伤）
function isAttackFromFront(m, fromX, fromZ) {
  const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
  const vx = fromX - m.x, vz = fromZ - m.z;
  const vl = Math.hypot(vx, vz);
  if (vl < 0.05) return true;
  return ((vx * fx + vz * fz) / vl) > 0.25;
}

export function hitArpgMonster(m, rawDmg, kind, dx, dz, bonusCrit = 0, opts = {}) {
  if (m.dead || m.hp <= 0 || m.dying > 0) return 0;
  if (G.scene === 'camp') return 0;
  const h = G.hero;
  const fromX = opts.fromX !== undefined ? opts.fromX : (h ? h.x : m.x - (dx || 0));
  const fromZ = opts.fromZ !== undefined ? opts.fromZ : (h ? h.z : m.z - (dz || 0));

  const wasOutOfCombat = !m.aggro && m.aiState !== 'combat';
  const powers = (h && h.stats && h.stats.powers) || new Set();
  const isBackstab = wasOutOfCombat && (isAttackFromBehind(m, fromX, fromZ) || powers.has('omni_backstab'));
  const isCharged = !!opts.charged;
  const isHeavy = !!opts.heavy || isCharged;

  // V1.3 7.11 技巧总倍率采用同区加算（杜绝指数爆炸）
  let trickAdd = 0;
  if (isBackstab) trickAdd += 1.0 + ((h && h.stats && h.stats.backstabDmg) || 0);
  if (isCharged) trickAdd += 1.5 + ((h && h.stats && h.stats.heavyDmg) || 0);
  if (h && h.buffs && h.buffs.shadowstep > 0 && !opts.dot && !opts.reflect) {
    trickAdd += (h.buffs.shadowstepBonus || 0.5);
    h.buffs.shadowstep = 0;
  }
  let usedCounter = false;
  if (h && h.buffs && h.buffs.counter > 0 && !opts.dot && !opts.reflect) {
    trickAdd += 0.35;
    h.buffs.counter = 0;
    usedCounter = true;
  }
  if (wasOutOfCombat && h && h.stats && h.stats.firstStrikeDmg > 0) {
    trickAdd += h.stats.firstStrikeDmg;
  }
  if (h && h.stats) {
    if ((m.role === 'roamer' || m.role === 'scavenger') && h.stats.vsRoamerDmg > 0) trickAdd += h.stats.vsRoamerDmg;
    else if ((m.role === 'guardian' || m.role === 'patrol') && h.stats.vsGuardianDmg > 0) trickAdd += h.stats.vsGuardianDmg;
    else if ((m.role === 'elite' || m.role === 'boss' || m.def?.boss) && h.stats.vsBossDmg > 0) trickAdd += h.stats.vsBossDmg;
  }
  if (powers.has('exec') && m.hp >= m.maxHp) {
    trickAdd += 1.0;
  }
  if (powers.has('frost') && m.slowT > 0) {
    trickAdd += 0.40;
  }
  if (opts.farEagle && Math.hypot(m.x - fromX, m.z - fromZ) >= 14.0) {
    trickAdd += 0.30;
  }
  if (powers.has('set_fire_4') && (kind === 'fire' || kind === 'blast')) {
    m.fireBrand = Math.min(2, (m.fireBrand || 0) + 1);
    m.fireBrandT = 5.0;
    trickAdd += m.fireBrand * 0.12;
  }

  let dmg = rawDmg * (1 + trickAdd);

  // 暴击（深区无光时暴击率减半，守夜人护符豁免惩罚）
  let isCrit = false;
  let critChance = (h ? h.stats.crit : 0.08) + (h && h.buffs.warcry > 0 ? 0.18 : 0) + (h && h.buffs.frenzy > 0 ? 0.22 : 0) + (h && h.buffs.evasionCrit > 0 ? 0.20 : 0) + bonusCrit;
  if (isHeroInDeepDark(h, G.B) && !powers.has('nightwatch_charm')) critChance *= 0.5;
  if (!opts.dot && !opts.reflect && rnd() < critChance) {
    isCrit = true;
    dmg *= h ? h.stats.critMul : 1.75;
    if (powers.has('ember_crit') && !opts.noChain) {
      fxExplosion(m.x, m.y + 0.3, m.z, 0.55);
      for (const o of G.mons) {
        if (o !== m && !o.dead && o.hp > 0 && Math.hypot(o.x - m.x, o.z - m.z) < 2.6) {
          o.burnT = Math.max(o.burnT || 0, 3.0);
          o.burnTick = o.burnTick || 0.5;
          o.burnDps = Math.max(4, Math.round((h ? h.stats.dmg : 20) * 0.25));
          hitArpgMonster(o, (h ? h.stats.dmg : 20) * 0.55 * (1 + ((h && h.stats && h.stats.fireDmg) || 0)), 'fire', 0, 0, 0, { noChain: true });
        }
      }
    }
  }

  // V1.3 4 态护甲（无甲/骸骨/重甲/幽灵）+ 武器涂油与元素抗性弱点
  const isPhys = kind === 'sword' || kind === 'blunt' || kind === 'pierce' || !kind;
  const aType = (m.def && m.def.armorType) || ((m.def && m.def.armor && m.def.armor < 0.9) ? 'heavy' : 'none');
  let physBaseRed = 0;
  if (isPhys) {
    if (aType === 'heavy') physBaseRed = kind === 'blunt' ? 0.15 : 0.45;
    else if (aType === 'bone') physBaseRed = kind === 'blunt' ? 0 : (kind === 'pierce' ? 0.35 : 0.25);
    else if (aType === 'ghost') physBaseRed = 0.50;
  }
  if (physBaseRed > 0) {
    const baseRed = isHeavy ? physBaseRed * 0.5 : physBaseRed;
    const red = Math.max(0, baseRed * (1 - ((h && h.stats && h.stats.armorPen) || 0)));
    dmg *= (1 - red);
  }

  let eff = (isPhys && aType === 'ghost' && !isHeavy) ? 'res' : null;
  const atkElem = (kind === 'fire' || kind === 'blast') ? 'fire' : (kind === 'shock' ? 'shock' : (kind === 'frost' ? 'frost' : null));
  if (atkElem && m.def) {
    if (m.def.weak === atkElem) { dmg *= 1.45; eff = 'weak'; }
    else if (m.def.res === atkElem) { dmg *= 0.60; eff = 'res'; }
  }

  let bonusElemKind = null;
  if (isPhys && h && !opts.dot && !opts.reflect) {
    const critPart = isCrit ? (h.stats ? h.stats.critMul : 1.75) : 1.0;
    const preMit = rawDmg * (1 + trickAdd) * critPart;
    const oilElem = (h.buffs && h.buffs.oilT > 0) ? h.buffs.oilElem : null;
    if (oilElem) {
      let oilDmg = preMit * 0.25;
      if (m.def && m.def.weak === oilElem) { oilDmg *= 1.45; eff = 'weak'; }
      else if (m.def && m.def.res === oilElem) { oilDmg *= 0.60; if (!eff) eff = 'res'; }
      dmg += oilDmg;
      bonusElemKind = oilElem;
      if (oilElem === 'frost') {
        m.slowF = Math.max(m.slowF || 0, 0.35);
        m.slowT = Math.max(m.slowT || 0, 1.6);
      }
    }
    const wp = h.equip && h.equip.weapon;
    if (wp) {
      const wpElemList = [['fire', wp.fireDmg || 0], ['shock', wp.shockDmg || 0], ['frost', wp.frostDmg || 0]];
      for (const [ek, ev] of wpElemList) {
        if (ev <= 0) continue;
        let eDmg = preMit * 0.50 * ev;
        if (m.def && m.def.weak === ek) { eDmg *= 1.45; eff = 'weak'; }
        else if (m.def && m.def.res === ek) { eDmg *= 0.60; if (!eff) eff = 'res'; }
        dmg += eDmg;
        if (!bonusElemKind) bonusElemKind = ek;
      }
    }
  }
  const hasFrontShield = (m.role === 'guardian' || m.role === 'elite') && (m.shieldBreakT || 0) <= 0;
  let shieldBrokenNow = false;
  let shieldBlockedNow = false;
  if (hasFrontShield && !isBackstab && !opts.ignoreFrontShield && isAttackFromFront(m, fromX, fromZ)) {
    if (isHeavy) {
      m.shieldBreakT = 2.0;
      shieldBrokenNow = true;
      G.hitstop = Math.max(G.hitstop || 0, 0.058);
      pulseCamera(0.065);
      FX.shake = Math.min(0.95, FX.shake + 0.25);
      fxTimed(4, m.x, m.y + 0.14, m.z, 3.8, 3.8, 2.8, 2.2, 0.8, 0.9, 0.35, { ground: true, grow: 1.5 });
      fxSparks(m.x, m.y + m.hitH, m.z, 14, 5.2, 3.0, 2.3, 0.8, { size: 0.06, grav: 6, life: 0.5 });
      lightFlash(m.x, m.y + m.hitH, m.z, 0xffd666, 280, 0.24, 12);
      BUS.emit('sfx', { name: 'shieldBreak', x: m.x, z: m.z, gain: 0.9, p: 0.6 });
      addFloater(m.x, m.y + m.hitH + 0.7, m.z, '破盾!', '#ffe078', 1.18);
    } else {
      const shieldRed = (kind === 'pierce' || kind === 'arrow') ? 0.70 : 0.50;
      dmg *= (1 - shieldRed);
      shieldBlockedNow = true;
      fxSparks(m.x, m.y + m.hitH, m.z, 7, 3.8, 1.5, 2.1, 2.8, { size: 0.05, grav: 8, life: 0.38 });
      BUS.emit('sfx', { name: 'shieldBlock', x: m.x, z: m.z, gain: 0.78, p: rnd() });
      addFloater(m.x, m.y + m.hitH + 0.65, m.z, '格挡!', '#8ecaff', 0.98);
    }
  }

  if (m.affixes && m.affixes.includes('juggernaut')) dmg *= 0.72;
  dmg = Math.max(1, Math.round(dmg * rr(0.94, 1.06)));

  // 触发战斗或远程追击
  const distToHero = h ? Math.hypot(h.x - m.x, h.z - m.z) : 0;
  if (opts.ranged && distToHero > 12 && wasOutOfCombat) {
    onMonsterShotFromAfar(m, fromX, fromZ);
  } else {
    m.aggro = true;
    m.aiState = 'combat';
    m.alert = 100;
    alertNearbyAllies(m, 12, fromX, fromZ);
  }

  m.hp -= dmg;
  m.flash = 1;
  // 驻守者、精英和首领吃轻击不硬直
  const noFlinch = m.def.boss || m.role === 'guardian' || m.role === 'elite' || (m.affixes && m.affixes.includes('juggernaut'));
  m.flinch = noFlinch ? (isHeavy ? 0.45 : 0.14) : 0.85;

  const kbRes = noFlinch ? 0.30 : 1.0;
  const kb = ((kind === 'blast' ? 8.0 : isHeavy ? 6.5 : kind === 'sword' || kind === 'blunt' ? 4.2 : 2.2) / Math.sqrt(m.mass)) * kbRes;
  m.vx += (dx || 0) * kb;
  m.vz += (dz || 0) * kb;

  if (isBackstab) {
    addFloater(m.x, m.y + m.hitH + 0.85, m.z, '背刺!', '#ffdf5e', 1.25);
    if (h && h.stats.powers.has('vamp')) {
      h.hp = Math.min(h.maxHp, h.hp + Math.round(dmg * 0.2));
    }
  }

  if (m.affixes && m.affixes.includes('shock') && m.shockCd <= 0 && m.hp > 0) {
    m.shockCd = 1.4;
    BUS.emit('sfx', { name: 'zap', x: m.x, z: m.z, gain: 0.55, p: 0.8 });
    const baseA = rnd() * TAU;
    for (let k = 0; k < 3; k++) {
      const a = baseA + k * TAU / 3;
      G.proj.push({
        friendly: false, kind: 'bolt',
        x: m.x, y: m.y + m.hitH, z: m.z,
        vx: Math.cos(a) * 5.2, vz: Math.sin(a) * 5.2,
        dmg: Math.round(m.dmg * 0.72), life: 2.0, col: [0.85, 1.2, 3.0], rad: 0.34,
      });
    }
  }

  const dmgKind = (kind === 'blast' || kind === 'fire') ? 'fire'
    : (kind === 'shock' ? 'storm'
    : (kind === 'frost' ? 'frost'
    : (bonusElemKind === 'shock' ? 'storm' : (bonusElemKind || 'phys'))));
  spawnDamageNumber(m, dmg, { isCrit: isCrit || isBackstab, kind: dmgKind, isKill: m.hp <= 0, eff });
  if (usedCounter) addFloater(m.x, m.y + m.hitH + 1.0, m.z, '反击!', '#7af4ff', 1.15);

  if (isBackstab && isCharged) {
    G.hitstop = Math.max(G.hitstop || 0, 0.068);
    pulseCamera(0.075);
  } else if (isBackstab || isCrit) {
    G.hitstop = Math.max(G.hitstop || 0, 0.048);
    pulseCamera(0.05);
  } else if (isHeavy && !shieldBrokenNow && !opts.dot && !opts.reflect) {
    G.hitstop = Math.max(G.hitstop || 0, 0.042);
    pulseCamera(0.04);
  }

  fxSparks(m.x, m.y + m.hitH, m.z, isCrit || isBackstab ? 9 : 4, isCrit ? 5.0 : 3.4, isCrit ? 3.2 : 2.5, isCrit ? 2.4 : 1.7, 0.7, { size: 0.055, grav: 8 });
  if (isBackstab) BUS.emit('sfx', { name: 'backstab', x: m.x, z: m.z, gain: 0.85, p: 0.7 });
  else if (isCrit && !shieldBlockedNow) BUS.emit('sfx', { name: 'clash', x: m.x, z: m.z, gain: 0.75, p: 0.8 });

  if (m.hp <= 0) killArpgMonster(m, kind, dx, dz, { isBackstab });
  return dmg;
}

export function killArpgMonster(m, kind, dx, dz, opts = {}) {
  const B = G.B, def = m.def, sc = m.scale, dth = def.death;
  if (def.boss) {
    m.dying = 1.65; m.hp = 0; G.slowmo = 1.25;
    BUS.emit('sfx', { name: 'roar', x: m.x, z: m.z, gain: 1.1, p: 1 });
    BUS.emit('ui:soundCue', { x: m.x, z: m.z, kind: 'boss', color: '#ff7043', dur: 2.0 });
    return;
  }

  G.slain++;
  if (m.countsForFloor) G.floorSlain++;
  if (m.elite || m.role === 'elite') {
    G.hitstop = Math.max(G.hitstop || 0, 0.065);
    pulseCamera(0.07);
    FX.shake = Math.min(1.0, FX.shake + 0.32);
  }
  G.streak = ((G.streakT || 0) > 0 ? (G.streak || 0) : 0) + 1;
  G.streakT = 6.0;
  if (G.scene === 'raid' && G.streak >= 2) {
    const sTxt = G.streak === 2 ? '双杀!' : (G.streak === 3 ? '三连斩!' : (G.streak === 4 ? '势不可挡!' : ('清场大师! x' + G.streak)));
    const sCol = G.streak >= 5 ? '#ff5c5c' : (G.streak === 4 ? '#ff7f47' : (G.streak === 3 ? '#ffb347' : '#ffe26a'));
    const sSc = G.streak >= 5 ? 1.34 : (G.streak === 4 ? 1.28 : (G.streak === 3 ? 1.22 : 1.15));
    addFloater(m.x, m.y + m.hitH + 1.15, m.z, sTxt, sCol, sSc);
  }
  if (G.raidLog) {
    if (m.role === 'scavenger') G.raidLog.scavengers = (G.raidLog.scavengers || 0) + 1;
    if (m.role === 'guardian' || m.role === 'elite') G.raidLog.guardians = (G.raidLog.guardians || 0) + 1;
    if (opts.isBackstab) G.raidLog.backstabs = (G.raidLog.backstabs || 0) + 1;
  }
  if (m._memRef) {
    m._memRef.alive = false;
    m._memRef.inst = null;
  }

  // V1.3：局内击杀不再给经验

  const h = G.hero;
  const powers = (h && h.stats && h.stats.powers) || new Set();
  if (h && powers.has('vamp') && h.equip.helm && h.equip.helm.legendaryPower === 'vamp') {
    h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.06));
  }
  if (h && powers.has('kill_heal')) {
    h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.10));
  }
  if (h && h.stats && h.stats.killStamina > 0) {
    h.stamina = Math.min(h.maxStamina, (h.stamina || 0) + h.stats.killStamina);
  }
  if (h && opts.isBackstab && powers.has('backstab_stam')) {
    h.stamina = h.maxStamina;
  }
  if (h && powers.has('kill_stam_regen') && h.buffs) {
    h.buffs.killStamRegen = 4.0;
  }
  if (h && powers.has('frost_burst') && (m.slowT > 0 || kind === 'frost')) {
    fxTimed(4, m.x, m.y + 0.1, m.z, 6.0, 6.0, 0.7, 1.9, 3.0, 0.9, 0.4, { ground: true });
    for (const o of G.mons) {
      if (o !== m && !o.dead && o.hp > 0 && Math.hypot(o.x - m.x, o.z - m.z) <= 3.0 + o.rad) {
        o.stunT = Math.max(o.stunT || 0, 2.0);
        o.slowF = Math.max(o.slowF || 0, 0.7);
        o.slowT = Math.max(o.slowT || 0, 2.5);
        addFloater(o.x, o.y + o.hitH + 0.5, o.z, '永冻!', '#8ae6ff', 0.95);
      }
    }
  }

  if (m.affixes && m.affixes.includes('molten')) {
    G.hazards.push({
      kind: 'moltenBomb',
      x: m.x, y: m.y, z: m.z, r: 3.1,
      t: 1.2, maxT: 1.2, dmg: Math.round(m.dmg * 1.9),
    });
  }

  const ix = (dx || 0) * 3.0, iz = (dz || 0) * 3.0, up = kind === 'blast' ? 1.8 : 1.1;
  if (dth === 'bones') { shatter(e => rigMonster(e), m, [ix, 1.4 * up, iz], { spread: 1.8, up }); BUS.emit('sfx', { name: 'boneRattle', x: m.x, z: m.z, gain: 0.8, p: rnd() }); }
  else if (dth === 'fur') { shatter(e => rigMonster(e), m, [ix, 2.0 * up, iz], { spread: 1.4, life: 0.7 }); BUS.emit('sfx', { name: 'ratSqueal', x: m.x, z: m.z, gain: 0.55, p: rnd() }); }
  else if (dth === 'flesh') { shatter(e => rigMonster(e), m, [ix, 1.6 * up, iz], { spread: 1.6, life: 0.75, up }); BUS.emit('sfx', { name: 'squelch', x: m.x, z: m.z, gain: 0.7, p: 0.5 }); if (B) FX.decals.add(B.heightAt, m.x, m.z, 0.6 * sc + 0.2, 0.04, 0.012, 0.012, 0.65, 18); }
  else if (dth === 'bug') { shatter(e => rigMonster(e), m, [ix, 1.8 * up, iz], { spread: 1.7, life: 0.6 }); BUS.emit('sfx', { name: 'squelch', x: m.x, z: m.z, gain: 0.5, p: 0.9 }); }
  else if (dth === 'rock') { shatter(e => rigMonster(e), m, [ix, 1.6 * up, iz], { spread: 2.0, life: 0.9 }); BUS.emit('sfx', { name: 'hammer', x: m.x, z: m.z, gain: 1.0, p: rnd() }); }
  else if (dth === 'ghost') { shatter(e => rigMonster(e), m, [ix * 0.4, 2.2, iz * 0.4], { spread: 0.9, life: 0.5 }); BUS.emit('sfx', { name: 'batScreech', x: m.x, z: m.z, gain: 0.5, p: 0.1 }); }
  else if (dth === 'wisp') { fxSparks(m.x, m.y + 0.5, m.z, 10, 3.6, 1.8, 1.2, 2.8, { size: 0.06, grav: 2 }); BUS.emit('sfx', { name: 'ignite', x: m.x, z: m.z, gain: 0.4, p: rnd() }); }
  else {
    for (let i = 0; i < 8; i++) {
      _lm.compose(_lv.set(m.x + rr(-0.2, 0.2), m.y + 0.3, m.z + rr(-0.2, 0.2)), _lq.identity(), _ls.setScalar(rr(0.9, 1.6)));
      addDebris(KIT.goo, _lm, null, rr(-3, 3) + ix, rr(2, 5), rr(-3, 3) + iz, 0, 2, { goo: 1 });
    }
    BUS.emit('sfx', { name: 'squelch', x: m.x, z: m.z, gain: 0.75, p: 0.5 });
  }

  if (def.split && G.mons.length < 64) {
    const [ty, cnt] = def.split;
    for (let i = 0; i < cnt; i++) {
      const a = (i / cnt) * TAU + rnd();
      spawnArpgMonster(ty, m.x + Math.cos(a) * 0.6, m.z + Math.sin(a) * 0.6, { aggro: true, countsForFloor: false });
    }
  }

  // V1.3 6.11：拦截波怪只掉极少金币，防刷装备；驻守者/守箱精英留可搜刮尸体；拾荒者/游荡者掉金币和 1 份材料
  if (m.isAmbush) {
    if (G.raidLog) G.raidLog.ambushKills = (G.raidLog.ambushKills || 0) + 1;
    dropArpgCoins(m.x, m.y + 0.4, m.z, Math.round(rr(3, 7)), 1);
  } else if (m.role === 'guardian' || m.role === 'elite') {
    G.corpses.push({
      x: m.x, y: m.y, z: m.z,
      role: m.role,
      name: (m.elite ? '精英' : '') + def.name + '的遗骸',
      channel: 1.5,
      looted: false,
      lI: m.elite ? 18 : 10,
      lCol: m.elite ? 0xffb840 : 0xcaa870,
      lx: m.x, ly: m.y + 0.6, lz: m.z, lseed: rnd() * 9,
    });
  } else {
    const gold = Math.round(def.gold * (1 + G.level * 0.15) * (1 + ((G.hero && G.hero.stats && G.hero.stats.lootGoldMul) || 0)));
    dropArpgCoins(m.x, m.y + 0.4, m.z, gold, clamp(Math.round(gold / 4), 1, 4));
    if (rnd() < 0.45) spawnLoot(m.x - 0.3, m.y, m.z - 0.3, rollRandomJunk(G.level, false, G.B && G.B.zoneAt ? G.B.zoneAt(m.x, m.z) : null));
  }

  removeArpgMonster(m);
}

export function finishArpgBoss(m) {
  G.slain++;
  G.bossDown = true;
  G.bossAlive = false;

  shatter(e => rigMonster(e), m, [0, 2.8, 0], { spread: 3.6, up: 1.5, life: 1.6, hold: 0.22 });
  fxDust(m.x, m.y + 0.2, m.z, 26, 2.4, { speed: 4.5, life: 1.6 });
  fxExplosion(m.x, m.y + 1.0, m.z, 1.15);
  FX.shake = 1.2;
  if (G.B) FX.decals.add(G.B.heightAt, m.x, m.z, 2.8, 0.02, 0.017, 0.015, 0.85, 60);
  BUS.emit('sfx', { name: 'bossDie', x: m.x, z: m.z, gain: 1.2, p: 1 });

  // V1.3 6.11：首领留下可搜刮遗骸（读条 2.0s，出首领核心、暗金 1~2 件、技能书、裂隙钥匙）
  G.corpses.push({
    x: m.x, y: m.y, z: m.z,
    role: 'boss',
    name: m.def.name + '的遗骸',
    channel: 2.0,
    looted: false,
    lI: 32, lCol: 0xffa838, lx: m.x, ly: m.y + 0.8, lz: m.z, lseed: rnd() * 9,
  });

  removeArpgMonster(m);
  BUS.emit('game:bossDefeated', { x: m.x, z: m.z });
}
