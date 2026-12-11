import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { BUS } from '../src/core/bus.js';
import {
  SKILL_KEY_LABELS,
  calcSalvageGold,
  calcSkillCooldown,
  calcArmorMitigation,
  calcGambleCost,
  calcEnhanceCost,
  calcXpNext,
  calcItemPower,
} from '../src/core/formulas.js';
import { STORAGE, STORAGE_KEYS } from '../src/core/storage.js';
import { BIOMES } from '../src/data/biomes.js';
import { MON, BIOME_PACKS } from '../src/data/monsters.js';
import { SKILLS, SKILL_IDS } from '../src/data/skills.js';
import { ITEM_BASES, LEGENDARY_UNIQUES } from '../src/data/items.js';
import { genLayout, genCampLayout, CAMP_R } from '../src/world/layout.js';
import { buildBoard, ensureChunksAround, disposeBoard } from '../src/world/terrain.js';
import { isWalkable } from '../src/gameplay/physics.js';
import { FX, clearFX } from '../src/render/fx.js';
import { CAM, updateCamera, snapCamera } from '../src/render/camera.js';
import { G, CAMP } from '../src/gameplay/state.js';
import { resolveLoadingMeta } from '../src/gameplay/floor.js';
import { FOG, FOG_N, resetFog, updateFog, revealFogDisc } from '../src/gameplay/fog.js';
import {
  rollItem, recalcHeroStats, salvageItem, rollJunk, rollRandomJunk, safeStore, safeTake, itemPower, itemSummary, itemStatRows,
  BAG_CAP, bagUsedCells, equipItem, unequipToBag, safeStoreEquip,
} from '../src/gameplay/inventory.js';
import { itemActions } from '../src/gameplay/item-actions.js';
import { BASE_UPGRADES, CONTAINERS, CAMP_STATIONS, JUNK, RIFT_KEY, stashCapOf, safeCapOf, upgradeCost, BOUNTY_REROLL, insuranceCost } from '../src/data/camp.js';
import {
  newCampState, loadCamp, saveCamp, ensureStarterKit, settleRaid, buyUpgrade, stashFree, departRaid, returnToCamp,
  ensureBounties, bountyDesc, rerollBounties, insureEquipped, CAMP_SAVE_VERSION,
} from '../src/gameplay/camp.js';
import { riftOptions, beginExtract, updateRaid, EXTRACT_TIME } from '../src/gameplay/raid.js';
import { openContainer, nearestContainer } from '../src/gameplay/containers.js';
import { DAMAGE_COLORS, spawnDamageNumber, updateFloaters, clearFloaters } from '../src/gameplay/combat-text.js';
import { hitArpgMonster, pickMonsterAt } from '../src/gameplay/combat.js';
import { PX } from '../src/ui/pixelfont.js';
import { U } from '../src/ui/context.js';
import { drawLoadingOverlay, drawBonfireTower, createLoadingState, showLoading, hideLoading } from '../src/ui/loading.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeFakeBoard() {
  return {
    dRoadAt: () => 20,
    dStrAt: () => 20,
    heightAt: () => 0,
    cliffAt: () => 0,
    keepY: 0,
    pois: [],
    roads: [],
    bridges: [],
    flames: [],
  };
}

function makeFakeHero() {
  return {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    lvl: 1,
    xp: 0,
    xpNext: calcXpNext(1),
    hp: 155,
    maxHp: 155,
    mana: 100,
    maxMana: 100,
    manaRegen: 5.5,
    flash: 0,
    flinch: 0,
    dead: false,
    buffs: { warcry: 0, frenzy: 0, shield: 0, conduit: 0, conduitTick: 0 },
    stats: { armor: 0, crit: 0.1, critMul: 1.75, dmg: 20, spd: 4.9, lifesteal: 0, skillBonus: 0, fireDmg: 0, shockDmg: 0, frostDmg: 0, cdr: 1, hpMax: 155 },
    equip: { weapon: null, shield: null, armor: null, helm: null },
    bag: [],
    skillSlots: [null, null, null],
    skillCds: [0, 0, 0],
    pendingPicks: 0,
    skillChoice: null,
  };
}

test('core: BUS subscribes, emits, unsubscribes cleanly', () => {
  BUS.clear();
  const seen = [];
  const fn = payload => seen.push(payload);
  BUS.on('test:evt', fn);
  BUS.emit('test:evt', { v: 1 });
  BUS.off('test:evt', fn);
  BUS.emit('test:evt', { v: 2 });
  assert.deepEqual(seen, [{ v: 1 }]);
  BUS.clear();
});

test('core: shared ARPG formulas compute deterministic values', () => {
  assert.deepEqual(SKILL_KEY_LABELS, ['RMB/1', 'Q/2', 'F/3']);
  assert.equal(calcSalvageGold({ power: 100 }), 35);
  assert.equal(calcSalvageGold({ power: 10 }), 10);
  assert.equal(calcSkillCooldown({ cd: 10 }, 1, 1), 10);
  assert.ok(Math.abs(calcSkillCooldown({ cd: 10 }, 3, 0.78) - 7.02) < 1e-9);
  assert.equal(calcSkillCooldown({ cd: 0.2 }, 5, 0.5), 0.5);
  assert.ok(Math.abs(calcArmorMitigation(50) - 100 / (100 + 50 * 1.9)) < 1e-9);
  assert.equal(calcArmorMitigation(0), 1);
  assert.equal(calcGambleCost(2), 150);
  assert.equal(calcEnhanceCost(2), 170);
  assert.equal(calcXpNext(1), 100);
  assert.equal(calcXpNext(2), 200);
  assert.ok(calcItemPower({ dmg: 20, armor: 5, hp: 20, crit: 0.1, spd: 0.05 }) > 0);
});

test('core: STORAGE degrades safely and round-trips with mock storage', () => {
  assert.equal(STORAGE.getNumber(STORAGE_KEYS.best, 7), 7);
  assert.equal(STORAGE.getBool(STORAGE_KEYS.autoAtk, true), true);
  assert.equal(STORAGE.setNumber(STORAGE_KEYS.best, 9), false);
  assert.equal(STORAGE.setBool(STORAGE_KEYS.muted, true), false);

  const mem = new Map();
  const mockStore = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };
  assert.equal(STORAGE.setNumber(STORAGE_KEYS.best, 12, mockStore), true);
  assert.equal(STORAGE.getNumber(STORAGE_KEYS.best, 1, mockStore), 12);
  assert.equal(STORAGE.setBool(STORAGE_KEYS.muted, true, mockStore), true);
  assert.equal(STORAGE.getBool(STORAGE_KEYS.muted, false, mockStore), true);
  assert.equal(STORAGE.setBool(STORAGE_KEYS.muted, false, mockStore), true);
  assert.equal(STORAGE.getBool(STORAGE_KEYS.muted, true, mockStore), false);
});

