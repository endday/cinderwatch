// V1.3 局内规则：20 分钟单局、18 分钟风暴预警、20 分钟崩塌（每秒 3% 生命），三类撤离点（回响之门 + 钥匙裂隙 + 封印祭坛）、撤离拦截波与动态裂隙异象。
import { TAU, rnd, rr, clamp } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { RIFT_KEY, extractTimeOf } from '../data/camp.js';
import { AFFIX_KEYS } from '../data/monsters.js';
import { BH } from '../world/constants.js';
import { FX, fxTimed } from '../render/fx.js';
import { G, CAMP } from './state.js';
import { addFloater } from './combat-text.js';
import { heroDie, spawnArpgMonster } from './combat.js';
import { calcRaidLootValue } from './inventory.js';
import { enterRiftPortal, findSpawnSpot } from './floor.js';
import { surfaceY, isWalkable } from './physics.js';
import { settleRaid } from './camp.js';

export const RAID_LIMIT = 1200;        // V1.3 单局硬上限 20 分钟
export const STORM_WARN_TIME = 1080;   // 18:00 风暴预警
export const EXTRACT_TIME = 5;         // 基础撤离读条 5 秒（Lv.10 缩至 4 秒）
export const EXTRACT_RANGE = 4.2;      // 读条期间必须留在这个范围内
export const SEAL_HOLD_TIME = 16;      // 封印祭坛守点充能 16 秒
export const SEAL_HOLD_RANGE = 8.0;    // 封印祭坛守点半径 8 米
export const EXTRACT_AMBUSH_CD = 35;   // 撤离拦截波冷却（秒）
export const currentExtractTime = () => extractTimeOf(CAMP.lvl || 1);

export function formatClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export const raidLeft = () => Math.max(0, (G.raidLimit || RAID_LIMIT) - (G.raidT || 0));

export function hasRiftKey(h) {
  return !!(h && h.bag && h.bag.some(it => it && it.slot === 'junk' && it.junk === RIFT_KEY.id));
}

// target 是 { kind: 'portal' } 或 { kind: 'exit', idx }
export function riftPos(target) {
  if (!target) return null;
  if (target.kind === 'portal') return G.portal;
  return G.exits[target.idx] || null;
}

// 这道撤离点现在能做什么
export function riftOptions(target) {
  const pos = riftPos(target);
  if (!pos) return null;
  if (target.kind === 'exit' && pos.kind === 'seal') {
    const active = !!pos.active;
    return {
      name: pos.name || '封印祭坛',
      isSeal: true,
      sealActive: active,
      canExtract: !active,
      extractHint: active
        ? '仪式已启动 · 请留在 8 米光环内守点！'
        : '免费守点 16 秒（圈内可移动作战 · 2波增援 · 额外 +120金/+60经验/+3碎片）',
      canDeep: false,
      deepHint: '',
      nextFloor: G.level + 2,
    };
  }
  const needKey = target.kind === 'exit' && pos.need === 'key';
  const hasKey = hasRiftKey(G.hero);
  const canDeep = false; // V1.3 第 1 期移除"深入下一层"，固定图一局一撤
  const extT = currentExtractTime();
  return {
    name: target.kind === 'portal' ? '回响之门' : (pos.name || '钥匙裂隙'),
    isSeal: false,
    sealActive: false,
    canExtract: !needKey || hasKey,
    extractHint: needKey
      ? (hasKey ? `消耗 1 把裂隙钥匙 · 静默近道（读条 ${extT} 秒 · 不刷拦截波）` : '需要裂隙钥匙（圣物匣/精英/首领掉落，或营地商人购买）')
      : `无条件撤离（读条 ${extT} 秒 · 会惊动附近敌人并触发拦截）`,
    canDeep,
    deepHint: '',
    nextFloor: G.level + 2,
  };
}

