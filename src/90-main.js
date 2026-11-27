// ============================================================================
// Cinderwatch: Ashen Rift — Isometric Follow Camera & Main Loop
// ============================================================================

const CAM = {
  yaw: PI / 4,
  elev: 38 * PI / 180,
  dist: 90,
  x: 0, y: 0, z: 0,
  zoom: 1.52,
  targetZoom: 1.52,
  base: 27,
  aspect: 1.6,
};

const _cr = new THREE.Vector3(), _cu = new THREE.Vector3(), _cd = new THREE.Vector3(), _ct = new THREE.Vector3();

function applyCamera() {
  const cam = R.cam, e = CAM.elev, sy = Math.sin(CAM.yaw), cy = Math.cos(CAM.yaw);
  _cd.set(Math.cos(e) * sy, Math.sin(e), Math.cos(e) * cy);
  _cr.set(cy, 0, -sy);
  _cu.set(-Math.sin(e) * sy, Math.cos(e), -Math.sin(e) * cy);

  const aspect = R.dw / R.dh;
  const base = Math.max(R.viewH, lerp(R.fitTall, R.fitW, smooth(0.62, 1.15, aspect)) / aspect);
  const vh = base / CAM.zoom;
  CAM.base = base;
  CAM.aspect = aspect;
  R.px = vh / R.ih;
  R.viewW = vh * aspect;
  // Keep Hero & combat arena sharp while preserving subtle miniature tilt-shift on far edges
  R.dofScale = 1.65;

  _ct.set(CAM.x, CAM.y, CAM.z)
    .addScaledVector(_cr, FX.shakeX)
    .addScaledVector(_cu, FX.shakeY - R.shiftY);

  // Sub-pixel snapping keeps ordered-dither pixel edges rock-steady while camera follows hero!
  const u = _ct.dot(_cr), v = _ct.dot(_cu);
  const us = Math.round(u / R.px) * R.px, vs = Math.round(v / R.px) * R.px;
  R.sub.set((u - us) / R.px, (v - vs) / R.px);
  R.ditherOfs.set(((Math.round(us / R.px) % 8) + 8) % 8, ((Math.round(vs / R.px) % 8) + 8) % 8);
  _ct.addScaledVector(_cr, us - u).addScaledVector(_cu, vs - v);

  cam.left = -vh * aspect / 2;
  cam.right = vh * aspect / 2;
  cam.top = vh / 2;
  cam.bottom = -vh / 2;
  cam.near = 1;
  cam.far = 210;
  cam.position.copy(_ct).addScaledVector(_cd, CAM.dist);
  cam.up.set(0, 1, 0);
  cam.lookAt(_ct);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  R.focusZ = CAM.dist;
  R.dofD = 26 * (_cd.x + _cd.z) - _ct.y * _cd.y;
}

function updateCamera(dt) {
  const away = G.phase === 'crumble' || G.phase === 'rise';
  let tx = G.hero ? G.hero.x : (G.B ? G.B.gate.x : 0);
  let tz = G.hero ? G.hero.z : (G.B ? G.B.gate.z : 0);
  let ty = G.hero ? G.hero.y + 0.4 : (G.B ? G.B.keepY + 0.4 : 0.4);
  if (away && G.phase === 'rise' && G.B) {
    tx = G.B.gate.x;
    tz = G.B.gate.z;
    ty = (G.B.keepY || 0) - 1.2;
  }
  if (!away && G.hero) {
    // Slight look-ahead toward cursor (desktop) or movement vector (touch/joystick)
    if (!UI.invOpen && !UI.forgeOpen && !UI.worldMapOpen && !G.hero.skillChoice && !G.hero.dead) {
      if (UI.isTouch) {
        const mv = UI.getMoveInput();
        tx += mv[0] * 1.35;
        tz += mv[1] * 1.35;
      } else if (UI.inside) {
        const aim = UI.getAimWorld();
        const dx = clamp(aim.x - G.hero.x, -8, 8);
        const dz = clamp(aim.z - G.hero.z, -8, 8);
        tx += dx * 0.08;
        tz += dz * 0.08;
      }
    }
    const panLim = BH - 3;
    tx = clamp(tx, -panLim, panLim);
    tz = clamp(tz, -panLim, panLim);
  }
  const rate = away ? 2.2 : 6.8;
  CAM.x = damp(CAM.x, tx, rate, dt);
  CAM.z = damp(CAM.z, tz, rate, dt);
  CAM.y = damp(CAM.y, ty, 4.0, dt);
  const wantZ = away ? 0.78 : (CAM.targetZoom || 1.52);
  CAM.zoom = damp(CAM.zoom, wantZ, away ? 2.4 : 7.5, dt);
}

function sfx(name, x, z, gain = 1, p = 0) {
  if (!AU.ready) return;
  const dx = x - CAM.x, dz = z - CAM.z;
  const u = dx * Math.cos(CAM.yaw) - dz * Math.sin(CAM.yaw);
  AU.play(name, clamp(u / ((R.viewW || 30) * 0.5), -1, 1) * 0.7, gain * clamp(1.15 - Math.hypot(dx, dz) / 38, 0.35, 1), p);
}

