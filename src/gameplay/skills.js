import { PI, TAU, HPI, clamp, rnd, rr, dist2 } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { calcSkillCooldown } from '../core/formulas.js';
import { SKILLS, skillMaxCharges } from '../data/skills.js';
import { WEAPON_TYPES, CONSUMABLES, OIL_IDS } from '../data/items.js';
import { BH } from '../world/constants.js';
import { FX, lightFlash, fxDust, fxSparks, fxEmbers, fxBolt, fxTimed } from '../render/fx.js';
import { G } from './state.js';
import { surfaceY, resolveMove } from './physics.js';
import { hitArpgMonster, breakChestsAround, performHeroMeleeHit } from './combat.js';
import { addFloater } from './combat-text.js';
import { consumeBagItem, countBagConsumable, weaponClassOf, heroSkillMaxCharges } from './inventory.js';
import { cancelChannel, STAMINA_REGEN_DELAY } from './hero.js';

export { heroSkillMaxCharges };

export function spendStamina(h, cost) {
  if (!h || cost <= 0) return true;
  if (h.stamina < cost) {
    BUS.emit('ui:manaDeny', 0.6);
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.45 });
    addFloater(h.x, h.y + 1.85, h.z, '耐力不足', '#f2b844', 0.95);
    return false;
  }
  h.stamina = Math.max(0, h.stamina - cost);
  h.staminaDelay = STAMINA_REGEN_DELAY;
  if (h.stamina <= 0.01) h.staminaExhausted = true;
  return true;
}

// 推撞（V1.3 7.6）：远程/法术贴身 2.2m 自动触发，耗耐 25，冷却 1.2s，击退 4.5m 并打断敌人蓄力重击
export function triggerShove(h, targetMon) {
  if (!h || !targetMon) return false;
  if ((h.shoveCd || 0) > 0) return false;
  const free = !!(h.buffs && h.buffs.freeShove);
  if (!free && (h.staminaExhausted || !spendStamina(h, 25))) return false;
  if (free) h.buffs.freeShove = false;
  h.shoveCd = 1.2;
  const dx = targetMon.x - h.x, dz = targetMon.z - h.z, d = Math.hypot(dx, dz) || 1;
  const nx = dx / d, nz = dz / d;
  h.yaw = Math.atan2(nx, nz);
  const wDef = (h.stats && h.stats.weaponDef) || WEAPON_TYPES.sword;
  const hasCloak = !!(h.stats && h.stats.powers && h.stats.powers.has('shove_stun'));
  const dmg = h.stats.dmg * (wDef.dmgScale || 1) * 0.30 * (hasCloak ? 3.0 : 1.0);
  // 打断怪正在蓄力的重击前摇
  if (targetMon.teleT > 0 && targetMon.teleKind !== 'explode') {
    targetMon.teleT = 0;
    targetMon.teleKind = null;
    addFloater(targetMon.x, targetMon.y + targetMon.hitH + 0.6, targetMon.z, '打断!', '#ffe078', 1.1);
  }
  if (hasCloak) {
    targetMon.stunT = Math.max(targetMon.stunT || 0, 1.0);
  }
  const kbMul = 1 + ((h.stats && h.stats.shoveMul) || 0);
  hitArpgMonster(targetMon, dmg, 'blunt', nx * 3.8 * kbMul, nz * 3.8 * kbMul, 0, { shove: true });
  // 额外直接推开约 4.5 米（受质量与铁壁护手修正）
  const push = (4.5 * kbMul) / Math.max(1, Math.sqrt((targetMon.mass || 1) * 0.5));
  if (G.B) resolveMove(G.B, targetMon, targetMon.x + nx * push, targetMon.z + nz * push);
  BUS.emit('sfx', { name: 'clash', x: h.x, z: h.z, gain: 0.75, p: 0.4 });
  const shoveNoise = Math.max(2, 8 * (1 - ((h.stats && h.stats.noiseRed) || 0)));
  BUS.emit('noise', { x: h.x, z: h.z, r: shoveNoise, kind: 'shove' });
  fxDust(targetMon.x, targetMon.y + 0.15, targetMon.z, 8, 0.9, { speed: 2.8 });
  addFloater(h.x, h.y + 1.85, h.z, free ? '免费推撞' : '推撞', '#d6c6ac', 0.95);
  return true;
}

