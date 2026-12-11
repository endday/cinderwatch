import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../src/core/three.js';

import { PI } from '../src/core/util.js';
import { BUS } from '../src/core/bus.js';
import { STORAGE, STORAGE_KEYS } from '../src/core/storage.js';
import { calcXpNext } from '../src/core/formulas.js';
import {
  WEAPON_TYPES, ITEM_BASES, CONSUMABLES, GEAR_SLOTS, EQUIP_SLOTS,
  AFFIXES, LEGENDARY_UNIQUES, SET_DEFS, STAT_CAPS,
} from '../src/data/items.js';
import { OPEN_DATA_META, OPEN_DATA_LICENSES } from '../src/data/license.js';
import { SKILLS, SKILL_IDS, LEARNABLE_SKILL_IDS, skillMaxCharges } from '../src/data/skills.js';
import { RAID_MAPS, RAID_MAP_ORDER, TURBULENCE_META, isMapUnlocked } from '../src/data/maps.js';
const MAP_ASHEN_EDGE = RAID_MAPS.ashen_edge;
import { QUESTS } from '../src/data/quests.js';
import {
  CONTAINERS, POI_CONTAINERS, BOSS_CORE, RIFT_KEY, JUNK,
  PIONEER_PERKS, lootTimeMulOf, insuranceCost, stashCapOf, sellMultOf, extractTimeOf,
  SHOP_SUPPLIES, SHOP_REROLL_COST, SEAL_SHARD_REWARD, SEAL_BONUS_GOLD, SEAL_BONUS_XP,
} from '../src/data/camp.js';

import { genRaidLayout } from '../src/world/layout.js';
import { buildBoard, ensureChunksAround } from '../src/world/terrain.js';

import { G, CAMP } from '../src/gameplay/state.js';
import {
  createHero, updateHero, cancelChannel, CHARGE_ENTER_T, CHARGE_FULL_T, CHARGE_BURST_DUR,
  STAMINA_REGEN_DELAY, getHeroChargeProgress, getChargePalette, getHeroChargeFullT,
} from '../src/gameplay/hero.js';
import { isWalkable, resolveMove } from '../src/gameplay/physics.js';
import { populateFloor } from '../src/gameplay/floor.js';
import {
  recalcHeroStats, rollItem, rollJunk, rollConsumable, rollSkillBook, rollBossCore,
  addConsumableToBag, countBagConsumable, consumeBagItem, pickupGroundLoot, equipItem,
  safeStore, safeTake, calcRaidLootValue,
  itemStatRows, salvageValue, craftBasicWeapon, BASIC_WEAPON_COST,
  BAG_COLS, BAG_ROWS, BAG_CAP, itemBaseSize, itemGridSize, itemValuePerCell,
  bagUsedCells, placeItemInBag, moveBagItem, rotateBagItem, sortBagGrid,
  swapWeaponSlot, equipSecondaryWeapon, salvageItem, salvageLowRarity, dropBagItem, dropLowRarity,
} from '../src/gameplay/inventory.js';
import {
  spendStamina, triggerHeroAttack, castSkillSlot, triggerHeroDodge,
  useHealthPotion, useTorch, useHotbarSlot, triggerShove, heroSkillMaxCharges, useWeaponOil,
} from '../src/gameplay/skills.js';
import { computeHeroVisionR, isHeroInDeepDark, resetFog, updateFog, fogLiveAt } from '../src/gameplay/fog.js';
import { hitArpgMonster, hitHero, performHeroMeleeHit } from '../src/gameplay/combat.js';
import { updateAndDrawProjectiles } from '../src/gameplay/monsters.js';
import { initMonsterAI, updateMonsterAI, handleNoiseEvent, alertNearbyAllies, onMonsterShotFromAfar } from '../src/gameplay/ai.js';
import {
  scatterContainers, beginOpenContainer, openContainer, beginLootCorpse, lootCorpse,
  nearestChestGuard, pickRandomConsumable, tryChannelSweetSpot,
  nearestContainer, nearestCorpse, hasLootLeft, takeContainerItem, takeAllContainerItems, putBagItemToContainer,
} from '../src/gameplay/containers.js';
import { spawnLoot } from '../src/gameplay/loot.js';
import {
  updateRaid, beginExtract, EXTRACT_TIME, RAID_LIMIT, STORM_WARN_TIME,
  SEAL_HOLD_TIME, SEAL_HOLD_RANGE, spawnAmbushWave, spawnRiftAnomaly,
} from '../src/gameplay/raid.js';
import { currentQuest, checkCampQuest } from '../src/gameplay/quests.js';
import {
  newCampState, ensureStarterKit, ensureBounties, learnSkill, equipSkillToSlot, settleRaid,
  awardPioneerXp, loadCamp, CAMP_SAVE_VERSION, departRaid, sellAllJunkInStash,
  restoreLastLoadout, syncHeroFromCamp, sellFromStash, buySupply, buyShopGear, rerollShop,
  ensureShopStock, insureAllEquipped, selectRaidMap, onFloorReady,
} from '../src/gameplay/camp.js';
import { AU } from '../src/audio/synth.js';
import { CAM, pulseCamera } from '../src/render/camera.js';
import { R } from '../src/render/post.js';
import { FX, clearFX } from '../src/render/fx.js';
import { clearFloaters } from '../src/gameplay/combat-text.js';
import {
  U, INTERACT_RANGE, INV_LONG_PRESS_T, INV_TOUCH_CANCEL_PX, findNearbyInteract, tryInteract,
  hasOpenModal, closeAllModals, openLootModal, closeLootModal,
  updateInvLongPress, commitInvMoveAt, rotateActiveInvItem, validateInvState,
  pushSoundCue, setCtrlMode, toggleCtrlMode, tickPendingInteract, clearPendingInteract, proj,
} from '../src/ui/context.js';
import { findHitAt, addHit } from '../src/ui/primitives.js';
import { drawTopLeft, drawTopCenterObjective, drawConsole } from '../src/ui/hud-desktop.js';
import { drawMobileConsole } from '../src/ui/hud-mobile.js';
import { drawInventoryModal, drawForgeModal, drawPauseModal, drawSkillAltarModal, drawDefeatModal } from '../src/ui/modals.js';
import { drawLootModal } from '../src/ui/loot-modal.js';
import { drawCampPanel, drawRiftMenu, drawExtractBar, drawRaidResult } from '../src/ui/camp.js';
import { drawMinimap, drawWorldMapModal, drawTopRightSettings } from '../src/ui/minimap.js';
import { drawWorldOverlays, drawHoverTooltip } from '../src/ui/world-overlay.js';
import { initInput, handlePrimaryWorldDown, handleSecondaryWorldDown } from '../src/ui/input.js';
import { UI } from '../src/ui/index.js';
import { PX } from '../src/ui/pixelfont.js';

function makeTestHero(x = 0, z = 0) {
  const h = createHero(x, 0, z);
  h.safe = [null, null];
  recalcHeroStats(h, true);
  return h;
}

function makeDummyMon(overrides = {}) {
  const m = {
    uid: 9001,
    kind: 'skeleton',
    x: 0, y: 0, z: 2.0, vx: 0, vz: 0, yaw: 0,
    rad: 0.4, top: 1.5, scale: 1,
    hp: 200, maxHp: 200, dmg: 18, spd: 3.2,
    armor: 0, armorType: 'light',
    elite: false, aggro: false,
    dead: false, alive: true, dying: 0,
    hitFlash: 0, flinch: 0,
    def: { name: '测试怪', xp: 10, armorType: 'light', armor: 0, boss: false },
    ...overrides,
  };
  initMonsterAI(m, { role: overrides.role || 'scavenger', homeX: m.x, homeZ: m.z, yaw: m.yaw });
  return m;
}

function withCleanRaidState(fn) {
  const prevG = {
    scene: G.scene, phase: G.phase, B: G.B, hero: G.hero, mons: G.mons, proj: G.proj,
    loot: G.loot, containers: G.containers, corpses: G.corpses, exits: G.exits,
    extracting: G.extracting, extractTarget: G.extractTarget, channel: G.channel,
    raidT: G.raidT, raidLimit: G.raidLimit, stormWarned: G.stormWarned, collapse: G.collapse,
    collapseAcc: G.collapseAcc, raidLog: G.raidLog, raidGold: G.raidGold, gold: G.gold,
    slain: G.slain, level: G.level, runT: G.runT, floaters: G.floaters,
  };
  const prevCamp = structuredClone(CAMP);
  try {
    Object.assign(CAMP, newCampState());
    ensureStarterKit();
    G.scene = 'raid';
    G.phase = 'play';
    G.mons = [];
    G.proj = [];
    G.loot = [];
    G.containers = [];
    G.corpses = [];
    G.exits = [];
    G.extracting = 0;
    G.extractTarget = null;
    G.channel = null;
    G.raidT = 0;
    G.raidLimit = RAID_LIMIT;
    G.stormWarned = false;
    G.collapse = false;
    G.collapseAcc = 0;
    G.raidGold = 0;
    G.gold = 0;
    G.slain = 0;
    G.runT = 0;
    G.raidLog = { boxes: 0, boss: 0, keyExit: 0, scavengers: 0, guardians: 0, backstabs: 0, visitedRed: 0, pois: [] };
    fn();
  } finally {
    clearFX();
    clearFloaters();
    Object.assign(CAMP, prevCamp);
    Object.assign(G, prevG);
  }
}

test('V1.3 map: 灰烬边陲固定布局、9 地标、3 圈区、遮挡视线与 41 只总怪数', () => {
  const layout = genRaidLayout(MAP_ASHEN_EDGE, 42, { tutorial: false });
  assert.equal(layout.pois.length, 9);
  assert.equal(layout.mapDef.id, 'ashen_edge');
  assert.ok(layout.activeKeyExits.length === 2);
  assert.ok(layout.activeSafes.length >= 1 && layout.activeSafes.length <= 2);
  const totalSpawns = MAP_ASHEN_EDGE.spawns.reduce((s, g) => s + (g.types ? g.types.length : 1), 0);
  assert.equal(totalSpawns, 41, `总怪数应为 41，实得 ${totalSpawns}`);

  const B = buildBoard(42, 0, {}, 'raid_fixed', { mapId: 'ashen_edge', tutorial: false });
  assert.equal(B.zoneAt(-45, 45), 'green');
  assert.equal(B.zoneAt(0, 10), 'yellow');
  assert.equal(B.zoneAt(30, -60), 'red');

  // 手动放一块遮挡物验证射线遮挡和 hasLineOfSight
  B.occluders.push({ x: 5, z: 0, r: 2.0 });
  assert.equal(B.hasLineOfSight(0, 0, 10, 0), false);
  assert.equal(B.hasLineOfSight(0, 0, 0, 10), true);
  assert.ok(B.raycastOccluder(0, 0, 1, 0, 15) < 4.0);
});

test('V1.3 fog & darkness: 视线遮挡迷雾、深区摸黑 6m、火把 13.5m、首领祭坛 14.5m', () => {
  withCleanRaidState(() => {
    const B = buildBoard(7, 0, {}, 'raid_fixed', { mapId: 'ashen_edge' });
    B.occluders = [{ x: 4, z: 0, r: 1.8 }];
    G.B = B;
    const h = makeTestHero(0, 0);
    G.hero = h;

    // 外圈/中圈：14.5m
    h.x = -45; h.z = 45;
    assert.equal(computeHeroVisionR(h, B), 14.5);
    assert.equal(isHeroInDeepDark(h, B), false);

    // 深区摸黑：6.0m（远离祭坛和火盆）
    h.x = 30; h.z = -60; h.torchT = 0;
    assert.equal(computeHeroVisionR(h, B), 6.0);
    assert.equal(isHeroInDeepDark(h, B), true);

    // 深区举火把：13.5m
    h.torchT = 90;
    assert.equal(computeHeroVisionR(h, B), 13.5);
    assert.equal(isHeroInDeepDark(h, B), false);

    // 首领祭坛自带火光：不举火把也 14.5m
    h.torchT = 0;
    h.x = MAP_ASHEN_EDGE.arenaCenter[0];
    h.z = MAP_ASHEN_EDGE.arenaCenter[1];
    assert.equal(computeHeroVisionR(h, B), 14.5);

    // 射线遮挡迷雾：巨石后方应当不可见，但巨石迎光面与自身主体应被照亮
    h.x = 0; h.z = 0;
    resetFog(0, 0, 14.5, B);
    updateFog(0, 0, 14.5, false, B);
    assert.ok(fogLiveAt(0, 4) > 0.5, '无遮挡方向可见');
    assert.equal(fogLiveAt(8, 0), 0, '巨石后方不可见');
    assert.ok(fogLiveAt(2.8, 0) > 0.7, '巨石迎光面应当被火光照亮');
    assert.ok(fogLiveAt(4, 0) > 0.7, '巨石自身主体应当被照亮而非黑块');
    assert.equal(B.hasLineOfSight(0, 0, 8, 0), false, '巨石后方依然阻挡视线');

    const savedOcc = B.occluders;
    B.occluders = [{ x: 4, z: 0, r: 1.5 }, { x: 6, z: 0, r: 1.5 }, { x: 11, z: 0, r: 1.0 }];
    assert.ok(Math.abs(B.raycastFogOccluder(0, 0, 1, 0, 14.5) - 7.5) < 1e-6, '相邻遮挡体应合并出口且不跨越后方空隙');
    B.occluders = savedOcc;

    // 深区边界石墙本体应被照亮，墙背侧盲区保持不可见
    updateFog(-30, -40, 14.5, B);
    assert.ok(fogLiveAt(-30, -46) > 0.7, '边界石墙本体应当被火光照亮');
    assert.equal(fogLiveAt(-30, -50), 0, '边界石墙背侧盲区保持不可见');

    // 位于区块边界（x=-16）上的巨岩也必须正常生成石块网格，不再留空地黑影
    ensureChunksAround(B, -16, 22, 0);
    const boundaryChunk = B.activeChunks.get('7,9');
    assert.ok(boundaryChunk && boundaryChunk.mesh && boundaryChunk.mesh.geometry, '区块边界处的巨岩所在区块应完成构建');
    const posArr = boundaryChunk.mesh.geometry.attributes.position.array;
    const baseY = B.heightAt(-16, 22);
    let hasBoulderVert = false;
    for (let i = 0; i < posArr.length; i += 3) {
      const wx = posArr[i] + boundaryChunk.cx;
      const wy = posArr[i + 1];
      const wz = posArr[i + 2] + boundaryChunk.cz;
      if (Math.hypot(wx + 16, wz - 22) <= 1.5 && wy > baseY + 1.5) {
        hasBoulderVert = true;
        break;
      }
    }
    assert.equal(hasBoulderVert, true, '区块边界 x=-16 处的巨岩必须实际生成岩石几何体');
  });
});

test('V1.3 stamina & combat pace: 单手剑 6~8 刀耗尽耐力、1.3s 回耐延迟、脱战不自动回血、蓄力不先出轻击', () => {
  withCleanRaidState(() => {
    const B = buildBoard(3, 0, {}, 'raid_fixed', { mapId: 'ashen_edge' });
    B.occluders = [];
    G.B = B;
    const h = makeTestHero(0, 0);
    G.hero = h;

    // 每次单手剑普攻耗 16 耐，空挥 6 次消耗 96 耐，第 7 次因不足进入耗尽
    let swings = 0;
    for (let i = 0; i < 10; i++) {
      h.atk = -1; h.atkDur = 0.5; h.staminaDelay = 0;
      const ok = triggerHeroAttack(0, 2, false);
      if (ok) swings++;
      else break;
    }
    assert.ok(swings >= 6 && swings <= 8, `单手剑连续攻击应为 6~8 刀，实得 ${swings}`);

    // 1.3s 回耐延迟：1.0s 内不会回复耐力，超过 1.3s 后才恢复
    h.stamina = 40;
    h.staminaDelay = STAMINA_REGEN_DELAY;
    h.hp = 80;
    h.outOfCombatT = 20;
    const inputIdle = { moveX: 0, moveZ: 0, holdLmb: false, stealth: false };
    updateHero(0.5, inputIdle);
    assert.equal(h.stamina, 40, '延迟期内不回耐');
    assert.equal(h.hp, 80, '脱战不再自动回血');
    updateHero(1.0, inputIdle);
    assert.ok(h.stamina > 40, '超过 1.3s 后开始回耐');
    assert.equal(h.hp, 80, '脱战依然不自动回血');

    // 按住鼠标 >= 0.22s 直接进入蓄力，不会提前出轻击
    h.atk = -1; h.atkHoldT = 0; h.atkHeldPrev = false; h.charging = false; h.stamina = 100;
    const holdInput = { moveX: 0, moveZ: 0, holdLmb: true, standAttack: true, aimX: 0, aimZ: 3, stealth: false };
    updateHero(0.10, holdInput);
    assert.equal(h.atk, -1, '按下 0.10s 不出轻击');
    updateHero(CHARGE_ENTER_T, holdInput);
    assert.equal(h.charging, true, '按住 >=0.22s 进入蓄力');
    assert.equal(h.atk, -1, '蓄力期间不触发轻击');
    updateHero(CHARGE_FULL_T, holdInput);
    assert.equal(h.chargeReady, true, '蓄满');
    updateHero(0.05, { ...holdInput, holdLmb: false, standAttack: false });
    assert.ok(h.atk >= 0 && h.atkCharged === true, '松手释放蓄力重击');
  });
});

test('V1.3 weapons & 13 skills: 7 类主武器自动绑定专属技、全部 13 个技能可用、记忆次数与非施法武器 65% 系数、箭矢与自动推开', () => {
  withCleanRaidState(() => {
    const B = buildBoard(5, 0, {}, 'raid_fixed', { mapId: 'ashen_edge' });
    B.occluders = [];
    G.B = B;
    const h = makeTestHero(0, 0);
    G.hero = h;

    assert.equal(SKILL_IDS.length, 13);
    assert.equal(SKILL_IDS.filter(id => SKILLS[id].weaponSkill).length, 7);
    assert.equal(LEARNABLE_SKILL_IDS.length, 6);

    // 7 类主武器装备后自动把槽位 0 切换成对应武器专属技
    const expectedMap = {
      blade: 'whirlwind',
      greatsword: 'cleave',
      khopesh: 'charge',
      club: 'skullcrush',
      iceclub: 'frostnova',
      shortbow: 'arrowrain',
      emberstaff: 'fireball',
    };
    for (const [baseId, expectedSkill] of Object.entries(expectedMap)) {
      const wp = rollItem(1, 'rare', 'weapon', baseId);
      h.equip.weapon = wp;
      recalcHeroStats(h, true);
      assert.equal(h.skillSlots[0].id, expectedSkill, `${baseId} 应绑定 ${expectedSkill}`);
    }

    // 所有 13 个技能逐个施放不报错，并按记忆次数/耐力消耗
    const m = makeDummyMon({ x: 0, z: 3.0, hp: 5000, maxHp: 5000 });
    G.mons = [m];
    for (const sid of SKILL_IDS) {
      const def = SKILLS[sid];
      h.stamina = 100;
      h.skillSlots[1] = { id: sid, rank: 1 };
      h.skillCds[1] = 0;
      h.skillCharges[1] = skillMaxCharges(sid, 1);
      const beforeCharges = h.skillCharges[1];
      const ok = castSkillSlot(1, 0, 3.0);
      assert.equal(ok, true, `技能 ${sid} 应能正常施放`);
      if (def.type === 'spell') {
        assert.equal(h.skillCharges[1], beforeCharges - 1, `法术 ${sid} 应消耗 1 次记忆`);
      }
    }

    // 记忆次数归零时无法继续施放法术
    h.skillSlots[1] = { id: 'fireball', rank: 1 };
    h.skillCds[1] = 0;
    h.skillCharges[1] = 0;
    h.stamina = 100;
    assert.equal(castSkillSlot(1, 0, 3.0), false, '记忆次数耗尽不能施放法术');

    // 非施法武器放法术伤害系数 65%（对比装备法杖 vs 铁剑）
    const sword = rollItem(1, 'common', 'weapon', 'blade');
    sword.dmg = 30; sword.skillBonus = 0; sword.fireDmg = 0;
    const staff = rollItem(1, 'common', 'weapon', 'emberstaff');
    staff.dmg = 30; staff.skillBonus = 0; staff.fireDmg = 0;
    G.proj = [];
    h.equip.weapon = sword; recalcHeroStats(h, true);
    h.skillSlots[1] = { id: 'fireball', rank: 1 }; h.skillCds[1] = 0; h.skillCharges[1] = 4; h.stamina = 100;
    castSkillSlot(1, 0, 5);
    const swordFbDmg = G.proj[G.proj.length - 1].dmg;

    G.proj = [];
    h.equip.weapon = staff; recalcHeroStats(h, true);
    h.skillSlots[1] = { id: 'fireball', rank: 1 }; h.skillCds[1] = 0; h.skillCharges[1] = 4; h.stamina = 100;
    castSkillSlot(1, 0, 5);
    const staffFbDmg = G.proj[G.proj.length - 1].dmg;
    assert.ok(swordFbDmg < staffFbDmg * 0.72, `铁剑放火球(${swordFbDmg}) 应约为法杖(${staffFbDmg}) 的 65%`);

    // 弓消耗箭矢；贴身 <=2.2m 时自动推开
    h.x = 0; h.z = 0; h.spinT = 0; h.chargeT = 0; h.dodgeT = 0;
    h.equip.weapon = rollItem(1, 'common', 'weapon', 'shortbow');
    recalcHeroStats(h, true);
    h.bag = [];
    addConsumableToBag(h, 'arrow', 3);
    m.x = 0; m.z = 8.0; // 远距离射箭
    h.atk = -1; h.stamina = 100;
    assert.equal(triggerHeroAttack(0, 8.0, false), true);
    assert.equal(countBagConsumable(h, 'arrow'), 2, '射箭消耗 1 支箭');

    // 怪物贴身到 1.5m，弓箭按攻击触发自动推开而不扣箭
    m.x = 0; m.z = 1.5; h.shoveCd = 0; h.atk = -1; h.stamina = 100;
    assert.equal(triggerHeroAttack(0, 1.5, false), true);
    assert.equal(countBagConsumable(h, 'arrow'), 2, '自动推开不耗箭');
    assert.ok(m.z > 1.8, '自动推开应击退贴身敌人');

    // 法杖平A消耗 6 点耐力，无需蓝晶/蓝量
    h.equip.weapon = rollItem(1, 'common', 'weapon', 'emberstaff');
    recalcHeroStats(h, true);
    m.x = 0; m.z = 8.0; h.atk = -1; h.stamina = 50; h.mana = 0;
    assert.equal(triggerHeroAttack(0, 8.0, false), true);
    assert.equal(h.stamina, 44, '法杖轻击消耗 6 点耐力');
  });
});

