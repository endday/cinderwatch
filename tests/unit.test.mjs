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
import { genLayout } from '../src/world/layout.js';
import { FX, clearFX } from '../src/render/fx.js';
import { G } from '../src/gameplay/state.js';
import { FOG, FOG_N, resetFog, updateFog, revealFogDisc } from '../src/gameplay/fog.js';
import { rollItem, recalcHeroStats, salvageItem } from '../src/gameplay/inventory.js';
import { DAMAGE_COLORS, spawnDamageNumber, updateFloaters, clearFloaters } from '../src/gameplay/combat-text.js';
import { hitArpgMonster } from '../src/gameplay/combat.js';
import { PX } from '../src/ui/pixelfont.js';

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
  assert.equal(calcXpNext(1), 45);
  assert.equal(calcXpNext(2), Math.round(45 * 1.38));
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

test('world: genLayout produces 9 well-spaced POIs and connected roads', () => {
  const lay = genLayout(4, 0);
  assert.equal(lay.pois.length, 9);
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
  const prevGold = G.gold;
  const prevFloaters = G.floaters;
  const hero = makeFakeHero();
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

test('build: production esbuild bundle --check succeeds and index.html parses cleanly', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'build.mjs'), '--check'], { cwd: ROOT });
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.length > 100000);
  assert.equal(html.includes('/*__BUNDLE__*/'), false);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length > 0);
  const bundleCode = scripts[scripts.length - 1][1];
  assert.ok(bundleCode.length > 100000);
  assert.doesNotThrow(() => new vm.Script(bundleCode, { filename: 'index.html#bundle' }));
});
