import { clamp, lerp, rnd, rr, HASH, sat } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { STORAGE, STORAGE_KEYS } from '../core/storage.js';
import { BIOMES, BIOME } from '../data/biomes.js';
import { MON } from '../data/monsters.js';
import { BH, CHUNK, NCH } from '../world/constants.js';
import { genLayout, genCampLayout } from '../world/layout.js';
import { buildBoard, updateChunkStreaming, ensureChunksAround, buildChunk, unloadChunk } from '../world/terrain.js';
import { SH, initMaterials } from '../render/gfx.js';
import { R, initRenderer, resizeRenderer, clientToGame, renderFrame, setQualityTier, getQualityTier } from '../render/post.js';
import { CAM, applyCamera, updateCamera, snapCamera } from '../render/camera.js';
import {
  LT, FX, initLights, scheduleShadows, updateLights, updateTorchLights,
  collectMistLights, initFX, fxPart, fxSmoke, fxTimed, updateFX, endFX,
} from '../render/fx.js';
import { WX, initWeather } from '../render/weather.js';
import { initKits, beginParts, endParts, updateDebris } from '../render/rig.js';
import { initBestiary } from '../render/bestiary.js';
import { AU } from '../audio/synth.js';
import { G, CAMP, createLoadingState } from '../gameplay/state.js';
import {
  loadCamp, saveCamp, onFloorReady, onBossDefeated, onHeroDied, onGearEnhanced, settleRaid, departRaid, returnToCamp, resetCamp,
  buyUpgrade, setStartFloor, equipFromStash, unequipToStash, sellFromStash, stashFree,
  rerollBounties, insureEquipped, insureAllEquipped, applyBounties,
  buySupply, buyShopGear, rerollShop, selectRaidMap,
} from '../gameplay/camp.js';
import { updateRaid, beginExtract, useRiftDeep, hasRiftKey, riftOptions, drawRaidFx, spawnRiftAnomaly } from '../gameplay/raid.js';
import { drawContainers, openContainer, takeContainerItem, takeAllContainerItems, putBagItemToContainer } from '../gameplay/containers.js';
import { FOG, FOG_WIN_SPAN, updateFog, computeHeroVisionR, fogExpAt, fogLiveAt } from '../gameplay/fog.js';
import { handleNoiseEvent } from '../gameplay/ai.js';
import {
  rollItem, itemStatRows, pickupGroundLoot, gambleItem, enhanceEquipped,
  safeStore, safeTake, rollJunk, rollRandomJunk, dropBagItem, dropLowRarity,
} from '../gameplay/inventory.js';
import { initArpgKits, spawnLoot, updateAndDrawLoot } from '../gameplay/loot.js';
import {
  openSkillChoice, chooseSkillCard, selectOrConfirmSkillCard, selectOrConfirmReplaceSlot,
} from '../gameplay/skill-tree.js';
import { spawnArpgMonster, killArpgMonster } from '../gameplay/combat.js';
import { updateHero, drawHero } from '../gameplay/hero.js';
import {
  updateArpgMonsters, updateMeteorsAndHazards, updateAndDrawProjectiles, drawArpgMonster,
} from '../gameplay/monsters.js';
import {
  makeBoardHooks, activateChunkEntities, hibernateChunkEntities, activateBoard,
  populateFloor, populateCamp, spawnFloorBoss, enterRiftPortal,
  updatePortalAndObjective, updatePhase, setPhase, resolveLoadingMeta,
} from '../gameplay/floor.js';
import { PX } from '../ui/pixelfont.js';
import { UI } from '../ui/index.js';
import { U, hasOpenModal, closeAllModals, openLootModal, closeLootModal, setCtrlMode, toggleCtrlMode, pushSoundCue } from '../ui/context.js';

const _torchCands = [];

// 发布构建里 Vite 把 __CW_RELEASE__ 换成 true；直接用 node 跑源码（单元测试）时这个标识符不存在，按开发模式处理
const RELEASE = (() => { try { return __CW_RELEASE__ === true; } catch { return false; } })();
// 作弊类网址参数只在开发模式生效，发布包一律忽略
const dbg = k => (RELEASE ? undefined : HASH[k]);

