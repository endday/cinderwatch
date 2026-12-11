import * as THREE from '../core/three.js';
import { clamp, rnd, rr, HASH } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { STORAGE, STORAGE_KEYS } from '../core/storage.js';
import { SKILLS } from '../data/skills.js';
import { RARITY, SHRINE_TYPES, EQUIP_SLOTS, CONSUMABLES } from '../data/items.js';
import { BH } from '../world/constants.js';
import { CAM } from '../render/camera.js';
import { R, clientToGame, resizeRenderer } from '../render/post.js';
import { G } from '../gameplay/state.js';
import { fogLiveAt, fogExpAt } from '../gameplay/fog.js';
import { addFloater } from '../gameplay/combat-text.js';
import { breakChestsAround } from '../gameplay/combat.js';
import { castSkillSlot } from '../gameplay/skills.js';
import {
  equipItem, salvageItem, salvageLowRarity, dropBagItem, dropLowRarity, pickupGroundLoot,
  itemDisplayName, isGearSlot, isLowSalvageable, itemBaseSize, moveBagItem, rotateBagItem,
  syncBagGrid, weaponClassOf, salvageValue, BAG_CAP, bagUsedCells, consumableStackCap,
} from '../gameplay/inventory.js';
import { activateShrine } from '../gameplay/loot.js';
import { nearestContainer, beginOpenContainer, nearestCorpse, beginLootCorpse, tryChannelSweetSpot, hasLootLeft } from '../gameplay/containers.js';
import { riftOptions } from '../gameplay/raid.js';
import { CONTAINERS, CAMP_STATIONS, RIFT_KEY } from '../data/camp.js';

export const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
export const FONT_ZH = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
export const JOY_DEAD_R = 8;
export const INV_LONG_PRESS_T = 0.28;
export const INV_TOUCH_CANCEL_PX = 14;
export const INV_MOUSE_DRAG_PX = 6;

export const U = {
  canvas: null,
  ctx: null,
  W: 1280,
  H: 720,
  dpr: 1,
  mx: 640,
  my: 360,
  inside: false,
  lmbDown: false,
  rmbDown: false,
  invOpen: false,
  forgeOpen: false,
  worldMapOpen: false,
  settingsOpen: false,   // 设置面板（ui/settings.js）
  _settingsDrag: null,   // 正在拖动的音量滑条 { key, x, w, touchId }
  scale: 1,              // HUD 虚拟视口缩放（平板 > 1，见 uiScale）
  invTab: 'gear',
  invSel: null,
  invConfirm: null,
  invMove: null,
  _bagGrid: null,
  hoverMon: null,
  manaDeny: 0,
  hurt: 0,
  keys: new Set(),

  _isTouch: false,
  ctrlMode: 'rmb_move', // 'rmb_move' (右键移动/左键攻击交互) | 'wasd' (WASD移动/左键攻击交互/右键武技)
  pendingInteract: null, // 点击世界目标后自动走近并触发的交互 { kind, obj, x, z, range, riftTarget? }
  autoAtk: true,
  stealthToggle: false,
  _joy: {
    id: null,
    ox: 0, oy: 0,
    kx: 0, ky: 0,
    nx: 0, ny: 0,
    mag: 0,
    moved: false,
    downT: 0,
    alpha: 0,
    hintT: 4.5,
    usedOnce: false,
  },
  _atkTouchId: null,
  _touchAtkDown: false,
  _mouseHoldAtk: false,
  _btnFlash: {},
  _topLeftMaxX: 250,
  _topRightMinX: 1000,
  _hits: [],
  _banner: null,
  _coins: [],
  _visHp: 1,
  _visMana: 1,
  _visXp: 0,
  _gambleMsg: null,
  // 右键菜单：{ where, slot 或 idx, uid, x, y }。能做什么见 gameplay/item-actions.js，画法见 ui/item-menu.js
  itemMenu: null,
  // 搜打撤界面状态
  campTab: null,        // 营地里打开的面板：null | 'stash' | 'bounty' | 'upgrade' | 'license'
  campSel: null,        // 仓库面板里选中的东西
  campScroll: 0,        // 仓库列表滚到了第几行
  campFilter: 'all',    // 仓库过滤：all | weapon | defense | accessory | high | junk | supply
  campConfirm: null,    // 仓库二次确认（如一键卖杂物）
  campMissingSlots: null, // 一键复原时缺失部位提醒
  licenseScroll: 0,     // 许可声明滚动行数
  riftSel: null,        // 站在裂隙旁按 E 后选中的裂隙 { kind, idx }
  lootTarget: null,     // 塔科夫式容器/遗骸搜刮弹窗 { kind, target, name }
  lootSel: null,        // 搜刮弹窗内当前选中 { side: 'container'|'bag'|'safe', idx, uid }
  lootScroll: 0,        // 搜刮弹窗左侧列表滚动行
  _scrollArea: null,    // 当前可滑动列表区域 { kind, x, y, w, h, step, max }
  _listScroll: null,    // 触屏滑动翻页状态 { touchId, kind, startY, startScroll, step, max, moved }
  _soundCues: [],
  _lootFlash: null,
  _visLootVal: 0,
  _lastLootVal: null,
  _lootValFlash: 0,
  _hbT: 0,
  _resultRef: null,
  _resultAnimT: 0,

  _hpOrb: null,
  _mpOrb: null,
  _mapSeed: -1,
  _mapBase: null,
  _mapBaseBuf: null,
  _mapView: null,
  _mapViewImg: null,
  _mapFullView: null,
  _mapFullImg: null,
  _projVec: new THREE.Vector3(),
  _rayOrigin: new THREE.Vector3(),
  _rayDir: new THREE.Vector3(),
};

// 平板等大屏触控设备把 HUD 整体放大：按"虚拟视口"处理，U.W / U.H 和指针坐标都除以这个系数。
// 手机（短边 < 600）和桌面返回 1，布局和原来完全一样。
export function uiScale() {
  if (!(R && R.isMobile)) return 1;
  const short = Math.min(R.cssW || 0, R.cssH || 0);
  return short >= 600 ? clamp(short / 420, 1, 1.6) : 1;
}

export function mapClient(cx, cy) {
  const p = clientToGame(cx, cy);
  const s = uiScale();
  return s === 1 ? p : [p[0] / s, p[1] / s];
}

export function safeInsets() {
  const s = (R && R.safeCss) || [0, 0, 0, 0];
  const k = uiScale();
  return k === 1 ? s : s.map(v => v / k);
}

export function isCompact() {
  return U.W < 820 || U.H < 480;
}

export function joyMaxR() {
  return isCompact() ? 50 : 60;
}

export function isTouchHud() {
  return !!((R && (R.isMobile || R.rot !== 0)) || U._isTouch || (HASH && HASH.joy === '1'));
}

