import { rnd, rr, clamp } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { calcSalvageGold, calcItemPower, calcGambleCost, calcEnhanceCost } from '../core/formulas.js';
import { RARITY, ITEM_BASES, WEAPON_TYPES, CONSUMABLES, PREFIXES, LEGENDARY_UNIQUES } from '../data/items.js';
import { SKILLS, skillMaxCharges } from '../data/skills.js';
import { JUNK, junkRarity, RIFT_KEY, BOSS_CORE, sellMultOf, stashCapOf } from '../data/camp.js';
import { KIT } from '../render/rig.js';
import { fxTimed, fxSparks } from '../render/fx.js';
import { G, CAMP } from './state.js';
import { addFloater } from './combat-text.js';
import { spawnLoot } from './loot.js';

let _itemUid = 1;

// 局内背包的格数。营地里的背包就是仓库，容量另算（stashCapOf）。
export const BAG_CAP = 16;

export function nextItemUid() {
  return _itemUid++;
}

export function itemPower(it) {
  return calcItemPower(it);
}

// 材料与杂物（slot 为 junk）：只用来卖钱，占背包格。
export function rollJunk(junkId, floor = 0) {
  const def = junkId === RIFT_KEY.id ? RIFT_KEY : (JUNK.find(j => j.id === junkId) || JUNK[0]);
  const value = Math.round(def.value * (1 + Math.max(0, floor - (def.minFloor || 0)) * 0.12));
  return {
    uid: _itemUid++, slot: 'junk', junk: def.id, name: def.name, value,
    rarity: junkRarity(value), ilvl: floor + 1, enhance: 0, power: value,
  };
}

// 按层数/区域随机抽一种材料或高价值杂物。
export function rollRandomJunk(floor = 0, allowValuable = false) {
  const pool = JUNK.filter(j => floor >= (j.minFloor || 0) && (allowValuable || !j.valuable));
  const def = pool.length ? pool[Math.floor(rnd() * pool.length)] : JUNK[0];
  return rollJunk(def.id, floor);
}

// 消耗品物品（可堆叠进背包）
export function rollConsumable(cid, qty = 1) {
  const def = CONSUMABLES[cid] || CONSUMABLES.potion;
  const count = clamp(Math.round(qty || 1), 1, def.stack);
  return {
    uid: _itemUid++, slot: 'consumable', cid: def.id, name: def.name,
    qty: count, maxStack: def.stack,
    value: def.value * count, rarity: cid === 'torch' ? 'common' : 'magic',
    ilvl: 1, enhance: 0, power: def.value * count,
  };
}

// 技能书（带回基地学习，或直接使用）
export function rollSkillBook(skillId) {
  const def = SKILLS[skillId];
  if (!def) return null;
  return {
    uid: _itemUid++, slot: 'skillbook', skillId: def.id,
    name: '技能书·' + def.name, value: 180,
    rarity: 'rare', ilvl: 1, enhance: 0, power: 180,
  };
}

// 首领核心（任务物品，不可出售、不可拆解、不可进保险箱）
export function rollBossCore() {
  return {
    uid: _itemUid++, slot: 'quest', questId: BOSS_CORE.id,
    name: BOSS_CORE.name, value: BOSS_CORE.value,
    noSafe: true, questItem: true,
    rarity: 'legendary', ilvl: 1, enhance: 0, power: BOSS_CORE.value,
  };
}

// 在背包中叠加消耗品；返回剩余放不下的数量
export function addConsumableToBag(h, cid, qty = 1) {
  if (!h || !h.bag) return qty;
  const def = CONSUMABLES[cid];
  if (!def) return qty;
  let rem = Math.max(0, Math.round(qty));
  for (const it of h.bag) {
    if (rem <= 0) break;
    if (it && it.slot === 'consumable' && it.cid === cid && (it.qty || 1) < def.stack) {
      const add = Math.min(rem, def.stack - (it.qty || 1));
      it.qty = (it.qty || 1) + add;
      it.value = def.value * it.qty;
      it.power = it.value;
      rem -= add;
    }
  }
  while (rem > 0 && h.bag.length < BAG_CAP) {
    const chunk = Math.min(rem, def.stack);
    h.bag.unshift(rollConsumable(cid, chunk));
    rem -= chunk;
  }
  if (cid === 'potion') syncPotionCountFromBag(h);
  return rem;
}

