// ============================================================================
// Cinderwatch: Ashen Rift — Physics, 8-Skill Combat, Elite Affixes & Bosses
// ============================================================================

const MON = {
  skel:     { name: '骸骨战士', hp: 82,  spd: 2.25, rad: 0.30, mass: 1.0, xp: 13, gold: 9,  hitH: 0.75, top: 1.45, dmg: 16, atkT: 0.86, eye: [3.4, 0.9, 0.2], scale: 1.0,  death: 'bones', blade: true },
  rat:      { name: '巨型疫鼠', hp: 40,  spd: 3.45, rad: 0.22, mass: 0.5, xp: 8,  gold: 5,  hitH: 0.22, top: 0.55, dmg: 10, atkT: 0.62, eye: [3.2, 0.4, 0.3], scale: 1.05, death: 'fur' },
  slime:    { name: '腐沼软泥', hp: 168, spd: 1.50, rad: 0.42, mass: 2.2, xp: 18, gold: 12, hitH: 0.32, top: 0.78, dmg: 20, atkT: 1.02, eye: [1.8, 2.8, 0.4], scale: 1.0,  death: 'goo', hop: [0.95, 2.2], split: ['slimelet', 2] },
  slimelet: { name: '小软泥',   hp: 60,  spd: 1.95, rad: 0.26, mass: 0.9, xp: 7,  gold: 4,  hitH: 0.20, top: 0.48, dmg: 11, atkT: 0.86, eye: [1.8, 2.8, 0.4], scale: 0.60, death: 'goo', hop: [1.2, 2.2] },
  knight:   { name: '亡灵骑士', hp: 235, spd: 1.82, rad: 0.34, mass: 2.6, xp: 26, gold: 20, hitH: 0.82, top: 1.62, dmg: 26, atkT: 0.94, eye: [0.5, 1.7, 3.4], scale: 1.12, death: 'bones', blade: true, armor: 0.75, tint: [0.74, 0.78, 0.92] },
  ghoul:    { name: '狂躁食尸鬼', hp: 98, spd: 2.75, rad: 0.28, mass: 0.9, xp: 16, gold: 10, hitH: 0.52, top: 0.98, dmg: 19, atkT: 0.66, eye: [3.2, 2.8, 0.6], scale: 0.72, death: 'flesh', frenzy: 0.55, tint: [1.24, 1.03, 1.85] },
  spider:   { name: '洞穴毒蛛', hp: 60,  spd: 3.10, rad: 0.25, mass: 0.5, xp: 10, gold: 7,  hitH: 0.20, top: 0.48, dmg: 13, atkT: 0.62, eye: [3.4, 0.3, 0.2], scale: 1.05, death: 'bug', tint: [0.6, 0.55, 0.65] },
  scarab:   { name: '噬骨圣甲虫', hp: 36, spd: 3.30, rad: 0.18, mass: 0.3, xp: 6,  gold: 4,  hitH: 0.14, top: 0.32, dmg: 8,  atkT: 0.58, eye: [1.2, 3.0, 2.6], scale: 0.55, death: 'bug', tint: [1.5, 1.15, 0.45] },
  wolf:     { name: '霜原恐狼', hp: 102, spd: 3.55, rad: 0.32, mass: 1.0, xp: 17, gold: 11, hitH: 0.42, top: 0.88, dmg: 22, atkT: 0.68, eye: [3.4, 2.6, 0.3], scale: 1.05, death: 'fur', tint: [0.85, 0.88, 0.98] },
  bomber:   { name: '自爆工兵', hp: 92,  spd: 2.50, rad: 0.30, mass: 1.0, xp: 18, gold: 13, hitH: 0.75, top: 1.55, dmg: 46, atkT: 0.82, eye: [3.6, 1.4, 0.2], scale: 1.05, death: 'bones', explode: { r: 2.9, dmg: 52 }, tint: [0.95, 0.85, 0.75] },
  wraith:   { name: '幽冥怨灵', hp: 136, spd: 2.15, rad: 0.30, mass: 1.0, xp: 22, gold: 16, hitH: 0.82, top: 1.55, dmg: 23, atkT: 1.32, eye: [0.8, 2.4, 3.6], scale: 1.05, death: 'ghost', ranged: { dist: 6.5, spd: 8.6, col: [0.5, 1.5, 2.8] } },
  toad:     { name: '沼泽巨蟾', hp: 162, spd: 1.75, rad: 0.38, mass: 1.8, xp: 20, gold: 14, hitH: 0.35, top: 0.78, dmg: 22, atkT: 0.90, eye: [3.0, 2.4, 0.3], scale: 1.05, death: 'flesh', hop: [1.15, 2.4] },
  wisp:     { name: '幽火妖灵', hp: 68,  spd: 2.65, rad: 0.22, mass: 0.4, xp: 16, gold: 11, hitH: 0.8,  top: 1.2,  dmg: 18, atkT: 1.35, eye: [1, 1, 1],       scale: 1.2,  death: 'wisp', glow: 14, ranged: { dist: 7.4, spd: 9.2, col: [1.6, 1.0, 2.6] } },
  necro:    { name: '死灵法师', hp: 192, spd: 1.55, rad: 0.32, mass: 1.5, xp: 30, gold: 24, hitH: 0.82, top: 1.85, dmg: 22, atkT: 1.50, eye: [0.6, 3.4, 1.0], scale: 1.1,  death: 'bones', tint: [0.72, 0.76, 0.72], ranged: { dist: 7.6, spd: 8.2, col: [0.4, 2.4, 0.9] }, summon: { type: 'skel', n: 2, every: 8.5, max: 4 } },
  mummy:    { name: '诅咒木乃伊', hp: 235, spd: 1.62, rad: 0.32, mass: 2.0, xp: 26, gold: 20, hitH: 0.82, top: 1.58, dmg: 28, atkT: 0.98, eye: [0.6, 3.0, 2.6], scale: 1.12, death: 'bones', split: ['scarab', 3], tint: [1.08, 0.95, 0.72] },
  brute:    { name: '狂暴巨魔', hp: 420, spd: 1.62, rad: 0.50, mass: 6.0, xp: 45, gold: 34, hitH: 1.05, top: 1.98, dmg: 40, atkT: 1.18, eye: [3.4, 2.4, 0.4], scale: 1.48, death: 'flesh', heavy: true, tint: [0.83, 0.8, 1.9] },
  golem:    { name: '符文石魔', hp: 505, spd: 1.32, rad: 0.52, mass: 8.0, xp: 52, gold: 38, hitH: 1.12, top: 2.15, dmg: 43, atkT: 1.26, eye: [3.2, 2.6, 1.6], scale: 1.48, death: 'rock', heavy: true },
  brood:    { name: '蛛巢母体', hp: 310, spd: 1.72, rad: 0.54, mass: 4.5, xp: 38, gold: 28, hitH: 0.45, top: 1.10, dmg: 28, atkT: 0.95, eye: [3.4, 0.3, 0.2], scale: 2.15, death: 'bug', split: ['spider', 3], tint: [0.7, 0.5, 0.65] },
  // Floor Bosses (Harder 2-phase fights)
  giant:    { name: '骸骨巨像',   hp: 1580, spd: 1.85, rad: 0.88, mass: 36, xp: 180, gold: 160, hitH: 2.1, top: 3.9, dmg: 48, atkT: 1.22, eye: [5, 0.9, 0.2],   scale: 2.45, boss: true, death: 'bones', blade: true, slamR: 4.2 },
  ogre:     { name: '碎颅食人魔', hp: 1650, spd: 1.90, rad: 0.92, mass: 40, xp: 180, gold: 160, hitH: 1.9, top: 3.4, dmg: 52, atkT: 1.22, eye: [4.5, 2.2, 0.3], scale: 2.35, boss: true, death: 'flesh', blade: true, slamR: 4.4 },
  jotun:    { name: '寒霜约顿',   hp: 1620, spd: 1.80, rad: 0.92, mass: 40, xp: 190, gold: 170, hitH: 1.9, top: 3.6, dmg: 50, atkT: 1.26, eye: [0.8, 2.4, 4.0], scale: 2.45, boss: true, death: 'flesh', blade: true, slamR: 4.6, tint: [1.0, 1.25, 3.2] },
  queen:    { name: '蛛后厄拉',   hp: 1550, spd: 2.05, rad: 1.0,  mass: 36, xp: 190, gold: 170, hitH: 1.0, top: 2.0, dmg: 42, atkT: 1.08, eye: [3.8, 0.3, 0.9], scale: 3.6,  boss: true, death: 'bug',   slamR: 4.0, summon: { type: 'spider', n: 3, every: 8.5, max: 14 }, tint: [0.85, 0.55, 1.0] },
  colossus: { name: '熔岩巨神',   hp: 1820, spd: 1.72, rad: 0.98, mass: 50, xp: 210, gold: 185, hitH: 2.1, top: 4.1, dmg: 58, atkT: 1.28, eye: [4.0, 1.6, 0.3], scale: 2.65, boss: true, death: 'rock',  slamR: 4.8, tint: [1.5, 0.5, 0.26] },
  king:     { name: '沉眠法老王', hp: 1740, spd: 1.85, rad: 0.88, mass: 38, xp: 210, gold: 185, hitH: 2.1, top: 4.0, dmg: 52, atkT: 1.22, eye: [0.6, 3.0, 2.6], scale: 2.45, boss: true, death: 'bones', blade: true, slamR: 4.4, summon: { type: 'mummy', n: 2, every: 9.5, max: 12 }, tint: [1.2, 1.0, 0.55] },
};