export function hasOpenModal() {
  return !!(U.invOpen || U.forgeOpen || U.worldMapOpen || U.settingsOpen || U.campTab || U.riftSel || U.lootTarget || U.itemMenu || (G.hero && G.hero.skillChoice));
}

export function closeLootModal() {
  U.lootTarget = null;
  U.lootSel = null;
  U.lootScroll = 0;
  if (U._listScroll && U._listScroll.kind === 'loot') U._listScroll = null;
}

export function clearPendingInteract() {
  U.pendingInteract = null;
}

export function setCtrlMode(mode, notify = false) {
  const next = mode === 'wasd' ? 'wasd' : 'rmb_move';
  U.ctrlMode = next;
  U.lmbDown = false;
  U.rmbDown = false;
  U.pendingInteract = null;
  if (G.hero) {
    G.hero.moveTarget = null;
    G.hero.lmbMode = null;
  }
  STORAGE.setString(STORAGE_KEYS.ctrlMode, next);
  if (notify) {
    banner(
      next === 'rmb_move' ? '操作模式：右键移动 · 左键攻击/交互 · [1/C]武技' : '操作模式：WASD 移动 · 左键攻击/交互 · 右键武技',
      2.2,
      false,
    );
  }
  return next;
}

export function toggleCtrlMode() {
  const next = setCtrlMode(U.ctrlMode === 'rmb_move' ? 'wasd' : 'rmb_move', true);
  if (G.hero) BUS.emit('sfx', { name: 'uiClick', x: G.hero.x, z: G.hero.z, gain: 0.55 });
  return next;
}

export function openLootModal(payload) {
  if (!payload || !payload.target || G.scene !== 'raid') return false;
  U.invOpen = false;
  U.invMove = null;
  U.invConfirm = null;
  U.forgeOpen = false;
  U.worldMapOpen = false;
  U.campTab = null;
  U.campSel = null;
  U.campConfirm = null;
  U.campMissingSlots = null;
  U.riftSel = null;
  U.itemMenu = null;
  U._listScroll = null;
  U.pendingInteract = null;
  U.lootTarget = payload;
  U.lootScroll = 0;
  U.lootSel = hasLootLeft(payload.target)
    ? { side: 'container', idx: 0, uid: payload.target.items[0].uid }
    : null;
  return true;
}

export function closeAllModals() {
  U.invOpen = false;
  U.invMove = null;
  U.invConfirm = null;
  U.forgeOpen = false;
  U.worldMapOpen = false;
  U.settingsOpen = false;
  U._settingsDrag = null;
  U.campTab = null;
  U.campSel = null;
  U.campConfirm = null;
  U.campMissingSlots = null;
  U.licenseScroll = 0;
  U._listScroll = null;
  U.riftSel = null;
  U.lootTarget = null;
  U.lootSel = null;
  U.lootScroll = 0;
  U.itemMenu = null;
  U.pendingInteract = null;
}

export function toggleInventory() {
  if (U.invOpen) {
    U.invOpen = false;
    U.invConfirm = null;
    U.invMove = null;
    U.itemMenu = null;
    return;
  }
  U.forgeOpen = false;
  U.worldMapOpen = false;
  U.campTab = null;
  U.campConfirm = null;
  U.campMissingSlots = null;
  U._listScroll = null;
  U.riftSel = null;
  U.lootTarget = null;
  U.lootSel = null;
  U.lootScroll = 0;
  U.itemMenu = null;
  U.pendingInteract = null;
  U.invOpen = true;
}

export function toggleWorldMap() {
  if (U.worldMapOpen) {
    U.worldMapOpen = false;
    return;
  }
  U.invOpen = false;
  U.invConfirm = null;
  U.invMove = null;
  U.forgeOpen = false;
  U.campTab = null;
  U.campConfirm = null;
  U.campMissingSlots = null;
  U._listScroll = null;
  U.riftSel = null;
  U.lootTarget = null;
  U.lootSel = null;
  U.lootScroll = 0;
  U.itemMenu = null;
  U.pendingInteract = null;
  U.worldMapOpen = true;
}

export function updateInvLongPress(rdt) {
  if (!U.invMove) return false;
  if (!U.invOpen || U.invTab !== 'gear' || !G.hero || !G.hero.bag) {
    U.invMove = null;
    return false;
  }
  if (U.invMove.dragging) return false;
  U.invMove.holdT = (U.invMove.holdT || 0) + Math.max(0, rdt || 0);
  if (U.invMove.holdT >= INV_LONG_PRESS_T) {
    U.invMove.dragging = true;
    U.invConfirm = null;
    BUS.emit('sfx', { name: 'uiClick', x: G.hero.x, z: G.hero.z, gain: 0.6, p: 0.25 });
    if (U.invMove.touchId !== null) {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(15);
        }
      } catch (_e) {}
    }
    return true;
  }
  return false;
}

export function triggerBtnFlash(id) {
  if (id) U._btnFlash[id] = 1;
}

export function clearActiveTouchControls() {
  U._joy.id = null;
  U._joy.nx = 0;
  U._joy.ny = 0;
  U._joy.mag = 0;
  U._joy.moved = false;
  U._atkTouchId = null;
  U._touchAtkDown = false;
  U._mouseHoldAtk = false;
}

export function hexCss(h) {
  return '#' + (h >>> 0).toString(16).padStart(6, '0');
}

export function banner(title, durOrSub, dangerOrAccent) {
  if (typeof durOrSub === 'number') {
    U._banner = {
      title: title || '',
      sub: '',
      dur: durOrSub,
      accent: dangerOrAccent ? '#e04838' : '#d6ab56',
      t: 0,
    };
  } else {
    U._banner = {
      title: title || '',
      sub: durOrSub || '',
      dur: 2.7,
      accent: dangerOrAccent || '#d6ab56',
      t: 0,
    };
  }
}

export function toggleFullscreen() {
  try {
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen();
    } else if (typeof document !== 'undefined' && document.documentElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen();
    }
  } catch (_e) {}
}

export function toggleMobileLandscape() {
  if (R && R.rot === 0) {
    let triedFs = false;
    try {
      const el = typeof document !== 'undefined' ? document.documentElement : null;
      if (typeof document !== 'undefined' && !document.fullscreenElement && el && el.requestFullscreen) {
        triedFs = true;
        Promise.resolve(el.requestFullscreen()).then(() => {
          try { if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (_e) {}
        }).catch(() => {
          R.rotDir = -(R.rotDir || 1);
          resizeRenderer();
        });
        return;
      }
      if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.lock) {
        triedFs = true;
        Promise.resolve(screen.orientation.lock('landscape')).catch(() => {});
        return;
      }
    } catch (_e) {}
    if (triedFs) return;
  }
  if (R) {
    R.rotDir = -(R.rotDir || 1);
    if (HASH) HASH.rotate = String(R.rotDir);
    resizeRenderer();
    banner('已切换横屏方向', 1.5, false);
  }
}