function sfx(name, x, z, gain = 1, p = 0) {
  if (!AU.ready) return;
  if (x === undefined || z === undefined) {
    AU.play(name, 0, gain, p);
    return;
  }
  const dx = x - CAM.x;
  const dz = z - CAM.z;
  const u = dx * Math.cos(CAM.yaw) - dz * Math.sin(CAM.yaw);
  const pan = clamp(u / ((R.viewW || 30) * 0.5), -1, 1) * 0.7;
  const atten = clamp(1.15 - Math.hypot(dx, dz) / 38, 0.35, 1);
  AU.play(name, pan, gain * atten, p);
}

function wireEvents() {
  BUS.clear();
  BUS.on('sfx', e => {
    if (!e) return;
    sfx(e.name, e.x, e.z, e.gain, e.p);
    if (G.scene === 'raid' && G.hero && e.x !== undefined && e.z !== undefined && (e.name === 'roar' || e.name === 'bossStep' || e.name === 'explode')) {
      if (Math.hypot(e.x - G.hero.x, e.z - G.hero.z) > 6) {
        pushSoundCue(e.x, e.z, e.name === 'explode' ? 'combat' : 'boss', e.name === 'explode' ? '#ff9442' : '#ff5247', 1.5);
      }
    }
  });
  BUS.on('ui:banner', e => { if (e) UI.banner(e.title, e.dur, e.danger); });
  BUS.on('ui:lootFlash', e => { if (e) U._lootFlash = { color: e.color || '#ff9f43', t: 0, dur: e.dur || 0.75 }; });
  BUS.on('ui:soundCue', e => { if (e && G.scene === 'raid') pushSoundCue(e.x, e.z, e.kind, e.color, e.dur); });
  BUS.on('ui:dropTouches', () => UI.dropTouches());
  BUS.on('ui:hurt', v => { UI.hurt = v; });
  BUS.on('ui:manaDeny', () => UI.pulseManaDeny());
  BUS.on('ui:coinFrom', e => { if (e) UI.coinFrom(e.x, e.y, e.z, e.n); });
  BUS.on('ui:closeModals', () => closeAllModals());
  BUS.on('ui:openLoot', ev => openLootModal(ev));
  BUS.on('game:setPhase', p => setPhase(p));
  BUS.on('game:heroDied', () => onHeroDied());
  BUS.on('game:bossDefeated', e => onBossDefeated(e));
  BUS.on('game:enhanced', () => onGearEnhanced());
  BUS.on('camp:save', () => saveCamp());
  BUS.on('noise', ev => {
    handleNoiseEvent(ev);
    if (ev && ev.kind === 'alarm' && G.scene === 'raid') pushSoundCue(ev.x, ev.z, 'alarm', '#ff6b4a', 2.2);
  });
  BUS.on('floor:ready', B => {
    onFloorReady(B);
    // 调试参数：raid=N 推进局内时间；lit=1 点火把；zone=red 传送深区
    if (dbg('raid') && G.scene === 'raid') G.raidT = Math.min(G.raidLimit + 30, +dbg('raid') || 0);
    if (dbg('lit') === '1' && G.hero) { G.hero.torchT = 90; G.hero.torch = true; }
    if (dbg('zone') === 'red' && G.hero && G.scene === 'raid') { G.hero.x = 0; G.hero.z = -56; }
  });
}

function isUiModalOpen() {
  return hasOpenModal();
}

function cameraCtx() {
  return {
    phase: G.phase,
    hero: G.hero,
    B: G.B,
    uiBlocked: hasOpenModal(),
    isTouch: UI.isTouch,
    moveInput: UI.getMoveInput(),
    aimWorld: UI.getAimWorld(),
    inside: UI.inside,
  };
}

