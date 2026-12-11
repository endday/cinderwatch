import { TAU, clamp } from '../core/util.js';
import { STORAGE, STORAGE_KEYS } from '../core/storage.js';
import { SHRINE_TYPES } from '../data/items.js';
import { CAMP_STATIONS, RIFT_KEY } from '../data/camp.js';
import { BH, CHUNK, NCH, ROAD_HALF } from '../world/constants.js';
import { R } from '../render/post.js';
import { AU } from '../audio/synth.js';
import { G } from '../gameplay/state.js';
import { FOG, fogExpAt, fogLiveAt } from '../gameplay/fog.js';
import { U, safeInsets, isCompact, hexCss, toggleFullscreen, toggleMobileLandscape, toggleWorldMap, toggleCtrlMode } from './context.js';
import { addHit, isHover, textC, pxText, drawPxIcon, drawGothicPanel, drawSocketFrame } from './primitives.js';
import { openSettings } from './settings.js';

export const MAP_BASE_N = 2 * BH;
export const RADAR_N = 72;

const _radarCache = { seed: -1, fogVer: -1, qx: -999999, qz: -999999 };
const _fullCache = { seed: -1, fogVer: -1 };

function drawLootMarker(ctx, px, py, item) {
  if (!item) return false;
  const isKey = item.slot === 'junk' && item.junk === RIFT_KEY.id;
  if (item.questItem) {
    ctx.fillStyle = '#ff6b2b';
    ctx.strokeStyle = '#ffe26a';
    ctx.lineWidth = 1.1;
    if (typeof ctx.moveTo === 'function' && typeof ctx.lineTo === 'function') {
      ctx.beginPath();
      ctx.moveTo(px, py - 4);
      ctx.lineTo(px + 4, py);
      ctx.lineTo(px, py + 4);
      ctx.lineTo(px - 4, py);
      if (typeof ctx.closePath === 'function') ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(px - 3, py - 3, 6, 6);
    }
    return true;
  }
  const rar = item.rarity;
  if (rar !== 'rare' && rar !== 'legendary' && rar !== 'set' && !isKey) return false;
  ctx.fillStyle = isKey ? '#6ee7ff' : (rar === 'set' ? '#4ef29a' : (rar === 'legendary' ? '#ff8b2b' : '#ffe04b'));
  ctx.fillRect(px - 3, py - 1, 6, 2);
  ctx.fillRect(px - 1, py - 3, 2, 6);
  return true;
}

export function bakeMapBase(B) {
  const N = MAP_BASE_N;
  if (!U._mapBase) {
    U._mapBase = document.createElement('canvas');
    U._mapBase.width = N;
    U._mapBase.height = N;
  }
  if (!U._mapView) {
    U._mapView = document.createElement('canvas');
    U._mapView.width = RADAR_N;
    U._mapView.height = RADAR_N;
    U._mapViewImg = null;
  }
  if (!U._mapFullView) {
    U._mapFullView = document.createElement('canvas');
    U._mapFullView.width = N;
    U._mapFullView.height = N;
    U._mapFullImg = null;
  }
  const bctx = U._mapBase.getContext('2d');
  const img = bctx.createImageData(N, N);
  const d = img.data;
  const pois = B.pois || [];

  for (let iz = 0; iz < N; iz++) {
    const wz = -BH + (iz + 0.5) / N * (2 * BH);
    const cZ = clamp(Math.floor((wz + BH) / CHUNK), 0, NCH - 1);
    for (let ix = 0; ix < N; ix++) {
      const wx = -BH + (ix + 0.5) / N * (2 * BH);
      const idx = (iz * N + ix) * 4;

      let r = 11, g = 10, b = 15;
      const onIsland = Math.abs(wx) < BH - 2.2 && Math.abs(wz) < BH - 2.2 && (!B.cliffAt || B.cliffAt(wx, wz) < 2.1);
      if (onIsland) {
        r = 46; g = 42; b = 52;
        if (B.zoneAt) {
          const zKind = B.zoneAt(wx, wz);
          if (zKind === 'red') { r = 42; g = 28; b = 34; }
          else if (zKind === 'yellow') { r = 52; g = 44; b = 46; }
        }
        if (B.dRoadAt && B.dRoadAt(wx, wz) < ROAD_HALF + 0.35) {
          r = 102; g = 82; b = 58;
        }
        const nearPois = B.poiAreaBuckets ? B.poiAreaBuckets[cZ * NCH + clamp(Math.floor((wx + BH) / CHUNK), 0, NCH - 1)] : pois;
        for (let p = 0; p < nearPois.length; p++) {
          const poi = nearPois[p];
          if (Math.hypot(wx - poi.x, wz - poi.z) < poi.flatR * 0.72) {
            if (poi.type === 'keep') { r = 74; g = 64; b = 82; }
            else if (poi.type === 'arena') { r = 78; g = 50; b = 54; }
            else { r = 64; g = 56; b = 68; }
            break;
          }
        }
        const inStr = B.dStrAt && B.dStrAt(wx, wz) < 1.35;
        const inPond = B.pondDistAt && B.pondDistAt(wx, wz) < 0.05;
        if (inStr || inPond) {
          r = 25; g = 50; b = 78;
        }
        if (B.isBlockedByWall && B.isBlockedByWall(wx, wz, 0.4)) {
          r = 178; g = 166; b = 144;
        }
      }
      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = b;
      d[idx + 3] = 255;
    }
  }
  bctx.putImageData(img, 0, 0);
  U._mapBaseBuf = new Uint8ClampedArray(d);
  U._mapSeed = B.seed;
  // 按地图对象记：基地和某一层的种子可能相同，按种子判断会显示旧图
  U._mapBoard = B;
  _radarCache.seed = -1;
  _fullCache.seed = -1;
}

