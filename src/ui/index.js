import { clamp, damp } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { R } from '../render/post.js';
import { G } from '../gameplay/state.js';
import { calcRaidLootValue } from '../gameplay/inventory.js';
import { currentExtractTime } from '../gameplay/raid.js';
import { updateFloaters } from '../gameplay/combat-text.js';
import { pickMonsterAt } from '../gameplay/combat.js';
import {
  U, isTouchHud, hasOpenModal, closeLootModal, tickPendingInteract, setCtrlMode, uiScale,
  updateInvLongPress, getAimWorld, getCombatAim, getMoveInput,
  banner, coinFrom, dropTouches, pulseManaDeny, clearActiveTouchControls,
  selectInvBag, selectInvEquip, confirmOrArmInvAction, proj,
} from './context.js';
import { drawMinimap, drawWorldMapModal } from './minimap.js';
import { drawTopLeft, drawTopCenterObjective, drawConsole } from './hud-desktop.js';
import { drawVirtualJoystick, drawMobileConsole } from './hud-mobile.js';
import { drawPauseModal, drawSkillAltarModal, drawForgeModal, drawInventoryModal, drawDefeatModal } from './modals.js';
import { drawLootModal } from './loot-modal.js';
import { drawCampPanel, drawRiftMenu, drawExtractBar, drawRaidResult } from './camp.js';
import { drawWorldOverlays, drawHoverTooltip, drawBannerAndCoins } from './world-overlay.js';
import { drawLoadingOverlay } from './loading.js';
import { drawItemMenu } from './item-menu.js';
import { drawSettingsModal } from './settings.js';
import { initInput } from './input.js';

export function resize() {
  const c = U.canvas;
  if (!c) return;
  const dpr = (R && R.hudDpr) || (R && R.dpr) || Math.min(2, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1);
  const cssW = (R && R.cssW) || Math.max(320, (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280);
  const cssH = (R && R.cssH) || Math.max(240, (typeof window !== 'undefined' ? window.innerHeight : 720) || 720);
  const s = uiScale();
  U.dpr = dpr;
  U.scale = s;
  U.W = cssW / s;
  U.H = cssH / s;
  if (!R || !R.dw) {
    c.width = Math.round(cssW * dpr);
    c.height = Math.round(cssH * dpr);
  }
  if (U.ctx) U.ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
}

export function update(rdt) {
  if (G.hero && G.hero.skillChoice && G.hero.skillChoice.openGrace > 0) {
    G.hero.skillChoice.openGrace = Math.max(0, G.hero.skillChoice.openGrace - rdt);
  }
  if (U.lootTarget) {
    const tgt = U.lootTarget.target;
    if (
      G.scene !== 'raid' || G.phase !== 'play' || !G.hero || G.hero.dead || !tgt
      || Math.hypot(G.hero.x - tgt.x, G.hero.z - tgt.z) > 5.2
    ) {
      closeLootModal();
    }
  }
  updateInvLongPress(rdt);
  tickPendingInteract();
  if (U.manaDeny > 0) U.manaDeny = Math.max(0, U.manaDeny - rdt);
  if (U.hurt > 0) U.hurt = Math.max(0, U.hurt - rdt * 2.4);

  updateFloaters(rdt);

  if (G.hero) {
    const h = G.hero;
    U._visHp = damp(U._visHp, clamp(h.hp / Math.max(1, h.maxHp), 0, 1), 10, rdt);
    U._visMana = damp(U._visMana, clamp(h.mana / Math.max(1, h.maxMana), 0, 1), 10, rdt);
    U._visXp = damp(U._visXp, clamp(h.xp / Math.max(1, h.xpNext), 0, 1), 8, rdt);
    if (G.scene === 'raid') {
      const targetVal = calcRaidLootValue(h);
      if (U._lastLootVal === null) {
        U._visLootVal = targetVal;
      } else {
        if (targetVal > U._lastLootVal) U._lootValFlash = 0.75;
        U._visLootVal = damp(U._visLootVal, targetVal, 11, rdt);
      }
      U._lastLootVal = targetVal;
    } else {
      U._lastLootVal = null;
      U._visLootVal = 0;
    }
    const hpFrac = h.hp / Math.max(1, h.maxHp);
    if (G.scene === 'raid' && G.phase === 'play' && !G.paused && !h.dead && hpFrac <= 0.30) {
      U._hbT = (U._hbT || 0) - rdt;
      if (U._hbT <= 0) {
        U._hbT = hpFrac <= 0.15 ? 0.62 : 0.95;
        BUS.emit('sfx', { name: 'heartbeat', gain: hpFrac <= 0.15 ? 0.85 : 0.55 });
      }
    } else {
      U._hbT = 0;
    }
  }
  if (U._lootValFlash > 0) U._lootValFlash = Math.max(0, U._lootValFlash - rdt);
  if (U._lootFlash) {
    U._lootFlash.t += rdt;
    if (U._lootFlash.t >= U._lootFlash.dur) U._lootFlash = null;
  }
  if (U._soundCues && U._soundCues.length) {
    for (let i = U._soundCues.length - 1; i >= 0; i--) {
      U._soundCues[i].t += rdt;
      if (U._soundCues[i].t >= U._soundCues[i].dur) U._soundCues.splice(i, 1);
    }
  }
  if (G.channel && G.channel.flashT > 0) {
    G.channel.flashT = Math.max(0, G.channel.flashT - rdt);
  }
  if (G.phase === 'over' && G.scene === 'result' && G.result) {
    if (U._resultRef !== G.result) {
      U._resultRef = G.result;
      U._resultAnimT = rdt;
    } else {
      U._resultAnimT = Math.min(99, (U._resultAnimT || 0) + rdt);
    }
  } else {
    U._resultRef = null;
    U._resultAnimT = 0;
  }
  if (U._banner) {
    U._banner.t += rdt;
    if (U._banner.t >= U._banner.dur) U._banner = null;
  }
  for (let i = U._coins.length - 1; i >= 0; i--) {
    const c = U._coins[i];
    c.t += rdt;
    c.vy += 260 * rdt;
    c.x += c.vx * rdt;
    c.y += c.vy * rdt;
    if (c.t >= c.dur) U._coins.splice(i, 1);
  }

  if (G.paused || hasOpenModal() || G.phase !== 'play') {
    clearActiveTouchControls();
  }
  if (U._joy.id !== null) {
    U._joy.alpha = Math.min(1, U._joy.alpha + rdt * 12);
  } else if (U._joy.alpha > 0) {
    U._joy.alpha = Math.max(0, U._joy.alpha - rdt * 5.5);
  }
  if (isTouchHud() && !U._joy.usedOnce && U._joy.hintT > 0 && G.phase === 'play' && !G.paused && !hasOpenModal()) {
    U._joy.hintT = Math.max(0, U._joy.hintT - rdt);
  }
  for (const k in U._btnFlash) {
    U._btnFlash[k] -= rdt * 5;
    if (U._btnFlash[k] <= 0) delete U._btnFlash[k];
  }

  if (U.inside && !U._isTouch && !G.paused && !hasOpenModal() && G.phase === 'play') {
    const aim = getAimWorld();
    U.hoverMon = pickMonsterAt(aim.x, aim.z, U.mx, U.my, proj);
  } else {
    U.hoverMon = null;
  }
}

function drawEdgeVignette(ctx, r, g, b, alpha, inner = 0.35) {
  if (!(alpha > 0.005)) return;
  const cx = U.W * 0.5, cy = U.H * 0.5;
  const rOut = Math.hypot(cx, cy);
  const vg = ctx.createRadialGradient(cx, cy, rOut * inner, cx, cy, rOut);
  vg.addColorStop(0, `rgba(${r},${g},${b},0)`);
  vg.addColorStop(1, `rgba(${r},${g},${b},${clamp(alpha, 0, 0.55).toFixed(3)})`);
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, U.W, U.H);
}