test('V1.3 defense & backstab: 重击减半重甲减伤、破盾 2s、背刺无视前盾且加算不连乘', () => {
  withCleanRaidState(() => {
    const B = buildBoard(9, 0, {}, 'raid_fixed', { mapId: 'ashen_edge' });
    B.occluders = [];
    G.B = B;
    const h = makeTestHero(0, 0);
    h.stats.crit = 0; // 固定不暴击，便于精确比对数值
    h.stats.dmg = 100;
    G.hero = h;

    // 重甲驻守者：正面轻击（重甲 45% + 正面盾 50% -> ~28）
    const guardFront = makeDummyMon({
      x: 0, z: 2.0, yaw: Math.PI, // 面朝 hero(0,0)
      role: 'guardian', armorType: 'heavy', armor: 0.45, hp: 1000, maxHp: 1000,
    });
    guardFront.aiState = 'combat';
    G.mons = [guardFront];
    hitArpgMonster(guardFront, 100, 'sword', 0, 0, 0, { charged: false, heavy: false, fromX: 0, fromZ: 0 });
    const frontLightDmg = 1000 - guardFront.hp;

    // 重甲驻守者：正面重击（重甲减半 22.5%，蓄力加算 +80%，并触发破盾 2s）
    const guardHeavy = makeDummyMon({
      x: 0, z: 2.0, yaw: Math.PI,
      role: 'guardian', armorType: 'heavy', armor: 0.45, hp: 1000, maxHp: 1000,
    });
    guardHeavy.aiState = 'combat';
    G.mons = [guardHeavy];
    hitArpgMonster(guardHeavy, 100, 'sword', 0, 0, 0, { charged: true, heavy: true, fromX: 0, fromZ: 0 });
    const frontHeavyDmg = 1000 - guardHeavy.hp;
    assert.ok(guardHeavy.shieldBreakT >= 1.9, '重击应破盾 2 秒');
    assert.ok(frontHeavyDmg > frontLightDmg * 2.0, `正面重击(${frontHeavyDmg}) 应显著高于正面轻击(${frontLightDmg})`);

    // 背后未进战蓄力背刺：无视正面持盾，倍率加算 (1 + 1.0背刺 + 1.5重击 = 3.5x = ~350，非连乘 5.0x = 500)
    const guardBack = makeDummyMon({
      x: 0, z: 2.0, yaw: 0, // 背对 hero(0,0)
      role: 'guardian', armorType: 'light', armor: 0, hp: 1000, maxHp: 1000,
    });
    guardBack.aiState = 'idle';
    G.mons = [guardBack];
    hitArpgMonster(guardBack, 100, 'sword', 0, 0, 0, { charged: true, heavy: true, fromX: 0, fromZ: 0 });
    const backChargedDmg = 1000 - guardBack.hp;
    // 允许 +/- 6% 浮动，350 * [0.94, 1.06] = [329, 371]；连乘 500 会远大于 400
    assert.ok(backChargedDmg >= 320 && backChargedDmg <= 380, `蓄力背刺应为加算 ~350 伤害，实得 ${backChargedDmg}`);
  });
});

test('V1.3 4-state AI & noise: 遮挡不可见、噪音引起警觉、警报保险箱 40m 不额外刷怪、12m 同伴呼叫', () => {
  withCleanRaidState(() => {
    const B = buildBoard(11, 0, {}, 'raid_fixed', { mapId: 'ashen_edge' });
    B.occluders = [{ x: 0, z: 2.5, r: 1.6 }];
    G.B = B;
    const h = makeTestHero(0, 0);
    G.hero = h;

    // 怪物在巨石后面面向 hero，视线被遮挡，警觉度保持 0
    const m1 = makeDummyMon({ x: 0, z: 6.0, yaw: Math.PI, role: 'guardian' });
    // 同伴在 8m 内，另一只在 25m 外
    const mNear = makeDummyMon({ x: 6, z: 6.0, yaw: 0, role: 'scavenger' });
    const mFar = makeDummyMon({ x: 30, z: 6.0, yaw: 0, role: 'scavenger' });
    G.mons = [m1, mNear, mFar];

    updateMonsterAI(m1, 0.5, h, B);
    assert.equal(m1.aiState, 'idle');
    assert.equal(m1.alert, 0, '遮挡物后方不能看到玩家');

    // 同伴呼叫只警觉 12m 内
    const count = alertNearbyAllies(m1, 12);
    assert.equal(count, 1);
    assert.equal(mNear.aiState, 'alert');
    assert.equal(mFar.aiState, 'idle');

    // 警报保险箱 40m 噪音：不刷额外怪，但 40m 内怪物警觉并朝坐标移动
    const prevCount = G.mons.length;
    const heard = handleNoiseEvent({ x: 0, z: 0, r: 40, kind: 'alarm' });
    assert.equal(G.mons.length, prevCount, '警报保险箱绝不额外刷怪');
    assert.equal(heard, 3);
    assert.equal(mFar.aiState, 'alert');

    // 视野外被弓箭射中：立刻进入警觉并朝射击方向推进
    const mSniper = makeDummyMon({ x: 25, z: 25, role: 'roamer' });
    onMonsterShotFromAfar(mSniper, 0, 0);
    assert.equal(mSniper.aiState, 'alert');
    assert.ok(mSniper.investX < 22 && mSniper.investZ < 22, '应朝射击方向搜寻');
  });
});

test('V1.3 channeling, corpses, noSafe & extraction: 喝药读条取消、容器保留 50%、首领核心禁入保险箱、撤离受击规则与主线结算', () => {
  withCleanRaidState(() => {
    const B = buildBoard(13, 0, {}, 'raid_fixed', { mapId: 'ashen_edge' });
    B.occluders = [];
    G.B = B;
    const h = makeTestHero(0, 0);
    h.hp = 60; h.potions = 3;
    G.hero = h;

    // 1. 喝药 1.2s 读条，翻滚立刻打断且不扣药水
    assert.equal(useHealthPotion(), true);
    assert.ok(G.channel && G.channel.kind === 'potion');
    assert.equal(h.potions, 3, '读条完成前不扣药水');
    h.stamina = 100; h.dodgeCd = 0;
    assert.equal(triggerHeroDodge(1, 0), true);
    assert.equal(G.channel, null, '翻滚打断喝药读条');
    assert.equal(h.potions, 3, '被打断不扣药水');

    // 重新喝药并读条完成
    assert.equal(useHealthPotion(), true);
    updateHero(1.3, { mx: 0, mz: 0, atkHeld: false, stealth: false });
    assert.equal(G.channel, null);
    assert.equal(h.potions, 2);
    assert.ok(h.hp > 60, '喝药读条完成后回血');

    // 2. 容器读条打断保留 50% 进度
    const box = { kind: 'safe', x: 1, y: 0, z: 0, opened: false, _savedProg: 0 };
    assert.equal(beginOpenContainer(box), true);
    updateHero(4.0, { moveX: 0, moveZ: 0, holdLmb: false, stealth: false }); // 4s / 6s
    cancelChannel(true, true);
    assert.ok(Math.abs(box._savedProg - 0.5) < 0.02, `打断应保留 50% 进度(0.5)，实得 ${box._savedProg}`);

    // 3. 首领核心不可放入保险箱（防自杀撤离逃课）
    const core = rollBossCore();
    h.bag = [core];
    h.safe = [null, null];
    assert.equal(safeStore(0), false, '首领核心 noSafe 不可放入保险箱');
    assert.equal(h.safe[0], null);

    // 4. 撤离读条受轻击回退 +1.5s，受重击直接取消
    G.exits = [{ x: 0, y: 0, z: 0, kind: 'gate', need: null, alive: true }];
    assert.equal(beginExtract({ kind: 'exit', idx: 0 }), true);
    G.extracting = 2.0;
    h.hp = h.maxHp; h.invuln = 0; h.equip.shield = null;
    hitHero(10, 0, 0, { heavy: false });
    assert.equal(G.extracting, 3.5, '轻击回退 +1.5s');
    h.invuln = 0;
    hitHero(10, 0, 0, { heavy: true });
    assert.equal(G.extracting, 0, '重击直接取消撤离');

    // 5. 撤离结算发放拓荒经验并推进主线任务 q1 -> q2，以及基地铁砧完成 q4
    CAMP.questIdx = 0; CAMP.questDone = false; CAMP.lvl = 1; CAMP.xp = 0; CAMP.gold = 0;
    G.raidLog.boxes = 2;
    G.raidGold = 100;
    h.bag = [rollJunk('watch')];
    const r = settleRaid('extract');
    assert.equal(r.kind, 'extract');
    assert.ok(r.xpGain >= 30, '撤离结算应发放拓荒经验');
    assert.ok(r.questDone && r.questDone.id === 'q1', '撤离应完成主线 q1');
    assert.equal(CAMP.questIdx, 1);

    // 测试第 4 环基地强化任务
    CAMP.questIdx = 3; // q4: enhance
    assert.equal(currentQuest().id, 'q4');
    const q4Done = checkCampQuest('enhance', () => {}, id => learnSkill(id), null);
    assert.ok(q4Done && q4Done.id === 'q4');
    assert.equal(CAMP.questIdx, 4);
  });
});

test('V1.3 pioneer level: 等级不加任何战斗白字属性，1~10 级只提供功能与后勤里程碑', () => {
  withCleanRaidState(() => {
    const B = buildBoard(17, 0, {}, 'raid_fixed', { mapId: 'ashen_edge' });
    G.B = B;
    assert.equal(PIONEER_PERKS.length, 10);

    // 1. Lv.1 与 Lv.10 裸身基础战斗属性完全一致
    const h1 = makeTestHero(0, 0);
    h1.equip = { weapon: null, shield: null, armor: null, helm: null };
    h1.lvl = 1;
    recalcHeroStats(h1, true);

    const h10 = makeTestHero(0, 0);
    h10.equip = { weapon: null, shield: null, armor: null, helm: null };
    h10.lvl = 10;
    recalcHeroStats(h10, true);

    assert.equal(h1.stats.dmg, 20);
    assert.equal(h10.stats.dmg, h1.stats.dmg, '满级不增加基础攻击');
    assert.equal(h10.stats.maxHp, h1.stats.maxHp, '满级不增加基础生命');
    assert.equal(h10.stats.armor, h1.stats.armor, '满级不增加基础护甲');
    assert.equal(h10.stats.maxMana, h1.stats.maxMana, '满级不增加基础法力');

    // 2. 搜刮速度里程碑：Lv.2 -10%，Lv.6 -20%，Lv.10 -25%，实际缩短开箱读条
    assert.equal(lootTimeMulOf(1), 1.0);
    assert.equal(lootTimeMulOf(2), 0.90);
    assert.equal(lootTimeMulOf(6), 0.80);
    assert.equal(lootTimeMulOf(10), 0.75);
    CAMP.lvl = 10;
    G.hero = h10;
    const safeBox = { kind: 'safe', x: 1, y: 0, z: 0, opened: false, _savedProg: 0 };
    assert.equal(beginOpenContainer(safeBox), true);
    assert.equal(G.channel.dur, 4.5, 'Lv.10 警报保险箱 6s 读条应缩短 25% 至 4.5s');
    G.channel = null;

    // 3. 投保折扣、仓库扩容、基地卖价、撤离时间里程碑
    const sampleItem = { power: 500 }; // base insurance = 60
    assert.equal(insuranceCost(sampleItem, 1), 60);
    assert.equal(insuranceCost(sampleItem, 4), Math.round(60 * 0.85));
    assert.equal(insuranceCost(sampleItem, 8), Math.round(60 * 0.70));
    assert.equal(stashCapOf({}, 1), 24);
    assert.equal(stashCapOf({}, 5), 30);
    assert.equal(stashCapOf({}, 9), 36);
    assert.equal(sellMultOf({}, 1), 1);
    assert.ok(Math.abs(sellMultOf({}, 7) - 1.08) < 1e-9);
    assert.equal(extractTimeOf(1), 5);
    assert.equal(extractTimeOf(10), 4);

    // Lv.10 撤离读条应为 4 秒
    G.exits = [{ x: 0, y: 0, z: 0, kind: 'gate', need: null, alive: true }];
    assert.equal(beginExtract({ kind: 'exit', idx: 0 }), true);
    assert.equal(G.extracting, 4, 'Lv.10 撤离读条应为 4 秒');

    // 4. 升级返回新解锁的里程碑列表
    CAMP.lvl = 1; CAMP.xp = 0;
    const up = awardPioneerXp(350); // 100 -> Lv.2, 200 -> Lv.3
    assert.equal(CAMP.lvl, 3);
    assert.equal(up.leveled, 2);
    assert.deepEqual(up.unlockedPerks.map(p => p.lvl), [2, 3]);

    // 5. 旧版存档（无 version 或 version < CAMP_SAVE_VERSION）自动清档重开
    const mem = new Map();
    const store = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
    mem.set('cinderwatch.arpg.camp', JSON.stringify({ version: CAMP_SAVE_VERSION - 1, lvl: 9, gold: 8888, extracts: 5 }));
    loadCamp(store);
    assert.equal(CAMP.lvl, 1);
    assert.equal(CAMP.gold, 0);
    assert.equal(CAMP.version, CAMP_SAVE_VERSION);
  });
});

test('V1.3 interact: findNearbyInteract 与 tryInteract 范围和优先级完全一致', () => {
  withCleanRaidState(() => {
    const prevExtras = {
      portal: G.portal, forge: G.forge, stations: G.stations, shrines: G.shrines, chests: G.chests,
      invOpen: U.invOpen, forgeOpen: U.forgeOpen, worldMapOpen: U.worldMapOpen, campTab: U.campTab, riftSel: U.riftSel,
    };
    try {
      const h = makeTestHero(0, 0);
      G.hero = h;
      G.portal = null;
      G.forge = null;
      G.stations = [];
      G.shrines = [];
      G.chests = [];

      // 1. 营地功能点与铁砧
      G.scene = 'camp';
      G.stations = [{ kind: 'campBoard', x: 2.0, y: 0, z: 0, alive: true }];
      let inter = findNearbyInteract();
      assert.equal(inter.kind, 'station');
      assert.equal(inter.shortLabel, '悬赏');
      assert.equal(tryInteract(), true);
      assert.equal(U.campTab, 'bounty');
      U.campTab = null;

      G.forge = { x: 1.5, y: 0, z: 0, alive: true };
      inter = findNearbyInteract();
      assert.equal(inter.kind, 'forge');
      assert.equal(inter.disabled, false);
      assert.equal(tryInteract(), true);
      assert.equal(U.forgeOpen, true);
      U.forgeOpen = false;

      // 2. 局内铁砧禁用提示，裂隙/野外撤离点返回准确 obj
      G.scene = 'raid';
      inter = findNearbyInteract();
      assert.equal(inter.kind, 'forge');
      assert.equal(inter.disabled, true);
      clearFloaters();
      assert.equal(tryInteract(), true);
      assert.ok(G.floaters.some(f => f.text.includes('营地')));

      G.forge = null;
      G.exits = [{ x: 2.2, y: 0, z: 0, kind: 'boss', need: null, alive: true }];
      inter = findNearbyInteract();
      assert.equal(inter.kind, 'rift');
      assert.equal(inter.obj, G.exits[0]);
      assert.equal(tryInteract(), true);
      assert.deepEqual(U.riftSel, { kind: 'exit', idx: 0 });
      U.riftSel = null;
      G.exits = [];

      // 3. 容器 2.8m（验证之前 2.6 vs 3.0 范围不一致 bug 已修复）
      const box = { kind: 'crate', x: 2.8, y: 0, z: 0, opened: false, _savedProg: 0 };
      G.containers = [box];
      inter = findNearbyInteract();
      assert.equal(inter.kind, 'container');
      assert.equal(inter.obj, box);
      assert.equal(tryInteract(), true);
      assert.ok(G.channel && G.channel.target === box);
      G.channel = null;
      G.containers = [];

      // 4. 遗骸 2.8m
      const cp = { x: 2.8, y: 0, z: 0, role: 'elite', name: '精英骨王的遗骸', channel: 1.5, looted: false };
      G.corpses = [cp];
      inter = findNearbyInteract();
      assert.equal(inter.kind, 'corpse');
      assert.equal(tryInteract(), true);
      assert.ok(G.channel && G.channel.target === cp);
      G.channel = null;
      G.corpses = [];

      // 5. 祭坛选择最近的一个
      const farS = { kind: 'frenzy', x: 2.5, y: 0, z: 0, used: false };
      const nearS = { kind: 'well', x: 1.2, y: 0, z: 0, used: false };
      G.shrines = [farS, nearS];
      inter = findNearbyInteract();
      assert.equal(inter.kind, 'shrine');
      assert.equal(inter.obj, nearS);
      assert.equal(tryInteract(), true);
      assert.equal(nearS.used, true);
      assert.equal(farS.used, false);
      G.shrines = [];

      // 6. 掉落物在 4.2m 内可发现并拾取（与 INTERACT_RANGE.loot = 4.6 一致）
      const dropItem = rollJunk('ore');
      G.loot = [{ item: dropItem, x: 4.2, y: 0, z: 0, alive: true }];
      inter = findNearbyInteract();
      assert.equal(inter.kind, 'loot');
      assert.equal(inter.shortLabel, '拾取');
      assert.equal(tryInteract(), true);
      assert.equal(G.loot.length, 0);
      assert.ok(h.bag.includes(dropItem));

      // 7. 可破坏木箱（之前 findNearbyInteract 缺失）
      const ch = { x: 2.5, y: 0, z: 0, broken: false };
      G.chests = [ch];
      inter = findNearbyInteract();
      assert.equal(inter.kind, 'chest');
      assert.equal(inter.shortLabel, '开箱');
      assert.equal(tryInteract(), true);
      assert.equal(ch.broken, true);
      assert.ok(INTERACT_RANGE.loot === 4.6 && INTERACT_RANGE.container === 3.0);
    } finally {
      G.portal = prevExtras.portal;
      G.forge = prevExtras.forge;
      G.stations = prevExtras.stations;
      G.shrines = prevExtras.shrines;
      G.chests = prevExtras.chests;
      U.invOpen = prevExtras.invOpen;
      U.forgeOpen = prevExtras.forgeOpen;
      U.worldMapOpen = prevExtras.worldMapOpen;
      U.campTab = prevExtras.campTab;
      U.riftSel = prevExtras.riftSel;
    }
  });
});

test('V1.3 charge FX: 蓄力进度、元素配色、音效与满蓄爆发特效及中断清理', () => {
  withCleanRaidState(() => {
    const B = buildBoard(21, 0, {}, 'raid_fixed', { mapId: 'ashen_edge' });
    B.occluders = [];
    G.B = B;
    const h = makeTestHero(0, 0);
    G.hero = h;

    // 1. 元素配色判定
    h.stats.fireDmg = 0; h.stats.shockDmg = 0; h.stats.frostDmg = 0; h.stats.wClass = 'sword'; h.stats.powers = new Set();
    assert.equal(getChargePalette(h).css, '#f2b84b');
    h.stats.fireDmg = 0.25;
    assert.equal(getChargePalette(h).css, '#ff9640');
    h.stats.fireDmg = 0; h.stats.shockDmg = 0.25;
    assert.equal(getChargePalette(h).css, '#68c8ff');
    h.stats.shockDmg = 0; h.stats.frostDmg = 0.25;
    assert.equal(getChargePalette(h).css, '#78e4ff');
    h.stats.frostDmg = 0;

    // 2. 进度计算 + 音效 + 满蓄爆发 + 粒子上限安全
    const sfxSeen = [];
    const onSfx = e => { if (e) sfxSeen.push(e.name); };
    BUS.on('sfx', onSfx);
    try {
      const holdInput = { moveX: 0, moveZ: 0, holdLmb: true, standAttack: true, aimX: 0, aimZ: 3, stealth: false };
      assert.equal(getHeroChargeProgress(h), 0);
      updateHero(0.10, holdInput);
      assert.equal(h.charging, false);
      assert.equal(getHeroChargeProgress(h), 0);

      updateHero(CHARGE_ENTER_T - 0.10, holdInput);
      assert.equal(h.charging, true);
      assert.ok(sfxSeen.includes('charge'), '进入蓄力应触发 charge 音效');
      assert.ok(getHeroChargeProgress(h) >= 0 && getHeroChargeProgress(h) < 0.1);

      const midDt = (CHARGE_FULL_T - CHARGE_ENTER_T) * 0.5;
      updateHero(midDt, holdInput);
      const midProg = getHeroChargeProgress(h);
      assert.ok(midProg > 0.45 && midProg < 0.55, `半程蓄力进度应约 0.5，实得 ${midProg}`);

      FX.timed.length = 0;
      FX.parts.length = 0;
      updateHero(midDt + 0.02, holdInput);
      assert.equal(h.chargeReady, true);
      assert.equal(getHeroChargeProgress(h), 1);
      assert.ok(Math.abs(h.chargeBurstT - CHARGE_BURST_DUR) < 1e-6);
      assert.ok(sfxSeen.includes('clash'), '蓄满瞬间应触发 clash 提示音');
      assert.ok(FX.timed.length >= 2, '蓄满应生成光环/星芒计时特效');
      assert.ok(FX.parts.length >= 10, '蓄满应生成火星与聚能粒子');

      // 大 dt 下每帧聚集粒子不超过 6 个（避免失帧卡顿）
      FX.parts.length = 0;
      updateHero(2.0, holdInput);
      assert.ok(FX.parts.length <= 6, `大 dt 下聚能粒子应限制 <= 6，实得 ${FX.parts.length}`);

      // 受击打断清理全部蓄力状态
      h.invuln = 0;
      hitHero(10, 0, 0);
      assert.equal(h.charging, false);
      assert.equal(h.chargeReady, false);
      assert.equal(h.chargeBurstT, 0);
      assert.equal(h.chargePartAcc, 0);
      assert.equal(getHeroChargeProgress(h), 0);

      // 翻滚打断清理全部蓄力状态
      h.atkHoldT = CHARGE_FULL_T; h.charging = true; h.chargeReady = true; h.chargeBurstT = 0.2; h.stamina = 100; h.dodgeCd = 0;
      assert.equal(triggerHeroDodge(1, 0), true);
      assert.equal(h.charging, false);
      assert.equal(h.chargeReady, false);
      assert.equal(h.chargeBurstT, 0);
      assert.equal(h.chargePartAcc, 0);
    } finally {
      BUS.off('sfx', onSfx);
    }
  });
});