test('data: biome packs, skills, uniques, and bosses reference valid monsters with no TD remnants', () => {
  for (const bio of BIOMES) {
    assert.equal('mobs' in bio, false, `${bio.name} should not contain legacy TD field 'mobs'`);
    assert.equal('early' in bio, false, `${bio.name} should not contain legacy TD field 'early'`);
    assert.ok(Array.isArray(bio.boss) && bio.boss.length > 0);
    for (const bossId of bio.boss) {
      assert.ok(MON[bossId], `Missing boss monster definition: ${bossId}`);
    }
  }
  for (const [biomeKey, pack] of Object.entries(BIOME_PACKS)) {
    for (const monId of pack) {
      assert.ok(MON[monId], `Missing monster ${monId} in BIOME_PACKS[${biomeKey}]`);
    }
  }
  for (const id of SKILL_IDS) assert.ok(SKILLS[id]);
  for (const [slot, list] of Object.entries(LEGENDARY_UNIQUES)) {
    assert.ok(ITEM_BASES[slot], `Missing ITEM_BASES for legendary slot ${slot}`);
    assert.ok(Array.isArray(list) && list.length > 0);
    for (const uq of list) {
      assert.ok(uq.title && uq.power && uq.desc && Array.isArray(uq.tint));
    }
  }
});

test('world: genLayout produces 16 well-spaced POIs and connected roads', () => {
  const lay = genLayout(4, 0);
  assert.equal(lay.pois.length, 16);
  assert.ok(lay.keep);
  assert.ok(lay.arena);
  assert.ok(lay.pois.some(p => p.type === 'sanctum'));
  assert.ok(lay.roads.length >= 6);
  for (let i = 0; i < lay.pois.length; i++) {
    for (let j = i + 1; j < lay.pois.length; j++) {
      const a = lay.pois[i];
      const b = lay.pois[j];
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 10, `POIs ${a.type} and ${b.type} overlap`);
    }
  }
});

test('world: 基地布局满足建图要求，四个功能点都在围墙里', () => {
  const lay = genCampLayout(7);
  assert.equal(lay.kind, 'camp');
  assert.equal(lay.campR, CAMP_R);
  assert.equal(lay.pois.length, 5);
  assert.equal(lay.keep, lay.pois[0]);
  assert.equal(lay.keep.type, 'keep');
  assert.deepEqual(lay.pois.slice(1).map(p => p.type).sort(), ['campAltar', 'campBoard', 'campDepot', 'campForge']);
  assert.deepEqual(Object.keys(CAMP_STATIONS).sort(), ['campAltar', 'campBoard', 'campDepot']);
  assert.ok(lay.gate && lay.gate.z === lay.keep.z + 6.2);
  assert.equal(lay.arena, null);
  assert.ok(lay.stream.length >= 1);
  assert.deepEqual(lay.bridges, []);
  assert.deepEqual(lay.ponds, []);
  assert.ok(Number.isFinite(lay.cave.z));
  assert.equal(lay.roads.length, 7);
  for (const rd of lay.roads) {
    assert.ok(lay.pois[rd.a] && lay.pois[rd.b]);
    assert.ok(rd.pts.length >= 2);
    assert.equal(rd.L, (rd.pts.length - 1) * 1.2);
  }
  lay.pois.forEach((p, i) => {
    assert.equal(p.id, i);
    assert.equal(p.discovered, true);
    const d = Math.hypot(p.ux - p.x, p.uz - p.z);
    assert.ok(d > 3.4 && d < 3.6, `${p.type} 的使用点离中心 ${d}`);
    assert.ok(Math.hypot(p.x, p.z) + p.clearR < lay.campR, `${p.type} 放不进围墙`);
  });
  assert.deepEqual(genCampLayout(7), lay);
});

test('world: 基地地图建得出来，广场是平的，使用点可走、围墙挡人', () => {
  const B = buildBoard(7, 0, {}, 'camp');
  try {
    assert.equal(B.kind, 'camp');
    assert.equal(B.bio.key, 'ashen');
    assert.equal(B.campR, CAMP_R);
    ensureChunksAround(B, 0, 0, 2);
    const gateY = B.heightAt(B.gate.x, B.gate.z);
    assert.ok(Number.isFinite(gateY));
    assert.equal(B.fallAt, null);
    // 点 (x, z) 附近 pad 米内有没有碰撞体
    const near = (x, z, pad) => {
      let hit = false;
      B.forEachColliderNear(x, z,
        c => { if (Math.hypot(c.x - x, c.z - z) < c.r + pad) hit = true; },
        c => {
          const dx = c.bx - c.ax, dz = c.bz - c.az, l2 = dx * dx + dz * dz;
          const t = l2 > 1e-6 ? Math.min(l2, Math.max(0, (x - c.ax) * dx + (z - c.az) * dz)) / l2 : 0;
          if (Math.hypot(x - (c.ax + dx * t), z - (c.az + dz * t)) < c.r + pad) hit = true;
        });
      return hit;
    };
    for (const p of B.pois.slice(1)) {
      assert.ok(Math.abs(B.heightAt(p.ux, p.uz) - gateY) < 0.3, `${p.type} 的使用点不在广场的高度上`);
      assert.equal(near(p.ux, p.uz, 0.5), false, `${p.type} 的使用点被挡住了`);
    }
    for (const [x, z] of [[CAMP_R, 0], [0, CAMP_R], [-CAMP_R, 0], [0, -CAMP_R]]) assert.equal(near(x, z, 0.2), true, `围墙在 (${x}, ${z}) 没有碰撞体`);
    assert.equal(isWalkable(B, CAMP_R + 2, 0), false);
    assert.equal(isWalkable(B, 20, 0), true);
  } finally {
    disposeBoard(B);
  }
});

test('camp: 回基地时下一张是基地地图；营地里打不到也选不中怪', () => {
  const prev = { scene: G.scene, level: G.level, hero: G.hero, result: G.result, nextBoard: G.nextBoard };
  Object.assign(CAMP, newCampState());
  ensureStarterKit();
  CAMP.boardSeed = 4242;
  try {
    G.scene = 'result'; G.result = null; G.hero = null;
    assert.equal(returnToCamp(), true);
    assert.deepEqual(G.nextBoard, { seed: 4242, index: 0, kind: 'camp' });
    G.scene = 'camp';
    assert.equal(hitArpgMonster({ dead: false, hp: 10, dying: 0 }, 99, 'sword', 0, 0), 0);
    assert.equal(pickMonsterAt(0, 0), null);
  } finally {
    Object.assign(G, prev);
    Object.assign(CAMP, newCampState());
    ensureStarterKit();
  }
});

test('gameplay: fog skips redundant rebuilds when stationary and invalidates on reveal', () => {
  const prevB = G.B;
  const prevPortal = G.portal;
  G.B = makeFakeBoard();
  G.portal = null;

  try {
    resetFog();
    const v0 = FOG.version;
    assert.equal(updateFog(0, 0), true);
    assert.ok(FOG.version > v0);
    const v1 = FOG.version;

    assert.equal(updateFog(0, 0), false);
    assert.equal(FOG.version, v1);

    assert.equal(updateFog(12, 0), true);
    assert.ok(FOG.version > v1);
    const v2 = FOG.version;

    const changed = revealFogDisc(50, 50, 4, false, true);
    assert.equal(changed, true);
    assert.equal(FOG.version, v2 + 1);
    assert.equal(FOG.data.length, FOG_N * FOG_N * 4);
  } finally {
    G.B = prevB;
    G.portal = prevPortal;
  }
});

