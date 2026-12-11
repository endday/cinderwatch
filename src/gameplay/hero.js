import { PI, TAU, clamp, lerp, damp, angDamp, rnd } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { CONSUMABLES, newEquipState } from '../data/items.js';
import { FX, lightFlash, fxPart, fxSparks, fxDust, fxEmbers, fxBolt, fxTimed, addFlame, removeFlame } from '../render/fx.js';
import { KIT, SPEC, RIGOUT, rigHuman } from '../render/rig.js';
import { G } from './state.js';
import { surfaceY, resolveMove } from './physics.js';
import { nextItemUid, recalcHeroStats, consumeBagItem } from './inventory.js';
import { activateShrine } from './loot.js';
import { breakChestsAround, performHeroMeleeHit, hitArpgMonster, findNearestMonster } from './combat.js';
import { triggerHeroAttack } from './skills.js';
import { addFloater } from './combat-text.js';

export const CHARGE_ENTER_T = 0.22; // 按住超过 0.22 秒直接进入蓄力，不先出轻击
export const CHARGE_FULL_T = 0.60;  // 0.60 秒蓄满释放重击或蓄力箭
export const CHARGE_BURST_DUR = 0.28; // 蓄满闪光持续时间
export const STAMINA_REGEN_DELAY = 1.3; // 停止消耗 1.3 秒后开始回耐
export const STAMINA_REGEN_RATE = 18;   // 每秒回复 18 点耐力

const CHARGE_PALETTES = {
  fire:  { rgb: [2.4, 1.0, 0.25], readyRgb: [3.4, 1.55, 0.4], tint: [2.1, 1.05, 0.45], css: '#ff9640', readyCss: '#ffe090', hex: 0xff8a30 },
  storm: { rgb: [0.65, 1.45, 2.7], readyRgb: [1.1, 2.2, 3.6], tint: [0.85, 1.5, 2.3], css: '#68c8ff', readyCss: '#d4f4ff', hex: 0x70d0ff },
  frost: { rgb: [0.55, 1.7, 2.6], readyRgb: [1.15, 2.5, 3.5], tint: [0.8, 1.7, 2.3], css: '#78e4ff', readyCss: '#e0fbff', hex: 0x80e8ff },
  phys:  { rgb: [2.2, 1.45, 0.42], readyRgb: [3.4, 2.35, 0.72], tint: [1.9, 1.45, 0.72], css: '#f2b84b', readyCss: '#fff0a8', hex: 0xffd266 },
};

const WEAPON_BOUNDS = {
  blade:      { base: [0, 0.08, 0], tip: [0, 0.70, 0], bow: false },
  sword:      { base: [0, 0.08, 0], tip: [0, 0.67, 0], bow: false },
  greatsword: { base: [0, 0.12, 0], tip: [0, 1.14, 0], bow: false },
  khopesh:    { base: [0, 0.11, 0], tip: [0, 0.66, 0.30], bow: false },
  club:       { base: [0, 0.05, 0], tip: [0, 0.68, 0], bow: false },
  iceclub:    { base: [0, 0.05, 0], tip: [0, 0.72, 0], bow: false },
  bow:        { base: [0, -0.34, 0.08], tip: [0, 0.34, 0.08], bow: true },
  staff:      { base: [0, -0.10, 0], tip: [0, 1.08, 0], bow: false },
};

const _chargeTint = [1, 1, 1];

export function getHeroChargeFullT(h) {
  const red = (h && h.stats && h.stats.chargeSpd) || 0;
  const setRed = (h && h.stats && h.stats.weaponStyle === 'ranged' && h.stats.powers && h.stats.powers.has('set_hawkeye_4')) ? 0.35 : 0;
  const totalRed = clamp(red + setRed, 0, 0.65);
  return CHARGE_ENTER_T + (CHARGE_FULL_T - CHARGE_ENTER_T) * (1 - totalRed);
}

export function getHeroChargeProgress(h) {
  if (!h || !h.charging) return 0;
  if (h.chargeReady) return 1;
  return clamp(((h.atkHoldT || 0) - CHARGE_ENTER_T) / Math.max(0.01, getHeroChargeFullT(h) - CHARGE_ENTER_T), 0, 1);
}

export function getChargePalette(h) {
  const st = h && h.stats ? h.stats : null;
  if (!st) return CHARGE_PALETTES.phys;
  const pw = st.powers;
  const hasPow = k => !!(pw && typeof pw.has === 'function' && pw.has(k));
  if (st.fireDmg > 0.1 || hasPow('ember')) return CHARGE_PALETTES.fire;
  if (st.shockDmg > 0.1 || hasPow('storm')) return CHARGE_PALETTES.storm;
  if (st.frostDmg > 0.1 || hasPow('frost') || st.wClass === 'frostmace') return CHARGE_PALETTES.frost;
  return CHARGE_PALETTES.phys;
}