test('V1.3 mobile HUD: 独立交互按钮与普攻蓄力进度圆环布局无遮挡且读条正常', () => {
  const prevDocument = globalThis.document;
  const prevState = {
    W: U.W, H: U.H, hits: U._hits.slice(), _isTouch: U._isTouch, _touchAtkDown: U._touchAtkDown,
    portal: G.portal, forge: G.forge, stations: G.stations, shrines: G.shrines, chests: G.chests,
  };

  const makeMockCtx = () => {
    const arcCalls = [];
    const textCalls = [];
    const grad = { addColorStop() {} };
    const ctx = {
      font: '', textAlign: 'left', textBaseline: 'alphabetic',
      fillStyle: '#fff', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', globalAlpha: 1,
      imageSmoothingEnabled: true,
      save() {}, restore() {}, beginPath() {}, clip() {}, fill() {}, stroke() {},
      setLineDash() {},
      fillRect() {}, strokeRect() {}, drawImage() {},
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      measureText(s) { return { width: String(s || '').length * 8 }; },
      createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData() {},
      arc(cx, cy, r, start, end) { arcCalls.push({ cx, cy, r, start, end }); },
      fillText(str, x, y) { if (ctx.fillStyle !== '#050407') textCalls.push({ str: String(str), x, y }); },
    };
    return { ctx, arcCalls, textCalls };
  };

  globalThis.document = {
    createElement() {
      const m = makeMockCtx();
      return { width: 0, height: 0, getContext() { return m.ctx; } };
    },
  };

  try {
    withCleanRaidState(() => {
      const h = makeTestHero(0, 0);
      G.hero = h;
      G.portal = null; G.forge = null; G.stations = []; G.shrines = []; G.chests = [];

      // 1. 多分辨率下独立交互按钮始终存在，且与技能弧/右球/悬浮提示条不重叠
      const dropItem = rollJunk('gem', 2);
      G.loot = [{ item: dropItem, x: 1.5, y: 0, z: 0, alive: true }];
      h.buffs.warcry = 3; // 触发 buff 行把提示条上抬到接近交互按钮的高度
      for (const [w, ht] of [[568, 320], [667, 375], [1024, 768]]) {
        U.W = w; U.H = ht; U._hits.length = 0;
        const { ctx } = makeMockCtx();
        drawMobileConsole(ctx);

        const circles = U._hits.filter(hit => hit.opts && hit.opts.combatCircle && hit.opts.shape === 'circle');
        const intHit = circles.find(hit => hit.opts.flashId === 'interact');
        const dashHit = circles.find(hit => hit.opts.flashId === 'dash');
        const sk0Hit = circles.find(hit => hit.opts.flashId === 'sk0');
        assert.ok(intHit, `${w}x${ht} 应注册独立交互按钮热区`);
        assert.ok(dashHit && sk0Hit);

        const dDash = Math.hypot(intHit.opts.cx - dashHit.opts.cx, intHit.opts.cy - dashHit.opts.cy);
        const dSk0 = Math.hypot(intHit.opts.cx - sk0Hit.opts.cx, intHit.opts.cy - sk0Hit.opts.cy);
        assert.ok(dDash > intHit.opts.r + dashHit.opts.r + 4, `${w}x${ht} 交互按钮与闪避按钮不应重叠 (${dDash})`);
        assert.ok(dSk0 > intHit.opts.r + sk0Hit.opts.r + 4, `${w}x${ht} 交互按钮与技能1不应重叠 (${dSk0})`);

        const promptHit = U._hits.find(hit => hit.opts && hit.opts.flashId === 'interact' && !hit.opts.shape);
        assert.ok(promptHit, `${w}x${ht} 有附近物品时应显示交互提示条`);
        assert.ok(promptHit.x + promptHit.w <= intHit.opts.cx - intHit.opts.r, `${w}x${ht} 交互提示条右边界不应遮挡交互按钮`);
      }

      // 2. 点按交互按钮拾取物品、触发祭坛、开箱，无目标时给出提示浮字
      U.W = 667; U.H = 375;
      U._hits.length = 0;
      drawMobileConsole(makeMockCtx().ctx);
      let intBtn = U._hits.find(hit => hit.opts && hit.opts.flashId === 'interact' && hit.opts.shape === 'circle');
      intBtn.fn(0);
      assert.equal(G.loot.length, 0, '点按移动端交互按钮应拾取附近掉落物');

      const sh = { kind: 'frenzy', x: 1.5, y: 0, z: 0, used: false };
      G.shrines = [sh];
      U._hits.length = 0;
      drawMobileConsole(makeMockCtx().ctx);
      intBtn = U._hits.find(hit => hit.opts && hit.opts.flashId === 'interact' && hit.opts.shape === 'circle');
      intBtn.fn(0);
      assert.equal(sh.used, true, '点按移动端交互按钮应激活附近祭坛');
      G.shrines = [];

      const box = { kind: 'crate', x: 1.5, y: 0, z: 0, opened: false, _savedProg: 0 };
      G.containers = [box];
      U._hits.length = 0;
      drawMobileConsole(makeMockCtx().ctx);
      intBtn = U._hits.find(hit => hit.opts && hit.opts.flashId === 'interact' && hit.opts.shape === 'circle');
      intBtn.fn(0);
      assert.ok(G.channel && G.channel.target === box, '点按移动端交互按钮应开始搜刮容器');

      // 读条期间交互按钮绘制部分进度圆弧
      G.channel.t = 0.6;
      const chMock = makeMockCtx();
      U._hits.length = 0;
      drawMobileConsole(chMock.ctx);
      assert.ok(
        chMock.arcCalls.some(a => Math.abs(a.end - a.start) > 0.1 && Math.abs(a.end - a.start) < Math.PI * 2 - 0.1),
        '容器读条期间交互按钮应绘制部分进度圆弧',
      );
      G.channel = null;
      G.containers = [];

      // 无可交互目标时点击给出提示
      clearFloaters();
      U._hits.length = 0;
      drawMobileConsole(makeMockCtx().ctx);
      intBtn = U._hits.find(hit => hit.opts && hit.opts.flashId === 'interact' && hit.opts.shape === 'circle');
      intBtn.fn(0);
      assert.ok(G.floaters.some(f => f.text.includes('无可交互')), '附近无目标点击交互按钮应提示');

      // 3. 普攻蓄力期间移动攻击按钮外圈绘制进度圆弧及百分比文字
      h.charging = true;
      h.chargeReady = false;
      h.atkHoldT = (CHARGE_ENTER_T + CHARGE_FULL_T) * 0.5;
      U._touchAtkDown = true;
      const atkMock = makeMockCtx();
      U._hits.length = 0;
      drawMobileConsole(atkMock.ctx);
      assert.ok(
        atkMock.arcCalls.some(a => Math.abs(a.end - a.start) > 0.5 && Math.abs(a.end - a.start) < Math.PI * 2 - 0.5),
        '蓄力期间普攻按钮外环应绘制进度弧线',
      );
      assert.ok(atkMock.textCalls.some(t => t.str.includes('50%')), '蓄力期间普攻按钮应显示进度百分比');
    });
  } finally {
    globalThis.document = prevDocument;
    U.W = prevState.W;
    U.H = prevState.H;
    U._hits = prevState.hits;
    U._isTouch = prevState._isTouch;
    U._touchAtkDown = prevState._touchAtkDown;
    G.portal = prevState.portal;
    G.forge = prevState.forge;
    G.stations = prevState.stations;
    G.shrines = prevState.shrines;
    G.chests = prevState.chests;
  }
});

test('V1.3 deep border: 暗区石墙阻挡移动与视线，仅保留 3 座城门通行', () => {
  withCleanRaidState(() => {
    const B = buildBoard(42, 0, {}, 'raid_fixed', { mapId: 'ashen_edge' });
    G.B = B;
    G.chests = [];
    G.shrines = [];
    G.forge = null;

    // 非城门位置必须被石墙完全封死（无法通行、无视线、阻挡慢速弹道）
    for (const x of [-100, -30, 30, 100]) {
      assert.equal(isWalkable(B, x, -46, 0.35), false, `非城门 x=${x} 应禁止行走穿越`);
      assert.equal(B.hasLineOfSight(x, -38, x, -54), false, `非城门 x=${x} 应阻挡穿墙视线`);
      assert.equal(B.isBlockedByWall(x, -46, 0.12), true, `非城门 x=${x} 应拦截弹道`);
    }

    // 三座城门（西/中/东）必须可通行且视线通畅
    for (const gx of [-63.4, 0, 63.4]) {
      assert.equal(isWalkable(B, gx, -46, 0.35), true, `城门 gx=${gx} 应允许通行`);
      assert.equal(B.hasLineOfSight(gx, -38, gx, -54), true, `城门 gx=${gx} 应保持视线通畅`);
    }

    // 连续步进 resolveMove 不能顶墙偷渡进入深区
    const mover = { x: -30, y: 0, z: -40, rad: 0.35 };
    for (let i = 0; i < 40; i++) resolveMove(B, mover, mover.x, mover.z - 0.35);
    assert.ok(mover.z >= -44 + mover.rad - 0.15, `沿 x=-30 向北步进应被石墙挡在墙南侧 (z=${mover.z})`);

    // 从中门（x=0）可以顺利穿过进入深区
    const gateMover = { x: 0, y: 0, z: -40, rad: 0.35 };
    for (let i = 0; i < 40; i++) resolveMove(B, gateMover, 0, gateMover.z - 0.35);
    assert.ok(gateMover.z < -50, `从 x=0 城门步进应顺利进入深区 (z=${gateMover.z})`);
  });
});

test('V1.3 tutorial raid: 引导局同样保留全图守卫、精英与首领，仅保出生点安全', () => {
  withCleanRaidState(() => {
    const B = buildBoard(42, 0, {}, 'raid_fixed', { mapId: 'ashen_edge', tutorial: true });
    G.B = B;
    populateFloor(B, false);

    let total = 0, elites = 0, boss = 0;
    for (const st of B.chunkStates.values()) {
      for (const pk of st.packs) {
        for (const mem of pk.members) {
          total++;
          if (mem.elite || mem.role === 'elite') elites++;
          if (mem.role === 'boss' || mem.type === 'giant') boss++;
          const distSpawn = Math.hypot(mem.x - G.hero.x, mem.z - G.hero.z);
          assert.ok(distSpawn >= 10, `引导局不应在英雄出生点 10m 内刷怪 (d=${distSpawn})`);
        }
      }
    }
    assert.ok(total >= 41, `引导局应刷出全图怪物 (实际 ${total})`);
    assert.ok(elites >= 4, `引导局应保留全部 4 只精英 (实际 ${elites})`);
    assert.ok(boss >= 1, `引导局应保留深区首领 (实际 ${boss})`);
  });
});

test('V1.3 high-tier chests: 圣物匣与警报保险箱均紧邻首领/精英守卫并触发警觉', () => {
  withCleanRaidState(() => {
    assert.ok(!POI_CONTAINERS.courtyard.includes('relic') && !POI_CONTAINERS.courtyard.includes('safe') && !POI_CONTAINERS.courtyard.includes('coffin'),
      '外围废弃哨所不应配置高阶箱子');

    const guards = (MAP_ASHEN_EDGE.spawns || []).filter(sp => sp.role === 'boss' || sp.role === 'elite');
    for (const seed of [42, 7, 99]) {
      const B = buildBoard(seed, 0, {}, 'raid_fixed', { mapId: 'ashen_edge' });
      G.B = B;
      scatterContainers(B, -34, 86);
      const relics = G.containers.filter(c => c.kind === 'relic');
      const safes = G.containers.filter(c => c.kind === 'safe');
      assert.ok(relics.length >= 3, `seed=${seed} 应有至少 3 个地标圣物匣`);
      assert.ok(safes.length >= 1, `seed=${seed} 应有至少 1 个激活的警报保险箱`);

      for (const c of [...relics, ...safes]) {
        const minDist = Math.min(...guards.map(g => Math.hypot(c.x - g.x, c.z - g.z)));
        assert.ok(minDist <= 12, `seed=${seed} 高阶箱 ${c.kind} (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) 距离守卫 ${minDist.toFixed(1)}m > 12m`);
      }
    }

    // nearestChestGuard 仅锁定存活首领/精英，beginOpenContainer 惊醒附近守卫
    const h = makeTestHero(0, 0);
    G.hero = h;
    const elite = makeDummyMon({ uid: 101, role: 'elite', elite: true, x: 5, z: 0, def: { name: '黑铁骑士', armorType: 'heavy', boss: false } });
    const deadElite = makeDummyMon({ uid: 102, role: 'elite', elite: true, dead: true, hp: 0, x: 2, z: 0 });
    G.mons = [deadElite, elite];
    const chest = { kind: 'relic', x: 1.5, y: 0, z: 0, opened: false, _savedProg: 0 };
    assert.equal(nearestChestGuard(chest, 14), elite);

    G.channel = null;
    assert.equal(beginOpenContainer(chest), true);
    assert.equal(elite.aggro, true);
    assert.equal(elite.aiState, 'combat');
    assert.equal(elite.alert, 100);
    G.channel = null;
  });
});

test('V1.3 low prop occlusion: 倒木/木栅栏/推车不加入视线遮挡体', () => {
  withCleanRaidState(() => {
    const B = buildBoard(42, 0, {}, 'raid_fixed', { mapId: 'ashen_edge' });
    G.B = B;
    ensureChunksAround(B, 0, 40, 2);
    for (const ch of B.activeChunks.values()) {
      for (const cap of ch.occluders.capsules) {
        assert.ok(cap.r >= 0.45, `低矮道路障碍不应成为视线遮挡胶囊体 (r=${cap.r})`);
      }
    }
    const floraSrc = fs.readFileSync(new URL('../src/world/flora.js', import.meta.url), 'utf8');
    assert.ok(floraSrc.includes('o.occlude === true'), 'flora.js 胶囊体遮挡应显式要求 o.occlude === true');
    assert.ok(!floraSrc.includes('chunk.occluders && (o.colLen || r * 2) >= 2.0'), '不应再把 >=2m 低矮木桩/栅栏一律当成遮挡体');
  });
});

test('V1.3 bow craft & arrow UX: 短弓锻造无刷金漏洞、箭矢说明清晰且掉率随持弓动态调整', () => {
  withCleanRaidState(() => {
    // 1. 铁砧直锻基础武器规则校验
    G.scene = 'camp';
    const h = makeTestHero(0, 0);
    G.hero = h;
    CAMP.gold = 100;
    CAMP.stash.length = 0;

    const bow = craftBasicWeapon('shortbow');
    assert.ok(bow && bow.baseId === 'shortbow' && bow.slot === 'weapon', '应能在营地锻造出猎人短弓');
    assert.equal(CAMP.gold, 100 - BASIC_WEAPON_COST);
    assert.equal(CAMP.stash[0], bow);

    // 金币不足、仓库已满、局内均禁止锻造
    CAMP.gold = BASIC_WEAPON_COST - 1;
    assert.equal(craftBasicWeapon('shortbow'), null);

    CAMP.gold = 500;
    const cap = stashCapOf(CAMP.up, CAMP.lvl);
    while (CAMP.stash.length < cap) CAMP.stash.push(rollJunk('ore'));
    assert.equal(craftBasicWeapon('greatsword'), null);

    G.scene = 'raid';
    CAMP.stash.length = 0;
    assert.equal(craftBasicWeapon('shortbow'), null);

    // 2. 满商队等级 + Lv.7 开拓者下，基础武器回收价始终低于售价（无刷金漏洞）
    G.scene = 'camp';
    CAMP.up = { trader: 3 };
    CAMP.lvl = 7;
    for (const id of ['shortbow', 'greatsword', 'emberstaff', 'blade']) {
      for (let k = 0; k < 50; k++) {
        const it = rollItem(0, 'common', 'weapon', id);
        const val = salvageValue(it);
        assert.ok(val < BASIC_WEAPON_COST, `${id} 回收价 (${val}) 必须低于锻造价 (${BASIC_WEAPON_COST})`);
      }
    }

    // 3. 箭矢详情与快捷栏提示
    const arrows = rollConsumable('arrow', 12);
    const arrowRows = itemStatRows(arrows);
    assert.ok(arrowRows.some(r => String(r.valText).includes('猎人短弓')), '箭矢属性行应明确提示需装备猎人短弓');
    const gemRows = itemStatRows(rollJunk('gem'));
    assert.equal(gemRows[0].label, '价值', '纯杂物第一行仍应保持价值');

    G.scene = 'raid';
    clearFloaters();
    h.equip.weapon = rollItem(0, 'common', 'weapon', 'blade');
    addConsumableToBag(h, 'arrow', 10);
    useHotbarSlot(2);
    assert.ok(G.floaters.some(f => f.text.includes('短弓')), '未装备短弓按箭矢槽应提示需先装备短弓');

    // 4. 未带弓时大幅降低箭矢掉落占比；掉落弓时必附带箭矢
    let noBowArrows = 0, bowArrows = 0;
    const nSample = 400;
    for (let i = 0; i < nSample; i++) {
      if (pickRandomConsumable('green', h).cid === 'arrow') noBowArrows++;
    }
    const bowHero = makeTestHero(0, 0);
    bowHero.equip.weapon = rollItem(0, 'common', 'weapon', 'shortbow');
    for (let i = 0; i < nSample; i++) {
      if (pickRandomConsumable('green', bowHero).cid === 'arrow') bowArrows++;
    }
    assert.ok(noBowArrows / nSample < 0.16, `未带弓时箭矢掉率应显著压低 (实测 ${noBowArrows}/${nSample})`);
    assert.ok(bowArrows / nSample > 0.24, `持弓时箭矢补给率应保持正常 (实测 ${bowArrows}/${nSample})`);

    // 开出或尸骸掉落短弓时，地面掉落物中应伴生箭矢
    G.B = buildBoard(42, 0, {}, 'raid_fixed', { mapId: 'ashen_edge' });
    let sawBowDrop = false;
    const origRand = Math.random;
    try {
      let step = 0;
      // 查找能出 shortbow 的确定性样本验证伴生箭矢（塔科夫模式下装入 c.items）
      for (let s = 0; s < 120 && !sawBowDrop; s++) {
        G.loot.length = 0;
        const c = { kind: 'relic', x: 0, y: 0, z: 0, zone: 'red', opened: false, _savedProg: 0 };
        openContainer(c);
        const list = c.items || [];
        const hasBow = list.some(it => it && it.baseId === 'shortbow');
        if (hasBow) {
          sawBowDrop = true;
          assert.ok(
            list.some(it => it && it.slot === 'consumable' && it.cid === 'arrow'),
            '容器开出短弓时应伴生携带箭矢',
          );
        }
        step++;
      }
      assert.ok(step > 0 && sawBowDrop, '应在采样开箱中遇到短弓掉落并验证伴生箭矢');
    } finally {
      Math.random = origRand;
    }
  });
});

