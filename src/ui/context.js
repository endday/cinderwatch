import * as THREE from '../core/three.js';
import { clamp, rnd, rr, HASH } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { SKILLS } from '../data/skills.js';
import { RARITY, SHRINE_TYPES } from '../data/items.js';
import { BH } from '../world/constants.js';
import { CAM } from '../render/camera.js';
import { R, clientToGame, resizeRenderer } from '../render/post.js';
import { G } from '../gameplay/state.js';
import { fogLiveAt } from '../gameplay/fog.js';
import { addFloater } from '../gameplay/combat-text.js';
import { breakChestsAround } from '../gameplay/combat.js';
import { castSkillSlot } from '../gameplay/skills.js';
import { equipItem, salvageItem, salvageLowRarity, pickupGroundLoot, itemDisplayName } from '../gameplay/inventory.js';
import { activateShrine } from '../gameplay/loot.js';
import { nearestContainer, beginOpenContainer, nearestCorpse, beginLootCorpse } from '../gameplay/containers.js';
import { riftOptions } from '../gameplay/raid.js';
import { CONTAINERS, CAMP_STATIONS } from '../data/camp.js';

export const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
export const FONT_ZH = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
export const JOY_DEAD_R = 8;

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
  invTab: 'gear',
  invSel: null,
  invConfirm: null,
  hoverMon: null,
  manaDeny: 0,
  hurt: 0,
  keys: new Set(),

  _isTouch: false,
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
  campTab: null,        // 营地里打开的面板：null | 'stash' | 'upgrade'
  campSel: null,        // 仓库面板里选中的东西
  campScroll: 0,        // 仓库列表滚到了第几行
  riftSel: null,        // 站在裂隙旁按 E 后选中的裂隙 { kind, idx }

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

export function mapClient(cx, cy) {
  return clientToGame(cx, cy);
}

export function safeInsets() {
  return (R && R.safeCss) || [0, 0, 0, 0];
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
  if (U.invSel && U.invSel.kind === 'bag') {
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
      const slots = ['weapon', 'shield', 'armor', 'helm'];
      const firstEq = slots.find(s => h.equip && h.equip[s]) || 'weapon';
      U.invSel = { kind: 'equip', slot: firstEq };
    }
  }
  if (U.invConfirm) {
    if (U.invConfirm.action === 'salvageLow') {
      const hasLow = h.bag && h.bag.some(x => x && (x.rarity === 'common' || x.rarity === 'magic'));
      if (!hasLow) U.invConfirm = null;
    } else {
      const idx = U.invConfirm.bagIdx;
      const it = h.bag && h.bag[idx];
      if (!it || it.uid !== U.invConfirm.uid) U.invConfirm = null;
    }
  }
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
  if (action === 'salvageLow') {
    const hasLow = h.bag && h.bag.some(x => x && (x.rarity === 'common' || x.rarity === 'magic'));
    if (!hasLow) {
      BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.45 });
      addFloater(h.x, h.y + 1.7, h.z, '背包中暂无白 / 蓝装', '#a89c86', 0.95);
      U.invConfirm = null;
      return false;
    }
    if (U.invConfirm && U.invConfirm.action === 'salvageLow') {
      salvageLowRarity();
      U.invConfirm = null;
      validateInvState(h);
      return true;
    }
    U.invConfirm = { action: 'salvageLow' };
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
    } else if (action === 'salvage') {
      salvageItem(idx);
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

// 离英雄最近、可以按 E 的裂隙：出生点的门，或者局内的撤离点。
export function nearRift(h) {
  let best = null, bd = 3.8;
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
export function nearStation(h, r = 3.2) {
  let best = null, bd = r;
  for (const s of G.stations) {
    if (!s || !s.alive) continue;
    const d = Math.hypot(h.x - s.x, h.z - s.z);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

// 在一件东西上右键：在鼠标处弹出它能做的操作。触屏没有右键，用详情区里的按钮。
export function openItemMenu(target) {
  if (isTouchHud() || !target) return false;
  U.itemMenu = Object.assign({}, target, { x: U.mx, y: U.my });
  U.invConfirm = null;
  return true;
}

export function closeItemMenu() {
  U.itemMenu = null;
}

export function tryInteract() {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play') return false;
  if (G.extracting > 0) return false;
  const inRaid = G.scene === 'raid';
  // 裂隙：弹菜单选撤离还是深入
  const rift = nearRift(h);
  if (rift) {
    U.riftSel = rift;
    U.invOpen = false;
    U.forgeOpen = false;
    U.worldMapOpen = false;
    BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.5 });
    return true;
  }
  // 半径比建筑门前的使用点（3.5 米）远一点，站在使用点上就能按到
  if (G.forge && Math.hypot(h.x - G.forge.x, h.z - G.forge.z) < 3.8) {
    if (inRaid) {
      addFloater(h.x, h.y + 1.7, h.z, '铁砧只能在营地使用', '#cbb892', 1.0);
      return true;
    }
    U.forgeOpen = !U.forgeOpen;
    if (U.forgeOpen) { U.invOpen = false; U.worldMapOpen = false; U.campTab = null; }
    return true;
  }
  // 营地里：走到功能点跟前，打开它对应的面板；圣坛、宝箱、容器和掉落物都是局内的
  if (!inRaid) {
    const st = nearStation(h);
    if (!st) return false;
    U.campTab = CAMP_STATIONS[st.kind].tab;
    U.campSel = null;
    U.campScroll = 0;
    U.invOpen = false;
    U.forgeOpen = false;
    U.worldMapOpen = false;
    BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.5 });
    return true;
  }
  const box = nearestContainer(h, 2.6);
  if (box) return beginOpenContainer(box);
  const cp = nearestCorpse(h, 2.6);
  if (cp) return beginLootCorpse(cp);
  if (G.shrines) {
    let bestS = null, bestD = 2.8;
    for (const s of G.shrines) {
      if (s.used) continue;
      const d = Math.hypot(h.x - s.x, h.z - s.z);
      if (d < bestD) { bestD = d; bestS = s; }
    }
    if (bestS) { activateShrine(bestS); return true; }
  }
  if (G.loot && G.loot.length) {
    let bestIdx = -1, bestD = 4.6;
    for (let i = 0; i < G.loot.length; i++) {
      const d = Math.hypot(h.x - G.loot[i].x, h.z - G.loot[i].z);
      if (d < bestD) { bestD = d; bestIdx = i; }
    }
    if (bestIdx >= 0) { pickupGroundLoot(bestIdx); return true; }
  }
  if (G.chests) {
    for (const c of G.chests) {
      if (!c.broken && Math.hypot(h.x - c.x, h.z - c.z) < 2.6) {
        breakChestsAround(h.x, h.z, 2.8);
        return true;
      }
    }
  }
  return false;
}

