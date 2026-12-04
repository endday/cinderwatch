import { clamp, damp } from '../core/util.js';
import { R } from '../render/post.js';
import { G } from '../gameplay/state.js';
import { updateFloaters } from '../gameplay/combat-text.js';
import { pickMonsterAt } from '../gameplay/combat.js';
import {
  U, isTouchHud, getAimWorld, getCombatAim, getMoveInput,
  banner, coinFrom, dropTouches, pulseManaDeny, clearActiveTouchControls,
  selectInvBag, selectInvEquip, confirmOrArmInvAction, proj,
} from './context.js';
import { drawMinimap, drawWorldMapModal } from './minimap.js';
import { drawTopLeft, drawTopCenterObjective, drawConsole } from './hud-desktop.js';
import { drawVirtualJoystick, drawMobileConsole } from './hud-mobile.js';
import { drawPauseModal, drawSkillAltarModal, drawForgeModal, drawInventoryModal, drawDefeatModal } from './modals.js';
import { drawCampPanel, drawRiftMenu, drawExtractBar, drawRaidResult } from './camp.js';
import { drawWorldOverlays, drawHoverTooltip, drawBannerAndCoins } from './world-overlay.js';
import { drawItemMenu } from './item-menu.js';
import { initInput } from './input.js';

export function resize() {
  const c = U.canvas;
  if (!c) return;
  U.dpr = (R && R.dpr) || Math.min(2, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1);
  U.W = (R && R.cssW) || Math.max(320, (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280);
  U.H = (R && R.cssH) || Math.max(240, (typeof window !== 'undefined' ? window.innerHeight : 720) || 720);
  if (!R || !R.dw) {
    c.width = Math.round(U.W * U.dpr);
    c.height = Math.round(U.H * U.dpr);
  }
  if (U.ctx) U.ctx.setTransform(U.dpr, 0, 0, U.dpr, 0, 0);
}

export function update(rdt) {
  if (G.hero && G.hero.skillChoice && G.hero.skillChoice.openGrace > 0) {
    G.hero.skillChoice.openGrace = Math.max(0, G.hero.skillChoice.openGrace - rdt);
  }
  if (U.manaDeny > 0) U.manaDeny = Math.max(0, U.manaDeny - rdt);
  if (U.hurt > 0) U.hurt = Math.max(0, U.hurt - rdt * 2.4);

  updateFloaters(rdt);

  if (G.hero) {
    const h = G.hero;
    U._visHp = damp(U._visHp, clamp(h.hp / Math.max(1, h.maxHp), 0, 1), 10, rdt);
    U._visMana = damp(U._visMana, clamp(h.mana / Math.max(1, h.maxMana), 0, 1), 10, rdt);
    U._visXp = damp(U._visXp, clamp(h.xp / Math.max(1, h.xpNext), 0, 1), 8, rdt);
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

  if (G.paused || U.invOpen || U.forgeOpen || U.worldMapOpen || U.campTab || U.riftSel || (G.hero && G.hero.skillChoice) || G.phase !== 'play') {
    clearActiveTouchControls();
  }
  if (U._joy.id !== null) {
    U._joy.alpha = Math.min(1, U._joy.alpha + rdt * 12);
  } else if (U._joy.alpha > 0) {
    U._joy.alpha = Math.max(0, U._joy.alpha - rdt * 5.5);
  }
  if (isTouchHud() && !U._joy.usedOnce && U._joy.hintT > 0 && G.phase === 'play' && !G.paused && !U.invOpen && !U.forgeOpen && !U.worldMapOpen && !(G.hero && G.hero.skillChoice)) {
    U._joy.hintT = Math.max(0, U._joy.hintT - rdt);
  }
  for (const k in U._btnFlash) {
    U._btnFlash[k] -= rdt * 5;
    if (U._btnFlash[k] <= 0) delete U._btnFlash[k];
  }

  if (U.inside && !U._isTouch && !U.invOpen && !U.forgeOpen && !U.worldMapOpen && !(G.hero && G.hero.skillChoice) && G.phase === 'play') {
    const aim = getAimWorld();
    U.hoverMon = pickMonsterAt(aim.x, aim.z, U.mx, U.my, proj);
  } else {
    U.hoverMon = null;
  }
}

export function draw() {
  const ctx = U.ctx;
  if (!ctx) return;

  const dpr = (R && R.dpr) || Math.min(2, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1);
  const cssW = (R && R.cssW) || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280;
  const cssH = (R && R.cssH) || (typeof window !== 'undefined' ? window.innerHeight : 720) || 720;
  U.dpr = dpr;
  U.W = cssW;
  U.H = cssH;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  U._hits.length = 0;
  ctx.clearRect(0, 0, U.W, U.H);

  if (U.hurt > 0.01) {
    const cx = U.W * 0.5, cy = U.H * 0.5;
    const rOut = Math.hypot(cx, cy);
    const vg = ctx.createRadialGradient(cx, cy, rOut * 0.35, cx, cy, rOut);
    vg.addColorStop(0, 'rgba(165, 16, 22, 0)');
    vg.addColorStop(1, 'rgba(165, 16, 22, ' + clamp(U.hurt * 0.28, 0, 0.35).toFixed(3) + ')');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, U.W, U.H);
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

  drawBannerAndCoins(ctx);
  drawHoverTooltip(ctx);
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
  set invOpen(v) { U.invOpen = !!v; if (!U.invOpen) U.invConfirm = null; },
  get forgeOpen() { return U.forgeOpen; },
  set forgeOpen(v) { U.forgeOpen = !!v; },
  get worldMapOpen() { return U.worldMapOpen; },
  set worldMapOpen(v) { U.worldMapOpen = !!v; },
  get campTab() { return U.campTab; },
  set campTab(v) { U.campTab = v || null; U.campSel = null; },
  get riftSel() { return U.riftSel; },
  set riftSel(v) { U.riftSel = v || null; },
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