test('V1.3 grid inventory: 物品占位规格、空间排布、旋转、拖拽互换、碎片整理与真实名称显示', () => {
  const prevDocument = globalThis.document;
  const prevUi = { W: U.W, H: U.H, hits: U._hits.slice(), invOpen: U.invOpen, invTab: U.invTab, invSel: U.invSel, invMove: U.invMove, invConfirm: U.invConfirm, _bagGrid: U._bagGrid };
  const makeMockCtx = () => {
    const textCalls = [];
    const grad = { addColorStop() {} };
    const ctx = {
      font: '', textAlign: 'left', textBaseline: 'alphabetic',
      fillStyle: '#fff', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', globalAlpha: 1,
      imageSmoothingEnabled: true,
      save() {}, restore() {}, beginPath() {}, clip() {}, fill() {}, stroke() {},
      setLineDash() {}, fillRect() {}, strokeRect() {}, drawImage() {},
      moveTo() {}, lineTo() {},
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      measureText(s) { return { width: String(s || '').length * 8 }; },
      createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData() {}, arc() {},
      fillText(str, x, y) { if (ctx.fillStyle !== '#050407') textCalls.push({ str: String(str), x, y }); },
    };
    return { ctx, textCalls };
  };
  globalThis.document = { createElement() { const m = makeMockCtx(); return { width: 0, height: 0, getContext() { return m.ctx; } }; } };

  try {
    withCleanRaidState(() => {
      // 1. 校验不同品类与装备的 2D 占位大小及单格价值
      assert.equal(BAG_COLS, 6);
      assert.equal(BAG_ROWS, 4);
      assert.equal(BAG_CAP, 24);
      assert.deepEqual(itemBaseSize(rollItem(0, 'common', 'weapon', 'greatsword')), [2, 3]);
      assert.deepEqual(itemBaseSize(rollItem(0, 'common', 'armor', 'plate')), [2, 3]);
      assert.deepEqual(itemBaseSize(rollItem(0, 'common', 'weapon', 'blade')), [1, 3]);
      assert.deepEqual(itemBaseSize(rollItem(0, 'common', 'weapon', 'shortbow')), [2, 2]);
      assert.deepEqual(itemBaseSize(rollItem(0, 'common', 'weapon', 'sword')), [1, 2]);
      assert.deepEqual(itemBaseSize(rollJunk('antique')), [2, 2]);
      assert.deepEqual(itemBaseSize(rollJunk('goblet')), [1, 2]);
      assert.deepEqual(itemBaseSize(rollJunk('heart')), [1, 2]);
      assert.deepEqual(itemBaseSize(rollJunk('gem')), [1, 1]);
      assert.deepEqual(itemBaseSize(rollBossCore()), [2, 2]);
      assert.deepEqual(itemBaseSize(rollConsumable('potion', 2)), [1, 1]);
      assert.deepEqual(itemBaseSize(rollConsumable('torch', 1)), [1, 2]);
      assert.deepEqual(itemBaseSize(rollConsumable('arrow', 10)), [1, 2]);
      assert.deepEqual(itemBaseSize(rollSkillBook('meteor')), [1, 2]);

      const gem = rollJunk('gem');
      const gemRows = itemStatRows(gem);
      assert.equal(gemRows[0].label, '价值');
      assert.equal(gemRows[1].label, '占位');
      assert.ok(gemRows[1].valText.includes('1×1') && gemRows[1].valText.includes(String(itemValuePerCell(gem))));

      // 2. 旋转、移动、单个互换与多格碰撞阻挡
      const h = makeTestHero(0, 0);
      G.hero = h;
      h.bag = [];
      const blade = rollItem(0, 'rare', 'weapon', 'blade'); // 1x3
      const helm = rollItem(0, 'magic', 'helm', 'helm');   // 2x2
      const pot = rollConsumable('potion', 2);             // 1x1
      assert.equal(placeItemInBag(h.bag, blade, { gx: 0, gy: 0, rot: false, prepend: false }), true);
      assert.equal(placeItemInBag(h.bag, helm, { gx: 1, gy: 0, rot: false, prepend: false }), true);
      assert.equal(placeItemInBag(h.bag, pot, { gx: 5, gy: 3, rot: false, prepend: false }), true);

      // blade 在 (0,0) 右边被 helm 挡住，自动寻找下方空闲处旋转成 3x1
      assert.equal(rotateBagItem(h.bag, h.bag.indexOf(blade)), true);
      assert.deepEqual(itemGridSize(blade), [3, 1]);
      // 正方形 2x2 不可旋转
      assert.equal(rotateBagItem(h.bag, h.bag.indexOf(helm)), false);
      // 移动到真正空位 (4, 2) 成功，移动到已被 helm 占用的 (1, 0) 触发精确 1 对 1 互换（helm 落到 pot 原位 (4, 2) 所在的右下 2x2 空区），越界失败
      const pIdx = h.bag.indexOf(pot);
      assert.equal(moveBagItem(h.bag, pIdx, 4, 2, false), true);
      assert.equal(pot.gx, 4);
      assert.equal(pot.gy, 2);
      assert.equal(moveBagItem(h.bag, pIdx, 1, 0, false), true); // 与 helm 单个互换
      assert.equal(pot.gx, 1);
      assert.equal(pot.gy, 0);
      assert.equal(helm.gx, 4);
      assert.equal(helm.gy, 2);
      assert.equal(moveBagItem(h.bag, h.bag.indexOf(helm), 5, 0, false), false); // 越界

      // 3. 碎片导致 2x2 暂无法拾取且留在地面，按整理后成功腾出 2x2 并拾取
      h.bag = [];
      // 在 6x4 里摆满 20 格，只留 (0,0),(5,0),(0,3),(5,3) 四个分散 1x1 空位
      const blockers = [];
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 6; x++) {
          if ((x === 0 || x === 5) && (y === 0 || y === 3)) continue;
          const j = rollJunk('ore');
          placeItemInBag(h.bag, j, { gx: x, gy: y, prepend: false });
          blockers.push(j);
        }
      }
      assert.equal(bagUsedCells(h.bag), 20);
      const antique = rollJunk('antique'); // 2x2
      G.loot = [{ item: antique, x: 0.5, y: 0, z: 0.5, alive: true }];
      clearFloaters();
      assert.equal(pickupGroundLoot(0), false, '空位分散成单格时 2x2 物品应无法塞入');
      assert.equal(G.loot.length, 1, '放不下时战利品应留在地面，不自动销毁分解');

      assert.equal(sortBagGrid(h.bag), true);
      assert.equal(pickupGroundLoot(0), true, '整理聚拢空位后应顺利拾取 2x2 古董匣');
      assert.equal(G.loot.length, 0);
      assert.ok(h.bag.includes(antique));
      assert.equal(bagUsedCells(h.bag), 24);

      // 背包满格时，袋中 1x2 短刃不得换下身上 2x3 巨剑（避免空间不足仍强行塞入）
      h.equip.weapon = rollItem(0, 'rare', 'weapon', 'greatsword'); // 2x3
      h.bag = [];
      for (let i = 0; i < 22; i++) placeItemInBag(h.bag, rollJunk('shard'), { prepend: false });
      const shortDagger = rollItem(0, 'magic', 'weapon', 'sword'); // 1x2
      placeItemInBag(h.bag, shortDagger, { prepend: false });
      assert.equal(bagUsedCells(h.bag), 24);
      assert.equal(equipItem(shortDagger, h.bag.indexOf(shortDagger)), false, '24/24 满格时 1x2 不应能换下 2x3 巨剑');
      assert.equal(h.equip.weapon.baseId, 'greatsword');

      // 4. 背包界面渲染：显示真实物品名称、非装备不画绿色 ▲、多格尺寸与纯白蓝分解过滤
      h.equip.weapon = rollItem(0, 'common', 'weapon', 'blade');
      h.bag = [];
      const bagAnt = rollJunk('antique');
      const bagGem = rollJunk('gem');
      const bagPot = rollConsumable('potion', 3);
      const bagGs = rollItem(0, 'rare', 'weapon', 'greatsword');
      const bagBook = rollSkillBook('meteor');
      const bagCore = rollBossCore();
      placeItemInBag(h.bag, bagGs, { prepend: false });
      placeItemInBag(h.bag, bagAnt, { prepend: false });
      placeItemInBag(h.bag, bagGem, { prepend: false });
      placeItemInBag(h.bag, bagPot, { prepend: false });
      placeItemInBag(h.bag, bagBook, { prepend: false });
      placeItemInBag(h.bag, bagCore, { prepend: false });
      h.safe = [rollJunk('watch'), null];

      U.invOpen = true; U.invTab = 'gear'; U.invSel = null; U.invMove = null;
      for (const [w, ht] of [[1280, 720], [667, 375]]) {
        U.W = w; U.H = ht; U._hits.length = 0;
        const { ctx, textCalls } = makeMockCtx();
        drawInventoryModal(ctx);

        const bagHits = U._hits.filter(hit => hit.opts && hit.opts.gridItem !== undefined);
        const gsHit = bagHits.find(hit => hit.opts.gridItem === bagGs.uid);
        const gemHit = bagHits.find(hit => hit.opts.gridItem === bagGem.uid);
        assert.ok(gsHit && gemHit, `${w}x${ht} 应渲染巨剑和晶石命中区`);
        assert.ok(gsHit.w > gemHit.w && gsHit.h > gemHit.h, `2x3 巨剑(${gsHit.w}x${gsHit.h}) 必须大于 1x1 晶石(${gemHit.w}x${gemHit.h})`);

        const gridBottom = U._bagGrid.gy + BAG_ROWS * (U._bagGrid.cell + U._bagGrid.gap);
        const tileTexts = textCalls.filter(t => t.x >= U._bagGrid.gx && t.x <= U._bagGrid.gx + BAG_COLS * (U._bagGrid.cell + U._bagGrid.gap) && t.y >= U._bagGrid.gy && t.y <= gridBottom);
        const tileJoined = tileTexts.map(t => t.str).join('');
        assert.ok(tileJoined.includes('灰烬古董匣'), '网格中应显示灰烬古董匣真实名称');
        assert.ok(tileJoined.includes('幽蓝晶石'), '网格中应显示幽蓝晶石真实名称');
        assert.ok(tileJoined.includes('治疗药水'), '网格中应显示治疗药水真实名称');
        assert.equal(tileTexts.some(t => t.str === '杂物'), false, '网格中不应再出现泛称「杂物」');
        const safeJoined = textCalls.filter(t => t.y > gridBottom).map(t => t.str).join('');
        assert.ok(safeJoined.includes('旧王怀表'), '保险箱中应显示旧王怀表真实名称');

        // 仅巨剑 1 件装备算入升级箭头与可白蓝分解计数（gem 的稀少+potion 魔法都不应导致 bogus ▲ 或误算入白/蓝分解）
        const upArrowsInGrid = tileTexts.filter(t => t.str === '▲');
        assert.equal(upArrowsInGrid.length, 1, '只有装备能出现升级箭头 ▲');
        // bag 里没有任何白/蓝装，一键丢弃按钮应显示 0 件
        assert.ok(textCalls.some(t => t.str.includes('一键丢弃白/蓝 (0件)')), '药水/技能书/晶石不应被误算进一键丢弃白/蓝计数');
      }

      // 确认纯非装备物品在网格中完全不产生 ▲ / ▼ 标记
      h.bag = [bagAnt, bagGem, bagPot, bagBook];
      U.W = 1280; U.H = 720; U._hits.length = 0; U.invSel = null;
      const nonGearMock = makeMockCtx();
      drawInventoryModal(nonGearMock.ctx);
      const nonGearArrows = nonGearMock.textCalls.filter(t =>
        (t.str === '▲' || t.str === '▼')
        && t.x >= U._bagGrid.gx && t.x <= U._bagGrid.gx + BAG_COLS * (U._bagGrid.cell + U._bagGrid.gap)
        && t.y >= U._bagGrid.gy && t.y <= U._bagGrid.gy + BAG_ROWS * (U._bagGrid.cell + U._bagGrid.gap));
      assert.equal(nonGearArrows.length, 0, '非装备物品不得显示升级/降级箭头');
    });
  } finally {
    globalThis.document = prevDocument;
    U.W = prevUi.W; U.H = prevUi.H; U._hits = prevUi.hits;
    U.invOpen = prevUi.invOpen; U.invTab = prevUi.invTab; U.invSel = prevUi.invSel;
    U.invMove = prevUi.invMove; U.invConfirm = prevUi.invConfirm; U._bagGrid = prevUi._bagGrid;
  }
});

test('V1.3 D10/A1+A2 data scale: 9 部位 + 副武器、71 基底/词缀、45 暗金、6 套装、52 杂物与开放许可声明', () => {
  assert.equal(GEAR_SLOTS.length, 9);
  assert.equal(EQUIP_SLOTS.length, 10);
  assert.deepEqual(GEAR_SLOTS, ['weapon', 'shield', 'armor', 'helm', 'gloves', 'boots', 'belt', 'amulet', 'ring']);
  assert.deepEqual(EQUIP_SLOTS, [...GEAR_SLOTS, 'weapon2']);

  const baseCount = GEAR_SLOTS.reduce((s, k) => s + (ITEM_BASES[k] ? ITEM_BASES[k].length : 0), 0);
  assert.equal(baseCount, 71, `ITEM_BASES 总数应为 71，实得 ${baseCount}`);
  assert.equal(AFFIXES.length, 71);
  assert.equal(SET_DEFS.length, 6);
  assert.equal(JUNK.length, 52);

  const uniqueList = Object.values(LEGENDARY_UNIQUES).flat();
  assert.equal(uniqueList.length, 45);
  assert.equal(new Set(uniqueList.map(u => u.id)).size, 45, '所有 45 件暗金 ID 必须唯一');
  const expectedTitles = [
    '唤雷之锋', '守夜人的誓言', '焚烬者', '撕裂者', '猩红渴血', '月牙影刃',
    '处刑者', '圣光战锤', '霜嚎破冰', '永冻', '月影长弓', '夜幕之弓', '鹰喙',
    '雷霆连弩', '破城者', '焚烬者·杖', '风暴权杖·真名', '寒渊', '虚空典籍', '霜语典籍',
    '不灭壁垒', '余烬圣盾', '刺客斗篷',
    '永燃之冠', '猎魂之眸', '夜行者兜帽', '亡者面甲',
    '灰烬君王甲', '风暴织法衣', '猎手皮甲', '荆棘锁甲',
    '铁壁护手', '疾射手套', '奥术之手',
    '影步之靴', '稳固战靴', '疾风长靴',
    '猎人腰带', '巨力腰带', '药师腰带',
    '守夜人护符', '掠夺者项链', '血坠',
    '储法秘戒', '灵影之戒',
  ];
  const titles = new Set(uniqueList.map(u => u.title));
  for (const t of expectedTitles) assert.ok(titles.has(t), `应包含暗金: ${t}`);

  // 许可文本完整性
  const licJoined = JSON.stringify(OPEN_DATA_META) + '\n' + JSON.stringify(OPEN_DATA_LICENSES);
  assert.ok(licJoined.includes('CC-BY-4.0') || licJoined.includes('CC-BY 4.0'));
  assert.ok(licJoined.includes('SRD 5.1'));
  assert.ok(licJoined.includes('ORC License'));
  assert.ok(licJoined.includes('OGL 1.0a'));

  // 20 次随机掉落验证多样性与绿色套装生成
  const slotsSeen = new Set();
  const namesSeen = new Set();
  for (let i = 0; i < 20; i++) {
    const it = rollItem(4);
    slotsSeen.add(it.slot);
    namesSeen.add(it.baseId);
  }
  assert.ok(slotsSeen.size >= 4, `20 次掉落应覆盖多种部位，实得 ${slotsSeen.size}`);
  assert.ok(namesSeen.size >= 8, `20 次掉落应产生多样化基底，实得 ${namesSeen.size}`);
  const setPiece = rollItem(4, 'set');
  assert.equal(setPiece.rarity, 'set');
  assert.ok(setPiece.setId && SET_DEFS.some(s => s.id === setPiece.setId));
});

test('V1.3 D10/A1+A2 stat caps, weapon2 isolation & swap spell-charge anti-exploit', () => {
  withCleanRaidState(() => {
    const h = makeTestHero(0, 0);
    // 过载装备测试上限封顶，且 weapon2 不应向英雄白字泄漏属性
    h.equip.weapon = { ...rollItem(5, 'rare', 'weapon', 'blade'), atkSpd: 0.45, crit: 0.50, armorPen: 0.50, lifesteal: 0.40 };
    h.equip.ring = { ...rollItem(5, 'rare', 'ring', 'signet_ring'), atkSpd: 0.40, crit: 0.50, cdrBonus: 0.80 };
    h.equip.armor = { ...rollItem(5, 'rare', 'armor', 'plate'), fireRes: 0.90, shockRes: 0.90, frostRes: 0.90, armorPen: 0.50 };
    h.equip.gloves = { ...rollItem(5, 'rare', 'gloves', 'war_gauntlets'), rangedAtkSpd: 0.50 };
    h.equip.weapon2 = { ...rollItem(5, 'legendary', 'weapon', 'greatsword'), dmg: 999, hp: 500, crit: 0.40 };
    recalcHeroStats(h, true);

    assert.ok(h.stats.atkSpd <= STAT_CAPS.atkSpdGlobal + 1e-6);
    assert.ok(h.stats.rangedAtkSpd <= STAT_CAPS.atkSpdGlobal + 1e-6);
    assert.ok(h.stats.fireRes <= STAT_CAPS.resGlobal + 1e-6);
    assert.ok(h.stats.shockRes <= STAT_CAPS.resGlobal + 1e-6);
    assert.ok(h.stats.frostRes <= STAT_CAPS.resGlobal + 1e-6);
    assert.ok(h.stats.armorPen <= STAT_CAPS.armorPenGlobal + 1e-6);
    assert.ok(h.stats.crit <= STAT_CAPS.critGlobal + 1e-6);
    assert.ok(h.stats.lifesteal <= STAT_CAPS.lifestealGlobal + 1e-6);
    assert.ok(h.stats.cdr >= STAT_CAPS.cdrFloor - 1e-6);
    assert.ok(h.stats.dmg < 400, 'weapon2 高攻击不得叠加到主属性');
    assert.ok(h.maxHp < 600, 'weapon2 高生命不得叠加到主属性');

    // 主副武器切换与法术记忆次数防刷闭环
    const h2 = makeTestHero(0, 0);
    G.hero = h2;
    const staffA = rollItem(2, 'common', 'weapon', 'emberstaff');
    const staffB = rollItem(2, 'common', 'weapon', 'frost_staff');
    h2.equip.weapon = staffA;
    h2.equip.weapon2 = staffB;
    recalcHeroStats(h2, true);
    const initA = h2.skillCharges[0];
    assert.ok(initA >= 4);
    assert.ok(castSkillSlot(0, 2, 0));
    assert.equal(h2.skillCharges[0], initA - 1);

    assert.ok(swapWeaponSlot());
    assert.equal(h2.equip.weapon, staffB);
    assert.equal(h2.equip.weapon2, staffA);
    assert.equal(staffA._charges, initA - 1);
    assert.equal(h2.skillCharges[0], heroSkillMaxCharges(h2, 'fireball', 1));
    assert.ok(h2.swapCd > 0);
    assert.equal(swapWeaponSlot(), false, '切换冷却期内不允许再次切换');

    h2.swapCd = 0;
    assert.ok(swapWeaponSlot());
    assert.equal(h2.equip.weapon, staffA);
    assert.equal(h2.skillCharges[0], initA - 1, '切回旧法杖应延续此前剩余记忆次数');

    // 回营地清除局部充能缓存
    CAMP.equip = h2.equip;
    syncHeroFromCamp(h2, true);
    assert.equal(staffA._charges, undefined);
  });
});

test('V1.3 D10/A1+A2 6 sets & key uniques mechanics', () => {
  withCleanRaidState(() => {
    const setById = Object.fromEntries(SET_DEFS.map(s => [s.id, s]));
    const mkSetPiece = (id, slot) => {
      const it = rollItem(2, 'common', slot);
      it.rarity = 'set';
      it.setId = id;
      it.setName = setById[id].name;
      return it;
    };

    // 1. 灰烬征服者 4 件：重击 +25% 伤害，蓄力命中回 20 耐力
    const hConq = makeTestHero(0, 0);
    G.hero = hConq;
    hConq.stamina = 30;
    for (const sl of ['helm', 'armor', 'gloves', 'boots']) hConq.equip[sl] = mkSetPiece('ashen_conqueror', sl);
    recalcHeroStats(hConq, false);
    assert.ok(hConq.stats.heavyDmg >= 0.249);
    assert.ok(hConq.stats.powers.has('set_conq_4'));
    G.mons = [makeDummyMon({ x: 0, z: 1.5, hp: 500, maxHp: 500 })];
    performHeroMeleeHit(175, 1.2, 1.0, 1.0, { charged: true });
    assert.equal(hConq.stamina, 54, '蓄力命中应回复 4 + 20 = 24 耐力');

    // 2. 暗影猎手 4 件：潜行移速 +15%、背刺 +50%
    const hShad = makeTestHero(0, 0);
    for (const sl of ['helm', 'armor', 'gloves', 'boots']) hShad.equip[sl] = mkSetPiece('shadow_hunter', sl);
    recalcHeroStats(hShad, false);
    assert.ok(hShad.stats.stealthSpdMul >= 0.149);
    assert.ok(hShad.stats.backstabDmg >= 0.499);

    // 3. 风暴之怒 & 4. 永燃之焰
    const hElem = makeTestHero(0, 0);
    G.hero = hElem;
    for (const sl of ['helm', 'armor']) hElem.equip[sl] = mkSetPiece('storm_fury', sl);
    for (const sl of ['gloves', 'boots']) hElem.equip[sl] = mkSetPiece('everburn_flame', sl);
    recalcHeroStats(hElem, false);
    assert.ok(hElem.stats.shockDmg >= 0.199 && hElem.stats.fireDmg >= 0.199);
    for (const sl of ['helm', 'armor', 'gloves', 'boots']) hElem.equip[sl] = mkSetPiece('everburn_flame', sl);
    recalcHeroStats(hElem, false);
    const brandMon = makeDummyMon({ x: 0, z: 2.0, hp: 500, maxHp: 500 });
    hitArpgMonster(brandMon, 20, 'fire', 0, 1);
    assert.equal(brandMon.fireBrand, 1);

    // 5. 铁壁守卫 4 件：护甲 +15%、正面格挡后免费推撞
    const hGuard = makeTestHero(0, 0);
    G.hero = hGuard;
    for (const sl of ['helm', 'armor', 'gloves', 'boots']) hGuard.equip[sl] = mkSetPiece('ironwall_guard', sl);
    hGuard.equip.weapon = rollItem(2, 'common', 'weapon', 'shortbow');
    recalcHeroStats(hGuard, true);
    assert.ok(hGuard.stats.powers.has('set_guard_4'));
    hitHero(20, 0, -1); // 英雄朝向 +Z，来自 -Z 即正面受击
    assert.equal(hGuard.buffs.freeShove, true);
    const stamBefore = hGuard.stamina;
    assert.ok(triggerShove(hGuard, makeDummyMon({ x: 0, z: 1.5 })));
    assert.equal(hGuard.stamina, stamBefore, '免费推撞不消耗耐力');

    // 6. 鹰眼游侠 4 件：仅远程缩短蓄力时间 -35%，近战不继承
    const hHawk = makeTestHero(0, 0);
    for (const sl of ['helm', 'armor', 'gloves', 'boots']) hHawk.equip[sl] = mkSetPiece('hawkeye_ranger', sl);
    recalcHeroStats(hHawk, true);
    assert.equal(getHeroChargeFullT(hHawk), CHARGE_FULL_T, '近战武器不应吃鹰眼4件蓄力加速');
    hHawk.equip.weapon = rollItem(2, 'common', 'weapon', 'shortbow');
    recalcHeroStats(hHawk, true);
    assert.ok(getHeroChargeFullT(hHawk) < CHARGE_FULL_T - 0.1, '持弓时应激活鹰眼4件蓄力加速');

    // 暗金代表机制：刺客斗篷禁盾、夜行者夜视 +4m、血坠低血减伤、破城者无视前盾、雷霆连弩快射
    const hUniq = makeTestHero(0, 0);
    G.hero = hUniq;
    hUniq.equip.shield = { ...rollItem(4, 'common', 'shield', 'shieldH'), rarity: 'legendary', legendaryPower: 'shove_stun', noShield: true, stats: {} };
    hUniq.equip.helm = { ...rollItem(4, 'common', 'helm', 'hood'), rarity: 'legendary', legendaryPower: 'nightwalker', darkVision: 4.0 };
    hUniq.equip.amulet = { ...rollItem(4, 'common', 'amulet', 'bone_pendant'), rarity: 'legendary', legendaryPower: 'lowhp_dr' };
    recalcHeroStats(hUniq, true);
    assert.equal(hUniq.stats.block, 0, '刺客斗篷启用后格挡率必须清零');
    assert.equal(hUniq.shield, null, '刺客斗篷启用后副手盾牌渲染应隐藏');

    const cloakDummy = makeDummyMon({ x: 0, z: 1.5, hp: 500, maxHp: 500 });
    assert.ok(triggerShove(hUniq, cloakDummy));
    assert.ok(cloakDummy.stunT >= 0.99, '刺客斗篷推撞应击晕敌人 1 秒');

    hUniq.invuln = 0;
    hUniq.hp = hUniq.maxHp;
    hitHero(40, 0, -1);
    const dmgFullHp = hUniq.maxHp - hUniq.hp;
    hUniq.invuln = 0;
    const lowStart = Math.round(hUniq.maxHp * 0.25);
    hUniq.hp = lowStart;
    hitHero(40, 0, -1);
    const dmgLowHp = lowStart - hUniq.hp;
    assert.ok(dmgLowHp < dmgFullHp, `血坠低血减伤应生效 (${dmgLowHp} < ${dmgFullHp})`);

    const darkB = buildBoard(42, 0, {}, 'raid_fixed', { mapId: 'ashen_edge', tutorial: false });
    const darkHero = { ...hUniq, x: 0, z: -56, torch: false, torchT: 0 };
    assert.equal(computeHeroVisionR(darkHero, darkB), 10.0, '夜行者兜帽在深区黑夜应达到 6+4=10m 视野');

    // 破城者无视驻守者正面举盾
    hUniq.equip.weapon = { ...rollItem(5, 'common', 'weapon', 'heavy_xbow'), rarity: 'legendary', legendaryPower: 'pierce_shield', pierce: 99 };
    recalcHeroStats(hUniq, true);
    addConsumableToBag(hUniq, 'arrow', 10);
    hUniq.stillT = 1.0;
    G.mons = [makeDummyMon({ x: 0, z: 3.0, yaw: Math.PI, role: 'guardian', hp: 500, maxHp: 500 })];
    assert.ok(triggerHeroAttack(0, 5, false, { charged: true }));
    const arrow = G.proj.find(p => p.kind === 'arrow');
    assert.equal(arrow.ignoreFrontShield, true);
    for (let s = 0; s < 4; s++) updateAndDrawProjectiles(0.03);
    assert.ok(G.mons[0].hp < 500 && arrow.pierceLeft === 98, '破城者命中后仍保留穿透飞行');

    // 雷霆连弩装填间隔 -40%
    hUniq.atk = -1;
    hUniq.equip.weapon = { ...rollItem(5, 'common', 'weapon', 'heavy_xbow'), rarity: 'legendary', legendaryPower: 'rapid_xbow' };
    recalcHeroStats(hUniq, true);
    assert.ok(triggerHeroAttack(0, 5));
    assert.ok(Math.abs(hUniq.atkDur - 0.75 * 0.60) < 0.02);
  });
});