export function step(rdt) {
  G.slowmo = Math.max(0, G.slowmo - rdt);
  if (G.streakT > 0) {
    G.streakT = Math.max(0, G.streakT - rdt);
    if (G.streakT <= 0) G.streak = 0;
  }
  let dtScale = G.slowmo > 0 ? lerp(1, 0.3, sat(G.slowmo / 0.35)) : 1;
  const inHitstop = (G.hitstop || 0) > 0;
  if (inHitstop) {
    G.hitstop = Math.max(0, G.hitstop - rdt);
    dtScale = Math.min(dtScale, 0.04);
  }
  const dt = rdt * dtScale;
  G.t += dt;
  SH.uTime.value = G.t;
  const B = G.B;

  // Begin instanced batches & FX buffers BEFORE gameplay/draw calls push sprites
  beginParts();
  G.hbars.length = 0;
  updateFX(dt, G.t);

  const live = G.phase === 'play' || G.phase === 'defeat' || G.phase === 'over';
  // 营地里没有战斗：怪和弹道不更新、不绘制
  const fighting = G.scene !== 'camp';
  if (live) {
    if (G.hero && !G.hero.dead) {
      updateChunkStreaming(B, G.hero.x, G.hero.z, 1);
      const visR = computeHeroVisionR(G.hero, B);
      updateFog(G.hero.x, G.hero.z, visR, B);
    }
    const uiBlock = isUiModalOpen();
    const mv = UI.getMoveInput();
    const aim = (UI.isTouch || UI.touchAtkDown) ? UI.getCombatAim('attack') : UI.getAimWorld();
    const standAttack = !!(UI.keys && typeof UI.keys.has === 'function' && (UI.keys.has('ShiftLeft') || UI.keys.has('ShiftRight')));
    const stealth = !!(U.stealthToggle || (UI.keys && typeof UI.keys.has === 'function' && (UI.keys.has('ControlLeft') || UI.keys.has('ControlRight'))));
    const autoAttack = !!(UI.isTouchHud() && UI.autoAtk && !uiBlock);

    if (G.phase === 'play') {
      updateHero(dt, {
        moveX: mv[0],
        moveZ: mv[1],
        aimX: aim.x,
        aimZ: aim.z,
        holdLmb: (UI.lmbDown || UI.touchAtkDown) && !uiBlock,
        holdMove: !!(U.rmbDown && U.ctrlMode === 'rmb_move' && !uiBlock),
        standAttack,
        autoAttack,
        touchAtkDown: UI.touchAtkDown,
        stealth,
        inside: UI.inside,
        isTouch: UI.isTouch,
        invOpen: UI.invOpen,
      });
    }
    if (!(G.hero && G.hero.skillChoice)) {
      if (fighting) {
        updateArpgMonsters(dt);
        updateMeteorsAndHazards(dt);
        updateAndDrawProjectiles(dt);
        updateRaid(rdt);
      }
      updateAndDrawLoot(dt);
      updatePortalAndObjective(dt);
    }
    drawHero(UI.hoverMon);
    if (fighting) {
      for (const m of G.mons) drawArpgMonster(m, G.t);
      drawContainers();
      drawRaidFx();
    }
  }

  // Waterfall / Lavafall ambient spray
  const spray = B && B.bio ? B.bio.spray : null;
  if (live && B && B.fallAt && spray === 'lava') {
    const f = B.fallAt, ax = Math.abs(f.oz), az = Math.abs(f.ox);
    if (rnd() < dt * 9) {
      const tau = rr(0.1, 1.1), o = f.ext + f.v0 * tau, sd = rr(-0.8, 0.8) * f.w;
      fxPart(f.x + f.ox * o + ax * sd, f.y - 4.5 * tau * tau, f.z + f.oz * o + az * sd, f.ox * rr(0.2, 1.2) + rr(-0.4, 0.4), rr(0.2, 1.6), f.oz * rr(0.2, 1.2) + rr(-0.4, 0.4), rr(0.6, 1.3), rr(0.045, 0.075), rr(1.8, 3), rr(0.6, 1.1), 0.12, { grav: 2.5, drag: 0.4, wob: 1 });
    }
  }
  if (live && B && B.fallAt && spray === 'water') {
    const f = B.fallAt, ax = Math.abs(f.oz), az = Math.abs(f.ox);
    if (rnd() < dt * 14) {
      const tau = rr(0.7, 1.25), o = f.ext + f.v0 * tau, d = 4.5 * tau * tau, sd = rr(-0.8, 0.8) * f.w;
      fxSmoke(f.x + f.ox * o + ax * sd, f.y - d, f.z + f.oz * o + az * sd, f.ox * rr(0.1, 0.5), rr(-1.6, -0.6), f.oz * rr(0.1, 0.5), rr(0.9, 1.7), rr(0.3, 0.5), 0.8, 0.9, 1.15, 1.5, 0.14, { drag: 0.5 });
    }
  }

  updateDebris(dt, FX.groundAt, d => {
    UI.coinFrom(d.p.x, d.p.y, d.p.z, d.value || 0);
    fxTimed(5, d.p.x, d.p.y, d.p.z, 0.5, 0.5, 2.4, 1.8, 0.6, 0.8, 0.12);
  });

  updatePhase(dt);
  updateCamera(inHitstop ? rdt : dt, cameraCtx());
  updateLights(dt, G.t, CAM.x, CAM.z);
  if (WX.u && WX.u.uCamXZ) WX.u.uCamXZ.value.set(CAM.x, CAM.z);

  // Feed Hero lantern, Portal, Forge, Shrines, visible drops & monsters into dynamic point-light pool
  _torchCands.length = 0;
  if (G.hero && !G.hero.dead) _torchCands.push(G.hero);
  if (G.portal) _torchCands.push(G.portal);
  // 局内的撤离点和没开的高价值容器也发光
  if (G.scene !== 'camp') {
    for (const e of G.exits) if (e) _torchCands.push(e);
    for (const c of G.containers) if (!c.opened && c.lI > 0) _torchCands.push(c);
  }
  // 基地里的功能点也发光
  for (const s of G.stations) if (s && s.alive) _torchCands.push(s);
  if (G.forge && G.forge.lI > 0 && fogExpAt(G.forge.x, G.forge.z) > 0.14) _torchCands.push(G.forge);
  if (G.shrines) {
    for (const s of G.shrines) if (!s.used && s.lI > 0 && fogExpAt(s.x, s.z) > 0.14) _torchCands.push(s);
  }
  for (const d of G.loot) if (d.lI > 0 && fogExpAt(d.x, d.z) > 0.14) _torchCands.push(d);
  for (const m of G.mons) if (m.lI > 0 && !m.dead && fogExpAt(m.x, m.z) > 0.14) _torchCands.push(m);
  updateTorchLights(dt, _torchCands, CAM.x, CAM.z);
  collectMistLights();

  endParts();
  endFX();
  UI.update(rdt);

  if (AU.ready) {
    const curB = G.B;
    AU.setAmbience(
      sat(0.45 * LT.beaconOn + 0.1),
      sat(0.55 * (curB && curB.bio ? curB.bio.wind : 0.45)),
      G.bossAlive && G.phase === 'play' ? 1 : 0
    );
    AU.update(rdt);
  }
}