const ELITE_AFFIXES = {
  swift:      { name: '迅捷', col: '#78e0ff' },
  frost:      { name: '冰冻', col: '#8cd4ff' },
  molten:     { name: '熔火', col: '#ff7b38' },
  shock:      { name: '电击', col: '#a896ff' },
  juggernaut: { name: '强韧', col: '#e2ba58' },
};
const AFFIX_KEYS = Object.keys(ELITE_AFFIXES);

const SKEL_EYE = [0.058, 0.185, 0.152, 0.07], OGRE_EYE = [0.055, 0.125, 0.15, 0.06], BUG_EYE = [0.05, 0.055, 0.19, 0.035];
const RIGS = {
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
const EYES = {
  skel: SKEL_EYE, knight: SKEL_EYE, giant: [0.058, 0.185, 0.152, 0.075], ogre: OGRE_EYE,
  rat: [0.05, 0.03, 0.42, 0.05], slime: [0.13, 0.2, 0.44, 0.08], slimelet: [0.13, 0.2, 0.44, 0.08],
  ghoul: OGRE_EYE, brute: OGRE_EYE, jotun: OGRE_EYE, golem: [0.04, 0.1, 0.17, 0.05], colossus: [0.04, 0.1, 0.17, 0.05],
  necro: SKEL_EYE, bomber: SKEL_EYE, mummy: SKEL_EYE, king: [0.058, 0.185, 0.152, 0.075],
  spider: BUG_EYE, scarab: BUG_EYE, brood: [0.05, 0.055, 0.19, 0.022], queen: [0.05, 0.055, 0.19, 0.016],
  wolf: [0.05, 0.27, 0.63, 0.04], wraith: [0.045, 1.04, 0.17, 0.055], toad: [0.125, 0.345, 0.285, 0.035], wisp: null,
};
function rigMonster(m) { return RIGS[m.type](m); }

// ----------------------------------------------------------------------------
// Terrain Surface Height, 1:1 Circle + Capsule Colliders & Walkability
// ----------------------------------------------------------------------------

function surfaceY(B, x, z) {
  if (B.bridges) {
    for (let i = 0; i < B.bridges.length; i++) {
      const br = B.bridges[i];
      if (Math.hypot(x - br.x, z - br.z) < 3.8 && B.dRoadAt(x, z) < ROAD_HALF + 0.85) {
        return br.y + 0.04;
      }
    }
  }
  return B.heightAt(x, z);
}

function isWalkable(B, x, z, rad = 0.3) {
  const lim = BH - 2.3 - rad;
  if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
  if (B.cliffAt && B.cliffAt(x, z) > 0.72) return false;

  const onRoad = B.dRoadAt(x, z) < ROAD_HALF + 0.5;
  if (!onRoad) {
    if (B.dStrAt && B.dStrAt(x, z) < 1.3 + rad * 0.5) return false;
    if (B.pondDistAt) {
      if (B.pondDistAt(x, z) < 0.4 + rad * 0.5) return false;
    } else if (B.ponds) {
      for (const q of B.ponds) {
        if (Math.hypot(x - q.x, z - q.z) < q.r + 0.4 + rad * 0.5) return false;
      }
    }
  }
  return true;
}

function pushOutCapsule(x, z, r, c) {
  const abx = c.bx - c.ax, abz = c.bz - c.az;
  const l2 = abx * abx + abz * abz;
  const t = l2 > 1e-6 ? clamp(((x - c.ax) * abx + (z - c.az) * abz) / l2, 0, 1) : 0;
  const px = c.ax + abx * t, pz = c.az + abz * t;
  const dx = x - px, dz = z - pz;
  const minD = c.r + r, d2 = dx * dx + dz * dz;
  if (d2 < minD * minD && d2 > 1e-8) {
    const d = Math.sqrt(d2);
    return [px + (dx / d) * minD, pz + (dz / d) * minD];
  }
  return [x, z];
}

function resolveMove(B, ent, nx, nz) {
  const r = ent.rad || 0.32;
  let x = clamp(nx, -BH + 2.4, BH - 2.4);
  let z = clamp(nz, -BH + 2.4, BH - 2.4);

  const pushCircle = o => {
    const dx = x - o.x, dz = z - o.z;
    const minD = o.r + r, d2 = dx * dx + dz * dz;
    if (d2 < minD * minD && d2 > 1e-8) {
      const d = Math.sqrt(d2);
      x = o.x + (dx / d) * minD;
      z = o.z + (dz / d) * minD;
    }
  };
  const pushCap = c => {
    const p = pushOutCapsule(x, z, r, c);
    x = p[0]; z = p[1];
  };

  // 2-pass iterative projection using 3x3 chunk spatial lookup (O(1) regardless of world size)
  for (let pass = 0; pass < 2; pass++) {
    if (B.forEachColliderNear) {
      B.forEachColliderNear(x, z, pushCircle, pushCap);
    } else {
      const circles = B.colliders ? B.colliders.circles : (B.obstacles || []);
      const capsules = B.colliders ? B.colliders.capsules : [];
      for (let i = 0; i < circles.length; i++) pushCircle(circles[i]);
      for (let i = 0; i < capsules.length; i++) pushCap(capsules[i]);
    }
    // Interactive world solids (unbroken chests, shrines, ash forge)
    for (let i = 0; i < G.chests.length; i++) {
      const ch = G.chests[i];
      if (ch.broken) continue;
      const dx = x - ch.x, dz = z - ch.z;
      if (Math.abs(dx) > 2.2 || Math.abs(dz) > 2.2) continue;
      const minD = 0.45 + r, d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 1e-8) { const d = Math.sqrt(d2); x = ch.x + (dx / d) * minD; z = ch.z + (dz / d) * minD; }
    }
    for (let i = 0; i < G.shrines.length; i++) {
      const sh = G.shrines[i];
      const dx = x - sh.x, dz = z - sh.z;
      if (Math.abs(dx) > 2.4 || Math.abs(dz) > 2.4) continue;
      const minD = 0.65 + r, d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 1e-8) { const d = Math.sqrt(d2); x = sh.x + (dx / d) * minD; z = sh.z + (dz / d) * minD; }
    }
    if (G.forge) {
      const fg = G.forge, dx = x - fg.x, dz = z - fg.z, minD = 0.8 + r, d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 1e-8) { const d = Math.sqrt(d2); x = fg.x + (dx / d) * minD; z = fg.z + (dz / d) * minD; }
    }
  }

  if (!isWalkable(B, x, z, r)) {
    if (isWalkable(B, x, ent.z, r)) z = ent.z;
    else if (isWalkable(B, ent.x, z, r)) x = ent.x;
    else { x = ent.x; z = ent.z; }
  }

  const y0 = surfaceY(B, ent.x, ent.z);
  const y1 = surfaceY(B, x, z);
  if (y1 - y0 > 0.85 && B.dRoadAt(x, z) > ROAD_HALF + 0.6) {
    x = ent.x; z = ent.z;
  }

  ent.x = x;
  ent.z = z;
  ent.y = surfaceY(B, x, z);
}