test('V1.3 D10/A1+A2 camp quick-prep: sellAllJunkInStash, restoreLastLoadout & 10-slot/license UI', () => {
  const prevDocument = globalThis.document;
  const prevUi = { W: U.W, H: U.H, hits: U._hits.slice(), invOpen: U.invOpen, forgeOpen: U.forgeOpen, campTab: U.campTab, campSel: U.campSel, campFilter: U.campFilter };
  const makeMockCtx = () => {
    const textCalls = [];
    const grad = { addColorStop() {} };
    const ctx = {
      font: '', textAlign: 'left', textBaseline: 'alphabetic',
      fillStyle: '#fff', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', globalAlpha: 1,
      imageSmoothingEnabled: true,
      save() {}, restore() {}, beginPath() {}, clip() {}, fill() {}, stroke() {},
      setLineDash() {}, fillRect() {}, strokeRect() {}, drawImage() {},
      moveTo() {}, lineTo() {},
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      measureText(s) { return { width: String(s || '').length * 8 }; },
      createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData() {}, arc() {},
      fillText(str, x, y) { if (ctx.fillStyle !== '#050407') textCalls.push({ str: String(str), x, y }); },
    };
    return { ctx, textCalls };
  };
  globalThis.document = { createElement() { const m = makeMockCtx(); return { width: 0, height: 0, getContext() { return m.ctx; } }; } };

  try {
    withCleanRaidState(() => {
      G.scene = 'camp';
      G.phase = 'play';
      Object.assign(CAMP, newCampState());
      ensureStarterKit();
      const h = makeTestHero(0, 0);
      G.hero = h;
      CAMP.equip.gloves = rollItem(2, 'magic', 'gloves');
      CAMP.equip.ring = rollItem(2, 'rare', 'ring');
      CAMP.equip.weapon2 = rollItem(2, 'common', 'weapon', 'shortbow');
      syncHeroFromCamp(h, true);

      // sellAllJunkInStash 仅卖普通杂物，绝对保留钥匙与首领核心
      const key = rollJunk(RIFT_KEY.id, 0);
      const core = rollBossCore();
      const ruby = rollJunk('ruby', 2);
      const goblet = rollJunk('silver_goblet', 2);
      CAMP.stash.push(key, core, ruby, goblet);
      const beforeGold = CAMP.gold;
      const sold = sellAllJunkInStash();
      assert.equal(sold.count, 2);
      assert.equal(sold.gold, salvageValue(ruby) + salvageValue(goblet));
      assert.equal(CAMP.gold, beforeGold + sold.gold);
      assert.ok(CAMP.stash.includes(key) && CAMP.stash.includes(core), '一键卖杂物不得卖掉裂隙钥匙或首领核心');

      // departRaid 记录 lastLoadout；脱光后 restoreLastLoadout 复原并报告缺失件
      const savedRing = CAMP.equip.ring;
      departRaid();
      G.scene = 'camp';
      G.phase = 'play';
      G.hero = h;
      syncHeroFromCamp(h, true);
      const savedGloves = CAMP.equip.gloves;
      const savedW2 = CAMP.equip.weapon2;
      CAMP.stash.push(savedGloves, savedW2);
      CAMP.equip.gloves = null;
      CAMP.equip.weapon2 = null;
      CAMP.equip.ring = null; // 故意不放回仓库，模拟损毁/卖出
      const res = restoreLastLoadout();
      assert.equal(res.restored, 2);
      assert.equal(res.missing.length, 1);
      assert.equal(res.missing[0].name, savedRing.name);
      assert.equal(CAMP.equip.gloves, savedGloves);
      assert.equal(CAMP.equip.weapon2, savedW2);

      // 10 槽 UI 渲染验证（1280×720 与 667×375）：背包、铁砧、营地仓库与许可页
      for (const [w, ht] of [[1280, 720], [667, 375]]) {
        U.W = w; U.H = ht;
        U.invOpen = true; U.forgeOpen = false; U.campTab = null; U._hits.length = 0;
        const invMock = makeMockCtx();
        drawInventoryModal(invMock.ctx);
        const eqText = invMock.textCalls.map(t => t.str).join('');
        assert.ok(eqText.includes('戒指') && eqText.includes('副武器') && eqText.includes('手套'), `${w}x${ht} 背包应渲染全部 10 个装备槽位`);

        U.invOpen = false; U.forgeOpen = true; U._hits.length = 0;
        const forgeMock = makeMockCtx();
        drawForgeModal(forgeMock.ctx);
        const forgeText = forgeMock.textCalls.map(t => t.str).join('');
        assert.ok(forgeText.includes('10部位') && forgeText.includes('副武器') && forgeText.includes('戒指'), `${w}x${ht} 铁砧应支持全部 10 部位强化`);

        U.forgeOpen = false; U.campTab = 'stash'; U._hits.length = 0;
        const campMock = makeMockCtx();
        drawCampPanel(campMock.ctx);
        const campText = campMock.textCalls.map(t => t.str).join('');
        assert.ok(campText.includes('一键复原') && campText.includes('卖杂物') && campText.includes('许可'), `${w}x${ht} 仓库应渲染一键复原/卖杂物/许可页签`);

        U.campTab = 'license'; U._hits.length = 0;
        const licMock = makeMockCtx();
        drawCampPanel(licMock.ctx);
        const licText = licMock.textCalls.map(t => t.str).join('');
        assert.ok(licText.includes('SRD 5.1') && licText.includes('CC-BY') && licText.includes('ORC'), `${w}x${ht} 许可页应展示 CC-BY / SRD / ORC 归属信息`);
      }
    });
  } finally {
    globalThis.document = prevDocument;
    U.W = prevUi.W; U.H = prevUi.H; U._hits = prevUi.hits;
    U.invOpen = prevUi.invOpen; U.forgeOpen = prevUi.forgeOpen;
    U.campTab = prevUi.campTab; U.campSel = prevUi.campSel; U.campFilter = prevUi.campFilter;
  }
});

test('V1.3 mobile rift menu, modal blocking, long-press drag & responsive UI', () => {
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;
  const prevExtraG = { portal: G.portal, result: G.result, paused: G.paused };
  const prevUi = {
    W: U.W, H: U.H, mx: U.mx, my: U.my, inside: U.inside,
    hits: U._hits.slice(), _isTouch: U._isTouch, lmbDown: U.lmbDown,
    invOpen: U.invOpen, invTab: U.invTab, invSel: U.invSel, invMove: U.invMove, invConfirm: U.invConfirm,
    forgeOpen: U.forgeOpen, worldMapOpen: U.worldMapOpen, campTab: U.campTab, campSel: U.campSel,
    campConfirm: U.campConfirm, campMissingSlots: U.campMissingSlots, licenseScroll: U.licenseScroll,
    riftSel: U.riftSel, itemMenu: U.itemMenu, _scrollArea: U._scrollArea, _listScroll: U._listScroll,
    _bagGrid: U._bagGrid,
  };

  const makeMockCtx = () => {
    const arcCalls = [];
    const textCalls = [];
    const grad = { addColorStop() {} };
    const ctx = {
      font: '', textAlign: 'left', textBaseline: 'alphabetic',
      fillStyle: '#fff', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', globalAlpha: 1,
      imageSmoothingEnabled: true,
      save() {}, restore() {}, beginPath() {}, clip() {}, fill() {}, stroke() {},
      setLineDash() {}, fillRect() {}, strokeRect() {}, drawImage() {},
      moveTo() {}, lineTo() {},
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      measureText(s) { return { width: String(s || '').length * 8 }; },
      createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData() {},
      arc(cx, cy, r, start, end) { arcCalls.push({ cx, cy, r, start, end }); },
      fillText(str, x, y) { if (ctx.fillStyle !== '#050407') textCalls.push({ str: String(str), x, y }); },
    };
    return { ctx, arcCalls, textCalls };
  };

  globalThis.document = {
    createElement() { const m = makeMockCtx(); return { width: 0, height: 0, getContext() { return m.ctx; } }; },
    addEventListener() {},
  };

  try {
    withCleanRaidState(() => {
      const h = makeTestHero(0, 0);
      G.hero = h;
      G.paused = false;

      // 1. 中道钥匙裂隙 & 出发门：右上角 X 关闭、底部按钮关闭、背景遮罩关闭与面板内部吸收防穿透
      for (const mode of ['raid', 'camp']) {
        U.W = 667; U.H = 375; U._isTouch = true;
        G.scene = mode;
        G.phase = 'play';
        G.exits = [{ x: 0, y: 0, z: 36, kind: 'key', need: 'key', name: '中道钥匙裂隙', alive: true }];
        G.portal = { x: 0, y: 0, z: 98.5 };
        h.bag = [];
        U.riftSel = mode === 'camp' ? { kind: 'portal' } : { kind: 'exit', idx: 0 };

        const runRiftDraw = () => {
          U._hits.length = 0;
          let sentinelTapped = false;
          addHit(0, 0, U.W, U.H, () => { sentinelTapped = true; }, { title: '底层按钮', body: '不应泄漏' });
          const mock = makeMockCtx();
          drawRiftMenu(mock.ctx);
          return { mock, wasLeaked: () => sentinelTapped };
        };

        // 1a. 右上角 X 按钮（opts.close === true, pad >= 6）
        let { mock, wasLeaked } = runRiftDraw();
        const closeHit = U._hits.find(hit => hit.opts && hit.opts.close === true);
        assert.ok(closeHit && closeHit.opts.pad >= 6, `${mode} 裂隙菜单右上角应有带触控扩展的关闭按钮`);
        const hitX = findHitAt(closeHit.x + closeHit.w + 4, closeHit.y + 4, true);
        assert.equal(hitX, closeHit);
        hitX.fn(0);
        assert.equal(U.riftSel, null, `${mode} 点击右上角 X 应关闭裂隙菜单`);
        assert.equal(wasLeaked(), false);

        // 1b. 底部可点击关闭按钮（取代旧的不可点纯文本）
        U.riftSel = mode === 'camp' ? { kind: 'portal' } : { kind: 'exit', idx: 0 };
        ({ mock, wasLeaked } = runRiftDraw());
        const botLabel = mode === 'camp' ? '暂不出发' : '关闭 / 离开';
        const botTxt = mock.textCalls.find(t => t.str === botLabel);
        assert.ok(botTxt, `${mode} 裂隙菜单底部应渲染可点击关闭按钮文字 ${botLabel}`);
        const botHit = findHitAt(botTxt.x, botTxt.y, true);
        assert.ok(botHit);
        botHit.fn(0);
        assert.equal(U.riftSel, null, `${mode} 点击底部关闭按钮应关闭裂隙菜单`);
        assert.equal(wasLeaked(), false);

        // 1c. 面板内部空白区域吸收点击（不关闭也不穿透到底层）
        U.riftSel = mode === 'camp' ? { kind: 'portal' } : { kind: 'exit', idx: 0 };
        ({ wasLeaked } = runRiftDraw());
        const interiorHit = findHitAt(U.W * 0.5, U.H * 0.5 - 105, true);
        assert.ok(interiorHit);
        interiorHit.fn(0);
        assert.ok(U.riftSel !== null, `${mode} 点击面板内部空白不应关闭菜单`);
        assert.equal(wasLeaked(), false);

        // 1d. 点击半透明遮罩关闭，且不穿透到底层哨兵热区
        const backdropHit = findHitAt(5, 5, true);
        assert.ok(backdropHit);
        backdropHit.fn(0);
        assert.equal(U.riftSel, null, `${mode} 点击遮罩背景应关闭裂隙菜单`);
        assert.equal(wasLeaked(), false, `${mode} 遮罩关闭不应穿透到底层 HUD`);
      }

      // 2. 其余模态窗遮罩防穿透 + 悬浮提示隔离 + 暂停右上角按钮
      G.scene = 'camp';
      G.phase = 'play';
      const checkModalBackdrop = (setupFn, drawFn, expectedClosedCheck, dismissible = true) => {
        setupFn();
        U._hits.length = 0;
        let sentinel = false;
        addHit(0, 0, U.W, U.H, () => { sentinel = true; }, { title: '底层提示', body: '不应该出现' });
        const mock = makeMockCtx();
        drawFn(mock.ctx);
        // 桌面悬停时不透出底层 tip
        U.inside = true; U._isTouch = false; U.mx = 10; U.my = 10;
        const tipMock = makeMockCtx();
        drawHoverTooltip(tipMock.ctx);
        assert.equal(tipMock.textCalls.some(t => t.str.includes('底层提示')), false, '模态窗打开时不应透出底层 HUD 提示');
        const cornerHit = findHitAt(5, 5, true);
        assert.ok(cornerHit, '模态窗应注册全屏遮罩命中区');
        cornerHit.fn(0);
        assert.equal(sentinel, false, '点击模态窗遮罩不得穿透到底层');
        assert.equal(expectedClosedCheck(), dismissible);
        closeAllModals();
        G.paused = false;
        h.skillChoice = null;
        G.phase = 'play';
        G.scene = 'raid';
      };

      U.W = 800; U.H = 480;
      checkModalBackdrop(() => { G.scene = 'camp'; U.campTab = 'stash'; }, drawCampPanel, () => U.campTab === null, true);
      checkModalBackdrop(() => { G.scene = 'camp'; U.forgeOpen = true; }, drawForgeModal, () => U.forgeOpen === false, true);
      checkModalBackdrop(() => { G.scene = 'raid'; U.invOpen = true; }, drawInventoryModal, () => U.invOpen === false, true);
      checkModalBackdrop(() => { G.scene = 'raid'; G.paused = true; }, drawPauseModal, () => G.paused === false, true);
      checkModalBackdrop(
        () => { h.skillChoice = { cards: [{ id: 'whirlwind', nextRank: 1 }, { id: 'leap', nextRank: 1 }, { id: 'fireball', nextRank: 1 }], selectedIdx: -1 }; },
        drawSkillAltarModal,
        () => h.skillChoice !== null,
        true,
      );
      checkModalBackdrop(
        () => { G.scene = 'result'; G.phase = 'over'; G.result = { kind: 'extract', floor: 1, time: 60, kills: 5, lvl: 1, raidValue: 100, gold: 20, xpGain: 30, kept: [], bounties: [] }; },
        drawRaidResult,
        () => G.scene === 'result',
        true,
      );
      checkModalBackdrop(() => { G.phase = 'defeat'; }, drawDefeatModal, () => G.phase === 'defeat', true);

      // 暂停态右上角按钮在无上层模态窗时保留，打开 campTab / riftSel 时暂停界面让位
      G.paused = true; G.phase = 'play';
      U._hits.length = 0;
      drawPauseModal(makeMockCtx().ctx);
      const topPauseHit = U._hits.find(hit => hit.tip && hit.tip.title && hit.tip.title.includes('继续'));
      assert.ok(topPauseHit, '暂停窗打开时右上角继续按钮仍应可点击');
      U.riftSel = { kind: 'portal' };
      const hiddenPauseMock = makeMockCtx();
      U._hits.length = 0;
      drawPauseModal(hiddenPauseMock.ctx);
      assert.equal(hiddenPauseMock.textCalls.length, 0, '裂隙菜单打开时暂停窗应自动隐藏让位');
      U.riftSel = null; G.paused = false;

      // 3. 背包移除「移动」按钮，改为长按拖动 + 桌面无 lmbDown 拖拽 + 滑动取消
      G.scene = 'raid';
      U.W = 667; U.H = 375; U._isTouch = true;
      h.bag = [];
      const blade = rollItem(0, 'rare', 'weapon', 'blade'); // 1x3
      const gem = rollJunk('gem'); // 1x1
      placeItemInBag(h.bag, blade, { gx: 0, gy: 0, rot: false, prepend: false });
      placeItemInBag(h.bag, gem, { gx: 2, gy: 0, rot: false, prepend: false });
      U.invOpen = true; U.invTab = 'gear'; U.invSel = null; U.invMove = null;
      U.invConfirm = { action: 'drop', bagIdx: 0, uid: blade.uid };

      U._hits.length = 0;
      const invNoMoveMock = makeMockCtx();
      drawInventoryModal(invNoMoveMock.ctx);
      assert.equal(invNoMoveMock.textCalls.some(t => t.str === '移动' || t.str === '放置中'), false, '工具栏不应再存在移动/放置中按钮');

      // 3a. 触屏长按：0.10s 未满仅画蓄力圆弧，满 0.28s 激活拖拽并清确认态
      const bladeHit = U._hits.find(hit => hit.opts && hit.opts.gridItem === blade.uid);
      assert.ok(bladeHit);
      const touchX = bladeHit.x + bladeHit.w * 0.5, touchY = bladeHit.y + bladeHit.h * 0.5;
      bladeHit.fn(0, touchX, touchY, 7);
      assert.ok(U.invMove && U.invMove.touchId === 7 && U.invMove.dragging === false);

      assert.equal(updateInvLongPress(0.10), false);
      assert.equal(U.invMove.dragging, false);
      const holdMock = makeMockCtx();
      U._hits.length = 0;
      drawInventoryModal(holdMock.ctx);
      assert.ok(holdMock.arcCalls.some(a => Math.abs(a.cx - touchX) < 1 && Math.abs(a.cy - touchY) < 1 && a.end > a.start), '长按蓄力阶段应绘制进度圆弧');

      assert.equal(updateInvLongPress(INV_LONG_PRESS_T), true);
      assert.equal(U.invMove.dragging, true);
      assert.equal(U.invConfirm, null, '长按激活拖拽应清除待确认态');

      // 拖拽期间支持旋转，松手落入空位 + 1对1互换 + 原格静默取消 + 越界静默取消
      assert.equal(rotateActiveInvItem(), true, '拖拽期间应支持旋转物品');
      const { gx, gy, cell, gap } = U._bagGrid;
      const step = cell + gap;
      const targetEmptyX = gx + 3 * step + cell * 0.5;
      const targetEmptyY = gy + 2 * step + cell * 0.5;
      assert.equal(commitInvMoveAt(targetEmptyX, targetEmptyY), true, '拖拽落入空位应移动成功');
      assert.equal(blade.rot, true);
      assert.equal(U.invMove, null);

      // 与 gem 1对1 互换
      U._hits.length = 0;
      drawInventoryModal(makeMockCtx().ctx);
      const gemHit = U._hits.find(hit => hit.opts && hit.opts.gridItem === gem.uid);
      gemHit.fn(0, gemHit.x + 4, gemHit.y + 4, 9);
      updateInvLongPress(INV_LONG_PRESS_T + 0.05);
      const bladeCenterX = gx + blade.gx * step + cell * 0.5;
      const bladeCenterY = gy + blade.gy * step + cell * 0.5;
      assert.equal(commitInvMoveAt(bladeCenterX, bladeCenterY), true, '拖拽到单一物品上应触发 1 对 1 互换');
      assert.equal(U.invMove, null);

      // 拖回原格静默取消
      U.invMove = { uid: gem.uid, idx: h.bag.indexOf(gem), rot: !!gem.rot, dragging: true, holdT: 0.3, touchId: 9, startX: 0, startY: 0, curX: 0, curY: 0 };
      assert.equal(commitInvMoveAt(gx + gem.gx * step + cell * 0.5, gy + gem.gy * step + cell * 0.5), false);
      assert.equal(U.invMove, null);

      // 拖出网格外静默取消（不弹错误提示）
      clearFloaters();
      U.invMove = { uid: gem.uid, idx: h.bag.indexOf(gem), rot: !!gem.rot, dragging: true, holdT: 0.3, touchId: 9, startX: 0, startY: 0, curX: 0, curY: 0 };
      assert.equal(commitInvMoveAt(5, 5), false);
      assert.equal(U.invMove, null);
      assert.equal(G.floaters.length, 0);

      // 3b. 通过 input.js 事件验证：长按前滑动超阈值取消、鼠标在 isTouchHud() 为真且 lmbDown=false 时可正常拖动
      const winListeners = {};
      globalThis.window = {
        addEventListener(ev, fn) { (winListeners[ev] = winListeners[ev] || []).push(fn); },
      };
      initInput();
      const emitWin = (ev, payload) => { for (const fn of (winListeners[ev] || [])) fn(payload); };

      U._hits.length = 0;
      drawInventoryModal(makeMockCtx().ctx);
      const curGemHit = U._hits.find(hit => hit.opts && hit.opts.gridItem === gem.uid);
      const startGx = curGemHit.x + curGemHit.w * 0.5, startGy = curGemHit.y + curGemHit.h * 0.5;
      emitWin('touchstart', {
        changedTouches: [{ identifier: 21, clientX: startGx, clientY: startGy }],
        preventDefault() {},
      });
      assert.ok(U.invMove && U.invMove.touchId === 21);
      emitWin('touchmove', {
        changedTouches: [{ identifier: 21, clientX: startGx + INV_TOUCH_CANCEL_PX + 6, clientY: startGy }],
        preventDefault() {},
      });
      assert.equal(U.invMove, null, '长按生效前大幅滑动应取消挂起的长按拖拽');

      // 鼠标拖拽（即使 _isTouch=true 且 lmbDown=false，也不被吞）
      U._isTouch = true; U.lmbDown = false;
      emitWin('mousedown', { button: 0, clientX: startGx, clientY: startGy });
      assert.ok(U.invMove && U.invMove.touchId === null && U.lmbDown === false);
      emitWin('mousemove', { buttons: 1, clientX: startGx + 18, clientY: startGy });
      assert.equal(U.invMove.dragging, true, '鼠标移动超过阈值应激活拖拽（不依赖 U.lmbDown）');
      const emptyDropX = gx + 5 * step + cell * 0.5, emptyDropY = gy + 3 * step + cell * 0.5;
      emitWin('mousemove', { buttons: 1, clientX: emptyDropX, clientY: emptyDropY });
      emitWin('mouseup', { button: 0, clientX: emptyDropX, clientY: emptyDropY });
      assert.equal(U.invMove, null);
      assert.equal(gem.gx, 5);
      assert.equal(gem.gy, 3);

      // 4. 局内背包二次确认条不与「存入保险箱」重叠，且 safeTake 后选中跟随、validateInvState 处理空位
      U.invSel = { kind: 'bag', idx: h.bag.indexOf(blade), uid: blade.uid };
      U.invConfirm = { action: 'drop', bagIdx: h.bag.indexOf(blade), uid: blade.uid };
      U._hits.length = 0;
      drawInventoryModal(makeMockCtx().ctx);
      const cancelHit = U._hits.find(hit => hit.opts && hit.opts.cancelConfirm);
      const safeBtnHit = U._hits.find(hit => hit.opts && hit.opts.action === 'safe');
      assert.ok(cancelHit && safeBtnHit);
      assert.ok(cancelHit.y + cancelHit.h <= safeBtnHit.y, '二次确认取消区必须严格位于存入保险箱按钮上方');

      h.safe = [gem, null];
      h.bag = [blade];
      U.invSel = { kind: 'safe', idx: 0, uid: gem.uid };
      U._hits.length = 0;
      drawInventoryModal(makeMockCtx().ctx);
      const takeHit = U._hits.find(hit => hit.opts && hit.opts.action === 'take');
      assert.ok(takeHit);
      takeHit.fn(0);
      assert.equal(U.invSel.kind, 'bag', 'safeTake 后选中应切换到背包中的该物品');
      assert.equal(U.invSel.uid, gem.uid);
      U.invSel = { kind: 'safe', idx: 0, uid: gem.uid };
      validateInvState(h);
      assert.notEqual(U.invSel.kind, 'safe', '保险箱该槽为空时 validateInvState 应重置选中');

      // 5. 窄屏营地升级 2 列按钮 >= 22px、悬赏进度不越界、仓库/许可填充 _scrollArea
      G.scene = 'camp';
      CAMP.gold = 5000;
      ensureBounties();
      for (const [w, ht] of [[568, 320], [667, 375]]) {
        U.W = w; U.H = ht; U._isTouch = true;
        U.campTab = 'upgrade'; U._hits.length = 0;
        const upgMock = makeMockCtx();
        drawCampPanel(upgMock.ctx);
        const upgHits = U._hits.filter(hit => hit.h >= 20 && hit.x > 14 && hit.y > 40 && hit.w < 150);
        assert.equal(upgHits.length, 8, `${w}x${ht} 应渲染 8 个升级按钮`);
        assert.ok(upgHits.every(hit => hit.h >= 22), `${w}x${ht} 升级按钮高度必须 >= 22px`);

        U.campTab = 'bounty'; U._hits.length = 0;
        const bntMock = makeMockCtx();
        drawCampPanel(bntMock.ctx);
        const progTexts = bntMock.textCalls.filter(t => t.str.includes(' / '));
        assert.ok(progTexts.length > 0 && progTexts.every(t => t.y < ht - 44), `${w}x${ht} 悬赏进度文字不应溢出到底部提示区`);

        CAMP.stash = Array.from({ length: 20 }, () => rollJunk('ore'));
        U.campTab = 'stash'; U._hits.length = 0; U._scrollArea = null;
        drawCampPanel(makeMockCtx().ctx);
        assert.ok(U._scrollArea && U._scrollArea.kind === 'stash' && U._scrollArea.max > 0, `${w}x${ht} 仓库溢出应设置 _scrollArea`);

        U.campTab = 'license'; U._hits.length = 0; U._scrollArea = null;
        drawCampPanel(makeMockCtx().ctx);
        assert.ok(U._scrollArea && U._scrollArea.kind === 'license' && U._scrollArea.max > 0, `${w}x${ht} 许可页溢出应设置 _scrollArea`);
      }

      // 6. 移动端右球显示实时耐力（非写死 mana）且药水角标计入背包药水
      G.scene = 'raid';
      closeAllModals();
      U.W = 667; U.H = 375; U._isTouch = true;
      h.mana = 100; h.maxMana = 100;
      h.stamina = 42; h.maxStamina = 100;
      h.potions = 0;
      h.bag = [rollConsumable('potion', 3)];
      U._hits.length = 0;
      const mobMock = makeMockCtx();
      const pxSeen = [];
      const origPxText = PX.text;
      PX.text = (c, str, ...rest) => {
        pxSeen.push(String(str));
        return origPxText(c, str, ...rest);
      };
      try {
        drawMobileConsole(mobMock.ctx);
      } finally {
        PX.text = origPxText;
      }
      assert.ok(pxSeen.includes('42/100'), '移动端右球应显示实时耐力 42/100');
      assert.ok(pxSeen.includes('STAM'), '右球标签应为 STAM');
      assert.equal(pxSeen.includes('MANA'), false);
      assert.ok(pxSeen.includes('x3'), '移动端药水角标应读取背包中的治疗药水数量');

      // 7. closeAllModals() 与 UI proxy setter 直写 U.*
      UI.invMove = { uid: 1 };
      UI.campConfirm = 'sellJunk';
      UI.campMissingSlots = [{ slot: 'ring' }];
      UI.licenseScroll = 4;
      assert.deepEqual(U.invMove, { uid: 1 });
      assert.equal(U.campConfirm, 'sellJunk');
      assert.equal(U.campMissingSlots.length, 1);
      assert.equal(U.licenseScroll, 4);
      U.invOpen = true; U.forgeOpen = true; U.worldMapOpen = true; U.campTab = 'stash'; U.riftSel = { kind: 'portal' }; U.itemMenu = { where: 'bag' };
      assert.equal(hasOpenModal(), true);
      closeAllModals();
      assert.equal(hasOpenModal(), false);
      assert.equal(U.invMove, null);
      assert.equal(U.campConfirm, null);
      assert.equal(U.campMissingSlots, null);
      assert.equal(U.licenseScroll, 0);
      assert.equal(U._listScroll, null);
    });
  } finally {
    globalThis.document = prevDocument;
    globalThis.window = prevWindow;
    G.portal = prevExtraG.portal;
    G.result = prevExtraG.result;
    G.paused = prevExtraG.paused;
    Object.assign(U, {
      W: prevUi.W, H: prevUi.H, mx: prevUi.mx, my: prevUi.my, inside: prevUi.inside,
      _hits: prevUi.hits, _isTouch: prevUi._isTouch, lmbDown: prevUi.lmbDown,
      invOpen: prevUi.invOpen, invTab: prevUi.invTab, invSel: prevUi.invSel,
      invMove: prevUi.invMove, invConfirm: prevUi.invConfirm,
      forgeOpen: prevUi.forgeOpen, worldMapOpen: prevUi.worldMapOpen,
      campTab: prevUi.campTab, campSel: prevUi.campSel,
      campConfirm: prevUi.campConfirm, campMissingSlots: prevUi.campMissingSlots,
      licenseScroll: prevUi.licenseScroll, riftSel: prevUi.riftSel, itemMenu: prevUi.itemMenu,
      _scrollArea: prevUi._scrollArea, _listScroll: prevUi._listScroll, _bagGrid: prevUi._bagGrid,
    });
  }
});