export function draw() {
  const ctx = U.ctx;
  if (!ctx) return;

  const dpr = (R && R.hudDpr) || (R && R.dpr) || Math.min(2, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1);
  const cssW = (R && R.cssW) || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280;
  const cssH = (R && R.cssH) || (typeof window !== 'undefined' ? window.innerHeight : 720) || 720;
  const s = uiScale();
  U.dpr = dpr;
  U.scale = s;
  U.W = cssW / s;
  U.H = cssH / s;
  ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);

  U._hits.length = 0;
  U._scrollArea = null;
  ctx.clearRect(0, 0, U.W, U.H);

  if (G.phase === 'loading') {
    drawLoadingOverlay(ctx);
    return;
  }

  if (U.hurt > 0.01) {
    drawEdgeVignette(ctx, 165, 16, 22, U.hurt * 0.28, 0.35);
  }
  if (G.scene === 'raid' && G.phase === 'play' && G.hero && !G.hero.dead) {
    const hpFrac = G.hero.hp / Math.max(1, G.hero.maxHp);
    if (hpFrac <= 0.30) {
      const pulse = 0.5 + 0.5 * Math.sin(G.t * (hpFrac <= 0.15 ? 8.5 : 5.2));
      drawEdgeVignette(ctx, 150, 12, 18, (0.10 + 0.16 * (1 - hpFrac / 0.30)) * (0.55 + 0.45 * pulse), 0.38);
    }
    if (G.collapse) {
      const p = 0.5 + 0.5 * Math.sin(G.t * 4.5);
      drawEdgeVignette(ctx, 185, 42, 22, 0.08 + 0.08 * p, 0.45);
    }
    if (G.extracting > 0) {
      const prog = clamp(1 - G.extracting / Math.max(0.5, currentExtractTime()), 0, 1);
      drawEdgeVignette(ctx, 36, 178, 110, 0.08 + 0.18 * prog, 0.42);
    }
  }
  if (U._lootFlash) {
    const lf = U._lootFlash;
    const u = clamp(1 - lf.t / Math.max(0.1, lf.dur), 0, 1);
    const isGreen = lf.color === '#5cf0a0';
    drawEdgeVignette(ctx, isGreen ? 60 : 255, isGreen ? 235 : 145, isGreen ? 145 : 42, 0.24 * u, 0.42);
  }

  drawWorldOverlays(ctx);
  drawVirtualJoystick(ctx);
  drawTopLeft(ctx);
  drawTopCenterObjective(ctx);
  drawMinimap(ctx);
  if (isTouchHud()) drawMobileConsole(ctx);
  else drawConsole(ctx);

  drawExtractBar(ctx);
  if (U.invOpen) drawInventoryModal(ctx);
  if (U.lootTarget) drawLootModal(ctx);
  if (U.forgeOpen) drawForgeModal(ctx);
  if (U.worldMapOpen) drawWorldMapModal(ctx);
  if (U.campTab) drawCampPanel(ctx);
  if (G.hero && G.hero.skillChoice) drawSkillAltarModal(ctx);
  drawPauseModal(ctx);
  if (U.riftSel) drawRiftMenu(ctx);
  if (G.phase === 'defeat') drawDefeatModal(ctx);
  if (G.phase === 'over') drawRaidResult(ctx);
  // 右键菜单画在所有面板之后，它的点击区域才排在最上面
  if (U.itemMenu) drawItemMenu(ctx);
  // 设置面板画在所有面板之后（横幅和悬浮提示除外），任何状态下打开都盖在最上面
  if (U.settingsOpen) drawSettingsModal(ctx);

  drawBannerAndCoins(ctx);
  drawHoverTooltip(ctx);
  if (G.loading && G.loading.alpha > 0.005) {
    drawLoadingOverlay(ctx);
  }
}

