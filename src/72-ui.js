// Diablo Gothic Pixel-Art HUD, Fog-of-War Minimap, Skill Altar, Ash Forge & Inventory
const UI = (function () {
  const BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];

  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
  const FONT_ZH = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';

  const U = {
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
    hoverLootIdx: -1,
    manaDeny: 0,
    hurt: 0,
    keys: new Set(),

    _isTouch: false,
    autoAtk: true,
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

  function mapClient(cx, cy) {
    return typeof clientToGame === 'function' ? clientToGame(cx, cy) : [cx, cy];
  }

  function safeInsets() {
    return (typeof R !== 'undefined' && R && R.safeCss) || [0, 0, 0, 0];
  }

  function isCompact() {
    return U.W < 820 || U.H < 480;
  }

  const JOY_DEAD_R = 8;

  function joyMaxR() {
    return isCompact() ? 50 : 60;
  }

  function isTouchHud() {
    return !!((typeof R !== 'undefined' && R && (R.isMobile || R.rot !== 0)) || U._isTouch || (typeof HASH !== 'undefined' && HASH.joy === '1'));
  }

  function triggerBtnFlash(id) {
    if (id) U._btnFlash[id] = 1;
  }

  function clearActiveTouchControls() {
    U._joy.id = null;
    U._joy.nx = 0;
    U._joy.ny = 0;
    U._joy.mag = 0;
    U._joy.moved = false;
    U._atkTouchId = null;
    U._touchAtkDown = false;
  }

  function toggleFullscreen() {
    try {
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        if (document.exitFullscreen) document.exitFullscreen();
      } else if (typeof document !== 'undefined' && document.documentElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen();
      }
    } catch (e) {}
  }

  function toggleMobileLandscape() {
    if (typeof R !== 'undefined' && R && R.rot === 0) {
      let triedFs = false;
      try {
        const el = typeof document !== 'undefined' ? document.documentElement : null;
        if (typeof document !== 'undefined' && !document.fullscreenElement && el && el.requestFullscreen) {
          triedFs = true;
          Promise.resolve(el.requestFullscreen()).then(() => {
            try { if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) {}
          }).catch(() => {
            R.rotDir = -(R.rotDir || 1);
            if (typeof resizeRenderer === 'function') resizeRenderer();
          });
          return;
        }
        if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.lock) {
          triedFs = true;
          Promise.resolve(screen.orientation.lock('landscape')).catch(() => {});
          return;
        }
      } catch (e) {}
      if (triedFs) return;
    }
    if (typeof R !== 'undefined' && R) {
      R.rotDir = -(R.rotDir || 1);
      if (typeof HASH !== 'undefined') HASH.rotate = String(R.rotDir);
      if (typeof resizeRenderer === 'function') resizeRenderer();
      banner('已切换横屏方向', 1.5, false);
    }
  }

  function hexCss(h) {
    return '#' + (h >>> 0).toString(16).padStart(6, '0');
  }

  // ---------------- Coordinate Projection ----------------
  function proj(wx, wy, wz) {
    if (!R || !R.cam) return null;
    U._projVec.set(wx, wy, wz).project(R.cam);
    if (U._projVec.z > 1) return null;
    const x = (U._projVec.x * 0.5 + 0.5) * U.W;
    const y = (-U._projVec.y * 0.5 + 0.5) * U.H;
    return { x, y, on: x >= -80 && x <= U.W + 80 && y >= -80 && y <= U.H + 80 };
  }

  function screenToWorld(sx, sy, targetY) {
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

  function getAimWorld() {
    if (!U.inside && G.hero) {
      return { x: G.hero.x + Math.sin(G.hero.yaw) * 4, z: G.hero.z + Math.cos(G.hero.yaw) * 4 };
    }
    return screenToWorld(U.mx, U.my, G.hero ? G.hero.y : 0.4);
  }

  function getMoveInput() {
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

  function banner(title, durOrSub, dangerOrAccent) {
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

  function coinFrom(wx, wy, wz, n) {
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

  function dropTouches() {
    U.lmbDown = false;
    U.rmbDown = false;
    clearActiveTouchControls();
    U.keys.clear();
    if (G.hero) G.hero.lmbMode = null;
  }

  function keepAwake() {}

  function pulseManaDeny() {
    U.manaDeny = 0.45;
  }

  function validateInvState(h) {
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

  function selectInvBag(idx) {
    const h = G.hero;
    if (!h || !h.bag || !h.bag[idx]) return false;
    U.invTab = 'gear';
    const it = h.bag[idx];
    if (!U.invSel || U.invSel.kind !== 'bag' || U.invSel.uid !== it.uid) {
      U.invConfirm = null;
    }
    U.invSel = { kind: 'bag', idx, uid: it.uid };
    sfx('uiClick', h.x, h.z, 0.45);
    return true;
  }

  function selectInvEquip(slot) {
    const h = G.hero;
    if (!h) return false;
    U.invTab = 'gear';
    U.invConfirm = null;
    U.invSel = { kind: 'equip', slot };
    sfx('uiClick', h.x, h.z, 0.45);
    return true;
  }

  function confirmOrArmInvAction(action, explicitIdx) {
    const h = G.hero;
    if (!h) return false;
    validateInvState(h);
    if (action === 'salvageLow') {
      const hasLow = h.bag && h.bag.some(x => x && (x.rarity === 'common' || x.rarity === 'magic'));
      if (!hasLow) {
        sfx('uiDeny', h.x, h.z, 0.45);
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
      sfx('uiClick', h.x, h.z, 0.55);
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
    sfx('uiClick', h.x, h.z, 0.55);
    return false;
  }

  // ---------------- Skill & Interact Helpers ----------------
  function getJoyWorldDir() {
    if (U._joy.id === null || U._joy.mag <= 0.15) return null;
    const rt = U._joy.nx;
    const fw = -U._joy.ny;
    const sy = Math.sin(CAM.yaw), cy = Math.cos(CAM.yaw);
    const wx = -sy * fw + cy * rt;
    const wz = -cy * fw - sy * rt;
    const len = Math.hypot(wx, wz) || 1;
    return [wx / len, wz / len];
  }

  function getCombatAim(kind) {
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
        if (typeof fogLiveAt === 'function' && fogLiveAt(m.x, m.z) < 0.14 && !m.aggro) continue;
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

  function getSkillAim(skillId) {
    return getCombatAim(skillId || 'skill');
  }

  function castSlotWithFeedback(slotIdx) {
    const h = G.hero;
    if (!h || h.dead || G.phase !== 'play') return;
    const sl = h.skillSlots && h.skillSlots[slotIdx];
    if (!sl) {
      addFloater(h.x, h.y + 1.5, h.z, '未学习技能 (升级解锁)', '#9a8f7a', 0.95);
      return;
    }
    const sk = SKILLS[sl.id];
    if (sk && h.mana < sk.mana) {
      pulseManaDeny();
    }
    const aim = getSkillAim(sk ? sk.id : 'skill');
    castSkillSlot(slotIdx, aim.x, aim.z);
  }

  function tryInteract() {
    const h = G.hero;
    if (!h || h.dead || G.phase !== 'play') return false;
    // 1. Rift Portal
    if (G.portal && Math.hypot(h.x - G.portal.x, h.z - G.portal.z) < 3.8) {
      enterRiftPortal();
      return true;
    }
    // 2. Ash Forge
    if (G.forge && Math.hypot(h.x - G.forge.x, h.z - G.forge.z) < 3.2) {
      U.forgeOpen = !U.forgeOpen;
      if (U.forgeOpen) { U.invOpen = false; U.worldMapOpen = false; }
      return true;
    }
    // 3. Ancient Shrine
    if (G.shrines) {
      let bestS = null, bestD = 2.8;
      for (const s of G.shrines) {
        if (s.used) continue;
        const d = Math.hypot(h.x - s.x, h.z - s.z);
        if (d < bestD) { bestD = d; bestS = s; }
      }
      if (bestS) {
        activateShrine(bestS);
        return true;
      }
    }
    // 4. Ground Loot
    if (G.loot && G.loot.length) {
      let bestIdx = -1, bestD = 4.6;
      for (let i = 0; i < G.loot.length; i++) {
        const d = Math.hypot(h.x - G.loot[i].x, h.z - G.loot[i].z);
        if (d < bestD) { bestD = d; bestIdx = i; }
      }
      if (bestIdx >= 0) {
        pickupGroundLoot(bestIdx);
        return true;
      }
    }
    // 5. Nearby unbroken Chest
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

  function findNearbyInteract() {
    const h = G.hero;
    if (!h || h.dead || G.phase !== 'play') return null;
    if (G.portal && Math.hypot(h.x - G.portal.x, h.z - G.portal.z) < 4.2) {
      return { kind: 'portal', label: '[E] 进入下一层裂隙', color: '#6ae0ff', obj: G.portal };
    }
    if (G.forge && Math.hypot(h.x - G.forge.x, h.z - G.forge.z) < 3.4) {
      return { kind: 'forge', label: '[E] 灰烬铁砧 · 赌博 / 强化', color: '#ffae47', obj: G.forge };
    }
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

  // ---------------- Gothic Drawing Primitives ----------------
  function addHit(x, y, w, h, fn, tip, opts) {
    U._hits.push({ x, y, w, h, fn, tip: tip || null, opts: opts || null });
  }

  function hitContains(h, gx, gy, touchPad) {
    if (h.opts && h.opts.shape === 'circle') {
      const pad = touchPad ? (h.opts.pad !== undefined ? h.opts.pad : 6) : 2;
      return Math.hypot(gx - h.opts.cx, gy - h.opts.cy) <= h.opts.r + pad;
    }
    const rp = touchPad && h.opts && h.opts.pad ? h.opts.pad : 0;
    return gx >= h.x - rp && gx <= h.x + h.w + rp && gy >= h.y - rp && gy <= h.y + h.h + rp;
  }

  function findHitAt(gx, gy, isTouch) {
    let bestCombat = null, bestCombatDist = 1e9;
    for (let i = U._hits.length - 1; i >= 0; i--) {
      const h = U._hits[i];
      if (h.opts && h.opts.combatCircle) {
        const pad = isTouch ? (h.opts.pad !== undefined ? h.opts.pad : 8) : 2;
        const d = Math.hypot(gx - h.opts.cx, gy - h.opts.cy);
        if (d <= h.opts.r + pad && d < bestCombatDist) {
          bestCombatDist = d;
          bestCombat = h;
        }
      } else if (hitContains(h, gx, gy, isTouch)) {
        return bestCombat || h;
      }
    }
    return bestCombat;
  }

  function isHover(x, y, w, h) {
    return U.inside && U.mx >= x && U.mx <= x + w && U.my >= y && U.my <= y + h;
  }

  function isAsciiOnly(str) {
    for (let i = 0; i < str.length; i++) {
      if (str.charCodeAt(i) > 126) return false;
    }
    return true;
  }

  function textC(ctx, str, x, y, size, color, align, weight) {
    const s = String(str == null ? '' : str);
    if (!s) return;
    ctx.save();
    ctx.font = (weight || '600') + ' ' + size + 'px ' + FONT_ZH;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#050407';
    ctx.fillText(s, Math.round(x) + 1, Math.round(y) + 1);
    ctx.fillStyle = color || '#e3d5ba';
    ctx.fillText(s, Math.round(x), Math.round(y));
    ctx.restore();
  }

  function pxText(ctx, str, x, y, s, color, align) {
    const txt = String(str == null ? '' : str);
    if (!txt) return;
    if (isAsciiOnly(txt) && typeof PX !== 'undefined') {
      PX.text(ctx, txt, Math.round(x), Math.round(y), s || 1, color || '#e3d5ba', {
        align: align || 'left',
        outline: '#060508',
      });
    } else {
      textC(ctx, txt, x, y + (s || 1) * 3.5, (s || 1) * 9, color, align);
    }
  }

  function drawPxIcon(ctx, name, cx, cy, s, alpha) {
    if (!name || typeof PX === 'undefined' || !PX.icons || PX.icons.indexOf(name) < 0) return;
    const sz = PX.iconSize ? PX.iconSize(name) : [12, 12];
    const sc = Math.max(1, Math.round(s || 1));
    const x = Math.round(cx - (sz[0] || 12) * sc * 0.5);
    const y = Math.round(cy - (sz[1] || 12) * sc * 0.5);
    PX.icon(ctx, name, x, y, sc, alpha === undefined ? 1 : alpha);
  }

  function drawGothicPanel(ctx, x, y, w, h, opts) {
    const o = opts || {};
    const px = Math.round(x), py = Math.round(y), pw = Math.round(w), ph = Math.round(h);
    ctx.save();
    const bg = ctx.createLinearGradient(px, py, px, py + ph);
    bg.addColorStop(0, o.topBg || 'rgba(22, 18, 25, 0.95)');
    bg.addColorStop(1, o.botBg || 'rgba(10, 9, 13, 0.96)');
    ctx.fillStyle = bg;
    ctx.fillRect(px, py, pw, ph);

    ctx.strokeStyle = '#050406';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);

    ctx.strokeStyle = o.border || (o.glow ? '#c7933e' : '#6e522b');
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 1.5, py + 1.5, pw - 3, ph - 3);

    ctx.strokeStyle = 'rgba(255,220,150,0.08)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 3, py + 3, pw - 6, ph - 6);

    const cs = o.cornerSize || 6;
    const cc = o.corner || '#b8893c';
    ctx.fillStyle = cc;
    ctx.fillRect(px, py, cs, 2); ctx.fillRect(px, py, 2, cs);
    ctx.fillRect(px + pw - cs, py, cs, 2); ctx.fillRect(px + pw - 2, py, 2, cs);
    ctx.fillRect(px, py + ph - 2, cs, 2); ctx.fillRect(px, py + ph - cs, 2, cs);
    ctx.fillRect(px + pw - cs, py + ph - 2, cs, 2); ctx.fillRect(px + pw - 2, py + ph - cs, 2, cs);

    if (!o.noRivets && pw >= 44 && ph >= 44) {
      ctx.fillStyle = '#deb260';
      ctx.fillRect(px + 3, py + 3, 2, 2);
      ctx.fillRect(px + pw - 5, py + 3, 2, 2);
      ctx.fillRect(px + 3, py + ph - 5, 2, 2);
      ctx.fillRect(px + pw - 5, py + ph - 5, 2, 2);
    }
    ctx.restore();
  }

  function drawSocketFrame(ctx, x, y, s, opts) {
    const o = opts || {};
    const rx = Math.round(x), ry = Math.round(y), rs = Math.round(s);
    ctx.save();
    ctx.fillStyle = o.bg || '#110e15';
    ctx.fillRect(rx, ry, rs, rs);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(rx + 2, ry + 2, rs - 4, 2);
    ctx.fillRect(rx + 2, ry + 2, 2, rs - 4);

    ctx.strokeStyle = o.border || (o.active ? '#e5b85c' : '#5e4726');
    ctx.lineWidth = o.active ? 2 : 1.5;
    ctx.strokeRect(rx + 0.5, ry + 0.5, rs - 1, rs - 1);

    ctx.fillStyle = o.active ? '#f6d687' : '#8c6934';
    ctx.fillRect(rx, ry, 3, 3);
    ctx.fillRect(rx + rs - 3, ry, 3, 3);
    ctx.fillRect(rx, ry + rs - 3, 3, 3);
    ctx.fillRect(rx + rs - 3, ry + rs - 3, 3, 3);
    ctx.restore();
  }

  function drawRoundSocket(ctx, cx, cy, r, opts) {
    const o = opts || {};
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.beginPath();
    ctx.arc(cx, cy + 2, r + 2, 0, TAU);
    ctx.fill();

    const g = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.1, cx, cy, r);
    g.addColorStop(0, o.fillTop || '#211b27');
    g.addColorStop(1, o.fillBot || '#0c0a10');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();

    if (o.cdFrac > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2, r - 2), 0, TAU);
      ctx.clip();
      const ch = (r - 2) * 2 * clamp(o.cdFrac, 0, 1);
      ctx.fillStyle = 'rgba(6, 5, 10, 0.78)';
      ctx.fillRect(cx - r, cy + (r - 2) - ch, r * 2, ch + 2);
      ctx.restore();
    }

    ctx.strokeStyle = '#050406';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = o.active ? '#ffd670' : (o.border || '#8a6933');
    ctx.lineWidth = o.active ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1.5, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 225, 160, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, r - 3.5), 0, TAU);
    ctx.stroke();

    if (o.flash > 0.02) {
      ctx.strokeStyle = 'rgba(255, 224, 130, ' + clamp(o.flash * 0.75, 0, 0.85).toFixed(3) + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 2.5, 0, TAU);
      ctx.stroke();
    }

    const rvCol = o.active ? '#ffe18c' : '#a88142';
    ctx.fillStyle = rvCol;
    const rvD = r - 1.5;
    ctx.fillRect(Math.round(cx - 1), Math.round(cy - rvD - 1), 2, 2);
    ctx.fillRect(Math.round(cx - 1), Math.round(cy + rvD - 1), 2, 2);
    ctx.fillRect(Math.round(cx - rvD - 1), Math.round(cy - 1), 2, 2);
    ctx.fillRect(Math.round(cx + rvD - 1), Math.round(cy - 1), 2, 2);
    ctx.restore();
  }

  // ---------------- Pixelated Diablo Glass Orbs ----------------
  function ensureOrbCanvas(kind) {
    const key = kind === 'hp' ? '_hpOrb' : '_mpOrb';
    if (!U[key]) {
      const c = document.createElement('canvas');
      c.width = 36;
      c.height = 36;
      U[key] = c;
    }
    return U[key];
  }

  function paintPixelOrb(kind, pct, t, flash) {
    const c = ensureOrbCanvas(kind);
    const octx = c.getContext('2d');
    const N = 36, cx = 17.5, cy = 17.5, R_OUT = 17.0, R_IN = 14.2;
    octx.clearRect(0, 0, N, N);
    const p = clamp(pct, 0, 1);

    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dx = x - cx, dy = y - cy;
        const d = Math.hypot(dx, dy);
        if (d > R_OUT) continue;

        if (d > R_IN) {
          const ang = Math.atan2(dy, dx);
          const notch = Math.abs(Math.sin(ang * 4)) > 0.92;
          if (d > R_OUT - 1.2) {
            octx.fillStyle = '#070509';
          } else if (notch || (d > R_IN + 1.1 && d < R_OUT - 1.3)) {
            octx.fillStyle = flash ? '#7bb8ff' : (dx + dy < 0 ? '#a87d39' : '#4a361e');
          } else {
            octx.fillStyle = '#241c24';
          }
          octx.fillRect(x, y, 1, 1);
          continue;
        }

        const wave = p > 0.01 && p < 0.99
          ? (Math.sin(x * 0.36 + t * 4.4) * 0.85 + Math.cos(x * 0.21 - t * 2.9) * 0.45)
          : 0;
        const topY = (cy + R_IN) - p * (R_IN * 2) + wave;
        const bayer = BAYER4[y & 3][x & 3] / 16;

        const specDist = Math.hypot(x - 11.5, y - 10.5);
        const isRimHighlight = d > R_IN - 1.3 && dx + dy < -6;

        if (y >= topY) {
          const nz = clamp(1 - (dx * dx + dy * dy) / (R_IN * R_IN), 0, 1);
          const light = clamp(nz * 0.65 - (dx + dy) / (R_IN * 2.6) + 0.35, 0, 1);
          const crest = y - topY < 1.3;
          const level = light + (bayer - 0.5) * 0.22;

          if (kind === 'hp') {
            if (crest) octx.fillStyle = '#ff726b';
            else if (level > 0.72) octx.fillStyle = '#e0292f';
            else if (level > 0.45) octx.fillStyle = '#a8131d';
            else if (level > 0.22) octx.fillStyle = '#6d0a12';
            else octx.fillStyle = '#3b0408';
          } else {
            if (flash) octx.fillStyle = '#9ce0ff';
            else if (crest) octx.fillStyle = '#6fc4ff';
            else if (level > 0.72) octx.fillStyle = '#2979ef';
            else if (level > 0.45) octx.fillStyle = '#144cb4';
            else if (level > 0.22) octx.fillStyle = '#0c2a70';
            else octx.fillStyle = '#07143b';
          }
          octx.fillRect(x, y, 1, 1);

          const b1y = Math.floor(cy + R_IN - ((t * 14) % (R_IN * 1.6)));
          const b2y = Math.floor(cy + R_IN - ((t * 11 + 9) % (R_IN * 1.5)));
          if ((x === 14 && y === b1y && y > topY + 2) || (x === 21 && y === b2y && y > topY + 2)) {
            octx.fillStyle = kind === 'hp' ? '#ffa69e' : '#aee2ff';
            octx.fillRect(x, y, 1, 1);
          }
        } else {
          octx.fillStyle = (bayer > 0.5) ? '#14101a' : '#0e0b13';
          octx.fillRect(x, y, 1, 1);
        }

        if ((specDist < 2.2 && (x + y) % 2 === 0) || isRimHighlight) {
          octx.fillStyle = 'rgba(255, 245, 232, 0.42)';
          octx.fillRect(x, y, 1, 1);
        }
      }
    }
    return c;
  }

  function drawPixelOrb(ctx, kind, cx, cy, dia, curVal, maxVal, visPct, flash) {
    const spr = paintPixelOrb(kind, visPct, G.t, flash);
    const x = Math.round(cx - dia * 0.5);
    const y = Math.round(cy - dia * 0.5);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.beginPath();
    ctx.arc(cx, cy + 2, dia * 0.5 + 2, 0, TAU);
    ctx.fill();

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(spr, x, y, dia, dia);
    ctx.imageSmoothingEnabled = true;

    ctx.fillStyle = flash ? '#77c7ff' : '#9c7333';
    ctx.fillRect(cx - 4, y - 1, 8, 4);
    ctx.fillRect(cx - 4, y + dia - 3, 8, 4);
    ctx.fillRect(x - 1, cy - 4, 4, 8);
    ctx.fillRect(x + dia - 3, cy - 4, 4, 8);

    const smallOrb = dia <= 60;
    const txt = Math.ceil(curVal) + '/' + Math.ceil(maxVal);
    pxText(ctx, txt, cx, cy - (smallOrb ? 3 : 4), smallOrb ? 1.0 : 1.25, '#f7ebd2', 'center');
    const sub = kind === 'hp' ? 'LIFE' : 'MANA';
    pxText(ctx, sub, cx, cy + (smallOrb ? 7 : 9), smallOrb ? 0.85 : 1, kind === 'hp' ? '#f29e98' : '#97cbff', 'center');
    ctx.restore();
  }

  // ---------------- Diablo Fog-of-War Radar Minimap & World Map ----------------
  const MAP_BASE_N = 192;
  const RADAR_N = 72;

  function bakeMapBase(B) {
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
  }

  function worldToMap(wx, wz, mx, my, ms) {
    return {
      x: mx + ((wx + BH) / (2 * BH)) * ms,
      y: my + ((wz + BH) / (2 * BH)) * ms,
    };
  }

  function worldToRadar(wx, wz, rcx, rcz, span, mx, my, ms) {
    const half = span * 0.5;
    return {
      x: mx + ((wx - (rcx - half)) / span) * ms,
      y: my + ((wz - (rcz - half)) / span) * ms,
    };
  }

  function drawRadarEdgeArrow(ctx, wx, wz, rcx, rcz, span, mx, my, ms, fillCol, strokeCol) {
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

  function drawTopRightSettings(ctx, mapFrameLeft, topY, compact) {
    const btnS = compact ? 28 : 30;
    const btnGap = compact ? 5 : 6;
    const btnX = mapFrameLeft - 6 - btnS;
    U._topRightMinX = btnX;

    // 1. Pause [P]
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

    // 2. Mute / Sound [M]
    const by1 = by0 + btnS + btnGap;
    const muted = typeof AU !== 'undefined' && AU.muted;
    drawSocketFrame(ctx, btnX, by1, btnS, { active: isHover(btnX, by1, btnS, btnS) });
    drawPxIcon(ctx, muted ? 'mute' : 'sound', btnX + btnS * 0.5, by1 + btnS * 0.5, 2);
    addHit(btnX, by1, btnS, btnS, () => {
      if (typeof AU !== 'undefined' && AU.setMuted) AU.setMuted(!AU.muted);
    }, {
      title: muted ? '开启音效 [M]' : '静音 [M]',
      body: '切换游戏音效与环境音乐。',
    });

    // 3. Landscape Rotation (mobile) / Fullscreen (desktop)
    const by2 = by1 + btnS + btnGap;
    const isMob = typeof R !== 'undefined' && R && (R.isMobile || R.rot !== 0);
    if (isMob) {
      drawSocketFrame(ctx, btnX, by2, btnS, {
        active: (typeof R !== 'undefined' && R.rot !== 0) || isHover(btnX, by2, btnS, btnS),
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
    }
  }

  function drawMinimap(ctx) {
    if (!G.B || !FOG || !FOG.worldExp) return;
    if (U._mapSeed !== G.B.seed || !U._mapBaseBuf) bakeMapBase(G.B);

    const sf = safeInsets(), padT = sf[1], padR = sf[2];
    const compact = isCompact();
    const ms = compact ? 92 : 144;
    const mx = U.W - ms - 14 - padR;
    const my = 12 + padT;

    drawGothicPanel(ctx, mx - 4, my - 4, ms + 8, ms + 28, { cornerSize: 7 });
    drawTopRightSettings(ctx, mx - 4, my - 4, compact);

    const vctx = U._mapView.getContext('2d');
    if (!U._mapViewImg) U._mapViewImg = vctx.createImageData(RADAR_N, RADAR_N);
    const out = U._mapViewImg.data;
    const base = U._mapBaseBuf;
    const WN = FOG.worldN, wExp = FOG.worldExp;
    const rcx = G.hero ? G.hero.x : (G.B.gate ? G.B.gate.x : 0);
    const rcz = G.hero ? G.hero.z : (G.B.gate ? G.B.gate.z : 0);
    const half = RADAR_N * 0.5;
    const cell = FOG.cell;

    for (let iz = 0; iz < RADAR_N; iz++) {
      const wz = rcz - half + iz + 0.5;
      const bIz = Math.floor(((wz + BH) / (2 * BH)) * MAP_BASE_N);
      const fIz = Math.floor((wz + BH) / cell);
      for (let ix = 0; ix < RADAR_N; ix++) {
        const wx = rcx - half + ix + 0.5;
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

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(U._mapView, mx, my, ms, ms);
    ctx.imageSmoothingEnabled = true;

    ctx.beginPath();
    ctx.rect(mx, my, ms, ms);
    ctx.clip();

    const toR = (wx, wz) => worldToRadar(wx, wz, rcx, rcz, RADAR_N, mx, my, ms);

    if (G.B.pois) {
      for (const poi of G.B.pois) {
        if (!poi.discovered && fogExpAt(poi.x, poi.z) <= 0.16) continue;
        const p = toR(poi.x, poi.z);
        if (p.x < mx - 6 || p.x > mx + ms + 6 || p.y < my - 6 || p.y > my + ms + 6) continue;
        ctx.strokeStyle = poi.type === 'arena' ? '#ff7068' : (poi.type === 'keep' ? '#f2cf78' : '#b89cf0');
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
        if (!d.item || (d.item.rarity !== 'rare' && d.item.rarity !== 'legendary') || fogExpAt(d.x, d.z) <= 0.14) continue;
        const p = toR(d.x, d.z);
        ctx.fillStyle = d.item.rarity === 'legendary' ? '#ff8b2b' : '#ffe04b';
        ctx.fillRect(p.x - 3, p.y - 1, 6, 2);
        ctx.fillRect(p.x - 1, p.y - 3, 2, 6);
      }
    }

    let activeBoss = null;
    if (G.mons) {
      for (const m of G.mons) {
        if (m.dead) continue;
        if (m.def && m.def.boss) { activeBoss = m; continue; }
        if (fogLiveAt(m.x, m.z) < 0.16) continue;
        const p = toR(m.x, m.z);
        if (m.elite) {
          ctx.fillStyle = '#ffcb47';
          ctx.fillRect(p.x - 2.2, p.y - 2.2, 4.4, 4.4);
        } else {
          ctx.fillStyle = '#d63e3e';
          ctx.fillRect(p.x - 1.4, p.y - 1.4, 2.8, 2.8);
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
    pxText(ctx, 'MAP', mx + ms - 14.5, my + ms - 10.5, 0.85, '#ecd295', 'center');
    ctx.restore();

    ctx.strokeStyle = U.worldMapOpen ? '#ffd878' : '#4f3b21';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx + 0.5, my + 0.5, ms - 1, ms - 1);
    addHit(mx, my, ms, ms, () => {
      U.worldMapOpen = !U.worldMapOpen;
      if (U.worldMapOpen) { U.invOpen = false; U.forgeOpen = false; }
    }, { title: '全层大地图', body: '点击展开 192×192 全层地形与地标。' });

    const bioName = G.B.bio ? G.B.bio.name : 'Ash Isle';
    pxText(ctx, 'F' + (G.level + 1) + ' · ' + bioName, mx + ms * 0.5, my + ms + 11, 1, '#c9b386', 'center');
  }

  function drawWorldMapModal(ctx) {
    if (!U.worldMapOpen || !G.B || !FOG || !FOG.worldExp) return;
    if (U._mapSeed !== G.B.seed || !U._mapBaseBuf) bakeMapBase(G.B);

    ctx.fillStyle = 'rgba(4, 3, 7, 0.78)';
    ctx.fillRect(0, 0, U.W, U.H);

    const sf = safeInsets(), padL = sf[0], padT = sf[1], padR = sf[2], padB = sf[3];
    const safeH = U.H - padT - padB - 14;
    const mapS = Math.max(200, Math.min(340, safeH - 68, U.W - padL - padR - 48));
    const pw = Math.max(mapS + 44, 340);
    const ph = mapS + 68;
    const px = padL + (U.W - padL - padR - pw) * 0.5;
    const py = padT + (U.H - padT - padB - ph) * 0.5;

    // Backdrop tap closes world map cleanly
    addHit(0, 0, U.W, U.H, () => { U.worldMapOpen = false; });
    drawGothicPanel(ctx, px, py, pw, ph, { border: '#a37736', glow: true, cornerSize: 10 });
    addHit(px, py, pw, ph, () => {});

    const bioNm = G.B.bio ? G.B.bio.name : 'Ash Isle';
    const totCells = Math.max(1, FOG.worldN * FOG.worldN);
    const expPct = clamp(Math.round((FOG.exploredCells / totCells) * 100), 1, 100);
    textC(ctx, '第 ' + (G.level + 1) + ' 层 · ' + bioNm + ' (192×192 · 已探索 ' + expPct + '%)', px + 14, py + 19, 13, '#f4d182', 'left', '700');

    const cxBtn = px + pw - 32, cyBtn = py + 7;
    drawSocketFrame(ctx, cxBtn, cyBtn, 24, { active: isHover(cxBtn, cyBtn, 24, 24) });
    pxText(ctx, 'X', cxBtn + 12, cyBtn + 6, 1.15, '#e8c488', 'center');
    addHit(cxBtn, cyBtn, 24, 24, () => { U.worldMapOpen = false; });

    // Compose masked 192x192 overview image
    const N = MAP_BASE_N;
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
        const col = poi.type === 'arena' ? '#ff7068' : (poi.type === 'keep' ? '#ffe082' : '#d2b8ff');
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

    if (G.mons) {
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
      textC(ctx, '裂隙', p.x, p.y - 11, 10, '#72ebff', 'center', '700');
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
    textC(ctx, '白标:英雄 · 金方:堡垒 · 紫方:遗迹 · 红圆:首领 · 蓝圈:裂隙 · [Esc]关闭', px + pw * 0.5, py + ph - 14, 10, '#b5a68a', 'center');
  }

  // ---------------- Top-Left Plate & Boss Bar ----------------
  function drawTopLeft(ctx) {
    const h = G.hero;
    if (!h) return;
    const sf = safeInsets(), padL = sf[0], padT = sf[1];
    const compact = isCompact();
    const x = 14 + padL, y = 12 + padT, w = compact ? 196 : 236, hBox = compact ? 52 : 60;
    U._topLeftMaxX = x + w;
    drawGothicPanel(ctx, x, y, w, hBox, { cornerSize: 7 });

    drawPxIcon(ctx, 'banner', x + 17, y + (compact ? 14 : 16), compact ? 1.4 : 2);
    const bioNm = G.B && G.B.bio ? G.B.bio.name : '灰烬岛';
    textC(ctx, 'Lv.' + h.lvl + ' · 第 ' + (G.level + 1) + ' 层', x + 30, y + (compact ? 13 : 15), compact ? 11.5 : 13, '#f0d89e', 'left', '700');
    textC(ctx, bioNm, x + w - 10, y + (compact ? 13 : 15), compact ? 10 : 11, '#9e8f75', 'right', '500');

    const rY = y + (compact ? 30 : 34);
    drawPxIcon(ctx, 'coin', x + 17, rY + 2, 1.4);
    pxText(ctx, String(G.gold), x + 28, rY, 1.05, '#f0c862', 'left');
    drawPxIcon(ctx, 'skull', x + (compact ? 96 : 112), rY + 2, 1.4);
    pxText(ctx, String(G.slain), x + (compact ? 108 : 124), rY, 1.05, '#d6c6ac', 'left');

    const bx = x + 10, by = y + hBox - 11, bw = w - 20, bh = 5;
    ctx.fillStyle = '#09070b';
    ctx.fillRect(bx, by, bw, bh);
    let objRatio = 1, objCol = '#b57b2e';
    if (G.portal) {
      objCol = '#58d6f5';
    } else if (G.bossAlive) {
      objCol = '#d43535';
    } else if (G.floorTotal > 0) {
      objRatio = clamp(G.floorSlain / G.floorTotal, 0, 1);
    }
    ctx.fillStyle = objCol;
    ctx.fillRect(bx + 1, by + 1, Math.max(0, (bw - 2) * objRatio), bh - 2);
  }

  function drawTopCenterObjective(ctx) {
    const sf = safeInsets(), padT = sf[1];
    const minLeft = (U._topLeftMaxX || 210) + 10;
    const maxRight = (U._topRightMinX || (U.W - 180)) - 10;
    const avail = Math.max(150, maxRight - minLeft);
    const centerOfGap = (minLeft + maxRight) * 0.5;
    const pickCenter = (desiredW) => {
      const half = desiredW * 0.5;
      const mid = U.W * 0.5;
      if (mid - half >= minLeft && mid + half <= maxRight) return mid;
      return centerOfGap;
    };

    let boss = null;
    if (G.bossAlive && G.mons) {
      for (const m of G.mons) {
        if (m.def && m.def.boss && !m.dead) { boss = m; break; }
      }
    }
    if (boss) {
      const bw = Math.min(390, avail);
      const cx = pickCenter(bw);
      const bx = cx - bw * 0.5, by = 12 + padT;
      drawGothicPanel(ctx, bx, by, bw, 44, {
        border: boss.bossPhase2 ? '#e64d2e' : '#a87c38',
        glow: boss.bossPhase2,
      });
      const ratio = clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1);
      const afx = (boss.affixes && boss.affixes.length)
        ? ' [' + boss.affixes.map(k => ELITE_AFFIXES[k] ? ELITE_AFFIXES[k].name : k).join('·') + ']'
        : '';
      const phaseTag = boss.bossPhase2 ? ' · 狂暴二阶段' : '';
      const bossName = boss.def ? boss.def.name : '裂隙领主';
      textC(ctx, bossName + afx + phaseTag, cx, by + 13, 12.5, boss.bossPhase2 ? '#ff8966' : '#f4cf82', 'center', '700');

      const barX = bx + 12, barY = by + 23, barW = bw - 24, barH = 12;
      ctx.fillStyle = '#070509';
      ctx.fillRect(barX, barY, barW, barH);
      const g = ctx.createLinearGradient(barX, barY, barX, barY + barH);
      g.addColorStop(0, boss.bossPhase2 ? '#ff5938' : '#d42c33');
      g.addColorStop(1, boss.bossPhase2 ? '#911d0f' : '#731117');
      ctx.fillStyle = g;
      ctx.fillRect(barX + 1, barY + 1, Math.max(0, (barW - 2) * ratio), barH - 2);
      ctx.strokeStyle = '#634926';
      ctx.lineWidth = 1;
      ctx.strokeRect(barX, barY, barW, barH);
      pxText(ctx, Math.ceil(boss.hp) + '/' + Math.ceil(boss.maxHp), cx, barY + 2, 1, '#fff1dc', 'center');
      return;
    }

    if (U.hoverMon && !U.hoverMon.dead && fogLiveAt(U.hoverMon.x, U.hoverMon.z) >= 0.16) {
      const m = U.hoverMon;
      const bw = Math.min(270, avail);
      const cx = pickCenter(bw);
      const bx = cx - bw * 0.5, by = 12 + padT;
      drawGothicPanel(ctx, bx, by, bw, 34, { border: m.elite ? '#d4a33b' : '#5e4627' });
      const afx = (m.affixes && m.affixes.length)
        ? ' · ' + m.affixes.map(k => ELITE_AFFIXES[k] ? ELITE_AFFIXES[k].name : k).join('·')
        : '';
      const mName = m.def ? m.def.name : m.type;
      textC(ctx, mName + afx, cx, by + 11, 12, m.elite ? '#ffd666' : '#e0cfb0', 'center', '700');
      const r = clamp(m.hp / Math.max(1, m.maxHp), 0, 1);
      ctx.fillStyle = '#08060a';
      ctx.fillRect(bx + 14, by + 21, bw - 28, 7);
      ctx.fillStyle = m.elite ? '#d98c2b' : '#bd2b31';
      ctx.fillRect(bx + 15, by + 22, Math.max(0, (bw - 30) * r), 5);
    } else if (G.phase === 'play') {
      const msg = G.portal
        ? '首领已陨落 · 传送门 [E]'
        : '清剿怪群以唤醒首领 (' + G.floorSlain + '/' + G.floorTotal + ')';
      const bw = Math.min(285, avail);
      const cx = pickCenter(bw);
      const bx = cx - bw * 0.5, by = 12 + padT;
      drawGothicPanel(ctx, bx, by, bw, 26, { border: G.portal ? '#52c4e3' : '#574225' });
      textC(ctx, msg, cx, by + 13, 11, G.portal ? '#8beaff' : '#cbb994', 'center', '600');
    }
  }

  // ---------------- Bottom Integrated Diablo Console & Mobile Touch HUD ----------------
  function drawInteractPrompt(ctx, cx, y, touchMode) {
    const h = G.hero;
    const inter = findNearbyInteract();
    if (!inter || !h || h.skillChoice || U.forgeOpen || U.invOpen || G.phase !== 'play') return;
    const label = touchMode ? inter.label.replace(/^\[E\]\s*/, '点按 · ') : inter.label;
    const pw = Math.min(300, label.length * 11 + (touchMode ? 44 : 36));
    const ph = touchMode ? 28 : 22;
    const px = cx - pw * 0.5;
    const py = y;
    const hov = isHover(px, py, pw, ph);
    const active = hov || (U._btnFlash.interact || 0) > 0.05;
    drawGothicPanel(ctx, px, py, pw, ph, { border: active ? '#ffe28a' : inter.color, glow: active, noRivets: !touchMode });
    textC(ctx, label, cx, py + ph * 0.5, touchMode ? 12.5 : 12, inter.color, 'center', '700');
    addHit(px, py, pw, ph, () => {
      triggerBtnFlash('interact');
      tryInteract();
    }, null, { flashId: 'interact' });
  }

  function drawVirtualJoystick(ctx) {
    const sf = safeInsets(), padL = sf[0], padB = sf[3];
    const compact = isCompact();
    const j = U._joy;
    const canShow = G.phase === 'play' && !G.paused && !U.invOpen && !U.forgeOpen && !(G.hero && G.hero.skillChoice);

    if (canShow && isTouchHud() && !j.usedOnce && j.hintT > 0 && j.alpha < 0.05) {
      const hx = padL + (compact ? 82 : 104);
      const hy = U.H - padB - (compact ? 88 : 110);
      const hr = compact ? 38 : 44;
      const pulse = 0.55 + 0.45 * Math.sin(G.t * 4);
      const fade = clamp(j.hintT / 0.8, 0, 1);
      ctx.save();
      ctx.globalAlpha = 0.42 * fade * (0.7 + 0.3 * pulse);
      ctx.fillStyle = 'rgba(14, 11, 18, 0.55)';
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#c99944';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(hx, hy, 12, 0, TAU);
      ctx.stroke();
      textC(ctx, '拖动任意区域移动', hx, hy + hr + 14, 10.5, '#e8d09a', 'center', '600');
      ctx.restore();
    }

    if (j.alpha <= 0.01) return;
    const maxR = joyMaxR();
    const knobR = compact ? 18 : 21;
    ctx.save();
    ctx.globalAlpha = clamp(j.alpha, 0, 1);

    // Obsidian base disc + antique brass double bezel
    const bg = ctx.createRadialGradient(j.ox, j.oy, 4, j.ox, j.oy, maxR);
    bg.addColorStop(0, 'rgba(26, 20, 31, 0.44)');
    bg.addColorStop(1, 'rgba(9, 8, 13, 0.62)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(j.ox, j.oy, maxR, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = '#050406';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(j.ox, j.oy, maxR, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = j.mag > 0.85 ? '#e6b85c' : '#8a6832';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(j.ox, j.oy, maxR - 1.5, 0, TAU);
    ctx.stroke();

    // Deadzone ring & 4 compass ticks
    ctx.strokeStyle = 'rgba(214, 171, 86, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(j.ox, j.oy, 12, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = '#c49644';
    ctx.fillRect(Math.round(j.ox - 1), Math.round(j.oy - maxR + 2), 2, 5);
    ctx.fillRect(Math.round(j.ox - 1), Math.round(j.oy + maxR - 7), 2, 5);
    ctx.fillRect(Math.round(j.ox - maxR + 2), Math.round(j.oy - 1), 5, 2);
    ctx.fillRect(Math.round(j.ox + maxR - 7), Math.round(j.oy - 1), 5, 2);

    // Directional gilded heading arc
    if (j.mag > 0.05) {
      const ang = Math.atan2(j.ny, j.nx);
      ctx.strokeStyle = 'rgba(255, 212, 112, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(j.ox, j.oy, maxR - 3, ang - 0.52, ang + 0.52);
      ctx.stroke();
    }

    // Inner gilded thumb orb
    drawRoundSocket(ctx, j.kx, j.ky, knobR, {
      active: j.mag > 0.05,
      fillTop: j.mag > 0.85 ? '#4a3519' : '#2d232f',
      fillBot: '#120e16',
      border: j.mag > 0.85 ? '#ffe082' : '#c29240',
    });
    ctx.restore();
  }

  function drawMobileConsole(ctx) {
    const h = G.hero;
    if (!h) return;

    const sf = safeInsets(), padL = sf[0], padR = sf[2], padB = sf[3];
    const compact = isCompact();
    const atkCX = U.W - padR - (compact ? 64 : 76);
    const atkCY = U.H - padB - (compact ? 74 : 88);
    const atkR = compact ? 34 : 38;
    const arcR = compact ? 88 : 100;
    const btnR = compact ? 25 : 28;

    const orbDia = compact ? 56 : 68;
    const uSock = compact ? 30 : 34;
    const uGap = 5;
    const barW = 3 * uSock + 2 * uGap + 20;
    const barH = compact ? 52 : 60;
    const botY = U.H - (compact ? 6 : 10) - padB;
    const barY = botY - barH;
    const orbCY = botY - orbDia * 0.5 - 2;
    const wheelLeft = atkCX - arcR - btnR;
    const orbOuterHalf = barW * 0.5 + orbDia * 0.36 + orbDia * 0.5;
    const minCX = padL + orbOuterHalf + 8;
    const maxCX = wheelLeft - orbOuterHalf - 10;
    const cx = clamp(U.W * 0.5 - (compact ? 26 : 30), minCX, Math.max(minCX, maxCX));
    const barX = cx - barW * 0.5;
    const leftOrbCX = barX - orbDia * 0.36;
    const rightOrbCX = barX + barW + orbDia * 0.36;

    drawBuffRow(ctx, cx, barY - 22, h);
    drawInteractPrompt(ctx, cx, barY - (hasActiveBuffs(h) ? 54 : 34), true);

    drawGothicPanel(ctx, barX - 8, barY, barW + 16, barH, { cornerSize: 7 });
    // Eat accidental touches on the compact HUD frame/orbs so joystick doesn't spawn underneath
    addHit(barX - 8, barY, barW + 16, barH, () => {});
    addHit(leftOrbCX - orbDia * 0.5, orbCY - orbDia * 0.5, orbDia, orbDia, () => {}, null, {
      shape: 'circle', cx: leftOrbCX, cy: orbCY, r: orbDia * 0.5,
    });
    addHit(rightOrbCX - orbDia * 0.5, orbCY - orbDia * 0.5, orbDia, orbDia, () => {}, null, {
      shape: 'circle', cx: rightOrbCX, cy: orbCY, r: orbDia * 0.5,
    });

    // 10-Segment Gilded XP Bar
    const xpX = barX + 8, xpY = barY + 5, xpW = barW - 16, xpH = 6;
    drawSocketFrame(ctx, xpX, xpY - 2, 15, { active: false, bg: '#18121b' });
    pxText(ctx, '' + h.lvl, xpX + 7.5, xpY + 1, 0.95, '#f4d17a', 'center');

    const segAreaX = xpX + 20;
    const segAreaW = xpW - 20;
    const segGap = 2;
    const segW = (segAreaW - segGap * 9) / 10;
    ctx.fillStyle = '#070509';
    ctx.fillRect(segAreaX - 1, xpY - 1, segAreaW + 2, xpH + 2);
    for (let s = 0; s < 10; s++) {
      const sx = segAreaX + s * (segW + segGap);
      const segMin = s * 0.1;
      const segFill = clamp((U._visXp - segMin) / 0.1, 0, 1);
      ctx.fillStyle = '#1b1620';
      ctx.fillRect(sx, xpY, segW, xpH);
      if (segFill > 0) {
        const g = ctx.createLinearGradient(sx, xpY, sx, xpY + xpH);
        g.addColorStop(0, '#f0c456');
        g.addColorStop(1, '#8c5f1a');
        ctx.fillStyle = g;
        ctx.fillRect(sx, xpY, segW * segFill, xpH);
      }
      ctx.strokeStyle = '#3c2d17';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(sx, xpY, segW, xpH);
    }

    // 3 Compact Utility Sockets: Potion, Bag, Forge
    const sockY = barY + (compact ? 16 : 19);
    const startX = barX + 10;
    const pots = h.potions || 0;
    const sx0 = startX;
    drawSocketFrame(ctx, sx0, sockY, uSock, { active: (U._btnFlash.pot || 0) > 0, border: pots > 0 ? '#a14343' : '#3a2d20' });
    drawPxIcon(ctx, 'skPotion', sx0 + uSock * 0.5, sockY + uSock * 0.48, 1.65, pots > 0 ? 1 : 0.35);
    pxText(ctx, 'x' + pots, sx0 + uSock - 3, sockY + 2, 0.85, pots > 0 ? '#ff8b8b' : '#6c5a5a', 'right');
    addHit(sx0, sockY, uSock, uSock, () => { triggerBtnFlash('pot'); useHealthPotion(); }, null, { flashId: 'pot', pad: 4 });

    const sx1 = startX + (uSock + uGap);
    const bagNew = h.bag && h.bag.length > 0;
    drawSocketFrame(ctx, sx1, sockY, uSock, { active: U.invOpen || (U._btnFlash.bag || 0) > 0 });
    drawPxIcon(ctx, 'bag', sx1 + uSock * 0.5, sockY + uSock * 0.5, 1.85);
    if (bagNew) pxText(ctx, String(h.bag.length), sx1 + uSock - 3, sockY + 2, 0.85, '#f2cf78', 'right');
    addHit(sx1, sockY, uSock, uSock, () => {
      triggerBtnFlash('bag');
      U.invOpen = !U.invOpen;
      if (U.invOpen) U.forgeOpen = false;
    }, null, { flashId: 'bag', pad: 4 });

    const sx2 = startX + 2 * (uSock + uGap);
    const nearForge = !!(G.forge && Math.hypot(h.x - G.forge.x, h.z - G.forge.z) < 4.5);
    drawSocketFrame(ctx, sx2, sockY, uSock, {
      active: U.forgeOpen || (U._btnFlash.forge || 0) > 0,
      border: nearForge ? '#c27e35' : '#3a2d20',
    });
    drawPxIcon(ctx, 'forge', sx2 + uSock * 0.5, sockY + uSock * 0.5, 1.85, nearForge ? 1 : 0.4);
    addHit(sx2, sockY, uSock, uSock, () => {
      triggerBtnFlash('forge');
      if (nearForge) { U.forgeOpen = !U.forgeOpen; if (U.forgeOpen) U.invOpen = false; }
      else addFloater(h.x, h.y + 1.5, h.z, '需靠近灰烬铁砧开启', '#d9984e', 1.0);
    }, null, { flashId: 'forge', pad: 4 });

    drawPixelOrb(ctx, 'hp', leftOrbCX, orbCY, orbDia, h.hp, h.maxHp, U._visHp, false);
    drawPixelOrb(ctx, 'mp', rightOrbCX, orbCY, orbDia, h.mana, h.maxMana, U._visMana, U.manaDeny > 0);

    // Bottom-Right Diablo Combat Wheel: Enlarged & Raised Hold-Attack Medallion + 4 Arc Sockets
    drawRoundSocket(ctx, atkCX, atkCY, atkR, {
      active: U._touchAtkDown,
      fillTop: '#33161a',
      fillBot: '#16090c',
      border: U._touchAtkDown ? '#ffe894' : (U.autoAtk ? '#d99e48' : '#a86d34'),
      flash: U._btnFlash.atk || 0,
    });
    drawPxIcon(ctx, 'skSword', atkCX, atkCY - 5, compact ? 2.5 : 2.8);
    textC(ctx, '普攻', atkCX, atkCY + (compact ? 17 : 19), compact ? 10.5 : 11.5, '#f2d89f', 'center', '700');
    addHit(atkCX - atkR, atkCY - atkR, atkR * 2, atkR * 2, () => {
      const aimNow = getCombatAim('attack');
      triggerHeroAttack(aimNow.x, aimNow.z);
    }, null, { shape: 'circle', cx: atkCX, cy: atkCY, r: atkR, holdAtk: true, combatCircle: true, pad: 8, flashId: 'atk' });

    const degs = [180, 143, 106, 69];
    for (let k = 0; k < degs.length; k++) {
      const rad = (degs[k] * PI) / 180;
      const bx = atkCX + Math.cos(rad) * arcR;
      const by = atkCY - Math.sin(rad) * arcR;

      if (k === 0) {
        const dcd = h.dodgeCd || 0;
        const maxDcd = Math.max(0.2, 1.15 * ((h.stats && h.stats.cdr) || 1));
        const cdFrac = dcd > 0 ? clamp(dcd / maxDcd, 0, 1) : 0;
        drawRoundSocket(ctx, bx, by, btnR, {
          active: dcd <= 0 && (U._btnFlash.dash || 0) > 0,
          border: dcd > 0 ? '#4d3c28' : '#967139',
          cdFrac,
          flash: U._btnFlash.dash || 0,
        });
        drawPxIcon(ctx, 'skDash', bx, by - 2, compact ? 2.0 : 2.2, dcd > 0 ? 0.45 : 1);
        if (dcd > 0) pxText(ctx, dcd.toFixed(1), bx, by - 2, 1.05, '#f4d082', 'center');
        else textC(ctx, '闪', bx, by + btnR - 9, 9.5, '#cbb68d', 'center', '700');
        addHit(bx - btnR, by - btnR, btnR * 2, btnR * 2, () => {
          triggerBtnFlash('dash');
          const mv = getMoveInput();
          const jDir = getJoyWorldDir();
          const dx = mv[0] || (jDir ? jDir[0] : Math.sin(h.yaw));
          const dz = mv[1] || (jDir ? jDir[1] : Math.cos(h.yaw));
          triggerHeroDodge(dx, dz);
        }, null, { shape: 'circle', cx: bx, cy: by, r: btnR, combatCircle: true, pad: 8, flashId: 'dash' });
      } else {
        const slotIdx = k - 1;
        const sl = h.skillSlots ? h.skillSlots[slotIdx] : null;
        const sk = sl ? SKILLS[sl.id] : null;
        const cd = (h.skillCds && h.skillCds[slotIdx]) || 0;
        const noMana = !!(sk && h.mana < sk.mana);
        const maxCd = sk ? Math.max(0.5, (sk.cd || 5) * ((h.stats && h.stats.cdr) || 1) * (1 - ((sl.rank || 1) - 1) * 0.05)) : 1;
        const cdFrac = (sk && cd > 0) ? clamp(cd / maxCd, 0, 1) : 0;
        const flashId = 'sk' + slotIdx;

        drawRoundSocket(ctx, bx, by, btnR, {
          active: !!sk && (U._btnFlash[flashId] || 0) > 0,
          border: noMana ? '#38629e' : (sk ? '#9c773a' : '#3a2d20'),
          cdFrac,
          flash: U._btnFlash[flashId] || 0,
        });

        if (sk) {
          drawPxIcon(ctx, sk.icon, bx, by - 2, compact ? 2.0 : 2.2, (cd > 0 || noMana) ? 0.45 : 1);
          if (noMana && cd <= 0) {
            ctx.save();
            ctx.fillStyle = 'rgba(26, 72, 165, 0.35)';
            ctx.beginPath();
            ctx.arc(bx, by, btnR - 2, 0, TAU);
            ctx.fill();
            ctx.restore();
          }
          if (cd > 0) {
            pxText(ctx, cd >= 10 ? Math.ceil(cd) + '' : cd.toFixed(1), bx, by - 2, 1.1, '#f6d68c', 'center');
          }
          pxText(ctx, ROMAN[sl.rank || 1] || String(sl.rank || 1), bx - btnR + 7, by - btnR + 6, 0.85, '#ffd76d', 'left');
          pxText(ctx, '' + sk.mana, bx, by + btnR - 9, 0.85, noMana ? '#ff6969' : '#7ac2ff', 'center');
        } else {
          textC(ctx, '技' + (slotIdx + 1), bx, by, 10.5, '#5a4e42', 'center', '600');
        }

        addHit(bx - btnR, by - btnR, btnR * 2, btnR * 2, () => {
          triggerBtnFlash(flashId);
          castSlotWithFeedback(slotIdx);
        }, null, { shape: 'circle', cx: bx, cy: by, r: btnR, combatCircle: true, pad: 8, flashId });
      }
    }

    // Proximity Auto-Attack Toggle Pill below Attack Medallion (pushed after combat circles for z-order)
    const autoW = compact ? 62 : 70;
    const autoH = compact ? 21 : 23;
    const autoX = atkCX - autoW * 0.5;
    const autoY = atkCY + atkR + (compact ? 7 : 8);
    drawGothicPanel(ctx, autoX, autoY, autoW, autoH, {
      border: U.autoAtk ? '#e0b052' : '#4a3a26',
      glow: U.autoAtk,
      noRivets: true,
    });
    textC(ctx, U.autoAtk ? '自动: 开' : '自动: 关', atkCX, autoY + autoH * 0.5, compact ? 10 : 11, U.autoAtk ? '#ffe08a' : '#8f826c', 'center', '700');
    addHit(autoX, autoY, autoW, autoH, () => {
      triggerBtnFlash('auto');
      U.autoAtk = !U.autoAtk;
      banner(U.autoAtk ? '已开启近身自动攻击' : '已关闭自动攻击', 1.3, false);
    }, null, { flashId: 'auto', pad: 4 });
  }

  // ---------------- Bottom Integrated Diablo Console ----------------
  function drawConsole(ctx) {
    const h = G.hero;
    if (!h) return;

    if (isTouchHud()) {
      drawMobileConsole(ctx);
      return;
    }

    const sf = safeInsets(), padB = sf[3], padR = sf[2];
    const compact = isCompact();
    const orbDia = compact ? 66 : 92;
    const sockSize = compact ? 36 : 44;
    const sockGap = compact ? 5 : 8;
    const nSocks = 6;
    const barW = nSocks * sockSize + (nSocks - 1) * sockGap + 24;
    const barH = compact ? 58 : 72;
    const cx = U.W * 0.5;
    const botY = U.H - (compact ? 6 : 10) - padB;
    const barY = botY - barH;
    const orbCY = botY - orbDia * 0.5 - 2;
    const barX = cx - barW * 0.5;
    const leftOrbCX = barX - orbDia * 0.36;
    const rightOrbCX = barX + barW + orbDia * 0.36;

    drawBuffRow(ctx, cx, barY - 22, h);
    drawInteractPrompt(ctx, cx, barY - (hasActiveBuffs(h) ? 46 : 26), false);

    drawGothicPanel(ctx, barX - 8, barY, barW + 16, barH, { cornerSize: 8 });

    // 10-Segment Gilded XP Bar across top of bridge
    const xpX = barX + 10, xpY = barY + (compact ? 5 : 6), xpW = barW - 20, xpH = compact ? 6 : 8;
    drawSocketFrame(ctx, xpX, xpY - 2, 16, { active: false, bg: '#18121b' });
    pxText(ctx, '' + h.lvl, xpX + 8, xpY + 1, 1, '#f4d17a', 'center');

    const segAreaX = xpX + 22;
    const segAreaW = xpW - 22;
    const segGap = 2;
    const segW = (segAreaW - segGap * 9) / 10;
    ctx.fillStyle = '#070509';
    ctx.fillRect(segAreaX - 1, xpY - 1, segAreaW + 2, xpH + 2);
    for (let s = 0; s < 10; s++) {
      const sx = segAreaX + s * (segW + segGap);
      const segMin = s * 0.1;
      const segFill = clamp((U._visXp - segMin) / 0.1, 0, 1);
      ctx.fillStyle = '#1b1620';
      ctx.fillRect(sx, xpY, segW, xpH);
      if (segFill > 0) {
        const g = ctx.createLinearGradient(sx, xpY, sx, xpY + xpH);
        g.addColorStop(0, '#f0c456');
        g.addColorStop(1, '#8c5f1a');
        ctx.fillStyle = g;
        ctx.fillRect(sx, xpY, segW * segFill, xpH);
      }
      ctx.strokeStyle = '#3c2d17';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(sx, xpY, segW, xpH);
    }

    const startX = barX + 12;
    const sockY = barY + (compact ? 16 : 19);
    const sLabels = ['LMB', 'RMB/1', 'Q/2', 'F/3', 'SPC', 'R/4'];
    const aimNow = getSkillAim('attack');

    for (let i = 0; i < 6; i++) {
      const sx = startX + i * (sockSize + sockGap);
      const hov = isHover(sx, sockY, sockSize, sockSize);

      if (i === 0) {
        drawSocketFrame(ctx, sx, sockY, sockSize, { active: U.lmbDown || hov });
        drawPxIcon(ctx, 'skSword', sx + sockSize * 0.5, sockY + sockSize * 0.44, 1.9);
        pxText(ctx, sLabels[0], sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, '#c9b489', 'center');
        addHit(sx, sockY, sockSize, sockSize, () => triggerHeroAttack(aimNow.x, aimNow.z), {
          title: '左键 · 移动 / 斩击',
          body: '点击移动或追击目标，Shift+左键原地挥砍，每次命中回复 9 点法力。',
        });
      } else if (i >= 1 && i <= 3) {
        const slotIdx = i - 1;
        const sl = h.skillSlots ? h.skillSlots[slotIdx] : null;
        const sk = sl ? SKILLS[sl.id] : null;
        const cd = (h.skillCds && h.skillCds[slotIdx]) || 0;
        const noMana = !!(sk && h.mana < sk.mana);

        drawSocketFrame(ctx, sx, sockY, sockSize, {
          active: hov && !!sk,
          border: noMana ? '#38629e' : (sk ? '#8a6933' : '#3a2d20'),
        });

        if (sk) {
          drawPxIcon(ctx, sk.icon, sx + sockSize * 0.5, sockY + sockSize * 0.44, 1.9, (cd > 0 || noMana) ? 0.45 : 1);
          if (noMana && cd <= 0) {
            ctx.fillStyle = 'rgba(26, 72, 165, 0.35)';
            ctx.fillRect(sx + 2, sockY + 2, sockSize - 4, sockSize - 4);
          }
          if (cd > 0) {
            const maxCd = Math.max(0.5, (sk.cd || 5) * (h.stats.cdr || 1) * (1 - ((sl.rank || 1) - 1) * 0.05));
            const frac = clamp(cd / maxCd, 0, 1);
            ctx.fillStyle = 'rgba(6, 5, 10, 0.76)';
            ctx.fillRect(sx + 2, sockY + 2 + (sockSize - 4) * (1 - frac), sockSize - 4, (sockSize - 4) * frac);
            pxText(ctx, cd >= 10 ? Math.ceil(cd) + '' : cd.toFixed(1), sx + sockSize * 0.5, sockY + sockSize * 0.36, 1.15, '#f6d68c', 'center');
          }
          pxText(ctx, ROMAN[sl.rank || 1] || String(sl.rank || 1), sx + 4, sockY + 3, 0.9, '#ffd76d', 'left');
          pxText(ctx, '' + sk.mana, sx + sockSize - 4, sockY + 3, 0.9, noMana ? '#ff6969' : '#6cb7ff', 'right');
          pxText(ctx, sLabels[i], sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, '#c9b489', 'center');

          addHit(sx, sockY, sockSize, sockSize, () => castSlotWithFeedback(slotIdx), {
            title: sk.name + ' (' + (ROMAN[sl.rank || 1] || 'I') + ')',
            body: '消耗 ' + sk.mana + ' 法力 · 冷却 ' + sk.cd + 's\n' + (typeof sk.desc === 'function' ? sk.desc(sl.rank || 1) : (sk.desc || '')),
          });
        } else {
          ctx.strokeStyle = 'rgba(130, 105, 65, 0.28)';
          ctx.strokeRect(sx + 7, sockY + 7, sockSize - 14, sockSize - 14);
          textC(ctx, '空槽', sx + sockSize * 0.5, sockY + sockSize * 0.42, 10, '#5a4e42', 'center');
          pxText(ctx, sLabels[i], sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, '#6e6050', 'center');
          addHit(sx, sockY, sockSize, sockSize, () => {}, {
            title: '空技能槽 [' + sLabels[i] + ']',
            body: '升级角色后可从暗黑祭坛三选一学习新技能。',
          });
        }
      } else if (i === 4) {
        const dcd = h.dodgeCd || 0;
        drawSocketFrame(ctx, sx, sockY, sockSize, { active: hov && dcd <= 0 });
        drawPxIcon(ctx, 'skDash', sx + sockSize * 0.5, sockY + sockSize * 0.44, 1.9, dcd > 0 ? 0.42 : 1);
        if (dcd > 0) {
          ctx.fillStyle = 'rgba(6,5,10,0.72)';
          ctx.fillRect(sx + 2, sockY + 2, sockSize - 4, sockSize - 4);
          pxText(ctx, dcd.toFixed(1), sx + sockSize * 0.5, sockY + sockSize * 0.36, 1.1, '#f4d082', 'center');
        }
        pxText(ctx, sLabels[4], sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, '#c9b489', 'center');
        addHit(sx, sockY, sockSize, sockSize, () => {
          const mv = getMoveInput();
          const dx = mv[0] || (aimNow.x - h.x), dz = mv[1] || (aimNow.z - h.z);
          triggerHeroDodge(dx, dz);
        }, { title: '幽影闪避 [Space]', body: '短暂无敌冲刺并脱困。' });
      } else {
        const pots = h.potions || 0;
        drawSocketFrame(ctx, sx, sockY, sockSize, { active: hov && pots > 0, border: pots > 0 ? '#a14343' : '#3a2d20' });
        drawPxIcon(ctx, 'skPotion', sx + sockSize * 0.5, sockY + sockSize * 0.44, 1.9, pots > 0 ? 1 : 0.35);
        pxText(ctx, 'x' + pots, sx + sockSize - 4, sockY + 3, 0.95, pots > 0 ? '#ff8b8b' : '#6c5a5a', 'right');
        pxText(ctx, sLabels[5], sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, '#c9b489', 'center');
        addHit(sx, sockY, sockSize, sockSize, () => useHealthPotion(), {
          title: '血瓶 [R / 4]',
          body: '立即恢复 48% 最大生命 (剩余 ' + pots + '/' + h.maxPotions + ')',
        });
      }
    }

    const uBtn = compact ? 28 : 32;
    const uGap = 4;
    const utilX = Math.min(rightOrbCX + orbDia * 0.5 + 8, U.W - padR - uBtn - 8);
    const utilTopY = botY - (uBtn * 2 + uGap);
    const bagNew = h.bag && h.bag.length > 0;
    const nearForge = !!(G.forge && Math.hypot(h.x - G.forge.x, h.z - G.forge.z) < 4.5);

    if (utilX >= rightOrbCX + orbDia * 0.5 + 2) {
      drawSocketFrame(ctx, utilX, utilTopY, uBtn, { active: U.invOpen || isHover(utilX, utilTopY, uBtn, uBtn) });
      drawPxIcon(ctx, 'bag', utilX + uBtn * 0.5, utilTopY + uBtn * 0.5, 2);
      if (bagNew) pxText(ctx, String(h.bag.length), utilX + uBtn - 3, utilTopY + 2, 0.85, '#f2cf78', 'right');
      addHit(utilX, utilTopY, uBtn, uBtn, () => { U.invOpen = !U.invOpen; if (U.invOpen) { U.forgeOpen = false; U.worldMapOpen = false; } }, {
        title: '行囊与属性 [I / Tab]',
        body: '查看角色属性、穿戴装备或分解战利品。',
      });

      const fy = utilTopY + uBtn + uGap;
      drawSocketFrame(ctx, utilX, fy, uBtn, {
        active: U.forgeOpen || (nearForge && isHover(utilX, fy, uBtn, uBtn)),
        border: nearForge ? '#c27e35' : '#3a2d20',
      });
      drawPxIcon(ctx, 'forge', utilX + uBtn * 0.5, fy + uBtn * 0.5, 2, nearForge ? 1 : 0.4);
      addHit(utilX, fy, uBtn, uBtn, () => {
        if (nearForge) { U.forgeOpen = !U.forgeOpen; if (U.forgeOpen) { U.invOpen = false; U.worldMapOpen = false; } }
        else addFloater(h.x, h.y + 1.5, h.z, '需靠近灰烬铁砧开启', '#d9984e', 1.0);
      }, {
        title: '灰烬铁砧 [E]',
        body: nearForge ? '点击打开赌博盲盒与装备强化。' : '请先返回中央安全区靠近灰烬铁砧。',
      });
    }

    drawPixelOrb(ctx, 'hp', leftOrbCX, orbCY, orbDia, h.hp, h.maxHp, U._visHp, false);
    drawPixelOrb(ctx, 'mp', rightOrbCX, orbCY, orbDia, h.mana, h.maxMana, U._visMana, U.manaDeny > 0);
  }

  function hasActiveBuffs(h) {
    if (!h || !h.buffs) return false;
    return h.buffs.warcry > 0 || h.buffs.frenzy > 0 || h.buffs.shield > 0 || h.buffs.conduit > 0;
  }

  function drawBuffRow(ctx, cx, y, h) {
    if (!hasActiveBuffs(h)) return;
    const list = [];
    if (h.buffs.warcry > 0) list.push({ nm: '战吼', t: h.buffs.warcry, c: '#f2b844' });
    if (h.buffs.frenzy > 0) list.push({ nm: '狂热', t: h.buffs.frenzy, c: '#ff7043' });
    if (h.buffs.shield > 0) list.push({ nm: '铁壁', t: h.buffs.shield, c: '#8ab8ff' });
    if (h.buffs.conduit > 0) list.push({ nm: '电涌', t: h.buffs.conduit, c: '#5cf2ff' });
    const bw = 62, gap = 6;
    const startX = cx - (list.length * bw + (list.length - 1) * gap) * 0.5;
    for (let i = 0; i < list.length; i++) {
      const b = list[i], bx = startX + i * (bw + gap);
      drawGothicPanel(ctx, bx, y, bw, 18, { border: b.c, noRivets: true });
      textC(ctx, b.nm + ' ' + Math.ceil(b.t) + 's', bx + bw * 0.5, y + 9, 10.5, b.c, 'center', '700');
    }
  }

  // ---------------- Modals: Skill Altar, Ash Forge, Inventory, Pause ----------------
  function drawPauseModal(ctx) {
    if (!G.paused || U.invOpen || U.forgeOpen || U.worldMapOpen || (G.hero && G.hero.skillChoice) || G.phase !== 'play') return;
    ctx.fillStyle = 'rgba(4, 3, 7, 0.52)';
    ctx.fillRect(0, 0, U.W, U.H);
    const sf = safeInsets();
    const safeH = U.H - sf[1] - sf[3] - 16;
    const pw = Math.min(340, U.W - sf[0] - sf[2] - 24);
    const ph = Math.min(180, safeH);
    const px = sf[0] + (U.W - sf[0] - sf[2] - pw) * 0.5;
    const py = sf[1] + (U.H - sf[1] - sf[3] - ph) * 0.5;
    drawGothicPanel(ctx, px, py, pw, ph, { border: '#c7933e', glow: true, cornerSize: 9 });
    textC(ctx, '✦ 游戏已暂停 ✦', px + pw * 0.5, py + ph * 0.28, 18, '#f5d284', 'center', '700');
    textC(ctx, '可在右上角随时切换静音、暂停或横屏旋转', px + pw * 0.5, py + ph * 0.49, 11.5, '#bfb093', 'center');
    const bw = 156, bh = 36, bx = px + pw * 0.5 - bw * 0.5, by = py + ph - 50;
    const hov = isHover(bx, by, bw, bh);
    drawGothicPanel(ctx, bx, by, bw, bh, { border: hov ? '#ffe082' : '#9c7131' });
    textC(ctx, '继续战斗 [P]', bx + bw * 0.5, by + bh * 0.5, 13.5, '#ffe394', 'center', '700');
    addHit(bx, by, bw, bh, () => { G.paused = false; });
  }

  function drawSkillAltarModal(ctx) {
    const h = G.hero;
    if (!h || !h.skillChoice) return;
    const ch = h.skillChoice;

    ctx.fillStyle = 'rgba(4, 3, 7, 0.76)';
    ctx.fillRect(0, 0, U.W, U.H);

    const sf = safeInsets(), padL = sf[0], padT = sf[1], padR = sf[2], padB = sf[3];
    const safeH = U.H - padT - padB - 16;
    const pw = Math.min(700, U.W - padL - padR - 24);
    const ph = Math.min(ch.replaceCard ? 365 : 350, safeH);
    const tight = ph < 310;
    const px = padL + (U.W - padL - padR - pw) * 0.5;
    const py = padT + (U.H - padT - padB - ph) * 0.5;
    drawGothicPanel(ctx, px, py, pw, ph, { border: '#c7933e', glow: true, cornerSize: 10 });

    if (ch.replaceCard) {
      const rc = ch.replaceCard;
      const rcId = typeof rc === 'string' ? rc : rc.id;
      const rcSk = SKILLS[rcId];
      textC(ctx, '✦ 技能槽位已满 · 选择替换的槽位 ✦', px + pw * 0.5, py + (tight ? 20 : 26), tight ? 15 : 17, '#ffcf6e', 'center', '700');
      textC(ctx, '时间已暂停 · 待学习：' + (rcSk ? rcSk.name : rcId) + ' (Lv.1) · 点击选中槽位，再次点击确认 [1/2/3]', px + pw * 0.5, py + (tight ? 40 : 50), tight ? 11 : 12, '#d6c6a5', 'center');

      const cw = (pw - 56) / 3;
      const cy = py + (tight ? 54 : 76), chH = ph - (tight ? 102 : 138);
      const keyTags = ['RMB/1', 'Q/2', 'F/3'];
      for (let i = 0; i < 3; i++) {
        const sx = px + 18 + i * (cw + 10);
        const cur = h.skillSlots[i];
        const curSk = cur ? SKILLS[cur.id] : null;
        const sel = ch.replaceIdx === i;
        const hov = isHover(sx, cy, cw, chH);
        drawGothicPanel(ctx, sx, cy, cw, chH, {
          border: sel ? '#ff9f68' : (hov ? '#ffd06b' : '#735428'),
          topBg: sel ? 'rgba(56,30,18,0.98)' : (hov ? 'rgba(42,30,22,0.96)' : 'rgba(20,16,24,0.95)'),
          glow: sel,
        });
        textC(ctx, '槽位 ' + (i + 1) + ' [' + keyTags[i] + ']' + (sel ? ' ★' : ''), sx + cw * 0.5, cy + 15, 11.5, sel ? '#ffd4a3' : '#bda478', 'center', sel ? '700' : '600');
        if (curSk) {
          const sock = tight ? 36 : 46;
          drawSocketFrame(ctx, sx + cw * 0.5 - sock * 0.5, cy + (tight ? 25 : 33), sock, { active: sel || hov });
          drawPxIcon(ctx, curSk.icon, sx + cw * 0.5, cy + (tight ? 43 : 56), 2);
          textC(ctx, curSk.name + ' (Lv.' + (cur.rank || 1) + ')', sx + cw * 0.5, cy + (tight ? 72 : 94), tight ? 12 : 13.5, '#f2d28b', 'center', '700');
          textC(ctx, '替换为 -> ' + (rcSk ? rcSk.name : rcId), sx + cw * 0.5, cy + (tight ? 91 : 116), 11, '#ff8e70', 'center');
          if (chH >= 158) {
            const dtxt = typeof curSk.desc === 'function' ? curSk.desc(cur.rank || 1) : (curSk.desc || '');
            drawWrappedText(ctx, dtxt, sx + 12, cy + (tight ? 108 : 135), cw - 24, 14, 10.5, '#9f9482');
          }
        }
        const ctaH = tight ? 22 : 26, ctaW = cw - 20, ctaX = sx + 10, ctaY = cy + chH - ctaH - 7;
        if (sel) {
          drawGothicPanel(ctx, ctaX, ctaY, ctaW, ctaH, {
            border: '#ff9f68',
            topBg: 'rgba(125, 52, 22, 0.92)',
            botBg: 'rgba(68, 25, 10, 0.95)',
            glow: true,
            noRivets: true,
          });
          textC(ctx, '再次点击 · 确认替换', sx + cw * 0.5, ctaY + ctaH * 0.5, 11.5, '#ffe0b8', 'center', '700');
        } else {
          textC(ctx, '点击选中此槽位', sx + cw * 0.5, ctaY + ctaH * 0.5, 11, '#9c8564', 'center', '600');
        }
        addHit(sx, cy, cw, chH, () => selectOrConfirmReplaceSlot(i));
      }

      const bw = 148, bh = tight ? 30 : 34, bx = px + pw * 0.5 - bw * 0.5, by = py + ph - bh - 10;
      const bhov = isHover(bx, by, bw, bh);
      drawGothicPanel(ctx, bx, by, bw, bh, { border: bhov ? '#f0c467' : '#785a2c' });
      textC(ctx, '返回三选一 [Esc]', bx + bw * 0.5, by + bh * 0.5, 12.5, '#e8d7b2', 'center', '600');
      addHit(bx, by, bw, bh, () => cancelReplaceSkill());
      return;
    }

    textC(ctx, '✦ 晋升 Lv.' + h.lvl + ' · 暗黑技能祭坛 ✦', px + pw * 0.5, py + (tight ? 20 : 26), tight ? 15.5 : 18, '#f6d17a', 'center', '700');
    textC(ctx, '时间已暂停 · 点击选中技能，再次点击确认 [1 / 2 / 3]', px + pw * 0.5, py + (tight ? 40 : 50), tight ? 11.5 : 12.5, '#bfb093', 'center');

    const cards = ch.cards || [];
    const hasEmptySlot = !!(h.skillSlots && h.skillSlots.some(s => !s));
    const cw = (pw - 56) / 3;
    const cy = py + (tight ? 54 : 72), chH = ph - (tight ? 68 : 92);
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const cid = typeof card === 'string' ? card : card.id;
      const sk = SKILLS[cid];
      if (!sk) continue;
      const nextRk = card.nextRank || card.rank || 1;
      const isUp = nextRk > 1;
      const sx = px + 18 + i * (cw + 10);
      const sel = ch.selectedIdx === i;
      const hov = isHover(sx, cy, cw, chH);

      drawGothicPanel(ctx, sx, cy, cw, chH, {
        border: sel ? '#ffe278' : (hov ? '#d4a348' : (isUp ? '#9c6a27' : '#5e4726')),
        topBg: sel ? 'rgba(54, 39, 20, 0.98)' : (hov ? 'rgba(34, 26, 20, 0.96)' : 'rgba(18, 15, 22, 0.96)'),
        glow: sel,
      });

      pxText(ctx, '[' + (i + 1) + ']', sx + 8, cy + 8, 1, sel ? '#ffe890' : '#9c8b6d', 'left');
      if (sel) textC(ctx, '★ 已选中', sx + 34, cy + 13, 10.5, '#ffe890', 'left', '700');
      const badge = isUp ? '升级 Lv.' + (nextRk - 1) + '->' + nextRk : '新技能';
      textC(ctx, badge, sx + cw - 8, cy + 13, 11, isUp ? '#ffd166' : '#7ae0ff', 'right', '700');

      const sock = tight ? 38 : 50;
      drawSocketFrame(ctx, sx + cw * 0.5 - sock * 0.5, cy + (tight ? 23 : 31), sock, { active: sel || hov || isUp });
      drawPxIcon(ctx, sk.icon, sx + cw * 0.5, cy + (tight ? 42 : 56), 2);

      textC(ctx, sk.name, sx + cw * 0.5, cy + (tight ? 74 : 98), tight ? 13 : 14.5, '#f5d996', 'center', '700');
      textC(ctx, '法力 ' + sk.mana + ' · 冷却 ' + sk.cd + 's', sx + cw * 0.5, cy + (tight ? 91 : 118), 11, '#7cbdff', 'center');

      const descTxt = typeof sk.desc === 'function' ? sk.desc(nextRk) : (sk.desc || '');
      drawWrappedText(ctx, descTxt, sx + 12, cy + (tight ? 108 : 138), cw - 24, tight ? 14 : 16, tight ? 10.5 : 11.5, '#d8ccb4');

      const ctaH = tight ? 24 : 28, ctaW = cw - 20, ctaX = sx + 10, ctaY = cy + chH - ctaH - 8;
      if (sel) {
        drawGothicPanel(ctx, ctaX, ctaY, ctaW, ctaH, {
          border: '#ffe078',
          topBg: 'rgba(120, 76, 20, 0.92)',
          botBg: 'rgba(66, 38, 10, 0.95)',
          glow: true,
          noRivets: true,
        });
        const cTxt = isUp ? '再次点击 · 确认升级' : (hasEmptySlot ? '再次点击 · 确认习得' : '再次点击 · 选择替换');
        textC(ctx, cTxt, sx + cw * 0.5, ctaY + ctaH * 0.5, tight ? 11 : 11.5, '#fff0b3', 'center', '700');
      } else {
        textC(ctx, isUp ? '点击选中 · 强化技能' : '点击选中 · 习得技能', sx + cw * 0.5, ctaY + ctaH * 0.5, 11.5, hov ? '#f0cf88' : '#b89450', 'center', '600');
      }

      addHit(sx, cy, cw, chH, () => selectOrConfirmSkillCard(i));
    }
  }

  function drawForgeModal(ctx) {
    if (!U.forgeOpen || !G.hero) return;
    const h = G.hero;
    const sf = safeInsets(), padL = sf[0], padT = sf[1], padR = sf[2], padB = sf[3];
    const safeH = U.H - padT - padB - 16;
    const pw = Math.min(620, U.W - padL - padR - 24);
    const ph = Math.min(370, safeH);
    const tight = ph < 320;
    const px = padL + (U.W - padL - padR - pw) * 0.5;
    const py = padT + (U.H - padT - padB - ph) * 0.5;

    drawGothicPanel(ctx, px, py, pw, ph, { border: '#d48735', glow: true, cornerSize: 10 });
    textC(ctx, '✦ 灰烬铁砧 · 神秘铸造 ✦', px + pw * 0.5, py + (tight ? 19 : 24), tight ? 15 : 17, '#ffbe66', 'center', '700');

    const cxBtn = px + pw - 32, cyBtn = py + 8;
    drawSocketFrame(ctx, cxBtn, cyBtn, 24, { active: isHover(cxBtn, cyBtn, 24, 24) });
    pxText(ctx, 'X', cxBtn + 12, cyBtn + 6, 1.15, '#e8c488', 'center');
    addHit(cxBtn, cyBtn, 24, 24, () => { U.forgeOpen = false; });

    const lw = Math.floor(pw * 0.42) - 16, lx = px + 14, ly = py + (tight ? 38 : 50), lh = ph - (tight ? 48 : 64);
    drawGothicPanel(ctx, lx, ly, lw, lh, { border: '#755229', noRivets: true });
    textC(ctx, '古旧赌博盲盒', lx + lw * 0.5, ly + (tight ? 16 : 22), 13.5, '#f2cc7e', 'center', '700');
    const iconBox = tight ? 40 : 52;
    drawSocketFrame(ctx, lx + lw * 0.5 - iconBox * 0.5, ly + (tight ? 30 : 42), iconBox, { active: true });
    drawPxIcon(ctx, 'forge', lx + lw * 0.5, ly + (tight ? 50 : 68), 2);
    textC(ctx, '随机铸造高阶装备', lx + lw * 0.5, ly + (tight ? 84 : 110), 11.5, '#cbbba0', 'center');
    textC(ctx, '较高概率出产稀有 / 暗金', lx + lw * 0.5, ly + (tight ? 100 : 128), 11, '#e89d41', 'center');

    const gambleCost = 80 + G.level * 35;
    const canGam = G.gold >= gambleCost;
    const gbh = tight ? 32 : 38;
    const gbx = lx + 16, gby = ly + (tight ? 116 : 154), gbw = lw - 32;
    const ghov = isHover(gbx, gby, gbw, gbh);
    drawGothicPanel(ctx, gbx, gby, gbw, gbh, {
      border: canGam ? (ghov ? '#ffe082' : '#d6993e') : '#4a3d2e',
      topBg: canGam ? 'rgba(65,38,18,0.95)' : 'rgba(24,20,24,0.95)',
    });
    textC(ctx, '赌博 (' + gambleCost + ' 金)', gbx + gbw * 0.5, gby + gbh * 0.5, 12.5, canGam ? '#ffd770' : '#7a6c5e', 'center', '700');
    addHit(gbx, gby, gbw, gbh, () => {
      const ok = gambleItem();
      if (ok) {
        const last = G.loot[G.loot.length - 1];
        const it = last && last.item;
        U._gambleMsg = it
          ? { name: '铸出: ' + itemDisplayName(it), col: RARITY[it.rarity] ? RARITY[it.rarity].color : '#ffd260' }
          : { name: '铸造成功！', col: '#ffd260' };
      } else {
        U._gambleMsg = { name: '金币不足', col: '#ff6e6e' };
      }
    });

    if (U._gambleMsg) {
      textC(ctx, U._gambleMsg.name, lx + lw * 0.5, gby + gbh + 18, 11, U._gambleMsg.col, 'center', '700');
    }
    pxText(ctx, 'GOLD: ' + G.gold, lx + lw * 0.5, ly + lh - 18, 1.1, '#f2c85b', 'center');

    const rx = lx + lw + 12, rw = pw - lw - 40;
    drawGothicPanel(ctx, rx, ly, rw, lh, { border: '#755229', noRivets: true });
    textC(ctx, '装备精炼强化 (+1 ~ +5)', rx + rw * 0.5, ly + (tight ? 16 : 22), 13.5, '#f2cc7e', 'center', '700');

    const slots = ['weapon', 'shield', 'armor', 'helm'];
    const rowTop = ly + (tight ? 32 : 40);
    const rowGap = 4;
    const rowH = Math.max(40, Math.min(58, Math.floor((lh - (rowTop - ly) - 8 - rowGap * 3) / 4)));
    for (let i = 0; i < slots.length; i++) {
      const sl = slots[i];
      const ry = rowTop + i * (rowH + rowGap);
      const it = h.equip ? h.equip[sl] : null;
      drawGothicPanel(ctx, rx + 8, ry, rw - 16, rowH, { border: '#4e3b24', noRivets: true });
      if (it) {
        const rc = RARITY[it.rarity] ? RARITY[it.rarity].color : '#d9cfb8';
        const enh = it.enhance || 0;
        const cost = 60 + enh * 55;
        textC(ctx, itemDisplayName(it), rx + 16, ry + rowH * 0.32, 12, rc, 'left', '700');
        textC(ctx, itemSummary(it), rx + 16, ry + rowH * 0.68, 10, '#a89c86', 'left');

        const ebw = 82, ebh = Math.min(32, rowH - 10), ebx = rx + rw - ebw - 14, eby = ry + (rowH - ebh) * 0.5;
        const maxOut = enh >= 5;
        const canEnh = !maxOut && G.gold >= cost;
        const ehov = isHover(ebx, eby, ebw, ebh);
        drawGothicPanel(ctx, ebx, eby, ebw, ebh, {
          border: maxOut ? '#6d5e3a' : (canEnh ? (ehov ? '#ffd978' : '#b57b2d') : '#45382c'),
          noRivets: true,
        });
        textC(ctx, maxOut ? '已满级' : ('强化 ' + cost + '金'), ebx + ebw * 0.5, eby + ebh * 0.5, 11, maxOut ? '#a89668' : (canEnh ? '#ffe08a' : '#7a6c5e'), 'center', '700');
        addHit(ebx, eby, ebw, ebh, () => {
          enhanceEquipped(sl);
        });
      } else {
        textC(ctx, (SLOT_NAME[sl] || sl) + ' · 未穿戴', rx + 16, ry + rowH * 0.5, 11.5, '#695d4f', 'left');
      }
    }
  }

  function drawInventoryModal(ctx) {
    if (!U.invOpen || !G.hero) return;
    const h = G.hero;
    validateInvState(h);

    ctx.fillStyle = 'rgba(4, 3, 7, 0.72)';
    ctx.fillRect(0, 0, U.W, U.H);

    const sf = safeInsets(), padL = sf[0], padT = sf[1], padR = sf[2], padB = sf[3];
    const safeH = U.H - padT - padB - 16;
    const pw = Math.min(760, U.W - padL - padR - 20);
    const ph = Math.min(440, safeH);
    const tight = ph < 365 || pw < 620;
    const px = padL + (U.W - padL - padR - pw) * 0.5;
    const py = padT + (U.H - padT - padB - ph) * 0.5;

    drawGothicPanel(ctx, px, py, pw, ph, { border: '#a37736', glow: true, cornerSize: 10 });

    // Header Bar: Tabs + Auto-Equip Toggle + Close
    const hdrH = tight ? 28 : 32;
    const hdrY = py + 8;
    const eqSkillCount = h.skillSlots ? h.skillSlots.filter(Boolean).length : 0;
    const tabs = [
      { id: 'gear', label: '装备与行囊' },
      { id: 'skills', label: '已装技能 (' + eqSkillCount + '/3)' },
    ];
    let txCur = px + 12;
    for (const tb of tabs) {
      const tw = tb.id === 'skills' ? (tight ? 114 : 128) : (tight ? 98 : 112);
      const act = U.invTab === tb.id;
      const hov = isHover(txCur, hdrY, tw, hdrH);
      drawGothicPanel(ctx, txCur, hdrY, tw, hdrH, {
        border: act ? '#ffd670' : (hov ? '#b38945' : '#574225'),
        topBg: act ? 'rgba(66, 46, 22, 0.96)' : 'rgba(20, 16, 24, 0.94)',
        noRivets: true,
      });
      textC(ctx, tb.label, txCur + tw * 0.5, hdrY + hdrH * 0.5, tight ? 11.5 : 12.5, act ? '#ffe596' : '#baa888', 'center', act ? '700' : '600');
      addHit(txCur, hdrY, tw, hdrH, () => {
        if (U.invTab !== tb.id) {
          U.invTab = tb.id;
          U.invConfirm = null;
          U.invSel = tb.id === 'skills' ? { kind: 'skill', slotIdx: 0 } : null;
          validateInvState(h);
          sfx('uiClick', h.x, h.z, 0.45);
        }
      });
      txCur += tw + 8;
    }

    const cxBtn = px + pw - 32, cyBtn = py + 8;
    if (U.invTab === 'gear') {
      const aeOn = G.autoEquip !== false;
      const aeW = tight ? 96 : 108;
      const aeX = cxBtn - aeW - 8;
      const aeHov = isHover(aeX, hdrY, aeW, hdrH);
      drawGothicPanel(ctx, aeX, hdrY, aeW, hdrH, {
        border: aeOn ? (aeHov ? '#8ff2a8' : '#4a9e60') : (aeHov ? '#b39562' : '#524436'),
        topBg: aeOn ? 'rgba(22, 46, 28, 0.95)' : 'rgba(24, 21, 28, 0.94)',
        noRivets: true,
      });
      textC(ctx, '自动换装: ' + (aeOn ? '开' : '关'), aeX + aeW * 0.5, hdrY + hdrH * 0.5, tight ? 11 : 12, aeOn ? '#8bf2a6' : '#a89982', 'center', '700');
      addHit(aeX, hdrY, aeW, hdrH, () => {
        G.autoEquip = !(G.autoEquip !== false);
        sfx('uiClick', h.x, h.z, 0.5);
        addFloater(h.x, h.y + 1.8, h.z, '拾取自动换装: ' + (G.autoEquip ? '开启' : '关闭'), G.autoEquip ? '#8bf2a6' : '#cbb892', 1.0);
      }, {
        title: '拾取自动换装开关',
        body: '开启时捡到战力更高的地面装备会自动穿戴；\n关闭时所有拾取装备均放入背包，需手动确认更换。',
      });
    }

    drawSocketFrame(ctx, cxBtn, cyBtn, 24, { active: isHover(cxBtn, cyBtn, 24, 24) });
    pxText(ctx, 'X', cxBtn + 12, cyBtn + 6, 1.15, '#e8c488', 'center');
    addHit(cxBtn, cyBtn, 24, 24, () => { U.invOpen = false; U.invConfirm = null; });

    const ly = py + hdrH + (tight ? 14 : 18);
    const lh = ph - (ly - py) - (tight ? 10 : 12);
    const st = h.stats || {};

    if (U.invTab === 'skills') {
      const gapS = 10;
      const lwS = Math.floor((pw - 24 - gapS) * 0.43);
      const lxS = px + 12;
      const rxS = lxS + lwS + gapS;
      const rwS = pw - 24 - lwS - gapS;

      drawGothicPanel(ctx, lxS, ly, lwS, lh, { border: '#5c4627', noRivets: true });
      textC(ctx, '已装备主动技能槽位', lxS + 12, ly + 14, 12, '#e8c67a', 'left', '700');

      const cdr = st.cdr || 1;
      const keyTags = ['RMB/1', 'Q/2', 'F/3'];
      const slotTop = ly + 26;
      const slotFoot = 28;
      const slotGap = 5;
      const slotH = Math.max(46, Math.floor((lh - (slotTop - ly) - slotFoot - slotGap * 2) / 3));
      const selIdx = (U.invSel && U.invSel.kind === 'skill') ? clamp(U.invSel.slotIdx, 0, 2) : 0;

      for (let i = 0; i < 3; i++) {
        const sy = slotTop + i * (slotH + slotGap);
        const sl = h.skillSlots ? h.skillSlots[i] : null;
        const sk = sl && SKILLS[sl.id] ? SKILLS[sl.id] : null;
        const sel = selIdx === i;
        const hov = isHover(lxS + 8, sy, lwS - 16, slotH);
        drawGothicPanel(ctx, lxS + 8, sy, lwS - 16, slotH, {
          border: sel ? '#ffd870' : (hov ? '#a88446' : (sk ? '#574328' : '#33281d')),
          topBg: sel ? 'rgba(54, 40, 22, 0.96)' : 'rgba(18, 15, 22, 0.94)',
          glow: sel,
          noRivets: true,
        });
        const icSz = Math.min(36, slotH - 12);
        const icX = lxS + 14, icY = sy + (slotH - icSz) * 0.5;
        drawSocketFrame(ctx, icX, icY, icSz, { active: sel || !!sk, border: sk ? sk.col : '#3a2d20' });
        if (sk) {
          drawPxIcon(ctx, sk.icon, icX + icSz * 0.5, icY + icSz * 0.5, icSz >= 34 ? 2 : 1.5);
          textC(ctx, sk.name, icX + icSz + 10, sy + slotH * 0.34, tight ? 12 : 13, sk.col || '#f5d996', 'left', '700');
          textC(ctx, 'Lv.' + (sl.rank || 1) + '/5', lxS + lwS - 16, sy + slotH * 0.34, 11, '#ffd466', 'right', '700');
          const effCd = (sk.cd * cdr).toFixed(1);
          textC(ctx, '[' + keyTags[i] + '] · 耗蓝 ' + sk.mana + ' · ' + effCd + 's', icX + icSz + 10, sy + slotH * 0.70, 10.5, '#b6aa94', 'left');
        } else {
          pxText(ctx, String(i + 1), icX + icSz * 0.5, icY + icSz * 0.5 - 3, 1.1, '#615342', 'center');
          textC(ctx, '槽位 ' + (i + 1) + ' [' + keyTags[i] + '] · 未解锁', icX + icSz + 10, sy + slotH * 0.36, 11.5, '#7a6c5a', 'left', '600');
          textC(ctx, '升级后于技能祭坛习得', icX + icSz + 10, sy + slotH * 0.70, 10, '#5c5042', 'left');
        }
        addHit(lxS + 8, sy, lwS - 16, slotH, () => {
          U.invSel = { kind: 'skill', slotIdx: i };
          sfx('uiClick', h.x, h.z, 0.45);
        });
      }
      textC(
        ctx,
        '技能增伤 +' + Math.round((st.skillBonus || 0) * 100) + '% · 冷却缩减 ' + Math.round((1 - cdr) * 100) + '%',
        lxS + lwS * 0.5, ly + lh - 13, 10.5, '#cbb68e', 'center'
      );

      // Right: Selected Skill Full Detail Panel
      drawGothicPanel(ctx, rxS, ly, rwS, lh, { border: '#6e522b', noRivets: true });
      const curSl = h.skillSlots ? h.skillSlots[selIdx] : null;
      const curSk = curSl && SKILLS[curSl.id] ? SKILLS[curSl.id] : null;
      if (curSk) {
        const rk = curSl.rank || 1;
        const effCd = (curSk.cd * cdr).toFixed(1);
        drawSocketFrame(ctx, rxS + 14, ly + 14, 44, { active: true, border: curSk.col });
        drawPxIcon(ctx, curSk.icon, rxS + 36, ly + 36, 2);
        textC(ctx, curSk.name, rxS + 68, ly + 26, tight ? 15 : 16.5, curSk.col || '#ffd880', 'left', '700');
        textC(ctx, '槽位 ' + (selIdx + 1) + ' [' + keyTags[selIdx] + '] · Lv.' + rk + ' / 5', rxS + 68, ly + 47, 11.5, '#e8d4a6', 'left');

        const chipY = ly + 66;
        const chips = [
          ['消耗: ' + curSk.mana + ' 法力', '#79beff'],
          ['基础冷却: ' + curSk.cd.toFixed(1) + 's', '#cbb894'],
          ['实际冷却: ' + effCd + 's', cdr < 0.99 ? '#8ff2a8' : '#e6d5b2'],
        ];
        const chipW = Math.floor((rwS - 36) / 3);
        for (let c = 0; c < chips.length; c++) {
          const cxC = rxS + 14 + c * (chipW + 4);
          drawGothicPanel(ctx, cxC, chipY, chipW, 24, { border: '#473621', noRivets: true });
          textC(ctx, chips[c][0], cxC + chipW * 0.5, chipY + 12, 10.5, chips[c][1], 'center', '600');
        }

        const effY = chipY + 38;
        textC(ctx, '当前效果 (Lv.' + rk + ')', rxS + 14, effY, 12, '#f0ce82', 'left', '700');
        const curDesc = typeof curSk.desc === 'function' ? curSk.desc(rk) : (curSk.desc || '');
        drawWrappedText(ctx, curDesc, rxS + 14, effY + 18, rwS - 28, tight ? 15 : 17, tight ? 11.5 : 12.5, '#dfd3bc');

        const nxtY = effY + (tight ? 62 : 76);
        textC(ctx, rk < 5 ? ('下一级预览 (Lv.' + (rk + 1) + ')') : '已达最高等级', rxS + 14, nxtY, 12, rk < 5 ? '#7ae0ff' : '#ffd466', 'left', '700');
        const nxtDesc = rk < 5
          ? (typeof curSk.desc === 'function' ? curSk.desc(rk + 1) : '')
          : '★ 该技能已强化至满级 (Lv.5)，后续升级祭坛将提供其他未满级技能。';
        drawWrappedText(ctx, nxtDesc, rxS + 14, nxtY + 18, rwS - 28, tight ? 15 : 17, tight ? 11 : 12, rk < 5 ? '#b9d4e3' : '#d6b66f');

        const elemTxt = '面板伤害加成: 基础攻击 ' + Math.round(st.dmg || 0)
          + (st.skillBonus ? ' · 技能 +' + Math.round(st.skillBonus * 100) + '%' : '')
          + (st.fireDmg ? ' · 火 +' + Math.round(st.fireDmg * 100) + '%' : '')
          + (st.shockDmg ? ' · 雷 +' + Math.round(st.shockDmg * 100) + '%' : '')
          + (st.frostDmg ? ' · 冰 +' + Math.round(st.frostDmg * 100) + '%' : '');
        textC(ctx, elemTxt, rxS + 14, ly + lh - 14, 10.5, '#a89a82', 'left');
      } else {
        textC(ctx, '槽位 ' + (selIdx + 1) + ' [' + keyTags[selIdx] + '] · 空槽位', rxS + 14, ly + 22, 14, '#e6c57a', 'left', '700');
        drawWrappedText(
          ctx,
          '升级触发「暗黑技能祭坛」三选一时可自由习得新技能（最多装备 3 个主动技能，满槽后可二步确认替换任意槽位）。',
          rxS + 14, ly + 44, rwS - 28, tight ? 15 : 17, 11.5, '#cfc1a7'
        );
        textC(ctx, '技能池总览 (共 ' + SKILL_IDS.length + ' 种)', rxS + 14, ly + 90, 11.5, '#b89f6d', 'left', '700');
        const rowTop = ly + 108;
        const colW = Math.floor((rwS - 34) / 2);
        const rStep = Math.floor((lh - 116) / 4);
        for (let k = 0; k < SKILL_IDS.length; k++) {
          const sk = SKILLS[SKILL_IDS[k]];
          const col = k % 2, row = Math.floor(k / 2);
          const sx = rxS + 14 + col * (colW + 6);
          const sy = rowTop + row * rStep;
          const eqSlot = h.skillSlots ? h.skillSlots.findIndex(s => s && s.id === sk.id) : -1;
          drawGothicPanel(ctx, sx, sy, colW, Math.max(28, rStep - 5), { border: eqSlot >= 0 ? sk.col : '#3e3020', noRivets: true });
          textC(ctx, sk.name + (eqSlot >= 0 ? ' [已装]' : ''), sx + 8, sy + Math.max(28, rStep - 5) * 0.5, 11, sk.col || '#ddd', 'left', eqSlot >= 0 ? '700' : '600');
          textC(ctx, sk.mana + '蓝/' + sk.cd + 's', sx + colW - 8, sy + Math.max(28, rStep - 5) * 0.5, 10, '#8ca8c4', 'right');
        }
      }
      return;
    }

    // Tab 0: 'gear' -> 3-column layout (Core Stats + Equipped Slots | 4x4 Bag | Detail & 2-Step Swap/Salvage Confirm)
    const iw = pw - 24;
    const colGap = 8;
    const cw1 = Math.floor(iw * 0.29);
    const cw2 = Math.floor(iw * 0.35);
    const cw3 = iw - cw1 - cw2 - colGap * 2;
    const x1 = px + 12, x2 = x1 + cw1 + colGap, x3 = x2 + cw2 + colGap;

    // Column 1: Core Stats & Clickable Equipped Gear Slots
    drawGothicPanel(ctx, x1, ly, cw1, lh, { border: '#5c4627', noRivets: true });
    const statLines = [
      ['攻击力', Math.round(st.dmg || 0), '#f2b866'],
      ['护甲', Math.round(st.armor || 0), '#9bb8d4'],
      ['生命', Math.round(h.maxHp || 0), '#eb6565'],
      ['法力', Math.round(h.maxMana || 0), '#69abff'],
      ['暴击', Math.round((st.crit || 0) * 100) + '%', '#ffd466'],
      ['回蓝', (h.manaRegen || 0).toFixed(1) + '/s', '#8ad2ff'],
      ['减CD', Math.round((1 - (st.cdr || 1)) * 100) + '%', '#b39cff'],
      ['吸血', Math.round((st.lifesteal || 0) * 100) + '%', '#ff8080'],
    ];
    const stStep = tight ? 16 : 19;
    const halfSt = (cw1 - 16) * 0.5;
    for (let i = 0; i < statLines.length; i++) {
      const col = i % 2, row = Math.floor(i / 2);
      const sx = x1 + 8 + col * (halfSt + 4);
      const sy = ly + 12 + row * stStep;
      textC(ctx, statLines[i][0], sx, sy, tight ? 10 : 10.5, '#9e9078', 'left');
      textC(ctx, String(statLines[i][1]), sx + halfSt - 4, sy, tight ? 10.5 : 11, statLines[i][2], 'right', '700');
    }

    const eqLabelY = ly + 12 + stStep * 4 + (tight ? 5 : 8);
    textC(ctx, '已穿戴装备 (点选看详情)', x1 + 8, eqLabelY, 11, '#deb466', 'left', '700');
    const slots = ['weapon', 'shield', 'armor', 'helm'];
    const eqTop = eqLabelY + 11;
    const eqGap = 4;
    const eqH = Math.max(34, Math.min(54, Math.floor((lh - (eqTop - ly) - 6 - eqGap * 3) / 4)));
    for (let i = 0; i < slots.length; i++) {
      const sl = slots[i], ry = eqTop + i * (eqH + eqGap);
      const it = h.equip ? h.equip[sl] : null;
      const isSel = U.invSel && U.invSel.kind === 'equip' && U.invSel.slot === sl;
      const hov = isHover(x1 + 6, ry, cw1 - 12, eqH);
      drawGothicPanel(ctx, x1 + 6, ry, cw1 - 12, eqH, {
        border: isSel ? '#ffe078' : (hov && it ? '#c99c49' : '#4a3822'),
        topBg: isSel ? 'rgba(52, 38, 20, 0.96)' : undefined,
        glow: isSel,
        noRivets: true,
      });
      if (it) {
        const rc = RARITY[it.rarity] ? RARITY[it.rarity].color : '#ddd';
        textC(ctx, itemDisplayName(it), x1 + 12, ry + eqH * 0.34, tight ? 10.5 : 11.5, rc, 'left', '700');
        textC(ctx, (SLOT_NAME[sl] || sl) + ' · 战力 ' + (it.power || 0), x1 + 12, ry + eqH * 0.72, 9.5, '#a89c86', 'left');
        addHit(x1 + 6, ry, cw1 - 12, eqH, () => selectInvEquip(sl), { item: it, eqSlot: null });
      } else {
        textC(ctx, (SLOT_NAME[sl] || sl) + ' · 空', x1 + 12, ry + eqH * 0.5, 10.5, '#594e40', 'left');
        addHit(x1 + 6, ry, cw1 - 12, eqH, () => selectInvEquip(sl));
      }
    }

    // Column 2: 4x4 Bag Grid (Click to Inspect, NEVER instant swap!)
    drawGothicPanel(ctx, x2, ly, cw2, lh, { border: '#5c4627', noRivets: true });
    textC(ctx, '背包 (' + h.bag.length + '/16)', x2 + 10, ly + 14, 11.5, '#e8c67a', 'left', '700');
    textC(ctx, '点选查看详情', x2 + cw2 - 10, ly + 14, 10, '#9c8d74', 'right');

    const cols = 4;
    const sbh = tight ? 26 : 30;
    const cell = Math.max(32, Math.min(
      Math.floor((cw2 - 16 - (cols - 1) * 4) / cols),
      Math.floor((lh - 30 - sbh - 14 - (cols - 1) * 4) / 4)
    ));
    const gx = x2 + Math.floor((cw2 - (cols * cell + (cols - 1) * 4)) * 0.5);
    const gy = ly + 26;
    for (let i = 0; i < 16; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      const sx = gx + c * (cell + 4);
      const sy = gy + r * (cell + 4);
      const it = h.bag[i];
      const isSel = it && U.invSel && U.invSel.kind === 'bag' && U.invSel.idx === i && U.invSel.uid === it.uid;
      const hov = isHover(sx, sy, cell, cell);
      const rc = it && RARITY[it.rarity] ? RARITY[it.rarity].color : '#423322';
      drawSocketFrame(ctx, sx, sy, cell, {
        active: isSel || (hov && !!it),
        border: isSel ? '#ffe278' : (it ? rc : '#362a1d'),
      });
      if (it) {
        if (isSel || it.rarity === 'rare' || it.rarity === 'legendary') {
          ctx.fillStyle = isSel ? '#ffd670' : rc;
          ctx.globalAlpha = isSel ? 0.22 : 0.14;
          ctx.fillRect(sx + 2, sy + 2, cell - 4, cell - 4);
          ctx.globalAlpha = 1;
        }
        const iconNm = it.slot === 'helm' ? 'helm' : (it.slot === 'weapon' ? 'skSword' : (it.slot === 'shield' ? 'hand' : 'bag'));
        drawPxIcon(ctx, iconNm, sx + cell * 0.5, sy + cell * 0.40, cell >= 46 ? 2 : 1);
        const shortSlot = (SLOT_NAME[it.slot] || it.slot || '').slice(0, 2);
        textC(ctx, shortSlot, sx + cell * 0.5, sy + cell - 8, 9, rc, 'center', '700');

        const eqCur = h.equip && h.equip[it.slot];
        const diffP = (it.power || 0) - (eqCur ? (eqCur.power || 0) : 0);
        if (diffP !== 0) {
          textC(ctx, diffP > 0 ? '▲' : '▼', sx + 5, sy + 7, 8.5, diffP > 0 ? '#6ef293' : '#ff6b6b', 'left', '700');
        }
        if ((it.enhance || 0) > 0) pxText(ctx, '+' + it.enhance, sx + cell - 3, sy + 3, 0.85, '#ffd666', 'right');

        addHit(sx, sy, cell, cell, (btn) => {
          if (btn === 2) {
            selectInvBag(i);
            U.invConfirm = { action: 'salvage', bagIdx: i, uid: it.uid };
          } else {
            selectInvBag(i);
          }
        }, { item: it, eqSlot: it.slot, bagIdx: i });
      }
    }

    let lowCnt = 0, lowGold = 0;
    for (const x of h.bag) {
      if (x && (x.rarity === 'common' || x.rarity === 'magic')) {
        lowCnt++;
        lowGold += Math.max(10, Math.round(x.power * 0.35));
      }
    }
    const armLow = !!(U.invConfirm && U.invConfirm.action === 'salvageLow');
    const sbw = cw2 - 16, sbx = x2 + 8, sby = ly + lh - sbh - 7;
    const shov = isHover(sbx, sby, sbw, sbh);
    drawGothicPanel(ctx, sbx, sby, sbw, sbh, {
      border: armLow ? '#ff8b5c' : (shov ? '#f2be63' : '#7a5929'),
      topBg: armLow ? 'rgba(92, 34, 18, 0.94)' : undefined,
      noRivets: true,
    });
    textC(
      ctx,
      armLow ? ('再次点击确认分解 ' + lowCnt + '件 (+' + lowGold + '金)') : ('一键分解白/蓝 (' + lowCnt + '件)'),
      sbx + sbw * 0.5, sby + sbh * 0.5, tight ? 10.5 : 11.5,
      armLow ? '#ffd9c2' : (lowCnt > 0 ? '#f0ce82' : '#786b59'),
      'center', '700'
    );
    addHit(sbx, sby, sbw, sbh, () => confirmOrArmInvAction('salvageLow'));

    // Column 3: Item Detail + Comparison + 2-Step Manual Equip/Salvage Confirm
    drawGothicPanel(ctx, x3, ly, cw3, lh, { border: '#6e522b', noRivets: true });
    let selItem = null, selBagIdx = -1, selEqSlot = null;
    if (U.invSel && U.invSel.kind === 'bag' && h.bag[U.invSel.idx]) {
      selBagIdx = U.invSel.idx;
      selItem = h.bag[selBagIdx];
    } else if (U.invSel && U.invSel.kind === 'equip') {
      selEqSlot = U.invSel.slot;
      selItem = h.equip ? h.equip[selEqSlot] : null;
    }

    if (!selItem) {
      textC(ctx, selEqSlot ? ((SLOT_NAME[selEqSlot] || selEqSlot) + ' · 尚未穿戴') : '请选择装备查看详情', x3 + cw3 * 0.5, ly + lh * 0.45, 12, '#877863', 'center');
      textC(ctx, '点击左侧已穿装备或中间背包格子', x3 + cw3 * 0.5, ly + lh * 0.54, 10.5, '#665a4a', 'center');
      return;
    }

    const rarDef = RARITY[selItem.rarity] || { name: '普通', color: '#e6dfd0' };
    const rc = rarDef.color;
    const compareTo = selBagIdx >= 0 && h.equip ? h.equip[selItem.slot] : null;
    const slotLabel = SLOT_NAME[selItem.slot] || selItem.slot;

    textC(ctx, itemDisplayName(selItem), x3 + 12, ly + 17, tight ? 12.5 : 14, rc, 'left', '700');
    textC(ctx, rarDef.name + slotLabel + ' · Lv.' + (selItem.ilvl || 1), x3 + 12, ly + 35, 10.5, '#b8aa92', 'left');
    const pDiff = compareTo ? ((selItem.power || 0) - (compareTo.power || 0)) : 0;
    const pTxt = '战力 ' + (selItem.power || 0) + (compareTo && pDiff !== 0 ? (pDiff > 0 ? ' (▲+' + pDiff + ')' : ' (▼' + pDiff + ')') : '');
    textC(ctx, pTxt, x3 + cw3 - 12, ly + 35, 10.5, pDiff > 0 ? '#72f096' : (pDiff < 0 ? '#ff7474' : '#e8cb84'), 'right', '700');

    let cyStat = ly + 52;
    if (selBagIdx >= 0) {
      const cmpLbl = compareTo ? ('对比已穿: ' + itemDisplayName(compareTo)) : '对比已穿: 空槽位 (直接穿戴)';
      textC(ctx, cmpLbl, x3 + 12, cyStat, 10, '#8d806b', 'left');
      cyStat += 16;
    } else {
      textC(ctx, '当前已穿戴 · 强化 +' + (selItem.enhance || 0) + '/5', x3 + 12, cyStat, 10, '#83b8e8', 'left');
      cyStat += 16;
    }

    ctx.strokeStyle = 'rgba(180,140,72,0.28)';
    ctx.beginPath();
    ctx.moveTo(x3 + 10, cyStat - 5);
    ctx.lineTo(x3 + cw3 - 10, cyStat - 5);
    ctx.stroke();

    const rows = itemStatRows(selItem, selBagIdx >= 0 ? compareTo : null);
    const footReserve = selBagIdx >= 0 ? (tight ? 58 : 68) : 34;
    const rowStep = tight ? 16 : 18;
    const maxStatY = ly + lh - footReserve - (selItem.legendaryDesc ? (tight ? 34 : 40) : 6);

    if (!rows.length) {
      textC(ctx, '暂无额外附加词缀', x3 + 12, cyStat + 4, 11, '#756857', 'left');
    } else {
      for (let i = 0; i < rows.length; i++) {
        if (cyStat + rowStep > maxStatY) break;
        const rw = rows[i];
        textC(ctx, rw.label, x3 + 12, cyStat + 4, tight ? 10.5 : 11.5, '#bfb199', 'left');
        textC(ctx, rw.valText, x3 + cw3 - (rw.deltaText ? 60 : 12), cyStat + 4, tight ? 10.5 : 11.5, '#f0e2c6', 'right', '600');
        if (rw.deltaText) {
          textC(ctx, rw.deltaText, x3 + cw3 - 12, cyStat + 4, tight ? 10.5 : 11.5, rw.delta > 0 ? '#6ef293' : '#ff6b6b', 'right', '700');
        }
        cyStat += rowStep;
      }
    }

    if (selItem.legendaryDesc) {
      drawWrappedText(ctx, '★ 特效: ' + selItem.legendaryDesc, x3 + 12, Math.min(maxStatY + 4, cyStat + 4), cw3 - 24, 14, 10.5, '#ff9f4d');
    }

    if (selBagIdx >= 0) {
      const salvVal = Math.max(10, Math.round((selItem.power || 0) * 0.35));
      const armEq = !!(U.invConfirm && U.invConfirm.action === 'equip' && U.invConfirm.bagIdx === selBagIdx && U.invConfirm.uid === selItem.uid);
      const armSal = !!(U.invConfirm && U.invConfirm.action === 'salvage' && U.invConfirm.bagIdx === selBagIdx && U.invConfirm.uid === selItem.uid);

      const bH = tight ? 28 : 32;
      const bY = ly + lh - bH - 8;
      if (armEq || armSal) {
        const hintMsg = armEq
          ? (compareTo ? ('将换下: ' + itemDisplayName(compareTo)) : '再次点击确认穿戴此装备')
          : ('不可撤销 · 将获得 +' + salvVal + ' 金币');
        textC(ctx, hintMsg, x3 + 12, bY - 12, 10, armEq ? '#ffd480' : '#ff9988', 'left', '600');
        textC(ctx, '取消', x3 + cw3 - 12, bY - 12, 10, '#a89c86', 'right');
        addHit(x3 + cw3 - 42, bY - 22, 36, 18, () => { U.invConfirm = null; });
      }

      const eqBW = Math.floor((cw3 - 26) * 0.56);
      const salBW = cw3 - 26 - eqBW - 6;
      const eqBX = x3 + 10, salBX = eqBX + eqBW + 6;
      const eqHov = isHover(eqBX, bY, eqBW, bH);
      const salHov = isHover(salBX, bY, salBW, bH);

      drawGothicPanel(ctx, eqBX, bY, eqBW, bH, {
        border: armEq ? '#ffe078' : (eqHov ? '#e0b050' : '#8c6b32'),
        topBg: armEq ? 'rgba(130, 82, 22, 0.96)' : 'rgba(42, 30, 18, 0.95)',
        glow: armEq,
        noRivets: true,
      });
      textC(
        ctx,
        armEq ? (compareTo ? '确认更换?' : '确认穿戴?') : (compareTo ? '替换穿戴' : '穿戴装备'),
        eqBX + eqBW * 0.5, bY + bH * 0.5, tight ? 11 : 12, armEq ? '#fff0b3' : '#f5d284', 'center', '700'
      );
      addHit(eqBX, bY, eqBW, bH, () => confirmOrArmInvAction('equip', selBagIdx));

      drawGothicPanel(ctx, salBX, bY, salBW, bH, {
        border: armSal ? '#ff6b6b' : (salHov ? '#c96249' : '#63382c'),
        topBg: armSal ? 'rgba(128, 28, 26, 0.96)' : 'rgba(34, 18, 18, 0.94)',
        glow: armSal,
        noRivets: true,
      });
      textC(
        ctx,
        armSal ? '确认分解?' : ('分解 +' + salvVal),
        salBX + salBW * 0.5, bY + bH * 0.5, tight ? 10.5 : 11, armSal ? '#ffd2cf' : '#e6a695', 'center', '700'
      );
      addHit(salBX, bY, salBW, bH, () => confirmOrArmInvAction('salvage', selBagIdx));
    } else {
      textC(ctx, '可前往主城「灰烬铁砧」进行精炼强化', x3 + cw3 * 0.5, ly + lh - 14, 10, '#8f826c', 'center');
    }
  }

  function drawDefeatModal(ctx) {
    if (G.phase !== 'defeat') return;
    ctx.fillStyle = 'rgba(14, 4, 6, 0.65)';
    ctx.fillRect(0, 0, U.W, U.H);
    const sf = safeInsets();
    const safeH = U.H - sf[1] - sf[3] - 16;
    const pw = Math.min(360, U.W - sf[0] - sf[2] - 24), ph = Math.min(200, safeH);
    const px = sf[0] + (U.W - sf[0] - sf[2] - pw) * 0.5, py = sf[1] + (U.H - sf[1] - sf[3] - ph) * 0.5;
    drawGothicPanel(ctx, px, py, pw, ph, { border: '#bd3333', glow: true });
    textC(ctx, '英雄陨落', px + pw * 0.5, py + ph * 0.23, 24, '#ff6868', 'center', '700');
    textC(ctx, '止步第 ' + (G.level + 1) + ' 层 · 击杀 ' + G.slain + ' 怪物 · 金币 ' + G.gold, px + pw * 0.5, py + ph * 0.45, 13, '#d9cbb2', 'center');

    const bw = 180, bh = 40, bx = px + pw * 0.5 - bw * 0.5, by = py + ph - 60;
    const hov = isHover(bx, by, bw, bh);
    drawGothicPanel(ctx, bx, by, bw, bh, { border: hov ? '#ffd670' : '#a8692c' });
    textC(ctx, '重燃篝火再战 [R]', bx + bw * 0.5, by + bh * 0.5, 14, '#ffe194', 'center', '700');
    addHit(bx, by, bw, bh, () => restartAfterDefeat());
  }

  // ---------------- In-World Floating Overlays (Fog Culled) ----------------
  function drawWorldOverlays(ctx) {
    if (G.phase === 'crumble' || G.phase === 'rise') {
      const bio = G.B && G.B.bio ? G.B.bio.name : '灰烬岛';
      drawGothicPanel(ctx, U.W * 0.5 - 160, U.H * 0.5 - 32, 320, 64, { border: '#a87d36' });
      textC(ctx, '第 ' + (G.level + 1) + ' 层 · ' + bio, U.W * 0.5, U.H * 0.5 - 6, 17, '#f5d284', 'center', '700');
      textC(ctx, '重铸地脉与迷雾之中...', U.W * 0.5, U.H * 0.5 + 16, 12, '#aa9b82', 'center');
      return;
    }
    if (G.phase !== 'play') return;

    if (G.forge && fogExpAt(G.forge.x, G.forge.z) > 0.14) {
      const p = proj(G.forge.x, G.forge.y + 1.45, G.forge.z);
      if (p && p.on) {
        drawWorldTag(ctx, p.x, p.y, '灰烬铁砧 [E]', '#ffae47', 'rgba(20,14,10,0.82)');
      }
    }

    if (G.shrines) {
      for (const s of G.shrines) {
        if (s.used || fogExpAt(s.x, s.z) <= 0.14) continue;
        const p = proj(s.x, s.y + 1.55, s.z);
        if (p && p.on) {
          const st = (SHRINE_TYPES && SHRINE_TYPES[s.kind]) || {};
          const sc = st.hex !== undefined ? hexCss(st.hex) : '#72dcff';
          drawWorldTag(ctx, p.x, p.y, st.name || '远古祭坛', sc, 'rgba(10,16,24,0.85)');
        }
      }
    }

    if (G.portal) {
      const p = proj(G.portal.x, G.portal.y + 1.9, G.portal.z);
      if (p && p.on) {
        drawWorldTag(ctx, p.x, p.y, '裂隙传送门 [E]', '#6ee7ff', 'rgba(10,20,28,0.88)');
      }
    }

    U.hoverLootIdx = -1;
    if (G.loot) {
      for (let i = 0; i < G.loot.length; i++) {
        const d = G.loot[i];
        if (fogExpAt(d.x, d.z) <= 0.14) continue;
        const distHero = G.hero ? Math.hypot(G.hero.x - d.x, G.hero.z - d.z) : 99;
        if (!d.item && distHero > 7) continue;
        const p = proj(d.x, (d.y || 0.3) + 0.62, d.z);
        if (!p || !p.on) continue;

        const txt = d.item ? itemDisplayName(d.item) : (d.gold + ' 金');
        const col = d.item && RARITY[d.item.rarity] ? RARITY[d.item.rarity].color : '#f2c95e';
        const tw = Math.max(54, txt.length * 10 + 18);
        const rx = p.x - tw * 0.5, ry = p.y - 10;
        const hov = isHover(rx, ry, tw, 20);
        if (hov) U.hoverLootIdx = i;
        drawWorldTag(ctx, p.x, p.y, txt, col, hov ? 'rgba(42,30,18,0.92)' : 'rgba(12,10,15,0.85)', hov);
        addHit(rx, ry, tw, 20, () => {
          pickupGroundLoot(i);
        });
      }
    }

    if (G.hbars) {
      for (const hb of G.hbars) {
        if (!hb || hb.boss) continue;
        const p = proj(hb.x, hb.y, hb.z);
        if (!p || !p.on) continue;
        const w = hb.elite ? 46 : 32;
        const r = clamp(hb.f, 0, 1);
        if (hb.name) {
          textC(ctx, hb.name, p.x, p.y - 9, 10.5, hb.elite ? '#ffd666' : '#e0cfb0', 'center', '700');
        }
        ctx.fillStyle = 'rgba(8,6,10,0.86)';
        ctx.fillRect(p.x - w * 0.5 - 1, p.y - 1, w + 2, 6);
        ctx.fillStyle = hb.elite ? '#f5b038' : '#cf2e33';
        ctx.fillRect(p.x - w * 0.5, p.y, w * r, 4);
      }
    }

    if (G.floaters) {
      for (const f of G.floaters) {
        const p = proj(f.x, f.y, f.z);
        if (!p || !p.on) continue;
        const alpha = clamp(1 - f.t / Math.max(0.2, f.dur || 0.95), 0, 1);
        const big = (f.scale || 1) >= 1.15;
        ctx.save();
        ctx.globalAlpha = alpha;
        if (isAsciiOnly(f.text || '')) {
          pxText(ctx, f.text, p.x, p.y - f.t * 8, big ? 1.55 : 1.15, f.color || '#fff', 'center');
        } else {
          textC(ctx, f.text, p.x, p.y - f.t * 8, big ? 15 : 12, f.color || '#fff', 'center', big ? '700' : '600');
        }
        ctx.restore();
      }
    }
  }

  function drawWorldTag(ctx, cx, cy, label, borderCol, bgCol, bright) {
    const w = Math.max(52, label.length * 10.2 + 18);
    const x = Math.round(cx - w * 0.5), y = Math.round(cy - 10);
    ctx.save();
    ctx.fillStyle = bgCol || 'rgba(12,10,15,0.86)';
    ctx.fillRect(x, y, w, 19);
    ctx.strokeStyle = bright ? '#ffe688' : (borderCol || '#9e7c44');
    ctx.lineWidth = bright ? 1.4 : 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 18);
    textC(ctx, label, cx, cy, 11, borderCol || '#f0dec0', 'center', '600');
    ctx.restore();
  }

  // ---------------- Tooltip & Banner & Text Wrapping ----------------
  function drawWrappedText(ctx, str, x, y, maxW, lineH, fontSize, color) {
    if (!str) return;
    const paragraphs = String(str).split('\n');
    let cy = y;
    ctx.save();
    ctx.font = '500 ' + fontSize + 'px ' + FONT_ZH;
    for (const para of paragraphs) {
      let line = '';
      for (let i = 0; i < para.length; i++) {
        const test = line + para[i];
        if (ctx.measureText(test).width > maxW && line.length > 0) {
          textC(ctx, line, x, cy, fontSize, color, 'left', '500');
          line = para[i];
          cy += lineH;
        } else {
          line = test;
        }
      }
      if (line) {
        textC(ctx, line, x, cy, fontSize, color, 'left', '500');
        cy += lineH;
      }
    }
    ctx.restore();
  }

  function drawHoverTooltip(ctx) {
    if (!U.inside || U._isTouch) return;
    let tip = null;
    for (let i = U._hits.length - 1; i >= 0; i--) {
      const h = U._hits[i];
      if (h.tip && hitContains(h, U.mx, U.my)) {
        tip = h.tip;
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
      title = itemDisplayName(it);
      titleCol = rc;
      lines.push((SLOT_NAME[it.slot] || it.slot) + ' · ' + (RARITY[it.rarity] ? RARITY[it.rarity].name : '普通'));
      lines.push(itemSummary(it));
      if (it.legendaryDesc) lines.push('★ ' + it.legendaryDesc);
      if (tip.eqSlot && G.hero && G.hero.equip && G.hero.equip[tip.eqSlot]) {
        const eq = G.hero.equip[tip.eqSlot];
        lines.push('--- 当前穿戴 ---');
        lines.push(itemDisplayName(eq) + ': ' + itemSummary(eq));
      }
      if (tip.bagIdx !== undefined) lines.push('左键查看详情 · 右键分解确认');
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

  function drawBannerAndCoins(ctx) {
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

  // ---------------- Main Frame Update & Draw ----------------
  function resize() {
    const c = U.canvas;
    if (!c) return;
    U.dpr = (typeof R !== 'undefined' && R && R.dpr) || Math.min(2, window.devicePixelRatio || 1);
    U.W = (typeof R !== 'undefined' && R && R.cssW) || Math.max(320, window.innerWidth || 1280);
    U.H = (typeof R !== 'undefined' && R && R.cssH) || Math.max(240, window.innerHeight || 720);
    if (typeof R === 'undefined' || !R || !R.dw) {
      c.width = Math.round(U.W * U.dpr);
      c.height = Math.round(U.H * U.dpr);
    }
    if (U.ctx) U.ctx.setTransform(U.dpr, 0, 0, U.dpr, 0, 0);
  }

  function update(rdt) {
    if (G.hero && G.hero.skillChoice && G.hero.skillChoice.openGrace > 0) {
      G.hero.skillChoice.openGrace = Math.max(0, G.hero.skillChoice.openGrace - rdt);
    }
    if (U.manaDeny > 0) U.manaDeny = Math.max(0, U.manaDeny - rdt);
    if (U.hurt > 0) U.hurt = Math.max(0, U.hurt - rdt * 2.4);

    if (G.floaters) {
      for (let i = G.floaters.length - 1; i >= 0; i--) {
        const f = G.floaters[i];
        f.t += rdt;
        f.y += (f.vy || 1.55) * rdt;
        if (f.t >= (f.dur || 0.95)) G.floaters.splice(i, 1);
      }
    }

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

    if (G.paused || U.invOpen || U.forgeOpen || U.worldMapOpen || (G.hero && G.hero.skillChoice) || G.phase !== 'play') {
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
      U.hoverMon = pickMonsterAt(aim.x, aim.z, U.mx, U.my);
    } else {
      U.hoverMon = null;
    }
  }

  function draw() {
    const ctx = U.ctx;
    if (!ctx) return;

    const dpr = (typeof R !== 'undefined' && R && R.dpr) || Math.min(2, window.devicePixelRatio || 1);
    const cssW = (typeof R !== 'undefined' && R && R.cssW) || window.innerWidth || 1280;
    const cssH = (typeof R !== 'undefined' && R && R.cssH) || window.innerHeight || 720;
    U.dpr = dpr;
    U.W = cssW;
    U.H = cssH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    U._hits.length = 0;
    ctx.clearRect(0, 0, U.W, U.H);

    // Subtle crimson hurt vignette when taking damage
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
    drawConsole(ctx);

    if (U.invOpen) drawInventoryModal(ctx);
    if (U.forgeOpen) drawForgeModal(ctx);
    if (U.worldMapOpen) drawWorldMapModal(ctx);
    if (G.hero && G.hero.skillChoice) drawSkillAltarModal(ctx);
    drawPauseModal(ctx);
    if (G.phase === 'defeat') drawDefeatModal(ctx);

    drawBannerAndCoins(ctx);
    drawHoverTooltip(ctx);
  }

  function handlePrimaryWorldDown(gx, gy, shiftHeld) {
    const aim = screenToWorld(gx, gy, G.hero ? G.hero.y : 0.4);
    const picked = pickMonsterAt(aim.x, aim.z, gx, gy);
    if (shiftHeld) {
      if (G.hero) {
        G.hero.lmbMode = 'attack';
        G.hero.targetMon = null;
        G.hero.moveTarget = null;
      }
      U.lmbDown = true;
      triggerHeroAttack(aim.x, aim.z);
    } else if (picked && G.hero) {
      G.hero.lmbMode = 'attack';
      G.hero.targetMon = picked;
      G.hero.moveTarget = null;
      U.lmbDown = true;
    } else if (G.hero) {
      G.hero.lmbMode = 'move';
      G.hero.targetMon = null;
      G.hero.moveTarget = { x: aim.x, z: aim.z };
      G.hero.stuckT = 0;
      U.lmbDown = true;
    }
  }

  // ---------------- Event Wiring ----------------
  function init() {
    const canvas = document.getElementById('hud');
    U.canvas = canvas;
    if (canvas) {
      U.ctx = canvas.getContext('2d');
      resize();
      window.addEventListener('resize', resize);
    }

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      const p = mapClient(e.clientX, e.clientY);
      U._isTouch = false;
      U.mx = p[0];
      U.my = p[1];
      U.inside = true;
    });

    document.addEventListener('mouseleave', () => {
      U.inside = false;
      U.lmbDown = false;
      if (G.hero && G.hero.lmbMode === 'attack') G.hero.lmbMode = null;
    });

    window.addEventListener('mousedown', (e) => {
      if (typeof AU !== 'undefined' && AU.unlock) AU.unlock();
      const p = mapClient(e.clientX, e.clientY);
      U._isTouch = false;
      U.mx = p[0];
      U.my = p[1];
      U.inside = true;

      const hit = findHitAt(U.mx, U.my, false);
      if (hit) {
        hit.fn(e.button);
        return;
      }

      if ((G.hero && G.hero.skillChoice) || U.forgeOpen || U.invOpen || U.worldMapOpen || G.phase !== 'play') {
        return;
      }

      if (e.button === 0) {
        handlePrimaryWorldDown(U.mx, U.my, U.keys.has('ShiftLeft') || U.keys.has('ShiftRight'));
      } else if (e.button === 2) {
        U.rmbDown = true;
        castSlotWithFeedback(0);
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        U.lmbDown = false;
        if (G.hero) G.hero.lmbMode = null;
      }
      if (e.button === 2) U.rmbDown = false;
    });

    window.addEventListener('touchstart', (e) => {
      if (typeof AU !== 'undefined' && AU.unlock) AU.unlock();
      U._isTouch = true;
      for (let k = 0; k < e.changedTouches.length; k++) {
        const t = e.changedTouches[k];
        const p = mapClient(t.clientX, t.clientY);
        const gx = p[0], gy = p[1];
        const h = findHitAt(gx, gy, true);
        if (h) {
          e.preventDefault();
          if (h.opts && h.opts.flashId) triggerBtnFlash(h.opts.flashId);
          if (h.opts && h.opts.holdAtk) {
            U._atkTouchId = t.identifier;
            U._touchAtkDown = true;
            if (G.hero) G.hero.lmbMode = 'attack';
          }
          h.fn(0);
          continue;
        }
        if ((G.hero && G.hero.skillChoice) || U.forgeOpen || U.invOpen || U.worldMapOpen || G.paused || G.phase !== 'play') {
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
      if (U._joy.id === null && U._atkTouchId === null) return;
      for (let k = 0; k < e.changedTouches.length; k++) {
        const t = e.changedTouches[k];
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
        if (t.identifier === U._atkTouchId) {
          U._atkTouchId = null;
          U._touchAtkDown = false;
          if (!U.lmbDown && G.hero && G.hero.lmbMode === 'attack') G.hero.lmbMode = null;
        }
        if (t.identifier === U._joy.id) {
          const j = U._joy;
          if (e.type === 'touchend' && !j.moved && (G.t - j.downT) < 0.24 && G.phase === 'play' && G.hero && !G.hero.dead && !G.paused && !U.invOpen && !U.forgeOpen && !G.hero.skillChoice) {
            const p = mapClient(t.clientX, t.clientY);
            const aim = screenToWorld(p[0], p[1], G.hero.y);
            const picked = pickMonsterAt(aim.x, aim.z, p[0], p[1]);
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
      if (U.invOpen || U.forgeOpen || U.worldMapOpen || (G.hero && G.hero.skillChoice)) return;
      CAM.targetZoom = clamp((CAM.targetZoom || 1.52) - Math.sign(e.deltaY) * 0.14, 0.95, 2.35);
    }, { passive: true });

    window.addEventListener('keydown', (e) => {
      if (typeof AU !== 'undefined' && AU.unlock) AU.unlock();
      U.keys.add(e.code);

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
        if (e.code === 'Escape') {
          if (rc) cancelReplaceSkill();
          else if (ch.selectedIdx >= 0) { ch.selectedIdx = -1; sfx('uiClick', G.hero.x, G.hero.z, 0.4); }
          return;
        }
        return;
      }

      if (e.code === 'Escape') {
        if (U.worldMapOpen) { U.worldMapOpen = false; return; }
        if (U.forgeOpen) { U.forgeOpen = false; return; }
        if (U.invOpen) {
          if (U.invConfirm) { U.invConfirm = null; return; }
          U.invOpen = false;
          return;
        }
      }

      if (e.code === 'KeyI' || e.code === 'KeyB' || e.code === 'Tab') {
        e.preventDefault();
        U.invOpen = !U.invOpen;
        if (U.invOpen) { U.forgeOpen = false; U.worldMapOpen = false; }
        else U.invConfirm = null;
        return;
      }
      if (e.code === 'KeyN') {
        U.worldMapOpen = !U.worldMapOpen;
        if (U.worldMapOpen) { U.invOpen = false; U.forgeOpen = false; }
        return;
      }
      if (e.code === 'KeyP') { G.paused = !G.paused; return; }
      if (e.code === 'KeyM') { if (typeof AU !== 'undefined' && AU.setMuted) AU.setMuted(!AU.muted); return; }

      if (G.phase === 'defeat' && (e.code === 'KeyR' || e.code === 'Space' || e.code === 'Enter')) {
        restartAfterDefeat();
        return;
      }

      if (G.phase !== 'play' || !G.hero || G.hero.dead) return;

      if (e.code === 'Digit1') castSlotWithFeedback(0);
      else if (e.code === 'KeyQ' || e.code === 'Digit2') castSlotWithFeedback(1);
      else if (e.code === 'KeyF' || e.code === 'Digit3') castSlotWithFeedback(2);
      else if (e.code === 'Space') {
        e.preventDefault();
        const mv = getMoveInput();
        const aim = getAimWorld();
        triggerHeroDodge(mv[0] || (aim.x - G.hero.x), mv[1] || (aim.z - G.hero.z));
      } else if (e.code === 'KeyR' || e.code === 'Digit4') {
        useHealthPotion();
      } else if (e.code === 'KeyE') {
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
  }

  return {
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
    proj,
    isTouchHud,
    getAimWorld,
    getCombatAim,
    getMoveInput,
    banner,
    coinFrom,
    dropTouches,
    keepAwake,
    pulseManaDeny,
  };
})();