// ----------------------------------------------------------------------------
// Hero Combat, Mana & 8 Active Skills
// ----------------------------------------------------------------------------

function triggerHeroAttack(aimX, aimZ, noLunge = false) {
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

function triggerHeroDodge(dirX, dirZ) {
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
  sfx('slash', h.x, h.z, 0.55, 0.9);
  fxDust(h.x, h.y + 0.1, h.z, 7, 0.8, { speed: 2.5 });
  fxTimed(4, h.x, h.y + 0.08, h.z, 1.8, 1.8, 1.2, 1.3, 1.6, 0.55, 0.25, { ground: true });
}

function castSkillSlot(slotIdx, aimX, aimZ) {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play' || h.skillChoice) return false;
  const slot = h.skillSlots[slotIdx];
  if (!slot) return false;
  const def = SKILLS[slot.id];
  if (!def) return false;
  if (h.skillCds[slotIdx] > 0.02) { sfx('uiDeny', h.x, h.z, 0.45); return false; }
  if (h.mana < def.mana) {
    UI.manaDeny = 0.75;
    sfx('uiDeny', h.x, h.z, 0.55);
    addFloater(h.x, h.y + 1.85, h.z, '法力不足', '#6eb4ff', 1.0);
    return false;
  }

  const rank = slot.rank || 1;
  h.mana -= def.mana;
  h.skillCds[slotIdx] = def.cd * h.stats.cdr * (1 - (rank - 1) * 0.05);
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
    sfx('slash', h.x, h.z, 0.95, 0.2);
    fxEmbers(h.x, h.y + 0.6, h.z, 16, 0.8);
  } else if (slot.id === 'storm') {
    const range = 10.5;
    const targets = G.mons
      .filter(m => !m.dead && m.hp > 0 && Math.hypot(m.x - h.x, m.z - h.z) < range)
      .sort((a, b) => dist2(a.x, a.z, h.x, h.z) - dist2(b.x, b.z, h.x, h.z))
      .slice(0, 4 + rank);
    sfx('zap', h.x, h.z, 1.0, 0.5);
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
    sfx('cannon', h.x, h.z, 0.78, 0.6);
    sfx('ignite', h.x, h.z, 0.78, 0.8);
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
    sfx('splash', h.x, h.z, 0.95, 0.2);
    sfx('zap', h.x, h.z, 0.55, 0.9);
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
    sfx('ignite', h.x, h.z, 0.9, 0.4);
    fxDust(h.x, h.y + 0.1, h.z, 10, 1.1, { speed: 3 });
  } else if (slot.id === 'warcry') {
    const r = 4.4;
    const heal = Math.round(h.maxHp * (0.14 + rank * 0.03));
    h.hp = Math.min(h.maxHp, h.hp + heal);
    h.buffs.warcry = 5 + rank;
    sfx('horn', h.x, h.z, 0.9, 0.8);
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
    sfx('bow', h.x, h.z, 0.9, 0.7);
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
    sfx('charge', tx, tz, 0.85, 0.3);
    G.meteors.push({
      x: tx, y: ty, z: tz,
      t: 0.65, maxT: 0.65,
      r: 3.8 + rank * 0.38,
      dmg: h.stats.dmg * (3.45 + h.stats.fireDmg) * rankDmgMul,
    });
  }
  return true;
}

function useHealthPotion() {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play') return;
  if (h.potions <= 0 || h.hp >= h.maxHp - 1) { sfx('uiDeny', h.x, h.z, 0.5); return; }
  h.potions--;
  const heal = Math.round(h.maxHp * 0.48);
  h.hp = Math.min(h.maxHp, h.hp + heal);
  sfx('ignite', h.x, h.z, 0.65, 0.2);
  fxTimed(4, h.x, h.y + 0.1, h.z, 3.2, 3.2, 0.35, 2.4, 0.7, 0.85, 0.45, { ground: true });
  addFloater(h.x, h.y + 1.8, h.z, '+' + heal + ' HP', '#7ef28e', 1.15);
}