test('gameplay: inventory rolling, salvage gold, and hero stat recalculation stay consistent', () => {
  const prevHero = G.hero;
  const prevScene = G.scene;
  const prevGold = G.gold;
  const prevFloaters = G.floaters;
  const hero = makeFakeHero();
  G.scene = 'camp';
  G.hero = hero;
  G.gold = 0;
  G.floaters = [];

  try {
    const item = rollItem(2, 'rare', 'weapon');
    assert.equal(item.slot, 'weapon');
    assert.equal(item.rarity, 'rare');
    assert.ok(item.dmg > 0);

    hero.bag.push(item);
    const expectedGold = calcSalvageGold(item);
    salvageItem(0);
    assert.equal(G.gold, expectedGold);
    assert.equal(hero.bag.length, 0);

    hero.equip.weapon = rollItem(1, 'magic', 'weapon');
    recalcHeroStats(hero, true);
    assert.ok(hero.stats.dmg > 14);
    assert.ok(hero.stats.critMul >= 1.75);
    assert.equal(hero.hp, hero.maxHp);
  } finally {
    clearFloaters();
    G.hero = prevHero;
    G.scene = prevScene;
    G.gold = prevGold;
    G.floaters = prevFloaters;
  }
});

test('gameplay: combat damage numbers support crit, elements, anti-overlap stagger, and hitArpgMonster BUS event', () => {
  const prevB = G.B;
  const prevHero = G.hero;
  const prevMons = G.mons;
  const prevSlowmo = G.slowmo;
  const prevFloaters = G.floaters;
  const prevScene = G.scene;
  G.scene = 'raid'; // 基地里不结算伤害
  G.B = makeFakeBoard();
  G.hero = makeFakeHero();
  recalcHeroStats(G.hero, true);
  G.mons = [];
  clearFloaters();
  BUS.clear();

  try {
    const mon = {
      type: 'skel',
      def: MON.skel,
      x: 3,
      y: 0,
      z: 4,
      vx: 0,
      vz: 0,
      scale: 1,
      rad: 0.4,
      mass: 2,
      hp: 200,
      maxHp: 200,
      hitH: 0.7,
      flash: 0,
      flinch: 0,
      slowT: 0,
      burnT: 0,
      burnDps: 0,
      aggro: false,
      dead: false,
      dying: 0,
      elite: false,
      affixes: [],
    };
    G.mons.push(mon);

    const emitted = [];
    BUS.on('combat:damage', evt => emitted.push(evt));

    const dealt1 = hitArpgMonster(mon, 24, 'sword', 1, 0, -1);
    assert.ok(dealt1 > 0);
    assert.ok(mon.hp < 200);
    assert.equal(G.floaters.length, 1);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].target, mon);
    assert.equal(emitted[0].dmg, dealt1);

    const fCrit = spawnDamageNumber(mon, 88, { isCrit: true, kind: 'phys' });
    const fFrost = spawnDamageNumber(mon, 19, { isCrit: false, kind: 'frost' });
    assert.equal(fCrit.isCrit, true);
    assert.equal(fCrit.color, DAMAGE_COLORS.crit);
    assert.equal(fCrit.text, '暴击 88');
    assert.equal(fFrost.color, DAMAGE_COLORS.frost);
    assert.equal(fFrost.text, '19');

    // Cap enforcement preserves crits when crowded
    for (let i = 0; i < 80; i++) spawnDamageNumber(mon, 5 + i, { isCrit: false });
    assert.equal(G.floaters.length, 64);
    assert.ok(G.floaters.some(fl => fl.isCrit));

    updateFloaters(2.0);
    assert.equal(G.floaters.length, 0);
  } finally {
    clearFloaters();
    clearFX();
    FX.parts.length = 0;
    BUS.clear();
    G.B = prevB;
    G.hero = prevHero;
    G.mons = prevMons;
    G.slowmo = prevSlowmo;
    G.floaters = prevFloaters;
    G.scene = prevScene;
  }
});

test('ui: PX supports center/right alignments identically to shorthands and removes TD icons', () => {
  const prevDocument = globalThis.document;
  globalThis.document = {
    createElement() {
      return {
        width: 0,
        height: 0,
        getContext() {
          return { fillStyle: '#fff', fillRect() {} };
        },
      };
    },
  };

  try {
    const drawXs = [];
    const ctx = {
      imageSmoothingEnabled: true,
      globalAlpha: 1,
      drawImage(_cv, dx) { drawXs.push(dx); },
    };
    const label = '1234';
    const tw = PX.measure(label) * 2;

    drawXs.length = 0;
    PX.text(ctx, label, 100, 10, 2, '#fff', { align: 'center' });
    const dxCenterLong = drawXs[0];

    drawXs.length = 0;
    PX.text(ctx, label, 100, 10, 2, '#fff', { align: 'c' });
    const dxCenterShort = drawXs[0];
    assert.equal(dxCenterLong, dxCenterShort);
    assert.equal(dxCenterLong, 100 - Math.round(tw / 2));

    drawXs.length = 0;
    PX.text(ctx, label, 100, 10, 2, '#fff', { align: 'right' });
    const dxRightLong = drawXs[0];

    drawXs.length = 0;
    PX.text(ctx, label, 100, 10, 2, '#fff', { align: 'r' });
    const dxRightShort = drawXs[0];
    assert.equal(dxRightLong, dxRightShort);
    assert.equal(dxRightLong, 100 - tw);

    for (const legacyIcon of ['archer', 'bombard', 'spire', 'guard', 'upgrade', 'sell']) {
      assert.equal(PX.icons.includes(legacyIcon), false, `Legacy TD icon '${legacyIcon}' should be removed`);
    }
    assert.equal(PX.icons.includes('coin'), true);
    assert.equal(PX.icons.includes('skPotion'), true);
  } finally {
    globalThis.document = prevDocument;
  }
});

test('camp: 数据表自洽（升级、容器、材料）', () => {
  const ids = BASE_UPGRADES.map(u => u.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const u of BASE_UPGRADES) {
    assert.ok(u.max >= 1 && u.base > 0 && u.name && u.per);
    for (let l = 1; l < u.max; l++) assert.ok(upgradeCost(u, l) > upgradeCost(u, l - 1));
  }
  for (const k of Object.keys(CONTAINERS)) {
    const c = CONTAINERS[k];
    assert.ok(Math.abs(c.gearRarity[0] + c.gearRarity[1] + c.gearRarity[2] - 1) < 1e-9);
    assert.ok(c.gear >= 0 && c.gear <= 1 && c.key >= 0 && c.key <= 1 && c.gold[0] <= c.gold[1]);
  }
  assert.equal(stashCapOf({}), 24);
  assert.equal(stashCapOf({ stash: 3 }), 60);
  assert.equal(safeCapOf({}), 2);
  assert.equal(safeCapOf({ secure: 2 }), 4);
  assert.ok(JUNK.filter(j => j.minFloor === 0).length >= 50);
});