export function proj(wx, wy, wz) {
  if (!R || !R.cam) return null;
  U._projVec.set(wx, wy, wz).project(R.cam);
  if (U._projVec.z > 1) return null;
  const x = (U._projVec.x * 0.5 + 0.5) * U.W;
  const y = (-U._projVec.y * 0.5 + 0.5) * U.H;
  return { x, y, on: x >= -80 && x <= U.W + 80 && y >= -80 && y <= U.H + 80 };
}

export function screenToWorld(sx, sy, targetY) {
  if (!R || !R.cam) return { x: 0, z: 0 };
  const ndcX = (sx / Math.max(1, U.W)) * 2 - 1;
  const ndcY = -(sy / Math.max(1, U.H)) * 2 + 1;
  const cam = R.cam;
  if (cam.isOrthographicCamera) {
    U._rayOrigin.set(ndcX, ndcY, -1).unproject(cam);
    U._rayDir.set(0, 0, -1).applyQuaternion(cam.quaternion);
  } else {
    U._rayOrigin.copy(cam.position);
    U._rayDir.set(ndcX, ndcY, 0.5).unproject(cam).sub(cam.position).normalize();
  }
  const yPlane = targetY !== undefined ? targetY : (G.hero ? G.hero.y : 0.4);
  const denom = U._rayDir.y;
  if (Math.abs(denom) < 1e-5) return { x: CAM.x, z: CAM.z };
  const t = (yPlane - U._rayOrigin.y) / denom;
  return {
    x: clamp(U._rayOrigin.x + U._rayDir.x * t, -(BH - 0.5), BH - 0.5),
    z: clamp(U._rayOrigin.z + U._rayDir.z * t, -(BH - 0.5), BH - 0.5),
  };
}

export function getAimWorld() {
  if (!U.inside && G.hero) {
    return { x: G.hero.x + Math.sin(G.hero.yaw) * 4, z: G.hero.z + Math.cos(G.hero.yaw) * 4 };
  }
  return screenToWorld(U.mx, U.my, G.hero ? G.hero.y : 0.4);
}

export function getMoveInput() {
  let fw = 0, rt = 0;
  if (U.keys.has('KeyW') || U.keys.has('ArrowUp')) fw += 1;
  if (U.keys.has('KeyS') || U.keys.has('ArrowDown')) fw -= 1;
  if (U.keys.has('KeyD') || U.keys.has('ArrowRight')) rt += 1;
  if (U.keys.has('KeyA') || U.keys.has('ArrowLeft')) rt -= 1;
  if (U._joy.id !== null && U._joy.mag > 0.01) {
    rt += U._joy.nx * U._joy.mag;
    fw += -U._joy.ny * U._joy.mag;
  }
  const rawLen = Math.hypot(fw, rt);
  if (rawLen < 0.01) return [0, 0];
  const sy = Math.sin(CAM.yaw), cy = Math.cos(CAM.yaw);
  const wx = -sy * fw + cy * rt;
  const wz = -cy * fw - sy * rt;
  const len = Math.hypot(wx, wz) || 1;
  const mag = Math.min(1, rawLen);
  return [(wx / len) * mag, (wz / len) * mag];
}

export function pushSoundCue(wx, wz, kind = 'alert', color = '#ffcf54', dur = 1.4) {
  if (!Number.isFinite(wx) || !Number.isFinite(wz)) return;
  for (const c of U._soundCues) {
    if (c.kind === kind && Math.hypot(c.x - wx, c.z - wz) < 3.5) {
      c.x = wx; c.z = wz; c.t = 0; c.dur = dur; c.color = color;
      return;
    }
  }
  if (U._soundCues.length >= 12) U._soundCues.shift();
  U._soundCues.push({ x: wx, z: wz, kind, color, t: 0, dur });
}

export function coinFrom(wx, wy, wz, n) {
  const p = proj(wx, wy, wz);
  if (!p) return;
  const cnt = clamp(Math.round(n || 3), 1, 8);
  for (let i = 0; i < cnt; i++) {
    U._coins.push({
      x: p.x + rr(-14, 14),
      y: p.y + rr(-10, 8),
      vx: rr(-45, 45),
      vy: rr(-110, -50),
      t: 0,
      dur: 0.72 + rnd() * 0.2,
    });
  }
}

export function dropTouches() {
  U.lmbDown = false;
  U.rmbDown = false;
  U.invMove = null;
  U._listScroll = null;
  U._settingsDrag = null;
  clearActiveTouchControls();
  U.keys.clear();
  if (G.hero) G.hero.lmbMode = null;
}

export function pulseManaDeny() {
  U.manaDeny = 0.45;
}

export function validateInvState(h) {
  if (!h) return;
  if (U.invTab !== 'gear' && U.invTab !== 'skills') U.invTab = 'gear';
  if (U.invTab === 'skills') {
    if (!U.invSel || U.invSel.kind !== 'skill' || U.invSel.slotIdx < 0 || U.invSel.slotIdx > 2) {
      U.invSel = { kind: 'skill', slotIdx: 0 };
    }
    if (U.invConfirm) U.invConfirm = null;
    return;
  }
  if (U.invSel && U.invSel.kind === 'safe') {
    const it = h.safe && h.safe[U.invSel.idx];
    if (!it || (U.invSel.uid !== undefined && it.uid !== U.invSel.uid)) {
      const byUid = U.invSel.uid !== undefined && h.safe ? h.safe.findIndex(x => x && x.uid === U.invSel.uid) : -1;
      if (byUid >= 0) U.invSel = { kind: 'safe', idx: byUid, uid: h.safe[byUid].uid };
      else U.invSel = null;
    }
  } else if (U.invSel && U.invSel.kind === 'bag') {
    const it = h.bag && h.bag[U.invSel.idx];
    if (!it || (U.invSel.uid !== undefined && it.uid !== U.invSel.uid)) {
      const byUid = U.invSel.uid !== undefined && h.bag ? h.bag.findIndex(x => x && x.uid === U.invSel.uid) : -1;
      if (byUid >= 0) U.invSel = { kind: 'bag', idx: byUid, uid: h.bag[byUid].uid };
      else U.invSel = null;
    }
  } else if (U.invSel && U.invSel.kind === 'skill') {
    U.invSel = null;
  }
  if (!U.invSel) {
    if (h.bag && h.bag.length > 0) U.invSel = { kind: 'bag', idx: 0, uid: h.bag[0].uid };
    else {
      const firstEq = EQUIP_SLOTS.find(s => h.equip && h.equip[s]) || 'weapon';
      U.invSel = { kind: 'equip', slot: firstEq };
    }
  }
  if (U.invMove && h.bag) {
    const mvIdx = h.bag.findIndex(x => x && x.uid === U.invMove.uid);
    if (mvIdx < 0) U.invMove = null;
    else U.invMove.idx = mvIdx;
  }
  if (U.invConfirm) {
    if (U.invConfirm.action === 'salvageLow' || U.invConfirm.action === 'dropLow') {
      const hasLow = h.bag && h.bag.some(x => isLowSalvageable(x));
      if (!hasLow) U.invConfirm = null;
    } else {
      const idx = U.invConfirm.bagIdx;
      const it = h.bag && h.bag[idx];
      if (!it || it.uid !== U.invConfirm.uid) U.invConfirm = null;
    }
  }
}