// 新号开局和阵亡后的保底装备。
export function starterGear() {
  return {
    weapon: {
      uid: nextItemUid(), slot: 'weapon', rarity: 'common', ilvl: 1, enhance: 0,
      baseId: 'blade', wClass: 'sword',
      mesh: 'blade', wScale: 1.08, heavy: false, reach: 2.1,
      dmg: 14, armor: 0, hp: 0, mana: 0, manaRegen: 0, crit: 0.08, spd: 0,
      lifesteal: 0, skillBonus: 0, fireDmg: 0, shockDmg: 0, frostDmg: 0,
      legendaryPower: null, legendaryDesc: '', tint: [1.05, 1.05, 1.1],
      name: '守望者铁剑', power: 58, gw: 1, gh: 3,
    },
    shield: {
      uid: nextItemUid(), slot: 'shield', rarity: 'common', ilvl: 1, enhance: 0,
      baseId: 'shieldH', block: 0.30,
      mesh: 'shieldH', wScale: 1, heavy: false, reach: 0,
      dmg: 0, armor: 6, hp: 20, mana: 0, manaRegen: 0, crit: 0, spd: 0,
      lifesteal: 0, skillBonus: 0, fireDmg: 0, shockDmg: 0, frostDmg: 0,
      legendaryPower: null, legendaryDesc: '', tint: [1.0, 1.0, 1.0],
      name: '旧式木鸢盾', power: 26, gw: 2, gh: 3,
    },
  };
}

export function createHero(x, y, z) {
  const st = starterGear();
  const h = {
    isHero: true,
    x, y, z, vx: 0, vz: 0, yaw: 0,
    ph: 0, mv: 0, scale: 1.08, rad: 0.34, mass: 12, top: 1.4,
    hp: 155, maxHp: 155,
    stamina: 100, maxStamina: 100, staminaDelay: 0, staminaExhausted: false,
    mana: 100, maxMana: 100, manaRegen: 5.5,
    lvl: 1, xp: 0, xpNext: 100,
    potions: 3, maxPotions: 5,
    atk: -1, atkDur: 0.75, atkCharged: false, combo: 1, comboReset: 0, struck: false, atkBuffer: 0,
    atkHoldT: 0, atkHeldPrev: false, charging: false, chargeReady: false, atkAimX: x, atkAimZ: z,
    chargeBurstT: 0, chargePartAcc: 0, chargeProg: 0, weaponFlash: 0, weaponGlowTint: null,
    _hasWTip: false, _wTipX: x, _wTipY: y + 1.3, _wTipZ: z,
    moveTarget: null, targetMon: null, lmbMode: null, stuckT: 0,
    stealth: false,
    stillT: 0,
    castSlowT: 0,
    shoveCd: 0,
    swapCd: 0,
    _blockCount: 0,
    _lightHitCount: 0,
    _stealthShotUsed: false,
    moveNoiseT: 0,
    torchT: 0,
    hotbar: ['potion', 'torch', 'arrow'],
    skillSlots: [{ id: 'whirlwind', rank: 1 }, { id: 'warcry', rank: 1 }, null],
    skillCds: [0, 0, 0],
    skillCharges: [0, 0, 0],
    pendingPicks: 0,
    skillChoice: null,
    spinT: 0, spinHit1: false, spinHit2: false, spinHit3: false, spinRank: 1,
    chargeT: 0, chargeDx: 0, chargeDz: 1, chargeRank: 1, chargeHitSet: null,
    dodgeT: 0, dodgeDur: 0.26, dodgeCd: 0, dodgeDx: 0, dodgeDz: 1, invuln: 0, perfectDodgeCd: 0,
    outOfCombatT: 5,
    buffs: {
      warcry: 0, frenzy: 0, shield: 0, conduit: 0, conduitTick: 0,
      barrier: 0, barrierHp: 0, shadowstep: 0, shadowstepBonus: 0.5,
      evasionCrit: 0, killStamRegen: 0, freeShove: false, counter: 0,
      oilElem: null, oilT: 0,
    },
    flash: 0, flinch: 0, dead: false, alive: true,
    torch: false, flame: null,
    lI: 76, lx: x, ly: y + 1.5, lz: z, lCol: 0xffa654, lseed: 1.7,
    equip: { ...newEquipState(), weapon: st.weapon, shield: st.shield },
    bag: [],
    safe: [],
    stats: {},
    weapon: null, weaponTint: null, wScale: 1,
    shield: null, shieldTint: null,
    helm: false, crown: false, hood: false, helmTint: null,
    plate: false, robe: false, plateTint: null,
    heavy: false, staff: false, rollPitch: 0, jumpY: 0,
  };
  recalcHeroStats(h, true);
  return h;
}

// 中断通用读条（saveHalf=true 时给箱子/尸体/保险箱保留一半进度）
export function cancelChannel(saveHalf = true, silent = false) {
  const ch = G.channel;
  if (!ch) return false;
  if (saveHalf && ch.target && ch.kind !== 'potion') {
    ch.target._savedProg = Math.max(ch.target._savedProg || 0, Math.min(0.5, ch.t / Math.max(0.1, ch.dur)));
  }
  G.channel = null;
  if (!silent && G.hero) {
    addFloater(G.hero.x, G.hero.y + 1.75, G.hero.z, ch.kind === 'potion' ? '喝药中断' : '读条中断', '#ff9b7a', 0.95);
  }
  return true;
}