export function findNearbyInteract() {
  const h = G.hero;
  if (!h || h.dead || G.phase !== 'play') return null;
  const inRaid = G.scene === 'raid';
  const rift = nearRift(h);
  if (rift) {
    if (!inRaid) return { kind: 'rift', label: '[E] 出发门 · 进入裂隙', color: '#8ff2dc', obj: G.portal };
    const opt = riftOptions(rift);
    const tag = opt && opt.canDeep ? ' · 撤离 / 深入' : (opt && !opt.canExtract ? ' · 需要裂隙钥匙' : ' · 撤离');
    return { kind: 'rift', label: '[E] ' + (opt ? opt.name : '裂隙') + tag, color: '#6ee7ff', obj: G.portal };
  }
  if (G.forge && Math.hypot(h.x - G.forge.x, h.z - G.forge.z) < 3.8) {
    return { kind: 'forge', label: inRaid ? '灰烬铁砧 · 回营地才能用' : '[E] 灰烬铁砧 · 赌博 / 强化', color: '#ffae47', obj: G.forge };
  }
  if (!inRaid) {
    const st = nearStation(h, 3.4);
    if (!st) return null;
    const def = CAMP_STATIONS[st.kind];
    return { kind: 'station', label: '[E] ' + def.name + ' · ' + def.label, color: def.color, obj: st };
  }
  const box = nearestContainer(h, 3.0);
  if (box) {
    const def = CONTAINERS[box.kind] || CONTAINERS.crate;
    return { kind: 'container', label: '[E] ' + (box.kind === 'safe' ? '破解 ' : '搜刮 ') + (box.customName || def.name) + ' (' + (def.channel || 1.2) + 's)', color: box.kind === 'safe' ? '#ff7a48' : '#e6c07a', obj: box };
  }
  const cp = nearestCorpse(h, 3.0);
  if (cp) return { kind: 'corpse', label: '[E] 搜刮 ' + cp.name + ' (' + (cp.channel || 1.5) + 's)', color: '#f0cf88', obj: cp };
  if (G.shrines) {
    for (const s of G.shrines) {
      if (!s.used && Math.hypot(h.x - s.x, h.z - s.z) < 3.0) {
        const st = (SHRINE_TYPES && SHRINE_TYPES[s.kind]) || {};
        const sc = st.hex !== undefined ? hexCss(st.hex) : '#7cd4ff';
        return { kind: 'shrine', label: '[E] 激活 ' + (st.name || '远古祭坛'), color: sc, obj: s };
      }
    }
  }
  if (G.loot && G.loot.length) {
    let best = null, bd = 3.8;
    for (let i = 0; i < G.loot.length; i++) {
      const d = Math.hypot(h.x - G.loot[i].x, h.z - G.loot[i].z);
      if (d < bd) { bd = d; best = G.loot[i]; }
    }
    if (best) {
      const nm = best.item ? itemDisplayName(best.item) : (best.gold ? best.gold + ' 金币' : '战利品');
      const rc = best.item && RARITY[best.item.rarity] ? RARITY[best.item.rarity].color : '#e2b84a';
      return { kind: 'loot', label: '[E] 拾取 ' + nm, color: rc, obj: best };
    }
  }
  return null;
}