export function itemIconName(it) {
  if (!it) return 'bag';
  if (it.slot === 'junk') {
    if (it.junk === 'bone') return 'pouch';
    if (it.junk === 'gem' || it.junk === 'heart' || it.junk === 'antique') return 'gem';
    if (it.junk === 'riftKey') return 'shrine';
    if (it.junk === 'talisman') return 'skShield';
    if (it.junk === 'shard' || it.junk === 'ore') return 'forge';
    return 'coin';
  }
  if (it.slot === 'consumable') {
    if (it.cid === 'potion') return 'skPotion';
    if (it.cid === 'torch') return 'flame';
    if (it.cid === 'oil_fire') return 'skFire';
    if (it.cid === 'oil_shock') return 'skBolt';
    if (it.cid === 'oil_frost') return 'skFrost';
    return 'skFan';
  }
  if (it.slot === 'skillbook') return 'book';
  if (it.slot === 'quest') return 'star';
  if (it.slot === 'weapon') {
    if (it.subClass === 'tome') return 'book';
    if (it.subClass === 'crossbow') return 'skFan';
    const wc = weaponClassOf(it);
    if (wc === 'bow') return 'skFan';
    if (wc === 'staff') return it.elem === 'ember' ? 'skFire' : 'skBolt';
    if (wc === 'hammer' || wc === 'frostmace') return 'skHammer';
    if (wc === 'greatsword') return 'skWhirl';
    return 'skSword';
  }
  if (it.slot === 'shield') return 'skShield';
  if (it.slot === 'armor') return 'armor';
  if (it.slot === 'helm') return 'helm';
  if (it.slot === 'gloves') return 'gloves';
  if (it.slot === 'boots') return 'boots';
  if (it.slot === 'belt') return 'belt';
  if (it.slot === 'amulet') return 'amulet';
  if (it.slot === 'ring') return 'ring';
  return 'bag';
}

export function itemCellLabel(it, colsSpan = 1) {
  if (!it) return '';
  const nm = String(it.name || '');
  if (colsSpan >= 2) return nm;
  if (it.slot === 'skillbook') return nm.replace(/^技能书·/, '');
  const deIdx = nm.indexOf('的');
  if (deIdx > 0 && deIdx < nm.length - 1 && isGearSlot(it.slot)) {
    return nm.slice(deIdx + 1);
  }
  return nm;
}

export function bagCellAtScreen(gxPx, gyPx, mw = 1, mh = 1) {
  const g = U._bagGrid;
  if (!g) return null;
  const { gx, gy, cell, gap, cols, rows } = g;
  const step = cell + gap;
  const gwPx = cols * cell + (cols - 1) * gap;
  const ghPx = rows * cell + (rows - 1) * gap;
  if (gxPx < gx - 8 || gxPx > gx + gwPx + 8 || gyPx < gy - 8 || gyPx > gy + ghPx + 8) return null;
  const offX = ((mw - 1) * step) * 0.5;
  const offY = ((mh - 1) * step) * 0.5;
  const tx = clamp(Math.floor((gxPx - offX - gx) / step), 0, Math.max(0, cols - mw));
  const ty = clamp(Math.floor((gyPx - offY - gy) / step), 0, Math.max(0, rows - mh));
  return { tx, ty };
}

export function commitInvMoveAt(mx, my) {
  const mv = U.invMove, h = G.hero;
  if (!mv || !h || !h.bag) { U.invMove = null; return false; }
  const idx = h.bag.findIndex(x => x && x.uid === mv.uid);
  if (idx < 0) { U.invMove = null; return false; }
  const it = h.bag[idx];
  const [bw, bh] = itemBaseSize(it);
  const mw = mv.rot ? bh : bw, mh = mv.rot ? bw : bh;
  const pos = bagCellAtScreen(mx, my, mw, mh);
  if (!pos) {
    U.invMove = null;
    return false;
  }
  if (pos.tx === it.gx && pos.ty === it.gy && !!mv.rot === !!it.rot) {
    U.invSel = { kind: 'bag', idx, uid: it.uid };
    U.invMove = null;
    return false;
  }
  if (moveBagItem(h.bag, idx, pos.tx, pos.ty, mv.rot)) {
    U.invSel = { kind: 'bag', idx, uid: it.uid };
    U.invConfirm = null;
    U.invMove = null;
    BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.5 });
    return true;
  }
  BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
  addFloater(h.x, h.y + 1.7, h.z, '该位置放不下', '#ff8a7a', 0.9);
  U.invMove = null;
  return false;
}

export function rotateActiveInvItem() {
  const h = G.hero;
  if (!h || !h.bag) return false;
  if (U.invMove && U.invMove.dragging) {
    const it = h.bag.find(x => x && x.uid === U.invMove.uid);
    if (!it) return false;
    const [bw, bh] = itemBaseSize(it);
    if (bw === bh) return false;
    U.invMove.rot = !U.invMove.rot;
    BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.45 });
    return true;
  }
  if (U.invSel && U.invSel.kind === 'safe') {
    const it = h.safe && h.safe[U.invSel.idx];
    if (!it || (U.invSel.uid !== undefined && it.uid !== U.invSel.uid)) {
      const byUid = U.invSel.uid !== undefined && h.safe ? h.safe.findIndex(x => x && x.uid === U.invSel.uid) : -1;
      if (byUid >= 0) U.invSel = { kind: 'safe', idx: byUid, uid: h.safe[byUid].uid };
      else U.invSel = null;
    }
  } else if (U.invSel && U.invSel.kind === 'bag') {
    syncBagGrid(h.bag);
    const idx = U.invSel.uid !== undefined
      ? h.bag.findIndex(x => x && x.uid === U.invSel.uid)
      : U.invSel.idx;
    if (idx < 0 || !h.bag[idx]) return false;
    const [bw, bh] = itemBaseSize(h.bag[idx]);
    if (bw === bh) return false;
    if (rotateBagItem(h.bag, idx)) {
      BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.5 });
      return true;
    }
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.45 });
    addFloater(h.x, h.y + 1.7, h.z, '周围空位不足，无法旋转', '#ff8a7a', 0.95);
  }
  return false;
}