function updateChannel(h, dt, hasMove) {
  const ch = G.channel;
  if (!ch) return;
  // 开箱/搜尸/保险箱移动超过 0.1 秒即打断并保留一半进度；喝药允许半速移动
  if (ch.kind !== 'potion') {
    if (hasMove) {
      ch.moveBreakT = (ch.moveBreakT || 0) + dt;
      if (ch.moveBreakT >= 0.1) {
        cancelChannel(true);
        return;
      }
    } else {
      ch.moveBreakT = 0;
    }
  }
  ch.t += dt;
  ch.noiseAcc = (ch.noiseAcc || 0) + dt;
  if (ch.noiseR > 0 && ch.noiseAcc >= 0.55) {
    ch.noiseAcc = 0;
    BUS.emit('noise', { x: h.x, z: h.z, r: ch.noiseR, kind: ch.kind });
  }
  if (ch.t >= ch.dur) {
    G.channel = null;
    if (ch.kind === 'potion') {
      const def = CONSUMABLES.potion;
      // 药水可喝次数 = max(h.potions, 背包药水数)：腰带保底和背包取较大者（见 skills.js 的 useHealthPotion）。
      // consumeBagItem 成功后 syncPotionCountFromBag 只取 max、不会把 h.potions 减 1，所以两条分支都要减 1；
      // 只改 else 分支会让 h.potions 停在旧值，喝药次数多出来。
      if (!consumeBagItem(h, 'potion', 1)) h.potions = Math.max(0, (h.potions || 0) - 1);
      else h.potions = Math.max(0, (h.potions || 0) - 1);
      const eff = 1 + ((h.stats && h.stats.potionEff) || 0);
      const heal = Math.round(h.maxHp * (def.healRatio || 0.45) * eff);
      h.hp = Math.min(h.maxHp, h.hp + heal);
      BUS.emit('sfx', { name: 'ignite', x: h.x, z: h.z, gain: 0.65, p: 0.2 });
      fxTimed(4, h.x, h.y + 0.1, h.z, 3.2, 3.2, 0.35, 2.4, 0.7, 0.85, 0.45, { ground: true });
      addFloater(h.x, h.y + 1.8, h.z, '+' + heal + ' HP', '#7ef28e', 1.15);
    } else if (typeof ch.onDone === 'function') {
      if (ch.target) ch.target._savedProg = 0;
      ch.onDone(ch.target);
    }
  }
}

