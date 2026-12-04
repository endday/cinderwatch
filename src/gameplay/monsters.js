import * as THREE from '../core/three.js';
import { PI, TAU, sat, clamp, damp, angDamp, rnd, rr, swapRemove } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { ELITE_AFFIXES } from '../data/monsters.js';
import { BH } from '../world/constants.js';
import { FX, lightFlash, fxPart, fxDust, fxSparks, fxEmbers, fxExplosion, fxBolt, fxTimed } from '../render/fx.js';
import { RIGOUT } from '../render/rig.js';
import { G } from './state.js';
import { fogExpAt, fogLiveAt } from './fog.js';
import { surfaceY, resolveMove } from './physics.js';
import {
  spawnArpgMonster, removeArpgMonster, hitArpgMonster,
  finishArpgBoss, hitHero, breakChestsAround, rigMonster, EYES,
} from './combat.js';
import { updateMonsterAI, roleDefOf } from './ai.js';

export function updateMeteorsAndHazards(dt) {
  const B = G.B, h = G.hero;
  for (let i = G.meteors.length - 1; i >= 0; i--) {
    const mt = G.meteors[i];
    mt.t -= dt;
    const u = 1 - Math.max(0, mt.t / mt.maxT);
    const rSz = mt.r * 2.1;
    FX.add.push(mt.x, mt.y + 0.09, mt.z, rSz, rSz, 0, 0, 2.8, 0.6, 0.2, 0.75, 4, 0, 0.5, 1);
    FX.add.push(mt.x, mt.y + 0.1, mt.z, rSz * u, rSz * u, 0, 0, 3.0, 1.2, 0.3, 0.6, 4, 0, 0.5, 1);
    const skyY = mt.y + (1 - u) * 18.0;
    FX.add.push(mt.x + (1 - u) * 3.0, skyY, mt.z - (1 - u) * 2.0, 1.8, 1.8, 0, 0, 3.2, 1.3, 0.3, 0.95, 0, 0, 0, 0);
    if (mt.t <= 0) {
      fxExplosion(mt.x, mt.y + 0.4, mt.z, 1.35);
      fxDust(mt.x, mt.y + 0.1, mt.z, 20, 2.2, { speed: 4.5 });
      FX.decals.add(B.heightAt, mt.x, mt.z, mt.r * 0.85, 0.04, 0.016, 0.008, 0.8, 20);
      BUS.emit('sfx', { name: 'explode', x: mt.x, z: mt.z, gain: 1.15, p: 0.3 });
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
        BUS.emit('sfx', { name: 'splash', x: hz.x, z: hz.z, gain: 0.75, p: 0.4 });
        fxSparks(hz.x, hz.y + 0.4, hz.z, 14, 4.5, 0.8, 1.8, 3.0, { size: 0.06, grav: 6 });
        if (h && !h.dead && Math.hypot(h.x - hz.x, h.z - hz.z) < hz.r) {
          hitHero(hz.dmg, h.x - hz.x, h.z - hz.z, { heavy: true });
        }
        swapRemove(G.hazards, i);
      }
    } else if (hz.kind === 'moltenBomb') {
      FX.add.push(hz.x, hz.y + 0.08, hz.z, sz, sz, 0, 0, 2.9, 0.55, 0.15, 0.75, 4, 0, 0.5, 1);
      FX.add.push(hz.x, hz.y + 0.09, hz.z, sz * u, sz * u, 0, 0, 3.2, 1.2, 0.25, 0.65, 4, 0, 0.5, 1);
      if (hz.t <= 0) {
        fxExplosion(hz.x, hz.y + 0.3, hz.z, 0.95);
        BUS.emit('sfx', { name: 'explode', x: hz.x, z: hz.z, gain: 0.95, p: rnd() });
        if (h && !h.dead && Math.hypot(h.x - hz.x, h.z - hz.z) < hz.r) {
          hitHero(hz.dmg, h.x - hz.x, h.z - hz.z, { heavy: true });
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

export function updateArpgMonsters(dt) {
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
    if (m.stunT > 0) m.stunT = Math.max(0, m.stunT - dt);
    if (m.shieldBreakT > 0) m.shieldBreakT = Math.max(0, m.shieldBreakT - dt);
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

    // 眩晕时不能动不能打
    if (m.stunT > 0) {
      m.mv = damp(m.mv, 0, 12, dt);
      m.atk = -1;
      continue;
    }

    const dx = h && !h.dead ? h.x - m.x : 0;
    const dz = h && !h.dead ? h.z - m.z : 0;
    const dist = Math.hypot(dx, dz);

    if (!def.boss && !m.aggro && m.aiState === 'idle' && h && dist > 56) continue;

    // 4 态感知状态机（驻守/巡逻 -> 警觉 -> 战斗 -> 回归）
    const aiTarget = updateMonsterAI(m, dt, h, B);
    const role = roleDefOf(m);

    if (def.boss && !m.bossPhase2 && m.hp < m.maxHp * 0.5) {
      m.bossPhase2 = true;
      m.spdMul *= 1.22;
      m.atkSpdMul *= 1.24;
      BUS.emit('sfx', { name: 'roar', x: m.x, z: m.z, gain: 1.2, p: 0.6 });
      lightFlash(m.x, m.y + 2.0, m.z, 0xff5a22, 500, 0.6, 24);
      fxEmbers(m.x, m.y + 1.4, m.z, 36, 1.2);
      FX.shake = Math.min(1.0, FX.shake + 0.55);
      BUS.emit('ui:banner', { title: def.name + ' 狂暴二阶段！', dur: 2.4, danger: true });
    }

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

    // 重击 / 自爆 / 首领跺地前摇红圈（翻滚 0.34s 无敌可躲开）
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
          BUS.emit('sfx', { name: 'explode', x: m.x, z: m.z, gain: 0.95, p: rnd() });
          if (h && !h.dead && dist < m.teleR) hitHero(def.explode.dmg, dx / (dist || 1), dz / (dist || 1), { heavy: true });
          if (m._memRef) { m._memRef.alive = false; m._memRef.inst = null; }
          removeArpgMonster(m);
          if (m.countsForFloor) G.floorSlain++;
          continue;
        } else if (m.teleKind === 'slam' || m.teleKind === 'heavy') {
          const isSlam = m.teleKind === 'slam';
          fxExplosion(m.x, m.y + 0.3, m.z, isSlam ? 1.2 : 0.75);
          fxDust(m.x, m.y + 0.1, m.z, isSlam ? 18 : 10, isSlam ? 1.9 : 1.2, { speed: 3.5 });
          BUS.emit('sfx', { name: isSlam ? 'bossStep' : 'hammer', x: m.x, z: m.z, gain: 1.0, p: 0.7 });
          FX.shake = Math.min(1.2, FX.shake + (isSlam ? 0.75 : 0.35));
          if (h && !h.dead && dist < m.teleR) {
            hitHero(m.dmg * (isSlam ? 1.45 : 1.35), dx / (dist || 1), dz / (dist || 1), { heavy: true });
          }
          m.cd = def.atkT * 1.1;
          m.teleKind = null;
        }
      }
      continue;
    }

    if (def.boss && m.aggro && h && !h.dead) {
      m.bossBarrageT -= dt * (m.bossPhase2 ? 1.45 : 1.0);
      if (m.bossBarrageT <= 0) {
        m.bossBarrageT = 5.4;
        m.cast = 1;
        const nBolts = m.bossPhase2 ? 12 : 8;
        const off = rnd() * TAU;
        BUS.emit('sfx', { name: 'zap', x: m.x, z: m.z, gain: 0.85, p: 0.4 });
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

    if (def.summon && m.aggro && h && !h.dead) {
      m.sumT -= dt;
      if (m.sumT <= 0 && m.sumN < def.summon.max && mons.length < 56) {
        m.sumT = def.summon.every;
        m.sumN++;
        m.cast = 1;
        BUS.emit('sfx', { name: 'ignite', x: m.x, z: m.z, gain: 0.65, p: 0.3 });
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

    // 6.10 应对远程：看到拿弓/法杖的玩家，快怪直线冲锋 ×1.3
    const heroRanged = h && h.stats && h.stats.weaponStyle !== 'melee';
    if (m.aggro && heroRanged && def.fastRush) moveSpd *= 1.3;

    let vx = 0, vz = 0;
    const reach = m.rad + (h ? h.rad : 0.34) + (def.boss ? 1.2 : 0.58);

    if (m.aggro && h && !h.dead) {
      m.yaw = angDamp(m.yaw, Math.atan2(dx, dz), role.turnSpd || 10, dt);

      if (def.explode && dist < 2.0) {
        m.teleKind = 'explode'; m.teleDur = 0.68; m.teleT = 0.68; m.teleR = def.explode.r;
        BUS.emit('sfx', { name: 'charge', x: m.x, z: m.z, gain: 0.7, p: 0.8 });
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
            BUS.emit('sfx', { name: 'bow', x: m.x, z: m.z, gain: 0.55, p: 0.3 });
          } else if (dist < reach + 0.65) {
            hitHero(m.dmg, dx / (dist || 1), dz / (dist || 1));
          }
        }
        if (m.atk >= 1) { m.atk = -1; m.cd = def.atkT * rr(0.45, 0.72); }
      } else if (m.cd <= 0) {
        if (def.boss && dist < def.slamR * 0.92 && rnd() < 0.5) {
          m.teleKind = 'slam'; m.teleDur = m.bossPhase2 ? 0.72 : 0.85; m.teleT = m.teleDur; m.teleR = def.slamR;
          BUS.emit('sfx', { name: 'roar', x: m.x, z: m.z, gain: 0.85, p: 0.8 });
        } else if (!def.ranged && (m.role === 'guardian' || m.role === 'elite') && dist < reach + 0.65 && rnd() < 0.42) {
          // V1.3 6.8：驻守者 0.45s、精英 0.60s 重击前摇红圈
          m.teleKind = 'heavy';
          m.teleDur = m.role === 'elite' ? 0.60 : 0.45;
          m.teleT = m.teleDur;
          m.teleR = reach + 0.85;
          BUS.emit('sfx', { name: 'charge', x: m.x, z: m.z, gain: 0.55, p: 0.6 });
        } else if (def.ranged ? dist < def.ranged.dist + 2.4 : dist < reach + 0.25) {
          m.atk = 0; m.struck = false;
        }
      }
    } else if (aiTarget) {
      const tdx = aiTarget.x - m.x, tdz = aiTarget.z - m.z, td = Math.hypot(tdx, tdz);
      if (td > 0.25) {
        const sp = moveSpd * (aiTarget.spdScale || 0.7);
        vx = (tdx / td) * sp;
        vz = (tdz / td) * sp;
        m.yaw = angDamp(m.yaw, Math.atan2(vx, vz), role.turnSpd || 8, dt);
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
        BUS.emit('sfx', { name: 'bossStep', x: m.x, z: m.z, gain: 0.6, p: 0.6 });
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

export function updateAndDrawProjectiles(dt) {
  const B = G.B, h = G.hero;
  for (let i = G.proj.length - 1; i >= 0; i--) {
    const p = G.proj[i];
    p.life -= dt;
    const prevX = p.x, prevZ = p.z;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const gy = B ? B.heightAt(p.x, p.z) : 0;

    // 弹道被密林、乱石堆、巨岩和墙挡住（V1.3 5.8 / 7.7）
    let blocked = false;
    if (B && B.hasLineOfSight && !B.hasLineOfSight(prevX, prevZ, p.x, p.z)) {
      blocked = true;
    }

    if (p.kind === 'fireball') {
      p.y = Math.max(gy + 0.35, p.y - dt * 0.3);
      if (rnd() < 0.75) fxPart(p.x + rr(-0.15, 0.15), p.y, p.z + rr(-0.15, 0.15), rr(-0.6, 0.6), rr(0.4, 1.4), rr(-0.6, 0.6), rr(0.25, 0.5), 0.11, 2.8, 1.1, 0.2, { drag: 1.5 });
      FX.add.push(p.x, p.y, p.z, 0.95, 0.95, 0, 0, 3.0, 1.3, 0.35, 0.95, 0, 0, 0, 0);
      FX.add.push(p.x, p.y, p.z, 2.4, 2.4, 0, 0, 2.4, 0.85, 0.2, 0.45, 2, 0, 0, 0);
    } else if (p.kind === 'dagger') {
      p.y = gy + 0.8;
      FX.add.push(p.x, p.y, p.z, 0.42, 0.42, 0, 0, 2.0, 1.4, 3.0, 0.95, 0, 0, 0, 0);
      FX.segs.push(p.x, p.y, p.z, 0.08, p.x - p.vx * 0.04, p.y, p.z - p.vz * 0.04, 0.02, 1.6, 1.0, 2.8, 0.8);
    } else if (p.kind === 'arrow') {
      p.y = gy + 0.85;
      FX.segs.push(p.x, p.y, p.z, 0.05, p.x - p.vx * 0.035, p.y, p.z - p.vz * 0.035, 0.025, 2.5, 2.1, 1.3, 0.95);
    } else if (p.kind === 'spellbolt') {
      p.y = gy + 0.85;
      const c = p.col || [0.7, 1.4, 2.9];
      FX.add.push(p.x, p.y, p.z, 0.52, 0.52, 0, 0, c[0], c[1], c[2], 0.95, 0, 0, 0, 0);
      FX.add.push(p.x, p.y, p.z, 1.3, 1.3, 0, 0, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0.45, 2, 0, 0, 0);
    } else {
      p.y = gy + 0.75;
      const c = p.col;
      if (fogLiveAt(p.x, p.z) >= 0.14) {
        FX.add.push(p.x, p.y, p.z, 0.5, 0.5, 0, 0, c[0], c[1], c[2], 0.95, 0, 0, 0, 0);
        FX.add.push(p.x, p.y, p.z, 1.4, 1.4, 0, 0, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0.45, 2, 0, 0, 0);
      }
    }

    let hit = blocked || p.life <= 0 || Math.abs(p.x) > BH - 0.8 || Math.abs(p.z) > BH - 0.8;

    // 射程衰减：超出射程每米少 6%，最低 40%
    const falloffMul = () => {
      if (!p.maxRange || p.ox === undefined) return 1.0;
      const traveled = Math.hypot(p.x - p.ox, p.z - p.oz);
      if (traveled <= p.maxRange) return 1.0;
      return Math.max(0.4, 1 - (traveled - p.maxRange) * 0.06);
    };

    if (p.friendly) {
      if (p.kind === 'arrow' || p.kind === 'spellbolt') {
        for (const m of G.mons) {
          if (m.dead || m.hp <= 0 || m.dying > 0) continue;
          if (Math.hypot(m.x - p.x, m.z - p.z) < m.rad + p.rad + 0.22) {
            const sp = Math.hypot(p.vx, p.vz) || 1;
            const dKind = p.kind === 'arrow' ? 'pierce' : (p.dmgKind || 'shock');
            hitArpgMonster(m, p.dmg * falloffMul(), dKind, p.vx / sp, p.vz / sp, p.bonusCrit || 0, {
              charged: !!p.charged,
              heavy: !!p.heavy,
              ranged: true,
              fromX: p.ox !== undefined ? p.ox : prevX,
              fromZ: p.oz !== undefined ? p.oz : prevZ,
            });
            hit = true;
            break;
          }
        }
        if (hit) {
          if (blocked) fxSparks(p.x, gy + 0.7, p.z, 4, 2.2, 1.8, 1.6, 1.2, { size: 0.04 });
          swapRemove(G.proj, i);
        }
      } else if (p.pierce) {
        for (const m of G.mons) {
          if (m.dead || m.hp <= 0 || m.dying > 0 || p.hitSet.has(m)) continue;
          if (Math.hypot(m.x - p.x, m.z - p.z) < m.rad + p.rad + 0.2) {
            p.hitSet.add(m);
            const sp = Math.hypot(p.vx, p.vz) || 1;
            hitArpgMonster(m, p.dmg, 'pierce', p.vx / sp, p.vz / sp, p.bonusCrit || 0, { ranged: true });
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
          BUS.emit('sfx', { name: 'explode', x: p.x, z: p.z, gain: 0.95, p: rnd() });
          if (B) FX.decals.add(B.heightAt, p.x, p.z, p.splash * 0.75, 0.04, 0.018, 0.01, 0.7, 16);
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
      if (!blocked && h && !h.dead && Math.hypot(h.x - p.x, h.z - p.z) < h.rad + p.rad) {
        const sp = Math.hypot(p.vx, p.vz) || 1;
        hitHero(p.dmg, p.vx / sp, p.vz / sp);
        hit = true;
      }
      if (hit) swapRemove(G.proj, i);
    }
  }
}

const _mtv = new THREE.Vector3();
export function drawArpgMonster(m, t) {
  // V1.3 5.9：拐角后面完全不可见，只在当前可见度 >= 0.16 时渲染
  const liveVis = fogLiveAt(m.x, m.z);
  if (liveVis < 0.16) return;

  const M = rigMonster(m);
  const ey = EYES[m.type], c = m.def.eye, sc = m.scale;
  const tw = 0.8 + 0.2 * Math.sin(t * 9 + m.lseed * 7);

  if (ey) {
    for (const sg of [-1, 1]) {
      _mtv.set(sg * ey[0], ey[1], ey[2]).applyMatrix4(M);
      FX.add.push(_mtv.x, _mtv.y, _mtv.z, ey[3] * sc, ey[3] * sc, 0, 0, c[0] * tw, c[1] * tw, c[2] * tw, 0.95, 0, 0, 0, 0);
    }
  }
  if (m.flame) {
    m.flame.x = RIGOUT.torch.x; m.flame.y = RIGOUT.torch.y; m.flame.z = RIGOUT.torch.z;
    m.lx = m.flame.x; m.ly = m.flame.y; m.lz = m.flame.z;
  } else {
    m.lx = m.x; m.ly = m.y + m.hitH + 0.3; m.lz = m.z;
  }
  if (m.elite && !m.def.boss) {
    const p = 0.85 + 0.15 * Math.sin(t * 5 + m.lseed);
    FX.add.push(m.x, m.y + 0.08, m.z, m.rad * 4.5 * p, m.rad * 4.5 * p, 0, 0, 2.2, 1.5, 0.4, 0.65, 4, 0, 0.5, 1);
  }
  if (m.stunT > 0) {
    FX.add.push(m.x, m.y + m.hitH + 0.6, m.z, 0.9, 0.9, 0, 0, 2.8, 2.4, 0.5, 0.85, 4, 0, 0.5, 1);
  }
  if ((m.hp < m.maxHp || m.elite || m.aiState === 'alert' || m.aiState === 'combat') && !m.dying) {
    const afxTxt = (m.affixes && m.affixes.length)
      ? m.affixes.map(k => ELITE_AFFIXES[k] ? ELITE_AFFIXES[k].name : k).join('·')
      : '';
    G.hbars.push({
      x: m.x, y: m.y + m.def.top * m.scale + 0.32, z: m.z,
      f: sat(m.hp / m.maxHp),
      boss: !!m.def.boss,
      elite: !!m.elite,
      aiState: m.aiState || 'idle',
      alert: m.alert || 0,
      heavyArmor: m.def.armorType === 'heavy',
      shielded: (m.role === 'guardian' || m.role === 'elite') && (m.shieldBreakT || 0) <= 0,
      name: m.elite ? (m.def.name + (afxTxt ? ' [' + afxTxt + ']' : '')) : '',
    });
  }
}