export function countBagConsumable(h, cid) {
  if (!h || !h.bag) return 0;
  let total = 0;
  for (const it of h.bag) {
    if (it && it.slot === 'consumable' && it.cid === cid) total += (it.qty || 1);
  }
  return total;
}

export function consumeBagItem(h, cid, qty = 1) {
  if (!h || !h.bag) return false;
  if (countBagConsumable(h, cid) < qty) return false;
  let rem = qty;
  const def = CONSUMABLES[cid];
  for (let i = h.bag.length - 1; i >= 0 && rem > 0; i--) {
    const it = h.bag[i];
    if (!it || it.slot !== 'consumable' || it.cid !== cid) continue;
    const have = it.qty || 1;
    if (have <= rem) {
      rem -= have;
      h.bag.splice(i, 1);
    } else {
      it.qty = have - rem;
      if (def) { it.value = def.value * it.qty; it.power = it.value; }
      rem = 0;
    }
  }
  if (cid === 'potion') syncPotionCountFromBag(h);
  return true;
}

export function syncPotionCountFromBag(h) {
  if (!h) return;
  const bagPots = countBagConsumable(h, 'potion');
  if (bagPots > 0) h.potions = Math.max(h.potions || 0, bagPots);
}

// 卖出和分解的到手价：营地里有行商人脉加成。
export function salvageValue(it) {
  if (!it) return 0;
  if (it.slot === 'consumable' || it.slot === 'skillbook' || it.slot === 'quest') return it.value || 0;
  const base = calcSalvageGold(it);
  return G.scene === 'raid' ? base : Math.round(base * sellMultOf(CAMP.up, CAMP.lvl));
}