export function selectInvBag(idx) {
  const h = G.hero;
  if (!h || !h.bag || !h.bag[idx]) return false;
  U.invTab = 'gear';
  const it = h.bag[idx];
  if (!U.invSel || U.invSel.kind !== 'bag' || U.invSel.uid !== it.uid) {
    U.invConfirm = null;
  }
  U.invSel = { kind: 'bag', idx, uid: it.uid };
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.45 });
  return true;
}

export function selectInvEquip(slot) {
  const h = G.hero;
  if (!h) return false;
  U.invTab = 'gear';
  U.invConfirm = null;
  U.invSel = { kind: 'equip', slot };
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.45 });
  return true;
}

export function confirmOrArmInvAction(action, explicitIdx) {
  const h = G.hero;
  if (!h) return false;
  validateInvState(h);
  if (action === 'salvageLow' || action === 'dropLow') {
    const hasLow = h.bag && h.bag.some(x => isLowSalvageable(x));
    if (!hasLow) {
      BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.45 });
      addFloater(h.x, h.y + 1.7, h.z, '背包中暂无普通/魔法低价战利品', '#a89c86', 0.95);
      U.invConfirm = null;
      return false;
    }
    const curAct = G.scene === 'raid' ? 'dropLow' : 'salvageLow';
    if (U.invConfirm && (U.invConfirm.action === 'salvageLow' || U.invConfirm.action === 'dropLow')) {
      if (G.scene === 'raid') dropLowRarity();
      else salvageLowRarity();
      U.invConfirm = null;
      validateInvState(h);
      return true;
    }
    U.invConfirm = { action: curAct };
    BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.55 });
    return false;
  }
  const idx = explicitIdx !== undefined ? explicitIdx : (U.invSel && U.invSel.kind === 'bag' ? U.invSel.idx : -1);
  const it = idx >= 0 && h.bag ? h.bag[idx] : null;
  if (!it) return false;
  U.invSel = { kind: 'bag', idx, uid: it.uid };
  if (U.invConfirm && U.invConfirm.action === action && U.invConfirm.bagIdx === idx && U.invConfirm.uid === it.uid) {
    if (action === 'equip') {
      const slot = it.slot;
      equipItem(it, idx);
      U.invConfirm = null;
      U.invSel = { kind: 'equip', slot };
    } else if (action === 'drop') {
      dropBagItem(idx);
      U.invConfirm = null;
      validateInvState(h);
    } else if (action === 'salvage') {
      if (G.scene === 'raid') dropBagItem(idx);
      else salvageItem(idx);
      U.invConfirm = null;
      validateInvState(h);
    }
    return true;
  }
  U.invConfirm = { action, bagIdx: idx, uid: it.uid };
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.55 });
  return false;
}

export function getJoyWorldDir() {
  if (U._joy.id === null || U._joy.mag <= 0.15) return null;
  const rt = U._joy.nx;
  const fw = -U._joy.ny;
  const sy = Math.sin(CAM.yaw), cy = Math.cos(CAM.yaw);
  const wx = -sy * fw + cy * rt;
  const wz = -cy * fw - sy * rt;
  const len = Math.hypot(wx, wz) || 1;
  return [wx / len, wz / len];
}

export function getCombatAim(kind) {
  if (!isTouchHud() && U.inside) return getAimWorld();
  const h = G.hero;
  if (!h) return { x: 0, z: 0 };
  const jDir = getJoyWorldDir();
  if (kind === 'charge' && jDir) {
    return { x: h.x + jDir[0] * 6, z: h.z + jDir[1] * 6 };
  }
  const maxR = kind === 'attack' ? 7.5 : 13.5;
  if (h.targetMon && !h.targetMon.dead && h.targetMon.hp > 0 && (h.targetMon.dying || 0) <= 0) {
    if (Math.hypot(h.targetMon.x - h.x, h.targetMon.z - h.z) <= maxR) {
      return { x: h.targetMon.x, z: h.targetMon.z };
    }
  }
  const prefX = jDir ? jDir[0] : Math.sin(h.yaw);
  const prefZ = jDir ? jDir[1] : Math.cos(h.yaw);
  let best = null, bestScore = 1e9;
  if (G.mons) {
    for (const m of G.mons) {
      if (!m || m.dead || m.hp <= 0 || (m.dying || 0) > 0) continue;
      if (fogLiveAt(m.x, m.z) < 0.14 && !m.aggro) continue;
      const dx = m.x - h.x, dz = m.z - h.z;
      const d = Math.hypot(dx, dz);
      if (d > maxR) continue;
      const dot = d > 0.05 ? (dx * prefX + dz * prefZ) / d : 1;
      const score = d - dot * 2.2 - (m.def && m.def.boss ? 0.6 : 0);
      if (score < bestScore) { bestScore = score; best = m; }
    }
  }
  if (best) return { x: best.x, z: best.z };
  if (jDir) return { x: h.x + jDir[0] * 5, z: h.z + jDir[1] * 5 };
  return { x: h.x + Math.sin(h.yaw) * 4, z: h.z + Math.cos(h.yaw) * 4 };
}

export function getSkillAim(skillId) {
  return getCombatAim(skillId || 'skill');
}

export function castSlotWithFeedback(slotIdx) {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play') return;
  const sl = h.skillSlots && h.skillSlots[slotIdx];
  if (!sl) {
    addFloater(h.x, h.y + 1.5, h.z, '未学习技能 (升级解锁)', '#9a8f7a', 0.95);
    return;
  }
  const sk = SKILLS[sl.id];
  if (sk) {
    if (sk.type === 'spell' && (!h.skillCharges || (h.skillCharges[slotIdx] || 0) <= 0)) pulseManaDeny();
    else if ((sk.stamina || 0) > 0 && h.stamina < sk.stamina) pulseManaDeny();
  }
  const aim = getSkillAim(sk ? sk.id : 'skill');
  castSkillSlot(slotIdx, aim.x, aim.z);
}

export const INTERACT_RANGE = {
  rift: 3.8,
  forge: 3.8,
  station: 3.4,
  container: 3.0,
  corpse: 3.0,
  shrine: 3.0,
  loot: 4.6,
  chest: 2.8,
};

// 离英雄最近、可以按 E 的裂隙：出生点的门，或者局内的撤离点。
export function nearRift(h, r = INTERACT_RANGE.rift) {
  let best = null, bd = r;
  if (G.portal) {
    const d = Math.hypot(h.x - G.portal.x, h.z - G.portal.z);
    if (d < bd) { bd = d; best = { kind: 'portal' }; }
  }
  for (let i = 0; i < G.exits.length; i++) {
    const e = G.exits[i];
    if (!e || !e.alive) continue;
    const d = Math.hypot(h.x - e.x, h.z - e.z);
    if (d < bd) { bd = d; best = { kind: 'exit', idx: i }; }
  }
  return best;
}

