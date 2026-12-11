import { clamp, PI, TAU } from '../core/util.js';
import { RARITY, SLOT_NAME, SHRINE_TYPES, DATA_SOURCES } from '../data/items.js';
import { CONTAINERS, CAMP_STATIONS, RIFT_KEY } from '../data/camp.js';
import { CAM } from '../render/camera.js';
import { nearestChestGuard, hasLootLeft } from '../gameplay/containers.js';
import { hasRiftKey } from '../gameplay/raid.js';
import { G } from '../gameplay/state.js';
import { tutorialActive } from '../gameplay/camp.js';
import { roleDefOf } from '../gameplay/ai.js';
import { fogExpAt, fogLiveAt, isHeroLit } from '../gameplay/fog.js';
import { getHeroChargeProgress, getChargePalette } from '../gameplay/hero.js';
import { pickupGroundLoot, itemDisplayName, itemSummary, isGearSlot, itemBaseSize, itemValuePerCell, calcRaidLootValue } from '../gameplay/inventory.js';
import { U, hexCss, proj, INTERACT_RANGE, requestInteractTarget } from './context.js';
import {
  addHit, hitContains, isHover, isAsciiOnly, textC, pxText, drawPxIcon, drawGothicPanel, drawWorldTag,
} from './primitives.js';

function drawStealthGuides(ctx, hero) {
  if (!hero || hero.dead || !G.mons || !G.mons.length) return;
  const B = G.B;
  const inRed = !!(B && B.zoneAt && B.zoneAt(hero.x, hero.z) === 'red');
  const lit = isHeroLit(hero, B);
  const reach = (hero.stats && hero.stats.reach) || 2.1;
  const powers = (hero.stats && hero.stats.powers) || new Set();
  const omni = powers.has('omni_backstab');

  for (const m of G.mons) {
    if (!m || m.dead || m.hp <= 0 || m.dying > 0) continue;
    if (m.aiState === 'combat' || m.aggro) continue;
    if (fogLiveAt(m.x, m.z) < 0.08) continue;
    const dx = hero.x - m.x, dz = hero.z - m.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 22) continue;

    if (hero.stealth || (m.alert || 0) > 5) {
      const role = roleDefOf(m);
      let visMul = inRed ? (lit ? 1.0 : 0.65) : (lit ? 1.2 : 1.0);
      if (hero.stealth) visMul *= 0.5;
      const r = clamp(role.vision * visMul, 2.2, 9.5);
      const alertFrac = clamp((m.alert || 0) / 100, 0, 1);
      const cr = Math.round(218 + 37 * alertFrac);
      const cg = Math.round(190 - 104 * alertFrac);
      const cb = Math.round(118 - 64 * alertFrac);
      const fillCol = `rgba(${cr},${cg},${cb},${(0.11 + 0.14 * alertFrac).toFixed(3)})`;
      const lineCol = `rgba(${cr},${cg},${cb},${(0.38 + 0.36 * alertFrac).toFixed(3)})`;

      if (typeof ctx.moveTo === 'function' && typeof ctx.lineTo === 'function') {
        const pts = [];
        const baseY = (m.y || 0) + 0.08;
        if (role.fovDeg >= 359) {
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * TAU;
            const p = proj(m.x + Math.sin(a) * r, baseY, m.z + Math.cos(a) * r);
            if (p) pts.push(p);
          }
        } else {
          const origin = proj(m.x, baseY, m.z);
          if (origin) pts.push(origin);
          const halfRad = (role.fovDeg * 0.5) * PI / 180;
          const yaw = m.yaw || 0;
          for (let i = 0; i <= 6; i++) {
            const a = yaw - halfRad + (i / 6) * halfRad * 2;
            const p = proj(m.x + Math.sin(a) * r, baseY, m.z + Math.cos(a) * r);
            if (p) pts.push(p);
          }
        }
        if (pts.length >= 3) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          if (typeof ctx.closePath === 'function') ctx.closePath();
          ctx.fillStyle = fillCol;
          ctx.fill();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = lineCol;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    const fx = Math.sin(m.yaw || 0), fz = Math.cos(m.yaw || 0);
    const dot = dist > 0.05 ? ((dx * fx + dz * fz) / dist) : 1;
    const maxCueDist = hero.stealth ? 8.5 : (reach + (m.rad || 0.4) + 2.4);
    if ((omni || dot < -0.5) && dist <= maxCueDist) {
      const tp = proj(m.x, (m.y || 0) + (m.hitH || 0.85) + 0.45, m.z);
      if (tp && tp.on) {
        const inStrike = dist <= reach + (m.rad || 0.4) + 0.45;
        const pulse = inStrike ? (0.75 + 0.25 * Math.sin(G.t * 10)) : 0.72;
        ctx.save();
        ctx.globalAlpha = pulse;
        textC(ctx, inStrike ? '◆ 背刺' : '背刺', tp.x, tp.y, inStrike ? 12.5 : 10.5, inStrike ? '#ffe26a' : '#d8b468', 'center', '700');
        ctx.restore();
      }
    }
  }
}