export function triggerHeroAttack(aimX, aimZ, noLunge = false, opts = {}) {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play') return false;
  if (h.dodgeT > 0 || h.spinT > 0 || h.chargeT > 0 || G.channel) return false;
  if (h.atk >= 0) {
    if (h.atk > 0.55) h.atkBuffer = 0.22;
    return false;
  }

  const wDef = (h.stats && h.stats.weaponDef) || WEAPON_TYPES.sword;
  const style = wDef.style || 'melee';
  const charged = !!opts.charged;

  // 远程/法术贴身 2.2m 自动触发推撞
  if (style !== 'melee' && G.scene === 'raid') {
    let near = null, nd = 2.25;
    for (const m of G.mons) {
      if (!m || m.dead || m.hp <= 0 || m.dying > 0) continue;
      const d = Math.hypot(m.x - h.x, m.z - h.z) - (m.rad || 0.3);
      if (d < nd) { nd = d; near = m; }
    }
    if (near && Math.hypot(aimX - near.x, aimZ - near.z) < 2.6) {
      return triggerShove(h, near);
    }
  }

  const dx = aimX - h.x, dz = aimZ - h.z;
  const baseYaw = Math.hypot(dx, dz) > 0.1 ? Math.atan2(dx, dz) : h.yaw;
  h.yaw = baseYaw;

  // 力竭减速（耐力 < 15 攻速 ×0.6）+ 近战/远程攻速词条
  const exhaustMul = h.stamina < 15 ? 0.6 : 1.0;
  const frenzyMul = h.buffs.frenzy > 0 ? 1.25 : 1.0;
  const statSpd = style === 'ranged' ? (h.stats.rangedAtkSpd || 0) : (style === 'melee' ? (h.stats.atkSpd || 0) : 0);
  const spdMul = (1 + clamp(((h.equip.weapon && h.equip.weapon.spd) || 0) + statSpd, -0.1, 0.35)) * frenzyMul * exhaustMul;
  const noiseScale = 1 - ((h.stats && h.stats.noiseRed) || 0);
  const powers = (h.stats && h.stats.powers) || new Set();

  // ---- 远程（短弓 / 重弩）----
  if (style === 'ranged') {
    if (G.scene === 'raid' && !consumeBagItem(h, 'arrow', 1)) {
      BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
      addFloater(h.x, h.y + 1.85, h.z, '箭矢耗尽', '#ff8a7a', 1.0);
      return false;
    }
    // 散布：蓄力箭 0°；停步 >=0.3s ±1°；潜行 ±3°；移动 ±8°（稳固后缀缩小散布）
    const spreadDeg = (charged ? 0 : (h.stillT >= 0.3 ? 1 : (h.stealth ? 3 : 8))) * (1 - ((h.stats && h.stats.spreadRed) || 0));
    const spreadRad = (spreadDeg * PI / 180) * rr(-1, 1);
    const a = baseYaw + spreadRad;
    const sx = Math.sin(a), sz = Math.cos(a);
    const range = (h.stats.reach || wDef.reach || 16) + (h.stats.rangeBonus || 0);
    const projSpd = charged ? 25.0 : 21.0;
    const stationaryMul = (powers.has('stationary_ranged') && (h.stillT || 0) >= 1.0) ? 1.25 : 1.0;
    const isStealthSnipe = powers.has('stealth_snipe') && h.stealth && !h._stealthShotUsed;
    if (isStealthSnipe) h._stealthShotUsed = true;
    const dmg = h.stats.dmg * (wDef.dmgScale || 0.9) * (h.buffs.warcry > 0 ? 1.35 : 1.0) * stationaryMul * (isStealthSnipe ? 2.0 : 1.0);
    const pierceLeft = powers.has('pierce_shield')
      ? Math.max(99, h.stats.pierce || 0)
      : ((h.stats.pierce || 0) + (powers.has('set_hawkeye_4') && charged ? 1 : 0));
    G.proj.push({
      friendly: true, kind: 'arrow',
      x: h.x + sx * 0.55, y: h.y + 0.9, z: h.z + sz * 0.55,
      ox: h.x, oz: h.z, maxRange: range,
      vx: sx * projSpd, vz: sz * projSpd,
      dmg, charged, heavy: charged,
      pierceLeft, hitSet: new Set(),
      ignoreFrontShield: powers.has('pierce_shield'),
      farEagle: powers.has('far_eagle'),
      life: (range + 8) / projSpd,
      col: isStealthSnipe ? [1.2, 2.0, 3.4] : (charged ? [3.4, 2.45, 0.75] : [2.4, 2.1, 1.3]),
      rad: charged ? 0.36 : 0.28,
    });
    if (charged) {
      fxSparks(h.x + sx * 0.65, h.y + 1.0, h.z + sz * 0.65, 8, 3.8, 3.2, 2.3, 0.7, { size: 0.055, grav: 2, life: 0.45 });
    }
    const rapidMul = powers.has('rapid_xbow') ? 0.60 : 1.0;
    h.atkDur = ((wDef.interval || 0.75) * rapidMul) / Math.max(0.4, spdMul);
    h.atk = 0;
    h.struck = true; // 投射物已发出，不触发近战挥砍
    h.outOfCombatT = 0;
    BUS.emit('sfx', { name: 'bow', x: h.x, z: h.z, gain: 0.75, p: charged ? 0.9 : 0.6 });
    const rNoise = isStealthSnipe ? 0 : Math.max(1.5, (wDef.noise || 16) * (powers.has('quiet_shot') ? 0.5 : 1) * noiseScale);
    if (rNoise > 0) BUS.emit('noise', { x: h.x, z: h.z, r: rNoise, kind: 'ranged' });
    return true;
  }

  // ---- 法杖 / 魔典（普攻法术弹，耗耐力 6）----
  if (style === 'spell') {
    if (!spendStamina(h, wDef.stamina || 6)) return false;
    const spreadDeg = h.stillT >= 0.3 ? 1 : (h.stealth ? 3 : 6);
    const a = baseYaw + (spreadDeg * PI / 180) * rr(-1, 1);
    const sx = Math.sin(a), sz = Math.cos(a);
    const range = (h.stats.reach || wDef.reach || 13) + (h.stats.rangeBonus || 0);
    const elem = (h.equip.weapon && h.equip.weapon.elem) || 'storm';
    const projKind = elem === 'ember' ? 'fire' : (elem === 'frost' ? 'frost' : 'shock');
    const elemBonus = elem === 'ember' ? (h.stats.fireDmg || 0) : (elem === 'frost' ? (h.stats.frostDmg || 0) : (h.stats.shockDmg || 0));
    const col = elem === 'ember' ? [2.8, 1.1, 0.3] : (elem === 'frost' ? [0.7, 1.9, 2.9] : [0.7, 1.4, 2.9]);
    const dmg = h.stats.dmg * (wDef.dmgScale || 0.8) * (1 + (h.stats.spellBoltDmg || 0) + elemBonus) * (h.buffs.warcry > 0 ? 1.35 : 1.0);
    G.proj.push({
      friendly: true, kind: 'spellbolt', dmgKind: projKind,
      x: h.x + sx * 0.55, y: h.y + 0.95, z: h.z + sz * 0.55,
      ox: h.x, oz: h.z, maxRange: range,
      vx: sx * 17.5, vz: sz * 17.5,
      ricochet: powers.has('spell_ricochet'),
      emberBurn: powers.has('ember'),
      frostFreeze: powers.has('frost_freeze'),
      hitSet: new Set(),
      dmg, life: (range + 6) / 17.5, col, rad: 0.34,
    });
    h.atkDur = (wDef.interval || 0.6) / Math.max(0.4, spdMul);
    h.atk = 0;
    h.struck = true;
    h.outOfCombatT = 0;
    BUS.emit('sfx', { name: 'zap', x: h.x, z: h.z, gain: 0.55, p: 0.7 });
    BUS.emit('noise', { x: h.x, z: h.z, r: Math.max(2, (wDef.noise || 12) * noiseScale), kind: 'spell' });
    return true;
  }

  // ---- 近战轻击 / 蓄力重击 ----
  const stamCost = charged ? 35 : (wDef.stamina || 16);
  if (!spendStamina(h, stamCost)) return false;
  if (charged) {
    h.combo = 1;
    h.comboReset = 0;
  } else {
    h.combo = (h.comboReset > 0) ? ((h.combo % 3) + 1) : 1;
    h.comboReset = 1.65;
  }
  h.atkCharged = charged;
  h.atkDur = ((wDef.interval || 0.75) * (charged ? 1.15 : 1.0)) / Math.max(0.4, spdMul);
  h.atk = 0;
  h.struck = false;
  h.outOfCombatT = 0;
  BUS.emit('noise', { x: h.x, z: h.z, r: Math.max(2, (charged ? 14 : (wDef.noise || 8)) * noiseScale), kind: charged ? 'heavy' : 'melee' });
  if (!noLunge) {
    const lungeSpd = charged ? 4.4 : (h.combo === 3 ? 3.2 : 2.2);
    h.vx += Math.sin(h.yaw) * lungeSpd;
    h.vz += Math.cos(h.yaw) * lungeSpd;
  }
  return true;
}