// 离英雄最近的功能点（仓库、悬赏板、升级台）。
export function nearStation(h, r = INTERACT_RANGE.station) {
  let best = null, bd = r;
  for (const s of G.stations) {
    if (!s || !s.alive) continue;
    const d = Math.hypot(h.x - s.x, h.z - s.z);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

function nearestShrine(h, range = INTERACT_RANGE.shrine) {
  if (!G.shrines) return null;
  let best = null, bd = range;
  for (const s of G.shrines) {
    if (!s || s.used) continue;
    const d = Math.hypot(h.x - s.x, h.z - s.z);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

function canFitGroundItem(h, it) {
  if (!h || !it) return true;
  if (it.slot === 'consumable' && CONSUMABLES[it.cid]) {
    const cap = consumableStackCap(h, it.cid);
    if (Array.isArray(h.bag) && h.bag.some(b => b && b.slot === 'consumable' && b.cid === it.cid && (b.qty || 1) < cap)) {
      return true;
    }
  }
  const [bw, bh] = itemBaseSize(it);
  return bagUsedCells(h.bag || []) + bw * bh <= BAG_CAP;
}

function groundLootPrio(d) {
  if (!d || !d.item) return 0;
  const it = d.item;
  if (it.questItem) return 7;
  if (it.slot === 'junk' && it.junk === RIFT_KEY.id) return 6;
  if (it.rarity === 'legendary') return 5;
  if (it.rarity === 'set') return 4;
  if (it.rarity === 'rare') return 3;
  if (it.slot === 'skillbook') return 2.5;
  if (it.slot === 'consumable') return 2;
  if (it.rarity === 'magic') return 1;
  return 0;
}

function nearestGroundLootIdx(h, range = INTERACT_RANGE.loot) {
  if (!G.loot || !G.loot.length) return -1;
  let bestIdx = -1, bestRank = Infinity;
  for (let i = 0; i < G.loot.length; i++) {
    const drop = G.loot[i];
    if (!drop) continue;
    const d = Math.hypot(h.x - drop.x, h.z - drop.z);
    if (d >= range) continue;
    const fitPenalty = canFitGroundItem(h, drop.item) ? 0 : 100;
    const rank = fitPenalty - groundLootPrio(drop) * 1.2 + d * 0.35;
    if (rank < bestRank) { bestRank = rank; bestIdx = i; }
  }
  return bestIdx;
}

function nearestChest(h, range = INTERACT_RANGE.chest) {
  if (!G.chests) return null;
  let best = null, bd = range;
  for (const c of G.chests) {
    if (!c || c.broken) continue;
    const d = Math.hypot(h.x - c.x, h.z - c.z);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

const STATION_ICONS = { campDepot: 'bag', campBoard: 'banner', campAltar: 'shrine' };
const STATION_SHORT = { campDepot: '仓库', campBoard: '悬赏', campAltar: '升级' };

// 在一件东西上右键：在鼠标处弹出它能做的操作。触屏没有右键，用详情区里的按钮。
export function openItemMenu(target) {
  if (isTouchHud() || !target) return false;
  U.itemMenu = Object.assign({}, target, { x: U.mx, y: U.my });
  U.invConfirm = null;
  U.invMove = null;
  return true;
}

export function closeItemMenu() {
  U.itemMenu = null;
}

export function isInteractTargetValid(tgt) {
  if (!tgt || !tgt.obj) return false;
  const o = tgt.obj;
  if (tgt.kind === 'rift') return G.portal === o || (Array.isArray(G.exits) && G.exits.includes(o) && o.alive !== false);
  if (tgt.kind === 'forge') return G.forge === o;
  if (tgt.kind === 'station') return G.scene === 'camp' && !!o.alive;
  if (G.scene !== 'raid') return false;
  if (tgt.kind === 'container') return !o.opened || hasLootLeft(o);
  if (tgt.kind === 'corpse') return !o.looted || hasLootLeft(o);
  if (tgt.kind === 'shrine') return !o.used;
  if (tgt.kind === 'chest') return !o.broken;
  if (tgt.kind === 'loot') return Array.isArray(G.loot) && G.loot.includes(o);
  return false;
}

export function executeInteractTarget(tgt) {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play' || !tgt || !tgt.obj) return false;
  if (G.extracting > 0) return false;
  const o = tgt.obj;
  if (tgt.kind === 'rift') {
    U.riftSel = tgt.riftTarget || { kind: 'portal' };
    U.invOpen = false; U.invConfirm = null; U.invMove = null;
    U.forgeOpen = false; U.worldMapOpen = false;
    U.campTab = null; U.campConfirm = null; U.campMissingSlots = null;
    U._listScroll = null; U.lootTarget = null; U.lootSel = null; U.lootScroll = 0; U.itemMenu = null;
    BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.5 });
    return true;
  }
  if (tgt.kind === 'forge') {
    if (G.scene === 'raid') {
      addFloater(h.x, h.y + 1.7, h.z, '铁砧只能在营地使用', '#cbb892', 1.0);
      return true;
    }
    U.forgeOpen = !U.forgeOpen;
    if (U.forgeOpen) {
      U.invOpen = false; U.invConfirm = null; U.invMove = null;
      U.worldMapOpen = false; U.campTab = null; U.campConfirm = null; U.campMissingSlots = null;
      U._listScroll = null; U.riftSel = null; U.lootTarget = null; U.lootSel = null; U.lootScroll = 0; U.itemMenu = null;
    }
    return true;
  }
  if (tgt.kind === 'station') {
    if (G.scene !== 'camp') return false;
    U.campTab = CAMP_STATIONS[o.kind].tab;
    U.campSel = null; U.campScroll = 0; U.campConfirm = null; U.campMissingSlots = null;
    U._listScroll = null; U.invOpen = false; U.invConfirm = null; U.invMove = null;
    U.forgeOpen = false; U.worldMapOpen = false; U.riftSel = null;
    U.lootTarget = null; U.lootSel = null; U.lootScroll = 0; U.itemMenu = null;
    BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.5 });
    return true;
  }
  if (G.scene !== 'raid') return false;
  if (tgt.kind === 'container') return beginOpenContainer(o);
  if (tgt.kind === 'corpse') return beginLootCorpse(o);
  if (tgt.kind === 'shrine') { activateShrine(o); return true; }
  if (tgt.kind === 'loot') {
    const idx = Array.isArray(G.loot) ? G.loot.indexOf(o) : -1;
    if (idx >= 0) return pickupGroundLoot(idx);
    return false;
  }
  if (tgt.kind === 'chest') {
    breakChestsAround(o.x, o.z, 1.4);
    return true;
  }
  return false;
}

export function requestInteractTarget(tgt) {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play' || !isInteractTargetValid(tgt)) return false;
  const tx = tgt.obj.x !== undefined ? tgt.obj.x : tgt.x;
  const tz = tgt.obj.z !== undefined ? tgt.obj.z : tgt.z;
  const range = tgt.range || 2.8;
  if (Math.hypot(h.x - tx, h.z - tz) < range) {
    U.pendingInteract = null;
    h.moveTarget = null;
    h.targetMon = null;
    return executeInteractTarget(tgt);
  }
  U.pendingInteract = {
    kind: tgt.kind,
    obj: tgt.obj,
    x: tx,
    z: tz,
    range,
    riftTarget: tgt.riftTarget || null,
  };
  h.targetMon = null;
  h.lmbMode = null;
  h.moveTarget = { x: tx, z: tz };
  h.stuckT = 0;
  return true;
}

export function tickPendingInteract() {
  const tgt = U.pendingInteract;
  if (!tgt) return;
  const h = G.hero;
  if (
    G.phase !== 'play' || G.paused || hasOpenModal() || !h || h.dead
    || G.extracting > 0 || (G.channel && G.channel.kind !== 'potion')
    || !isInteractTargetValid(tgt)
  ) {
    U.pendingInteract = null;
    return;
  }
  const tx = tgt.obj.x !== undefined ? tgt.obj.x : tgt.x;
  const tz = tgt.obj.z !== undefined ? tgt.obj.z : tgt.z;
  tgt.x = tx;
  tgt.z = tz;
  if (Math.hypot(h.x - tx, h.z - tz) < tgt.range) {
    U.pendingInteract = null;
    h.moveTarget = null;
    executeInteractTarget(tgt);
    return;
  }
  if (!h.moveTarget) {
    U.pendingInteract = null;
  }
}

export function pickInteractableAt(wx, wz, gx, gy) {
  const inRaid = G.scene === 'raid';
  let best = null;
  let bestScore = Infinity;
  const check = (kind, obj, x, y, z, range, worldR, riftTarget = null) => {
    const p = proj(x, (y || 0) + 0.65, z);
    const sd = (p && p.on) ? Math.hypot(gx - p.x, gy - p.y) : 1e9;
    const wd = Math.hypot(wx - x, wz - z);
    if (sd > 30 && wd > worldR) return;
    const score = sd <= 30 ? (sd / 30) : (1 + wd / Math.max(0.5, worldR));
    if (score < bestScore) {
      bestScore = score;
      best = { kind, obj, x, z, range, riftTarget };
    }
  };

  if (G.portal) {
    check('rift', G.portal, G.portal.x, G.portal.y, G.portal.z, INTERACT_RANGE.rift, 2.2, { kind: 'portal' });
  }
  if (inRaid) {
    for (let i = 0; i < (G.exits || []).length; i++) {
      const e = G.exits[i];
      if (!e || !e.alive) continue;
      if (fogExpAt(e.x, e.z) <= 0.14 && !(e.kind === 'seal' && e.active)) continue;
      check('rift', e, e.x, e.y, e.z, INTERACT_RANGE.rift, 2.2, { kind: 'exit', idx: i });
    }
    for (const c of G.containers || []) {
      if (!c || (c.opened && !hasLootLeft(c))) continue;
      const vis = c.opened ? fogExpAt(c.x, c.z) : Math.max(fogLiveAt(c.x, c.z), fogExpAt(c.x, c.z) * 0.5);
      if (vis < 0.14) continue;
      check('container', c, c.x, c.y, c.z, INTERACT_RANGE.container, 1.5);
    }
    for (const cp of G.corpses || []) {
      if (!cp || (cp.looted && !hasLootLeft(cp))) continue;
      if (cp.role !== 'playerCorpse' && fogLiveAt(cp.x, cp.z) < 0.14 && fogExpAt(cp.x, cp.z) < 0.14) continue;
      check('corpse', cp, cp.x, cp.y, cp.z, INTERACT_RANGE.corpse, 1.5);
    }
    for (const sh of G.shrines || []) {
      if (!sh || sh.used || fogExpAt(sh.x, sh.z) <= 0.14) continue;
      check('shrine', sh, sh.x, sh.y, sh.z, INTERACT_RANGE.shrine, 1.5);
    }
    for (const ch of G.chests || []) {
      if (!ch || ch.broken || fogExpAt(ch.x, ch.z) <= 0.14) continue;
      check('chest', ch, ch.x, ch.y, ch.z, INTERACT_RANGE.chest, 1.3);
    }
    for (const d of G.loot || []) {
      if (!d || fogExpAt(d.x, d.z) <= 0.14) continue;
      check('loot', d, d.x, d.y, d.z, INTERACT_RANGE.loot, 1.2);
    }
  } else {
    if (G.forge && fogExpAt(G.forge.x, G.forge.z) > 0.14) {
      check('forge', G.forge, G.forge.x, G.forge.y, G.forge.z, INTERACT_RANGE.forge, 2.0);
    }
    for (const st of G.stations || []) {
      if (!st || !st.alive || fogExpAt(st.x, st.z) <= 0.14) continue;
      check('station', st, st.x, st.y, st.z, INTERACT_RANGE.station, 2.0);
    }
  }
  return best;
}

export function tryInteract() {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play') return false;
  if (G.extracting > 0) return false;
  if (G.channel && G.channel.kind !== 'potion') return !!tryChannelSweetSpot();
  const inRaid = G.scene === 'raid';
  // 裂隙：弹菜单选撤离还是深入
  const rift = nearRift(h, INTERACT_RANGE.rift);
  if (rift) {
    U.riftSel = rift;
    U.invOpen = false;
    U.invConfirm = null;
    U.invMove = null;
    U.forgeOpen = false;
    U.worldMapOpen = false;
    U.campTab = null;
    U.campConfirm = null;
    U.campMissingSlots = null;
    U._listScroll = null;
    U.lootTarget = null;
    U.lootSel = null;
    U.lootScroll = 0;
    U.itemMenu = null;
    BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.5 });
    return true;
  }
  // 半径比建筑门前的使用点（3.5 米）远一点，站在使用点上就能按到
  if (G.forge && Math.hypot(h.x - G.forge.x, h.z - G.forge.z) < INTERACT_RANGE.forge) {
    if (inRaid) {
      addFloater(h.x, h.y + 1.7, h.z, '铁砧只能在营地使用', '#cbb892', 1.0);
      return true;
    }
    U.forgeOpen = !U.forgeOpen;
    if (U.forgeOpen) {
      U.invOpen = false;
      U.invConfirm = null;
      U.invMove = null;
      U.worldMapOpen = false;
      U.campTab = null;
      U.campConfirm = null;
      U.campMissingSlots = null;
      U._listScroll = null;
      U.riftSel = null;
      U.lootTarget = null;
      U.lootSel = null;
      U.lootScroll = 0;
      U.itemMenu = null;
    }
    return true;
  }
  // 营地里：走到功能点跟前，打开它对应的面板；圣坛、宝箱、容器和掉落物都是局内的
  if (!inRaid) {
    const st = nearStation(h, INTERACT_RANGE.station);
    if (!st) return false;
    U.campTab = CAMP_STATIONS[st.kind].tab;
    U.campSel = null;
    U.campScroll = 0;
    U.campConfirm = null;
    U.campMissingSlots = null;
    U._listScroll = null;
    U.invOpen = false;
    U.invConfirm = null;
    U.invMove = null;
    U.forgeOpen = false;
    U.worldMapOpen = false;
    U.riftSel = null;
    U.lootTarget = null;
    U.lootSel = null;
    U.lootScroll = 0;
    U.itemMenu = null;
    BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.5 });
    return true;
  }
  const box = nearestContainer(h, INTERACT_RANGE.container);
  if (box) return beginOpenContainer(box);
  const cp = nearestCorpse(h, INTERACT_RANGE.corpse);
  if (cp) return beginLootCorpse(cp);
  const bestS = nearestShrine(h, INTERACT_RANGE.shrine);
  if (bestS) { activateShrine(bestS); return true; }
  const lootIdx = nearestGroundLootIdx(h, INTERACT_RANGE.loot);
  if (lootIdx >= 0) { pickupGroundLoot(lootIdx); return true; }
  const chest = nearestChest(h, INTERACT_RANGE.chest);
  if (chest) {
    breakChestsAround(h.x, h.z, INTERACT_RANGE.chest);
    return true;
  }
  return false;
}