// 撤离/守点期间在 11~16 米外围生成增援拦截怪（不掉尸/杂物，防刷装）
export function spawnAmbushWave(cx, cz, count = 2, opts = {}) {
  const B = G.B;
  if (!B || !B.heightAt) return 0;
  const pool = (B.mapDef && B.mapDef.ambushPool) || ['rat', 'ghoul', 'skel', 'knight'];
  let spawned = 0;
  for (let i = 0; i < count; i++) {
    const isLastTough = !!opts.tough && i === count - 1;
    const ty = isLastTough
      ? pool[pool.length - 1]
      : pool[Math.floor(rnd() * Math.max(1, pool.length - (opts.tough ? 0 : 1)))];
    const ang = (i / Math.max(1, count)) * TAU + rr(-0.45, 0.45);
    const dist = rr(11, 15.5);
    const tx = clamp(cx + Math.cos(ang) * dist, -BH + 5, BH - 5);
    const tz = clamp(cz + Math.sin(ang) * dist, -BH + 5, BH - 5);
    const [sx, sz] = findSpawnSpot(B, tx, tz, 2.6);
    if (B.isBlockedByWall && B.isBlockedByWall(sx, sz, 0.5)) continue;
    const m = spawnArpgMonster(ty, sx, sz, {
      aggro: true,
      role: 'roamer',
      homeX: cx,
      homeZ: cz,
      countsForFloor: false,
      hpMul: opts.hpMul || 0.85,
    });
    if (!m) continue;
    m.isAmbush = true;
    m.aiState = 'combat';
    m.alert = 100;
    fxTimed(4, sx, m.y + 0.1, sz, 2.4, 2.4, 2.8, 0.65, 0.35, 0.85, 0.55, { ground: true });
    BUS.emit('ui:soundCue', { x: sx, z: sz, kind: 'combat', color: '#ff5247', dur: 1.8 });
    spawned++;
  }
  return spawned;
}

// 中局动态裂隙异象：在腹地/深区地标刷新限时高价值圣物匣与护卫
export function spawnRiftAnomaly() {
  const B = G.B, h = G.hero;
  if (!B || !B.heightAt || !B.pois || (B.lay && B.lay.tutorial)) return null;
  const cands = B.pois.filter(p => p && p.type !== 'keep' && (p.zone === 'yellow' || p.zone === 'red') && (!h || Math.hypot(p.x - h.x, p.z - h.z) >= 22));
  const pool = cands.length ? cands : B.pois.filter(p => p && p.type !== 'keep');
  if (!pool.length) return null;
  const poi = pool[Math.floor(rnd() * pool.length)];
  const [x, z] = findSpawnSpot(B, poi.x + rr(-4, 4), poi.z + rr(-4, 4), 2.5);
  const y = surfaceY(B, x, z);
  const box = {
    x, y, z, kind: 'relic', zone: poi.zone || 'yellow', ry: rnd() * TAU,
    opened: false, _savedProg: 0,
    customName: '裂隙异象圣物匣', isAnomaly: true,
    lI: 32, lCol: 0xffd24a, lx: x, ly: y + 1.0, lz: z, lseed: rnd() * 9,
    _glow: 0.34,
  };
  G.containers.push(box);

  const [gx, gz] = findSpawnSpot(B, x + rr(-3.2, 3.2), z + rr(-3.2, 3.2), 2.0);
  if (isWalkable(B, gx, gz, 0.45)) {
    const aPool = (B.mapDef && B.mapDef.ambushPool) || ['knight', 'skel', 'ghoul'];
    const gType = aPool[aPool.length - 1] || 'knight';
    const afx = AFFIX_KEYS[Math.floor(rnd() * AFFIX_KEYS.length)];
    spawnArpgMonster(gType, gx, gz, {
      elite: true, role: 'elite', affixes: [afx],
      homeX: x, homeZ: z, zone: poi.zone || 'yellow',
      hpMul: 0.72, countsForFloor: false,
    });
  }

  G.anomaly = { x, z, name: poi.name || '裂隙异象', box, t: 0 };
  BUS.emit('sfx', { name: 'horn', x, z, gain: 0.95, p: 0.7 });
  BUS.emit('ui:soundCue', { x, z, kind: 'alarm', color: '#ffd24a', dur: 2.6 });
  BUS.emit('ui:banner', { title: '✦ 裂隙异象 · ' + (poi.name || '野外') + '降临秘宝圣物匣！', dur: 3.4, danger: false });
  return G.anomaly;
}

