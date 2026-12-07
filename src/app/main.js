import { clamp, lerp, rnd, rr, HASH, sat } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { STORAGE, STORAGE_KEYS } from '../core/storage.js';
import { BIOMES, BIOME } from '../data/biomes.js';
import { MON } from '../data/monsters.js';
import { BH, CHUNK, NCH } from '../world/constants.js';
import { genLayout, genCampLayout } from '../world/layout.js';
import { buildBoard, updateChunkStreaming, ensureChunksAround, buildChunk, unloadChunk } from '../world/terrain.js';
import { SH, initMaterials } from '../render/gfx.js';
import { R, initRenderer, resizeRenderer, clientToGame, renderFrame } from '../render/post.js';
import { CAM, applyCamera, updateCamera } from '../render/camera.js';
import {
  LT, FX, initLights, scheduleShadows, updateLights, updateTorchLights,
  collectMistLights, initFX, fxPart, fxSmoke, fxTimed, updateFX, endFX,
} from '../render/fx.js';
import { WX, initWeather } from '../render/weather.js';
import { initKits, beginParts, endParts, updateDebris } from '../render/rig.js';
import { initBestiary } from '../render/bestiary.js';
import { AU } from '../audio/synth.js';
import { G, CAMP } from '../gameplay/state.js';
import {
  loadCamp, onFloorReady, onBossDefeated, onHeroDied, onGearEnhanced, settleRaid, departRaid, returnToCamp, resetCamp,
  buyUpgrade, setStartFloor, equipFromStash, unequipToStash, sellFromStash, stashFree,
  rerollBounties, insureEquipped, applyBounties,
} from '../gameplay/camp.js';
import { updateRaid, beginExtract, useRiftDeep, hasRiftKey, riftOptions, drawRaidFx } from '../gameplay/raid.js';
import { drawContainers, openContainer } from '../gameplay/containers.js';
import { FOG, FOG_WIN_SPAN, updateFog, computeHeroVisionR, fogExpAt, fogLiveAt } from '../gameplay/fog.js';
import { handleNoiseEvent } from '../gameplay/ai.js';
import {
  rollItem, itemStatRows, pickupGroundLoot, gambleItem, enhanceEquipped,
  safeStore, safeTake, rollJunk, rollRandomJunk,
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
  updatePortalAndObjective, updatePhase, setPhase,
} from '../gameplay/floor.js';
import { PX } from '../ui/pixelfont.js';
import { UI } from '../ui/index.js';
import { U } from '../ui/context.js';

const _torchCands = [];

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
  BUS.on('sfx', e => { if (e) sfx(e.name, e.x, e.z, e.gain, e.p); });
  BUS.on('ui:banner', e => { if (e) UI.banner(e.title, e.dur, e.danger); });
  BUS.on('ui:dropTouches', () => UI.dropTouches());
  BUS.on('ui:hurt', v => { UI.hurt = v; });
  BUS.on('ui:manaDeny', () => UI.pulseManaDeny());
  BUS.on('ui:coinFrom', e => { if (e) UI.coinFrom(e.x, e.y, e.z, e.n); });
  BUS.on('ui:closeModals', () => {
    UI.invOpen = false;
    UI.invMove = null;
    UI.invConfirm = null;
    UI.forgeOpen = false;
    UI.worldMapOpen = false;
    UI.campTab = null;
    UI.campConfirm = null;
    UI.campMissingSlots = null;
    UI.licenseScroll = 0;
    UI.riftSel = null;
    UI.itemMenu = null;
  });
  BUS.on('game:setPhase', p => setPhase(p));
  BUS.on('game:heroDied', () => onHeroDied());
  BUS.on('game:bossDefeated', e => onBossDefeated(e));
  BUS.on('game:enhanced', () => onGearEnhanced());
  BUS.on('noise', ev => handleNoiseEvent(ev));
  BUS.on('floor:ready', B => {
    onFloorReady(B);
    // 调试参数：raid=N 推进局内时间；lit=1 点火把；zone=red 传送深区
    if (HASH.raid && G.scene === 'raid') G.raidT = Math.min(G.raidLimit + 30, +HASH.raid || 0);
    if (HASH.lit === '1' && G.hero) { G.hero.torchT = 90; G.hero.torch = true; }
    if (HASH.zone === 'red' && G.hero && G.scene === 'raid') { G.hero.x = 0; G.hero.z = -56; }
  });
}