test('camp: 存档往返，坏数据退回默认值', () => {
  const mem = new Map();
  const store = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  const saved = {
    version: CAMP_SAVE_VERSION,
    gold: 500, lvl: 3, xp: 12, unlockedFloor: 2, startFloor: 1, runs: 4, extracts: 2, deaths: 1, deepest: 3,
    up: { might: 2, vitality: 99, nope: 3 },
    stash: [rollJunk('gem', 3), null, { bad: true }],
    equip: { weapon: rollItem(1, 'rare', 'weapon'), shield: 'nope' },
    skills: [{ id: 'storm', rank: 2 }, null, { id: 'nope', rank: 9 }],
  };
  mem.set(STORAGE_KEYS.camp, JSON.stringify(saved));
  loadCamp(store);
  assert.equal(CAMP.gold, 500);
  assert.equal(CAMP.up.might, 2);
  assert.equal(CAMP.up.vitality, 5);
  assert.equal('nope' in CAMP.up, false);
  assert.equal(CAMP.stash.length, 1);
  assert.equal(CAMP.equip.weapon.slot, 'weapon');
  assert.ok(CAMP.equip.shield && CAMP.equip.shield.slot === 'shield');
  assert.deepEqual(CAMP.skills[0], { id: 'storm', rank: 2 });
  assert.deepEqual(CAMP.skills[1], { id: 'warcry', rank: 1 });
  assert.equal(CAMP.skills[2], null);
  CAMP.gold = 777;
  saveCamp(store);
  loadCamp(store);
  assert.equal(CAMP.gold, 777);
  // 低于当前版本的旧存档会自动清档重置，避免旧版高数值污染新版体验
  mem.set(STORAGE_KEYS.camp, JSON.stringify({ version: 2, gold: 9999, lvl: 10, extracts: 9 }));
  loadCamp(store);
  assert.equal(CAMP.version, CAMP_SAVE_VERSION);
  assert.equal(CAMP.lvl, 1);
  assert.equal(CAMP.gold, 0);
  assert.equal(CAMP.tutorialDone, false);
  // 坏掉的存档不该抛错，也不该卡死游戏
  mem.set(STORAGE_KEYS.camp, '{not json');
  loadCamp(store);
  assert.equal(CAMP.lvl, 1);
  mem.set(STORAGE_KEYS.camp, '[1,2,3]');
  loadCamp(store);
  assert.equal(CAMP.gold, 0);
  Object.assign(CAMP, newCampState());
  ensureStarterKit();
});

test('camp: 基地升级花金币永久加成，金币不够买不了', () => {
  const prevGold = G.gold;
  Object.assign(CAMP, newCampState());
  ensureStarterKit();
  try {
    CAMP.gold = 1000;
    assert.equal(buyUpgrade('might'), true);
    assert.equal(CAMP.up.might, 1);
    assert.equal(CAMP.gold, 1000 - BASE_UPGRADES.find(u => u.id === 'might').base);
    assert.equal(buyUpgrade('nope'), false);
    CAMP.gold = 0;
    assert.equal(buyUpgrade('might'), false);
    const h = makeFakeHero();
    recalcHeroStats(h, true);
    assert.equal(h.stats.dmg, Math.round(20 * 1.06));
    assert.ok(stashFree() >= 24);
  } finally {
    Object.assign(CAMP, newCampState());
    ensureStarterKit();
    G.gold = prevGold;
  }
});

test('raid: 撤离把背包、保险箱和金币入库，阵亡丢带入只留保险箱', () => {
  const prev = { hero: G.hero, scene: G.scene, gold: G.gold, slain: G.slain, level: G.level, runT: G.runT, result: G.result };
  Object.assign(CAMP, newCampState());
  ensureStarterKit();
  try {
    G.scene = 'raid'; G.phase = 'play'; G.level = 1; G.runT = 65; G.slain = 7; G.hero = makeFakeHero(); G.gold = 120;
    G.hero.equip = { weapon: rollItem(1, 'rare', 'weapon'), shield: null, armor: null, helm: null };
    G.hero.bag = [rollJunk('gem', 3)];
    G.hero.safe = [rollJunk('bone'), null];
    const r = settleRaid('extract');
    assert.equal(r.kind, 'extract');
    assert.equal(r.gold, 120);
    assert.equal(r.kept.length, 2);
    assert.equal(r.floor, 2);
    assert.equal(r.kills, 7);
    assert.equal(CAMP.gold, 120);
    assert.equal(CAMP.stash.length, 2);
    assert.equal(CAMP.equip.weapon.slot, 'weapon');
    assert.equal(CAMP.extracts, 1);
    assert.equal(CAMP.unlockedFloor, 2);
    assert.equal(G.scene, 'result');
    assert.equal(G.result, r);

    G.scene = 'raid'; G.level = 1; G.runT = 20; G.slain = 0; G.hero = makeFakeHero(); G.gold = 50;
    G.hero.equip = { weapon: rollItem(1, 'magic', 'weapon'), shield: null, armor: null, helm: null };
    G.hero.bag = [rollJunk('ore')];
    G.hero.safe = [rollJunk('gem', 3), null];
    const r2 = settleRaid('death');
    assert.equal(r2.kind, 'death');
    assert.equal(r2.lost.length, 2);
    assert.equal(r2.goldLost, 50);
    assert.equal(r2.safe.length, 1);
    assert.equal(CAMP.gold, 120);
    assert.equal(CAMP.stash.length, 3);
    assert.equal(CAMP.equip.weapon.name, '守望者铁剑');
    assert.equal(CAMP.deaths, 1);
    assert.equal(CAMP.runs, 2);
  } finally {
    Object.assign(CAMP, newCampState());
    ensureStarterKit();
    Object.assign(G, prev);
  }
});

test('raid: 钥匙撤离点要有钥匙并用掉钥匙，首领裂隙可以深入', () => {
  const prev = { hero: G.hero, portal: G.portal, exits: G.exits, scene: G.scene, phase: G.phase, extracting: G.extracting, extractTarget: G.extractTarget };
  try {
    G.scene = 'raid'; G.phase = 'play'; G.portal = null; G.extracting = 0; G.extractTarget = null;
    G.hero = makeFakeHero(); G.hero.bag = []; G.hero.dead = false;
    G.exits = [
      { x: 0, y: 0, z: 0, kind: 'field', need: 'key', alive: true },
      { x: 0, y: 0, z: 0, kind: 'boss', need: null, alive: true },
    ];
    const keyExit = { kind: 'exit', idx: 0 }, bossExit = { kind: 'exit', idx: 1 };
    assert.equal(riftOptions(keyExit).canExtract, false);
    assert.equal(riftOptions(keyExit).canDeep, false);
    assert.equal(beginExtract(keyExit), false);
    G.hero.bag.push(rollJunk(RIFT_KEY.id, 1));
    assert.equal(riftOptions(keyExit).canExtract, true);
    assert.equal(beginExtract(keyExit), true);
    assert.equal(G.extracting, EXTRACT_TIME);
    assert.equal(G.hero.bag.length, 0);
    assert.equal(riftOptions(bossExit).canDeep, false);
    assert.equal(riftOptions(bossExit).canExtract, true);
  } finally {
    Object.assign(G, prev);
    clearFloaters();
  }
});