export function beginExtract(target) {
  const opt = riftOptions(target);
  if (!opt || !opt.canExtract || G.phase !== 'play' || G.scene !== 'raid' || !G.hero || G.hero.dead) return false;
  const pos = riftPos(target);
  if (target.kind === 'exit' && pos && pos.kind === 'seal') {
    G.channel = null;
    G.extracting = 0;
    G.extractTarget = null;
    pos.active = true;
    pos.holdT = pos.holdT || 0;
    pos.holdDur = pos.holdDur || SEAL_HOLD_TIME;
    pos.holdR = pos.holdR || SEAL_HOLD_RANGE;
    pos.waveStage = pos.waveStage || 0;
    pos.noiseAcc = 0;
    pos.inRing = true;
    G.sealExitActive = { kind: 'exit', idx: target.idx };
    BUS.emit('noise', { x: pos.x, z: pos.z, r: 40, kind: 'alarm' });
    BUS.emit('sfx', { name: 'horn', x: pos.x, z: pos.z, gain: 0.95, p: 0.55 });
    BUS.emit('ui:banner', { title: '✦ 封印仪式启动！留在 8 米圈内守住 ' + pos.holdDur + ' 秒！', dur: 2.8, danger: true });
    return true;
  }

  const isKey = target.kind === 'exit' && pos && pos.need === 'key';
  if (isKey) {
    const i = G.hero.bag.findIndex(it => it && it.slot === 'junk' && it.junk === RIFT_KEY.id);
    if (i < 0) return false;
    G.hero.bag.splice(i, 1);
    addFloater(G.hero.x, G.hero.y + 1.8, G.hero.z, '裂隙钥匙已消耗', '#8ff2c0', 1.1);
    if (G.raidLog) G.raidLog.keyExit = (G.raidLog.keyExit || 0) + 1;
  }
  const extT = currentExtractTime();
  G.channel = null;
  G.extractTarget = { kind: target.kind, idx: target.idx };
  G.extracting = extT;
  G.extractNoiseAcc = 0;
  if (isKey) {
    G.extractAmbushDone = true;
    G.extractAmbushTimer = 0;
    BUS.emit('noise', { x: G.hero.x, z: G.hero.z, r: 18, kind: 'extract' });
    BUS.emit('ui:banner', { title: '静默撤离中 · 原地读条 ' + extT + ' 秒（移动取消，受击回退）', dur: 2.0, danger: false });
  } else {
    const canAmbush = (G.extractAmbushCd || 0) <= 0;
    G.extractAmbushDone = !canAmbush;
    G.extractAmbushTimer = canAmbush ? 1.2 : 0;
    BUS.emit('noise', { x: G.hero.x, z: G.hero.z, r: 34, kind: 'alarm' });
    BUS.emit('ui:banner', { title: '撤离信号已发出 · 读条 ' + extT + ' 秒（小心拦截！）', dur: 2.2, danger: false });
  }
  BUS.emit('sfx', { name: 'ignite', x: G.hero.x, z: G.hero.z, gain: 0.8, p: 0.5 });
  return true;
}

export function useRiftDeep(target) {
  const opt = riftOptions(target);
  if (!opt || !opt.canDeep || G.phase !== 'play' || G.scene !== 'raid') return false;
  G.extracting = 0;
  G.extractTarget = null;
  enterRiftPortal();
  return true;
}

// 裂隙异象圣物匣的存续时间（秒）：超时还没打开就移除，让出第二次刷新
const ANOMALY_TTL = 300;

