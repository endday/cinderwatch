// V1.3 敌人 4 态感知状态机（驻守或巡逻 -> 警觉 -> 战斗 -> 回归）与噪音系统
import { PI, TAU, clamp, angDamp, rnd, rr } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { G } from './state.js';
import { isHeroLit } from './fog.js';

export const AI_ROLES = {
  scavenger: { name: '拾荒者',   vision: 9,  fovDeg: 120, hear: 12, chase: 22, leash: 0,  gainFar: 35, gainNear: 200, decay: 20, turnSpd: 10 },
  roamer:    { name: '游荡者',   vision: 12, fovDeg: 140, hear: 16, chase: 30, leash: 0,  gainFar: 30, gainNear: 200, decay: 15, turnSpd: 10 },
  guardian:  { name: '驻守者',   vision: 10, fovDeg: 160, hear: 14, chase: 0,  leash: 12, gainFar: 40, gainNear: 200, decay: 12, turnSpd: 4.5 },
  elite:     { name: '守箱精英', vision: 12, fovDeg: 160, hear: 18, chase: 0,  leash: 16, gainFar: 30, gainNear: 200, decay: 10, turnSpd: 5.5 },
  boss:      { name: '驻区首领', vision: 16, fovDeg: 360, hear: 20, chase: 0,  leash: 24, gainFar: 999, gainNear: 999, decay: 0, turnSpd: 6.0 },
};

export function roleDefOf(m) {
  if (!m) return AI_ROLES.scavenger;
  if (m.role && AI_ROLES[m.role]) return AI_ROLES[m.role];
  if (m.def && m.def.boss) return AI_ROLES.boss;
  if (m.elite) return AI_ROLES.elite;
  return AI_ROLES.scavenger;
}

export function initMonsterAI(m, o = {}) {
  m.role = o.role || (m.def && m.def.boss ? 'boss' : (m.elite ? 'elite' : 'scavenger'));
  m.aiState = m.aggro ? 'combat' : 'idle';
  m.alert = m.aggro ? 100 : 0;
  m.homeX = o.homeX !== undefined ? o.homeX : m.x;
  m.homeZ = o.homeZ !== undefined ? o.homeZ : m.z;
  m.homeYaw = o.yaw !== undefined ? o.yaw : m.yaw;
  m.patrol = Array.isArray(o.patrol) && o.patrol.length >= 2 ? o.patrol : null;
  m.patrolIdx = 0;
  m.wanderX = m.homeX;
  m.wanderZ = m.homeZ;
  m.wanderT = rr(1.5, 4.0);
  m.investX = m.x;
  m.investZ = m.z;
  m.lostSightT = 0;
  m.stunT = 0;
  m.shieldBreakT = 0;
  m.rushFromShotT = 0;
}

// 叫来 12 米内的同伴进入警觉（取代旧的整群秒拉 aggroPack）
export function alertNearbyAllies(sourceMon, radius = 12, targetX = null, targetZ = null) {
  if (!sourceMon) return 0;
  let alerted = 0;
  const tx = targetX !== null ? targetX : (G.hero ? G.hero.x : sourceMon.x);
  const tz = targetZ !== null ? targetZ : (G.hero ? G.hero.z : sourceMon.z);
  for (const o of G.mons) {
    if (!o || o === sourceMon || o.dead || o.hp <= 0 || o.dying > 0) continue;
    if (o.aiState === 'combat') continue;
    if (Math.hypot(o.x - sourceMon.x, o.z - sourceMon.z) <= radius) {
      o.alert = Math.max(o.alert || 0, 55);
      o.aiState = 'alert';
      o.investX = tx;
      o.investZ = tz;
      alerted++;
    }
  }
  return alerted;
}

// 噪音事件处理（由 BUS 'noise' 触发）
export function handleNoiseEvent(ev) {
  if (!ev || G.scene !== 'raid' || G.phase !== 'play') return 0;
  const { x, z, r = 0, kind = '' } = ev;
  if (r <= 0) return 0;
  const isAlarm = kind === 'alarm' || r >= 35;
  let heard = 0;
  for (const m of G.mons) {
    if (!m || m.dead || m.hp <= 0 || m.dying > 0) continue;
    const role = roleDefOf(m);
    const d = Math.hypot(m.x - x, m.z - z);
    // 警报传满 40 米；普通声音受自身听觉半径和噪音半径共同限制
    const maxHear = isAlarm ? r : Math.min(r, role.hear);
    if (d > maxHear) continue;
    if (m.aiState === 'combat') continue;
    // 10% 距离误差
    const err = d * 0.10;
    m.investX = x + rr(-err, err);
    m.investZ = z + rr(-err, err);
    m.alert = Math.min(99, (m.alert || 0) + (isAlarm ? 75 : 50));
    m.aiState = 'alert';
    heard++;
  }
  return heard;
}