// V1.3 10.3：物品等级 1-30 线性每级 +4%，稀有度倍率 1.0 / 1.15 / 1.35 / 1.60
export function rollItem(floor, forceRarity = null, forceSlot = null, forceBaseId = null) {
  const slots = ['weapon', 'shield', 'armor', 'helm'];
  const slot = forceSlot || slots[Math.floor(rnd() * slots.length)];

  let rarityKey = forceRarity;
  if (!rarityKey) {
    const r = rnd();
    const legChance = Math.min(0.18, 0.04 + floor * 0.02);
    const rareChance = Math.min(0.35, 0.18 + floor * 0.03);
    const magicChance = 0.42;
    if (r < legChance) rarityKey = 'legendary';
    else if (r < legChance + rareChance) rarityKey = 'rare';
    else if (r < legChance + rareChance + magicChance) rarityKey = 'magic';
    else rarityKey = 'common';
  }

  const rar = RARITY[rarityKey] || RARITY.common;
  const pool = ITEM_BASES[slot];
  const base = (forceBaseId && pool.find(b => b.id === forceBaseId)) || pool[Math.floor(rnd() * pool.length)];
  const ilvl = clamp(Math.round((floor || 0) + 1), 1, 30);
  // 线性每级 +4%（ilvl 1 = 1.0x, ilvl 30 = 2.16x）
  const scale = (1 + (ilvl - 1) * 0.04) * rar.mult * rr(0.94, 1.06);

  const item = {
    uid: _itemUid++,
    slot,
    rarity: rarityKey,
    ilvl,
    enhance: 0,
    baseId: base.id,
    wClass: base.wClass || null,
    elem: base.elem || null,
    block: base.block || 0,
    thorns: base.thorns || 0,
    mesh: base.mesh,
    wScale: base.wScale || 1,
    heavy: !!base.heavy,
    reach: base.reach || 2.1,
    dmg: Math.round((base.dmg || 0) * scale),
    armor: Math.round((base.armor || 0) * scale),
    hp: Math.round((base.hp || 0) * scale),
    mana: 0,
    manaRegen: 0,
    staminaMax: 0,
    heavyDmg: 0,
    backstabDmg: 0,
    crit: +(base.crit || 0),
    spd: +(base.spd || 0),
    lifesteal: 0,
    skillBonus: base.skillBonus || 0,
    fireDmg: base.elem === 'ember' ? 0.15 : 0,
    shockDmg: base.elem === 'storm' ? 0.15 : 0,
    frostDmg: base.elem === 'frost' ? 0.15 : 0,
    legendaryPower: null,
    legendaryDesc: '',
    tint: rar.tint.slice(),
    name: base.name,
  };

  const used = new Set();
  let firstPrefix = '';
  for (let i = 0; i < rar.affixes; i++) {
    const p = PREFIXES[Math.floor(rnd() * PREFIXES.length)];
    if (used.has(p.name)) continue;
    used.add(p.name);
    if (!firstPrefix) firstPrefix = p.name;
    const rollK = rr(0.6, 1.0);
    if (p.dmg) item.dmg += Math.max(1, Math.round((item.dmg || 10) * p.dmg * rollK));
    if (p.crit) item.crit += +(p.crit * rollK).toFixed(2);
    if (p.armor) item.armor += Math.round(p.armor * (1 + (ilvl - 1) * 0.04) * rollK);
    if (p.hp) item.hp += Math.round(p.hp * (1 + (ilvl - 1) * 0.04) * rollK);
    if (p.spd) item.spd += +(p.spd * rollK).toFixed(2);
    if (p.lifesteal) item.lifesteal += +(p.lifesteal * rollK).toFixed(2);
    if (p.fireDmg) item.fireDmg += +(p.fireDmg * rollK).toFixed(2);
    if (p.shockDmg) item.shockDmg += +(p.shockDmg * rollK).toFixed(2);
    if (p.frostDmg) item.frostDmg += +(p.frostDmg * rollK).toFixed(2);
    if (p.heavyDmg) item.heavyDmg += +(p.heavyDmg * rollK).toFixed(2);
    if (p.backstabDmg) item.backstabDmg += +(p.backstabDmg * rollK).toFixed(2);
    if (p.staminaMax) item.staminaMax += Math.round(p.staminaMax * rollK);
  }

  if (rarityKey === 'legendary') {
    const uPool = LEGENDARY_UNIQUES[slot];
    const u = uPool[Math.floor(rnd() * uPool.length)];
    item.name = u.title + '·' + base.name;
    item.legendaryPower = u.power;
    item.legendaryDesc = u.desc;
    item.tint = u.tint.slice();
    if (u.power === 'vamp') { item.lifesteal += 0.10; item.crit += 0.08; }
    if (u.power === 'ember') { item.fireDmg += 0.25; }
    if (u.power === 'storm') { item.shockDmg += 0.25; item.skillBonus += 0.2; }
    if (u.power === 'frost') { item.frostDmg += 0.25; }
    if (u.power === 'titan') { item.hp += 60; item.crit += 0.08; }
    if (u.power === 'thorns') { item.armor += 14; }
  } else if (firstPrefix) {
    item.name = firstPrefix + '的' + base.name;
  }

  item.crit = Math.min(0.45, +item.crit.toFixed(2));
  item.spd = Math.min(0.15, +item.spd.toFixed(2));
  item.power = itemPower(item);
  return item;
}

export function itemDisplayName(it) {
  if (!it) return '空';
  if (it.slot === 'consumable' && (it.qty || 1) > 1) return it.name + ' ×' + it.qty;
  return it.name + (it.enhance ? ' +' + it.enhance : '');
}