// 每帧调用（只在局内、战斗阶段）
export function updateRaid(rdt) {
  if (G.scene !== 'raid' || G.phase !== 'play') return;
  const h = G.hero;
  if (!h || h.dead) return;
  G.runT += rdt;
  G.extractAmbushCd = Math.max(0, (G.extractAmbushCd || 0) - rdt);

  if (G.extracting > 0) {
    const t = G.extractTarget;
    const pos = riftPos(t);
    const isKey = !!(t && t.kind === 'exit' && pos && pos.need === 'key');
    const still = pos && Math.hypot(h.x - pos.x, h.z - pos.z) < EXTRACT_RANGE && h.mv < 0.25;
    if (!still) {
      G.extracting = 0;
      G.extractTarget = null;
      G.extractAmbushTimer = 0;
      addFloater(h.x, h.y + 1.7, h.z, '撤离中断 · 离开了撤离点', '#ff8a7a', 1.1);
    } else {
      G.extractNoiseAcc = (G.extractNoiseAcc || 0) + rdt;
      if (G.extractNoiseAcc >= 1.5) {
        G.extractNoiseAcc = 0;
        BUS.emit('noise', { x: h.x, z: h.z, r: isKey ? 14 : 28, kind: isKey ? 'extract' : 'alarm' });
      }
      if (!G.extractAmbushDone && (G.extractAmbushTimer || 0) > 0) {
        G.extractAmbushTimer -= rdt;
        if (G.extractAmbushTimer <= 0) {
          G.extractAmbushDone = true;
          if (!isKey && G.B && G.B.heightAt && !(G.B.lay && G.B.lay.tutorial)) {
            const hasCore = !!(h.bag && h.bag.some(it => it && it.questItem));
            const highHeat = hasCore || calcRaidLootValue(h) >= 800;
            const cnt = spawnAmbushWave(pos.x, pos.z, highHeat ? 3 : 2, { tough: highHeat, hpMul: highHeat ? 0.92 : 0.78 });
            if (cnt > 0) {
              G.extractAmbushCd = EXTRACT_AMBUSH_CD;
              BUS.emit('sfx', { name: 'horn', x: pos.x, z: pos.z, gain: 0.85, p: 0.7 });
              BUS.emit('ui:banner', { title: '⚠ 追猎者闻声赶来！先击退或边躲边撤！', dur: 2.4, danger: true });
            }
          }
        }
      }
      const prevSec = Math.ceil(G.extracting);
      G.extracting -= rdt;
      const nextSec = Math.ceil(G.extracting);
      if (G.extracting <= 0) {
        settleRaid('extract');
        return;
      }
      if (nextSec < prevSec) {
        const prog = Math.max(0, Math.min(1, 1 - G.extracting / currentExtractTime()));
        BUS.emit('sfx', { name: 'extractTick', x: h.x, z: h.z, gain: 0.72, p: prog });
      }
    }
  }

  // 封印祭坛守点充能（圈内可自由移动作战，离开光环则暂停进度）
  for (const e of (G.exits || [])) {
    if (!e || !e.alive || e.kind !== 'seal' || !e.active) continue;
    const holdR = e.holdR || SEAL_HOLD_RANGE;
    const holdDur = e.holdDur || SEAL_HOLD_TIME;
    const inRing = Math.hypot(h.x - e.x, h.z - e.z) <= holdR;
    e.inRing = inRing;
    e.noiseAcc = (e.noiseAcc || 0) + rdt;
    if (e.noiseAcc >= 3.5) {
      e.noiseAcc = 0;
      BUS.emit('noise', { x: e.x, z: e.z, r: 40, kind: 'alarm' });
    }
    if (inRing) {
      const prevSec = Math.floor(e.holdT || 0);
      e.holdT = (e.holdT || 0) + rdt;
      const nextSec = Math.floor(e.holdT);
      if (nextSec > prevSec) {
        BUS.emit('sfx', { name: 'extractTick', x: e.x, z: e.z, gain: 0.55, p: clamp(e.holdT / holdDur, 0, 1) });
      }
      if ((e.waveStage || 0) === 0 && e.holdT >= 2.5) {
        e.waveStage = 1;
        spawnAmbushWave(e.x, e.z, 3, { hpMul: 0.85 });
        BUS.emit('sfx', { name: 'horn', x: e.x, z: e.z, gain: 0.9, p: 0.65 });
        BUS.emit('ui:banner', { title: '⚠ 第 1 波裂隙增援逼近！', dur: 2.2, danger: true });
      }
      if ((e.waveStage || 0) === 1 && e.holdT >= 9.5) {
        e.waveStage = 2;
        spawnAmbushWave(e.x, e.z, 4, { tough: true, hpMul: 0.92 });
        BUS.emit('sfx', { name: 'horn', x: e.x, z: e.z, gain: 1.0, p: 0.5 });
        BUS.emit('ui:banner', { title: '⚠ 第 2 波强敌来袭 · 守住最后几秒！', dur: 2.2, danger: true });
      }
      if (e.holdT >= holdDur) {
        e.active = false;
        G.sealExitActive = null;
        settleRaid('extract', { viaSeal: true });
        return;
      }
    }
  }

  G.raidT += rdt;

  // 中局动态裂隙异象（每局最多触发 2 次：打开后标记消失；超时未开则连箱子一起移除）
  if (G.anomaly) {
    const ab = G.anomaly.box;
    G.anomaly.t = (G.anomaly.t || 0) + rdt;
    if (ab && ab.opened) {
      G.anomaly = null;
    } else if (ab && G.anomaly.t >= ANOMALY_TTL && !(G.channel && G.channel.target === ab)) {
      const i = G.containers.indexOf(ab);
      if (i >= 0) G.containers.splice(i, 1);
      G.anomaly = null;
      BUS.emit('ui:banner', { title: '裂隙异象已消散', dur: 2.4, danger: false });
    }
  }
  if (G.B && G.B.kind === 'raid_fixed' && !(G.B.lay && G.B.lay.tutorial) && !G.anomaly && (G.anomalyCount || 0) < 2 && (G.nextAnomalyT || 0) > 0 && G.raidT >= G.nextAnomalyT) {
    spawnRiftAnomaly();
    G.anomalyCount = (G.anomalyCount || 0) + 1;
    G.nextAnomalyT = G.anomalyCount === 1 ? rr(420, 480) : 0;
  }

  // V1.3：移除每 30 秒怪物狂暴，改为 18:00 风暴预警 + 20:00 崩塌
  if (!G.stormWarned && G.raidT >= Math.min(STORM_WARN_TIME, G.raidLimit - 120) && G.raidLimit > 120) {
    G.stormWarned = true;
    BUS.emit('sfx', { name: 'horn', x: h.x, z: h.z, gain: 1.0, p: 0.5 });
    BUS.emit('ui:banner', { title: '风暴预警 · 2 分钟后灰烬裂隙崩塌，请立即撤离！', dur: 3.8, danger: true });
  }

  if (G.raidT >= G.raidLimit) {
    if (!G.collapse) {
      G.collapse = true;
      BUS.emit('ui:banner', { title: '裂隙崩塌！每秒损失 3% 生命，快撤离！', dur: 3.5, danger: true });
    }
    G.collapseAcc += rdt;
    if (G.collapseAcc >= 1.0) {
      G.collapseAcc -= 1.0;
      h.hp -= Math.max(1, Math.round(h.maxHp * 0.03));
      BUS.emit('ui:hurt', 0.65);
      if (h.hp <= 0) heroDie();
    }
  }
}

