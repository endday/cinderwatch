import * as THREE from '../core/three.js';
import { PI, TAU, sat, rnd, rr, clamp } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { calcArmorMitigation, calcXpNext } from '../core/formulas.js';
import { MON, ELITE_AFFIXES, SKEL_EYE, OGRE_EYE, BUG_EYE, EYES } from '../data/monsters.js';
import { CAM } from '../render/camera.js';
import { FX, lightFlash, fxSparks, fxDust, fxExplosion, fxBolt, fxEmbers, fxTimed, addFlame, removeFlame } from '../render/fx.js';
import { KIT, SPEC, rigHuman, rigRat, rigSlime, addDebris, shatter } from '../render/rig.js';
import { rigSpider, rigWolf, rigWraith, rigWisp, rigToad } from '../render/bestiary.js';
import { G } from './state.js';
import { fogLiveAt } from './fog.js';
import { surfaceY } from './physics.js';
import { spawnLoot, spawnHealthOrb } from './loot.js';
import { rollItem, recalcHeroStats } from './inventory.js';
import { openSkillChoice } from './skill-tree.js';
import { addFloater, spawnDamageNumber } from './combat-text.js';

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
  const each = goldAmount / count;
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
      const gold = Math.round((16 + G.level * 8) * rr(0.85, 1.35));
      dropArpgCoins(ch.x, ch.y + 0.4, ch.z, gold, 5);
      if (rnd() < 0.45) spawnHealthOrb(ch.x, ch.y, ch.z, 0.25);
      if (rnd() < 0.42) {
        const rar = rnd() < 0.14 ? 'legendary' : (rnd() < 0.52 ? 'rare' : 'magic');
        spawnLoot(ch.x, ch.y, ch.z, rollItem(G.level, rar));
      }
      addFloater(ch.x, ch.y + 1.2, ch.z, '开启宝箱', '#f4c842', 1.05);
    }
  }
}

export function performHeroMeleeHit(arcDeg, reachMul, dmgMul, knockMul = 1.0) {
  const h = G.hero;
  const reach = h.stats.reach * reachMul;
  const halfCos = Math.cos((arcDeg * 0.5) * PI / 180);
  const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);

  const rx = Math.cos(CAM.yaw), rz = -Math.sin(CAM.yaw);
  const se = Math.sin(CAM.elev), ux = -se * Math.sin(CAM.yaw), uz = -se * Math.cos(CAM.yaw);
  const rot = Math.atan2(fx * ux + fz * uz, fx * rx + fz * rz);
  const isFire = h.stats.fireDmg > 0.1 || h.stats.powers.has('ember');
  const isStorm = h.stats.shockDmg > 0.1 || h.stats.powers.has('storm');
  const isFrost = h.stats.frostDmg > 0.1 || h.stats.powers.has('frost');
  const sr = isFire ? 2.8 : isStorm ? 1.1 : isFrost ? 0.9 : 2.3;
  const sg = isFire ? 1.25 : isStorm ? 1.8 : isFrost ? 1.9 : 2.15;
  const sb = isFire ? 0.35 : isStorm ? 2.9 : isFrost ? 2.7 : 1.75;
  const sz = reach * (arcDeg > 240 ? 2.05 : 1.55);
  fxTimed(7, h.x + fx * (arcDeg > 240 ? 0.1 : 0.7), h.y + 0.9, h.z + fz * (arcDeg > 240 ? 0.1 : 0.7), sz, sz, sr, sg, sb, 0.95, 0.22, { rot });
  BUS.emit('sfx', { name: 'slash', x: h.x, z: h.z, gain: 0.75, p: rnd() });

  breakChestsAround(h.x + fx * (arcDeg > 240 ? 0 : 0.8), h.z + fz * (arcDeg > 240 ? 0 : 0.8), reach);

  const warcryMul = h.buffs.warcry > 0 ? 1.38 : 1.0;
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
    const dealt = hitArpgMonster(m, h.stats.dmg * dmgMul * warcryMul, 'sword', nx * knockMul, nz * knockMul);
    hits++;

    h.mana = Math.min(h.maxMana, h.mana + 9);

    if (dealt > 0 && h.stats.lifesteal > 0) {
      const leech = Math.max(1, Math.round(dealt * h.stats.lifesteal));
      h.hp = Math.min(h.maxHp, h.hp + leech);
    }
    if (h.stats.powers.has('frost') || h.stats.frostDmg > 0.1) {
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
    if (h.stats.powers.has('storm') && rnd() < 0.38) {
      const near = G.mons.find(o => o !== m && !o.dead && o.hp > 0 && Math.hypot(o.x - m.x, o.z - m.z) < 4.8);
      if (near) {
        fxBolt([m.x, m.y + m.hitH, m.z], [near.x, near.y + near.hitH, near.z], 0.22, [0.55, 0.9, 2.0], 0.08);
        hitArpgMonster(near, h.stats.dmg * 0.7, 'shock', 0, 0);
      }
    }
  }

  if (hits > 0) {
    h.outOfCombatT = 0;
    FX.shake = Math.min(0.85, FX.shake + (h.combo === 3 || arcDeg > 240 ? 0.28 : 0.12));
  }
}