test('raid: 计时 18:00 预警、20:00 崩塌掉血（不再每 30 秒狂暴）', () => {
  const prev = { hero: G.hero, scene: G.scene, phase: G.phase, raidT: G.raidT, raidStep: G.raidStep, raidMul: G.raidMul, runT: G.runT, collapse: G.collapse, collapseAcc: G.collapseAcc, stormWarned: G.stormWarned, mons: G.mons, extracting: G.extracting };
  try {
    G.scene = 'raid'; G.phase = 'play'; G.mons = []; G.extracting = 0; G.extractTarget = null;
    G.raidT = 0; G.raidStep = 0; G.raidMul = 1; G.runT = 0; G.collapse = false; G.collapseAcc = 0; G.stormWarned = false;
    G.hero = makeFakeHero();
    updateRaid(30);
    assert.equal(G.raidStep, 0);
    assert.equal(G.raidMul, 1);
    assert.equal(G.stormWarned, false);
    assert.equal(G.collapse, false);
    assert.equal(G.hero.hp, G.hero.maxHp);
    updateRaid(1060);
    assert.equal(G.stormWarned, true);
    assert.equal(G.collapse, false);
    updateRaid(200);
    assert.equal(G.collapse, true);
    assert.ok(G.hero.hp < G.hero.maxHp);
  } finally {
    Object.assign(G, prev);
  }
});

test('containers: 开箱放入容器内弹窗清单且不直喷地面，同一个箱子不能开两次', () => {
  const prev = { loot: G.loot, containers: G.containers, level: G.level, scene: G.scene, hero: G.hero, floaters: G.floaters };
  try {
    G.scene = 'raid'; G.level = 0; G.loot = []; G.hero = makeFakeHero(); G.floaters = [];
    const box = { kind: 'relic', x: 0, y: 0, z: 0, opened: false };
    G.containers = [box];
    assert.equal(openContainer(box), true);
    assert.equal(box.opened, true);
    assert.ok(Array.isArray(box.items) && box.items.length >= 1);
    assert.equal(G.loot.length, 0);
    for (const it of box.items) assert.ok(it && it.slot);
    assert.equal(openContainer(box), false);
    assert.equal(nearestContainer(G.hero, 99), box);
    box.items.length = 0;
    assert.equal(nearestContainer(G.hero, 99), null);
  } finally {
    clearFX();
    clearFloaters();
    Object.assign(G, prev);
  }
});

test('inventory: 材料只用来卖钱，保险箱能存能取，营地卖价有加成', () => {
  const prev = { hero: G.hero, scene: G.scene, gold: G.gold };
  const prevUp = CAMP.up;
  try {
    CAMP.up = {};
    const gem = rollJunk('gem', 5);
    assert.equal(gem.slot, 'junk');
    assert.equal(gem.value, 176);
    assert.equal(gem.rarity, 'rare');
    assert.equal(itemPower(gem), 176);
    assert.equal(calcSalvageGold(gem), 176);
    assert.match(itemSummary(gem), /金/);
    assert.equal(itemStatRows(gem)[0].label, '价值');
    assert.equal(rollJunk(RIFT_KEY.id, 0).name, '裂隙钥匙');
    const low = rollRandomJunk(0);
    assert.ok(JUNK.filter(j => !j.valuable).some(j => j.id === low.junk));

    G.scene = 'raid';
    const h = makeFakeHero();
    h.bag = [rollJunk('ore'), rollJunk('bone')]; h.safe = [null, null]; G.hero = h;
    assert.equal(safeStore(0), true);
    assert.equal(h.safe[0].junk, 'ore');
    assert.equal(h.bag.length, 1);
    assert.equal(safeStore(0), true);
    assert.equal(safeStore(0), false);
    assert.equal(safeTake(1), true);
    assert.equal(h.bag[0].junk, 'bone');

    G.scene = 'camp'; G.gold = 0;
    CAMP.up = { trader: 2 };
    h.bag = [rollJunk('ore')];
    salvageItem(0);
    assert.equal(G.gold, Math.round(24 * 1.2));
  } finally {
    CAMP.up = prevUp;
    Object.assign(G, prev);
  }
});

test('camp: 悬赏在撤离后推进、完成领赏并换新，阵亡不推进', () => {
  const prev = { hero: G.hero, scene: G.scene, gold: G.gold, slain: G.slain, level: G.level, runT: G.runT, raidLog: G.raidLog, raidGold: G.raidGold, result: G.result };
  Object.assign(CAMP, newCampState());
  ensureStarterKit();
  try {
    ensureBounties();
    assert.equal(CAMP.bounties.length, 3);
    assert.equal(new Set(CAMP.bounties.map(b => b.id)).size, 3);
    for (const b of CAMP.bounties) assert.ok(b.target > 0 && b.pay > 0 && bountyDesc(b).length > 4);
    // 放两张好验证的悬赏，再带着成绩撤离
    CAMP.bounties[0] = { id: 'salvage', tier: 0, target: 4, pay: 90, prog: 1 };
    CAMP.bounties[1] = { id: 'extract', tier: 0, target: 3, pay: 120, prog: 0 };
    CAMP.bounties[2] = { id: 'slay', tier: 0, target: 50, pay: 90, prog: 0 };
    CAMP.gold = 0;
    CAMP.questDone = true;
    G.scene = 'raid'; G.level = 0; G.runT = 30; G.slain = 9; G.hero = makeFakeHero(); G.gold = 0;
    G.raidLog = { boxes: 5, boss: 0, keyExit: 0, guardians: 9, backstabs: 0, visitedRed: 0, pois: [] };
    G.hero.equip = { weapon: null, shield: null, armor: null, helm: null };
    G.hero.bag = [rollJunk('ore'), rollJunk('bone'), rollJunk('shard')]; // 带回 3 件材料，加上原来的 1 件正好完成
    G.hero.safe = [];
    const r = settleRaid('extract');
    assert.deepEqual(r.bounties, [{ name: '拾荒令', pay: 90 }]);
    assert.equal(CAMP.gold, 90);
    assert.equal(CAMP.bounties[0].prog, 0); // 完成的那张换成了一张新的
    assert.equal(new Set(CAMP.bounties.map(b => b.id)).size, 3);
    assert.equal(CAMP.bounties[1].prog, 1); // 生还者 1/3
    const slay = CAMP.bounties.find(b => b.id === 'slay');
    assert.equal(slay.prog, 9); // 清剿令 9/50
    // 阵亡不推进
    G.scene = 'raid'; G.hero = makeFakeHero(); G.gold = 0; G.slain = 40;
    G.raidLog = { boxes: 9, boss: 0, keyExit: 0 };
    const r2 = settleRaid('death');
    assert.equal(r2.bounties.length, 0);
    assert.equal(CAMP.bounties.find(b => b.id === 'extract').prog, 1);
    // 换一批要花钱
    CAMP.gold = 0;
    assert.equal(rerollBounties(), false);
    CAMP.gold = BOUNTY_REROLL;
    assert.equal(rerollBounties(), true);
    assert.equal(CAMP.gold, 0);
    assert.equal(CAMP.bounties.length, 3);
  } finally {
    Object.assign(CAMP, newCampState());
    ensureStarterKit();
    Object.assign(G, prev);
  }
});