export function updateHero(dt, input = {}) {
  const {
    moveX = 0, moveZ = 0, aimX = 0, aimZ = 0,
    holdLmb = false, holdMove = false, standAttack = false, autoAttack = false,
    touchAtkDown = false, stealth = false, inside = false, isTouch = false, invOpen = false,
  } = input;

  const h = G.hero, B = G.B;
  if (!h || h.dead) return;

  h.flash = Math.max(0, h.flash - dt * 6.5);
  h.flinch = Math.max(0, h.flinch - dt * 5.0);
  h.invuln = Math.max(0, h.invuln - dt);
  h.dodgeCd = Math.max(0, h.dodgeCd - dt);
  h.perfectDodgeCd = Math.max(0, (h.perfectDodgeCd || 0) - dt);
  h.shoveCd = Math.max(0, (h.shoveCd || 0) - dt);
  h.swapCd = Math.max(0, (h.swapCd || 0) - dt);
  h.castSlowT = Math.max(0, (h.castSlowT || 0) - dt);
  for (let i = 0; i < 3; i++) h.skillCds[i] = Math.max(0, h.skillCds[i] - dt);
  h.comboReset = Math.max(0, h.comboReset - dt);
  h.atkBuffer = Math.max(0, h.atkBuffer - dt);
  h.chargeBurstT = Math.max(0, (h.chargeBurstT || 0) - dt);
  h.outOfCombatT += dt;

  // V1.3 耐力回复：停止消耗 1.3 秒后基础每秒回 18（受耐力回复词条与亡者面甲翻倍影响）
  h.staminaDelay = Math.max(0, (h.staminaDelay || 0) - dt);
  if (h.staminaDelay <= 0 && h.stamina < h.maxStamina) {
    const rate = (STAMINA_REGEN_RATE + ((h.stats && h.stats.staminaRegen) || 0)) * (h.buffs && h.buffs.killStamRegen > 0 ? 2 : 1);
    h.stamina = Math.min(h.maxStamina, h.stamina + rate * dt);
    if (h.staminaExhausted && h.stamina >= 25) h.staminaExhausted = false;
  }

  // 火把倒计时（90 秒）
  if (h.torchT > 0) {
    h.torchT = Math.max(0, h.torchT - dt);
    h.torch = h.torchT > 0;
    if (!h.torch && h.flame) {
      removeFlame(h.flame);
      h.flame = null;
      addFloater(h.x, h.y + 1.8, h.z, '火把熄灭了', '#ffaa66', 1.0);
    }
  } else {
    h.torch = false;
  }
  if (h.torch && !h.flame) {
    h.flame = addFlame({ x: h.x, y: h.y + 1.3, z: h.z, size: 0.34, embers: 0.45, glow: 0.9 });
  }
  if (h.flame) {
    h.flame.x = h.x; h.flame.y = h.y + 1.35; h.flame.z = h.z;
  }

  // 潜行状态（开火、翻滚、读条时会暂停潜行判定，松开潜行重置月影伏击标记）
  if (!stealth) h._stealthShotUsed = false;
  h.stealth = !!stealth && h.dodgeT <= 0 && h.chargeT <= 0 && h.spinT <= 0;

  if (h.buffs.warcry > 0) h.buffs.warcry = Math.max(0, h.buffs.warcry - dt);
  if (h.buffs.frenzy > 0) h.buffs.frenzy = Math.max(0, h.buffs.frenzy - dt);
  if (h.buffs.shadowstep > 0) h.buffs.shadowstep = Math.max(0, h.buffs.shadowstep - dt);
  if (h.buffs.evasionCrit > 0) h.buffs.evasionCrit = Math.max(0, h.buffs.evasionCrit - dt);
  if (h.buffs.killStamRegen > 0) h.buffs.killStamRegen = Math.max(0, h.buffs.killStamRegen - dt);
  if (h.buffs.counter > 0) h.buffs.counter = Math.max(0, h.buffs.counter - dt);
  if (h.buffs.oilT > 0) {
    h.buffs.oilT = Math.max(0, h.buffs.oilT - dt);
    if (h.buffs.oilT <= 0) {
      h.buffs.oilElem = null;
      addFloater(h.x, h.y + 1.8, h.z, '武器涂油已消退', '#cbb994', 0.9);
    }
  }
  if (h.buffs.barrier > 0) {
    h.buffs.barrier = Math.max(0, h.buffs.barrier - dt);
    if (h.buffs.barrier <= 0) h.buffs.barrierHp = 0;
  }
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

  // V1.3：彻底移除脱战自动回血，回血靠药水

  // 深区进入统计（给主线第 6 环和深潜令悬赏用）
  if (G.scene === 'raid' && B && B.zoneAt && B.zoneAt(h.x, h.z) === 'red') {
    if (G.raidLog && !G.raidLog.visitedRed) {
      G.raidLog.visitedRed = 1;
      BUS.emit('ui:banner', { title: '进入深区 · 黑暗降临', dur: 2.2, danger: true });
    }
  }

  for (const sh of G.shrines) {
    if (!sh.used && Math.hypot(sh.x - h.x, sh.z - h.z) < 1.35) activateShrine(sh);
  }

  const hasKeyMove = Math.hypot(moveX, moveZ) > 0.05;
  updateChannel(h, dt, hasKeyMove);

  if (h.chargeT > 0) {
    h.chargeT = Math.max(0, h.chargeT - dt);
    const chSpd = 18.0;
    resolveMove(B, h, h.x + h.chargeDx * chSpd * dt, h.z + h.chargeDz * chSpd * dt);
    h.mv = 1; h.ph += chSpd * dt * 2;
    if (rnd() < dt * 40) fxEmbers(h.x, h.y + 0.3, h.z, 2, 0.3);
    const dmg = h.stats.dmg * (1.9 + (h.chargeRank - 1) * 0.30 + h.stats.skillBonus);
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
    const dashSpd = 13.5 * (1 + ((h.stats && h.stats.dodgeDistMul) || 0));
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

    if (hasKeyMove) {
      h.moveTarget = null;
      h.targetMon = null;
      h.stuckT = 0;
    } else if (holdMove) {
      h.moveTarget = { x: aimX, z: aimZ };
      if (!(holdLmb && h.lmbMode === 'attack' && h.targetMon)) h.targetMon = null;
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

    const wStyle = (h.stats && h.stats.weaponStyle) || 'melee';
    let effX = moveX, effZ = moveZ;
    let holdAtkIntent = false;
    let atkX = aimX, atkZ = aimZ;
    if (holdLmb && standAttack) {
      holdAtkIntent = true;
    } else if (holdLmb && touchAtkDown) {
      holdAtkIntent = true;
    } else if (hasKeyMove) {
      if (holdLmb && h.lmbMode === 'attack') holdAtkIntent = true;
    } else if (holdLmb && h.lmbMode === 'attack' && !h.targetMon) {
      holdAtkIntent = true;
      if (holdMove && h.moveTarget) {
        const dx = h.moveTarget.x - h.x, dz = h.moveTarget.z - h.z, d = Math.hypot(dx, dz);
        if (d > 0.35) { effX = dx / d; effZ = dz / d; }
      }
    } else if (h.targetMon) {
      const tm = h.targetMon;
      const dx = tm.x - h.x, dz = tm.z - h.z, d = Math.hypot(dx, dz);
      const atkReach = (h.stats.reach || 2.1) + tm.rad - 0.12;
      if (d <= atkReach) { holdAtkIntent = true; atkX = tm.x; atkZ = tm.z; }
      else if (d > 0.01) { effX = dx / d; effZ = dz / d; }
    } else if (h.moveTarget) {
      const mt = h.moveTarget;
      const dx = mt.x - h.x, dz = mt.z - h.z, d = Math.hypot(dx, dz);
      if (d < 0.35) { h.moveTarget = null; h.stuckT = 0; }
      else { effX = dx / d; effZ = dz / d; }
    }

    // 触屏自动攻击辅助：V1.3 仅对近战武器生效
    let isAutoAtk = false;
    if (!holdAtkIntent && autoAttack && wStyle === 'melee' && h.spinT <= 0 && !G.channel && G.phase === 'play') {
      let autoMon = null, autoD = 1e9;
      for (const m of G.mons) {
        if (!m || m.dead || m.hp <= 0 || (m.dying || 0) > 0) continue;
        const d = Math.hypot(m.x - h.x, m.z - h.z);
        if (d <= (h.stats.reach || 2.1) + m.rad + 0.12 && d < autoD) {
          autoD = d;
          autoMon = m;
        }
      }
      if (autoMon) {
        isAutoAtk = true;
        atkX = autoMon.x;
        atkZ = autoMon.z;
      }
    }

    if (h.spinT > 0) {
      h.spinT = Math.max(0, h.spinT - dt);
      h.yaw += dt * 25;
      const r = h.spinRank || 1;
      const dm = (1.30 + (r - 1) * 0.24 + h.stats.skillBonus) * (h.buffs.warcry > 0 ? 1.35 : 1.0);
      if (!h.spinHit1 && h.spinT < 0.42) { h.spinHit1 = true; performHeroMeleeHit(360, 1.42, dm, 1.4, { isSkill: true }); }
      if (!h.spinHit2 && h.spinT < 0.24) { h.spinHit2 = true; performHeroMeleeHit(360, 1.44, dm, 1.5, { isSkill: true }); }
      if (r >= 3 && !h.spinHit3 && h.spinT < 0.08) { h.spinHit3 = true; performHeroMeleeHit(360, 1.48, dm * 1.15, 1.8, { isSkill: true }); }
    }

    const doSwing = (charged = false) => {
      let noLunge = false;
      if (hasKeyMove) {
        const ml0 = Math.hypot(moveX, moveZ) || 1;
        const adx = atkX - h.x, adz = atkZ - h.z, al0 = Math.hypot(adx, adz);
        if (al0 > 0.05 && ((moveX / ml0) * (adx / al0) + (moveZ / ml0) * (adz / al0)) < -0.15) {
          noLunge = true;
        }
      }
      h.autoSwing = isAutoAtk;
      triggerHeroAttack(atkX, atkZ, noLunge, { charged });
    };

    // V1.3 7.5 蓄力重击交互：按住 < 0.22s 松开=轻击；按住 >= 0.22s 直接进入蓄力，0.6s 满松开=重击（绝不先甩轻击破坏背刺！）
    const canCharge = (wStyle === 'melee' || wStyle === 'ranged') && !G.channel && h.spinT <= 0;
    const wasCharging = !!h.charging;
    const wasReady = !!h.chargeReady;
    if (holdAtkIntent && canCharge && h.atk < 0) {
      h.atkHoldT = (h.atkHoldT || 0) + dt;
      h.atkAimX = atkX;
      h.atkAimZ = atkZ;
      if (h.atkHoldT >= CHARGE_ENTER_T) {
        h.charging = true;
        if (!wasCharging) {
          BUS.emit('sfx', { name: 'charge', x: h.x, z: h.z, gain: 0.42, p: 0.5 });
        }
        const adx = atkX - h.x, adz = atkZ - h.z;
        if (Math.hypot(adx, adz) > 0.1) h.yaw = angDamp(h.yaw, Math.atan2(adx, adz), 14, dt);
        if (h.atkHoldT >= getHeroChargeFullT(h)) h.chargeReady = true;

        const prog = getHeroChargeProgress(h);
        const pal = getChargePalette(h);
        const col = h.chargeReady ? pal.readyRgb : pal.rgb;
        const validTip = h._hasWTip && Math.hypot(h._wTipX - h.x, h._wTipZ - h.z) < 3.0;
        const wx = validTip ? h._wTipX : h.x - Math.cos(h.yaw) * 0.3;
        const wy = validTip ? h._wTipY : h.y + 1.35;
        const wz = validTip ? h._wTipZ : h.z + Math.sin(h.yaw) * 0.3;

        if (!wasReady && h.chargeReady) {
          h.chargeBurstT = CHARGE_BURST_DUR;
          BUS.emit('sfx', { name: 'clash', x: h.x, z: h.z, gain: 0.42, p: 0.9 });
          lightFlash(wx, wy, wz, pal.hex, 280, 0.24, 12);
          fxSparks(wx, wy, wz, 10, 3.2, col[0], col[1], col[2], { size: 0.06, grav: 1.5, life: 0.65 });
          fxTimed(5, wx, wy, wz, 2.2, 2.2, col[0] * 1.2, col[1] * 1.2, col[2] * 1.2, 1.0, 0.24);
          fxTimed(4, h.x, h.y + 0.1, h.z, 2.8, 2.8, col[0], col[1], col[2], 0.85, 0.28, { ground: true });
        }

        h.chargePartAcc = (h.chargePartAcc || 0) + dt * (h.chargeReady ? 26 : 12 + 14 * prog);
        let spawned = 0;
        while (h.chargePartAcc >= 1 && spawned < 6) {
          h.chargePartAcc -= 1;
          spawned++;
          const a = rnd() * TAU;
          const elev = (rnd() - 0.35) * 1.4;
          const r0 = 0.75 + rnd() * 0.60;
          const ox = Math.cos(a) * Math.cos(elev) * r0;
          const oy = Math.sin(elev) * r0 * 0.75;
          const oz = Math.sin(a) * Math.cos(elev) * r0;
          const life = 0.22 + rnd() * 0.12;
          fxPart(
            wx + ox, wy + oy, wz + oz,
            -ox / life, -oy / life, -oz / life,
            life, 0.042 + prog * 0.025,
            col[0], col[1], col[2],
            { streak: 1, drag: 0.2 }
          );
        }
        if (h.chargePartAcc > 6) h.chargePartAcc = 0;
      }
    } else if (!holdAtkIntent && h.atkHeldPrev) {
      if (h.atk < 0 && h.spinT <= 0 && !G.channel) {
        if (h.chargeReady) {
          atkX = h.atkAimX; atkZ = h.atkAimZ;
          doSwing(true);
        } else if (h.atkHoldT > 0) {
          atkX = h.atkAimX; atkZ = h.atkAimZ;
          doSwing(false);
        }
      }
      h.atkHoldT = 0;
      h.charging = false;
      h.chargeReady = false;
      h.chargePartAcc = 0;
    } else if (holdAtkIntent && !canCharge && h.atk < 0 && h.spinT <= 0 && !G.channel) {
      // 法杖：按下即可射法术弹
      doSwing(false);
      h.chargePartAcc = 0;
    } else if (!holdAtkIntent) {
      h.atkHoldT = 0;
      h.charging = false;
      h.chargeReady = false;
      h.chargePartAcc = 0;
    }
    if (!h.charging) h.chargePartAcc = 0;
    h.atkHeldPrev = holdAtkIntent;

    if (h.atk >= 0) {
      h.atk += dt / Math.max(0.15, h.atkDur);
      if (h.atk >= 0.44 && !h.struck) {
        h.struck = true;
        const wDef = (h.stats && h.stats.weaponDef) || { dmgScale: 1, reach: 2.1 };
        const charged = !!h.atkCharged;
        const comboStep = charged ? 0 : (h.combo || 1);
        const isFinisher = !charged && comboStep === 3;
        const arc = (charged ? 175 : (h.stats.wClass === 'greatsword' ? 165 : 135)) + (isFinisher ? 26 : 0);
        const reachMul = charged ? 1.18 : 1.0;
        const dmgMul = (wDef.dmgScale || 1.0) * (isFinisher ? 1.25 : 1.0);
        const kbMul = (charged ? 1.85 : (h.stats.wClass === 'greatsword' ? 1.45 : 1.0)) * (h.stats.powers.has('titan') ? 1.4 : 1.0) * (1 + (charged ? ((h.stats && h.stats.shoveMul) || 0) : 0)) * (isFinisher ? 1.3 : 1.0);
        performHeroMeleeHit(arc, reachMul, dmgMul, kbMul, { charged, combo: comboStep });
      }
      if (h.atk >= 1) {
        h.atk = -1;
        h.atkCharged = false;
        if (h.atkBuffer > 0) {
          h.atkBuffer = 0;
          doSwing(false);
        } else {
          h.autoSwing = false;
        }
      }
    } else if (isAutoAtk && h.spinT <= 0 && !G.channel) {
      doSwing(false);
    } else if (!holdAtkIntent) {
      h.autoSwing = false;
    }

    // 移速系数：蓄力 ×0.5、潜行 ×0.5、喝药读条 ×0.5、非喝药读条 0、施法 ×0.4、远程后退 ×0.75
    let speedMul = 1.0;
    if (G.channel) {
      speedMul = G.channel.kind === 'potion' ? 0.5 : 0;
    } else {
      if (h.atk >= 0) speedMul *= (h.autoSwing && hasKeyMove ? 0.68 : 0.45);
      if (h.charging) speedMul *= 0.5;
      if (h.stealth) speedMul *= Math.min(0.85, 0.5 * (1 + ((h.stats && h.stats.stealthSpdMul) || 0)));
      if (h.castSlowT > 0) speedMul *= 0.4;
      if (h.buffs.frenzy > 0) speedMul *= 1.24;
    }

    const ml = Math.hypot(effX, effZ);
    if (ml > 0.05 && wStyle !== 'melee' && !(h.stats && h.stats.powers && h.stats.powers.has('steadfast'))) {
      const adx = aimX - h.x, adz = aimZ - h.z, al = Math.hypot(adx, adz);
      if (al > 0.2 && ((effX / ml) * (adx / al) + (effZ / ml) * (adz / al)) < -0.5) {
        speedMul *= 0.75; // 远程/法术向后撤步减速
      }
    }

    let vx = 0, vz = 0;
    if (ml > 0.05 && speedMul > 0) {
      const throttle = Math.min(1, ml);
      const spd = h.stats.spd * speedMul * throttle;
      vx = (effX / ml) * spd;
      vz = (effZ / ml) * spd;
      if (h.atk < 0 && h.spinT <= 0 && !h.charging) h.yaw = angDamp(h.yaw, Math.atan2(vx, vz), 16, dt);
      h.ph += spd * dt * 2.55;
      h.mv = damp(h.mv, throttle, 14, dt);
      h.stillT = 0;
      // 脚步声只做听觉反馈，和下面的噪音判定无关：潜行不出噪音，但仍有更轻的脚步
      h.stepT = (h.stepT || 0) + dt;
      if (h.stepT >= (h.stepGap || 0.45)) {
        h.stepT = 0;
        h.stepGap = 0.41 + Math.random() * 0.09; // 不用玩法用的 rnd()，免得脚步节奏改动其他系统的随机序列
        BUS.emit('sfx', { name: 'step', x: h.x, z: h.z, gain: (h.stealth ? 0.25 : 0.6) * Math.min(1, 0.45 + throttle * 0.75), p: h.stealth ? 1 : 0 });
      }
      if (!h.stealth && G.scene === 'raid') {
        h.moveNoiseT = (h.moveNoiseT || 0) + dt;
        if (h.moveNoiseT >= 0.45) {
          h.moveNoiseT = 0;
          const mNoise = Math.max(1.5, 5 * (1 - ((h.stats && h.stats.noiseRed) || 0)));
          BUS.emit('noise', { x: h.x, z: h.z, r: mNoise, kind: 'move' });
        }
      }
    } else {
      h.mv = damp(h.mv, 0, 12, dt);
      h.stillT = (h.stillT || 0) + dt;
      if (h.atk < 0 && h.spinT <= 0 && !h.charging && inside && !isTouch && !invOpen) {
        const dx = aimX - h.x, dz = aimZ - h.z;
        if (Math.hypot(dx, dz) > 0.35) h.yaw = angDamp(h.yaw, Math.atan2(dx, dz), 9, dt);
      }
    }

    const kd = Math.exp(-10 * dt);
    h.vx *= kd; h.vz *= kd;
    const prevX = h.x, prevZ = h.z;
    resolveMove(B, h, h.x + (vx + h.vx) * dt, h.z + (vz + h.vz) * dt);
    if (h.moveTarget && !holdMove && !(holdLmb && h.lmbMode === 'move')) {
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

  const meshId = (h.equip && h.equip.weapon && h.equip.weapon.mesh) || 'blade';
  const wb = WEAPON_BOUNDS[meshId] || WEAPON_BOUNDS.blade;
  h.weaponBaseLocal = wb.base;
  h.weaponTipLocal = wb.tip;
  h.isBow = wb.bow;

  const prog = getHeroChargeProgress(h);
  const burst = clamp((h.chargeBurstT || 0) / CHARGE_BURST_DUR, 0, 1);
  const swingGlow = (h.atk >= 0 && h.atkCharged) ? clamp(1 - h.atk / 0.85, 0, 1) : 0;
  const fp = 0.5 + 0.5 * Math.sin(G.t * 18);
  const pal = getChargePalette(h);
  h.chargeProg = prog;
  h._chargeAnimT = G.t;

  const glowLvl = h.charging
    ? (0.28 + 0.72 * prog + (h.chargeReady ? 0.35 * fp : 0) + burst * 0.55)
    : Math.max(swingGlow * 0.85, burst * 0.6);
  if (glowLvl > 0.02) {
    h.weaponFlash = Math.min(1.6, glowLvl * 1.15);
    const baseT = h.weaponTint || [1, 1, 1];
    const tw = clamp(glowLvl * 0.85, 0, 1);
    _chargeTint[0] = lerp(baseT[0], pal.tint[0], tw);
    _chargeTint[1] = lerp(baseT[1], pal.tint[1], tw);
    _chargeTint[2] = lerp(baseT[2], pal.tint[2], tw);
    h.weaponGlowTint = _chargeTint;
    h.lI = 76 + glowLvl * 75;
    h.lCol = pal.hex;
  } else {
    h.weaponFlash = 0;
    h.weaponGlowTint = null;
    h.lI = 76;
    h.lCol = 0xffa654;
  }

  rigHuman(KIT.foot, SPEC.foot, h);

  if (h.weapon) {
    h._hasWTip = true;
    if (wb.bow) {
      h._wTipX = (RIGOUT.base.x + RIGOUT.tip.x) * 0.5;
      h._wTipY = (RIGOUT.base.y + RIGOUT.tip.y) * 0.5;
      h._wTipZ = (RIGOUT.base.z + RIGOUT.tip.z) * 0.5;
    } else {
      h._wTipX = RIGOUT.tip.x;
      h._wTipY = RIGOUT.tip.y;
      h._wTipZ = RIGOUT.tip.z;
    }
  } else {
    h._hasWTip = false;
  }

  if (h.weapon && (h.charging || swingGlow > 0.05)) {
    const auraCol = (h.chargeReady || swingGlow > 0.3) ? pal.readyRgb : pal.rgb;
    const str = h.charging ? (0.38 + 0.62 * prog + (h.chargeReady ? 0.25 * fp : 0)) : swingGlow;
    const bx = RIGOUT.base.x, by = RIGOUT.base.y, bz = RIGOUT.base.z;
    const tx = RIGOUT.tip.x, ty = RIGOUT.tip.y, tz = RIGOUT.tip.z;
    if (FX.segs) {
      FX.segs.push(bx, by, bz, 0.032 + 0.03 * str, tx, ty, tz, 0.022 + 0.02 * str, auraCol[0] * 1.2, auraCol[1] * 1.2, auraCol[2] * 1.2, 0.65 * str);
      FX.segs.push(bx, by, bz, 0.085 + 0.05 * str, tx, ty, tz, 0.065 + 0.04 * str, auraCol[0], auraCol[1], auraCol[2], 0.28 * str);
    }
    const gMix = wb.bow ? 0.5 : 0.62;
    const gx = lerp(bx, tx, gMix), gy = lerp(by, ty, gMix), gz = lerp(bz, tz, gMix);
    const gSz = (0.75 + 0.65 * str + burst * 0.45) * (wb.bow ? 0.85 : 1.0);
    if (FX.add) {
      FX.add.push(gx, gy, gz, gSz, gSz, 0, 0, auraCol[0], auraCol[1], auraCol[2], 0.35 * str, 2, 0, 0, 0);
      if (h.charging || burst > 0) {
        const starSz = 0.55 + 0.55 * prog + (h.chargeReady ? 0.4 * fp : 0) + burst * 0.65;
        FX.add.push(h._wTipX, h._wTipY, h._wTipZ, starSz, starSz, G.t * 3.5, 0, auraCol[0] * 1.15, auraCol[1] * 1.15, auraCol[2] * 1.15, 0.6 * str, 5, 1.3, 0.15, 0);
      }
    }
  }

  if (h.weapon && !h.charging && swingGlow <= 0.05 && h.buffs && h.buffs.oilT > 0 && h.buffs.oilElem && FX.segs) {
    const oc = h.buffs.oilElem === 'fire'
      ? [2.8, 1.1, 0.25]
      : (h.buffs.oilElem === 'shock' ? [0.65, 1.5, 3.0] : [0.65, 2.0, 3.0]);
    FX.segs.push(RIGOUT.base.x, RIGOUT.base.y, RIGOUT.base.z, 0.036, RIGOUT.tip.x, RIGOUT.tip.y, RIGOUT.tip.z, 0.024, oc[0], oc[1], oc[2], 0.72);
  }
  const pulse = 0.8 + 0.2 * Math.sin(G.t * 4);
  if (h.dodgeT > 0) {
    FX.add.push(h.x, h.y + 0.1, h.z, 1.85, 1.85, 0, 0, 0.45, 2.3, 2.9, 0.72, 4, 0, 0.48, 1);
  }
  if (h.buffs.counter > 0 && !h.charging) {
    FX.add.push(h.x, h.y + 0.08, h.z, 1.65 * pulse, 1.65 * pulse, 0, 0, 0.5, 2.4, 2.9, 0.55, 4, 0, 0.48, 1);
    if (h.weapon && FX.segs) {
      FX.segs.push(RIGOUT.base.x, RIGOUT.base.y, RIGOUT.base.z, 0.032, RIGOUT.tip.x, RIGOUT.tip.y, RIGOUT.tip.z, 0.022, 0.7, 2.4, 3.0, 0.65);
    }
  }
  if (h.buffs.barrier > 0 && h.buffs.barrierHp > 0) {
    FX.add.push(h.x, h.y + 0.1, h.z, 2.3 * pulse, 2.3 * pulse, 0, 0, 0.55, 1.85, 2.8, 0.85, 4, 0, 0.5, 1);
  } else if (h.buffs.shield > 0) {
    FX.add.push(h.x, h.y + 0.08, h.z, 2.2 * pulse, 2.2 * pulse, 0, 0, 2.4, 2.0, 0.7, 0.85, 4, 0, 0.5, 1);
  } else if (!h.charging) {
    const a = h.stealth ? 0.22 : (h.invuln > 0 ? 0.85 : 0.35);
    FX.add.push(h.x, h.y + 0.06, h.z, 1.15, 1.15, 0, 0, h.stealth ? 0.5 : 0.9, h.stealth ? 1.6 : 1.35, 1.9, a, 4, 0, 0.55, 1);
  }
  if (h.charging) {
    const cCol = h.chargeReady ? pal.readyRgb : pal.rgb;
    const readyPulse = h.chargeReady ? (0.88 + 0.16 * Math.sin(G.t * 14)) : 1.0;
    const innerR = lerp(0.9, 2.05, prog) * readyPulse;
    FX.add.push(h.x, h.y + 0.08, h.z, 2.05, 2.05, 0, 0, cCol[0] * 0.65, cCol[1] * 0.65, cCol[2] * 0.65, 0.36, 4, 0, 0.5, 1);
    FX.add.push(h.x, h.y + 0.09, h.z, innerR, innerR, 0, 0, cCol[0], cCol[1], cCol[2], h.chargeReady ? 0.88 : 0.72, 4, 0, 0.5, 1);
  }
  const glowSz = h.torch ? 3.8 : 2.2;
  FX.add.push(h.x, h.y + 1.0, h.z, glowSz, glowSz, 0, 0, 1.1, 0.72, 0.32, (h.torch ? 0.22 : 0.12) * pulse, 2, 0, 0, 0);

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