export function init() {
  const canvas = typeof document !== 'undefined' ? document.getElementById('hud') : null;
  U.canvas = canvas;
  if (canvas) {
    U.ctx = canvas.getContext('2d');
    resize();
  }
  initInput(resize);
}

export const UI = {
  get canvas() { return U.canvas; },
  get ctx() { return U.ctx; },
  get mx() { return U.mx; },
  get my() { return U.my; },
  get inside() { return U.inside; },
  get lmbDown() { return U.lmbDown; },
  set lmbDown(v) { U.lmbDown = !!v; },
  get invOpen() { return U.invOpen; },
  set invOpen(v) { U.invOpen = !!v; if (!U.invOpen) { U.invConfirm = null; U.invMove = null; } },
  get invMove() { return U.invMove; },
  set invMove(v) { U.invMove = v || null; },
  get forgeOpen() { return U.forgeOpen; },
  set forgeOpen(v) { U.forgeOpen = !!v; },
  get worldMapOpen() { return U.worldMapOpen; },
  set worldMapOpen(v) { U.worldMapOpen = !!v; },
  get campTab() { return U.campTab; },
  set campTab(v) { U.campTab = v || null; U.campSel = null; U.campConfirm = null; U.campMissingSlots = null; U._listScroll = null; },
  get campConfirm() { return U.campConfirm; },
  set campConfirm(v) { U.campConfirm = v || null; },
  get campMissingSlots() { return U.campMissingSlots; },
  set campMissingSlots(v) { U.campMissingSlots = v || null; },
  get licenseScroll() { return U.licenseScroll; },
  set licenseScroll(v) { U.licenseScroll = +v || 0; },
  get riftSel() { return U.riftSel; },
  set riftSel(v) { U.riftSel = v || null; },
  get lootTarget() { return U.lootTarget; },
  set lootTarget(v) { U.lootTarget = v || null; },
  get itemMenu() { return U.itemMenu; },
  set itemMenu(v) { U.itemMenu = v || null; },
  get invTab() { return U.invTab; },
  set invTab(v) { U.invTab = v === 'skills' ? 'skills' : 'gear'; U.invConfirm = null; },
  get invSel() { return U.invSel; },
  set invSel(v) { U.invSel = v; },
  get invConfirm() { return U.invConfirm; },
  set invConfirm(v) { U.invConfirm = v; },
  selectInvBag,
  selectInvEquip,
  confirmOrArmInvAction,
  get keys() { return U.keys; },
  get isTouch() { return U._isTouch; },
  get ctrlMode() { return U.ctrlMode; },
  set ctrlMode(v) { setCtrlMode(v, false); },
  get autoAtk() { return U.autoAtk; },
  set autoAtk(v) { U.autoAtk = !!v; },
  get touchAtkDown() { return U._touchAtkDown; },
  get joy() { return U._joy; },
  get hoverMon() { return U.hoverMon; },
  get manaDeny() { return U.manaDeny; },
  set manaDeny(v) { U.manaDeny = +v || 0; },
  get hurt() { return U.hurt; },
  set hurt(v) { U.hurt = Math.max(U.hurt, +v || 0); },
  init,
  update,
  draw,
  resize,
  proj,
  isTouchHud,
  getAimWorld,
  getCombatAim,
  getMoveInput,
  banner,
  coinFrom,
  dropTouches,
  pulseManaDeny,
};