export function itemSummary(it) {
  if (!it) return '';
  if (it.slot === 'junk') return '价值 ' + (it.value || 0) + ' 金';
  if (it.slot === 'consumable') {
    const def = CONSUMABLES[it.cid];
    return (def ? def.desc : '') + ' · 数量 ' + (it.qty || 1);
  }
  if (it.slot === 'skillbook') {
    const def = SKILLS[it.skillId];
    return def ? '带回基地学习：' + def.name : '技能书';
  }
  if (it.slot === 'quest') return '任务核心（不可放保险箱）';
  const parts = [];
  if (it.wClass && WEAPON_TYPES[it.wClass]) {
    const wt = WEAPON_TYPES[it.wClass];
    const sk = SKILLS[wt.skill];
    parts.push(wt.name + (sk ? '·' + sk.name : ''));
  }
  if (it.dmg) parts.push('攻击+' + it.dmg);
  if (it.armor) parts.push('护甲+' + it.armor);
  if (it.hp) parts.push('生命+' + it.hp);
  if (it.staminaMax) parts.push('耐力+' + it.staminaMax);
  if (it.crit > 0.005) parts.push('暴击+' + Math.round(it.crit * 100) + '%');
  if (it.spd > 0.005) parts.push('速+' + Math.round(it.spd * 100) + '%');
  if (it.lifesteal > 0.005) parts.push('吸血+' + Math.round(it.lifesteal * 100) + '%');
  if (it.heavyDmg > 0.01) parts.push('重击+' + Math.round(it.heavyDmg * 100) + '%');
  if (it.backstabDmg > 0.01) parts.push('背刺+' + Math.round(it.backstabDmg * 100) + '%');
  if (it.fireDmg > 0.01) parts.push('火伤+' + Math.round(it.fireDmg * 100) + '%');
  if (it.shockDmg > 0.01) parts.push('雷伤+' + Math.round(it.shockDmg * 100) + '%');
  if (it.frostDmg > 0.01) parts.push('冰伤+' + Math.round(it.frostDmg * 100) + '%');
  return parts.join('  ');
}

