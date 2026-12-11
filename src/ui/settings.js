/**
 * 设置面板：画质档位、音量、静音、操作模式、全屏 / 横屏。
 * 打开时算作打开的模态框（hasOpenModal），游戏暂停、世界输入被拦。
 * 入口在 ui/minimap.js 的右上角图标列和 ui/modals.js 的暂停面板。
 */
import { clamp } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { STORAGE, STORAGE_KEYS } from '../core/storage.js';
import { R, getQualityTier, setQualityTier } from '../render/post.js';
import { AU } from '../audio/synth.js';
import { U, safeInsets, isTouchHud, toggleCtrlMode, toggleFullscreen, toggleMobileLandscape } from './context.js';
import { addHit, isHover, textC, pxText, drawGothicPanel, drawSocketFrame } from './primitives.js';

const QUALITY_OPTS = [
  { id: 'high', label: '高', tip: '画质最高，景深和阴影全开。' },
  { id: 'mid', label: '中', tip: '关闭景深，降低阴影与渲染分辨率。' },
  { id: 'low', label: '低', tip: '关闭景深和点光阴影，渲染分辨率最低。' },
];

const VOL_OPTS = [
  { key: 'master', label: '主音量' },
  { key: 'music', label: '音乐' },
  { key: 'sfx', label: '音效' },
];

function click() {
  BUS.emit('sfx', { name: 'uiClick', gain: 0.45 });
}

export function openSettings() {
  if (U.settingsOpen) return;
  U.settingsOpen = true;
  U._settingsDrag = null;
  click();
}

export function closeSettings() {
  if (!U.settingsOpen) return;
  U.settingsOpen = false;
  U._settingsDrag = null;
  click();
}

function readVolumes() {
  const v = (AU && typeof AU.getVolumes === 'function') ? AU.getVolumes() : null;
  const one = x => (typeof x === 'number' && Number.isFinite(x) ? clamp(x, 0, 1) : 1);
  return { master: one(v && v.master), music: one(v && v.music), sfx: one(v && v.sfx) };
}

function writeVolume(key, v) {
  const cur = readVolumes();
  const next = clamp(v, 0, 1);
  if (Math.abs(cur[key] - next) < 0.004) return;
  cur[key] = next;
  if (AU && typeof AU.setVolumes === 'function') AU.setVolumes(cur);
  // 静音时拖滑条：调到 0 以上就取消静音，否则怎么拖都没有声音
  if (next > 0 && AU && AU.muted && typeof AU.setMuted === 'function') {
    AU.setMuted(false);
    STORAGE.setBool(STORAGE_KEYS.muted, false);
  }
}

// 拖动滑条：input.js 在指针移动时调用，gx 是 U 空间坐标
export function settingsSliderDrag(gx) {
  const d = U._settingsDrag;
  if (!d || !U.settingsOpen) {
    U._settingsDrag = null;
    return;
  }
  writeVolume(d.key, (gx - d.x) / d.w);
}

function toggleMute() {
  if (!(AU && typeof AU.setMuted === 'function')) return;
  AU.setMuted(!AU.muted);
  STORAGE.setBool(STORAGE_KEYS.muted, !!AU.muted);
  click();
}