// 怪物被从视野外射中时的应对（6.10）
export function onMonsterShotFromAfar(m, originX, originZ) {
  if (!m || m.dead) return;
  const dx = originX - m.x, dz = originZ - m.z, d = Math.hypot(dx, dz) || 1;
  const step = Math.min(8, d);
  m.investX = m.x + (dx / d) * step;
  m.investZ = m.z + (dz / d) * step;
  m.rushFromShotT = 3.5;
  if (m.aiState !== 'combat') {
    m.alert = Math.max(m.alert || 0, 75);
    m.aiState = 'alert';
  }
}

// 计算某只怪是否能用眼睛看到英雄（含视野锥、视线遮挡、深区光暗与潜行修正）
export function canMonsterSeeHero(m, h, B) {
  if (!m || !h || h.dead) return { seen: false, dist: 1e9, lit: false };
  const role = roleDefOf(m);
  const dx = h.x - m.x, dz = h.z - m.z;
  const dist = Math.hypot(dx, dz);

  // 2 米内无视朝向直接发现（前提是没有隔着墙）
  const hasLOS = !B || !B.hasLineOfSight || B.hasLineOfSight(m.x, m.z, h.x, h.z);
  if (!hasLOS) return { seen: false, dist, lit: false };
  if (dist <= 2.0) return { seen: true, dist, immediate: true, lit: isHeroLit(h, B) };

  // 视野距离修正：深区无光 ×0.6；举火把/火光 ×1.2；潜行 ×0.5
  const zone = B && B.zoneAt ? B.zoneAt(m.x, m.z) : 'green';
  const lit = isHeroLit(h, B);
  let visMul = 1.0;
  if (lit) visMul *= 1.2;
  else if (zone === 'red') visMul *= 0.6;
  if (h.stealth) visMul *= 0.5;

  const visDist = role.vision * visMul;
  if (dist > visDist) return { seen: false, dist, lit };

  if (role.fovDeg < 359) {
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
    const dot = (dx * fx + dz * fz) / (dist || 1);
    const halfCos = Math.cos((role.fovDeg * 0.5) * PI / 180);
    if (dot < halfCos) return { seen: false, dist, lit };
  }
  return { seen: true, dist, immediate: false, lit };
}