test('camp: 投保过的装备阵亡后赔回仓库，保险只管一局', () => {
  const prev = { hero: G.hero, scene: G.scene, gold: G.gold, result: G.result };
  Object.assign(CAMP, newCampState());
  ensureStarterKit();
  try {
    G.scene = 'camp'; G.hero = makeFakeHero(); G.gold = 0;
    G.hero.equip = CAMP.equip;
    const sword = CAMP.equip.weapon, shield = CAMP.equip.shield;
    assert.equal(insureEquipped('weapon'), false); // 没钱投不了
    G.gold = 1000;
    assert.equal(insureEquipped('weapon'), true);
    assert.equal(sword.insured, true);
    assert.equal(G.gold, 1000 - insuranceCost(sword));
    assert.equal(insureEquipped('weapon'), false); // 不能重复投
    // 阵亡：投保的剑赔回仓库，没投保的盾丢了
    G.scene = 'raid'; G.hero = makeFakeHero(); G.hero.bag = []; G.hero.safe = [];
    G.hero.equip = { weapon: sword, shield: shield, armor: null, helm: null };
    const r = settleRaid('death');
    assert.deepEqual(r.insured, [sword]);
    assert.ok(r.lost.includes(shield) && !r.lost.includes(sword));
    assert.equal(sword.insured, false); // 保险已经用掉
    assert.ok(CAMP.stash.includes(sword));
  } finally {
    Object.assign(CAMP, newCampState());
    ensureStarterKit();
    Object.assign(G, prev);
  }
});

test('inventory: 局内能把身上的装备卸到背包，或者直接放进保险箱', () => {
  const prev = { hero: G.hero, scene: G.scene, gold: G.gold };
  const prevUp = CAMP.up;
  try {
    CAMP.up = {};
    G.scene = 'raid';
    const h = makeFakeHero();
    h.safe = [null, null]; h.bag = []; G.hero = h;
    const sword = rollItem(0, 'rare', 'weapon');
    const helm = rollItem(0, 'magic', 'helm');
    // 先只带武器量一次攻击，卸下后少的正好是武器加的
    h.equip.weapon = sword;
    recalcHeroStats(h, true);
    const dmgWith = h.stats.dmg;

    assert.equal(unequipToBag('weapon'), true);
    assert.equal(h.equip.weapon, null);
    assert.equal(h.bag[0], sword);
    assert.equal(h.stats.dmg, dmgWith - sword.dmg);

    h.equip.helm = helm;
    recalcHeroStats(h, true);
    const hpWith = h.maxHp;
    assert.equal(safeStoreEquip('helm'), true);
    assert.equal(h.equip.helm, null);
    assert.deepEqual(h.safe, [helm, null]);
    assert.equal(h.maxHp, hpWith - helm.hp);
    assert.equal(h.bag.length, 1); // 不经过背包

    // 背包满了卸不了，东西还在身上
    while (h.bag.length < BAG_CAP) h.bag.push(rollJunk('bone'));
    const plate = rollItem(0, 'common', 'armor');
    h.equip.armor = plate; recalcHeroStats(h, false);
    const bagBefore = h.bag.slice();
    assert.equal(unequipToBag('armor'), false);
    assert.equal(h.equip.armor, plate);
    assert.deepEqual(h.bag, bagBefore);

    // 保险箱满了也放不进去
    const ore = rollJunk('ore');
    h.safe[1] = ore;
    assert.equal(safeStoreEquip('armor'), false);
    assert.equal(h.equip.armor, plate);
    assert.deepEqual(h.safe, [helm, ore]);

    // 基地里没有这两个操作（基地里是放回仓库）
    G.scene = 'camp';
    assert.equal(unequipToBag('armor'), false);
    assert.equal(safeStoreEquip('armor'), false);
    assert.equal(h.equip.armor, plate);
  } finally {
    CAMP.up = prevUp;
    Object.assign(G, prev);
  }
});

test('inventory: 换装一进一出不占新格子，仓库再多也不丢东西；捡到东西直接穿、背包满了才静默丢回地面', () => {
  const prev = { hero: G.hero, scene: G.scene, gold: G.gold, loot: G.loot };
  try {
    // 基地：仓库里放着 21 件（20 份材料和一件武器），把那件武器换到身上，取走一件放回一件，件数不变
    Object.assign(CAMP, newCampState());
    G.scene = 'camp';
    const h = makeFakeHero(); G.hero = h;
    h.equip = { weapon: rollItem(0, 'common', 'weapon'), shield: null, armor: null, helm: null };
    const oldSword = h.equip.weapon;
    const bag = [];
    for (let i = 0; i < 20; i++) bag.push(rollJunk('bone'));
    const newSword = rollItem(0, 'rare', 'weapon');
    bag.push(newSword);
    h.bag = bag;
    CAMP.gold = 0;
    equipItem(newSword, bag.indexOf(newSword));
    assert.equal(h.equip.weapon, newSword);
    assert.equal(bag.length, 21);
    assert.ok(bag.includes(oldSword));
    assert.ok(!bag.includes(newSword));
    assert.equal(bag.filter(it => it.slot === 'junk').length, 20);
    assert.equal(CAMP.gold, 0);

    // 局内：捡到更好的武器直接穿上，背包满了就把末尾占格物品静默丢到地面腾出空位
    G.scene = 'raid';
    G.loot = [];
    const h2 = makeFakeHero(); G.hero = h2;
    h2.equip = { weapon: rollItem(0, 'common', 'weapon', 'blade'), shield: null, armor: null, helm: null };
    const old2 = h2.equip.weapon;
    h2.bag = [];
    for (let i = 0; i < BAG_CAP; i++) h2.bag.push(rollJunk('shard'));
    const last = h2.bag[h2.bag.length - 1];
    G.gold = 0;
    const found = rollItem(0, 'rare', 'weapon', 'blade');
    equipItem(found);
    assert.equal(h2.equip.weapon, found);
    assert.equal(bagUsedCells(h2.bag), BAG_CAP);
    assert.ok(h2.bag.includes(old2));
    assert.ok(!h2.bag.includes(last));
    assert.equal(G.gold, 0);
    assert.ok(G.loot.some(d => d && d.item === last));

    // 局内：从背包里换装（同占位），背包是满的也不卖东西
    G.gold = 0;
    equipItem(old2, h2.bag.indexOf(old2));
    assert.equal(h2.equip.weapon, old2);
    assert.equal(bagUsedCells(h2.bag), BAG_CAP);
    assert.ok(h2.bag.includes(found));
    assert.equal(G.gold, 0);
  } finally {
    Object.assign(CAMP, newCampState());
    ensureStarterKit();
    Object.assign(G, prev);
  }
});