export function itemStatRows(it, compareTo) {
  if (!it) return [];
  if (it.slot === 'junk' || it.slot === 'consumable' || it.slot === 'skillbook' || it.slot === 'quest') {
    return [{ label: '价值', valText: (it.value || 0) + ' 金', delta: 0, deltaText: '' }];
  }
  const specs = [
    { key: 'dmg', label: '攻击力', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'armor', label: '护甲', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'hp', label: '最大生命', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'staminaMax', label: '耐力上限', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'crit', label: '暴击率', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'spd', label: '移速/攻速', fmt: v => (v >= 0 ? '+' : '') + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'lifesteal', label: '生命偷取', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'heavyDmg', label: '重击伤害', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'backstabDmg', label: '背刺伤害', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'skillBonus', label: '技能增伤', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'fireDmg', label: '火焰增伤', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'shockDmg', label: '雷电增伤', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'frostDmg', label: '寒冰增伤', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
  ];
  const rows = [];
  for (const sp of specs) {
    const v = it[sp.key] || 0;
    const cv = compareTo ? (compareTo[sp.key] || 0) : 0;
    if (Math.abs(v) <= 0.001 && (!compareTo || Math.abs(cv) <= 0.001)) continue;
    const delta = compareTo ? (v - cv) : 0;
    const deltaText = (compareTo && Math.abs(delta) > 0.001) ? sp.fmtD(delta) : '';
    rows.push({
      label: sp.label,
      valText: Math.abs(v) > 0.001 ? sp.fmt(v) : '+0',
      delta,
      deltaText,
    });
  }
  return rows;
}

// 根据武器自动推断类别（兼容旧存档没有 wClass 字段的武器）
export function weaponClassOf(wp) {
  if (!wp) return 'sword';
  if (wp.wClass && WEAPON_TYPES[wp.wClass]) return wp.wClass;
  if (wp.mesh === 'greatsword') return 'greatsword';
  if (wp.mesh === 'khopesh' || wp.mesh === 'sword') return 'scimitar';
  if (wp.mesh === 'club') return 'hammer';
  if (wp.mesh === 'iceclub') return 'frostmace';
  if (wp.mesh === 'bow') return 'bow';
  if (wp.mesh === 'staff') return 'staff';
  return 'sword';
}

// 刷新英雄属性，并把第 1 技能槽自动绑定为当前武器的专属武技
export function recalcHeroStats(h, fullHeal = false) {
  if (!h) return;
  const oldMax = h.maxHp || 155;
  const oldManaMax = h.maxMana || 100;
  const up = CAMP.up || {};
  // V1.3：开拓者等级不提供任何战斗白字属性，角色基础属性恒定；输出与生存上限完全由带入的装备、词缀与操作决定
  let dmg = 20 * (1 + 0.06 * (up.might || 0));
  let armor = 4;
  let maxHp = 135 * (1 + 0.08 * (up.vitality || 0));
  let maxStamina = 100;
  let maxMana = 100;
  let manaRegen = 5.5;
  let crit = 0.08;
  let spd = 4.9 * (1 + 0.03 * (up.haste || 0));
  let lifesteal = 0;
  let skillBonus = 0;
  let heavyDmg = 0;
  let backstabDmg = 0;
  let block = 0;
  let fireDmg = 0, shockDmg = 0, frostDmg = 0;
  let cdr = 1.0;
  const powers = new Set();

  for (const slot of ['weapon', 'shield', 'armor', 'helm']) {
    const it = h.equip[slot];
    if (!it) continue;
    dmg += it.dmg || 0;
    armor += it.armor || 0;
    maxHp += it.hp || 0;
    maxStamina += it.staminaMax || 0;
    crit += it.crit || 0;
    spd *= (1 + clamp(it.spd || 0, -0.1, 0.15));
    lifesteal += it.lifesteal || 0;
    skillBonus += it.skillBonus || 0;
    heavyDmg += it.heavyDmg || 0;
    backstabDmg += it.backstabDmg || 0;
    block = Math.max(block, it.block || (slot === 'shield' ? 0.30 : 0));
    fireDmg += it.fireDmg || 0;
    shockDmg += it.shockDmg || 0;
    frostDmg += it.frostDmg || 0;
    if (it.legendaryPower) {
      powers.add(it.legendaryPower);
      if (it.slot === 'armor' && it.legendaryPower === 'storm') cdr *= 0.78;
    }
  }

  const wp = h.equip.weapon;
  const wClass = weaponClassOf(wp);
  const wDef = WEAPON_TYPES[wClass] || WEAPON_TYPES.sword;

  h.stats = {
    dmg: Math.round(dmg),
    armor: Math.round(armor),
    maxHp: Math.round(maxHp),
    maxStamina: Math.round(maxStamina),
    maxMana: Math.round(maxMana),
    manaRegen: +manaRegen.toFixed(1),
    crit: Math.min(0.75, crit),
    critMul: powers.has('titan') ? 2.05 : 1.75,
    spd: clamp(spd, 4.0, 7.2),
    lifesteal: Math.min(0.35, lifesteal),
    skillBonus,
    heavyDmg,
    backstabDmg: backstabDmg + (wDef.backstabBonus || 0),
    block,
    fireDmg, shockDmg, frostDmg,
    cdr,
    wClass,
    weaponStyle: wDef.style,
    weaponDef: wDef,
    reach: wp ? (wp.reach || wDef.reach) : wDef.reach,
    powers,
    power: Math.round(dmg * 3 + armor * 2 + maxHp * 0.5 + crit * 120),
  };

  h.maxHp = h.stats.maxHp;
  h.maxStamina = h.stats.maxStamina;
  h.maxMana = h.stats.maxMana;
  h.manaRegen = h.stats.manaRegen;
  if (fullHeal) {
    h.hp = h.maxHp;
    h.stamina = h.maxStamina;
    h.mana = h.maxMana;
  } else {
    h.hp = clamp(h.hp * (h.maxHp / oldMax), 1, h.maxHp);
    h.stamina = clamp(h.stamina === undefined ? h.maxStamina : h.stamina, 0, h.maxStamina);
    h.mana = clamp((h.mana === undefined ? h.maxMana : h.mana) * (h.maxMana / oldManaMax), 0, h.maxMana);
  }

  // 第 1 槽（索引 0）永远绑定当前武器的专属武技
  if (h.skillSlots && wDef.skill && SKILLS[wDef.skill]) {
    const prev0 = h.skillSlots[0];
    if (!prev0 || prev0.id !== wDef.skill) {
      h.skillSlots[0] = { id: wDef.skill, rank: 1 };
      if (h.skillCharges) {
        h.skillCharges[0] = skillMaxCharges(wDef.skill, 1);
      }
    }
  }

  const I = KIT.item;
  if (I) {
    h.weapon = wp ? (I[wp.mesh] || I.blade) : I.blade;
    h.weaponTint = wp ? wp.tint : null;
    h.wScale = wp ? wp.wScale : 1.05;
    h.heavy = !!(wp && wp.heavy);
    h.staff = wClass === 'staff';

    const sh = h.equip.shield;
    h.shield = sh ? (I[sh.mesh] || I.shieldH) : null;
    h.shieldTint = sh ? sh.tint : null;

    const ar = h.equip.armor;
    h.plate = !!(ar && ar.mesh === 'plate');
    h.robe = !!(ar && ar.mesh === 'robe');
    h.plateTint = ar ? ar.tint : null;

    const hm = h.equip.helm;
    h.helm = !!(hm && hm.mesh === 'helm');
    h.crown = !!(hm && hm.mesh === 'crown');
    h.hood = !!(hm && hm.mesh === 'hood');
    h.helmTint = hm ? hm.tint : null;
  }
}

export function equipItem(item, fromBagIndex = -1) {
  const h = G.hero;
  if (!h || !item) return;
  if (item.slot === 'junk' || item.slot === 'consumable' || item.slot === 'skillbook' || item.slot === 'quest') return;
  const old = h.equip[item.slot];
  h.equip[item.slot] = item;
  if (fromBagIndex >= 0) h.bag.splice(fromBagIndex, 1);
  if (old) {
    if (fromBagIndex < 0 && h.bag.length >= BAG_CAP) {
      const dropped = h.bag.pop();
      G.gold += Math.max(8, Math.round(dropped.power * 0.25));
    }
    h.bag.unshift(old);
  }
  recalcHeroStats(h, false);
  BUS.emit('sfx', { name: 'buildDone', x: h.x, z: h.z, gain: 0.75, p: 0.4 });
  const rar = RARITY[item.rarity] || RARITY.common;
  fxTimed(4, h.x, h.y + 0.1, h.z, 3.6, 3.6, rar.rgb[0], rar.rgb[1], rar.rgb[2], 0.85, 0.45, { ground: true });
  addFloater(h.x, h.y + 1.9, h.z, '装备 ' + itemDisplayName(item), rar.color, 1.15);
}

function stashIncoming(it) {
  if (!it) return false;
  if (CAMP.stash.length < stashCapOf(CAMP.up, CAMP.lvl)) {
    CAMP.stash.unshift(it);
    return true;
  }
  CAMP.gold += Math.round(calcSalvageGold(it) * sellMultOf(CAMP.up, CAMP.lvl));
  return false;
}

export function pickupGroundLoot(index) {
  if (index < 0 || index >= G.loot.length) return false;
  const d = G.loot.splice(index, 1)[0];
  if (d) d.alive = false;
  const h = G.hero;
  if (!h || !d) return false;
  const it = d.item;
  if (G.scene !== 'raid') {
    const stored = stashIncoming(it);
    if (it) {
      BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.7, p: 0.5 });
      addFloater(h.x, h.y + 1.8, h.z, (stored ? '入库 ' : '仓库已满 卖出 ') + itemDisplayName(it), RARITY[it.rarity] ? RARITY[it.rarity].color : '#e6dfd0', 0.95);
    }
    return true;
  }
  if (!it) return true;

  // 消耗品自动堆叠进背包
  if (it.slot === 'consumable') {
    const rem = addConsumableToBag(h, it.cid, it.qty || 1);
    if (rem < (it.qty || 1)) {
      BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.7, p: 0.5 });
      addFloater(h.x, h.y + 1.8, h.z, '拾取 ' + itemDisplayName(it), '#9ef2b8', 0.95);
    } else {
      addFloater(h.x, h.y + 1.8, h.z, '背包已满', '#ff8a7a', 0.95);
    }
    return true;
  }

  const equippable = it.slot === 'weapon' || it.slot === 'shield' || it.slot === 'armor' || it.slot === 'helm';
  const cur = equippable ? h.equip[it.slot] : null;
  // V1.3：局内默认 G.autoEquip = false，不自动换装；仅当玩家手动开启 autoEquip 时才自动穿
  const shouldAuto = equippable && G.autoEquip === true && (!cur || it.power >= cur.power);
  if (shouldAuto) {
    equipItem(it);
  } else if (h.bag.length < BAG_CAP) {
    h.bag.unshift(it);
    BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.7, p: 0.5 });
    const val = salvageValue(it);
    addFloater(h.x, h.y + 1.8, h.z, '入袋 ' + itemDisplayName(it) + (val > 0 ? ' (+' + val + '金)' : ''), RARITY[it.rarity] ? RARITY[it.rarity].color : '#e6dfd0', 1.0);
  } else {
    const val = salvageValue(it);
    G.gold += val;
    BUS.emit('sfx', { name: 'sell', x: h.x, z: h.z, gain: 0.65 });
    addFloater(h.x, h.y + 1.8, h.z, '背包已满 分解 +' + val + '金', '#f4c842', 0.95);
  }
  return true;
}