const _torch = [];
function step(rdt) {
  G.slowmo = Math.max(0, G.slowmo - rdt);
  const dt = rdt * (G.slowmo > 0 ? lerp(1, 0.3, sat(G.slowmo / 0.35)) : 1);
  G.t += dt;
  SH.uTime.value = G.t;
  const B = G.B;

  beginParts();
  G.hbars.length = 0;
  updateFX(dt, G.t);

  const live = G.phase === 'play' || G.phase === 'defeat';
  if (live) {
    if (G.hero && !G.hero.dead) {
      updateChunkStreaming(B, G.hero.x, G.hero.z, 1);
      updateFog(G.hero.x, G.hero.z);
    }
    const uiBlock = !!(UI.invOpen || UI.forgeOpen || UI.worldMapOpen || (G.hero && G.hero.skillChoice));
    const mv = UI.getMoveInput();
    const aim = (UI.isTouch || UI.touchAtkDown) ? UI.getCombatAim('attack') : UI.getAimWorld();
    const standAtk = UI.keys.has('ShiftLeft') || UI.keys.has('ShiftRight');
    const autoAtk = !!(UI.isTouchHud() && UI.autoAtk && !uiBlock);
    updateHero(dt, mv[0], mv[1], aim.x, aim.z, (UI.lmbDown || UI.touchAtkDown) && !uiBlock, standAtk, autoAtk);
    if (!(G.hero && G.hero.skillChoice)) updateArpgMonsters(dt);
    if (!(G.hero && G.hero.skillChoice)) updateMeteorsAndHazards(dt);
    if (!(G.hero && G.hero.skillChoice)) updateAndDrawProjectiles(dt);
    if (!(G.hero && G.hero.skillChoice)) updateAndDrawLoot(dt);
    if (!(G.hero && G.hero.skillChoice)) updatePortalAndObjective(dt);
    drawHero();
    for (const m of G.mons) drawArpgMonster(m, G.t);
  }

  // Waterfall / Lavafall ambient spray
  const spray = B.bio.spray;
  if (live && B.fallAt && spray === 'lava') {
    const f = B.fallAt, ax = Math.abs(f.oz), az = Math.abs(f.ox);
    if (rnd() < dt * 9) { const tau = rr(0.1, 1.1), o = f.ext + f.v0 * tau, sd = rr(-0.8, 0.8) * f.w; fxPart(f.x + f.ox * o + ax * sd, f.y - 4.5 * tau * tau, f.z + f.oz * o + az * sd, f.ox * rr(0.2, 1.2) + rr(-0.4, 0.4), rr(0.2, 1.6), f.oz * rr(0.2, 1.2) + rr(-0.4, 0.4), rr(0.6, 1.3), rr(0.045, 0.075), rr(1.8, 3), rr(0.6, 1.1), 0.12, { grav: 2.5, drag: 0.4, wob: 1 }); }
  }
  if (live && B.fallAt && spray === 'water') {
    const f = B.fallAt, ax = Math.abs(f.oz), az = Math.abs(f.ox);
    if (rnd() < dt * 14) { const tau = rr(0.7, 1.25), o = f.ext + f.v0 * tau, d = 4.5 * tau * tau, sd = rr(-0.8, 0.8) * f.w; fxSmoke(f.x + f.ox * o + ax * sd, f.y - d, f.z + f.oz * o + az * sd, f.ox * rr(0.1, 0.5), rr(-1.6, -0.6), f.oz * rr(0.1, 0.5), rr(0.9, 1.7), rr(0.3, 0.5), 0.8, 0.9, 1.15, 1.5, 0.14, { drag: 0.5 }); }
  }

  updateDebris(dt, FX.groundAt, d => {
    UI.coinFrom(d.p.x, d.p.y, d.p.z, d.value || 0);
    fxTimed(5, d.p.x, d.p.y, d.p.z, 0.5, 0.5, 2.4, 1.8, 0.6, 0.8, 0.12);
  });

  updatePhase(dt);
  updateCamera(dt);
  updateLights(dt, G.t, CAM.x, CAM.z);
  if (typeof WX !== 'undefined' && WX.u && WX.u.uCamXZ) WX.u.uCamXZ.value.set(CAM.x, CAM.z);

  // Feed Hero lantern, Portal, Forge, Shrines, visible drops & monsters into dynamic point-light pool
  _torch.length = 0;
  if (G.hero && !G.hero.dead) _torch.push(G.hero);
  if (G.portal) _torch.push(G.portal);
  if (G.forge && G.forge.lI > 0 && fogExpAt(G.forge.x, G.forge.z) > 0.14) _torch.push(G.forge);
  if (G.shrines) {
    for (const s of G.shrines) if (!s.used && s.lI > 0 && fogExpAt(s.x, s.z) > 0.14) _torch.push(s);
  }
  for (const d of G.loot) if (d.lI > 0 && fogExpAt(d.x, d.z) > 0.14) _torch.push(d);
  for (const m of G.mons) if (m.lI > 0 && !m.dead && fogExpAt(m.x, m.z) > 0.14) _torch.push(m);
  updateTorchLights(dt, _torch, CAM.x, CAM.z);
  collectMistLights();

  endParts();
  endFX();
  UI.update(rdt);

  if (AU.ready) {
    AU.setAmbience(sat(0.45 * LT.beaconOn + 0.1), sat(0.55 * B.bio.wind), G.bossAlive && G.phase === 'play' ? 1 : 0);
    AU.update(rdt);
  }
}