function drawSoundRadar(ctx, hero) {
  if (!hero || hero.dead || !U._soundCues || !U._soundCues.length) return;
  const hp = proj(hero.x, (hero.y || 0) + 0.85, hero.z);
  const cx = (hp && hp.on) ? hp.x : U.W * 0.5;
  const cy = (hp && hp.on) ? hp.y : U.H * 0.5;
  const r = Math.min(82, Math.min(U.W, U.H) * 0.24);
  const cyaw = Math.cos(CAM.yaw || 0), syaw = Math.sin(CAM.yaw || 0);

  for (const c of U._soundCues) {
    const u = clamp(1 - c.t / Math.max(0.1, c.dur), 0, 1);
    if (u <= 0.02) continue;
    let ang;
    const sp = proj(c.x, hero.y || 0, c.z);
    if (sp && hp && Math.hypot(sp.x - cx, sp.y - cy) > 4) {
      ang = Math.atan2(sp.y - cy, sp.x - cx);
    } else {
      const dx = c.x - hero.x, dz = c.z - hero.z;
      const sx = dx * cyaw - dz * syaw;
      const sy = (dx * syaw + dz * cyaw) * Math.sin(CAM.elev || 0.66);
      ang = Math.atan2(sy, sx);
    }
    const isUrgent = c.kind === 'alarm' || c.kind === 'boss';
    const span = isUrgent ? 0.30 : 0.22;
    const rrNow = r + (isUrgent ? 6 : 0);
    ctx.save();
    ctx.globalAlpha = u * (0.65 + 0.3 * Math.sin(G.t * 14));
    ctx.strokeStyle = c.color || '#ffcf54';
    ctx.lineWidth = isUrgent ? 3.2 : 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, rrNow, ang - span, ang + span);
    ctx.stroke();
    ctx.fillStyle = c.color || '#ffcf54';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * (rrNow + 3.5), cy + Math.sin(ang) * (rrNow + 3.5), isUrgent ? 3.2 : 2.3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawEdgeCompass(ctx, hero) {
  if (!hero || hero.dead || G.scene !== 'raid' || !CAM) return;
  const markers = [];
  const seal = (G.exits || []).find(e => e && e.alive && e.kind === 'seal' && e.active);
  if (seal) markers.push({ x: seal.x, y: seal.y || 0, z: seal.z, label: '封印', col: '#ffb84d' });
  if (G.anomaly && (!G.anomaly.box || !G.anomaly.box.opened)) {
    markers.push({ x: G.anomaly.x, y: 0.8, z: G.anomaly.z, label: '异象', col: '#ffd24a' });
  }
  for (const c of G.corpses || []) {
    if (c && c.role === 'playerCorpse' && !c.looted) {
      markers.push({ x: c.x, y: c.y || 0.4, z: c.z, label: '遗骸', col: '#5cf2ff' });
    }
  }
  const carryCore = !!(hero.bag && hero.bag.some(it => it && it.questItem)) || !!(hero.safe && hero.safe.some(it => it && it.questItem));
  const raidVal = calcRaidLootValue(hero);
  const exitCands = [];
  if (G.portal) exitCands.push({ x: G.portal.x, y: G.portal.y || 0, z: G.portal.z, label: '回响之门', col: '#6ee7ff' });
  for (const e of G.exits || []) {
    if (!e || e.alive === false) continue;
    if (e.kind === 'seal' && e.active) continue;
    exitCands.push({
      x: e.x, y: e.y || 0, z: e.z,
      label: e.kind === 'seal' ? '封印' : '撤离',
      col: e.kind === 'seal' ? '#ffb84d' : '#5cf0a0',
    });
  }
  let bestExit = null, bestD = Infinity;
  for (const ex of exitCands) {
    const d = Math.hypot(ex.x - hero.x, ex.z - hero.z);
    if (d < bestD) { bestD = d; bestExit = ex; }
  }
  if (G.tutorialStep === 3 && G.portal) {
    // 引导局最后一步：回响之门再远也指出来（平时只在 45m 内或带着首领核心时才指）
    markers.push({ x: G.portal.x, y: G.portal.y || 0, z: G.portal.z, label: '回响之门', col: '#6ee7ff' });
  } else if (bestExit && (G.collapse || carryCore || bestD <= 45 || raidVal >= 1000)) {
    markers.push(bestExit);
  }
  if (!markers.length) return;
  const cx = U.W * 0.5, cy = U.H * 0.5;
  const cyaw = Math.cos(CAM.yaw || 0), syaw = Math.sin(CAM.yaw || 0);
  const sinEl = Math.sin(CAM.elev || 0.66);
  const marginX = Math.max(48, U.W * 0.5 - 52);
  const marginY = Math.max(48, U.H * 0.5 - 52);
  for (const m of markers) {
    const p = proj(m.x, (m.y || 0) + 1.0, m.z);
    if (p && p.on && p.x > 40 && p.x < U.W - 40 && p.y > 40 && p.y < U.H - 40) continue;
    const dx = m.x - hero.x, dz = m.z - hero.z;
    const dist = Math.round(Math.hypot(dx, dz));
    const sx = dx * cyaw - dz * syaw;
    const sy = (dx * syaw + dz * cyaw) * sinEl;
    if (Math.abs(sx) < 1e-4 && Math.abs(sy) < 1e-4) continue;
    const ang = Math.atan2(sy, sx);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const tx = Math.abs(ca) > 1e-4 ? marginX / Math.abs(ca) : Infinity;
    const ty = Math.abs(sa) > 1e-4 ? marginY / Math.abs(sa) : Infinity;
    const t = Math.min(tx, ty);
    const px = cx + ca * t, py = cy + sa * t;
    if (typeof ctx.translate === 'function' && typeof ctx.rotate === 'function') {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.fillStyle = m.col;
      if (typeof ctx.moveTo === 'function' && typeof ctx.lineTo === 'function') {
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-4, -5);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-4, 5);
        if (typeof ctx.closePath === 'function') ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-4, -4, 8, 8);
      }
      ctx.restore();
    }
    textC(ctx, m.label + ' ' + dist + 'm', clamp(px, 44, U.W - 44), clamp(py + (sa > 0.3 ? -12 : 12), 20, U.H - 20), 9.5, m.col, 'center', '700');
  }
}