test('item-actions: 每个位置给出能做的事，条件不满足时置灰并说明原因', () => {
  const prev = { hero: G.hero, scene: G.scene, gold: G.gold };
  const prevUp = CAMP.up;
  const ids = t => { const r = itemActions(t); return r ? r.list.map(a => a.id) : null; };
  const fillBag = h => { h.bag.length = 0; while (h.bag.length < BAG_CAP) h.bag.push(rollJunk('bone')); };
  try {
    CAMP.up = {};
    G.scene = 'raid';
    const h = makeFakeHero(); h.safe = [null, null]; h.bag = []; G.hero = h;
    const sword = rollItem(0, 'rare', 'weapon');
    h.equip.weapon = sword;

    // 穿在身上的：卸下、放进保险箱；空槽位没有东西可操作
    assert.deepEqual(ids({ where: 'equip', slot: 'weapon' }), ['unequip', 'safeEquip']);
    assert.equal(itemActions({ where: 'equip', slot: 'armor' }), null);

    // 背包满了卸不了，保险箱满了放不进
    fillBag(h);
    h.safe[0] = rollJunk('ore'); h.safe[1] = rollJunk('ore');
    let r = itemActions({ where: 'equip', slot: 'weapon' });
    assert.deepEqual(r.list.map(a => [a.id, a.enabled, a.reason]), [['unequip', false, '背包已满'], ['safeEquip', false, '保险箱已满']]);
    assert.equal(r.item, sword);

    // 背包里的装备：穿戴、放进保险箱、丢弃到地面；身上已有同部位的会说换下什么
    h.bag.length = 0; h.safe = [null, null];
    const axe = rollItem(0, 'magic', 'weapon'), gem = rollJunk('gem');
    h.bag.push(axe, gem);
    r = itemActions({ where: 'bag', idx: 0, uid: axe.uid });
    assert.deepEqual(r.list.map(a => a.id), ['equip', 'safe', 'drop']);
    assert.equal(r.list[0].label, '替换穿戴');
    assert.ok(r.list[0].sub.endsWith(sword.name));
    assert.equal(r.list[2].label, '丢弃到地面');
    assert.equal(r.list[2].tone, 'danger');

    // 背包里的材料：放进保险箱、丢弃到地面，没有穿戴
    r = itemActions({ where: 'bag', idx: 1 });
    assert.deepEqual(r.list.map(a => a.id), ['safe', 'drop']);
    assert.equal(r.list[1].label, '丢弃到地面');

    // 下标变了按 uid 找回；uid 对不上就是东西已经不在了
    h.bag.unshift(rollJunk('ore'));
    r = itemActions({ where: 'bag', idx: 99, uid: axe.uid });
    assert.equal(r.item, axe);
    assert.equal(r.idx, 1);
    assert.equal(itemActions({ where: 'bag', idx: 0, uid: 123456789 }), null);

    // 保险箱里的：取回背包，背包满了取不了
    h.safe[0] = axe;
    assert.deepEqual(ids({ where: 'safe', idx: 0 }), ['take']);
    fillBag(h);
    r = itemActions({ where: 'safe', idx: 0, uid: axe.uid });
    assert.deepEqual([r.list[0].enabled, r.list[0].reason], [false, '背包已满']);

    // 基地仓库面板：穿在身上的能放回仓库、投保
    Object.assign(CAMP, newCampState());
    ensureStarterKit();
    G.scene = 'camp';
    const hc = makeFakeHero(); hc.equip = CAMP.equip; hc.bag = CAMP.stash; G.hero = hc;
    const w = CAMP.equip.weapon;
    assert.deepEqual(ids({ where: 'equip', slot: 'weapon' }), ['unstash', 'insure']);
    CAMP.gold = 0;
    r = itemActions({ where: 'equip', slot: 'weapon' });
    assert.deepEqual([r.list[1].label, r.list[1].enabled, r.list[1].reason], ['投保 ' + insuranceCost(w) + ' 金', false, '金币不够']);
    CAMP.gold = 9999;
    assert.equal(itemActions({ where: 'equip', slot: 'weapon' }).list[1].enabled, true);
    assert.equal(insureEquipped('weapon'), true);
    r = itemActions({ where: 'equip', slot: 'weapon' });
    assert.deepEqual([r.list[1].label, r.list[1].enabled], ['已投保', false]);

    // 仓库里的：装备能带到身上，材料只能卖
    const ore2 = rollJunk('ore'), cape = rollItem(0, 'rare', 'armor');
    CAMP.stash.push(ore2, cape);
    r = itemActions({ where: 'stash', uid: ore2.uid });
    assert.deepEqual([r.item, ...r.list.map(a => a.id)], [ore2, 'sell']);
    r = itemActions({ where: 'stash', uid: cape.uid });
    assert.deepEqual(r.list.map(a => a.id), ['wear', 'sell']);
    assert.equal(r.list[0].label, '带在身上');
    hc.equip.armor = cape;
    assert.equal(itemActions({ where: 'stash', uid: cape.uid }).list[0].label, '换到身上');

    // 局内才有的位置，在基地里没有操作
    assert.equal(itemActions({ where: 'bag', idx: 0 }), null);
    assert.equal(itemActions({ where: 'safe', idx: 0 }), null);
  } finally {
    CAMP.up = prevUp;
    Object.assign(CAMP, newCampState());
    ensureStarterKit();
    Object.assign(G, prev);
  }
});

test('camp: 保险只管一局，撤离后要重新投保；阵亡时放在保险箱里的投保装备带回来也不再带保险', () => {
  const prev = { hero: G.hero, scene: G.scene, gold: G.gold, result: G.result };
  Object.assign(CAMP, newCampState());
  ensureStarterKit();
  try {
    // 投保后带着装备成功撤离：装备还在身上，保险没有了
    CAMP.gold = 1000;
    G.scene = 'camp'; G.hero = makeFakeHero(); G.hero.equip = CAMP.equip; G.hero.bag = CAMP.stash;
    assert.equal(insureEquipped('weapon'), true);
    const sword = CAMP.equip.weapon;
    assert.equal(sword.insured, true);
    G.scene = 'raid'; G.hero = makeFakeHero(); G.hero.bag = []; G.hero.safe = [];
    G.hero.equip = { weapon: sword, shield: CAMP.equip.shield, armor: null, helm: null };
    assert.equal(settleRaid('extract').kind, 'extract');
    assert.equal(CAMP.equip.weapon, sword);
    assert.equal(sword.insured, false);

    // 投保的装备放进了保险箱，然后阵亡：赔回仓库，保险也用掉了
    CAMP.gold = 1000;
    G.scene = 'camp'; G.hero = makeFakeHero(); G.hero.equip = CAMP.equip; G.hero.bag = CAMP.stash;
    const helm = rollItem(0, 'rare', 'helm');
    CAMP.equip.helm = helm;
    assert.equal(insureEquipped('helm'), true);
    G.scene = 'raid'; G.hero = makeFakeHero(); G.hero.bag = []; G.hero.safe = [helm, null];
    G.hero.equip = { weapon: null, shield: CAMP.equip.shield, armor: null, helm: null };
    assert.equal(settleRaid('death').kind, 'death');
    assert.ok(CAMP.stash.includes(helm));
    assert.equal(helm.insured, false);
  } finally {
    Object.assign(CAMP, newCampState());
    ensureStarterKit();
    Object.assign(G, prev);
  }
});