let _last = 0, _acc = 0, _frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (now - _last < 10.5) return;
  const raw = (now - _last) / 1000;
  const rdt = Math.min(0.05, Math.max(0.001, raw));
  _last = now;
  R.frameDt = rdt;

  const modalPaused = !!(G.paused || UI.invOpen || UI.forgeOpen || UI.worldMapOpen || (G.hero && G.hero.skillChoice));
  if (modalPaused) {
    updateCamera(rdt);
    UI.update(rdt);
  } else {
    step(rdt);
  }

  R.fade = Math.min(1, R.fade + rdt * 1.8);
  applyCamera();
  renderFrame();
  UI.draw();

  if (document.hidden || raw > 0.25) { _acc = 0; _frames = 0; return; }
  _acc += raw;
  _frames++;
  if (_acc >= 2) {
    const ms = _acc / _frames * 1000;
    R.fpsText = (1000 / ms).toFixed(0) + ' fps  ' + R.iw + 'x' + R.ih + '  mons ' + G.mons.length;
    _acc = 0; _frames = 0;
  }
}

function boot() {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) FX.shakeK = 0.25;
  initRenderer();
  initMaterials();
  resizeRenderer();
  initLights();
  initFX();
  initWeather();
  initKits();
  initArpgKits();
  UI.init();

  G.boardSeed = HASH.seed ? +HASH.seed : 1 + Math.floor(Math.random() * 9000);
  G.boardIndex = +(HASH.board || 0);
  G.level = +(HASH.level || 0);
  {
    const bi = HASH.biome === undefined ? -1 : BIOMES.findIndex(b => b.key === HASH.biome || b.name.toLowerCase() === String(HASH.biome).toLowerCase());
    BIOME.start = (bi >= 0 ? bi : HASH.biome !== undefined && isFinite(+HASH.biome) ? +HASH.biome : HASH.seed ? 0 : Math.floor(Math.random() * BIOMES.length)) - G.boardIndex;
  }

  const B = G.B = buildBoard(G.boardSeed++, G.boardIndex++);
  R.scene.add(B.group);
  activateBoard(B, true);
  populateFloor(B, false);

  // Snap camera straight onto hero on frame 0
  if (G.hero) {
    CAM.x = G.hero.x;
    CAM.y = G.hero.y + 0.4;
    CAM.z = G.hero.z;
  }

  window.addEventListener('resize', resizeRenderer);
  window.addEventListener('orientationchange', () => { resizeRenderer(); setTimeout(resizeRenderer, 150); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resizeRenderer);
  R.canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  R.canvas.addEventListener('webglcontextrestored', () => location.reload());
  document.addEventListener('visibilitychange', () => {
    AU.setPaused(document.hidden);
    if (!document.hidden) _last = performance.now();
  });

  window.__cw = {
    BH, CHUNK, NCH,
    G, R, CAM, UI, LT, FX, PX, MON, FOG,
    step, spawnLoot, rollItem, itemStatRows, pickupGroundLoot, spawnArpgMonster, killArpgMonster,
    spawnFloorBoss, openRiftPortal, enterRiftPortal,
    openSkillChoice, chooseSkillCard, selectOrConfirmSkillCard, selectOrConfirmReplaceSlot, gambleItem, enhanceEquipped,
    genLayout, buildBoard, updateChunkStreaming, ensureChunksAround, buildChunk, unloadChunk, activateChunkEntities, hibernateChunkEntities,
    fogExpAt, fogLiveAt,
    resizeRenderer, clientToGame,
    setRotate: dir => { R.rotDir = dir === -1 ? -1 : 1; HASH.rotate = dir === 0 ? '0' : String(dir); resizeRenderer(); },
  };

  const ld = document.getElementById('load');
  if (ld) ld.remove();
  if (HASH.manual) return;
  _last = performance.now();
  requestAnimationFrame(frame);
}

function start() {
  try { boot(); }
  catch (e) {
    const ld = document.getElementById('load');
    if (ld) ld.innerHTML = 'Cinderwatch: Ashen Rift failed to start.<br><small>' + e.message + '</small>';
    throw e;
  }
}
if (HASH.manual) start(); else requestAnimationFrame(() => setTimeout(start, 0));