export function worldToMap(wx, wz, mx, my, ms) {
  return {
    x: mx + ((wx + BH) / (2 * BH)) * ms,
    y: my + ((wz + BH) / (2 * BH)) * ms,
  };
}

export function worldToRadar(wx, wz, rcx, rcz, span, mx, my, ms) {
  const half = span * 0.5;
  return {
    x: mx + ((wx - (rcx - half)) / span) * ms,
    y: my + ((wz - (rcz - half)) / span) * ms,
  };
}

export function drawRadarEdgeArrow(ctx, wx, wz, rcx, rcz, span, mx, my, ms, fillCol, strokeCol) {
  const half = span * 0.5;
  const dx = wx - rcx, dz = wz - rcz;
  if (Math.abs(dx) <= half - 2 && Math.abs(dz) <= half - 2) return;
  const ang = Math.atan2(dz, dx);
  const scale = Math.max(Math.abs(dx), Math.abs(dz)) / (half * 0.88);
  const px = mx + (0.5 + (dx / scale) / span) * ms;
  const py = my + (0.5 + (dz / scale) / span) * ms;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(ang);
  ctx.fillStyle = fillCol;
  ctx.strokeStyle = strokeCol || '#120a05';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(5.5, 0);
  ctx.lineTo(-3.5, -3.5);
  ctx.lineTo(-3.5, 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawTopRightSettings(ctx, mapFrameLeft, topY, compact) {
  const btnS = compact ? 28 : 30;
  const btnGap = compact ? 5 : 6;
  const btnX = mapFrameLeft - 6 - btnS;
  U._topRightMinX = btnX;

  const by0 = topY;
  drawSocketFrame(ctx, btnX, by0, btnS, {
    active: G.paused || isHover(btnX, by0, btnS, btnS),
    border: G.paused ? '#f0c456' : undefined,
  });
  pxText(ctx, G.paused ? '>' : '||', btnX + btnS * 0.5, by0 + (compact ? 9 : 10), 1.15, G.paused ? '#ffe38e' : '#e8d4a6', 'center');
  addHit(btnX, by0, btnS, btnS, () => { G.paused = !G.paused; }, {
    title: G.paused ? '继续 [P]' : '暂停 [P]',
    body: '暂停或恢复战斗。',
  });

  const by1 = by0 + btnS + btnGap;
  const muted = !!(AU && AU.muted);
  drawSocketFrame(ctx, btnX, by1, btnS, { active: isHover(btnX, by1, btnS, btnS) });
  drawPxIcon(ctx, muted ? 'mute' : 'sound', btnX + btnS * 0.5, by1 + btnS * 0.5, 2);
  addHit(btnX, by1, btnS, btnS, () => {
    if (AU && AU.setMuted) {
      AU.setMuted(!AU.muted);
      STORAGE.setBool(STORAGE_KEYS.muted, AU.muted);
    }
  }, {
    title: muted ? '开启音效 [M]' : '静音 [M]',
    body: '切换游戏音效与环境音乐。',
  });

  const by2 = by1 + btnS + btnGap;
  const isMob = !!(R && (R.isMobile || R.rot !== 0));
  let byNext = by2 + btnS + btnGap;
  if (isMob) {
    drawSocketFrame(ctx, btnX, by2, btnS, {
      active: (R && R.rot !== 0) || isHover(btnX, by2, btnS, btnS),
    });
    drawPxIcon(ctx, 'rotate', btnX + btnS * 0.5, by2 + btnS * 0.5, 2);
    addHit(btnX, by2, btnS, btnS, () => toggleMobileLandscape(), {
      title: '横屏切换 / 旋转方向',
      body: '移动端默认横屏显示，点击切换旋转方向或尝试全屏锁定。',
    });
  } else {
    const isFull = !!(typeof document !== 'undefined' && document.fullscreenElement);
    drawSocketFrame(ctx, btnX, by2, btnS, { active: isFull || isHover(btnX, by2, btnS, btnS) });
    drawPxIcon(ctx, 'full', btnX + btnS * 0.5, by2 + btnS * 0.5, 2);
    addHit(btnX, by2, btnS, btnS, () => toggleFullscreen(), {
      title: isFull ? '退出全屏' : '全屏模式',
      body: '切换浏览器全屏显示。',
    });

    const by3 = by2 + btnS + btnGap;
    const isRmbMove = U.ctrlMode === 'rmb_move';
    drawSocketFrame(ctx, btnX, by3, btnS, {
      active: isHover(btnX, by3, btnS, btnS),
      border: isRmbMove ? '#c99b44' : '#4fa694',
    });
    pxText(ctx, isRmbMove ? 'RM' : 'WS', btnX + btnS * 0.5, by3 + Math.round(btnS * 0.34), 0.95, isRmbMove ? '#ffe38e' : '#8ff2dc', 'center');
    addHit(btnX, by3, btnS, btnS, () => toggleCtrlMode(), {
      title: isRmbMove ? '操作模式：右键移动 (点切 WASD)' : '操作模式：WASD 动作 (点切右键移动)',
      body: isRmbMove
        ? '当前：右键移动 · 左键攻击/蓄力/交互 · 1/C/侧键武技。\n点击切换为：WASD 移动 · 左键攻击/交互 · 右键武技。'
        : '当前：WASD 移动 · 左键攻击/蓄力/交互 · 右键武技。\n点击切换为：右键移动 · 左键攻击/交互 · 1/C/侧键武技。',
    });
    byNext = by3 + btnS + btnGap;
  }

  // 设置：画质、音量、静音、操作模式、全屏都在里面
  drawSocketFrame(ctx, btnX, byNext, btnS, { active: U.settingsOpen || isHover(btnX, byNext, btnS, btnS) });
  textC(ctx, '设', btnX + btnS * 0.5, byNext + btnS * 0.5, compact ? 12.5 : 13.5, U.settingsOpen ? '#ffe38e' : '#e8d4a6', 'center', '700');
  addHit(btnX, byNext, btnS, btnS, () => openSettings(), {
    title: '设置',
    body: '画质、音量、静音、操作模式与全屏。',
  });
}

export function drawMinimap(ctx) {
  if (!G.B || !FOG || !FOG.worldExp) return;
  if (U._mapBoard !== G.B || !U._mapBaseBuf) bakeMapBase(G.B);

  const sf = safeInsets(), padT = sf[1], padR = sf[2];
  const compact = isCompact();
  const ms = compact ? 92 : 144;
  const mx = U.W - ms - 14 - padR;
  const my = 12 + padT;

  drawGothicPanel(ctx, mx - 4, my - 4, ms + 8, ms + 28, { cornerSize: 7 });
  drawTopRightSettings(ctx, mx - 4, my - 4, compact);

  const rcx = G.hero ? G.hero.x : (G.B.gate ? G.B.gate.x : 0);
  const rcz = G.hero ? G.hero.z : (G.B.gate ? G.B.gate.z : 0);
  const qx = Math.round(rcx * 2);
  const qz = Math.round(rcz * 2);

  if (_radarCache.seed !== G.B.seed || _radarCache.fogVer !== FOG.version || _radarCache.qx !== qx || _radarCache.qz !== qz) {
    _radarCache.seed = G.B.seed;
    _radarCache.fogVer = FOG.version;
    _radarCache.qx = qx;
    _radarCache.qz = qz;

    const vctx = U._mapView.getContext('2d');
    if (!U._mapViewImg) U._mapViewImg = vctx.createImageData(RADAR_N, RADAR_N);
    const out = U._mapViewImg.data;
    const base = U._mapBaseBuf;
    const WN = FOG.worldN, wExp = FOG.worldExp;
    const half = RADAR_N * 0.5;
    const cell = FOG.cell;
    const qRcx = qx * 0.5, qRcz = qz * 0.5;

    for (let iz = 0; iz < RADAR_N; iz++) {
      const wz = qRcz - half + iz + 0.5;
      const bIz = Math.floor(((wz + BH) / (2 * BH)) * MAP_BASE_N);
      const fIz = Math.floor((wz + BH) / cell);
      for (let ix = 0; ix < RADAR_N; ix++) {
        const wx = qRcx - half + ix + 0.5;
        const p = (iz * RADAR_N + ix) * 4;
        const bIx = Math.floor(((wx + BH) / (2 * BH)) * MAP_BASE_N);
        const fIx = Math.floor((wx + BH) / cell);
        if (bIx < 0 || bIx >= MAP_BASE_N || bIz < 0 || bIz >= MAP_BASE_N || fIx < 0 || fIx >= WN || fIz < 0 || fIz >= WN) {
          out[p] = 7; out[p + 1] = 8; out[p + 2] = 13; out[p + 3] = 255;
          continue;
        }
        const fv = wExp[fIz * WN + fIx];
        if (fv <= 20) {
          out[p] = 7; out[p + 1] = 8; out[p + 2] = 13; out[p + 3] = 255;
        } else {
          const bp = (bIz * MAP_BASE_N + bIx) * 4;
          const k = fv >= 180 ? 1.0 : 0.52;
          out[p] = (base[bp] * k) | 0;
          out[p + 1] = (base[bp + 1] * k) | 0;
          out[p + 2] = (base[bp + 2] * k) | 0;
          out[p + 3] = 255;
        }
      }
    }
    vctx.putImageData(U._mapViewImg, 0, 0);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, ms, ms);
  ctx.clip();

  ctx.fillStyle = '#07080d';
  ctx.fillRect(mx, my, ms, ms);
  const subPx = (((_radarCache.qx * 0.5) - rcx) / RADAR_N) * ms;
  const subPz = (((_radarCache.qz * 0.5) - rcz) / RADAR_N) * ms;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(U._mapView, mx + subPx, my + subPz, ms, ms);
  ctx.imageSmoothingEnabled = true;

  const toR = (wx, wz) => worldToRadar(wx, wz, rcx, rcz, RADAR_N, mx, my, ms);

  if (G.B.pois) {
    for (const poi of G.B.pois) {
      if (!poi.discovered && fogExpAt(poi.x, poi.z) <= 0.16) continue;
      const p = toR(poi.x, poi.z);
      if (p.x < mx - 6 || p.x > mx + ms + 6 || p.y < my - 6 || p.y > my + ms + 6) continue;
      ctx.strokeStyle = CAMP_STATIONS[poi.type] ? CAMP_STATIONS[poi.type].color : (poi.type === 'arena' ? '#ff7068' : (poi.type === 'keep' ? '#f2cf78' : '#b89cf0'));
      ctx.lineWidth = 1.2;
      ctx.strokeRect(p.x - 3, p.y - 3, 6, 6);
    }
  }

  if (G.forge && fogExpAt(G.forge.x, G.forge.z) > 0.14) {
    const p = toR(G.forge.x, G.forge.z);
    ctx.fillStyle = '#ff9c3b';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 4);
    ctx.lineTo(p.x + 4, p.y);
    ctx.lineTo(p.x, p.y + 4);
    ctx.lineTo(p.x - 4, p.y);
    ctx.closePath();
    ctx.fill();
  }

  if (G.shrines) {
    for (const s of G.shrines) {
      if (s.used || fogExpAt(s.x, s.z) <= 0.14) continue;
      const p = toR(s.x, s.z);
      const st = (SHRINE_TYPES && SHRINE_TYPES[s.kind]) || {};
      ctx.fillStyle = st.hex !== undefined ? hexCss(st.hex) : '#69d8ff';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
  }

  if (G.chests) {
    ctx.fillStyle = '#cf9c3e';
    for (const c of G.chests) {
      if (c.broken || fogExpAt(c.x, c.z) <= 0.14) continue;
      const p = toR(c.x, c.z);
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
  }

  if (G.loot) {
    for (const d of G.loot) {
      if (!d.item || fogExpAt(d.x, d.z) <= 0.14) continue;
      const p = toR(d.x, d.z);
      drawLootMarker(ctx, p.x, p.y, d.item);
    }
  }

  let activeBoss = null;
  if (G.mons && G.scene !== 'camp') {
    for (const m of G.mons) {
      if (m.dead) continue;
      if (m.def && m.def.boss) { activeBoss = m; continue; }
      if (fogLiveAt(m.x, m.z) < 0.08 && !m.aggro) continue;
      const p = toR(m.x, m.z);
      if (m.elite) {
        ctx.fillStyle = '#ffcb47';
        ctx.fillRect(p.x - 2.4, p.y - 2.4, 4.8, 4.8);
      } else {
        ctx.fillStyle = '#ff4d4d';
        ctx.fillRect(p.x - 1.7, p.y - 1.7, 3.4, 3.4);
      }
    }
  }

  if (activeBoss) {
    const p = toR(activeBoss.x, activeBoss.z);
    ctx.fillStyle = '#ff3636';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    drawRadarEdgeArrow(ctx, activeBoss.x, activeBoss.z, rcx, rcz, RADAR_N, mx, my, ms, '#ff4840', '#ffe078');
  }

  if (G.portal) {
    const p = toR(G.portal.x, G.portal.z);
    const pulse = 3.5 + Math.sin(G.t * 5) * 1.2;
    ctx.strokeStyle = '#62e5ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, pulse, 0, TAU);
    ctx.stroke();
    drawRadarEdgeArrow(ctx, G.portal.x, G.portal.z, rcx, rcz, RADAR_N, mx, my, ms, '#62e5ff', '#10202e');
  }

  // 局内的撤离点、裂隙异象、先遣遗骸：0:00 起全局清晰可见，不在视野里时在雷达边缘指方向
  if (G.scene !== 'camp') {
    for (const e of G.exits) {
      if (!e || e.alive === false) continue;
      const p = toR(e.x, e.z);
      const col = e.kind === 'seal' ? '#ffb84d' : (e.kind === 'boss' ? '#8ff2dc' : '#5cf0a0');
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, e.kind === 'seal' ? 3.8 : 3.2, 0, TAU);
      ctx.fill();
      if (e.kind === 'seal') {
        ctx.strokeStyle = e.active ? '#fff0a0' : '#784610';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      drawRadarEdgeArrow(ctx, e.x, e.z, rcx, rcz, RADAR_N, mx, my, ms, col, '#10202e');
    }
    if (G.anomaly && (!G.anomaly.box || !G.anomaly.box.opened)) {
      const p = toR(G.anomaly.x, G.anomaly.z);
      ctx.fillStyle = '#ffd24a';
      ctx.strokeStyle = '#382208';
      ctx.lineWidth = 1.1;
      if (typeof ctx.moveTo === 'function' && typeof ctx.lineTo === 'function') {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 4.2);
        ctx.lineTo(p.x + 4.2, p.y);
        ctx.lineTo(p.x, p.y + 4.2);
        ctx.lineTo(p.x - 4.2, p.y);
        if (typeof ctx.closePath === 'function') ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
      }
      drawRadarEdgeArrow(ctx, G.anomaly.x, G.anomaly.z, rcx, rcz, RADAR_N, mx, my, ms, '#ffd24a', '#241808');
    }
    for (const c of G.corpses || []) {
      if (!c || c.role !== 'playerCorpse' || c.looted) continue;
      const p = toR(c.x, c.z);
      ctx.strokeStyle = '#5cf2ff';
      ctx.lineWidth = 2;
      if (typeof ctx.moveTo === 'function' && typeof ctx.lineTo === 'function') {
        ctx.beginPath();
        ctx.moveTo(p.x - 3.5, p.y - 3.5);
        ctx.lineTo(p.x + 3.5, p.y + 3.5);
        ctx.moveTo(p.x + 3.5, p.y - 3.5);
        ctx.lineTo(p.x - 3.5, p.y + 3.5);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#5cf2ff';
        ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
      }
      drawRadarEdgeArrow(ctx, c.x, c.z, rcx, rcz, RADAR_N, mx, my, ms, '#5cf2ff', '#0c2028');
    }
  }

  if (G.hero && !G.hero.dead) {
    const p = toR(G.hero.x, G.hero.z);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(Math.sin(G.hero.yaw), -Math.cos(G.hero.yaw)));
    ctx.fillStyle = '#fff0b8';
    ctx.strokeStyle = '#120a05';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.8, 3.8);
    ctx.lineTo(0, 1.8);
    ctx.lineTo(-3.8, 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(18,14,22,0.78)';
  ctx.fillRect(mx + ms - 28, my + ms - 13, 27, 12);
  textC(ctx, '地图', mx + ms - 14.5, my + ms - 7, 9, '#ecd295', 'center', '700');
  ctx.restore();

  ctx.strokeStyle = U.worldMapOpen ? '#ffd878' : '#4f3b21';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx + 0.5, my + 0.5, ms - 1, ms - 1);
  addHit(mx, my, ms, ms, () => {
    toggleWorldMap();
  }, { title: G.B.kind === 'camp' ? '基地地图' : '全层大地图', body: '点击展开 ' + (2 * BH) + '×' + (2 * BH) + ' ' + (G.B.kind === 'camp' ? '基地' : '全层') + '地形与地标。' });

  const campMap = G.B.kind === 'camp';
  const bioName = campMap ? '灰烬营地' : (G.B.bio ? G.B.bio.name : '灰烬边陲');
  pxText(ctx, campMap ? '基地 · ' + bioName : 'F' + (G.level + 1) + ' · ' + bioName, mx + ms * 0.5, my + ms + 11, 1, '#c9b386', 'center');
}

export function drawWorldMapModal(ctx) {
  if (!U.worldMapOpen || !G.B || !FOG || !FOG.worldExp) return;
  if (U._mapBoard !== G.B || !U._mapBaseBuf) bakeMapBase(G.B);

  ctx.fillStyle = 'rgba(4, 3, 7, 0.78)';
  ctx.fillRect(0, 0, U.W, U.H);

  const sf = safeInsets(), padL = sf[0], padT = sf[1], padR = sf[2], padB = sf[3];
  const safeH = U.H - padT - padB - 14;
  const mapS = Math.max(200, Math.min(340, safeH - 68, U.W - padL - padR - 48));
  const pw = Math.max(mapS + 44, 340);
  const ph = mapS + 68;
  const px = padL + (U.W - padL - padR - pw) * 0.5;
  const py = padT + (U.H - padT - padB - ph) * 0.5;

  addHit(0, 0, U.W, U.H, () => { U.worldMapOpen = false; });
  drawGothicPanel(ctx, px, py, pw, ph, { border: '#a37736', glow: true, cornerSize: 10 });
  addHit(px, py, pw, ph, () => {});

  const bioNm = G.B.bio ? G.B.bio.name : '灰烬边陲';
  const totCells = Math.max(1, FOG.worldN * FOG.worldN);
  const expPct = clamp(Math.round((FOG.exploredCells / totCells) * 100), 1, 100);
  const campMap = G.B.kind === 'camp';
  textC(ctx, (campMap ? '灰烬营地' : '第 ' + (G.level + 1) + ' 层 · ' + bioNm) + ' (' + (2 * BH) + '×' + (2 * BH) + ' · 已探索 ' + expPct + '%)', px + 14, py + 19, 13, '#f4d182', 'left', '700');

  const cxBtn = px + pw - 32, cyBtn = py + 7;
  drawSocketFrame(ctx, cxBtn, cyBtn, 24, { active: isHover(cxBtn, cyBtn, 24, 24) });
  pxText(ctx, 'X', cxBtn + 12, cyBtn + 6, 1.15, '#e8c488', 'center');
  addHit(cxBtn, cyBtn, 24, 24, () => { U.worldMapOpen = false; }, null, { close: true, pad: 7 });

  const N = MAP_BASE_N;
  if (_fullCache.seed !== G.B.seed || _fullCache.fogVer !== FOG.version) {
    _fullCache.seed = G.B.seed;
    _fullCache.fogVer = FOG.version;

    const fctx = U._mapFullView.getContext('2d');
    if (!U._mapFullImg) U._mapFullImg = fctx.createImageData(N, N);
    const dst = U._mapFullImg.data, base = U._mapBaseBuf, wExp = FOG.worldExp, WN = FOG.worldN;
    for (let iz = 0; iz < N; iz++) {
      const fIz = clamp(Math.floor(((iz + 0.5) / N) * WN), 0, WN - 1);
      for (let ix = 0; ix < N; ix++) {
        const fIx = clamp(Math.floor(((ix + 0.5) / N) * WN), 0, WN - 1);
        const o = (iz * N + ix) * 4;
        const fv = wExp[fIz * WN + fIx];
        if (fv <= 20) {
          dst[o] = 7; dst[o + 1] = 8; dst[o + 2] = 13; dst[o + 3] = 255;
        } else {
          const k = fv >= 180 ? 1.0 : 0.56;
          dst[o] = (base[o] * k) | 0;
          dst[o + 1] = (base[o + 1] * k) | 0;
          dst[o + 2] = (base[o + 2] * k) | 0;
          dst[o + 3] = 255;
        }
      }
    }
    fctx.putImageData(U._mapFullImg, 0, 0);
  }

  const mx = px + (pw - mapS) * 0.5, my = py + 36;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(U._mapFullView, mx, my, mapS, mapS);
  ctx.imageSmoothingEnabled = true;

  ctx.beginPath();
  ctx.rect(mx, my, mapS, mapS);
  ctx.clip();

  if (G.B.pois) {
    for (const poi of G.B.pois) {
      const disc = poi.discovered || fogExpAt(poi.x, poi.z) > 0.16;
      if (!disc) continue;
      const p = worldToMap(poi.x, poi.z, mx, my, mapS);
      const col = CAMP_STATIONS[poi.type] ? CAMP_STATIONS[poi.type].color : (poi.type === 'arena' ? '#ff7068' : (poi.type === 'keep' ? '#ffe082' : '#d2b8ff'));
      ctx.fillStyle = col;
      ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
      textC(ctx, poi.name, p.x, p.y - 10, 10, col, 'center', '700');
    }
  }

  if (G.forge && fogExpAt(G.forge.x, G.forge.z) > 0.14) {
    const p = worldToMap(G.forge.x, G.forge.z, mx, my, mapS);
    ctx.fillStyle = '#ff9c3b';
    ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
  }

  if (G.shrines) {
    for (const s of G.shrines) {
      if (s.used || fogExpAt(s.x, s.z) <= 0.14) continue;
      const p = worldToMap(s.x, s.z, mx, my, mapS);
      ctx.fillStyle = '#69d8ff';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
  }

  if (G.chests) {
    ctx.fillStyle = '#cf9c3e';
    for (const c of G.chests) {
      if (c.broken || fogExpAt(c.x, c.z) <= 0.14) continue;
      const p = worldToMap(c.x, c.z, mx, my, mapS);
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
  }

  // 已探索区域内没开的圣物匣：给一个“去哪搜”的目标；普通箱子不标
  if (G.containers) {
    ctx.fillStyle = '#ffb35c';
    for (const c of G.containers) {
      if (c.opened || c.kind !== 'relic' || fogExpAt(c.x, c.z) <= 0.14) continue;
      const p = worldToMap(c.x, c.z, mx, my, mapS);
      ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
    }
  }

  if (G.loot) {
    for (const d of G.loot) {
      if (!d.item || fogExpAt(d.x, d.z) <= 0.14) continue;
      const p = worldToMap(d.x, d.z, mx, my, mapS);
      drawLootMarker(ctx, p.x, p.y, d.item);
    }
  }

  if (G.B.deepBorder && G.B.deepBorder.gates) {
    const z0 = G.B.deepBorder.z;
    for (const gate of G.B.deepBorder.gates) {
      if (fogExpAt(gate.x, z0) <= 0.12) continue;
      const p = worldToMap(gate.x, z0, mx, my, mapS);
      ctx.fillStyle = '#f2c97a';
      ctx.fillRect(p.x - 4, p.y - 1.5, 2.5, 3);
      ctx.fillRect(p.x + 1.5, p.y - 1.5, 2.5, 3);
      textC(ctx, gate.name ? gate.name.replace('深区', '') : '门', p.x, p.y - 8, 9, '#f2c97a', 'center', '700');
    }
  }

  if (G.mons && G.scene !== 'camp') {
    // 普通怪和精英只显示当前视野内的，和小地图同一规则；首领始终显示
    for (const m of G.mons) {
      if (m.dead || !m.def || m.def.boss) continue;
      if (fogLiveAt(m.x, m.z) < 0.08 && !m.aggro) continue;
      const p = worldToMap(m.x, m.z, mx, my, mapS);
      ctx.fillStyle = m.elite ? '#ffcb47' : '#ff4d4d';
      const s = m.elite ? 2.4 : 1.7;
      ctx.fillRect(p.x - s, p.y - s, s * 2, s * 2);
    }
    for (const m of G.mons) {
      if (m.dead || !m.def || !m.def.boss) continue;
      const p = worldToMap(m.x, m.z, mx, my, mapS);
      ctx.fillStyle = '#ff3636';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.2, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      textC(ctx, '首领', p.x, p.y - 11, 10, '#ff8078', 'center', '700');
    }
  }

  if (G.portal) {
    const p = worldToMap(G.portal.x, G.portal.z, mx, my, mapS);
    ctx.strokeStyle = '#62e5ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, TAU);
    ctx.stroke();
    textC(ctx, campMap ? '出发门' : '裂隙', p.x, p.y - 11, 10, '#72ebff', 'center', '700');
  }

  // 撤离点、裂隙异象、先遣遗骸：全局清晰可见，方便战术路线规划
  if (!campMap) {
    for (const e of G.exits) {
      if (!e || e.alive === false) continue;
      const p = worldToMap(e.x, e.z, mx, my, mapS);
      const isSeal = e.kind === 'seal';
      const key = e.need === 'key';
      const col = isSeal ? '#ffb84d' : (e.kind === 'boss' ? '#8ff2dc' : (key ? '#5cf0a0' : '#7dffb0'));
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isSeal ? 4.2 : 3.6, 0, TAU);
      ctx.fill();
      const lbl = isSeal ? '封印祭坛' : (key ? '撤离·钥匙' : '撤离');
      textC(ctx, lbl, p.x, p.y - 10, 9.5, isSeal ? '#ffd175' : '#8ff2c0', 'center', '700');
    }
    if (G.anomaly && (!G.anomaly.box || !G.anomaly.box.opened)) {
      const p = worldToMap(G.anomaly.x, G.anomaly.z, mx, my, mapS);
      ctx.fillStyle = '#ffd24a';
      ctx.strokeStyle = '#382208';
      ctx.lineWidth = 1.2;
      if (typeof ctx.moveTo === 'function' && typeof ctx.lineTo === 'function') {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 5);
        ctx.lineTo(p.x + 5, p.y);
        ctx.lineTo(p.x, p.y + 5);
        ctx.lineTo(p.x - 5, p.y);
        if (typeof ctx.closePath === 'function') ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
      }
      textC(ctx, '异象', p.x, p.y - 11, 9.5, '#ffd24a', 'center', '700');
    }
    for (const c of G.corpses || []) {
      if (!c || c.role !== 'playerCorpse' || c.looted) continue;
      const p = worldToMap(c.x, c.z, mx, my, mapS);
      ctx.strokeStyle = '#5cf2ff';
      ctx.lineWidth = 2.2;
      if (typeof ctx.moveTo === 'function' && typeof ctx.lineTo === 'function') {
        ctx.beginPath();
        ctx.moveTo(p.x - 4, p.y - 4);
        ctx.lineTo(p.x + 4, p.y + 4);
        ctx.moveTo(p.x + 4, p.y - 4);
        ctx.lineTo(p.x - 4, p.y + 4);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#5cf2ff';
        ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
      }
      textC(ctx, '遗骸', p.x, p.y - 11, 9.5, '#5cf2ff', 'center', '700');
    }
  }

  if (G.hero && !G.hero.dead) {
    const p = worldToMap(G.hero.x, G.hero.z, mx, my, mapS);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(Math.sin(G.hero.yaw), -Math.cos(G.hero.yaw)));
    ctx.fillStyle = '#fff0b8';
    ctx.strokeStyle = '#120a05';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.2, 4.2);
    ctx.lineTo(0, 2);
    ctx.lineTo(-4.2, 4.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  ctx.strokeStyle = '#70542b';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(mx + 0.5, my + 0.5, mapS - 1, mapS - 1);
  textC(ctx, '白:英雄 · 方:地标 · 红圆:首领 · 蓝圈:裂隙 · 绿圆:撤离 · 橙圆:封印 · 金菱:异象 · 青叉:遗骸 · 橙方:圣物匣', px + pw * 0.5, py + ph - 14, 9, '#b5a68a', 'center');
}