export function triggerHeroDodge(dirX, dirZ) {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play') return false;
  if (h.dodgeT > 0 || h.dodgeCd > 0) return false;
  if (h.staminaExhausted || !spendStamina(h, 25)) return false;

  // 翻滚立刻打断蓄力和读条（药水不扣、箱子保一半进度）
  h.charging = false;
  h.chargeReady = false;
  h.atkHoldT = 0;
  h.chargeBurstT = 0;
  h.chargePartAcc = 0;
  if (G.channel) cancelChannel(true, true);

  let dx = dirX, dz = dirZ;
  const len = Math.hypot(dx, dz);
  if (len > 0.05) { dx /= len; dz /= len; }
  else { dx = Math.sin(h.yaw); dz = Math.cos(h.yaw); }
  h.dodgeDx = dx; h.dodgeDz = dz;
  h.yaw = Math.atan2(dx, dz);
  h.dodgeT = h.dodgeDur;
  h.invuln = Math.max(h.invuln, 0.34 + ((h.stats && h.stats.dodgeInvuln) || 0));
  h.dodgeCd = 0.9 * (h.stats.cdr || 1) * (1 - ((h.stats && h.stats.dodgeCdRed) || 0));
  if (h.stats && h.stats.powers && h.stats.powers.has('evasion_crit')) {
    h.buffs.evasionCrit = 2.0;
  }
  h.atk = -1;
  h.moveTarget = null;
  h.targetMon = null;
  BUS.emit('sfx', { name: 'slash', x: h.x, z: h.z, gain: 0.55, p: 0.9 });
  BUS.emit('noise', { x: h.x, z: h.z, r: Math.max(2, 6 * (1 - ((h.stats && h.stats.noiseRed) || 0))), kind: 'dodge' });
  fxDust(h.x, h.y + 0.1, h.z, 7, 0.8, { speed: 2.5 });
  fxTimed(4, h.x, h.y + 0.08, h.z, 1.8, 1.8, 1.2, 1.3, 1.6, 0.55, 0.25, { ground: true });
  return true;
}

