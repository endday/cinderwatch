import { clamp } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { STORAGE, STORAGE_KEYS } from '../core/storage.js';
import { CAM } from '../render/camera.js';
import { fxTimed } from '../render/fx.js';
import { AU } from '../audio/synth.js';
import { G, CAMP } from '../gameplay/state.js';
import { pickMonsterAt } from '../gameplay/combat.js';
import { triggerHeroDodge, useHealthPotion, useTorch, useHotbarSlot } from '../gameplay/skills.js';
import {
  chooseSkillCard, replaceSkillSlot, cancelReplaceSkill,
  selectOrConfirmSkillCard, selectOrConfirmReplaceSlot,
} from '../gameplay/skill-tree.js';
import { RAID_MAP_ORDER, isMapUnlocked } from '../data/maps.js';
import { departRaid, returnToCamp, setStartFloor, selectRaidMap } from '../gameplay/camp.js';
import { swapWeaponSlot } from '../gameplay/inventory.js';
import { beginExtract, useRiftDeep } from '../gameplay/raid.js';
import { takeAllContainerItems } from '../gameplay/containers.js';
import {
  U, JOY_DEAD_R, INV_MOUSE_DRAG_PX, INV_TOUCH_CANCEL_PX, mapClient, safeInsets, joyMaxR, triggerBtnFlash,
  proj, screenToWorld, getAimWorld, getMoveInput, dropTouches, hasOpenModal,
  castSlotWithFeedback, tryInteract, commitInvMoveAt, rotateActiveInvItem,
  toggleInventory, toggleWorldMap, closeLootModal,
  pickInteractableAt, requestInteractTarget, clearPendingInteract,
} from './context.js';
import { findHitAt } from './primitives.js';
import { openCampTab } from './camp.js';
import { closeSettings, settingsSliderDrag } from './settings.js';

// 搜刮弹窗开着时的按键：关闭 / 一键拿取 / 空格闪避 / 喝药。调用方处理完后直接 return。
function handleLootKeys(e) {
  if (e.code === 'Escape' || e.code === 'KeyE' || e.code === 'KeyB' || e.code === 'KeyI' || e.code === 'Tab') {
    e.preventDefault();
    closeLootModal();
    return;
  }
  if (e.code === 'KeyF') {
    e.preventDefault();
    const res = takeAllContainerItems(U.lootTarget.target);
    if (res.left === 0) closeLootModal();
    return;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    closeLootModal();
    const mv = getMoveInput();
    const aim = getAimWorld();
    if (G.hero && !G.hero.dead && G.phase === 'play') {
      triggerHeroDodge(mv[0] || (aim.x - G.hero.x), mv[1] || (aim.z - G.hero.z));
    }
    return;
  }
  if ((e.code === 'KeyR' || e.code === 'Digit4') && G.hero && !G.hero.dead && G.phase === 'play') {
    useHealthPotion();
  }
}

export function handlePrimaryWorldDown(gx, gy, shiftHeld) {
  const h = G.hero;
  if (!h || h.dead) return;
  const aim = screenToWorld(gx, gy, h.y);
  const picked = G.scene === 'raid' ? pickMonsterAt(aim.x, aim.z, gx, gy, proj) : null;
  if (shiftHeld) {
    clearPendingInteract();
    h.lmbMode = 'attack';
    h.targetMon = null;
    h.moveTarget = null;
    U.lmbDown = true;
    return;
  }
  const inter = pickInteractableAt(aim.x, aim.z, gx, gy);
  if (inter && (!picked || G.scene === 'camp')) {
    if (requestInteractTarget(inter)) {
      fxTimed(4, inter.x, (inter.obj.y || 0) + 0.08, inter.z, 1.3, 1.3, 1.8, 1.4, 0.5, 0.55, 0.25, { ground: true });
    }
    return;
  }
  if (G.scene !== 'raid') return;
  // 左键专职攻击/蓄力（指哪打哪，点空地不会误冲脸）；点到怪则自动追进射程攻击
  clearPendingInteract();
  h.lmbMode = 'attack';
  h.targetMon = picked || null;
  h.moveTarget = null;
  U.lmbDown = true;
}

export function handleSecondaryWorldDown(gx, gy) {
  const h = G.hero;
  if (!h || h.dead) return;
  if (U.ctrlMode === 'wasd') {
    U.rmbDown = true;
    castSlotWithFeedback(0);
    return;
  }
  const aim = screenToWorld(gx, gy, h.y);
  clearPendingInteract();
  h.targetMon = null;
  h.moveTarget = { x: aim.x, z: aim.z };
  h.stuckT = 0;
  U.rmbDown = true;
  const gy0 = G.B && G.B.heightAt ? G.B.heightAt(aim.x, aim.z) : h.y;
  fxTimed(4, aim.x, gy0 + 0.08, aim.z, 1.1, 1.1, 0.9, 1.8, 1.5, 0.5, 0.22, { ground: true });
}