test('V1.3 fun overhaul: combat juice, 3-hit combo, perfect dodge, lockpick sweet-spot, stealth UI & bugfixes', () => {
  const prevDocument = globalThis.document;
  const prevCam = R.cam;
  const prevExtraG = {
    hitstop: G.hitstop, streak: G.streak, streakT: G.streakT,
    portal: G.portal, result: G.result, floorSlain: G.floorSlain,
  };
  const prevZoomPulse = CAM.zoomPulse;
  const prevUi = {
    W: U.W, H: U.H, hits: U._hits.slice(), _isTouch: U._isTouch,
    forgeOpen: U.forgeOpen, riftSel: U.riftSel, campTab: U.campTab,
    _soundCues: U._soundCues.slice(), _resultRef: U._resultRef, _resultAnimT: U._resultAnimT,
    _lastLootVal: U._lastLootVal, _visLootVal: U._visLootVal, _lootFlash: U._lootFlash,
  };

  const makeMockCtx = () => {
    const arcCalls = [];
    const textCalls = [];
    const grad = { addColorStop() {} };
    const ctx = {
      font: '', textAlign: 'left', textBaseline: 'alphabetic',
      fillStyle: '#fff', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', globalAlpha: 1,
      imageSmoothingEnabled: true,
      save() {}, restore() {}, beginPath() {}, closePath() {}, clip() {}, fill() {}, stroke() {},
      setLineDash() {}, fillRect() {}, strokeRect() {}, drawImage() {},
      moveTo() {}, lineTo() {},
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      measureText(s) { return { width: String(s || '').length * 8 }; },
      createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData() {},
      arc(cx, cy, r, start, end) { arcCalls.push({ cx, cy, r, start, end }); },
      fillText(str, x, y) { if (ctx.fillStyle !== '#050407') textCalls.push({ str: String(str), x, y }); },
    };
    return { ctx, arcCalls, textCalls };
  };

  globalThis.document = {
    createElement() { const m = makeMockCtx(); return { width: 0, height: 0, getContext() { return m.ctx; } }; },
  };

  const sfxSeen = [];
  const noiseSeen = [];
  const bannersSeen = [];
  const lootFlashSeen = [];

  try {
    withCleanRaidState(() => {
      BUS.clear();
      BUS.on('sfx', e => { if (e) sfxSeen.push(e.name); });
      BUS.on('noise', e => { if (e) noiseSeen.push(e); });
      BUS.on('ui:banner', e => { if (e) bannersSeen.push(e.title); });
      BUS.on('ui:lootFlash', e => { if (e) lootFlashSeen.push(e); });

      // 1. 全 10 个新程序化 SFX 注册
      for (const name of [
        'legendaryDrop', 'setDrop', 'shieldBreak', 'shieldBlock',
        'perfectDodge', 'backstab', 'lockClick', 'heartbeat', 'extractTick', 'extractDone',
      ]) {
        assert.equal(AU.has(name), true, `AU 应注册新音效 ${name}`);
      }

      const makeMockBoard = (zone = 'green') => ({
        zoneAt: () => zone,
        heightAt: () => 0,
        dRoadAt: () => 99,
        colliders: { circles: [], capsules: [] },
        forEachColliderNear() {},
      });

      // 2. 三段连击循环与 16 耐力守恒 + 第三段加强
      G.B = makeMockBoard('green');
      const h = makeTestHero(0, 0);
      G.hero = h;
      h.stamina = 100;
      assert.equal(triggerHeroAttack(0, 4, true, { charged: false }), true);
      assert.equal(h.combo, 1);
      assert.equal(h.stamina, 84);
      h.atk = -1;

      assert.equal(triggerHeroAttack(0, 4, true, { charged: false }), true);
      assert.equal(h.combo, 2);
      assert.equal(h.stamina, 68);
      h.atk = -1;

      assert.equal(triggerHeroAttack(0, 4, true, { charged: false }), true);
      assert.equal(h.combo, 3);
      assert.equal(h.stamina, 52);
      h.atk = -1;

      assert.equal(triggerHeroAttack(0, 4, true, { charged: false }), true);
      assert.equal(h.combo, 1);
      assert.equal(h.stamina, 36);
      h.atk = -1;

      // 超时 / 重击重置回第 1 段
      h.stamina = 100;
      h.combo = 2; h.comboReset = 0;
      triggerHeroAttack(0, 4, true, { charged: false });
      assert.equal(h.combo, 1);
      h.atk = -1; h.combo = 2; h.comboReset = 1.0; h.stamina = 100;
      triggerHeroAttack(0, 4, true, { charged: true });
      assert.equal(h.combo, 1);
      assert.equal(h.comboReset, 0);
      h.atk = -1; h.atkCharged = false;

      // 第 3 段终结斩伤害加成（1.25x，正面攻击不触发背刺）
      const mFin = makeDummyMon({ x: 0, z: 1.8, hp: 500, maxHp: 500, yaw: PI });
      G.mons = [mFin];
      h.stats.dmg = 100; h.stats.crit = 0; h.yaw = 0;
      h.atk = 0.43; h.struck = false; h.atkDur = 1.0; h.atkCharged = false; h.combo = 3;
      updateHero(0.02, { aimX: 0, aimZ: 2 });
      assert.equal(h.struck, true);
      assert.ok(500 - mFin.hp >= 117 && 500 - mFin.hp <= 133, `第 3 段应触发纯正 1.25x 伤害加成，实造成 ${500 - mFin.hp}`);
      h.atk = -1;

      // 3. 极限闪避：回耐 +20、反击加成、顿帧与镜头脉冲、冷却防连触
      sfxSeen.length = 0; clearFloaters();
      h.dodgeT = 0.2; h.invuln = 0.3; h.perfectDodgeCd = 0;
      h.stamina = 40; h.staminaExhausted = true; h.buffs.counter = 0;
      G.hitstop = 0; CAM.zoomPulse = 0;
      hitHero(25, 0, -1);
      assert.equal(h.stamina, 60);
      assert.equal(h.staminaExhausted, false);
      assert.ok(h.buffs.counter > 0);
      assert.ok(G.hitstop > 0);
      assert.ok(CAM.zoomPulse > 0);
      assert.ok(sfxSeen.includes('perfectDodge'));
      assert.ok(G.floaters.some(f => f.text.includes('极限闪避')));
      hitHero(25, 0, -1);
      assert.equal(h.stamina, 60, 'perfectDodgeCd 内不应重复触发回耐');

      // 反击同区加算（1 + 0.35 = 1.35x）
      const mCnt = makeDummyMon({ x: 0, z: 2.0, hp: 500, maxHp: 500, yaw: PI });
      G.mons = [mCnt];
      clearFloaters();
      h.dodgeT = 0; h.invuln = 0; h.buffs.counter = 2.0;
      const cntDealt = hitArpgMonster(mCnt, 100, 'sword', 0, 1, 0, { fromX: 0, fromZ: 0 });
      assert.ok(cntDealt >= 126 && cntDealt <= 144, `反击应同区加算 1.35x，实得 ${cntDealt}`);
      assert.equal(h.buffs.counter, 0);
      assert.ok(G.floaters.some(f => f.text === '反击!'));

      // 4. 盾牌格挡 & 破盾顿帧反馈 + 视觉连杀播报
      const mGuard = makeDummyMon({ x: 0, z: 2.0, hp: 600, maxHp: 600, yaw: PI, role: 'guardian' });
      G.mons = [mGuard];
      sfxSeen.length = 0; clearFloaters(); G.hitstop = 0;
      hitArpgMonster(mGuard, 100, 'sword', 0, 1, 0, { fromX: 0, fromZ: 0 });
      assert.ok(sfxSeen.includes('shieldBlock'));
      assert.ok(G.floaters.some(f => f.text === '格挡!'));

      sfxSeen.length = 0; clearFloaters(); G.hitstop = 0;
      hitArpgMonster(mGuard, 100, 'sword', 0, 1, 0, { fromX: 0, fromZ: 0, heavy: true });
      assert.ok(sfxSeen.includes('shieldBreak'));
      assert.ok(G.hitstop >= 0.05);
      assert.ok(mGuard.shieldBreakT > 0);
      assert.ok(G.floaters.some(f => f.text === '破盾!'));

      clearFloaters();
      G.streak = 0; G.streakT = 0;
      const k1 = makeDummyMon({ x: 1, z: 1, hp: 10, maxHp: 50, yaw: 0, def: { name: '试', xp: 5, gold: 5, death: 'wisp', armorType: 'light', armor: 0, boss: false } });
      const k2 = makeDummyMon({ x: 2, z: 1, hp: 10, maxHp: 50, yaw: 0, def: { name: '试', xp: 5, gold: 5, death: 'wisp', armorType: 'light', armor: 0, boss: false } });
      G.mons = [k1, k2];
      const dmgBefore = h.stats.dmg;
      hitArpgMonster(k1, 50, 'sword', 0, 1, 0, { fromX: 0, fromZ: 0 });
      hitArpgMonster(k2, 50, 'sword', 0, 1, 0, { fromX: 0, fromZ: 0 });
      assert.equal(G.streak, 2);
      assert.equal(h.stats.dmg, dmgBefore, '连杀播报不能增加战斗属性');
      assert.ok(G.floaters.some(f => f.text === '双杀!'));

      // 5. 可选撬锁甜点区
      const relic = { kind: 'relic', x: 1, y: 0, z: 1, opened: false };
      assert.equal(beginOpenContainer(relic), true);
      assert.equal(G.channel.sweetSpots.length, 1);
      sfxSeen.length = 0;
      G.channel.t = G.channel.sweetSpots[0].pos * G.channel.dur;
      assert.equal(tryChannelSweetSpot(), 'ok');
      assert.ok(G.channel.t > G.channel.sweetSpots[0].pos * G.channel.dur);
      assert.ok(sfxSeen.includes('lockClick'));
      G.channel = null;

      const safe = { kind: 'safe', x: 2, y: 0, z: 2, opened: false };
      assert.equal(beginOpenContainer(safe), true);
      assert.equal(G.channel.sweetSpots.length, 2);
      noiseSeen.length = 0;
      G.channel.t = 0.14;
      assert.equal(tryChannelSweetSpot(), 'miss');
      assert.equal(G.channel.t, 0);
      assert.ok(noiseSeen.some(n => n.kind === 'lockFail' && n.r === 18));
      G.channel = null;

      // 6. 真实 Bug 修复验证：yellow 区域加 ilvl、bountyLine 补全、Boss 核心特效
      G.B = makeMockBoard('yellow');
      G.level = 0;
      G.loot = [];
      const eliteCp = { x: 3, y: 0, z: 3, role: 'elite', name: '精英', looted: false };
      lootCorpse(eliteCp);
      const gearDrop = (eliteCp.items || []).find(it => it && it.slot !== 'junk' && it.slot !== 'consumable' && it.slot !== 'skillbook');
      assert.ok(gearDrop && gearDrop.ilvl === 2, `腹地(yellow)遗骸装备应吃到 +1 ilvl=2，实得 ${gearDrop?.ilvl}`);

      G.portal = { x: 0, y: 0, z: 0 };
      CAMP.bounties = [
        { id: 'slay', tier: 0, target: 4, pay: 110, prog: 1 },
        { id: 'deep', tier: 0, target: 1, pay: 160, prog: 0 },
        { id: 'backstab', tier: 0, target: 3, pay: 130, prog: 0 },
        { id: 'goldLoot', tier: 0, target: 1, pay: 240, prog: 0 },
      ];
      G.raidLog = { boxes: 0, guardians: 2, backstabs: 2, visitedRed: 1, boss: 0, keyExit: 0, scavengers: 0, pois: 0 };
      h.bag = [rollItem(0, 'legendary', 'weapon')];
      U.W = 800; U.H = 480; U._isTouch = false; U.riftSel = { kind: 'portal' }; U._hits.length = 0;
      const rmMock = makeMockCtx();
      drawRiftMenu(rmMock.ctx);
      const bLine = rmMock.textCalls.find(t => t.str.startsWith('悬赏：'));
      assert.ok(bLine && bLine.str.includes('清剿令 3/4') && bLine.str.includes('深潜令 1/1') && bLine.str.includes('暗影令 2/3') && bLine.str.includes('摸金令 1/1'), `bountyLine 应实时统计 4 类悬赏: ${bLine?.str}`);
      U.riftSel = null;

      sfxSeen.length = 0; bannersSeen.length = 0; lootFlashSeen.length = 0;
      spawnLoot(0, 0, 0, rollBossCore());
      assert.ok(sfxSeen.includes('legendaryDrop'));
      assert.ok(bannersSeen.some(t => t.includes('首领核心')));
      assert.equal(lootFlashSeen[0]?.color, '#ff7043');

      // 7. 营地快捷筹备条（仅营地显示）、潜行视觉 & 撤离滚动结算
      G.scene = 'camp'; G.phase = 'play'; closeAllModals();
      U.W = 1024; U.H = 768; U._isTouch = false; U._hits.length = 0;
      drawTopLeft(makeMockCtx().ctx);
      const campQuick = U._hits.filter(hit => hit.opts && hit.opts.quickPrep);
      assert.equal(campQuick.length, 5, '营地应渲染 5 个快捷筹备按钮');
      campQuick.find(hit => hit.opts.quickPrep === 'forge').fn(0);
      assert.equal(U.forgeOpen, true);
      closeAllModals();

      G.scene = 'raid'; U._hits.length = 0;
      drawTopLeft(makeMockCtx().ctx);
      assert.equal(U._hits.filter(hit => hit.opts && hit.opts.quickPrep).length, 0, '局内不应渲染营地快捷条');

      const cam = new THREE.PerspectiveCamera(45, 1024 / 768, 0.5, 100);
      cam.position.set(10, 12, 10);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();
      R.cam = cam;
      h.x = 0; h.z = -1.5; h.yaw = 0; h.stealth = true;
      const gVis = makeDummyMon({ x: 0, z: 0, yaw: 0, role: 'guardian', hp: 150, maxHp: 200 });
      G.mons = [gVis];
      G.B = makeMockBoard('green');
      resetFog();
      updateFog(h.x, h.z, 12, G.B);
      G.hbars = [{ x: gVis.x, y: 1.5, z: gVis.z, f: 0.75, boss: false, elite: false, aiState: 'idle', alert: 0, heavyArmor: true, shielded: true, shieldBroken: false, name: '骸骨守卫' }];
      beginOpenContainer({ kind: 'coffin', x: 0.2, y: 0, z: -1.4, opened: false });
      G.channel.t = G.channel.sweetSpots[0].pos * G.channel.dur;
      U._soundCues = [];
      pushSoundCue(6, 4, 'alarm', '#ff6b4a', 2.0);
      const woMock = makeMockCtx();
      drawWorldOverlays(woMock.ctx);
      assert.ok(woMock.textCalls.some(t => t.str.includes('背刺')), '背后潜行靠近应显示背刺提示');
      assert.ok(woMock.textCalls.some(t => t.str === '盾') && woMock.textCalls.some(t => t.str === '甲'), '应渲染盾/甲微标');
      assert.ok(woMock.textCalls.some(t => t.str.includes('完美撬锁')), '滑块在甜点区应显示撬锁提示');
      assert.ok(woMock.arcCalls.length >= 2, '声源雷达应画出指向弧');
      G.channel = null;

      G.scene = 'result'; G.phase = 'over';
      G.result = {
        kind: 'extract', floor: 1, time: 90, kills: 5, lvl: 1, xpGain: 120,
        leveled: 0, raidValue: 1000, gold: 200, kept: [], bounties: [], unlockedPerks: [],
      };
      U.W = 800; U.H = 600;
      UI.update(0.25);
      assert.equal(U._resultRef, G.result);
      const resMid = makeMockCtx(); U._hits.length = 0;
      drawRaidResult(resMid.ctx);
      const valMid = resMid.textCalls.find(t => t.str.startsWith('总值 '));
      assert.ok(valMid && !valMid.str.startsWith('总值 1000 '), `结算初期总值应正在滚动而非瞬间 1000: ${valMid?.str}`);
      U._hits[0].fn(0);
      assert.equal(U._resultAnimT, 99);
      const resEnd = makeMockCtx();
      drawRaidResult(resEnd.ctx);
      assert.ok(resEnd.textCalls.some(t => t.str.startsWith('总值 1000 ')), '点击背景跳过后应显示完整总值 1000');
    });
  } finally {
    BUS.clear();
    clearFX();
    clearFloaters();
    resetFog();
    globalThis.document = prevDocument;
    R.cam = prevCam;
    CAM.zoomPulse = prevZoomPulse;
    Object.assign(G, prevExtraG);
    Object.assign(U, {
      W: prevUi.W, H: prevUi.H, _hits: prevUi.hits, _isTouch: prevUi._isTouch,
      forgeOpen: prevUi.forgeOpen, riftSel: prevUi.riftSel, campTab: prevUi.campTab,
      _soundCues: prevUi._soundCues, _resultRef: prevUi._resultRef, _resultAnimT: prevUi._resultAnimT,
      _lastLootVal: prevUi._lastLootVal, _visLootVal: prevUi._visLootVal, _lootFlash: prevUi._lootFlash,
    });
  }
});