// 刷新法术记忆次数（进局出发或回基地时回满）
export function refillSkillCharges(h) {
  if (!h || !h.skillSlots) return;
  if (!h.skillCharges) h.skillCharges = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const sl = h.skillSlots[i];
    h.skillCharges[i] = sl ? heroSkillMaxCharges(h, sl.id, sl.rank || 1) : 0;
  }
}

export function castSkillSlot(slotIdx, aimX, aimZ) {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play' || h.skillChoice || G.channel) return false;
  const slot = h.skillSlots[slotIdx];
  if (!slot) return false;
  const def = SKILLS[slot.id];
  if (!def) return false;
  if (h.skillCds[slotIdx] > 0.02) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.45 });
    return false;
  }

  const rank = slot.rank || 1;
  // 按技能类型扣资源：法术扣记忆次数；近战/通用扣耐力；远程只看冷却
  if (def.type === 'spell') {
    if (!h.skillCharges) refillSkillCharges(h);
    if ((h.skillCharges[slotIdx] || 0) <= 0) {
      BUS.emit('ui:manaDeny', 0.75);
      BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.55 });
      addFloater(h.x, h.y + 1.85, h.z, '记忆次数耗尽', '#6eb4ff', 1.0);
      return false;
    }
    h.skillCharges[slotIdx]--;
    h.castSlowT = 0.30;
  } else if ((def.stamina || 0) > 0) {
    if (!spendStamina(h, def.stamina)) return false;
  }

  h.skillCds[slotIdx] = calcSkillCooldown(def, rank, h.stats.cdr || 1);
  h.outOfCombatT = 0;
  h.charging = false; h.chargeReady = false; h.atkHoldT = 0; h.chargeBurstT = 0; h.chargePartAcc = 0;
  BUS.emit('noise', { x: h.x, z: h.z, r: def.noise || 18, kind: 'skill' });

  const dx = aimX - h.x, dz = aimZ - h.z;
  const dl = Math.hypot(dx, dz) || 1;
  const nx = dx / dl, nz = dz / dl;
  // V1.3 7.8：非法术武器在 2、3 槽施放伤害法术按 65% 折算（护盾/控制类不打折）
  const spellWeaponFactor = (def.type === 'spell' && h.stats.weaponStyle !== 'spell' && slot.id !== 'barrier') ? 0.65 : 1.0;
  const rankDmgMul = (1 + (rank - 1) * 0.18 + (h.stats.skillBonus || 0)) * spellWeaponFactor;

  const aoeMul = 1 + ((h.stats && h.stats.aoeMul) || 0);
  const powers = (h.stats && h.stats.powers) || new Set();

  if (slot.id === 'whirlwind') {
    h.spinT = 0.48;
    h.spinHit1 = false; h.spinHit2 = false; h.spinHit3 = false;
    h.spinRank = rank;
    h.atk = -1;
    BUS.emit('sfx', { name: 'slash', x: h.x, z: h.z, gain: 0.95, p: 0.2 });
    fxEmbers(h.x, h.y + 0.6, h.z, 16, 0.8);
  } else if (slot.id === 'cleave') {
    // 巨剑武技：裂地斩（6 米冲击波，220% 斩击伤害并击退；焚烬者留下 4 秒火径）
    h.yaw = Math.atan2(nx, nz);
    const len = 6.0 * aoeMul;
    const dmg = h.stats.dmg * 2.2 * rankDmgMul;
    BUS.emit('sfx', { name: 'slash', x: h.x, z: h.z, gain: 1.0, p: 0.15 });
    FX.shake = Math.min(0.9, FX.shake + 0.35);
    for (let k = 1; k <= 4; k++) {
      const px = h.x + nx * (k * 1.45 * aoeMul), pz = h.z + nz * (k * 1.45 * aoeMul);
      const py = surfaceY(G.B, px, pz);
      fxTimed(4, px, py + 0.12, pz, 2.2 * aoeMul, 2.2 * aoeMul, 2.6, 1.35, 0.4, 0.85, 0.32, { ground: true });
      if (powers.has('ember')) {
        G.hazards.push({
          kind: 'heroFirePool',
          x: px, y: py, z: pz,
          r: 1.45 * aoeMul, t: 4.0, maxT: 4.0, tick: 0.4,
          dmg: Math.max(4, Math.round(h.stats.dmg * 0.45 * (1 + (h.stats.fireDmg || 0)))),
        });
      }
    }
    for (const m of G.mons) {
      if (m.dead || m.hp <= 0 || m.dying > 0) continue;
      const vx = m.x - h.x, vz = m.z - h.z;
      const proj = vx * nx + vz * nz;
      if (proj < -0.5 || proj > len + m.rad) continue;
      const perp = Math.abs(vx * (-nz) + vz * nx);
      if (perp <= 1.35 * aoeMul + m.rad) {
        hitArpgMonster(m, dmg, powers.has('ember') ? 'fire' : 'sword', nx * 2.2, nz * 2.2, 0, { heavy: true });
      }
    }
    breakChestsAround(h.x + nx * 3, h.z + nz * 3, 2.5 * aoeMul);
  } else if (slot.id === 'skullcrush') {
    // 战锤武技：碎骨重击（250% 伤害，眩晕 1.5s 并破盾）
    h.yaw = Math.atan2(nx, nz);
    const dmg = h.stats.dmg * 2.5 * rankDmgMul;
    const cx = h.x + nx * 1.6, cz = h.z + nz * 1.6;
    const r = 2.4 * aoeMul;
    BUS.emit('sfx', { name: 'hammer', x: cx, z: cz, gain: 1.0, p: 0.25 });
    FX.shake = Math.min(1.0, FX.shake + 0.45);
    fxTimed(4, cx, surfaceY(G.B, cx, cz) + 0.1, cz, r * 1.85, r * 1.85, 2.5, 1.85, 0.5, 0.9, 0.4, { ground: true });
    fxDust(cx, h.y + 0.1, cz, 12, 1.3, { speed: 3.0 });
    for (const m of G.mons) {
      if (m.dead || m.hp <= 0 || m.dying > 0) continue;
      if (Math.hypot(m.x - cx, m.z - cz) <= r + m.rad) {
        m.stunT = Math.max(m.stunT || 0, 1.5);
        m.shieldBreakT = Math.max(m.shieldBreakT || 0, 2.5);
        if (m.teleT > 0 && m.teleKind !== 'explode') { m.teleT = 0; m.teleKind = null; }
        hitArpgMonster(m, dmg, 'blunt', nx * 2.0, nz * 2.0, 0, { heavy: true });
      }
    }
    breakChestsAround(cx, cz, r);
  } else if (slot.id === 'arrowrain') {
    // 短弓武技：箭雨（指针处 3.5m 落 7 支箭，各 70%）
    h.yaw = Math.atan2(nx, nz);
    const tx = clamp(aimX, -BH + 2, BH - 2), tz = clamp(aimZ, -BH + 2, BH - 2);
    const ty = surfaceY(G.B, tx, tz);
    const r = 3.5 * aoeMul;
    const nArrows = 6 + rank;
    const dmg = h.stats.dmg * 0.70 * rankDmgMul;
    BUS.emit('sfx', { name: 'bow', x: tx, z: tz, gain: 0.95, p: 0.65 });
    fxTimed(4, tx, ty + 0.1, tz, r * 2.1, r * 2.1, 0.6, 2.2, 1.1, 0.85, 0.55, { ground: true });
    for (let k = 0; k < nArrows; k++) {
      const a = rnd() * TAU, dd = rnd() * r;
      const ax = tx + Math.cos(a) * dd, az = tz + Math.sin(a) * dd;
      fxSparks(ax, ty + 0.5, az, 4, 2.5, 2.2, 2.0, 1.2, { size: 0.05 });
      for (const m of G.mons) {
        if (m.dead || m.hp <= 0 || m.dying > 0) continue;
        if (Math.hypot(m.x - ax, m.z - az) <= 1.2 + m.rad) {
          hitArpgMonster(m, dmg, 'pierce', 0, 0);
        }
      }
    }
  } else if (slot.id === 'shadowstep') {
    // 通用：影步（向指针瞬移 6m，2 秒内下一击 +50%）
    h.yaw = Math.atan2(nx, nz);
    const dist = Math.min(6.0, dl);
    let tx = h.x + nx * dist, tz = h.z + nz * dist;
    if (G.B && G.B.raycastOccluder) {
      const hitD = G.B.raycastOccluder(h.x, h.z, nx, nz, dist);
      if (hitD < dist) { tx = h.x + nx * Math.max(0.4, hitD - 0.5); tz = h.z + nz * Math.max(0.4, hitD - 0.5); }
    }
    fxDust(h.x, h.y + 0.3, h.z, 10, 0.9, { speed: 2.2 });
    resolveMove(G.B, h, tx, tz);
    h.buffs.shadowstep = 2.0;
    h.buffs.shadowstepBonus = 0.50 + (rank - 1) * 0.10;
    h.invuln = Math.max(h.invuln, 0.25);
    BUS.emit('sfx', { name: 'slash', x: h.x, z: h.z, gain: 0.7, p: 1.2 });
    fxTimed(4, h.x, h.y + 0.1, h.z, 2.4, 2.4, 1.5, 0.9, 2.8, 0.85, 0.35, { ground: true });
    addFloater(h.x, h.y + 1.9, h.z, '影步', '#d8b4ff', 1.1);
  } else if (slot.id === 'barrier') {
    // 法术：奥术屏障（3 秒护盾，吸收 120% 攻击力伤害）
    const absorb = Math.round(h.stats.dmg * (1.20 + (rank - 1) * 0.25));
    h.buffs.barrier = 3.0;
    h.buffs.barrierHp = absorb;
    BUS.emit('sfx', { name: 'ignite', x: h.x, z: h.z, gain: 0.75, p: 0.9 });
    fxTimed(4, h.x, h.y + 0.1, h.z, 3.6, 3.6, 0.6, 1.9, 2.9, 0.9, 0.45, { ground: true });
    addFloater(h.x, h.y + 1.9, h.z, '屏障 +' + absorb, '#80e0ff', 1.15);
  } else if (slot.id === 'storm') {
    const range = 10.5 * aoeMul;
    const maxTargets = 4 + rank + (powers.has('set_storm_4') ? 2 : 0);
    const targets = G.mons
      .filter(m => !m.dead && m.hp > 0 && Math.hypot(m.x - h.x, m.z - h.z) < range && (!G.B || !G.B.hasLineOfSight || G.B.hasLineOfSight(h.x, h.z, m.x, m.z)))
      .sort((a, b) => dist2(a.x, a.z, h.x, h.z) - dist2(b.x, b.z, h.x, h.z))
      .slice(0, maxTargets);
    BUS.emit('sfx', { name: 'zap', x: h.x, z: h.z, gain: 1.0, p: 0.5 });
    lightFlash(h.x, h.y + 1.4, h.z, 0x80c8ff, 440, 0.35, 18);
    fxTimed(4, h.x, h.y + 0.1, h.z, 7.2, 7.2, 0.55, 1.1, 2.5, 0.85, 0.42, { ground: true });
    FX.shake = Math.min(1.0, FX.shake + 0.35);
    const dmg = h.stats.dmg * (2.30 + h.stats.shockDmg) * rankDmgMul;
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
      vx: nx * 14.5, vz: nz * 14.5,
      dmg: h.stats.dmg * (3.0 + h.stats.fireDmg) * rankDmgMul,
      splash: (3.2 + rank * 0.35) * aoeMul, life: 1.15, col: [2.8, 1.15, 0.25], rad: 0.48,
    });
  } else if (slot.id === 'frostnova') {
    const r = (4.5 + rank * 0.40) * aoeMul;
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
      r: (4.0 + rank * 0.38) * aoeMul,
      dmg: h.stats.dmg * (4.0 + h.stats.fireDmg) * rankDmgMul,
    });
  }
  return true;
}