function breakChestsAround(cx, cz, radius) {
  const B = G.B;
  for (const ch of G.chests) {
    if (ch.broken) continue;
    if (Math.hypot(ch.x - cx, ch.z - cz) <= radius + 0.55) {
      ch.broken = true;
      sfx('hammer', ch.x, ch.z, 0.95, 0.3);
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

function performHeroMeleeHit(arcDeg, reachMul, dmgMul, knockMul = 1.0) {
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
  sfx('slash', h.x, h.z, 0.75, rnd());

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

    // Diablo 3/4 style: melee hits generate Mana!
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

function pickMonsterAt(wx, wz, screenX, screenY) {
  let best = null;
  let bestScore = 1e9;
  for (const m of G.mons) {
    if (m.dead || m.hp <= 0 || m.dying > 0) continue;
    if (fogLiveAt(m.x, m.z) < 0.14 && !m.aggro) continue;
    const wd = Math.hypot(m.x - wx, m.z - wz);
    let sd = 1e9;
    if (screenX !== undefined && screenY !== undefined) {
      const p = UI.proj(m.x, m.y + m.hitH * 0.6, m.z);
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

function findNearestMonster(maxDist = 14) {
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

function updateHero(dt, moveX, moveZ, aimX, aimZ, holdLmb, standAttack, autoAttack = false) {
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

  // Buff timers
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
        sfx('zap', h.x, h.z, 0.45, 0.8);
      }
    }
  }

  // Mana regen + out-of-combat HP regen
  h.mana = Math.min(h.maxMana, h.mana + h.manaRegen * dt);
  if (h.hp < h.maxHp && h.outOfCombatT > 4.0) {
    h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.03 * dt);
  }

  // Auto-trigger nearby Shrines
  for (const sh of G.shrines) {
    if (!sh.used && Math.hypot(sh.x - h.x, sh.z - h.z) < 1.35) activateShrine(sh);
  }

  // Charge dash skill movement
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
    } else if (holdLmb && typeof UI !== 'undefined' && UI.touchAtkDown) {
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

    // Whirlwind Spin skill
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

    // Normal melee swing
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
      if (h.atk < 0 && h.spinT <= 0 && UI.inside && !UI.isTouch && !UI.invOpen) {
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

function drawHero() {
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
  if (UI.hoverMon && !UI.hoverMon.dead && UI.hoverMon !== h.targetMon) {
    const hm = UI.hoverMon;
    FX.add.push(hm.x, hm.y + 0.08, hm.z, hm.rad * 4.1, hm.rad * 4.1, 0, 0, 2.4, 0.65, 0.45, 0.45, 4, 0, 0.5, 1);
  }
}

function hitHero(dmg, kx, kz) {
  const h = G.hero;
  if (!h || h.dead || h.invuln > 0 || h.skillChoice || G.phase !== 'play') return;
  const mitigation = 100 / (100 + h.stats.armor * 1.9);
  const taken = Math.max(2, Math.round(dmg * mitigation));
  h.hp -= taken;
  h.flash = 1;
  h.flinch = 0.85;
  h.invuln = 0.18;
  h.outOfCombatT = 0;
  UI.hurt = 0.9;
  FX.shake = Math.min(1.0, FX.shake + 0.35);
  h.vx += (kx || 0) * 3.8;
  h.vz += (kz || 0) * 3.8;
  sfx('clash', h.x, h.z, 0.8, rnd());
  addFloater(h.x, h.y + 1.7, h.z, '-' + taken, '#ff5c4a', 1.05);

  if (h.stats.powers.has('thorns')) {
    for (const m of G.mons) {
      if (!m.dead && m.hp > 0 && Math.hypot(m.x - h.x, m.z - h.z) < 3.5) {
        fxBolt([h.x, h.y + 0.9, h.z], [m.x, m.y + m.hitH, m.z], 0.18, [1.8, 1.4, 0.5], 0.06);
        hitArpgMonster(m, h.stats.dmg * 0.65, 'shock', (m.x - h.x), (m.z - h.z));
      }
    }
  }

  if (h.hp <= 0) {
    h.hp = 0;
    h.dead = true;
    h.alive = false;
    G.slowmo = 0.9;
    shatter(e => rigHuman(KIT.foot, SPEC.foot, e), h, [0, 2.0, 0], { spread: 1.8, life: 1.4 });
    sfx('footmanDie', h.x, h.z, 1.1);
    setPhase('defeat');
  }
}

function gainXp(amount) {
  const h = G.hero;
  if (!h || h.dead) return;
  h.xp += amount;
  while (h.xp >= h.xpNext) {
    h.xp -= h.xpNext;
    h.lvl++;
    h.xpNext = Math.round(45 * Math.pow(1.38, h.lvl - 1));
    recalcHeroStats(h, true);
    h.potions = Math.min(h.maxPotions, h.potions + 1);
    h.pendingPicks++;
    sfx('horn', h.x, h.z, 0.7);
    lightFlash(h.x, h.y + 1.5, h.z, 0xffd260, 520, 0.65, 22);
    fxTimed(4, h.x, h.y + 0.1, h.z, 6.2, 6.2, 2.4, 1.85, 0.5, 0.95, 0.65, { ground: true });
    fxEmbers(h.x, h.y + 0.5, h.z, 32, 0.8, 1.0, 0.8, 0.25);
    addFloater(h.x, h.y + 2.2, h.z, '升级! Lv.' + h.lvl, '#ffe27a', 1.4);
  }
  if (h.pendingPicks > 0 && !h.skillChoice) openSkillChoice();
}

// ----------------------------------------------------------------------------
// Meteors & Elite Hazards
// ----------------------------------------------------------------------------

function updateMeteorsAndHazards(dt) {
  const B = G.B, h = G.hero;
  for (let i = G.meteors.length - 1; i >= 0; i--) {
    const mt = G.meteors[i];
    mt.t -= dt;
    const u = 1 - Math.max(0, mt.t / mt.maxT);
    const rSz = mt.r * 2.1;
    FX.add.push(mt.x, mt.y + 0.09, mt.z, rSz, rSz, 0, 0, 2.8, 0.6, 0.2, 0.75, 4, 0, 0.5, 1);
    FX.add.push(mt.x, mt.y + 0.1, mt.z, rSz * u, rSz * u, 0, 0, 3.0, 1.2, 0.3, 0.6, 4, 0, 0.5, 1);
    // Falling rock streak
    const skyY = mt.y + (1 - u) * 18.0;
    FX.add.push(mt.x + (1 - u) * 3.0, skyY, mt.z - (1 - u) * 2.0, 1.8, 1.8, 0, 0, 3.2, 1.3, 0.3, 0.95, 0, 0, 0, 0);
    if (mt.t <= 0) {
      fxExplosion(mt.x, mt.y + 0.4, mt.z, 1.35);
      fxDust(mt.x, mt.y + 0.1, mt.z, 20, 2.2, { speed: 4.5 });
      FX.decals.add(B.heightAt, mt.x, mt.z, mt.r * 0.85, 0.04, 0.016, 0.008, 0.8, 20);
      sfx('explode', mt.x, mt.z, 1.15, 0.3);
      FX.shake = 1.15;
      for (const m of G.mons) {
        if (m.dead || m.hp <= 0 || m.dying > 0) continue;
        const d = Math.hypot(m.x - mt.x, m.z - mt.z);
        if (d < mt.r + m.rad) {
          const nx = (m.x - mt.x) / (d || 1), nz = (m.z - mt.z) / (d || 1);
          hitArpgMonster(m, mt.dmg * (1 - 0.3 * d / (mt.r + m.rad)), 'blast', nx * 1.8, nz * 1.8);
        }
      }
      breakChestsAround(mt.x, mt.z, mt.r);
      swapRemove(G.meteors, i);
    }
  }

  for (let i = G.hazards.length - 1; i >= 0; i--) {
    const hz = G.hazards[i];
    hz.t -= dt;
    const u = 1 - Math.max(0, hz.t / hz.maxT);
    const sz = hz.r * 2.05;
    if (hz.kind === 'frost') {
      FX.add.push(hz.x, hz.y + 0.08, hz.z, sz, sz, 0, 0, 0.65, 1.8, 3.0, 0.72, 4, 0, 0.5, 1);
      FX.add.push(hz.x, hz.y + 0.09, hz.z, sz * u, sz * u, 0, 0, 1.2, 2.2, 3.2, 0.55, 4, 0, 0.5, 1);
      if (hz.t <= 0) {
        sfx('splash', hz.x, hz.z, 0.75, 0.4);
        fxSparks(hz.x, hz.y + 0.4, hz.z, 14, 4.5, 0.8, 1.8, 3.0, { size: 0.06, grav: 6 });
        if (h && !h.dead && Math.hypot(h.x - hz.x, h.z - hz.z) < hz.r) {
          hitHero(hz.dmg, (h.x - hz.x), (h.z - hz.z));
        }
        swapRemove(G.hazards, i);
      }
    } else if (hz.kind === 'moltenBomb') {
      FX.add.push(hz.x, hz.y + 0.08, hz.z, sz, sz, 0, 0, 2.9, 0.55, 0.15, 0.75, 4, 0, 0.5, 1);
      FX.add.push(hz.x, hz.y + 0.09, hz.z, sz * u, sz * u, 0, 0, 3.2, 1.2, 0.25, 0.65, 4, 0, 0.5, 1);
      if (hz.t <= 0) {
        fxExplosion(hz.x, hz.y + 0.3, hz.z, 0.95);
        sfx('explode', hz.x, hz.z, 0.95, rnd());
        if (h && !h.dead && Math.hypot(h.x - hz.x, h.z - hz.z) < hz.r) {
          hitHero(hz.dmg, (h.x - hz.x), (h.z - hz.z));
        }
        swapRemove(G.hazards, i);
      }
    } else if (hz.kind === 'firePool') {
      FX.add.push(hz.x, hz.y + 0.07, hz.z, sz, sz, 0, 0, 2.5, 0.75, 0.18, 0.42 * (hz.t / hz.maxT), 4, 0, 0.5, 1);
      if (rnd() < dt * 8) fxPart(hz.x + rr(-0.4, 0.4), hz.y + 0.1, hz.z + rr(-0.4, 0.4), 0, rr(0.6, 1.3), 0, 0.45, 0.055, 2.6, 1.0, 0.2, {});
      hz.tick -= dt;
      if (hz.tick <= 0) {
        hz.tick = 0.45;
        if (h && !h.dead && Math.hypot(h.x - hz.x, h.z - hz.z) < hz.r) {
          hitHero(hz.dmg, 0, 0);
        }
      }
      if (hz.t <= 0) swapRemove(G.hazards, i);
    }
  }
}

// ----------------------------------------------------------------------------
// Monsters, Pack Aggro, Elite Affixes, 2-Phase Bosses & Projectiles
// ----------------------------------------------------------------------------

function spawnArpgMonster(type, x, z, o = {}) {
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

function aggroPack(packId) {
  if (!packId) return;
  for (const m of G.mons) {
    if (!m.dead && m.packId === packId) m.aggro = true;
  }
}

function removeArpgMonster(m) {
  m.dead = true;
  m.alive = false;
  if (m.flame) { removeFlame(m.flame); m.flame = null; }
}

function hitArpgMonster(m, rawDmg, kind, dx, dz, bonusCrit = 0) {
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

  // Shock affix retaliation orbs
  if (m.affixes && m.affixes.includes('shock') && m.shockCd <= 0 && m.hp > 0) {
    m.shockCd = 1.4;
    sfx('zap', m.x, m.z, 0.55, 0.8);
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

  const col = isCrit ? '#ffe26a' : kind === 'shock' ? '#7fd0ff' : kind === 'fire' || kind === 'blast' ? '#ff9442' : kind === 'frost' ? '#9de6ff' : '#f4eee2';
  addFloater(m.x + rr(-0.25, 0.25), m.y + m.hitH + 0.55, m.z, (isCrit ? '暴击 ' : '') + dmg, col, isCrit ? 1.22 : 0.92);
  fxSparks(m.x, m.y + m.hitH, m.z, isCrit ? 9 : 4, isCrit ? 5.0 : 3.4, isCrit ? 3.2 : 2.5, isCrit ? 2.4 : 1.7, 0.7, { size: 0.055, grav: 8 });
  if (isCrit) sfx('clash', m.x, m.z, 0.75, 0.8);

  if (m.hp <= 0) killArpgMonster(m, kind, dx, dz);
  return dmg;
}

function dropArpgCoins(x, y, z, goldAmount, count) {
  G.gold += goldAmount;
  const each = goldAmount / count;
  for (let i = 0; i < count; i++) {
    _lq.set(rr(-1, 1), rr(-1, 1), rr(-1, 1), 1).normalize();
    _lm.compose(_lv.set(x + rr(-0.2, 0.2), y + 0.3, z + rr(-0.2, 0.2)), _lq, _ls.set(1, 1, 1));
    const d = addDebris(KIT.coin, _lm, null, rr(-2.2, 2.2), rr(3.8, 6.4), rr(-2.2, 2.2), rr(8, 16), 3, { coin: rr(0.45, 0.75), bounce: 0.5 });
    if (d) d.value = each;
  }
}

function killArpgMonster(m, kind, dx, dz) {
  const B = G.B, def = m.def, sc = m.scale, dth = def.death;
  if (def.boss) {
    m.dying = 1.65; m.hp = 0; G.slowmo = 1.25;
    sfx('roar', m.x, m.z, 1.1, 1);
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

  // Molten corpse explosion!
  if (m.affixes && m.affixes.includes('molten')) {
    G.hazards.push({
      kind: 'moltenBomb',
      x: m.x, y: m.y, z: m.z, r: 3.1,
      t: 1.2, maxT: 1.2, dmg: Math.round(m.dmg * 1.9),
    });
  }

  const ix = (dx || 0) * 3.0, iz = (dz || 0) * 3.0, up = kind === 'blast' ? 1.8 : 1.1;
  if (dth === 'bones') { shatter(e => rigMonster(e), m, [ix, 1.4 * up, iz], { spread: 1.8, up }); sfx('boneRattle', m.x, m.z, 0.8, rnd()); }
  else if (dth === 'fur') { shatter(e => rigMonster(e), m, [ix, 2.0 * up, iz], { spread: 1.4, life: 0.7 }); sfx('ratSqueal', m.x, m.z, 0.55, rnd()); }
  else if (dth === 'flesh') { shatter(e => rigMonster(e), m, [ix, 1.6 * up, iz], { spread: 1.6, life: 0.75, up }); sfx('squelch', m.x, m.z, 0.7, 0.5); FX.decals.add(B.heightAt, m.x, m.z, 0.6 * sc + 0.2, 0.04, 0.012, 0.012, 0.65, 18); }
  else if (dth === 'bug') { shatter(e => rigMonster(e), m, [ix, 1.8 * up, iz], { spread: 1.7, life: 0.6 }); sfx('squelch', m.x, m.z, 0.5, 0.9); }
  else if (dth === 'rock') { shatter(e => rigMonster(e), m, [ix, 1.6 * up, iz], { spread: 2.0, life: 0.9 }); sfx('hammer', m.x, m.z, 1.0, rnd()); }
  else if (dth === 'ghost') { shatter(e => rigMonster(e), m, [ix * 0.4, 2.2, iz * 0.4], { spread: 0.9, life: 0.5 }); sfx('batScreech', m.x, m.z, 0.5, 0.1); }
  else if (dth === 'wisp') { fxSparks(m.x, m.y + 0.5, m.z, 10, 3.6, 1.8, 1.2, 2.8, { size: 0.06, grav: 2 }); sfx('ignite', m.x, m.z, 0.4, rnd()); }
  else {
    for (let i = 0; i < 8; i++) {
      _lm.compose(_lv.set(m.x + rr(-0.2, 0.2), m.y + 0.3, m.z + rr(-0.2, 0.2)), _lq.identity(), _ls.setScalar(rr(0.9, 1.6)));
      addDebris(KIT.goo, _lm, null, rr(-3, 3) + ix, rr(2, 5), rr(-3, 3) + iz, 0, 2, { goo: 1 });
    }
    sfx('squelch', m.x, m.z, 0.75, 0.5);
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

function finishArpgBoss(m) {
  G.slain++;
  G.bossDown = true;
  G.bossAlive = false;
  gainXp(Math.round(m.def.xp * (1 + G.level * 0.3)));

  shatter(e => rigMonster(e), m, [0, 2.8, 0], { spread: 3.6, up: 1.5, life: 1.6, hold: 0.22 });
  fxDust(m.x, m.y + 0.2, m.z, 26, 2.4, { speed: 4.5, life: 1.6 });
  fxExplosion(m.x, m.y + 1.0, m.z, 1.15);
  FX.shake = 1.2;
  FX.decals.add(G.B.heightAt, m.x, m.z, 2.8, 0.02, 0.017, 0.015, 0.85, 60);
  sfx('bossDie', m.x, m.z, 1.2, 1);

  dropArpgCoins(m.x, m.y + 1.2, m.z, Math.round(m.def.gold * (1 + G.level * 0.35)), 24);
  spawnHealthOrb(m.x + 0.8, m.y, m.z, 0.35);
  spawnHealthOrb(m.x - 0.8, m.y, m.z, 0.35);
  spawnLoot(m.x, m.y + 0.5, m.z, rollItem(G.level, 'rare'));
  spawnLoot(m.x, m.y + 0.6, m.z, rollItem(G.level, rnd() < 0.65 ? 'legendary' : 'rare'));
  if (G.hero) G.hero.potions = Math.min(G.hero.maxPotions, G.hero.potions + 1);

  removeArpgMonster(m);
  openRiftPortal();
}

function updateArpgMonsters(dt) {
  const B = G.B, h = G.hero, mons = G.mons;
  G.bossAlive = false;

  for (const m of mons) {
    if (m.dead) continue;
    const def = m.def;
    if (def.boss) G.bossAlive = true;

    m.flash = Math.max(0, m.flash - dt * 6.5);
    m.flinch = Math.max(0, m.flinch - dt * 4.5);
    m.shockCd = Math.max(0, m.shockCd - dt);
    if (m.slowT > 0) { m.slowT -= dt; if (m.slowT <= 0) m.slowF = 0; }
    if (m.cast > 0) m.cast = Math.max(0, m.cast - dt * 1.2);

    if (m.dying > 0) {
      m.dying -= dt;
      m.flinch = 0.5 + 0.5 * Math.sin(m.dying * 24);
      m.mv = 0; m.atk = -1;
      m.y -= dt * 0.14;
      if (rnd() < dt * 16) fxDust(m.x + rr(-0.9, 0.9), m.y + rr(0.4, 2.5), m.z + rr(-0.9, 0.9), 1, 0.75, { a: 0.45 });
      if (m.dying <= 0) finishArpgBoss(m);
      continue;
    }

    const dx = h && !h.dead ? h.x - m.x : 0;
    const dz = h && !h.dead ? h.z - m.z : 0;
    const dist = Math.hypot(dx, dz);

    if (!def.boss && !m.aggro && h && dist > 52) continue;

    if (!m.aggro && h && !h.dead && dist < (m.elite ? 12.2 : 10.2)) {
      m.aggro = true;
      if (m.packId) aggroPack(m.packId);
    }

    // Boss Phase 2 enrage at < 50% HP
    if (def.boss && !m.bossPhase2 && m.hp < m.maxHp * 0.5) {
      m.bossPhase2 = true;
      m.spdMul *= 1.26;
      m.atkSpdMul *= 1.28;
      sfx('roar', m.x, m.z, 1.2, 0.6);
      lightFlash(m.x, m.y + 2.0, m.z, 0xff5a22, 500, 0.6, 24);
      fxEmbers(m.x, m.y + 1.4, m.z, 36, 1.2);
      FX.shake = Math.min(1.0, FX.shake + 0.55);
      UI.banner(def.name + ' 狂暴二阶段！', 2.4, true);
    }

    // Elite affixes update
    if (m.aggro && m.affixes && m.affixes.length && h && !h.dead) {
      if (m.affixes.includes('frost')) {
        m.affixT -= dt;
        if (m.affixT <= 0 && dist < 12) {
          m.affixT = 5.4;
          G.hazards.push({
            kind: 'frost', x: h.x, y: h.y, z: h.z, r: 2.5,
            t: 1.05, maxT: 1.05, dmg: Math.round(m.dmg * 1.25),
          });
        }
      }
      if (m.affixes.includes('molten')) {
        m.moltenT -= dt;
        if (m.moltenT <= 0) {
          m.moltenT = 0.55;
          G.hazards.push({
            kind: 'firePool', x: m.x, y: m.y, z: m.z, r: 1.15,
            t: 2.4, maxT: 2.4, tick: 0.25, dmg: Math.round(m.dmg * 0.45),
          });
        }
      }
    }

    // Telegraphed special attacks (Bomber explode / Boss Slam)
    if (m.teleT > 0) {
      m.teleT -= dt;
      const u = 1 - Math.max(0, m.teleT / m.teleDur);
      const rSz = m.teleR * 2.05;
      FX.add.push(m.x, m.y + 0.08, m.z, rSz, rSz, 0, 0, 2.8, 0.35 + 0.4 * (1 - u), 0.18, 0.72, 4, 0, 0.5, 1);
      FX.add.push(m.x, m.y + 0.09, m.z, rSz * u, rSz * u, 0, 0, 3.0, 0.55, 0.2, 0.5, 4, 0, 0.5, 1);
      m.mv = damp(m.mv, 0, 12, dt);

      if (m.teleT <= 0) {
        if (m.teleKind === 'explode') {
          fxExplosion(m.x, m.y + 0.4, m.z, 0.95);
          sfx('explode', m.x, m.z, 0.95, rnd());
          if (h && !h.dead && dist < m.teleR) hitHero(def.explode.dmg * (1 + G.level * 0.25), dx / (dist || 1), dz / (dist || 1));
          if (m._memRef) { m._memRef.alive = false; m._memRef.inst = null; }
          removeArpgMonster(m);
          if (m.countsForFloor) G.floorSlain++;
          continue;
        } else if (m.teleKind === 'slam') {
          fxExplosion(m.x, m.y + 0.4, m.z, 1.2);
          fxDust(m.x, m.y + 0.1, m.z, 18, 1.9, { speed: 4.2 });
          sfx('bossStep', m.x, m.z, 1.2, 1);
          FX.shake = Math.min(1.2, FX.shake + 0.75);
          if (h && !h.dead && dist < m.teleR) hitHero(m.dmg * 1.45, dx / (dist || 1), dz / (dist || 1));
          m.cd = def.atkT * 0.95;
          m.teleKind = null;
        }
      }
      continue;
    }

    // Boss Radial Bolt Barrage
    if (def.boss && m.aggro && h && !h.dead) {
      m.bossBarrageT -= dt * (m.bossPhase2 ? 1.45 : 1.0);
      if (m.bossBarrageT <= 0) {
        m.bossBarrageT = 5.4;
        m.cast = 1;
        const nBolts = m.bossPhase2 ? 12 : 8;
        const off = rnd() * TAU;
        sfx('zap', m.x, m.z, 0.85, 0.4);
        for (let b = 0; b < nBolts; b++) {
          const a = off + (b / nBolts) * TAU;
          G.proj.push({
            friendly: false, kind: 'bolt',
            x: m.x, y: m.y + 1.2, z: m.z,
            vx: Math.cos(a) * 6.8, vz: Math.sin(a) * 6.8,
            dmg: Math.round(m.dmg * 0.72), life: 2.2, col: [2.6, 0.75, 0.3], rad: 0.38,
          });
        }
      }
    }

    // Summoners
    if (def.summon && m.aggro && h && !h.dead) {
      m.sumT -= dt;
      if (m.sumT <= 0 && m.sumN < def.summon.max && mons.length < 56) {
        m.sumT = def.summon.every;
        m.sumN++;
        m.cast = 1;
        sfx('ignite', m.x, m.z, 0.65, 0.3);
        for (let i = 0; i < def.summon.n; i++) {
          const a = rnd() * TAU;
          const sx = clamp(m.x + Math.cos(a) * 1.8, -BH + 2, BH - 2);
          const sz = clamp(m.z + Math.sin(a) * 1.8, -BH + 2, BH - 2);
          spawnArpgMonster(def.summon.type, sx, sz, { aggro: true, countsForFloor: false, hpMul: 0.7 });
          fxTimed(4, sx, surfaceY(B, sx, sz) + 0.08, sz, 2.0, 2.0, 0.4, 1.8, 0.7, 0.65, 0.5, { ground: true });
        }
      }
    }

    let moveSpd = def.spd * m.spdMul * (1 - m.slowF);
    if (def.frenzy) moveSpd *= 1 + def.frenzy * (1 - m.hp / m.maxHp);
    if (def.hop) {
      m.hop = (m.hop + dt * def.hop[0] * (1 - m.slowF * 0.5)) % 1;
      moveSpd *= (m.hop > 0.22 && m.hop < 0.62) ? def.hop[1] : 0.15;
    }

    let vx = 0, vz = 0;
    const reach = m.rad + (h ? h.rad : 0.34) + (def.boss ? 1.2 : 0.58);

    if (m.aggro && h && !h.dead) {
      m.yaw = angDamp(m.yaw, Math.atan2(dx, dz), def.boss ? 6.0 : 11, dt);

      if (def.explode && dist < 2.0) {
        m.teleKind = 'explode'; m.teleDur = 0.68; m.teleT = 0.68; m.teleR = def.explode.r;
        sfx('charge', m.x, m.z, 0.7, 0.8);
        continue;
      }

      if (def.ranged) {
        if (dist > def.ranged.dist) { vx = (dx / (dist || 1)) * moveSpd; vz = (dz / (dist || 1)) * moveSpd; }
        else if (dist < def.ranged.dist * 0.55) { vx = -(dx / (dist || 1)) * moveSpd * 0.65; vz = -(dz / (dist || 1)) * moveSpd * 0.65; }
      } else if (dist > reach * 0.88 && m.atk < 0) {
        vx = (dx / (dist || 1)) * moveSpd; vz = (dz / (dist || 1)) * moveSpd;
      }

      m.cd -= dt * m.atkSpdMul;
      if (m.atk >= 0) {
        m.atk += dt / (def.atkT * 0.62) * m.atkSpdMul;
        if (m.atk >= 0.5 && !m.struck) {
          m.struck = true;
          if (def.ranged) {
            const dl = dist || 1;
            G.proj.push({
              friendly: false, kind: 'bolt',
              x: m.x, y: m.y + m.hitH, z: m.z,
              vx: (dx / dl) * def.ranged.spd, vz: (dz / dl) * def.ranged.spd,
              dmg: m.dmg, life: 1.9, col: def.ranged.col, rad: 0.34,
            });
            sfx('bow', m.x, m.z, 0.55, 0.3);
          } else if (dist < reach + 0.65) {
            hitHero(m.dmg, dx / (dist || 1), dz / (dist || 1));
          }
        }
        if (m.atk >= 1) { m.atk = -1; m.cd = def.atkT * rr(0.45, 0.72); }
      } else if (m.cd <= 0) {
        if (def.boss && dist < def.slamR * 0.92 && rnd() < 0.5) {
          m.teleKind = 'slam'; m.teleDur = m.bossPhase2 ? 0.72 : 0.85; m.teleT = m.teleDur; m.teleR = def.slamR;
          sfx('roar', m.x, m.z, 0.85, 0.8);
        } else if (def.ranged ? dist < def.ranged.dist + 2.4 : dist < reach + 0.25) {
          m.atk = 0; m.struck = false;
        }
      }
    }

    const kd = Math.exp(-8 * dt);
    m.vx *= kd; m.vz *= kd;
    const speedMag = Math.hypot(vx, vz);
    resolveMove(B, m, m.x + (vx + m.vx) * dt, m.z + (vz + m.vz) * dt);
    m.mv = damp(m.mv, speedMag > 0.1 ? 1 : 0, 10, dt);
    m.ph += speedMag * dt * (def.boss ? 1.9 : 3.4);

    if (def.boss && speedMag > 0.2) {
      const st = Math.floor(m.ph / PI);
      if (st !== m.step) {
        m.step = st;
        fxDust(m.x, m.y + 0.05, m.z, 5, 0.9, { speed: 2.0 });
        FX.shake = Math.min(0.8, FX.shake + 0.16);
        sfx('bossStep', m.x, m.z, 0.6, 0.6);
      }
    }
  }

  for (let i = 0; i < mons.length; i++) {
    const a = mons[i]; if (a.dead || a.dying > 0) continue;
    for (let j = i + 1; j < mons.length; j++) {
      const b = mons[j]; if (b.dead || b.dying > 0) continue;
      if (Math.abs(b.x - a.x) > 3.2 || Math.abs(b.z - a.z) > 3.2) continue;
      const dx = b.x - a.x, dz = b.z - a.z, rs = a.rad + b.rad;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rs * rs || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), ov = (rs - d) * 0.45;
      const wa = b.mass / (a.mass + b.mass), wb = a.mass / (a.mass + b.mass);
      a.x -= (dx / d) * ov * wa; a.z -= (dz / d) * ov * wa;
      b.x += (dx / d) * ov * wb; b.z += (dz / d) * ov * wb;
    }
  }

  for (let i = mons.length - 1; i >= 0; i--) {
    if (mons[i].dead) swapRemove(mons, i);
  }
}

function updateAndDrawProjectiles(dt) {
  const B = G.B, h = G.hero;
  for (let i = G.proj.length - 1; i >= 0; i--) {
    const p = G.proj[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const gy = B.heightAt(p.x, p.z);
    if (p.kind === 'fireball') {
      p.y = Math.max(gy + 0.35, p.y - dt * 0.3);
      if (rnd() < 0.75) fxPart(p.x + rr(-0.15, 0.15), p.y, p.z + rr(-0.15, 0.15), rr(-0.6, 0.6), rr(0.4, 1.4), rr(-0.6, 0.6), rr(0.25, 0.5), 0.11, 2.8, 1.1, 0.2, { drag: 1.5 });
      FX.add.push(p.x, p.y, p.z, 0.95, 0.95, 0, 0, 3.0, 1.3, 0.35, 0.95, 0, 0, 0, 0);
      FX.add.push(p.x, p.y, p.z, 2.4, 2.4, 0, 0, 2.4, 0.85, 0.2, 0.45, 2, 0, 0, 0);
    } else if (p.kind === 'dagger') {
      p.y = gy + 0.8;
      FX.add.push(p.x, p.y, p.z, 0.42, 0.42, 0, 0, 2.0, 1.4, 3.0, 0.95, 0, 0, 0, 0);
      FX.segs.push(p.x, p.y, p.z, 0.08, p.x - p.vx * 0.04, p.y, p.z - p.vz * 0.04, 0.02, 1.6, 1.0, 2.8, 0.8);
    } else {
      p.y = gy + 0.75;
      const c = p.col;
      if (fogLiveAt(p.x, p.z) >= 0.14) {
        FX.add.push(p.x, p.y, p.z, 0.5, 0.5, 0, 0, c[0], c[1], c[2], 0.95, 0, 0, 0, 0);
        FX.add.push(p.x, p.y, p.z, 1.4, 1.4, 0, 0, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0.45, 2, 0, 0, 0);
      }
    }

    let hit = p.life <= 0 || Math.abs(p.x) > BH - 0.8 || Math.abs(p.z) > BH - 0.8;

    if (p.friendly) {
      if (p.pierce) {
        for (const m of G.mons) {
          if (m.dead || m.hp <= 0 || m.dying > 0 || p.hitSet.has(m)) continue;
          if (Math.hypot(m.x - p.x, m.z - p.z) < m.rad + p.rad + 0.2) {
            p.hitSet.add(m);
            const sp = Math.hypot(p.vx, p.vz) || 1;
            hitArpgMonster(m, p.dmg, 'sword', p.vx / sp, p.vz / sp, p.bonusCrit || 0);
          }
        }
        breakChestsAround(p.x, p.z, 0.55);
        if (hit) swapRemove(G.proj, i);
      } else {
        for (const m of G.mons) {
          if (m.dead || m.hp <= 0 || m.dying > 0) continue;
          if (Math.hypot(m.x - p.x, m.z - p.z) < m.rad + p.rad + 0.25) { hit = true; break; }
        }
        if (hit) {
          fxExplosion(p.x, gy + 0.3, p.z, 1.05);
          sfx('explode', p.x, p.z, 0.95, rnd());
          FX.decals.add(B.heightAt, p.x, p.z, p.splash * 0.75, 0.04, 0.018, 0.01, 0.7, 16);
          for (const m of G.mons) {
            if (m.dead || m.hp <= 0 || m.dying > 0) continue;
            const d = Math.hypot(m.x - p.x, m.z - p.z);
            if (d < p.splash + m.rad) {
              const nx = (m.x - p.x) / (d || 1), nz = (m.z - p.z) / (d || 1);
              hitArpgMonster(m, p.dmg * (1 - 0.35 * d / (p.splash + m.rad)), 'blast', nx, nz);
            }
          }
          breakChestsAround(p.x, p.z, p.splash * 0.8);
          swapRemove(G.proj, i);
        }
      }
    } else {
      if (h && !h.dead && Math.hypot(h.x - p.x, h.z - p.z) < h.rad + p.rad) {
        const sp = Math.hypot(p.vx, p.vz) || 1;
        hitHero(p.dmg, p.vx / sp, p.vz / sp);
        hit = true;
      }
      if (hit) swapRemove(G.proj, i);
    }
  }
}

const _mtv = new THREE.Vector3();
function drawArpgMonster(m, t) {
  // True Fog of War culling: monsters in pitch-black unexplored or out-of-sight unaggroed zones stay hidden!
  const liveVis = fogLiveAt(m.x, m.z);
  if (liveVis < 0.16 && (!m.aggro || fogExpAt(m.x, m.z) < 0.12)) return;

  const M = rigMonster(m);
  const ey = EYES[m.type], c = m.def.eye, sc = m.scale;
  const tw = 0.8 + 0.2 * Math.sin(t * 9 + m.lseed * 7);

  if (ey) {
    for (const sg of [-1, 1]) {
      _mtv.set(sg * ey[0], ey[1], ey[2]).applyMatrix4(M);
      FX.add.push(_mtv.x, _mtv.y, _mtv.z, ey[3] * sc * 1.5, ey[3] * sc * 1.5, 0, 0, c[0], c[1], c[2], tw, 0, 0, 0, 0);
    }
  }
  if (m.elite) {
    FX.add.push(m.x, m.y + 0.08, m.z, (m.rad * 4.4), (m.rad * 4.4), 0, 0, 2.3, 1.55, 0.35, 0.55 * tw, 4, 0, 0.5, 1);
    m.lx = m.x; m.ly = m.y + 1.1; m.lz = m.z;
  }
  if (m.type === 'wisp') {
    const k = m.tint || [1, 1, 1];
    FX.add.push(m.x, m.y + 0.8, m.z, 0.36, 0.36, 0, 0, k[0] * 2.4, k[1] * 2.4, k[2] * 2.4, tw, 0, 0, 0, 0);
    FX.add.push(m.x, m.y + 0.8, m.z, 1.7, 1.7, 0, 0, k[0] * 0.5, k[1] * 0.5, k[2] * 0.5, 0.55 * tw, 2, 0, 0, 0);
    m.lx = m.x; m.ly = m.y + 0.9; m.lz = m.z;
  }
  if (m.torch && m.flame) {
    const p = RIGOUT.torch;
    m.flame.x = p.x; m.flame.y = p.y; m.flame.z = p.z;
    m.lx = p.x; m.ly = p.y + 0.2; m.lz = p.z;
  }
  if (m.slowT > 0 && rnd() < 0.22) {
    const a = rnd() * TAU;
    fxBolt([m.x, m.y + m.hitH, m.z], [m.x + Math.cos(a) * m.rad * 1.3, m.y + m.hitH + rr(-0.2, 0.4), m.z + Math.sin(a) * m.rad * 1.3], 0.08, [0.45, 0.75, 1.5], 0.028);
  }
  if (m.hp < m.maxHp || m.elite || m.def.boss) {
    let label = null;
    if (m.def.boss) label = m.def.name;
    else if (m.elite) {
      const af = (m.affixes || []).map(k => ELITE_AFFIXES[k].name).join('·');
      label = (af ? '[' + af + '] ' : '精英·') + m.def.name;
    }
    G.hbars.push({
      x: m.x, y: m.y + m.def.top * sc / m.def.scale + 0.25, z: m.z,
      f: sat(m.hp / m.maxHp),
      boss: !!m.def.boss,
      elite: !!m.elite,
      name: label,
    });
  }
}