export function drawSettingsModal(ctx) {
  if (!U.settingsOpen) return;
  const sf = safeInsets();
  const touch = isTouchHud();
  const isMob = !!(R && (R.isMobile || R.rot !== 0));
  const safeH = U.H - sf[1] - sf[3] - 16;
  const pw = Math.min(380, U.W - sf[0] - sf[2] - 24);
  const headH = 40, qualH = 40, togH = 44, padB = 14;
  const rowH = clamp(Math.floor((safeH - headH - qualH - togH - padB) / 3), 22, 32);
  const ph = Math.min(headH + qualH + rowH * 3 + togH + padB, safeH);
  const px = sf[0] + (U.W - sf[0] - sf[2] - pw) * 0.5;
  const py = sf[1] + (U.H - sf[1] - sf[3] - ph) * 0.5;

  // 点面板外关闭；面板本体吃掉点击，免得穿透到后面的 HUD
  ctx.fillStyle = 'rgba(4, 3, 7, 0.72)';
  ctx.fillRect(0, 0, U.W, U.H);
  addHit(0, 0, U.W, U.H, () => closeSettings());
  drawGothicPanel(ctx, px, py, pw, ph, { border: '#a37736', glow: true, cornerSize: 10 });
  addHit(px, py, pw, ph, () => {});
  textC(ctx, '✦ 设置 ✦', px + pw * 0.5, py + 20, 16, '#f5d284', 'center', '700');

  const cxBtn = px + pw - 32, cyBtn = py + 8;
  drawSocketFrame(ctx, cxBtn, cyBtn, 24, { active: isHover(cxBtn, cyBtn, 24, 24) });
  pxText(ctx, 'X', cxBtn + 12, cyBtn + 6, 1.15, '#e8c488', 'center');
  addHit(cxBtn, cyBtn, 24, 24, () => closeSettings(), null, { close: true, pad: 7 });

  // 画质：高 / 中 / 低
  const qy = py + headH + qualH * 0.5;
  textC(ctx, '画质', px + 16, qy, 12.5, '#d6c6a5', 'left', '700');
  const segW = 54, segH = 26, segGap = 6;
  const segX0 = px + pw - 16 - segW * QUALITY_OPTS.length - segGap * (QUALITY_OPTS.length - 1);
  const curQ = getQualityTier();
  for (let i = 0; i < QUALITY_OPTS.length; i++) {
    const o = QUALITY_OPTS[i];
    const sx = segX0 + i * (segW + segGap), sy = qy - segH * 0.5;
    const act = curQ === o.id, hov = isHover(sx, sy, segW, segH);
    drawGothicPanel(ctx, sx, sy, segW, segH, {
      border: act ? '#ffd670' : (hov ? '#b38945' : '#574225'),
      topBg: act ? 'rgba(66, 46, 22, 0.96)' : 'rgba(20, 16, 24, 0.94)',
      noRivets: true,
    });
    textC(ctx, o.label, sx + segW * 0.5, sy + segH * 0.5, 12.5, act ? '#ffe596' : '#baa888', 'center', '700');
    addHit(sx, sy, segW, segH, () => {
      if (getQualityTier() === o.id) return;
      setQualityTier(o.id);
      click();
    }, { title: '画质：' + o.label, body: o.tip });
  }

  // 音量：主音量 / 音乐 / 音效
  const vols = readVolumes();
  const tx = px + 86, tw = pw - 86 - 56;
  for (let i = 0; i < VOL_OPTS.length; i++) {
    const o = VOL_OPTS[i];
    const y = py + headH + qualH + rowH * (i + 0.5);
    const v = vols[o.key];
    textC(ctx, o.label, px + 16, y, 12, '#d6c6a5', 'left', '600');
    textC(ctx, Math.round(v * 100) + '%', px + pw - 16, y, 11.5, '#f0e2c6', 'right', '700');
    const kx = Math.round(tx + tw * v);
    ctx.save();
    ctx.fillStyle = '#0b090e';
    ctx.fillRect(tx - 1, y - 4, tw + 2, 8);
    ctx.strokeStyle = '#5e4726';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx - 0.5, y - 3.5, tw + 1, 7);
    ctx.fillStyle = '#d6ab56';
    ctx.fillRect(tx, y - 2.5, tw * v, 5);
    ctx.fillStyle = '#050406';
    ctx.fillRect(kx - 5, y - 8, 10, 16);
    ctx.fillStyle = '#f6d687';
    ctx.fillRect(kx - 4, y - 7, 8, 14);
    ctx.restore();
    addHit(tx - 8, y - rowH * 0.5, tw + 16, rowH, (btn, gx, gy, touchId) => {
      if (btn !== 0) return;
      U._settingsDrag = { key: o.key, x: tx, w: tw, touchId: touchId === undefined ? null : touchId };
      writeVolume(o.key, (gx - tx) / tw);
    }, { title: o.label, body: '点击或拖动调节。' });
  }

  // 开关：静音、操作模式（桌面）、全屏（桌面）或横屏切换（移动端）
  const ty = py + headH + qualH + rowH * 3 + togH * 0.5;
  const isFull = !!(typeof document !== 'undefined' && document.fullscreenElement);
  const isRmb = U.ctrlMode === 'rmb_move';
  const btns = [{
    label: AU && AU.muted ? '静音：开' : '静音：关',
    on: !!(AU && AU.muted),
    warn: true,
    fn: toggleMute,
    tip: '快捷键 M。',
  }];
  if (!touch) {
    btns.push({
      label: '操作：' + (isRmb ? '右键移动' : 'WASD'),
      on: !isRmb,
      fn: () => { toggleCtrlMode(); },
      tip: isRmb
        ? '当前：右键移动 · 左键攻击/交互 · 1/C 武技。'
        : '当前：WASD 移动 · 左键攻击/交互 · 右键武技。',
    });
  }
  if (isMob) {
    btns.push({
      label: '横屏切换',
      on: !!(R && R.rot !== 0),
      fn: () => { toggleMobileLandscape(); },
      tip: '切换旋转方向或尝试全屏锁定。',
    });
  } else {
    btns.push({
      label: isFull ? '退出全屏' : '全屏',
      on: isFull,
      fn: () => { toggleFullscreen(); },
      tip: '切换浏览器全屏显示。',
    });
  }
  const bg = 8, bh = 30;
  const bw = (pw - 32 - bg * (btns.length - 1)) / btns.length;
  for (let i = 0; i < btns.length; i++) {
    const b = btns[i];
    const bx = px + 16 + i * (bw + bg), by = ty - bh * 0.5, hov = isHover(bx, by, bw, bh);
    drawGothicPanel(ctx, bx, by, bw, bh, {
      border: b.on ? (b.warn ? '#b5563f' : '#4fa694') : (hov ? '#ffe082' : '#9c7131'),
      noRivets: true,
    });
    textC(ctx, b.label, bx + bw * 0.5, by + bh * 0.5, 12, b.on ? (b.warn ? '#ffc2b0' : '#8ff2dc') : '#ffe394', 'center', '700');
    addHit(bx, by, bw, bh, b.fn, { title: b.label, body: b.tip });
  }
}