// V1.3 7.9：喝药改为 1.2 秒读条，期间移速 ×0.5，翻滚打断不扣药水
export function useHealthPotion() {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play' || G.channel) return false;
  const have = Math.max(h.potions || 0, countBagConsumable(h, 'potion'));
  if (have <= 0 || h.hp >= h.maxHp - 1) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    return false;
  }
  const dur = Math.max(0.25, (CONSUMABLES.potion.channel || 1.2) * (1 - ((h.stats && h.stats.potionSpd) || 0)));
  G.channel = {
    kind: 'potion',
    t: 0,
    dur,
    target: null,
    label: '饮用药水',
    noiseR: 3,
    noiseAcc: 0,
  };
  BUS.emit('noise', { x: h.x, z: h.z, r: 3, kind: 'potion' });
  return true;
}

// 点燃火把（快捷栏 T）：消耗 1 支火把，持续时间受火把续航词条加成
export function useTorch() {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play') return false;
  if (!consumeBagItem(h, 'torch', 1)) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.85, h.z, '没有火把', '#ffaa66', 0.95);
    return false;
  }
  const dur = Math.round((CONSUMABLES.torch.duration || 90) * (1 + ((h.stats && h.stats.torchDurMul) || 0)));
  h.torchT = dur;
  h.torch = true;
  BUS.emit('sfx', { name: 'ignite', x: h.x, z: h.z, gain: 0.75, p: 0.5 });
  addFloater(h.x, h.y + 1.85, h.z, '点燃火把（' + dur + '秒）', '#ffb860', 1.05);
  return true;
}