export function salvageItem(bagIndex) {
  const h = G.hero;
  if (!h || bagIndex < 0 || bagIndex >= h.bag.length) return;
  const it = h.bag[bagIndex];
  if (!it || it.questItem) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    return;
  }
  h.bag.splice(bagIndex, 1);
  const val = salvageValue(it);
  G.gold += val;
  BUS.emit('sfx', { name: 'sell', x: h.x, z: h.z, gain: 0.65 });
  addFloater(h.x, h.y + 1.8, h.z, '+' + val + ' 金币', '#f4c842', 1.0);
}

export function salvageLowRarity() {
  const h = G.hero;
  if (!h || !h.bag.length) return;
  let total = 0, cnt = 0;
  for (let i = h.bag.length - 1; i >= 0; i--) {
    const it = h.bag[i];
    if (it.questItem || it.slot === 'consumable' || it.slot === 'skillbook') continue;
    if (it.rarity === 'common' || it.rarity === 'magic') {
      total += calcSalvageGold(it);
      h.bag.splice(i, 1);
      cnt++;
    }
  }
  if (cnt > 0) {
    G.gold += Math.round(total * (G.scene === 'raid' ? 1 : sellMultOf(CAMP.up, CAMP.lvl)));
    BUS.emit('sfx', { name: 'sell', x: h.x, z: h.z, gain: 0.8 });
    addFloater(h.x, h.y + 1.9, h.z, '分解 ' + cnt + ' 件 +' + total + '金', '#f4c842', 1.1);
  } else {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.4 });
  }
}