test('Playability overhaul: in-raid no-sell, 3-way extraction, collapse AI, combat oils, 4 maps, shop/ranks & UI', () => {
  const prevDocument = globalThis.document;
  const prevCam = R.cam;
  const prevExtraG = {
    portal: G.portal, result: G.result, mapId: G.mapId, anomaly: G.anomaly,
    nextAnomalyT: G.nextAnomalyT, anomalyCount: G.anomalyCount, sealExitActive: G.sealExitActive,
    extractNoiseAcc: G.extractNoiseAcc, extractAmbushCd: G.extractAmbushCd,
    extractAmbushTimer: G.extractAmbushTimer, extractAmbushDone: G.extractAmbushDone,
    hbars: G.hbars,
  };
  const prevUi = {
    W: U.W, H: U.H, hits: U._hits.slice(), _isTouch: U._isTouch,
    campTab: U.campTab, riftSel: U.riftSel, worldMapOpen: U.worldMapOpen,
    hoverMon: U.hoverMon, _mapBase: U._mapBase, _mapView: U._mapView, _mapFullView: U._mapFullView,
    _mapBaseBuf: U._mapBaseBuf, _mapViewImg: U._mapViewImg, _mapFullImg: U._mapFullImg,
    _mapSeed: U._mapSeed, _mapBoard: U._mapBoard,
  };
  const makeMockCtx = () => {
    const textCalls = [];
    const fillRectCalls = [];
    const grad = { addColorStop() {} };
    const ctx = {
      font: '', textAlign: 'left', textBaseline: 'alphabetic',
      fillStyle: '#fff', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', globalAlpha: 1,
      imageSmoothingEnabled: true,
      save() {}, restore() {}, beginPath() {}, closePath() {}, clip() {}, fill() {}, stroke() {},
      setLineDash() {}, translate() {}, rotate() {}, moveTo() {}, lineTo() {}, arc() {}, drawImage() {},
      rect() {}, roundRect() {}, strokeRect() {},
      fillRect(x, y, w, h) { fillRectCalls.push({ x, y, w, h, fs: ctx.fillStyle }); },
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      measureText(s) { return { width: String(s || '').length * 8 }; },
      createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData() {},
      fillText(str, x, y) { if (ctx.fillStyle !== '#050407') textCalls.push({ str: String(str), x, y }); },
    };
    return { ctx, textCalls, fillRectCalls };
  };
  globalThis.document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => makeMockCtx().ctx }),
  };

  try {
    withCleanRaidState(() => {
      // 1. 局内禁卖 & 地面丢弃；营地保留出售
      const h = makeTestHero(0, 90);
      G.hero = h;
      const blueBlade = rollItem(1, 'magic', 'weapon', 'blade');
      const keyItem = rollJunk(RIFT_KEY.id, 0);
      const rareRing = rollItem(1, 'rare', 'ring');
      h.bag = [blueBlade, keyItem, rareRing];
      G.gold = 0; G.raidGold = 0;
      assert.equal(salvageItem(0), false, '局内不能分解装备换金币');
      assert.equal(salvageLowRarity(), false, '局内一键分解白/蓝应禁用');
      assert.equal(h.bag.length, 3);
      assert.equal(G.gold, 0);

      const dropCnt = dropLowRarity();
      assert.equal(dropCnt, 1, '一键丢弃只丢蓝白装/材料且保留钥匙与金/黄装');
      assert.ok(h.bag.includes(keyItem) && h.bag.includes(rareRing));
      assert.ok(G.loot.some(d => d && d.item === blueBlade), '被丢弃物品应静默落在地面');

      G.scene = 'camp';
      CAMP.stash = [rollJunk('ore')];
      h.bag = CAMP.stash;
      G.gold = 0;
      assert.equal(sellFromStash(0), true, '营地仓库可正常出售');
      assert.ok(G.gold > 0 && CAMP.stash.length === 0);

      // 2. 三线撤离（回响之门增援与噪音、钥匙静默近道、封印祭坛 16s 守点 2 波与奖励）
      G.scene = 'raid'; G.phase = 'play';
      const B = buildBoard(77, 0, {}, 'raid_fixed', { mapId: 'ashen_edge', tutorial: false });
      G.B = B;
      G.mapId = 'ashen_edge';
      h.x = B.gate.x; h.z = B.gate.z + 3.4;
      G.portal = { x: B.gate.x, y: 0, z: B.gate.z + 3.4, alive: true };
      const noiseHeard = [];
      const unNoise = BUS.on('noise', ev => noiseHeard.push(ev));
      try {
        // 2a. 回响之门读条周期发出噪音并触发拦截波，拦截怪击杀不掉尸体/杂物
        G.mons = [];
        G.corpses = [];
        G.extractAmbushCd = 0;
        assert.equal(beginExtract({ kind: 'portal' }), true);
        assert.ok(G.extracting > 0);
        updateRaid(1.6);
        assert.ok(noiseHeard.some(n => n && n.kind === 'alarm' && n.r >= 28), '普通撤离门应发出警报撤离噪音');
        assert.ok(G.mons.some(m => m && m.isAmbush), '普通撤离应刷出拦截波');
        const amb = G.mons.find(m => m && m.isAmbush);
        amb.def = { ...amb.def, death: 'wisp' };
        amb.role = 'guardian';
        const corpsesBefore = G.corpses.length;
        hitArpgMonster(amb, 99999, 'sword', 0, 0, 0, { isHeavy: true });
        assert.ok(amb.dead);
        assert.equal(G.corpses.length, corpsesBefore, '拦截增援怪击杀不应生成可拾取尸体');
        assert.equal(G.raidLog.ambushKills, 1);

        // 2b. 钥匙裂隙静默撤离：0 拦截怪、0 撤离噪音
        G.extracting = 0; G.extractTarget = null; G.mons = []; noiseHeard.length = 0;
        h.bag = [rollJunk(RIFT_KEY.id, 0)];
        G.exits = [{ x: -60, y: 0, z: -20, kind: 'key', need: 'key', name: '西裂隙', alive: true }];
        h.x = -60; h.z = -20;
        assert.equal(beginExtract({ kind: 'exit', idx: 0 }), true);
        updateRaid(1.0);
        assert.equal(G.mons.some(m => m && m.isAmbush), false, '钥匙近道撤离不应刷拦截波');

        // 2c. 封印祭坛守点：出圈暂停、进圈推进并在 2.5s/9.5s 刷 2 波增援、16s 完成发双倍奖励与封印碎片
        G.extracting = 0; G.extractTarget = null; G.mons = [];
        const sealEx = {
          x: 68, y: 0, z: -22, kind: 'seal', need: null, name: '封印祭坛', alive: true,
          active: false, holdR: SEAL_HOLD_RANGE, holdDur: SEAL_HOLD_TIME, holdT: 0, waveStage: 0, noiseAcc: 0, inRing: false,
        };
        G.exits = [sealEx];
        h.x = 68; h.z = -22;
        h.bag = []; h.safe = [null, null];
        CAMP.gold = 100; CAMP.sealShards = 0; G.raidGold = 0;
        assert.equal(beginExtract({ kind: 'exit', idx: 0 }), true);
        assert.equal(sealEx.active, true);
        h.x = 68 + 14; // 离开 8m 圈
        updateRaid(1.0);
        assert.equal(sealEx.holdT, 0, '离开 8m 光环进度必须暂停');
        assert.equal(sealEx.inRing, false);

        h.x = 68; h.z = -22; // 回到圈内
        updateRaid(3.0);
        assert.equal(sealEx.waveStage, 1, '2.5s 应触发第 1 波守点增援');
        const w1Count = G.mons.filter(m => m && m.isAmbush).length;
        assert.ok(w1Count >= 2);
        updateRaid(7.0); // holdT = 10.0s >= 9.5s
        assert.equal(sealEx.waveStage, 2, '9.5s 应触发第 2 波强敌增援');
        assert.ok(G.mons.filter(m => m && m.isAmbush).length > w1Count);
        updateRaid(7.0); // 完成 16s 撤离
        assert.equal(G.scene, 'result');
        assert.equal(G.result.kind, 'extract');
        assert.equal(G.result.viaSeal, true);
        assert.equal(G.result.sealShards, SEAL_SHARD_REWARD);
        assert.equal(CAMP.sealShards, SEAL_SHARD_REWARD);
        assert.equal(CAMP.gold, 100 + SEAL_BONUS_GOLD);
      } finally {
        unNoise();
      }

      // 3. 崩塌全图追猎：G.collapse 时警觉度不再掉回 0 且 guardian 无视归巢距离追击
      G.scene = 'raid'; G.phase = 'play'; G.collapse = true; G.B = B;
      h.x = B.gate.x; h.z = B.gate.z + 3.4;
      G.portal = { x: B.gate.x, y: 0, z: B.gate.z + 3.4, alive: true };
      const farGuard = makeDummyMon({ x: 0, z: -70, role: 'guardian' });
      farGuard.homeX = 0; farGuard.homeZ = -70;
      farGuard.alert = 30;
      farGuard.aiState = 'alert';
      G.mons = [farGuard];
      let aiGoal = null;
      for (let step = 0; step < 6; step++) aiGoal = updateMonsterAI(farGuard, 0.5, h, B);
      assert.ok(farGuard.alert >= 65, `崩塌后警觉度不应衰减至 65 以下 (实际 ${farGuard.alert})`);
      assert.ok(aiGoal && aiGoal.z > -70, `崩塌后驻守者应无视 leash 返回向撤离门/英雄方向追击的目标 (goal=${JSON.stringify(aiGoal)})`);
      G.collapse = false;

      // 4. 4类护甲、元素弱点/抗性与武器涂油
      G.scene = 'raid'; G.phase = 'play';
      const bladeWep = rollItem(2, 'rare', 'weapon', 'blade');
      h.equip.weapon = bladeWep;
      recalcHeroStats(h, true);
      h.stats.crit = 0;
      const boneMon = makeDummyMon({ x: h.x + 1.5, z: h.z, maxHp: 5000, hp: 5000 });
      boneMon.def = { name: '骷髅', xp: 10, armorType: 'bone', armor: 1, boss: false };
      const dBoneBlunt = hitArpgMonster(boneMon, 100, 'blunt', 0, 0, 0);
      const dBoneSword = hitArpgMonster(boneMon, 100, 'sword', 0, 0, 0);
      assert.ok(dBoneBlunt > dBoneSword, `骨甲对钝击(${dBoneBlunt})不应减伤而对斩击(${dBoneSword})应减伤`);
      const ghostMon = makeDummyMon({ x: h.x + 1.5, z: h.z, maxHp: 5000, hp: 5000 });
      ghostMon.def = { name: '怨灵', xp: 10, armorType: 'ghost', armor: 1, boss: false };
      const dGhostSword = hitArpgMonster(ghostMon, 100, 'sword', 0, 0, 0);
      const dGhostFire = hitArpgMonster(ghostMon, 100, 'fire', 0, 0, 0);
      assert.ok(dGhostFire > dGhostSword, `灵体对元素(${dGhostFire})应高于轻型物理(${dGhostSword})`);

      const fireWeakMon = makeDummyMon({ x: h.x + 1.5, z: h.z, maxHp: 5000, hp: 5000 });
      fireWeakMon.def = { name: '弱火怪', xp: 10, armorType: 'none', armor: 0, weak: 'fire', boss: false };
      const fireResMon = makeDummyMon({ x: h.x + 1.5, z: h.z, maxHp: 5000, hp: 5000 });
      fireResMon.def = { name: '抗火怪', xp: 10, armorType: 'none', armor: 0, res: 'fire', boss: false };
      h.bag = [rollConsumable('oil_fire', 1)];
      assert.equal(useWeaponOil('oil_fire'), true, '应能使用烈焰涂油');
      assert.equal(h.buffs.oilElem, 'fire');
      assert.ok(h.buffs.oilT >= 59);
      clearFloaters();
      const floatSeen = [];
      const unDmg = BUS.on('combat:damage', ev => floatSeen.push(ev));
      try {
        const dWeak = hitArpgMonster(fireWeakMon, 100, 'sword', 0, 0, 0);
        const dRes = hitArpgMonster(fireResMon, 100, 'sword', 0, 0, 0);
        assert.ok(dWeak > dRes, `烈焰涂油打弱火怪(${dWeak})必须显著高于抗火怪(${dRes})`);
        assert.ok(G.floaters.some(f => f.text.includes('弱点 ')), '元素弱点飘字应包含「弱点 」');
        assert.ok(G.floaters.some(f => f.text.includes(' 抗')), '元素抗性飘字应包含「 抗」');
      } finally {
        unDmg();
      }
      assert.ok(floatSeen.length >= 2);

      // 5. 多地图构建与解锁条件
      const boneBoard = buildBoard(101, 0, {}, 'raid_fixed', { mapId: 'bone_tomb', tutorial: false });
      assert.equal(boneBoard.mapDef.id, 'bone_tomb');
      assert.ok(boneBoard.lay.activeSealExit, '白骨王陵应生成激活封印祭坛');
      const moltenBoard = buildBoard(202, 0, {}, 'raid_fixed', { mapId: 'molten_abyss', tutorial: false });
      assert.equal(moltenBoard.mapDef.id, 'molten_abyss');
      assert.ok(moltenBoard.lay.activeSealExit, '熔火深渊应生成激活封印祭坛');
      assert.equal(isMapUnlocked('ashen_edge', { extracts: 0, lvl: 1, sealShards: 0 }), true);
      assert.equal(isMapUnlocked('bone_tomb', { extracts: 0, lvl: 1, sealShards: 0 }), false);
      assert.equal(isMapUnlocked('bone_tomb', { extracts: 1, lvl: 1, sealShards: 0 }), true);
      assert.equal(isMapUnlocked('turbulence', { extracts: 0, lvl: 1, sealShards: 3 }), true);
      assert.equal(isMapUnlocked('molten_abyss', { extracts: 3, lvl: 1, sealShards: 0 }), true);

      // 6. 营地商人、防倒卖不变量、技能书升级 Lv.1→Lv.5、一键全保
      G.scene = 'camp';
      CAMP.up = { trader: 3 };
      CAMP.lvl = 10;
      CAMP.extracts = 4;
      CAMP.unlockedFloor = 4;
      CAMP.stash = [];
      CAMP.gold = 5000;
      const multMax = sellMultOf(CAMP.up, CAMP.lvl);
      assert.ok(multMax > 1.35);
      for (const def of SHOP_SUPPLIES) {
        const sample = def.kind === 'junk'
          ? rollJunk(def.junkId, 0)
          : rollConsumable(def.cid, def.qty || 1);
        const sellVal = salvageValue(sample);
        assert.ok(sellVal < def.price, `${def.id} 满级卖出价(${sellVal})必须严格低于售价(${def.price})`);
      }
      const stock = ensureShopStock(true);
      assert.ok(stock.length >= 3);
      for (const entry of stock) {
        assert.ok(salvageValue(entry.item) < entry.price, `黑市商品 ${entry.item.name} 满级卖出价必须低于售价`);
      }
      assert.equal(buySupply('potion'), true);
      assert.equal(buySupply('riftKey'), true);
      assert.equal(buyShopGear(0), true);
      assert.equal(buyShopGear(0), false, '已售罄黑市商品不能重复购买');
      const gBeforeReroll = CAMP.gold;
      assert.equal(rerollShop(), true);
      assert.equal(CAMP.gold, gBeforeReroll - SHOP_REROLL_COST);

      // 技能书重复学习升级 Lv.1 -> Lv.2 -> Lv.5
      CAMP.learnedSkills = ['warcry'];
      CAMP.skillRanks = { warcry: 1 };
      assert.equal(learnSkill('warcry'), 'upgraded');
      assert.equal(CAMP.skillRanks.warcry, 2);
      CAMP.skillRanks.warcry = 5;
      assert.equal(learnSkill('warcry'), false, 'Lv.5 满级技能不能再消耗技能书升级');

      // 一键全保
      h.equip.weapon = rollItem(2, 'rare', 'weapon');
      h.equip.armor = rollItem(2, 'magic', 'armor');
      h.equip.weapon.insured = false;
      h.equip.armor.insured = false;
      CAMP.equip = h.equip;
      CAMP.gold = 1000;
      const insAllRes = insureAllEquipped();
      assert.ok(insAllRes.count >= 2 && h.equip.weapon.insured && h.equip.armor.insured);

      // 7. 1 局遗骸拾取（同图可取回、跨图清除）
      G.scene = 'raid'; G.phase = 'play';
      G.mapId = 'ashen_edge';
      G.B = B;
      const lostBlade = rollItem(2, 'legendary', 'weapon', 'blade');
      lostBlade.insured = false;
      h.equip = { weapon: lostBlade, weapon2: null, shield: null, armor: null, helm: null, gloves: null, boots: null, belt: null, amulet: null, ring: null };
      h.bag = []; h.safe = [null, null];
      const deathRep = settleRaid('death');
      assert.equal(deathRep.hasCorpse, true);
      assert.ok(CAMP.corpse && CAMP.corpse.mapId === 'ashen_edge');

      // 进入同一张地图应生成先遣遗骸，拾取后还回装备并清空 CAMP.corpse
      G.scene = 'raid'; G.phase = 'play'; G.mapId = 'ashen_edge';
      G.corpses = []; G.exits = [];
      onFloorReady(B);
      const pc = G.corpses.find(c => c && c.role === 'playerCorpse');
      assert.ok(pc && !pc.looted, '同图重返应生成先遣遗骸');
      h.bag = [];
      lootCorpse(pc);
      assert.equal(pc.looted, true);
      assert.ok(h.bag.some(it => it && it.name === lostBlade.name), '拾取遗骸应恢复遗失装备');
      assert.equal(CAMP.corpse, null);

      // 跨图会清空上一局遗骸
      CAMP.corpse = { mapId: 'ashen_edge', x: 0, z: 0, items: [rollItem(1, 'rare', 'ring')] };
      G.corpses = [];
      onFloorReady(boneBoard);
      assert.equal(CAMP.corpse, null, '进另一张图应清空上一局未取的遗骸');

      // 8. 中局动态裂隙异象
      G.scene = 'raid'; G.phase = 'play'; G.B = B;
      G.containers = []; G.anomaly = null; G.mons = [];
      const anom = spawnRiftAnomaly();
      assert.ok(anom && G.anomaly === anom);
      assert.ok(G.containers.some(c => c && c.isAnomaly));
      assert.ok(G.mons.some(m => m && m.elite), '裂隙异象应伴随精英护卫');

      // 9. UI 响应式冒烟检查（1280x720 & 667x375）：商人页签、4地图出发门、封印条、S/A/B/C结算+乱流解锁文字、悬浮护甲/弱点、雷达/大地图/边缘罗盘
      for (const [w, ht, touch] of [[1280, 720, false], [667, 375, true]]) {
        U.W = w; U.H = ht; U._isTouch = touch;

        G.scene = 'camp'; G.phase = 'play';
        CAMP.unlockedMaps = ['ashen_edge', 'bone_tomb', 'turbulence'];
        CAMP.corpse = { mapId: 'bone_tomb', x: 0, z: 0, items: [lostBlade] };
        U.campTab = 'shop'; U.riftSel = null; U._hits.length = 0;
        const shopMock = makeMockCtx();
        drawCampPanel(shopMock.ctx);
        const shopTxt = shopMock.textCalls.map(t => t.str).join('');
        assert.ok(shopTxt.includes('常驻军需补给') && shopTxt.includes('裂隙钥匙'), `${w}x${ht} 商人页应正常绘制`);

        U.campTab = null; U.riftSel = { kind: 'portal' }; U._hits.length = 0;
        const riftMock = makeMockCtx();
        drawRiftMenu(riftMock.ctx);
        const riftTxt = riftMock.textCalls.map(t => t.str).join('');
        assert.ok(riftTxt.includes('灰烬边陲') && riftTxt.includes('白骨王陵') && riftTxt.includes('遗骸'), `${w}x${ht} 出发门应显示4地图与遗骸提示`);
        U.riftSel = null;

        G.scene = 'raid'; G.phase = 'play'; G.B = B;
        G.extracting = 0;
        G.exits = [
          { x: 68, y: 0, z: -22, kind: 'seal', alive: true, active: true, holdT: 6.4, holdDur: 16, inRing: true },
          { x: -60, y: 0, z: -20, kind: 'key', need: 'key', alive: true },
        ];
        G.sealExitActive = G.exits[0];
        U._hits.length = 0;
        const barMock = makeMockCtx();
        drawExtractBar(barMock.ctx);
        assert.ok(barMock.textCalls.some(t => t.str.includes('封印充能')), `${w}x${ht} 封印充能条应正常显示`);

        const fireBoss = makeDummyMon({ x: h.x + 2, z: h.z, maxHp: 1000, hp: 700 });
        fireBoss.def = { name: '骨王', armorType: 'heavy', weak: 'shock', boss: true };
        fireBoss.aggro = true;
        U.hoverMon = fireBoss;
        const topMock = makeMockCtx();
        drawTopCenterObjective(topMock.ctx);
        const topTxt = topMock.textCalls.map(t => t.str).join('');
        assert.ok(topTxt.includes('重甲') && topTxt.includes('弱雷'), `${w}x${ht} 悬停目标应显示护甲与元素弱点`);
        U.hoverMon = null;

        if (!touch) {
          h.buffs.oilElem = 'fire';
          h.buffs.oilT = 25;
          h.equip.weapon2 = rollItem(1, 'magic', 'weapon', 'blade');
          const conMock = makeMockCtx();
          drawConsole(conMock.ctx);
          assert.ok(conMock.textCalls.some(t => t.str.includes('火油')), '桌面底部控制台应正常绘制含涂油增益与副武器按钮');
          h.buffs.oilT = 0;
        }

        G.corpses = [{ x: -30, y: 0, z: -30, role: 'playerCorpse', looted: false }];
        h.x = B.gate.x; h.z = B.gate.z + 3.4;
        U.worldMapOpen = true;
        drawMinimap(makeMockCtx().ctx);
        const wmMock = makeMockCtx();
        drawWorldMapModal(wmMock.ctx);
        const wmTxt = wmMock.textCalls.map(t => t.str).join('');
        assert.ok(wmTxt.includes('封印祭坛') && wmTxt.includes('异象') && wmTxt.includes('遗骸'), `${w}x${ht} 世界地图应无迷雾显示封印/异象/遗骸`);
        U.worldMapOpen = false;

        G.collapse = true;
        const compMock = makeMockCtx();
        drawWorldOverlays(compMock.ctx);
        assert.ok(compMock.textCalls.some(t => t.str.includes('m')), `${w}x${ht} 世界边缘罗盘应显示距离提示`);
        G.collapse = false;

        G.scene = 'result'; G.phase = 'over';
        G.result = {
          kind: 'extract', floor: 1, time: 180, kills: 12, lvl: 2, xpGain: 160,
          leveled: 0, raidValue: 1300, gold: 420, viaSeal: true, sealGold: SEAL_BONUS_GOLD,
          sealShards: SEAL_SHARD_REWARD, sealXp: SEAL_BONUS_XP, greedBonusPct: 30,
          grade: 'S', unlockedMaps: ['turbulence'], kept: [], bounties: [], unlockedPerks: [],
        };
        U._resultRef = G.result; U._resultAnimT = 99;
        U._hits.length = 0;
        const resMock = makeMockCtx();
        drawRaidResult(resMock.ctx);
        const resTxt = resMock.textCalls.map(t => t.str).join('');
        assert.ok(resTxt.includes('S 级') && resTxt.includes('裂隙乱流') && resTxt.includes('封印守点奖'), `${w}x${ht} 结算应正确显示评级与乱流解锁名称`);
      }
    });
  } finally {
    BUS.clear();
    clearFX();
    clearFloaters();
    resetFog();
    globalThis.document = prevDocument;
    R.cam = prevCam;
    Object.assign(G, prevExtraG);
    Object.assign(U, {
      W: prevUi.W, H: prevUi.H, _hits: prevUi.hits, _isTouch: prevUi._isTouch,
      campTab: prevUi.campTab, riftSel: prevUi.riftSel, worldMapOpen: prevUi.worldMapOpen,
      hoverMon: prevUi.hoverMon, _mapBase: prevUi._mapBase, _mapView: prevUi._mapView,
      _mapFullView: prevUi._mapFullView, _mapBaseBuf: prevUi._mapBaseBuf, _mapViewImg: prevUi._mapViewImg,
      _mapFullImg: prevUi._mapFullImg, _mapSeed: prevUi._mapSeed, _mapBoard: prevUi._mapBoard,
    });
  }
});