test('transition: 切图进入 loading 阶段而非碎裂/塔顶运镜，相机直落英雄出生点并显示加载动画', () => {
  const prevG = {
    scene: G.scene, phase: G.phase, level: G.level, hero: G.hero, result: G.result,
    nextBoard: G.nextBoard, loading: G.loading, mapId: G.mapId, runT: G.runT,
    boardSeed: G.boardSeed, boardIndex: G.boardIndex, advance: G.advance,
  };
  const prevCam = { x: CAM.x, y: CAM.y, z: CAM.z, zoom: CAM.zoom, targetZoom: CAM.targetZoom, zoomPulse: CAM.zoomPulse };
  const prevUi = { W: U.W, H: U.H };
  Object.assign(CAMP, newCampState());
  ensureStarterKit();
  BUS.clear();

  const makeMockCtx = () => {
    const texts = [];
    const rects = [];
    let fills = 0;
    const grad = { addColorStop() {} };
    const ctx = {
      font: '', textAlign: 'left', textBaseline: 'alphabetic',
      fillStyle: '#fff', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1,
      save() {}, restore() {}, beginPath() {}, closePath() {}, clip() {},
      fill() { fills++; }, stroke() {},
      translate() {}, scale() {}, rotate() {}, moveTo() {}, lineTo() {}, arc() {},
      rect() {}, strokeRect() {},
      fillRect(x, y, w, h) { rects.push({ x, y, w, h }); },
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      fillText(str, x, y) { if (ctx.fillStyle !== '#050407') texts.push({ str: String(str), x, y }); },
    };
    return { ctx, texts, rects, getFills: () => fills };
  };

  try {
    const phases = [];
    BUS.on('game:setPhase', p => phases.push(p));

    G.scene = 'camp';
    G.phase = 'play';
    G.hero = makeFakeHero();
    assert.equal(departRaid(), true);
    assert.equal(phases[0], 'loading');

    G.scene = 'result';
    G.phase = 'over';
    G.result = { kind: 'extract' };
    assert.equal(returnToCamp(), true);
    assert.equal(phases[1], 'loading');

    // loading 期间或无 hero 时，updateCamera 不应把镜头拉向 B.gate
    CAM.x = 18; CAM.y = 1.5; CAM.z = -24; CAM.zoom = 1.52; CAM.targetZoom = 1.52; CAM.zoomPulse = 0;
    updateCamera(0.1, { phase: 'loading', hero: null, B: { gate: { x: 0, z: -80 }, keepY: 4 } });
    assert.equal(CAM.x, 18);
    assert.equal(CAM.z, -24);
    assert.equal(CAM.zoom, 1.52);

    // snapCamera 直接将相机定位到英雄出生点，且缩放保持 targetZoom
    CAM.zoom = 0.78;
    CAM.zoomPulse = 0.08;
    snapCamera({ x: 32, y: 1.2, z: 74 }, { gate: { x: 0, z: -80 }, keepY: 4 });
    assert.equal(CAM.x, 32);
    assert.ok(Math.abs(CAM.y - 1.6) < 1e-6);
    assert.equal(CAM.z, 74);
    assert.equal(CAM.zoom, CAM.targetZoom);
    assert.equal(CAM.zoomPulse, 0);

    // 加载元信息与遮罩绘制
    const campMeta = resolveLoadingMeta({ kind: 'camp' });
    assert.equal(campMeta.title, '灰烬营地');
    const raidMeta = resolveLoadingMeta({ kind: 'raid_fixed', mapOpts: { mapId: 'ashen_edge', tutorial: false } });
    assert.equal(raidMeta.title, '灰烬边陲');

    U.W = 1280; U.H = 720;
    G.loading = { stage: 'enter', t: 0.1, stageT: 0.1, frames: 1, progress: 0.35, alpha: 1, ...raidMeta };
    const m1 = makeMockCtx();
    drawLoadingOverlay(m1.ctx);
    assert.ok(m1.rects.length > 0);
    assert.ok(m1.texts.some(t => t.str === '灰烬边陲'));
    assert.ok(m1.texts.some(t => t.str === raidMeta.subtitle));

    G.loading = null;
    const m2 = makeMockCtx();
    drawLoadingOverlay(m2.ctx);
    assert.equal(m2.rects.length, 0);
    assert.equal(m2.texts.length, 0);

    // 通用 loading API：showLoading / hideLoading / drawBonfireTower / 显式传入自定义状态
    const manualLd = showLoading({ stage: 'manual', title: '同步存档', subtitle: '请稍候...', progress: 0.4 });
    assert.equal(G.loading, manualLd);
    assert.equal(G.loading.stage, 'manual');
    assert.equal(G.loading.progress, 0.4);
    hideLoading();
    assert.equal(G.loading.stage, 'fadeOut');
    assert.equal(G.loading.progress, 1);
    hideLoading(true);
    assert.equal(G.loading, null);

    const mTower = makeMockCtx();
    drawBonfireTower(mTower.ctx, 640, 340, { t: 0.5, scale: 1, accent: '#e8b04a', intensity: 1 });
    assert.ok(mTower.getFills() > 0);

    const mCustom = makeMockCtx();
    drawLoadingOverlay(mCustom.ctx, createLoadingState({ title: '自定义加载', subtitle: '复用测试', progress: 0.65, alpha: 1 }));
    assert.ok(mCustom.texts.some(t => t.str === '自定义加载'));
    assert.ok(mCustom.texts.some(t => t.str === '复用测试'));
    assert.equal(G.loading, null);

    const indexSrc = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
    assert.ok(indexSrc.includes('id="load"'));
    assert.ok(indexSrc.includes('class="cw-tower"'));
    assert.ok(indexSrc.includes('<svg'));
  } finally {
    BUS.clear();
    Object.assign(G, prevG);
    Object.assign(CAM, prevCam);
    U.W = prevUi.W;
    U.H = prevUi.H;
    Object.assign(CAMP, newCampState());
    ensureStarterKit();
  }
});

test('build: production Vite bundle --check succeeds and dist/index.html is self-contained and parses cleanly', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'build.mjs'), '--check'], { cwd: ROOT });
  const html = fs.readFileSync(path.join(ROOT, 'dist', 'index.html'), 'utf8');
  assert.ok(html.length > 100000);
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length > 0);
  assert.equal(scripts.some(([, attrs]) => /\bsrc\s*=/i.test(attrs)), false);
  assert.equal(/<link\b[^>]*stylesheet/i.test(html), false);
  const bundleCode = scripts[scripts.length - 1][2];
  assert.ok(bundleCode.length > 100000);
  assert.doesNotThrow(() => new vm.Script(bundleCode, { filename: 'dist/index.html#bundle' }));
});