// 引导局「搜刮」步骤：指向最近的还没开的箱子（警报保险箱和圣物匣有守卫，不拿来当教材）
function tutorialTargetContainer(hero) {
  let best = null, bd = Infinity;
  for (const c of G.containers) {
    if (!c || c.opened || c.kind === 'safe' || c.kind === 'relic') continue;
    const d = Math.hypot(c.x - hero.x, c.z - hero.z);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

function drawTutorialMarker(ctx, hero) {
  if (G.tutorialStep !== 1 || !tutorialActive()) return;
  const c = tutorialTargetContainer(hero);
  if (!c) return;
  const pulse = 0.5 + 0.5 * Math.sin(G.t * 5);
  const dist = Math.round(Math.hypot(c.x - hero.x, c.z - hero.z));
  const p = proj(c.x, (c.y || 0) + 0.25, c.z);
  const on = !!(p && p.on && p.x > 40 && p.x < U.W - 40 && p.y > 70 && p.y < U.H - 60);
  ctx.save();
  if (on) {
    // 呼吸光圈（贴地的椭圆）+ 上方下指箭头
    const r = 22 + 9 * pulse;
    ctx.strokeStyle = `rgba(255, 226, 138, ${(0.4 + 0.5 * pulse).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    if (typeof ctx.ellipse === 'function') ctx.ellipse(p.x, p.y, r, r * 0.62, 0, 0, TAU);
    else ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.stroke();
    // 9m 内箱子自己会显示名称和 [E] 标签，这时只留光圈，不再叠箭头和文字
    if (dist > 9) {
      textC(ctx, '▼', p.x, p.y - 30 - 5 * pulse, 13, '#ffe26a', 'center', '700');
      textC(ctx, '开箱 ' + dist + 'm', p.x, p.y - 46 - 5 * pulse, 10, '#ffe9a8', 'center', '700');
    }
    ctx.restore();
    return;
  }
  // 箱子在屏幕外：沿屏幕边缘画一个指向它的箭头（和边缘罗盘同一套换算）
  const cx = U.W * 0.5, cy = U.H * 0.5;
  const cyaw = Math.cos(CAM.yaw || 0), syaw = Math.sin(CAM.yaw || 0);
  const sinEl = Math.sin(CAM.elev || 0.66);
  const marginX = Math.max(48, U.W * 0.5 - 52), marginY = Math.max(48, U.H * 0.5 - 52);
  const dx = c.x - hero.x, dz = c.z - hero.z;
  const sx = dx * cyaw - dz * syaw, sy = (dx * syaw + dz * cyaw) * sinEl;
  if (Math.abs(sx) > 1e-4 || Math.abs(sy) > 1e-4) {
    const ang = Math.atan2(sy, sx), ca = Math.cos(ang), sa = Math.sin(ang);
    const tx = Math.abs(ca) > 1e-4 ? marginX / Math.abs(ca) : Infinity;
    const ty = Math.abs(sa) > 1e-4 ? marginY / Math.abs(sa) : Infinity;
    const t = Math.min(tx, ty);
    const px = cx + ca * t, py = cy + sa * t;
    if (typeof ctx.translate === 'function' && typeof ctx.rotate === 'function') {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.fillStyle = '#ffe26a';
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 5);
      if (typeof ctx.closePath === 'function') ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    textC(ctx, '开箱 ' + dist + 'm', clamp(px, 44, U.W - 44), clamp(py + (sa > 0.3 ? -12 : 12), 20, U.H - 20), 9.5, '#ffe26a', 'center', '700');
  }
  ctx.restore();
}

function addWorldTagHit(px, py, label, fn, extraOpts = null) {
  const w = Math.max(52, label.length * 10.2 + 18);
  const opts = extraOpts ? Object.assign({ leftOnly: true }, extraOpts) : { leftOnly: true };
  addHit(Math.round(px - w * 0.5), Math.round(py - 10), w, 20, (btn) => {
    if (btn === 0) fn();
  }, null, opts);
}

export function drawWorldOverlays(ctx) {
  if (G.phase !== 'play') return;

  if (G.forge && fogExpAt(G.forge.x, G.forge.z) > 0.14) {
    const p = proj(G.forge.x, G.forge.y + 1.45, G.forge.z);
    if (p && p.on) {
      drawWorldTag(ctx, p.x, p.y, '灰烬铁砧 [E]', '#ffae47', 'rgba(20,14,10,0.82)');
      addWorldTagHit(p.x, p.y, '灰烬铁砧 [E]', () => requestInteractTarget({
        kind: 'forge', obj: G.forge, x: G.forge.x, z: G.forge.z, range: INTERACT_RANGE.forge,
      }));
    }
  }

  // 基地里的功能点：仓库、悬赏板、升级台
  for (const s of G.stations) {
    if (!s || !s.alive || fogExpAt(s.x, s.z) <= 0.14) continue;
    const p = proj(s.x, s.y + 2.2, s.z);
    if (!p || !p.on) continue;
    const def = CAMP_STATIONS[s.kind];
    const lbl = def.name + ' [E]';
    drawWorldTag(ctx, p.x, p.y, lbl, def.color, 'rgba(10,14,22,0.85)');
    addWorldTagHit(p.x, p.y, lbl, () => requestInteractTarget({
      kind: 'station', obj: s, x: s.x, z: s.z, range: INTERACT_RANGE.station,
    }));
  }

  if (G.shrines) {
    for (const s of G.shrines) {
      if (s.used || fogExpAt(s.x, s.z) <= 0.14) continue;
      const p = proj(s.x, s.y + 1.55, s.z);
      if (p && p.on) {
        const st = (SHRINE_TYPES && SHRINE_TYPES[s.kind]) || {};
        const sc = st.hex !== undefined ? hexCss(st.hex) : '#72dcff';
        const lbl = st.name || '远古祭坛';
        drawWorldTag(ctx, p.x, p.y, lbl, sc, 'rgba(10,16,24,0.85)');
        addWorldTagHit(p.x, p.y, lbl, () => requestInteractTarget({
          kind: 'shrine', obj: s, x: s.x, z: s.z, range: INTERACT_RANGE.shrine,
        }));
      }
    }
  }

  const inRaid = G.scene === 'raid';
  if (inRaid && G.hero && !G.hero.dead) {
    drawStealthGuides(ctx, G.hero);
    drawSoundRadar(ctx, G.hero);
    drawEdgeCompass(ctx, G.hero);
    drawTutorialMarker(ctx, G.hero);
  }
  if (G.portal) {
    const p = proj(G.portal.x, G.portal.y + 1.9, G.portal.z);
    if (p && p.on) {
      const label = inRaid ? (G.portal.deep ? '裂隙之门 · 撤离 / 深入 [E]' : '裂隙之门 · 撤离 [E]') : '出发门 · 进入裂隙 [E]';
      drawWorldTag(ctx, p.x, p.y, label, G.portal.deep ? '#8ff2dc' : '#6ee7ff', 'rgba(10,20,28,0.88)');
      addWorldTagHit(p.x, p.y, label, () => requestInteractTarget({
        kind: 'rift', obj: G.portal, x: G.portal.x, z: G.portal.z, range: INTERACT_RANGE.rift, riftTarget: { kind: 'portal' },
      }));
    }
  }
  if (inRaid) {
    for (let idx = 0; idx < G.exits.length; idx++) {
      const e = G.exits[idx];
      if (!e || (fogExpAt(e.x, e.z) <= 0.14 && !(e.kind === 'seal' && e.active))) continue;
      const p = proj(e.x, e.y + 1.9, e.z);
      if (!p || !p.on) continue;
      if (e.kind === 'seal') {
        const pct = Math.min(100, Math.round(((e.holdT || 0) / Math.max(0.1, e.holdDur || 16)) * 100));
        const tag = e.active ? ('封印祭坛 · ' + pct + '%') : '封印祭坛 · 守点撤离 [E]';
        drawWorldTag(ctx, p.x, p.y, tag, '#ffd175', 'rgba(28,18,6,0.9)');
        addWorldTagHit(p.x, p.y, tag, () => requestInteractTarget({
          kind: 'rift', obj: e, x: e.x, z: e.z, range: INTERACT_RANGE.rift, riftTarget: { kind: 'exit', idx },
        }));
      } else {
        const tag = e.kind === 'boss' ? '首领裂隙 · 撤离 / 深入 [E]' : (G.extracting > 0 ? '撤离中' : (hasRiftKey(G.hero) ? '野外裂隙 · 撤离 [E]' : '野外裂隙 · 需要裂隙钥匙 [E]'));
        drawWorldTag(ctx, p.x, p.y, tag, '#8ff2c0', 'rgba(8,22,18,0.88)');
        addWorldTagHit(p.x, p.y, tag, () => requestInteractTarget({
          kind: 'rift', obj: e, x: e.x, z: e.z, range: INTERACT_RANGE.rift, riftTarget: { kind: 'exit', idx },
        }));
      }
    }
    const hero = G.hero;
    if (hero) {
      for (const c of G.containers) {
        const hasLeft = c.opened && hasLootLeft(c);
        if ((c.opened && !hasLeft) || Math.hypot(c.x - hero.x, c.z - hero.z) > 9) continue;
        const p = proj(c.x, c.y + 0.9, c.z);
        if (!p || !p.on) continue;
        const def = CONTAINERS[c.kind] || CONTAINERS.crate;
        if (hasLeft) {
          const lbl = (c.customName || def.name) + ' (余 ' + c.items.length + ' 件) [E]';
          drawWorldTag(ctx, p.x, p.y, lbl, '#cbb892', 'rgba(18,14,10,0.82)');
          addWorldTagHit(p.x, p.y, lbl, () => requestInteractTarget({
            kind: 'container', obj: c, x: c.x, z: c.z, range: INTERACT_RANGE.container,
          }));
          continue;
        }
        const guard = (c.kind === 'relic' || c.kind === 'safe') ? nearestChestGuard(c, 14) : null;
        const gTxt = guard ? ((guard.def && guard.def.boss) ? ' · 首领看守' : ' · 精英看守') : '';
        const lbl = (c.customName || def.name) + gTxt + ' [E]';
        drawWorldTag(ctx, p.x, p.y, lbl, c.kind === 'safe' ? '#ff7a48' : '#e6c07a', 'rgba(18,14,10,0.85)');
        addWorldTagHit(p.x, p.y, lbl, () => requestInteractTarget({
          kind: 'container', obj: c, x: c.x, z: c.z, range: INTERACT_RANGE.container,
        }));
      }
      if (G.B && G.B.deepBorder && G.B.deepBorder.gates) {
        const z0 = G.B.deepBorder.z;
        for (const gate of G.B.deepBorder.gates) {
          if (Math.hypot(hero.x - gate.x, hero.z - z0) > 14) continue;
          const gy = G.B.heightAt ? G.B.heightAt(gate.x, z0) : hero.y;
          const p = proj(gate.x, gy + 2.8, z0);
          if (!p || !p.on) continue;
          drawWorldTag(ctx, p.x, p.y, (gate.name || '深区入口') + ' · 建议点火把', '#f2b866', 'rgba(18,12,10,0.82)');
        }
      }
      for (const cp of (G.corpses || [])) {
        const hasLeft = cp && cp.looted && hasLootLeft(cp);
        if (!cp || (cp.looted && !hasLeft) || Math.hypot(cp.x - hero.x, cp.z - hero.z) > 9) continue;
        const p = proj(cp.x, cp.y + 0.85, cp.z);
        if (!p || !p.on) continue;
        const lbl = hasLeft ? ('查看 ' + cp.name + ' (余 ' + cp.items.length + ' 件) [E]') : ('搜刮 ' + cp.name + ' [E]');
        drawWorldTag(
          ctx, p.x, p.y,
          lbl,
          hasLeft ? '#cbb892' : '#f0cf88',
          'rgba(18,14,10,0.85)',
        );
        addWorldTagHit(p.x, p.y, lbl, () => requestInteractTarget({
          kind: 'corpse', obj: cp, x: cp.x, z: cp.z, range: INTERACT_RANGE.corpse,
        }));
      }
      // 通用读条进度条（开箱、搜尸、喝药、破解保险箱，含可选甜点区）
      if (G.channel) {
        const ch = G.channel;
        const hp = proj(hero.x, hero.y + 2.0, hero.z);
        if (hp && hp.on) {
          const bw = 128, bh = 9, rx = hp.x - bw * 0.5, ry = hp.y - 16;
          const u = clamp(ch.t / Math.max(0.1, ch.dur), 0, 1);
          ctx.fillStyle = 'rgba(8,6,10,0.90)';
          ctx.fillRect(rx - 1, ry - 1, bw + 2, bh + 2);
          ctx.fillStyle = ch.kind === 'safe' ? '#ff7a48' : (ch.kind === 'potion' ? '#7ef28e' : '#f2c85b');
          ctx.fillRect(rx, ry, bw * u, bh);
          let inSweet = false;
          if (Array.isArray(ch.sweetSpots)) {
            for (const s of ch.sweetSpots) {
              const s0 = clamp(s.pos - s.half, 0, 1), s1 = clamp(s.pos + s.half, 0, 1);
              const sx = rx + s0 * bw, sw = Math.max(4, (s1 - s0) * bw);
              const hitNow = !s.used && Math.abs(u - s.pos) <= s.half;
              if (hitNow) inSweet = true;
              ctx.fillStyle = s.result === 'ok'
                ? 'rgba(110, 242, 158, 0.55)'
                : (s.result === 'miss' ? 'rgba(180, 62, 62, 0.55)' : (hitNow ? 'rgba(255, 244, 150, 0.85)' : 'rgba(255, 224, 102, 0.34)'));
              ctx.fillRect(sx, ry - 1, sw, bh + 2);
              if (!s.used) {
                ctx.strokeStyle = hitNow ? '#ffffff' : '#ffe26a';
                ctx.lineWidth = hitNow ? 1.5 : 1;
                ctx.strokeRect(sx, ry - 1, sw, bh + 2);
              }
            }
          }
          if ((ch.flashT || 0) > 0) {
            ctx.strokeStyle = ch.flashOk ? '#6ef29e' : '#ff6b5c';
            ctx.lineWidth = 2;
            ctx.strokeRect(rx - 2, ry - 2, bw + 4, bh + 4);
          }
          textC(ctx, ch.label + ' ' + Math.max(0, ch.dur - ch.t).toFixed(1) + 's', hp.x, ry - 8, 10.5, '#f5e2b8', 'center', '700');
          if (inSweet) {
            textC(ctx, U._isTouch ? '点交互! 完美撬锁' : '[E] 完美撬锁!', hp.x, ry + bh + 10, 10.5, '#ffe26a', 'center', '700');
          }
        }
      }
    }
  }

  // 普攻蓄力条（营地与裂隙通用）
  if (G.hero && !G.hero.dead && G.hero.charging && !G.channel) {
    const hero = G.hero;
    const hp = proj(hero.x, hero.y + 1.85, hero.z);
    if (hp && hp.on) {
      const prog = getHeroChargeProgress(hero);
      const pal = getChargePalette(hero);
      const wStyle = (hero.stats && hero.stats.weaponStyle) || 'melee';
      const lowStam = wStyle === 'melee' && (hero.stamina || 0) < 35;
      const col = lowStam ? '#ff7a6a' : (hero.chargeReady ? pal.readyCss : pal.css);
      const bw = 62, bh = 6, rx = hp.x - bw * 0.5, ry = hp.y - 14;
      ctx.save();
      ctx.fillStyle = 'rgba(8,6,10,0.88)';
      ctx.fillRect(rx - 1, ry - 1, bw + 2, bh + 2);
      ctx.fillStyle = col;
      ctx.fillRect(rx, ry, bw * prog, bh);
      ctx.strokeStyle = hero.chargeReady ? pal.readyCss : '#6e522b';
      ctx.lineWidth = 1;
      ctx.strokeRect(rx - 0.5, ry - 0.5, bw + 1, bh + 1);
      if (hero.chargeReady) {
        ctx.globalAlpha = 0.55 + 0.35 * Math.sin(G.t * 14);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rx - 2, ry - 2, bw + 4, bh + 4);
        ctx.globalAlpha = 1;
        textC(ctx, wStyle === 'ranged' ? '满弦' : '重击', hp.x, ry - 8, 10, col, 'center', '700');
      }
      ctx.restore();
    }
  }

  if (G.loot) {
    const tags = [];
    for (let i = 0; i < G.loot.length; i++) {
      const d = G.loot[i];
      if (!d || fogExpAt(d.x, d.z) <= 0.14) continue;
      const distHero = G.hero ? Math.hypot(G.hero.x - d.x, G.hero.z - d.z) : 99;
      if (!d.item && distHero > 7) continue;
      if (d.item && d.item.rarity === 'common' && distHero > 10) continue;
      const p = proj(d.x, (d.y || 0.3) + 0.62, d.z);
      if (!p || !p.on) continue;

      let txt = d.item ? itemDisplayName(d.item) : (d.gold + ' 金');
      if (d.item && distHero <= 10) {
        if (isGearSlot(d.item.slot) && G.hero && G.hero.equip && G.hero.equip[d.item.slot]) {
          const eq = G.hero.equip[d.item.slot];
          if ((d.item.power || 0) > (eq.power || 0)) txt += ' ▲';
          else if ((d.item.power || 0) < (eq.power || 0)) txt += ' ▼';
        } else {
          const [bw, bh] = itemBaseSize(d.item);
          if (bw * bh > 1) txt += ' ' + bw + '×' + bh;
        }
      }
      const it = d.item;
      const prio = !it ? 0 : (it.questItem ? 7 : ((it.slot === 'junk' && it.junk === RIFT_KEY.id) ? 6 : (it.rarity === 'legendary' ? 5 : (it.rarity === 'set' ? 4 : (it.rarity === 'rare' ? 3 : (it.slot === 'skillbook' ? 2.5 : (it.slot === 'consumable' ? 2 : (it.rarity === 'magic' ? 1 : 0.2))))))));
      const col = it && RARITY[it.rarity] ? RARITY[it.rarity].color : '#f2c95e';
      const tw = Math.max(54, txt.length * 10 + 18);
      tags.push({ i, px: p.x, py: p.y, txt, col, tw, prio });
    }
    tags.sort((a, b) => b.prio - a.prio || a.i - b.i);
    const placed = [];
    for (const tg of tags) {
      let y = tg.py;
      for (let pass = 0; pass < 8; pass++) {
        const hit = placed.find(o => Math.abs(o.px - tg.px) < (o.tw + tg.tw) * 0.48 && Math.abs(o.py - y) < 21);
        if (!hit) break;
        y = clamp(hit.py - 22, 18, U.H - 18);
      }
      tg.py = y;
      placed.push(tg);
    }
    // 低优先级先画、高优先级后画，确保紫/金/暗金标签与点击区永远在最上层
    for (let k = placed.length - 1; k >= 0; k--) {
      const tg = placed[k];
      const rx = tg.px - tg.tw * 0.5, ry = tg.py - 10;
      const hov = isHover(rx, ry, tg.tw, 20);
      drawWorldTag(ctx, tg.px, tg.py, tg.txt, tg.col, hov ? 'rgba(42,30,18,0.92)' : 'rgba(12,10,15,0.85)', hov);
      const dropRef = G.loot[tg.i];
      addHit(rx, ry, tg.tw, 20, (btn) => {
        if (btn !== 0) return;
        if (dropRef && Math.hypot((G.hero ? G.hero.x : dropRef.x) - dropRef.x, (G.hero ? G.hero.z : dropRef.z) - dropRef.z) < INTERACT_RANGE.loot) {
          const curIdx = G.loot.indexOf(dropRef);
          if (curIdx >= 0) pickupGroundLoot(curIdx);
        } else if (dropRef) {
          requestInteractTarget({ kind: 'loot', obj: dropRef, x: dropRef.x, z: dropRef.z, range: INTERACT_RANGE.loot });
        }
      }, null, { leftOnly: true, groundLoot: true });
    }
  }

  if (G.hbars) {
    for (const hb of G.hbars) {
      if (!hb || hb.boss) continue;
      const p = proj(hb.x, hb.y, hb.z);
      if (!p || !p.on) continue;
      const w = hb.elite ? 46 : 32;
      const r = clamp(hb.f, 0, 1);
      // 感知标记：警觉黄/橙问号、战斗红叹号
      if (hb.aiState === 'alert') {
        const qCol = (hb.alert || 0) >= 50 ? '#ff9638' : '#ffe052';
        textC(ctx, '?', p.x, p.y - (hb.name ? 22 : 12), 14, qCol, 'center', '700');
      } else if (hb.aiState === 'combat') {
        textC(ctx, '!', p.x, p.y - (hb.name ? 22 : 12), 14, '#ff4d42', 'center', '700');
      }
      if (hb.name) {
        textC(ctx, hb.name, p.x, p.y - 9, 10.5, hb.elite ? '#ffd666' : '#e0cfb0', 'center', '700');
      }
      ctx.fillStyle = 'rgba(8,6,10,0.86)';
      ctx.fillRect(p.x - w * 0.5 - 1, p.y - 1, w + 2, 6);
      ctx.fillStyle = hb.elite ? '#f5b038' : '#cf2e33';
      ctx.fillRect(p.x - w * 0.5, p.y, w * r, 4);
      let bx = p.x + w * 0.5 + 3;
      const bdg = [];
      if (hb.shieldBroken) bdg.push({ txt: '破', col: '#ffe26a' });
      else if (hb.shielded) bdg.push({ txt: '盾', col: '#7bc4ff' });
      if (hb.heavyArmor) bdg.push({ txt: '甲', col: '#f0b35e' });
      for (const b of bdg) {
        ctx.fillStyle = 'rgba(10,8,12,0.86)';
        ctx.fillRect(bx, p.y - 3, 12, 11);
        ctx.strokeStyle = b.col;
        ctx.lineWidth = 0.9;
        ctx.strokeRect(bx, p.y - 3, 12, 11);
        textC(ctx, b.txt, bx + 6, p.y + 2.5, 8.5, b.col, 'center', '700');
        bx += 14;
      }
    }
  }

  if (G.floaters) {
    for (const f of G.floaters) {
      const p = proj(f.x, f.y, f.z);
      if (!p || !p.on) continue;
      const alpha = clamp(1 - f.t / Math.max(0.2, f.dur || 0.95), 0, 1);
      const big = (f.scale || 1) >= 1.15;
      const pop = (f.isDmg && f.t < 0.14) ? (1 + (1 - f.t / 0.14) * (f.isCrit || f.isKill ? 0.48 : 0.30)) : 1;
      const killBoost = f.isKill ? 1.15 : 1.0;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (isAsciiOnly(f.text || '')) {
        pxText(ctx, f.text, p.x, p.y - f.t * 8, (big ? 1.55 : 1.15) * pop * killBoost, f.color || '#fff', 'center');
      } else {
        textC(ctx, f.text, p.x, p.y - f.t * 8, Math.round((big ? 15 : 12) * pop * killBoost), f.color || '#fff', 'center', (big || f.isKill) ? '700' : '600');
      }
      ctx.restore();
    }
  }
}

export function drawHoverTooltip(ctx) {
  // 右键菜单开着或拖拽移动格子时不画悬停提示，避免遮挡目标格
  if (!U.inside || U._isTouch || U.itemMenu || (U.invMove && U.invMove.dragging)) return;
  let tip = null;
  for (let i = U._hits.length - 1; i >= 0; i--) {
    const h = U._hits[i];
    if (hitContains(h, U.mx, U.my)) {
      tip = h.tip || null;
      break;
    }
  }
  if (!tip) return;

  const tw = 248;
  let lines = [];
  let titleCol = '#f4d182';
  let title = tip.title || '';

  if (tip.item) {
    const it = tip.item;
    const rc = RARITY[it.rarity] ? RARITY[it.rarity].color : '#ddd';
    const [ibw, ibh] = itemBaseSize(it);
    title = itemDisplayName(it);
    titleCol = rc;
    const srcTag = it.source && DATA_SOURCES[it.source] ? (' · ' + DATA_SOURCES[it.source]) : '';
    const sizeInfo = ' · ' + ibw + '×' + ibh + '格' + (!isGearSlot(it.slot) ? (' · ' + itemValuePerCell(it) + '金/格') : '') + srcTag;
    lines.push((SLOT_NAME[it.slot] || it.slot) + ' · ' + (RARITY[it.rarity] ? RARITY[it.rarity].name : '普通') + sizeInfo);
    lines.push(itemSummary(it));
    if (it.legendaryDesc) lines.push('★ ' + it.legendaryDesc);
    else if (it.setId) {
      const cnt = (G.hero && G.hero.stats && G.hero.stats.setCounts && G.hero.stats.setCounts[it.setId]) || 0;
      lines.push('套装(' + cnt + '/5) 2件:' + (it.setDesc2 || ''));
    }
    if (tip.eqSlot && G.hero && G.hero.equip && G.hero.equip[tip.eqSlot]) {
      const eq = G.hero.equip[tip.eqSlot];
      lines.push('--- 当前穿戴 ---');
      lines.push(itemDisplayName(eq) + ': ' + itemSummary(eq));
    }
    if (tip.bagIdx !== undefined) lines.push('左键选中 · 拖动整理 · R旋转 · 右键菜单');
  } else if (tip.body) {
    lines = String(tip.body).split('\n');
  }

  const th = 42 + lines.length * 18;
  let tx = U.mx + 14;
  let ty = U.my - th - 10;
  if (tx + tw > U.W - 10) tx = U.mx - tw - 14;
  if (ty < 10) ty = U.my + 18;
  if (ty + th > U.H - 10) ty = U.H - th - 10;

  drawGothicPanel(ctx, tx, ty, tw, th, { border: titleCol, noRivets: true });
  textC(ctx, title, tx + 12, ty + 16, 13, titleCol, 'left', '700');
  for (let i = 0; i < lines.length; i++) {
    textC(ctx, lines[i], tx + 12, ty + 36 + i * 18, 11.5, '#cfc3ab', 'left');
  }
}

export function drawBannerAndCoins(ctx) {
  if (U._coins.length) {
    for (const c of U._coins) {
      drawPxIcon(ctx, 'coin', c.x, c.y, 1.4);
    }
  }
  if (U._banner) {
    const b = U._banner;
    const a = b.t < 0.25 ? b.t / 0.25 : (b.t > b.dur - 0.5 ? clamp((b.dur - b.t) / 0.5, 0, 1) : 1);
    ctx.save();
    ctx.globalAlpha = a;
    const bw = 340, bh = b.sub ? 58 : 42;
    const bx = U.W * 0.5 - bw * 0.5, by = 78;
    drawGothicPanel(ctx, bx, by, bw, bh, { border: b.accent || '#d6ab56', glow: true });
    textC(ctx, b.title, U.W * 0.5, by + (b.sub ? 20 : 21), 16, b.accent || '#f5d284', 'center', '700');
    if (b.sub) textC(ctx, b.sub, U.W * 0.5, by + 40, 12, '#ded2ba', 'center');
    ctx.restore();
  }
}