export function useWeaponOil(cid) {
  const h = G.hero;
  const def = CONSUMABLES[cid];
  if (!h || h.dead || G.phase !== 'play' || !def || !def.elem) return false;
  if (!consumeBagItem(h, cid, 1)) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.85, h.z, '没有' + def.name, '#ffaa66', 0.95);
    return false;
  }
  const dur = def.duration || 60;
  h.buffs.oilElem = def.elem;
  h.buffs.oilT = dur;
  const sfxName = def.elem === 'fire' ? 'ignite' : (def.elem === 'shock' ? 'zap' : 'splash');
  const fc = def.elem === 'fire' ? '#ff9442' : (def.elem === 'shock' ? '#7fd0ff' : '#9de6ff');
  const sc = def.elem === 'fire' ? [2.8, 1.1, 0.25] : (def.elem === 'shock' ? [0.65, 1.5, 3.0] : [0.65, 2.0, 3.0]);
  BUS.emit('sfx', { name: sfxName, x: h.x, z: h.z, gain: 0.75, p: 0.6 });
  fxSparks(h.x, h.y + 1.0, h.z, 12, 3.8, sc[0], sc[1], sc[2], { size: 0.055, grav: 3 });
  addFloater(h.x, h.y + 1.85, h.z, def.name + '（' + dur + '秒）', fc, 1.1);
  return true;
}

export function useHotbarSlot(idx) {
  const h = G.hero;
  if (!h) return false;
  const cid = (h.hotbar && h.hotbar[idx]) || (idx === 0 ? 'potion' : idx === 1 ? 'torch' : 'arrow');
  if (cid === 'potion') return useHealthPotion();
  if (cid === 'torch') return useTorch();
  if (OIL_IDS.includes(cid)) return useWeaponOil(cid);
  const arrows = countBagConsumable(h, 'arrow');
  const hasBow = !!((h.equip && h.equip.weapon && weaponClassOf(h.equip.weapon) === 'bow') || (h.equip && h.equip.weapon2 && weaponClassOf(h.equip.weapon2) === 'bow'));
  addFloater(h.x, h.y + 1.85, h.z, hasBow ? ('箭矢剩余 ' + arrows) : ('箭矢 ×' + arrows + '（需先装备短弓或重弩）'), hasBow ? '#9ef2b8' : '#ffd27a', 0.95);
  return false;
}