function nearestExitPos(x, z) {
  let best = G.portal || null;
  let bd = best ? Math.hypot(best.x - x, best.z - z) : 1e9;
  for (const e of (G.exits || [])) {
    if (!e || !e.alive) continue;
    const d = Math.hypot(e.x - x, e.z - z);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

// 4 态感知更新：返回非战斗时的移动目标 { x, z, spdScale } 或 null
export function updateMonsterAI(m, dt, h, B = G.B) {
  if (!m.aiState) initMonsterAI(m);
  const role = roleDefOf(m);
  if (m.rushFromShotT > 0) m.rushFromShotT = Math.max(0, m.rushFromShotT - dt);

  const sight = canMonsterSeeHero(m, h, B);

  // 崩塌开始后：未死且不在战斗的怪持续围猎英雄或封锁最近的撤离点（不再衰减脱战）
  if (G.collapse && m.aiState !== 'combat') {
    const heroClose = h && !h.dead && Math.hypot(h.x - m.x, h.z - m.z) <= 45;
    const target = heroClose ? h : nearestExitPos(m.x, m.z);
    if (target) {
      m.aiState = 'alert';
      m.alert = Math.max(m.alert || 0, 68);
      m.investX = target.x;
      m.investZ = target.z;
    }
  }

  if (m.aiState === 'combat') {
    m.aggro = true;
    m.alert = 100;
    const homeDist = Math.hypot(m.x - m.homeX, m.z - m.homeZ);
    const maxRange = role.leash > 0 ? role.leash : role.chase;
    if (sight.seen) {
      m.lostSightT = 0;
    } else {
      m.lostSightT = (m.lostSightT || 0) + dt;
    }
    const lostLimit = G.collapse ? 6.0 : 4.0;
    if ((!G.collapse && maxRange > 0 && homeDist > maxRange) || m.lostSightT > lostLimit) {
      m.aiState = 'return';
      m.aggro = false;
      m.alert = 0;
      m.lostSightT = 0;
    }
    return null;
  }

  // 非战斗状态：视觉涨警觉
  if (sight.seen) {
    if (sight.immediate || role.gainFar >= 500) {
      m.alert = 100;
    } else {
      const baseRate = sight.dist <= 3.0 ? role.gainNear : role.gainFar;
      const litGainMul = sight.lit ? 1.5 : 1.0;
      m.alert = Math.min(100, (m.alert || 0) + baseRate * litGainMul * dt);
    }
    m.investX = h.x;
    m.investZ = h.z;
    if (m.alert >= 100) {
      m.aiState = 'combat';
      m.aggro = true;
      m.lostSightT = 0;
      BUS.emit('ui:soundCue', { x: m.x, z: m.z, kind: 'combat', color: '#ff5247', dur: 1.5 });
      alertNearbyAllies(m, m.role === 'roamer' ? 16 : 12, h.x, h.z);
      return null;
    }
    if (m.alert > 0 && m.aiState !== 'alert') {
      m.aiState = 'alert';
      BUS.emit('ui:soundCue', { x: m.x, z: m.z, kind: 'alert', color: '#ffcf54', dur: 1.1 });
    }
  } else if (m.aiState === 'alert') {
    if (G.collapse) {
      m.alert = Math.max(65, m.alert || 0);
    } else {
      m.alert = Math.max(0, (m.alert || 0) - role.decay * dt);
      if (m.alert <= 0) {
        m.aiState = 'return';
      }
    }
  }

  if (m.aiState === 'alert') {
    const id = Math.hypot(m.investX - m.x, m.investZ - m.z);
    if (m.alert >= 50 && id > 1.2) {
      // 驻守者/精英平时不超出自身驻点半径；崩塌后全图破限封锁撤离点
      const hDist = Math.hypot(m.investX - m.homeX, m.investZ - m.homeZ);
      if (G.collapse || role.leash <= 0 || hDist <= role.leash) {
        return { x: m.investX, z: m.investZ, spdScale: m.rushFromShotT > 0 ? 1.3 : (G.collapse ? 0.88 : 0.72) };
      }
    }
    // 未过 50% 或已到达调查点：停下转向动静方向
    if (id > 0.2) m.yaw = angDamp(m.yaw, Math.atan2(m.investX - m.x, m.investZ - m.z), role.turnSpd, dt);
    return null;
  }

  if (m.aiState === 'return') {
    const hd = Math.hypot(m.homeX - m.x, m.homeZ - m.z);
    if (hd <= 1.2) {
      m.aiState = 'idle';
      m.yaw = angDamp(m.yaw, m.homeYaw, role.turnSpd, dt);
      return null;
    }
    return { x: m.homeX, z: m.homeZ, spdScale: 0.78 };
  }

  // idle 状态：游荡者沿巡逻路线走；拾荒者 8m 内小幅游荡；驻守者/精英/首领原地值守
  if (m.role === 'roamer' && m.patrol) {
    const pt = m.patrol[m.patrolIdx % m.patrol.length];
    const pd = Math.hypot(pt[0] - m.x, pt[1] - m.z);
    if (pd < 1.5) {
      m.patrolIdx = (m.patrolIdx + 1) % m.patrol.length;
    }
    return { x: pt[0], z: pt[1], spdScale: 0.65 };
  }
  if (m.role === 'scavenger') {
    m.wanderT -= dt;
    if (m.wanderT <= 0) {
      m.wanderT = rr(2.5, 5.5);
      const a = rnd() * TAU, rad = rr(1.5, 6.5);
      m.wanderX = m.homeX + Math.cos(a) * rad;
      m.wanderZ = m.homeZ + Math.sin(a) * rad;
    }
    if (Math.hypot(m.wanderX - m.x, m.wanderZ - m.z) > 1.0) {
      return { x: m.wanderX, z: m.wanderZ, spdScale: 0.48 };
    }
  }
  return null;
}