export function pickMonsterAt(wx, wz, screenX, screenY, projectFn = null) {
  let best = null;
  let bestScore = 1e9;
  for (const m of G.mons) {
    if (m.dead || m.hp <= 0 || m.dying > 0) continue;
    if (fogLiveAt(m.x, m.z) < 0.14 && !m.aggro) continue;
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

export function hitHero(dmg, kx, kz) {
  const h = G.hero;
  if (!h || h.dead || h.invuln > 0 || h.skillChoice || G.phase !== 'play') return;
  const mitigation = calcArmorMitigation(h.stats.armor);
  const taken = Math.max(2, Math.round(dmg * mitigation));
  h.hp -= taken;
  h.flash = 1;
  h.flinch = 0.85;
  h.invuln = 0.18;
  h.outOfCombatT = 0;
  BUS.emit('ui:hurt', 0.9);
  FX.shake = Math.min(1.0, FX.shake + 0.35);
  h.vx += (kx || 0) * 3.8;
  h.vz += (kz || 0) * 3.8;
  BUS.emit('sfx', { name: 'clash', x: h.x, z: h.z, gain: 0.8, p: rnd() });
  spawnDamageNumber(h, taken, { isHero: true });

  if (h.stats.powers.has('thorns')) {
    for (const m of G.mons) {
      if (!m.dead && m.hp > 0 && Math.hypot(m.x - h.x, m.z - h.z) < 3.5) {
        fxBolt([h.x, h.y + 0.9, h.z], [m.x, m.y + m.hitH, m.z], 0.18, [1.8, 1.4, 0.5], 0.06);
        hitArpgMonster(m, h.stats.dmg * 0.65, 'shock', m.x - h.x, m.z - h.z);
      }
    }
  }

  if (h.hp <= 0) {
    h.hp = 0;
    h.dead = true;
    h.alive = false;
    G.slowmo = 0.9;
    shatter(e => rigHuman(KIT.foot, SPEC.foot, e), h, [0, 2.0, 0], { spread: 1.8, life: 1.4 });
    BUS.emit('sfx', { name: 'footmanDie', x: h.x, z: h.z, gain: 1.1 });
    BUS.emit('game:heroDied');
  }
}

export function gainXp(amount) {
  const h = G.hero;
  if (!h || h.dead) return;
  h.xp += amount;
  while (h.xp >= h.xpNext) {
    h.xp -= h.xpNext;
    h.lvl++;
    h.xpNext = calcXpNext(h.lvl);
    recalcHeroStats(h, true);
    h.potions = Math.min(h.maxPotions, h.potions + 1);
    h.pendingPicks++;
    BUS.emit('sfx', { name: 'horn', x: h.x, z: h.z, gain: 0.7 });
    lightFlash(h.x, h.y + 1.5, h.z, 0xffd260, 520, 0.65, 22);
    fxTimed(4, h.x, h.y + 0.1, h.z, 6.2, 6.2, 2.4, 1.85, 0.5, 0.95, 0.65, { ground: true });
    fxEmbers(h.x, h.y + 0.5, h.z, 32, 0.8, 1.0, 0.8, 0.25);
    addFloater(h.x, h.y + 2.2, h.z, '升级! Lv.' + h.lvl, '#ffe27a', 1.4);
  }
  if (h.pendingPicks > 0 && !h.skillChoice) openSkillChoice();
}

export function spawnArpgMonster(type, x, z, o = {}) {
  const B = G.B, def = MON[type];
  if (!def) return null;
  const floorHpMul = 1 + G.level * 0.48;
  const floorDmgMul = 1 + G.level * 0.28;
  const elite = !!o.elite;
  const affixes = o.affixes || [];
  const hpMul = (o.hpMul || 1) * floorHpMul * (elite ? 2.6 : 1);
  const dmgMul = floorDmgMul * (elite ? 1.35 : 1);
  const sc = def.scale * (elite ? 1.30 : rr(0.95, 1.06));
  const bt = B.bio.tints;

  const isSwift = affixes.includes('swift');
  const m = {
    type, def, elite, affixes,
    packId: o.packId || 0,
    hp: Math.round(def.hp * hpMul),
    maxHp: Math.round(def.hp * hpMul),
    dmg: Math.round(def.dmg * dmgMul),
    x, y: surfaceY(B, x, z), z,
    vx: 0, vz: 0, yaw: rnd() * TAU,
    ph: rnd() * 6, mv: 0,
    spdMul: rr(0.94, 1.08) * (isSwift ? 1.35 : 1.0),
    atkSpdMul: isSwift ? 1.32 : 1.0,
    slowT: 0, slowF: 0,
    flash: 0, flinch: 0,
    atk: -1, cd: rr(0.2, 0.6), struck: false,
    teleT: 0, teleDur: 0, teleR: 0, teleKind: null,
    affixT: rr(1.8, 3.8), moltenT: 0.4, shockCd: 0,
    bossPhase2: false, bossBarrageT: 5.5,
    aggro: !!o.aggro || !!def.boss,
    hop: rnd(), rad: def.rad * (elite ? 1.2 : 1), mass: def.mass * (elite ? 2.2 : 1),
    hitH: def.hitH * (elite ? 1.2 : 1),
    scale: sc,
    dead: false, dying: 0, alive: true,
    tint: elite ? [1.55, 1.18, 0.55] : ((bt && bt[type]) || def.tint || null),
    torch: false, flame: null,
    lI: elite ? 28 : (def.glow || 0),
    lCol: elite ? 0xffb840 : (B.bio.wispHex || 0xb0a0ff),
    lx: x, ly: 1, lz: z, lseed: rnd() * 9,
    step: 0, cast: 0, sumN: 0, sumT: def.summon ? def.summon.every * 0.6 : 0,
    countsForFloor: o.countsForFloor !== false,
  };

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

export function aggroPack(packId) {
  if (!packId) return;
  for (const m of G.mons) {
    if (!m.dead && m.packId === packId) m.aggro = true;
  }
}

export function removeArpgMonster(m) {
  m.dead = true;
  m.alive = false;
  if (m.flame) { removeFlame(m.flame); m.flame = null; }
}

export function hitArpgMonster(m, rawDmg, kind, dx, dz, bonusCrit = 0) {
  if (m.dead || m.hp <= 0 || m.dying > 0) return 0;
  const h = G.hero;
  m.aggro = true;
  if (m.packId) aggroPack(m.packId);

  let dmg = rawDmg;
  let isCrit = false;
  const critChance = (h ? h.stats.crit : 0.08) + (h && h.buffs.warcry > 0 ? 0.18 : 0) + (h && h.buffs.frenzy > 0 ? 0.22 : 0) + bonusCrit;
  if (rnd() < critChance) {
    isCrit = true;
    dmg *= h ? h.stats.critMul : 1.75;
  }
  if (m.def.armor && kind === 'sword') dmg *= m.def.armor;
  if (m.affixes && m.affixes.includes('juggernaut')) dmg *= 0.68;
  dmg = Math.max(1, Math.round(dmg * rr(0.92, 1.08)));

  m.hp -= dmg;
  m.flash = 1;
  m.flinch = m.def.boss || (m.affixes && m.affixes.includes('juggernaut')) ? 0.18 : 0.85;

  const kbRes = (m.affixes && m.affixes.includes('juggernaut')) ? 0.25 : 1.0;
  const kb = ((kind === 'blast' ? 8.0 : kind === 'sword' ? 4.8 : 2.6) / Math.sqrt(m.mass)) * kbRes;
  m.vx += (dx || 0) * kb;
  m.vz += (dz || 0) * kb;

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
    : (kind === 'frost' ? 'frost' : 'phys'));
  spawnDamageNumber(m, dmg, { isCrit, kind: dmgKind, isKill: m.hp <= 0 });

  fxSparks(m.x, m.y + m.hitH, m.z, isCrit ? 9 : 4, isCrit ? 5.0 : 3.4, isCrit ? 3.2 : 2.5, isCrit ? 2.4 : 1.7, 0.7, { size: 0.055, grav: 8 });
  if (isCrit) BUS.emit('sfx', { name: 'clash', x: m.x, z: m.z, gain: 0.75, p: 0.8 });

  if (m.hp <= 0) killArpgMonster(m, kind, dx, dz);
  return dmg;
}

export function killArpgMonster(m, kind, dx, dz) {
  const B = G.B, def = m.def, sc = m.scale, dth = def.death;
  if (def.boss) {
    m.dying = 1.65; m.hp = 0; G.slowmo = 1.25;
    BUS.emit('sfx', { name: 'roar', x: m.x, z: m.z, gain: 1.1, p: 1 });
    return;
  }

  G.slain++;
  if (m.countsForFloor) G.floorSlain++;
  if (m._memRef) {
    m._memRef.alive = false;
    m._memRef.inst = null;
  }
  gainXp(Math.round(def.xp * (m.elite ? 2.6 : 1) * (1 + G.level * 0.25)));

  if (G.hero && G.hero.equip.helm && G.hero.equip.helm.legendaryPower === 'vamp') {
    G.hero.hp = Math.min(G.hero.maxHp, G.hero.hp + Math.round(G.hero.maxHp * 0.06));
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
  else if (dth === 'flesh') { shatter(e => rigMonster(e), m, [ix, 1.6 * up, iz], { spread: 1.6, life: 0.75, up }); BUS.emit('sfx', { name: 'squelch', x: m.x, z: m.z, gain: 0.7, p: 0.5 }); FX.decals.add(B.heightAt, m.x, m.z, 0.6 * sc + 0.2, 0.04, 0.012, 0.012, 0.65, 18); }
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

  const gold = Math.round(def.gold * (m.elite ? 3.2 : 1) * (1 + G.level * 0.2));
  dropArpgCoins(m.x, m.y + 0.4, m.z, gold, m.elite ? 10 : clamp(Math.round(gold / 4), 1, 5));

  if (m.elite || rnd() < 0.16) spawnHealthOrb(m.x, m.y, m.z, m.elite ? 0.3 : 0.2);
  if (m.elite) {
    const r = rnd() < 0.28 ? 'legendary' : (rnd() < 0.74 ? 'rare' : 'magic');
    spawnLoot(m.x, m.y, m.z, rollItem(G.level, r));
  } else if (rnd() < 0.20) {
    spawnLoot(m.x, m.y, m.z, rollItem(G.level));
  }

  removeArpgMonster(m);
}

export function finishArpgBoss(m) {
  G.slain++;
  G.bossDown = true;
  G.bossAlive = false;
  gainXp(Math.round(m.def.xp * (1 + G.level * 0.3)));

  shatter(e => rigMonster(e), m, [0, 2.8, 0], { spread: 3.6, up: 1.5, life: 1.6, hold: 0.22 });
  fxDust(m.x, m.y + 0.2, m.z, 26, 2.4, { speed: 4.5, life: 1.6 });
  fxExplosion(m.x, m.y + 1.0, m.z, 1.15);
  FX.shake = 1.2;
  FX.decals.add(G.B.heightAt, m.x, m.z, 2.8, 0.02, 0.017, 0.015, 0.85, 60);
  BUS.emit('sfx', { name: 'bossDie', x: m.x, z: m.z, gain: 1.2, p: 1 });

  dropArpgCoins(m.x, m.y + 1.2, m.z, Math.round(m.def.gold * (1 + G.level * 0.35)), 24);
  spawnHealthOrb(m.x + 0.8, m.y, m.z, 0.35);
  spawnHealthOrb(m.x - 0.8, m.y, m.z, 0.35);
  spawnLoot(m.x, m.y + 0.5, m.z, rollItem(G.level, 'rare'));
  spawnLoot(m.x, m.y + 0.6, m.z, rollItem(G.level, rnd() < 0.65 ? 'legendary' : 'rare'));
  if (G.hero) G.hero.potions = Math.min(G.hero.maxPotions, G.hero.potions + 1);

  removeArpgMonster(m);
  BUS.emit('game:bossDefeated', { x: m.x, z: m.z });
}