function renderStep(render = true) {
  applyCamera(R, FX.shakeX, FX.shakeY);
  if (render) {
    // 基地里不压暗：迷雾窗口只盖住英雄周围约 38 单位，盖不住整个基地
    const fogScale = (G.B && G.B.kind === 'camp') ? 0 : (1 / FOG_WIN_SPAN);
    renderFrame({
      fogScale,
      movingShadows: !!(G.B && G.B.movingCast),
      onScheduleShadows: moving => scheduleShadows(moving),
    });
    UI.draw();
  }
}

export function tick(dt = 1 / 60, render = true) {
  R.fade = 1;
  step(dt);
  renderStep(render);
}

let _last = 0, _prev = 0, _acc = 0, _frames = 0, _carry = 0;

function frame(now) {
  requestAnimationFrame(frame);
  // 锁帧（触屏设备按画质档位）：按 rAF 回调之间的间隔累加，渲染后只扣掉一个帧间隔，
  // 余下的时间带到下一次，这样 40fps 在 60Hz 屏上是 2、1、2、1 帧交替，不会掉成 30。
  // 桌面不锁帧，只保留原来约 95fps 的保护。
  const tickMs = now - _prev;
  _prev = now;
  const cap = R.fpsCap | 0;
  let raw;
  if (cap > 0) {
    const interval = 1000 / cap;
    _carry += tickMs;
    if (_carry < interval - 1) return;
    // 页面挂起回来时积压的时间不算
    _carry = _carry > 250 ? 0 : _carry - interval;
    raw = (now - _last) / 1000;
  } else {
    if (now - _last < 10.5) return;
    raw = (now - _last) / 1000;
  }
  const rdt = Math.min(0.05, Math.max(0.001, raw));
  _last = now;
  R.frameDt = rdt;

  const modalPaused = !!(G.phase !== 'loading' && (G.paused || isUiModalOpen()));
  if (modalPaused) {
    if (G.loading && G.loading.stage === 'fadeOut') G.loading = null;
    updateCamera(rdt, cameraCtx());
    UI.update(rdt);
  } else {
    step(rdt);
  }

  R.fade = Math.min(1, R.fade + rdt * 1.8);
  renderStep(true);

  if (document.hidden || raw > 0.25) { _acc = 0; _frames = 0; return; }
  _acc += raw;
  _frames++;
  if (_acc >= 2) {
    const ms = _acc / _frames * 1000;
    R.fpsText = (1000 / ms).toFixed(0) + ' fps  ' + R.iw + 'x' + R.ih + '  mons ' + G.mons.length;
    _acc = 0;
    _frames = 0;
  }
}