export function gambleItem() {
  const h = G.hero;
  if (!h) return null;
  const inCamp = G.scene !== 'raid';
  const lv = inCamp ? (CAMP.unlockedFloor | 0) : G.level;
  const cost = calcGambleCost(lv);
  if (G.gold < cost) { BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.6 }); return null; }
  G.gold -= cost;
  const r = rnd();
  const rar = r < 0.16 ? 'legendary' : (r < 0.60 ? 'rare' : 'magic');
  const item = rollItem(lv, rar);
  if (inCamp) {
    const stored = stashIncoming(item);
    BUS.emit('sfx', { name: 'hammer', x: h.x, z: h.z, gain: 0.9, p: 0.6 });
    addFloater(h.x, h.y + 2.0, h.z, (stored ? '铸出 ' : '仓库已满 卖出 ') + item.name, RARITY[rar].color, 1.2);
    return item;
  }
  const fx = G.forge ? G.forge.x : h.x;
  const fz = G.forge ? G.forge.z : h.z;
  const fy = G.forge ? G.forge.y : h.y;
  spawnLoot(fx + rr(-0.6, 0.6), fy + 0.4, fz + rr(0.6, 1.3), item);
  BUS.emit('sfx', { name: 'hammer', x: fx, z: fz, gain: 0.9, p: 0.6 });
  addFloater(h.x, h.y + 2.0, h.z, '打造出 ' + item.name, RARITY[rar].color, 1.2);
  return item;
}