export function initInput(resizeFn) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  window.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('mousemove', (e) => {
    const p = mapClient(e.clientX, e.clientY);
    U._isTouch = false;
    U.mx = p[0];
    U.my = p[1];
    U.inside = true;
    if (U._settingsDrag) settingsSliderDrag(U.mx);
    if (U.invOpen && U.invMove && U.invMove.touchId === null) {
      if (e.buttons !== undefined && (e.buttons & 1) === 0) {
        U.invMove = null;
      } else {
        U.invMove.curX = U.mx;
        U.invMove.curY = U.my;
        if (!U.invMove.dragging && Math.hypot(U.mx - U.invMove.startX, U.my - U.invMove.startY) > INV_MOUSE_DRAG_PX) {
          U.invMove.dragging = true;
          U.invConfirm = null;
        }
      }
    }
  });

  document.addEventListener('mouseleave', () => {
    U.inside = false;
    U.lmbDown = false;
    U.rmbDown = false;
    U.invMove = null;
    U._settingsDrag = null;
    if (U._mouseHoldAtk) {
      U._mouseHoldAtk = false;
      U._touchAtkDown = false;
    }
    if (G.hero && G.hero.lmbMode === 'attack') G.hero.lmbMode = null;
  });

  window.addEventListener('mousedown', (e) => {
    if (AU && AU.unlock) AU.unlock();
    const p = mapClient(e.clientX, e.clientY);
    U._isTouch = false;
    U.mx = p[0];
    U.my = p[1];
    U.inside = true;

    const hit = findHitAt(U.mx, U.my, false, e.button);
    if (hit) {
      if (hit.opts && hit.opts.flashId) triggerBtnFlash(hit.opts.flashId);
      if (hit.opts && hit.opts.holdAtk && e.button === 0) {
        U._touchAtkDown = true;
        U._mouseHoldAtk = true;
        if (G.hero) G.hero.lmbMode = 'attack';
      }
      hit.fn(e.button, U.mx, U.my, null);
      return;
    }

    if (hasOpenModal() || G.paused || G.phase !== 'play') {
      return;
    }

    if (e.button === 0) {
      handlePrimaryWorldDown(U.mx, U.my, U.keys.has('ShiftLeft') || U.keys.has('ShiftRight'));
    } else if (e.button === 2) {
      handleSecondaryWorldDown(U.mx, U.my);
    } else if (e.button === 3 || e.button === 4) {
      e.preventDefault();
      castSlotWithFeedback(0);
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) {
      U.lmbDown = false;
      U._settingsDrag = null;
      if (U.invMove && U.invMove.touchId === null) {
        if (U.invOpen && U.invMove.dragging) commitInvMoveAt(U.invMove.curX, U.invMove.curY);
        else U.invMove = null;
      }
      if (U._mouseHoldAtk) {
        U._mouseHoldAtk = false;
        U._touchAtkDown = false;
      }
      if (G.hero) G.hero.lmbMode = null;
    }
    if (e.button === 2) U.rmbDown = false;
  });

  window.addEventListener('touchstart', (e) => {
    if (AU && AU.unlock) AU.unlock();
    U._isTouch = true;
    U.inside = false;
    for (let k = 0; k < e.changedTouches.length; k++) {
      const t = e.changedTouches[k];
      const p = mapClient(t.clientX, t.clientY);
      const gx = p[0], gy = p[1];
      if (
        U._scrollArea && !U._listScroll
        && (U.campTab === 'stash' || U.campTab === 'license' || (U.lootTarget && U._scrollArea.kind === 'loot'))
        && (U._scrollArea.kind === U.campTab || (U.lootTarget && U._scrollArea.kind === 'loot'))
        && gx >= U._scrollArea.x && gx <= U._scrollArea.x + U._scrollArea.w
        && gy >= U._scrollArea.y && gy <= U._scrollArea.y + U._scrollArea.h
      ) {
        U._listScroll = {
          touchId: t.identifier,
          kind: U._scrollArea.kind,
          startY: gy,
          startScroll: U._scrollArea.kind === 'stash' ? U.campScroll : (U._scrollArea.kind === 'loot' ? U.lootScroll : U.licenseScroll),
          step: U._scrollArea.step,
          max: U._scrollArea.max,
          moved: false,
        };
      }
      const h = findHitAt(gx, gy, true);
      if (h) {
        e.preventDefault();
        if (h.opts && h.opts.flashId) triggerBtnFlash(h.opts.flashId);
        if (h.opts && h.opts.holdAtk) {
          U._atkTouchId = t.identifier;
          U._touchAtkDown = true;
          if (G.hero) G.hero.lmbMode = 'attack';
        }
        h.fn(0, gx, gy, t.identifier);
        continue;
      }
      if (hasOpenModal() || G.paused || G.phase !== 'play') {
        e.preventDefault();
        continue;
      }
      if (U._joy.id === null) {
        e.preventDefault();
        U._joy.id = t.identifier;
        U._joy.ox = gx;
        U._joy.oy = gy;
        U._joy.kx = gx;
        U._joy.ky = gy;
        U._joy.nx = 0;
        U._joy.ny = 0;
        U._joy.mag = 0;
        U._joy.moved = false;
        U._joy.downT = G.t;
      }
    }
  }, { passive: false });

  window.addEventListener('touchmove', (e) => {
    if (
      U._joy.id === null
      && U._atkTouchId === null
      && !U._settingsDrag
      && !(U.invMove && U.invMove.touchId !== null)
      && !(U._listScroll && U._listScroll.touchId !== null)
    ) return;
    for (let k = 0; k < e.changedTouches.length; k++) {
      const t = e.changedTouches[k];
      if (U._settingsDrag && t.identifier === U._settingsDrag.touchId) {
        e.preventDefault();
        const p = mapClient(t.clientX, t.clientY);
        settingsSliderDrag(p[0]);
        continue;
      }
      if (U.invMove && t.identifier === U.invMove.touchId) {
        e.preventDefault();
        const p = mapClient(t.clientX, t.clientY);
        const gx = p[0], gy = p[1];
        U.invMove.curX = gx;
        U.invMove.curY = gy;
        if (!U.invMove.dragging && Math.hypot(gx - U.invMove.startX, gy - U.invMove.startY) > INV_TOUCH_CANCEL_PX) {
          U.invMove = null;
        }
        continue;
      }
      if (U._listScroll && t.identifier === U._listScroll.touchId) {
        e.preventDefault();
        const p = mapClient(t.clientX, t.clientY);
        const gy = p[1];
        const dy = gy - U._listScroll.startY;
        if (Math.abs(dy) > 10) U._listScroll.moved = true;
        if (U._listScroll.moved) {
          const next = clamp(
            U._listScroll.startScroll - Math.round(dy / Math.max(1, U._listScroll.step)),
            0,
            U._listScroll.max,
          );
          if (U._listScroll.kind === 'stash') U.campScroll = next;
          else if (U._listScroll.kind === 'loot') U.lootScroll = next;
          else if (U._listScroll.kind === 'license') U.licenseScroll = next;
        }
        continue;
      }
      if (t.identifier === U._atkTouchId) {
        e.preventDefault();
        continue;
      }
      if (t.identifier === U._joy.id) {
        e.preventDefault();
        const p = mapClient(t.clientX, t.clientY);
        const gx = p[0], gy = p[1];
        const j = U._joy;
        let dx = gx - j.ox, dy = gy - j.oy;
        let d = Math.hypot(dx, dy);
        const maxR = joyMaxR();
        if (d > maxR) {
          const sf = safeInsets();
          const minX = sf[0] + 28, maxX = Math.max(minX, U.W - sf[2] - 28);
          const minY = sf[1] + 28, maxY = Math.max(minY, U.H - sf[3] - 28);
          j.ox = clamp(gx - (dx / d) * maxR, minX, maxX);
          j.oy = clamp(gy - (dy / d) * maxR, minY, maxY);
          dx = gx - j.ox;
          dy = gy - j.oy;
          d = Math.hypot(dx, dy);
        }
        if (d <= JOY_DEAD_R) {
          j.nx = 0;
          j.ny = 0;
          j.mag = 0;
          j.kx = gx;
          j.ky = gy;
        } else {
          j.moved = true;
          j.usedOnce = true;
          j.hintT = 0;
          const cDist = Math.min(d, maxR);
          j.nx = dx / d;
          j.ny = dy / d;
          const tNorm = clamp((cDist - JOY_DEAD_R) / Math.max(1, maxR - JOY_DEAD_R), 0, 1);
          j.mag = 0.32 + 0.68 * tNorm;
          j.kx = j.ox + j.nx * cDist;
          j.ky = j.oy + j.ny * cDist;
        }
      }
    }
  }, { passive: false });

  const endTouch = (e) => {
    for (let k = 0; k < e.changedTouches.length; k++) {
      const t = e.changedTouches[k];
      if (U._settingsDrag && t.identifier === U._settingsDrag.touchId) {
        U._settingsDrag = null;
      }
      if (U.invMove && t.identifier === U.invMove.touchId) {
        if (e.type === 'touchend' && U.invOpen && U.invMove.dragging) {
          const p = mapClient(t.clientX, t.clientY);
          commitInvMoveAt(p[0], p[1]);
        } else {
          U.invMove = null;
        }
      }
      if (U._listScroll && t.identifier === U._listScroll.touchId) {
        U._listScroll = null;
      }
      if (t.identifier === U._atkTouchId) {
        U._atkTouchId = null;
        U._touchAtkDown = false;
        if (!U.lmbDown && G.hero && G.hero.lmbMode === 'attack') G.hero.lmbMode = null;
      }
      if (t.identifier === U._joy.id) {
        const j = U._joy;
        if (e.type === 'touchend' && !j.moved && (G.t - j.downT) < 0.24 && G.phase === 'play' && G.hero && !G.hero.dead && !G.paused && !hasOpenModal()) {
          const p = mapClient(t.clientX, t.clientY);
          const aim = screenToWorld(p[0], p[1], G.hero.y);
          const picked = pickMonsterAt(aim.x, aim.z, p[0], p[1], proj);
          if (picked) {
            G.hero.targetMon = picked;
            G.hero.moveTarget = null;
          }
        }
        j.id = null;
        j.nx = 0;
        j.ny = 0;
        j.mag = 0;
        j.moved = false;
      }
    }
  };
  window.addEventListener('touchend', endTouch, { passive: true });
  window.addEventListener('touchcancel', endTouch, { passive: true });

  window.addEventListener('wheel', (e) => {
    if (U.campTab === 'stash') { U.campScroll += Math.sign(e.deltaY); return; }
    if (U.campTab === 'license') { U.licenseScroll += Math.sign(e.deltaY); return; }
    if (U.lootTarget) { U.lootScroll = Math.max(0, (U.lootScroll || 0) + Math.sign(e.deltaY)); return; }
    if (hasOpenModal()) return;
    CAM.targetZoom = clamp((CAM.targetZoom || 1.52) - Math.sign(e.deltaY) * 0.14, 0.95, 2.35);
  }, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (AU && AU.unlock) AU.unlock();
    U.keys.add(e.code);

    // 设置面板开着：只有 Esc 有用（关闭面板），其余按键先不响应
    if (U.settingsOpen) {
      if (e.code === 'Escape') {
        e.preventDefault();
        closeSettings();
      }
      return;
    }

    if (G.hero && G.hero.skillChoice) {
      const ch = G.hero.skillChoice;
      const rc = ch.replaceCard;
      if (e.code === 'Digit1' || e.code === 'Numpad1') { rc ? selectOrConfirmReplaceSlot(0) : selectOrConfirmSkillCard(0); return; }
      if (e.code === 'Digit2' || e.code === 'Numpad2') { rc ? selectOrConfirmReplaceSlot(1) : selectOrConfirmSkillCard(1); return; }
      if (e.code === 'Digit3' || e.code === 'Numpad3') { rc ? selectOrConfirmReplaceSlot(2) : selectOrConfirmSkillCard(2); return; }
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (rc && ch.replaceIdx >= 0) replaceSkillSlot(ch.replaceIdx);
        else if (!rc && ch.selectedIdx >= 0) chooseSkillCard(ch.selectedIdx);
        return;
      }
      if (U.lootTarget) { handleLootKeys(e); return; }

    if (e.code === 'Escape') {
        if (rc) cancelReplaceSkill();
        else if (ch.selectedIdx >= 0) {
          ch.selectedIdx = -1;
          BUS.emit('sfx', { name: 'uiClick', x: G.hero.x, z: G.hero.z, gain: 0.4 });
        }
        return;
      }
      return;
    }

    // 右键菜单开着：Esc 关菜单，其它的键先不响应
    if (U.itemMenu) {
      if (e.code === 'Escape') U.itemMenu = null;
      return;
    }

    // 一局结束：回基地
    if (G.phase === 'over') {
      if (e.code === 'KeyR' || e.code === 'Space' || e.code === 'Enter') returnToCamp();
      return;
    }

    // 站在裂隙旁的选择：撤离还是深入（营地里是出发）
    if (U.riftSel) {
      const t = U.riftSel;
      // 出发面板里：左右方向键切换已解锁战区
      if (G.scene === 'camp' && (e.code === 'ArrowLeft' || e.code === 'BracketLeft' || e.code === 'ArrowRight' || e.code === 'BracketRight')) {
        const unlocked = RAID_MAP_ORDER.filter(id => isMapUnlocked(id, CAMP));
        if (unlocked.length > 1) {
          const curIdx = Math.max(0, unlocked.indexOf(CAMP.selectedMap || unlocked[0]));
          const dir = (e.code === 'ArrowLeft' || e.code === 'BracketLeft') ? -1 : 1;
          selectRaidMap(unlocked[(curIdx + dir + unlocked.length) % unlocked.length]);
        }
        return;
      }
      if (e.code === 'Digit1' || e.code === 'Numpad1') {
        if (G.scene === 'camp') { U.riftSel = null; departRaid(); }
        else if (beginExtract(t)) { U.riftSel = null; }
        return;
      }
      if (e.code === 'Digit2' || e.code === 'Numpad2') {
        if (G.scene === 'raid' && useRiftDeep(t)) { U.riftSel = null; }
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyE') { U.riftSel = null; return; }
      return;
    }

    if (U.lootTarget) { handleLootKeys(e); return; }

    if (e.code === 'Escape') {
      if (U.campTab) { U.campTab = null; U.campConfirm = null; U.campMissingSlots = null; return; }
      if (U.worldMapOpen) { U.worldMapOpen = false; return; }
      if (U.forgeOpen) { U.forgeOpen = false; return; }
      if (U.invOpen) {
        if (U.invMove) { U.invMove = null; return; }
        if (U.invConfirm) { U.invConfirm = null; return; }
        U.invOpen = false;
        return;
      }
    }

    // 背包里按 R 旋转选中/拖拽中的物品（不误触喝药）
    if (e.code === 'KeyR' && U.invOpen && U.invTab === 'gear' && G.scene === 'raid') {
      e.preventDefault();
      rotateActiveInvItem();
      return;
    }

    // 背包键：局内开背包，营地里开仓库
    if (e.code === 'KeyI' || e.code === 'KeyB' || e.code === 'Tab') {
      e.preventDefault();
      if (G.scene === 'camp') openCampTab('stash');
      else toggleInventory();
      return;
    }
    if (G.scene === 'camp' && G.phase === 'play') {
      if (e.code === 'KeyG') {
        U.invOpen = false;
        U.invConfirm = null;
        U.invMove = null;
        U.forgeOpen = false;
        U.worldMapOpen = false;
        U.campTab = null;
        U.campConfirm = null;
        U.campMissingSlots = null;
        U._listScroll = null;
        U.itemMenu = null;
        U.riftSel = { kind: 'portal' };
        return;
      }
      if (e.code === 'KeyU') { openCampTab('upgrade'); return; }
      if (e.code === 'KeyJ') { openCampTab('bounty'); return; }
    }
    if (e.code === 'KeyN') {
      toggleWorldMap();
      return;
    }
    if (e.code === 'KeyP') { G.paused = !G.paused; return; }
    if (e.code === 'KeyM') {
      if (AU && AU.setMuted) {
        AU.setMuted(!AU.muted);
        STORAGE.setBool(STORAGE_KEYS.muted, AU.muted);
      }
      return;
    }

    if (e.code === 'KeyX' && G.phase === 'play' && !G.paused && !U.forgeOpen && !U.worldMapOpen && !U.riftSel && !(G.hero && G.hero.skillChoice)) {
      swapWeaponSlot();
      return;
    }

    if (G.phase !== 'play' || !G.hero || G.hero.dead) return;

    if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      clearPendingInteract();
    }

    if (e.code === 'Digit1' || e.code === 'KeyC') castSlotWithFeedback(0);
    else if (e.code === 'KeyQ' || e.code === 'Digit2') castSlotWithFeedback(1);
    else if (e.code === 'KeyF' || e.code === 'Digit3') castSlotWithFeedback(2);
    else if (e.code === 'Space') {
      e.preventDefault();
      clearPendingInteract();
      const mv = getMoveInput();
      const aim = getAimWorld();
      triggerHeroDodge(mv[0] || (aim.x - G.hero.x), mv[1] || (aim.z - G.hero.z));
    } else if (e.code === 'KeyR' || e.code === 'Digit4') {
      useHealthPotion();
    } else if (e.code === 'KeyT') {
      useTorch();
    } else if (e.code === 'KeyG' && G.scene === 'raid') {
      useHotbarSlot(2);
    } else if (e.code === 'KeyE') {
      clearPendingInteract();
      tryInteract();
    }
  });

  window.addEventListener('keyup', (e) => {
    U.keys.delete(e.code);
  });

  window.addEventListener('blur', dropTouches);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) dropTouches();
  });
  if (resizeFn) window.addEventListener('resize', resizeFn);
}
