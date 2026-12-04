// V1.3 局内规则：20 分钟单局、18 分钟风暴预警、20 分钟崩塌（每秒 3% 生命），两类撤离点（回响之门 + 钥匙裂隙）。
import { BUS } from '../core/bus.js';
import { RIFT_KEY, extractTimeOf } from '../data/camp.js';
import { FX } from '../render/fx.js';
import { G, CAMP } from './state.js';
import { addFloater } from './combat-text.js';
import { heroDie } from './combat.js';
import { enterRiftPortal } from './floor.js';
import { settleRaid } from './camp.js';

export const RAID_LIMIT = 1200;        // V1.3 单局硬上限 20 分钟
export const STORM_WARN_TIME = 1080;   // 18:00 风暴预警
export const EXTRACT_TIME = 5;         // 基础撤离读条 5 秒（Lv.10 缩至 4 秒）
export const EXTRACT_RANGE = 4.2;      // 读条期间必须留在这个范围内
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
  const needKey = target.kind === 'exit' && pos.need === 'key';
  const hasKey = hasRiftKey(G.hero);
  const canDeep = false; // V1.3 第 1 期移除"深入下一层"，固定图一局一撤
  const extT = currentExtractTime();
  return {
    name: target.kind === 'portal' ? '回响之门' : (pos.name || '钥匙裂隙'),
    canExtract: !needKey || hasKey,
    extractHint: needKey ? (hasKey ? `会消耗 1 把裂隙钥匙（读条 ${extT} 秒）` : '需要裂隙钥匙（圣物匣、精英和首领会掉）') : `无条件撤离（读条 ${extT} 秒）`,
    canDeep,
    deepHint: '',
    nextFloor: G.level + 2,
  };
}

export function beginExtract(target) {
  const opt = riftOptions(target);
  if (!opt || !opt.canExtract || G.phase !== 'play' || G.scene !== 'raid' || !G.hero || G.hero.dead) return false;
  if (target.kind === 'exit' && riftPos(target).need === 'key') {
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
  BUS.emit('sfx', { name: 'ignite', x: G.hero.x, z: G.hero.z, gain: 0.8, p: 0.5 });
  BUS.emit('ui:banner', { title: '撤离中 · 原地读条 ' + extT + ' 秒（移动取消，受击回退）', dur: 2.0, danger: false });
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

// 每帧调用（只在局内、战斗阶段）
export function updateRaid(rdt) {
  if (G.scene !== 'raid' || G.phase !== 'play') return;
  const h = G.hero;
  if (!h || h.dead) return;
  G.runT += rdt;

  if (G.extracting > 0) {
    const t = G.extractTarget;
    const pos = riftPos(t);
    const still = pos && Math.hypot(h.x - pos.x, h.z - pos.z) < EXTRACT_RANGE && h.mv < 0.25;
    if (!still) {
      G.extracting = 0;
      G.extractTarget = null;
      addFloater(h.x, h.y + 1.7, h.z, '撤离中断 · 离开了撤离点', '#ff8a7a', 1.1);
    } else {
      G.extracting -= rdt;
      if (G.extracting <= 0) {
        settleRaid('extract');
        return;
      }
    }
  }

  G.raidT += rdt;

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
    const col = [0.3, 1.35, 0.72];
    FX.add.push(e.x, e.y + 0.1, e.z, 3.0 * pulse, 3.0 * pulse, 0, 0, col[0], col[1], col[2], 0.7, 4, 0, 0.5, 1);
    FX.segs.push(e.x, e.y + 0.1, e.z, 0.18 * pulse, e.x, e.y + 4.2, e.z, 0.05, col[0], col[1], col[2], 0.7);
  }
}