export function enhanceEquipped(slot) {
  const h = G.hero;
  if (!h) return false;
  const it = h.equip[slot];
  if (!it || it.enhance >= 5) { BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 }); return false; }
  const cost = calcEnhanceCost(it.enhance);
  if (G.gold < cost) { BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.6 }); return false; }
  G.gold -= cost;
  it.enhance++;
  if (it.dmg) it.dmg = Math.round(it.dmg * 1.15 + 2);
  if (it.armor) it.armor = Math.round(it.armor * 1.15 + 1);
  if (it.hp) it.hp = Math.round(it.hp * 1.15 + 6);
  it.power = itemPower(it);
  recalcHeroStats(h, false);
  BUS.emit('game:enhanced', { slot, item: it });
  BUS.emit('sfx', { name: 'hammer', x: h.x, z: h.z, gain: 0.95, p: 0.8 });
  fxSparks(h.x, h.y + 1.0, h.z, 16, 4.5, 2.8, 2.1, 0.6, { size: 0.06 });
  addFloater(h.x, h.y + 2.0, h.z, '强化成功 ' + itemDisplayName(it), '#ffd260', 1.2);
  return true;
}

export function unequipToBag(slot) {
  const h = G.hero;
  const it = h && h.equip ? h.equip[slot] : null;
  if (G.scene !== 'raid' || !it || !h.bag) return false;
  if (h.bag.length >= BAG_CAP) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '背包已满', '#ff8a7a', 1.0);
    return false;
  }
  h.equip[slot] = null;
  h.bag.unshift(it);
  recalcHeroStats(h, false);
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.55 });
  return true;
}

export function safeStoreEquip(slot) {
  const h = G.hero;
  const it = h && h.equip ? h.equip[slot] : null;
  if (G.scene !== 'raid' || !it || !h.safe) return false;
  if (it.noSafe) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '任务核心不可放入保险箱', '#ff8a7a', 1.05);
    return false;
  }
  const free = h.safe.indexOf(null);
  if (free < 0) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '保险箱已满', '#ff8a7a', 1.0);
    return false;
  }
  h.equip[slot] = null;
  h.safe[free] = it;
  recalcHeroStats(h, false);
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.55 });
  return true;
}

// 保险箱：阵亡时只有放在这里面的东西能带回营地；首领核心等关键任务物（noSafe）不可放入。
export function safeStore(bagIdx) {
  const h = G.hero;
  const it = h && h.bag ? h.bag[bagIdx] : null;
  if (G.scene !== 'raid' || !it || !h.safe) return false;
  if (it.noSafe) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '任务核心不可放入保险箱', '#ff8a7a', 1.05);
    return false;
  }
  const slot = h.safe.indexOf(null);
  if (slot < 0) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '保险箱已满', '#ff8a7a', 1.0);
    return false;
  }
  h.bag.splice(bagIdx, 1);
  h.safe[slot] = it;
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.55 });
  return true;
}

export function safeTake(safeIdx) {
  const h = G.hero;
  const it = h && h.safe ? h.safe[safeIdx] : null;
  if (G.scene !== 'raid' || !it) return false;
  if (h.bag.length >= BAG_CAP) {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '背包已满', '#ff8a7a', 1.0);
    return false;
  }
  h.safe[safeIdx] = null;
  h.bag.unshift(it);
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.55 });
  return true;
}

// 计算本局带出战利品总值（背包 + 保险箱 + 局内金币），用于右上角 HUD 与撤离经验结算
export function calcRaidLootValue(h) {
  let total = G.raidGold || 0;
  if (!h) return total;
  for (const it of (h.bag || [])) if (it) total += salvageValue(it);
  for (const it of (h.safe || [])) if (it) total += salvageValue(it);
  return Math.round(total);
}