export function boot() {
  wireEvents();

  if (typeof window !== 'undefined' && window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) {
    FX.shakeK = 0.25;
  }
  if (HASH.q) R.quality = clamp(+HASH.q || 1, 0.4, 2);
  if (HASH.lite) R.lite = 1;
  if (HASH.rotate) R.rotDir = HASH.rotate === '-1' ? -1 : 1;
  // 画质档位跟着存档走，默认高
  setQualityTier(STORAGE.getString(STORAGE_KEYS.quality, 'high'), false);

  // 营地存档；网址参数 reset=1 清档重来，gold=N 调试金币，camp=0 跳过营地直接进裂隙
  loadCamp();
  if (dbg('reset')) resetCamp();
  if (dbg('gold')) CAMP.gold = Math.max(0, +dbg('gold') | 0);
  if (dbg('camp') !== undefined) G.scene = dbg('camp') === '0' ? 'raid' : 'camp';
  // 基地地图的种子跟着存档走；没有就随机定一个，之后回营地都是同一张
  if (!CAMP.boardSeed) CAMP.boardSeed = 1 + Math.floor(Math.random() * 9000);
  G.best = STORAGE.getNumber(STORAGE_KEYS.best, 1);
  // V1.3：默认关闭自动换装，避免局内无脑变强
  G.autoEquip = STORAGE.getBool(STORAGE_KEYS.autoEquip, false);
  setCtrlMode(STORAGE.getString(STORAGE_KEYS.ctrlMode, 'rmb_move'), false);
  UI.autoAtk = STORAGE.getBool(STORAGE_KEYS.autoAtk, true);
  AU.setMuted(STORAGE.getBool(STORAGE_KEYS.muted, false));

  initRenderer();
  initMaterials();
  resizeRenderer();
  initLights();
  initFX();
  initWeather();
  initKits();
  initBestiary();
  initArpgKits();
  UI.init();
  UI.resize();

  G.boardSeed = HASH.seed ? (+HASH.seed | 0) : (1 + Math.floor(Math.random() * 9000));
  G.boardIndex = +(dbg('board') || 0);
  G.level = dbg('floor') ? Math.max(0, (+dbg('floor') | 0) - 1) : +(dbg('level') || 0);
  {
    const bio = dbg('biome');
    const bi = bio === undefined
      ? -1
      : BIOMES.findIndex(b => b.key === bio || b.name.toLowerCase() === String(bio).toLowerCase());
    BIOME.start = (bi >= 0
      ? bi
      : (bio !== undefined && isFinite(+bio)
        ? +bio
        : (HASH.seed ? 0 : Math.floor(Math.random() * BIOMES.length)))) - G.boardIndex;
  }

  // 在营地里就建基地地图，否则直接建一张局内地图（网址参数 camp=0 的调试路径）
  const inCamp = G.scene === 'camp';
  const B = G.B = inCamp
    ? buildBoard(CAMP.boardSeed, 0, makeBoardHooks(), 'camp')
    : buildBoard(G.boardSeed++, G.boardIndex++, makeBoardHooks(), 'raid_fixed', { mapId: 'ashen_edge', tutorial: false });
  R.scene.add(B.group);
  activateBoard(B, true);
  if (inCamp) populateCamp(B);
  else populateFloor(B, false);

  snapCamera(G.hero, B);

  if (typeof window !== 'undefined') {
    const onResize = () => { resizeRenderer(); UI.resize(); };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => { onResize(); setTimeout(onResize, 150); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
    if (R.canvas) {
      R.canvas.addEventListener('webglcontextlost', e => e.preventDefault());
      R.canvas.addEventListener('webglcontextrestored', () => location.reload());
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        AU.setPaused(document.hidden);
        if (!document.hidden) { _last = _prev = performance.now(); _carry = 0; }
      });
    }

    // 调试对象只挂在开发模式上；发布包里没有 window.__cw
    // （发布构建还会把两个标记之间的整段删掉，见 vite.config.mjs 的 stripDebugBlocks）
    /* @cw-debug-start */
    if (!RELEASE) window.__cw = {
      BH, CHUNK, NCH,
      G, R, CAM, UI, U, LT, FX, PX, MON, FOG, BUS,
      step, tick, spawnLoot, rollItem, itemStatRows, pickupGroundLoot,
      spawnArpgMonster, killArpgMonster, spawnFloorBoss, onBossDefeated, enterRiftPortal,
      openSkillChoice, chooseSkillCard, selectOrConfirmSkillCard, selectOrConfirmReplaceSlot,
      gambleItem, enhanceEquipped,
      genLayout, genCampLayout, buildBoard, updateChunkStreaming, ensureChunksAround, buildChunk, unloadChunk, populateCamp,
      activateChunkEntities, hibernateChunkEntities,
      fogExpAt, fogLiveAt,
      // 搜打撤：营地、局内规则、容器、保险箱、材料
      CAMP, loadCamp, resetCamp, departRaid, returnToCamp, settleRaid, onFloorReady,
      buyUpgrade, setStartFloor, equipFromStash, unequipToStash, sellFromStash, stashFree,
      rerollBounties, insureEquipped, insureAllEquipped, applyBounties,
      buySupply, buyShopGear, rerollShop, selectRaidMap,
      beginExtract, useRiftDeep, hasRiftKey, riftOptions, updateRaid, spawnRiftAnomaly,
      openContainer, drawContainers, takeContainerItem, takeAllContainerItems, putBagItemToContainer,
      openLootModal, closeLootModal, setCtrlMode, toggleCtrlMode, safeStore, safeTake, rollJunk, rollRandomJunk,
      dropBagItem, dropLowRarity,
      resizeRenderer, clientToGame, setQualityTier, getQualityTier,
      setRotate: dir => {
        R.rotDir = dir === -1 ? -1 : 1;
        HASH.rotate = dir === 0 ? '0' : String(dir);
        resizeRenderer();
        UI.resize();
      },
    };
    /* @cw-debug-end */
  }

  const interactiveBoot = !HASH.manual && !HASH.record && typeof requestAnimationFrame === 'function';
  if (interactiveBoot) {
    const meta = inCamp
      ? { title: '深渊突围', subtitle: '灰烬营地 · 点燃守望烽火', hint: '整理行装与补给，准备踏入裂隙', accent: '#e8b04a' }
      : resolveLoadingMeta({ kind: B.kind, index: B.index, mapOpts: B.mapId ? { mapId: B.mapId, tutorial: !!(B.lay && B.lay.tutorial) } : null });
    R.fade = 1;
    G.phase = 'loading';
    G.phaseT = 0;
    G.loading = createLoadingState({
      stage: 'ready',
      t: 0.45,
      progress: 0.58,
      alpha: 1,
      readyMinT: 0.48,
      fadeDur: 0.38,
      ...meta,
    });
    applyCamera(R, 0, 0);
    UI.draw();
  }

  if (typeof document !== 'undefined') {
    const ld = document.getElementById('load');
    if (ld) ld.remove();
  }

  if (!interactiveBoot) return;
  _last = _prev = performance.now();
  requestAnimationFrame(frame);
}

export function start() {
  try {
    boot();
  } catch (e) {
    if (typeof document !== 'undefined') {
      const ld = document.getElementById('load');
      if (ld) ld.innerHTML = 'Cinderwatch: Ashen Rift failed to start.<br><small>' + (e && e.message ? e.message : String(e)) + '</small>';
    }
    throw e;
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && !window.__cwNoAutoStart) {
  if (HASH.manual) start();
  else if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(start, 0));
}