function isUiModalOpen() {
  return !!(UI.invOpen || UI.forgeOpen || UI.worldMapOpen || UI.campTab || UI.riftSel || UI.itemMenu || (G.hero && G.hero.skillChoice));
}

function cameraCtx() {
  return {
    phase: G.phase,
    hero: G.hero,
    B: G.B,
    uiBlocked: UI.invOpen || UI.forgeOpen || UI.worldMapOpen,
    isTouch: UI.isTouch,
    moveInput: UI.getMoveInput(),
    aimWorld: UI.getAimWorld(),
    inside: UI.inside,
  };
}

export function step(rdt) {
  G.slowmo = Math.max(0, G.slowmo - rdt);
  const dt = rdt * (G.slowmo > 0 ? lerp(1, 0.3, sat(G.slowmo / 0.35)) : 1);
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
  updateCamera(dt, cameraCtx());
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
    AU.setAmbience(
      sat(0.45 * LT.beaconOn + 0.1),
      sat(0.55 * (B && B.bio ? B.bio.wind : 0.45)),
      G.bossAlive && G.phase === 'play' ? 1 : 0
    );
    AU.update(rdt);
  }
}

function renderStep(render = true) {
  applyCamera(R, FX.shakeX, FX.shakeY);
  if (render) {
    // 过场和基地里不压暗：迷雾窗口只盖住英雄周围约 38 单位，盖不住整个基地
    const fogScale = (G.phase === 'crumble' || G.phase === 'rise' || (G.B && G.B.kind === 'camp')) ? 0 : (1 / FOG_WIN_SPAN);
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

let _last = 0, _acc = 0, _frames = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (now - _last < 10.5) return;
  const raw = (now - _last) / 1000;
  const rdt = Math.min(0.05, Math.max(0.001, raw));
  _last = now;
  R.frameDt = rdt;

  const modalPaused = !!(G.paused || isUiModalOpen());
  if (modalPaused) {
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

  // 营地存档；网址参数 reset=1 清档重来，gold=N 调试金币，camp=0 跳过营地直接进裂隙
  loadCamp();
  if (HASH.reset) resetCamp();
  if (HASH.gold) CAMP.gold = Math.max(0, +HASH.gold | 0);
  if (HASH.camp !== undefined) G.scene = HASH.camp === '0' ? 'raid' : 'camp';
  // 基地地图的种子跟着存档走；没有就随机定一个，之后回营地都是同一张
  if (!CAMP.boardSeed) CAMP.boardSeed = 1 + Math.floor(Math.random() * 9000);
  G.best = STORAGE.getNumber(STORAGE_KEYS.best, 1);
  // V1.3：默认关闭自动换装，避免局内无脑变强
  G.autoEquip = STORAGE.getBool(STORAGE_KEYS.autoEquip, false);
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
  G.boardIndex = +(HASH.board || 0);
  G.level = HASH.floor ? Math.max(0, (+HASH.floor | 0) - 1) : +(HASH.level || 0);
  {
    const bi = HASH.biome === undefined
      ? -1
      : BIOMES.findIndex(b => b.key === HASH.biome || b.name.toLowerCase() === String(HASH.biome).toLowerCase());
    BIOME.start = (bi >= 0
      ? bi
      : (HASH.biome !== undefined && isFinite(+HASH.biome)
        ? +HASH.biome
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

  if (G.hero) {
    CAM.x = G.hero.x;
    CAM.y = G.hero.y + 0.4;
    CAM.z = G.hero.z;
  }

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
        if (!document.hidden) _last = performance.now();
      });
    }

    window.__cw = {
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
      rerollBounties, insureEquipped, applyBounties,
      beginExtract, useRiftDeep, hasRiftKey, riftOptions, updateRaid,
      openContainer, drawContainers, safeStore, safeTake, rollJunk, rollRandomJunk,
      resizeRenderer, clientToGame,
      setRotate: dir => {
        R.rotDir = dir === -1 ? -1 : 1;
        HASH.rotate = dir === 0 ? '0' : String(dir);
        resizeRenderer();
        UI.resize();
      },
    };
  }

  if (typeof document !== 'undefined') {
    const ld = document.getElementById('load');
    if (ld) ld.remove();
  }

  if (HASH.manual || HASH.record || typeof requestAnimationFrame !== 'function') return;
  _last = performance.now();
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