// 撤离点的地面光环和光柱，每帧调用。
export function drawRaidFx() {
  for (const e of G.exits) {
    if (!e || !e.alive) continue;
    e.lx = e.x; e.ly = e.y + 1.2; e.lz = e.z;
    const pulse = 0.85 + 0.15 * Math.sin(G.t * 4 + (e.lseed || 0));
    if (e.kind === 'seal') {
      const col = e.active ? (e.inRing === false ? [2.8, 0.9, 0.35] : [2.8, 2.0, 0.45]) : [2.2, 1.45, 0.38];
      FX.add.push(e.x, e.y + 0.1, e.z, 3.2 * pulse, 3.2 * pulse, 0, 0, col[0], col[1], col[2], 0.72, 4, 0, 0.5, 1);
      FX.segs.push(e.x, e.y + 0.1, e.z, 0.2 * pulse, e.x, e.y + (e.active ? 6.2 : 4.5), e.z, 0.06, col[0], col[1], col[2], 0.78);
      if (e.active) {
        const ringDia = (e.holdR || SEAL_HOLD_RANGE) * 2.02;
        const prog = clamp((e.holdT || 0) / Math.max(1, e.holdDur || SEAL_HOLD_TIME), 0, 1);
        FX.add.push(e.x, e.y + 0.11, e.z, ringDia, ringDia, 0, 0, col[0], col[1], col[2], e.inRing === false ? 0.65 : 0.78, 4, 0, 0.48, 1);
        FX.add.push(e.x, e.y + 0.13, e.z, ringDia * Math.max(0.1, prog), ringDia * Math.max(0.1, prog), 0, 0, 2.9, 2.4, 0.75, 0.68, 4, 0, 0.5, 1);
      }
      continue;
    }
    const col = [0.3, 1.35, 0.72];
    FX.add.push(e.x, e.y + 0.1, e.z, 3.0 * pulse, 3.0 * pulse, 0, 0, col[0], col[1], col[2], 0.7, 4, 0, 0.5, 1);
    FX.segs.push(e.x, e.y + 0.1, e.z, 0.18 * pulse, e.x, e.y + 4.2, e.z, 0.05, col[0], col[1], col[2], 0.7);
  }
  if (G.anomaly && G.anomaly.box && !G.anomaly.box.opened) {
    const ab = G.anomaly.box;
    const ap = 0.8 + 0.2 * Math.sin(G.t * 6);
    FX.segs.push(ab.x, ab.y + 0.1, ab.z, 0.22 * ap, ab.x, ab.y + 7.2, ab.z, 0.06, 2.9, 2.1, 0.45, 0.85);
    FX.add.push(ab.x, ab.y + 0.12, ab.z, 3.8 * ap, 3.8 * ap, 0, 0, 2.8, 1.85, 0.4, 0.68, 4, 0, 0.5, 1);
  }
  if (G.extracting > 0 && G.extractTarget) {
    const pos = riftPos(G.extractTarget);
    if (pos) {
      const extT = Math.max(0.5, currentExtractTime());
      const prog = Math.max(0, Math.min(1, 1 - G.extracting / extT));
      const r1 = 3.8 * (1 - prog * 0.68);
      const r2 = 2.6 - 0.5 * Math.sin(G.t * 8);
      const wave = 2.5 + ((G.t * 5.2) % 1) * 7.5;
      FX.add.push(pos.x, pos.y + 0.1, pos.z, wave, wave, 0, 0, 0.4, 2.2, 1.4, 0.35 * (1 - (wave - 2.5) / 7.5), 4, 0, 0.5, 1);
      FX.add.push(pos.x, pos.y + 0.12, pos.z, r1, r1, 0, 0, 0.45, 2.5, 1.35, 0.85, 4, 0, 0.55, 1);
      FX.add.push(pos.x, pos.y + 0.14, pos.z, r2, r2, 0, 0, 0.85, 2.8, 1.8, 0.55 + 0.35 * prog, 4, 0, 0.5, 1);
      FX.segs.push(pos.x, pos.y + 0.1, pos.z, 0.12, pos.x, pos.y + 3.0 + prog * 3.5, pos.z, 0.03, 0.55, 2.6, 1.5, 0.78);
    }
  }
}
