import test from 'node:test';
import assert from 'node:assert/strict';

import { BUS } from '../src/core/bus.js';
import { calcXpNext } from '../src/core/formulas.js';
import { WEAPON_TYPES, ITEM_BASES, CONSUMABLES } from '../src/data/items.js';
import { SKILLS, SKILL_IDS, LEARNABLE_SKILL_IDS, skillMaxCharges } from '../src/data/skills.js';
import { RAID_MAPS } from '../src/data/maps.js';
const MAP_ASHEN_EDGE = RAID_MAPS.ashen_edge;
import { QUESTS } from '../src/data/quests.js';
import {
  CONTAINERS, BOSS_CORE, RIFT_KEY,
  PIONEER_PERKS, lootTimeMulOf, insuranceCost, stashCapOf, sellMultOf, extractTimeOf,
} from '../src/data/camp.js';

import { genRaidLayout } from '../src/world/layout.js';
import { buildBoard } from '../src/world/terrain.js';

import { G, CAMP } from '../src/gameplay/state.js';
import { createHero, updateHero, cancelChannel, CHARGE_ENTER_T, CHARGE_FULL_T, CHARGE_BURST_DUR, STAMINA_REGEN_DELAY, getHeroChargeProgress, getChargePalette } from '../src/gameplay/hero.js';
import {
  recalcHeroStats, rollItem, rollJunk, rollConsumable, rollSkillBook, rollBossCore,
  addConsumableToBag, countBagConsumable, consumeBagItem,
  safeStore, safeTake, calcRaidLootValue,
} from '../src/gameplay/inventory.js';
import {
  spendStamina, triggerHeroAttack, castSkillSlot, triggerHeroDodge,
  useHealthPotion, useTorch, useHotbarSlot, triggerShove,
} from '../src/gameplay/skills.js';
import { computeHeroVisionR, isHeroInDeepDark, resetFog, updateFog, fogLiveAt } from '../src/gameplay/fog.js';
import { hitArpgMonster, hitHero } from '../src/gameplay/combat.js';
import { initMonsterAI, updateMonsterAI, handleNoiseEvent, alertNearbyAllies, onMonsterShotFromAfar } from '../src/gameplay/ai.js';
import { beginOpenContainer, beginLootCorpse } from '../src/gameplay/containers.js';
import { updateRaid, beginExtract, EXTRACT_TIME, RAID_LIMIT, STORM_WARN_TIME } from '../src/gameplay/raid.js';
import { currentQuest, checkCampQuest } from '../src/gameplay/quests.js';
import { newCampState, ensureStarterKit, learnSkill, equipSkillToSlot, settleRaid, awardPioneerXp, loadCamp, CAMP_SAVE_VERSION } from '../src/gameplay/camp.js';
import { FX, clearFX } from '../src/render/fx.js';
import { clearFloaters } from '../src/gameplay/combat-text.js';
import { U, INTERACT_RANGE, findNearbyInteract, tryInteract } from '../src/ui/context.js';
import { drawMobileConsole } from '../src/ui/hud-mobile.js';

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

    // 射线遮挡迷雾：巨石后方应当不可见
    h.x = 0; h.z = 0;
    resetFog(0, 0, 14.5, B);
    updateFog(0, 0, 14.5, false, B);
    assert.ok(fogLiveAt(0, 4) > 0.5, '无遮挡方向可见');
    assert.equal(fogLiveAt(8, 0), 0, '巨石后方不可见');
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
      fillText(str, x, y) { textCalls.push({ str: String(str), x, y }); },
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