export function findNearbyInteract() {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play') return null;
  const inRaid = G.scene === 'raid';
  const rift = nearRift(h, INTERACT_RANGE.rift);
  if (rift) {
    const obj = rift.kind === 'exit' ? G.exits[rift.idx] : G.portal;
    if (!inRaid) return { kind: 'rift', label: '[E] 出发门 · 进入裂隙', shortLabel: '出发', icon: 'shrine', color: '#8ff2dc', obj };
    const opt = riftOptions(rift);
    if (opt && opt.isSeal) {
      return {
        kind: 'rift',
        label: opt.sealActive ? '封印祭坛 · 留在 8 米圈内守点' : ('[E] ' + opt.name + ' · 守点撤离 (16s)'),
        shortLabel: opt.sealActive ? '守点中' : '祭坛',
        icon: 'shrine',
        color: '#ffb84d',
        obj,
      };
    }
    const tag = opt && opt.canDeep ? ' · 撤离 / 深入' : (opt && !opt.canExtract ? ' · 需要裂隙钥匙' : ' · 撤离');
    const shortLabel = opt && opt.canDeep ? '裂隙' : (opt && !opt.canExtract ? '需钥匙' : '撤离');
    return { kind: 'rift', label: '[E] ' + (opt ? opt.name : '裂隙') + tag, shortLabel, icon: 'shrine', color: '#6ee7ff', obj };
  }
  if (G.forge && Math.hypot(h.x - G.forge.x, h.z - G.forge.z) < INTERACT_RANGE.forge) {
    return {
      kind: 'forge',
      label: inRaid ? '灰烬铁砧 · 回营地才能用' : '[E] 灰烬铁砧 · 赌博 / 强化',
      shortLabel: '铁砧',
      icon: 'forge',
      color: '#ffae47',
      obj: G.forge,
      disabled: inRaid,
    };
  }
  if (!inRaid) {
    const st = nearStation(h, INTERACT_RANGE.station);
    if (!st) return null;
    const def = CAMP_STATIONS[st.kind];
    return {
      kind: 'station',
      label: '[E] ' + def.name + ' · ' + def.label,
      shortLabel: STATION_SHORT[st.kind] || '交互',
      icon: STATION_ICONS[st.kind] || 'hand',
      color: def.color,
      obj: st,
    };
  }
  const box = nearestContainer(h, INTERACT_RANGE.container);
  if (box) {
    const def = CONTAINERS[box.kind] || CONTAINERS.crate;
    const nm = box.customName || def.name;
    if (box.opened && hasLootLeft(box)) {
      return {
        kind: 'container',
        label: '[E] 查看 ' + nm + ' (余 ' + box.items.length + ' 件)',
        shortLabel: '查看',
        icon: 'bag',
        color: '#d8c59a',
        obj: box,
      };
    }
    return {
      kind: 'container',
      label: '[E] ' + (box.kind === 'safe' ? '破解 ' : '搜刮 ') + nm + ' (' + (def.channel || 1.2) + 's)',
      shortLabel: box.kind === 'safe' ? '破解' : '搜刮',
      icon: box.kind === 'safe' ? 'hand' : 'bag',
      color: box.kind === 'safe' ? '#ff7a48' : '#e6c07a',
      obj: box,
    };
  }
  const cp = nearestCorpse(h, INTERACT_RANGE.corpse);
  if (cp) {
    if (cp.looted && hasLootLeft(cp)) {
      return {
        kind: 'corpse',
        label: '[E] 查看 ' + cp.name + ' (余 ' + cp.items.length + ' 件)',
        shortLabel: '查看',
        icon: 'bag',
        color: '#d8c59a',
        obj: cp,
      };
    }
    return {
      kind: 'corpse',
      label: '[E] 搜刮 ' + cp.name + ' (' + (cp.channel || 1.5) + 's)',
      shortLabel: '搜尸',
      icon: 'bag',
      color: '#f0cf88',
      obj: cp,
    };
  }
  const bestS = nearestShrine(h, INTERACT_RANGE.shrine);
  if (bestS) {
    const st = (SHRINE_TYPES && SHRINE_TYPES[bestS.kind]) || {};
    const sc = st.hex !== undefined ? hexCss(st.hex) : '#7cd4ff';
    return { kind: 'shrine', label: '[E] 激活 ' + (st.name || '远古祭坛'), shortLabel: '激活', icon: 'shrine', color: sc, obj: bestS };
  }
  const lootIdx = nearestGroundLootIdx(h, INTERACT_RANGE.loot);
  if (lootIdx >= 0) {
    const best = G.loot[lootIdx];
    const nm = best.item ? itemDisplayName(best.item) : (best.gold ? best.gold + ' 金币' : '战利品');
    let extra = '';
    if (best.item) {
      const [bw, bh] = itemBaseSize(best.item);
      const val = salvageValue(best.item);
      if (val > 0) extra = ' (' + bw + '×' + bh + ' · ' + val + '金)';
    }
    const rc = best.item && RARITY[best.item.rarity] ? RARITY[best.item.rarity].color : '#e2b84a';
    return { kind: 'loot', label: '[E] 拾取 ' + nm + extra, shortLabel: '拾取', icon: 'hand', color: rc, obj: best };
  }
  const chest = nearestChest(h, INTERACT_RANGE.chest);
  if (chest) {
    return { kind: 'chest', label: '[E] 开启宝箱', shortLabel: '开箱', icon: 'hand', color: '#f4c842', obj: chest };
  }
  return null;
}