test('Tarkov loot modal: 容器/遗骸弹窗搜刮、双向转移、满包直接换装、直存保险箱、一键全拿、残留免读条重开与标签防重叠', () => {
  const prevCam = R.cam;
  const prevUi = {
    W: U.W, H: U.H, hits: U._hits.slice(), _isTouch: U._isTouch,
    lootTarget: U.lootTarget, lootSel: U.lootSel, lootScroll: U.lootScroll,
    _scrollArea: U._scrollArea, _bagGrid: U._bagGrid,
  };
  const makeMockCtx = () => {
    const textCalls = [];
    const grad = { addColorStop() {} };
    const ctx = {
      font: '', textAlign: 'left', textBaseline: 'alphabetic',
      fillStyle: '#fff', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', globalAlpha: 1,
      imageSmoothingEnabled: true,
      save() {}, restore() {}, beginPath() {}, closePath() {}, clip() {}, fill() {}, stroke() {},
      setLineDash() {}, translate() {}, rotate() {}, moveTo() {}, lineTo() {}, arc() {}, drawImage() {},
      rect() {}, roundRect() {}, fillRect() {}, strokeRect() {},
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      measureText(s) { return { width: String(s || '').length * 8 }; },
      fillText(str, x, y) { if (ctx.fillStyle !== '#050407') textCalls.push({ str: String(str), x, y }); },
    };
    return { ctx, textCalls };
  };

  try {
    withCleanRaidState(() => {
      const B = buildBoard(88, 0, {}, 'raid_fixed', { mapId: 'ashen_edge', tutorial: false });
      G.B = B;
      G.scene = 'raid';
      G.phase = 'play';
      const h = makeTestHero(0, 0);
      G.hero = h;
      G.loot = [];
      G.containers = [];
      G.corpses = [];

      const openedEvents = [];
      const unOpen = BUS.on('ui:openLoot', ev => openedEvents.push(ev));
      try {
        // 1. 开箱进容器弹窗列表、高稀有度排在最前、地面零物品堆叠
        const safeBox = { kind: 'safe', x: 0.5, y: 0, z: 0.5, zone: 'red', opened: false, _savedProg: 0 };
        G.containers.push(safeBox);
        assert.equal(openContainer(safeBox), true);
        assert.equal(G.loot.length, 0, '开箱不应往地面狂喷战利品');
        assert.ok(hasLootLeft(safeBox) && safeBox.items.length >= 4);
        assert.equal(openedEvents.length, 1);
        assert.equal(openedEvents[0].target, safeBox);

        // 2. 满包状态下直接换装（新武器穿上，旧武器进容器）、直存保险箱（且首领核心被拒）、拿入背包与反向放回容器
        h.bag = [];
        for (let i = 0; i < BAG_CAP; i++) h.bag.push(rollJunk('shard'));
        const oldSword = rollItem(0, 'common', 'weapon', 'blade');
        const newSword = rollItem(2, 'legendary', 'weapon', 'blade');
        const core = rollBossCore();
        const gem = rollJunk('gem', 2);
        h.equip.weapon = oldSword;
        h.safe = [null, null];
        safeBox.items = [core, newSword, gem];

        assert.equal(takeContainerItem(safeBox, 0, { toSafe: true }).ok, false, '首领核心不得直存保险箱');
        assert.equal(takeContainerItem(safeBox, 2, { toSafe: true }).ok, true, '宝石应能直接从容器存进保险箱');
        assert.equal(h.safe[0], gem);

        // 现在 safeBox.items 为 [core, newSword]；背包已满，直接从容器换装
        const eqRes = takeContainerItem(safeBox, 1, { equip: true });
        assert.equal(eqRes.ok, true);
        assert.equal(eqRes.where, 'equip');
        assert.equal(h.equip.weapon, newSword);
        assert.ok(safeBox.items.includes(oldSword), '满包直接换装时旧装备应换入容器内');
        assert.equal(G.loot.length, 0);

        // 放回背包物品到容器，再拿取核心入袋
        const retItem = putBagItemToContainer(safeBox, 0);
        assert.ok(retItem && safeBox.items.includes(retItem));
        h.bag.length = 0;
        const shardA = rollJunk('shard');
        const shardB = rollJunk('shard');
        h.bag.push(shardA, shardB);
        assert.equal(putBagItemToContainer(safeBox, h.bag.indexOf(shardA)), shardA);

        // 3. 一键拿取全部：跳过超大占格装备后仍能拿走后面的小格战利品
        h.bag = [];
        for (let i = 0; i < BAG_CAP - 2; i++) h.bag.push(rollJunk('shard')); // 仅剩 2 格空位（放不下 2x3 巨剑，但能拿两个 1x1 小件）
        const bigGs = rollItem(2, 'rare', 'weapon', 'greatsword'); // 2x3 放不下
        const smallGem = rollJunk('gem', 1); // 1x1 放得下
        const pot = rollConsumable('potion', 2); // 1x1 放得下
        safeBox.items = [bigGs, smallGem, pot];
        const allRes = takeAllContainerItems(safeBox);
        assert.equal(allRes.taken, 2, '应跳过放不下的巨剑并拿光后面可放的小件');
        assert.equal(allRes.left, 1);
        assert.deepEqual(safeBox.items, [bigGs]);

        // 4. 残留容器免读条直接重开弹窗，拿光后才彻底退出可交互队列
        G.channel = null;
        openedEvents.length = 0;
        assert.equal(nearestContainer(h, 2.6), safeBox);
        const inter = findNearbyInteract();
        assert.ok(inter && inter.label.includes('余 1 件'));
        assert.equal(beginOpenContainer(safeBox), true);
        assert.equal(G.channel, null, '已开容器重开不应重新读条');
        assert.equal(openedEvents.length, 1);
        assert.ok(openedEvents[0].target === safeBox);
        safeBox.items = [];
        assert.equal(nearestContainer(h, 2.6), null);

        // 5. 尸体（含先遣遗骸溢出）与免读条重开
        const cp = { x: 0.8, y: 0, z: 0.2, role: 'boss', name: '骨王的遗骸', looted: false };
        G.corpses.push(cp);
        h.bag = [];
        openedEvents.length = 0;
        assert.equal(lootCorpse(cp), true);
        assert.ok(cp.looted && hasLootLeft(cp));
        assert.equal(G.loot.length, 0);
        assert.equal(openedEvents.length, 1);
        assert.equal(nearestCorpse(h, 2.6), cp);
        openedEvents.length = 0;
        assert.equal(beginLootCorpse(cp), true);
        assert.equal(G.channel, null);
        assert.equal(openedEvents.length, 1);

        // 先遣遗骸溢出直接进容器列表并弹窗，而非扔回地面
        h.bag = [];
        for (let i = 0; i < BAG_CAP; i++) h.bag.push(rollJunk('shard'));
        h.equip.weapon = oldSword;
        const pc = {
          x: 0.4, y: 0, z: 0.4, role: 'playerCorpse', name: '先遣遗骸', looted: false,
          playerItems: [bigGs],
        };
        G.corpses.push(pc);
        openedEvents.length = 0;
        assert.equal(lootCorpse(pc), true);
        assert.deepEqual(pc.items, [bigGs]);
        assert.equal(G.loot.length, 0);
        assert.equal(openedEvents.length, 1);

        // 6. 智能地面 [E]：优先拾取能放下且高稀有度物品，不被脚边放不下的白装卡死
        G.corpses = [];
        h.bag = [];
        for (let i = 0; i < BAG_CAP - 1; i++) h.bag.push(rollJunk('shard')); // 剩 1 格
        const farKey = rollJunk(RIFT_KEY.id, 0); // 1x1 高优先级
        G.loot = [
          { x: h.x + 0.3, y: 0, z: h.z, item: bigGs, alive: true }, // 很近但放不下
          { x: h.x + 2.2, y: 0, z: h.z, item: farKey, alive: true }, // 稍远但放得下且是钥匙
        ];
        const smartInter = findNearbyInteract();
        assert.ok(smartInter && smartInter.kind === 'loot' && smartInter.label.includes('裂隙钥匙'), `智能E应跳过放不下大件并选中裂隙钥匙: ${smartInter?.label}`);
        assert.equal(tryInteract(), true);
        assert.ok(h.bag.includes(farKey));

        // 7. 分栏弹窗响应式渲染（1280x720 & 667x375）、hasOpenModal / closeAllModals / 走远自动关闭
        openLootModal({ kind: 'container', target: safeBox, name: '警报保险箱' });
        safeBox.items = [newSword, smallGem];
        openLootModal({ kind: 'container', target: safeBox, name: '警报保险箱' });
        assert.equal(hasOpenModal(), true);
        for (const [w, ht, touch] of [[1280, 720, false], [667, 375, true]]) {
          U.W = w; U.H = ht; U._isTouch = touch; U._hits.length = 0;
          const lm = makeMockCtx();
          drawLootModal(lm.ctx);
          const joined = lm.textCalls.map(t => t.str).join('');
          assert.ok(joined.includes('警报保险箱') && joined.includes('拿取'), `${w}x${ht} 搜刮弹窗应完整绘制`);
          assert.ok(U._hits.some(hit => hit.opts && hit.opts.close), `${w}x${ht} 搜刮弹窗应包含关闭按钮`);
        }
        // 走远自动关闭
        h.x = safeBox.x + 8.0;
        UI.update(0.016);
        assert.equal(U.lootTarget, null, '远离容器 5.2m 后应自动关闭搜刮弹窗');
        openLootModal({ kind: 'container', target: safeBox, name: '警报保险箱' });
        closeAllModals();
        assert.equal(U.lootTarget, null);

        // 8. 地面残留掉落物标签垂直防重叠
        clearFloaters();
        h.x = 0; h.z = 5;
        const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
        cam.position.set(0, 14, 16);
        cam.lookAt(0, 0, 5);
        cam.updateMatrixWorld();
        R.cam = cam;
        updateFog(0, 5, 14, B);
        G.loot = [
          { x: 0, y: 0, z: 5, item: rollJunk('gem', 2), alive: true },
          { x: 0.05, y: 0, z: 5.05, item: rollItem(2, 'legendary', 'ring'), alive: true },
        ];
        U.W = 1280; U.H = 720; U._hits.length = 0;
        const wo = makeMockCtx();
        drawWorldOverlays(wo.ctx);
        const tagCalls = wo.textCalls.filter(t => t.str.includes('晶石') || t.str.includes(G.loot[1].item.name));
        assert.equal(tagCalls.length, 2);
        assert.ok(Math.abs(tagCalls[0].y - tagCalls[1].y) >= 20, `同坐标地面掉落标签必须垂直错开防重叠 (${tagCalls[0].y} vs ${tagCalls[1].y})`);
        const lootHits = U._hits.filter(hit => hit.opts && hit.opts.groundLoot);
        assert.equal(lootHits.length, 2);
        assert.ok(Math.abs(lootHits[0].y - lootHits[1].y) >= 20, '地面掉落标签点击区也应垂直错开');
      } finally {
        unOpen();
      }
    });
  } finally {
    R.cam = prevCam;
    closeLootModal();
    Object.assign(U, {
      W: prevUi.W, H: prevUi.H, _hits: prevUi.hits, _isTouch: prevUi._isTouch,
      lootTarget: prevUi.lootTarget, lootSel: prevUi.lootSel, lootScroll: prevUi.lootScroll,
      _scrollArea: prevUi._scrollArea, _bagGrid: prevUi._bagGrid,
    });
  }
});

test('Dual control schemes: 默认右键移动+左键攻击交互、可切WASD模式、点击容器自动寻路交互与持久化', () => {
  const prevDocument = globalThis.document;
  const prevCam = R.cam;
  const prevLS = globalThis.localStorage;
  const prevStations = G.stations;
  const prevUi = {
    W: U.W, H: U.H, hits: U._hits.slice(), _isTouch: U._isTouch,
    lmbDown: U.lmbDown, rmbDown: U.rmbDown, ctrlMode: U.ctrlMode,
    pendingInteract: U.pendingInteract, campTab: U.campTab,
  };
  const memStore = new Map();
  globalThis.localStorage = {
    getItem: k => (memStore.has(k) ? memStore.get(k) : null),
    setItem: (k, v) => { memStore.set(k, String(v)); },
  };
  const makeMockCtx = () => {
    const textCalls = [];
    const grad = { addColorStop() {} };
    const ctx = {
      font: '', textAlign: 'left', textBaseline: 'alphabetic',
      fillStyle: '#fff', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', globalAlpha: 1,
      imageSmoothingEnabled: true,
      save() {}, restore() {}, beginPath() {}, closePath() {}, clip() {}, fill() {}, stroke() {},
      setLineDash() {}, translate() {}, rotate() {}, moveTo() {}, lineTo() {}, arc() {}, drawImage() {},
      rect() {}, roundRect() {}, fillRect() {}, strokeRect() {},
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      measureText(s) { return { width: String(s || '').length * 8 }; },
      createImageData(w, h) { return { data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }; },
      putImageData() {},
      fillText(str, x, y) { if (ctx.fillStyle !== '#050407') textCalls.push({ str: String(str), x, y }); },
    };
    return { ctx, textCalls };
  };
  globalThis.document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => makeMockCtx().ctx }),
  };

  try {
    withCleanRaidState(() => {
      const B = buildBoard(55, 0, {}, 'raid_fixed', { mapId: 'ashen_edge', tutorial: false });
      G.B = B;
      G.scene = 'raid';
      G.phase = 'play';
      const h = makeTestHero(0, 0);
      h.equip.weapon = rollItem(1, 'rare', 'weapon', 'blade');
      recalcHeroStats(h, true);
      G.hero = h;
      R.cam = null; // 依赖 screenToWorld 回落与世界距离判定（不依赖 3D 摄像机）

      // 1. 默认操作模式应为 rmb_move
      assert.equal(U.ctrlMode, 'rmb_move');

      // 2. rmb_move 下左键点空地：lmbMode='attack'，不会设置 moveTarget，保持原地进入攻击/蓄力
      G.containers = [];
      G.corpses = [];
      G.loot = [];
      G.mons = [];
      G.portal = null;
      handlePrimaryWorldDown(900, 400, false);
      assert.equal(h.lmbMode, 'attack');
      assert.equal(h.moveTarget, null, '左键点空地绝不能误走到怪堆里');
      assert.equal(U.lmbDown, true);
      updateHero(0.28, { holdLmb: true, aimX: 5, aimZ: 0 });
      assert.equal(h.charging, true, '左键空地长按应直接蓄力');
      assert.equal(Math.hypot(h.x, h.z), 0, '左键攻击不应向空地移动');
      U.lmbDown = false;
      updateHero(0.05, { holdLmb: false, aimX: 5, aimZ: 0 });

      // 3. rmb_move 下右键点击/按住移动：设置 moveTarget 并行走，不会误放 Slot 0 武技
      const cdBefore = h.skillCds[0] || 0;
      handleSecondaryWorldDown(700, 300);
      assert.ok(h.moveTarget, '右键在 rmb_move 模式下应设置移动目标');
      assert.equal(U.rmbDown, true);
      assert.equal(h.skillCds[0] || 0, cdBefore, 'rmb_move 右键移动不应消耗武技冷却');
      updateHero(0.3, { holdMove: true, aimX: 6, aimZ: 0 });
      assert.ok(h.x > 0.2, `右键持续移动应推动角色前进 (x=${h.x})`);
      U.rmbDown = false;

      // 4. 点击远处的容器：先自动走过去，走进 INTERACT_RANGE 后自动读条开箱；Shift+LMB 强制攻击
      h.x = 0; h.z = 0; h.moveTarget = null;
      const farBox = { kind: 'crate', x: 5.0, y: 0, z: 0, opened: false, _savedProg: 0 };
      G.containers = [farBox];
      // 使用 Cam 使得 screenToWorld 能反投到 (5, 0, 0) 附近，或直接测试 requestInteractTarget & handlePrimaryWorldDown
      const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
      cam.position.set(2.5, 16, 12);
      cam.lookAt(2.5, 0, 0);
      cam.updateMatrixWorld();
      R.cam = cam;
      U.W = 1280; U.H = 720;
      const boxProj = proj(farBox.x, 0.65, farBox.z);
      assert.ok(boxProj && boxProj.on);

      // Shift+LMB 点箱子旁边强行原地攻击，不设 pendingInteract
      handlePrimaryWorldDown(boxProj.x, boxProj.y, true);
      assert.equal(U.pendingInteract, null, 'Shift+左键应强制攻击而不触发交互');
      assert.equal(h.lmbMode, 'attack');
      U.lmbDown = false;

      // 正常左键点远处箱子：进入寻路并挂起 pendingInteract
      handlePrimaryWorldDown(boxProj.x, boxProj.y, false);
      assert.ok(U.pendingInteract && U.pendingInteract.obj === farBox, '左键点远处容器应挂起自动交互');
      assert.ok(h.moveTarget && Math.hypot(h.moveTarget.x - farBox.x, h.moveTarget.z - farBox.z) < 0.2);

      // 模拟走近到容器交互半径内后，tickPendingInteract 自动开始开箱读条
      h.x = farBox.x - 1.5; h.z = 0;
      G.channel = null;
      tickPendingInteract();
      assert.equal(U.pendingInteract, null);
      assert.ok(G.channel && G.channel.target === farBox, '到达箱子交互半径后应自动开始搜刮读条');
      G.channel = null;

      // 5. 营地设施点击自动交互
      G.scene = 'camp';
      G.containers = [];
      const depot = { kind: 'campDepot', x: 1, y: 0, z: 0, alive: true };
      G.stations = [depot];
      h.x = 1; h.z = 0;
      updateFog(1, 0, 14, B);
      const stProj = proj(depot.x, 0.65, depot.z);
      U.campTab = null;
      handlePrimaryWorldDown(stProj.x, stProj.y, false);
      assert.equal(U.campTab, 'stash', '营地左键点击仓库设施应打开仓库页签');
      U.campTab = null;

      // 6. 切换至 WASD 模式：右键放武器武技(Slot 0)、写入持久化、UI 键位动态切换
      G.scene = 'raid';
      const switched = toggleCtrlMode();
      assert.equal(switched, 'wasd');
      assert.equal(U.ctrlMode, 'wasd');
      assert.equal(STORAGE.getString(STORAGE_KEYS.ctrlMode, 'rmb_move'), 'wasd');

      h.moveTarget = null;
      h.skillCds[0] = 0;
      handleSecondaryWorldDown(700, 300);
      assert.equal(h.moveTarget, null, 'WASD 模式下右键不应设定移动目标');
      assert.ok(h.skillCds[0] > 0, 'WASD 模式下右键应释放 Slot 0 武技并进入冷却');

      // 7. 快捷键标签与切换设置 UI 冒烟验证
      const pxSeen = [];
      const origPxText = PX.text;
      PX.text = (c, str, ...rest) => {
        pxSeen.push(String(str));
        return origPxText(c, str, ...rest);
      };
      try {
        U.W = 1280; U.H = 720; U._isTouch = false;
        setCtrlMode('rmb_move', false);
        pxSeen.length = 0;
        drawConsole(makeMockCtx().ctx);
        drawTopRightSettings(makeMockCtx().ctx, 1100, 12, false);
        assert.ok(pxSeen.includes('1/C'), 'rmb_move 下武技格应显示 1/C');
        assert.ok(pxSeen.includes('RM'), '右上角设置栏应渲染 RM 切换图标');

        setCtrlMode('wasd', false);
        pxSeen.length = 0;
        drawConsole(makeMockCtx().ctx);
        drawTopRightSettings(makeMockCtx().ctx, 1100, 12, false);
        assert.ok(pxSeen.includes('RMB/1'), 'wasd 下武技格应显示 RMB/1');
        assert.ok(pxSeen.includes('WS'), '右上角设置栏应渲染 WS 切换图标');
      } finally {
        PX.text = origPxText;
      }

      G.paused = true;
      const pauseMock = makeMockCtx();
      drawPauseModal(pauseMock.ctx);
      assert.ok(pauseMock.textCalls.some(t => t.str.includes('操作模式：WASD')), '暂停菜单应显示当前操作模式切换按钮');
      G.paused = false;
    });
  } finally {
    globalThis.document = prevDocument;
    R.cam = prevCam;
    G.stations = prevStations;
    clearPendingInteract();
    if (prevLS === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLS;
    Object.assign(U, {
      W: prevUi.W, H: prevUi.H, _hits: prevUi.hits, _isTouch: prevUi._isTouch,
      lmbDown: prevUi.lmbDown, rmbDown: prevUi.rmbDown, ctrlMode: prevUi.ctrlMode,
      pendingInteract: prevUi.pendingInteract, campTab: prevUi.campTab,
    });
  }
});
