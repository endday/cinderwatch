import { rnd, rr, clamp } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { calcSalvageGold, calcItemPower, calcGambleCost, calcEnhanceCost } from '../core/formulas.js';
import { RARITY, ITEM_BASES, PREFIXES, LEGENDARY_UNIQUES } from '../data/items.js';
import { KIT } from '../render/rig.js';
import { fxTimed, fxSparks } from '../render/fx.js';
import { G } from './state.js';
import { addFloater } from './combat-text.js';
import { spawnLoot } from './loot.js';

let _itemUid = 1;

export function nextItemUid() {
  return _itemUid++;
}

export function itemPower(it) {
  return calcItemPower(it);
}

export function rollItem(floor, forceRarity = null, forceSlot = null) {
  const slots = ['weapon', 'shield', 'armor', 'helm'];
  const slot = forceSlot || slots[Math.floor(rnd() * slots.length)];

  let rarityKey = forceRarity;
  if (!rarityKey) {
    const r = rnd();
    const legChance = Math.min(0.22, 0.06 + floor * 0.028);
    const rareChance = Math.min(0.38, 0.22 + floor * 0.03);
    const magicChance = 0.42;
    if (r < legChance) rarityKey = 'legendary';
    else if (r < legChance + rareChance) rarityKey = 'rare';
    else if (r < legChance + rareChance + magicChance) rarityKey = 'magic';
    else rarityKey = 'common';
  }

  const rar = RARITY[rarityKey];
  const pool = ITEM_BASES[slot];
  const base = pool[Math.floor(rnd() * pool.length)];
  const ilvl = floor + 1;
  const scale = (1 + floor * 0.28) * rar.mult * rr(0.92, 1.1);

  const item = {
    uid: _itemUid++,
    slot,
    rarity: rarityKey,
    ilvl,
    enhance: 0,
    mesh: base.mesh,
    wScale: base.wScale || 1,
    heavy: !!base.heavy,
    reach: base.reach || 2.05,
    dmg: Math.round((base.dmg || 0) * scale),
    armor: Math.round((base.armor || 0) * scale),
    hp: Math.round((base.hp || 0) * scale),
    mana: Math.round((base.mana || 0) * (1 + floor * 0.15)),
    manaRegen: +(base.manaRegen || 0),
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
    if (p.dmg) item.dmg += Math.max(2, Math.round((item.dmg || 10) * p.dmg + floor * 1.8));
    if (p.crit) item.crit += p.crit;
    if (p.armor) item.armor += Math.round(p.armor * (1 + floor * 0.22));
    if (p.hp) item.hp += Math.round(p.hp * (1 + floor * 0.25));
    if (p.spd) item.spd += p.spd;
    if (p.lifesteal) item.lifesteal += p.lifesteal;
    if (p.fireDmg) item.fireDmg += p.fireDmg;
    if (p.shockDmg) item.shockDmg += p.shockDmg;
    if (p.frostDmg) item.frostDmg += p.frostDmg;
    if (p.mana) item.mana += Math.round(p.mana * (1 + floor * 0.15));
    if (p.manaRegen) item.manaRegen += p.manaRegen;
    if (p.skillBonus) item.skillBonus += p.skillBonus;
  }

  if (rarityKey === 'legendary') {
    const uPool = LEGENDARY_UNIQUES[slot];
    const u = uPool[Math.floor(rnd() * uPool.length)];
    item.name = u.title + '·' + base.name;
    item.legendaryPower = u.power;
    item.legendaryDesc = u.desc;
    item.tint = u.tint.slice();
    if (u.power === 'vamp') { item.lifesteal += 0.12; item.crit += 0.08; }
    if (u.power === 'ember') { item.fireDmg += 0.30; }
    if (u.power === 'storm') { item.shockDmg += 0.30; item.skillBonus += 0.2; item.mana += 20; }
    if (u.power === 'frost') { item.frostDmg += 0.30; }
    if (u.power === 'titan') { item.hp += 45 + floor * 15; item.crit += 0.1; }
    if (u.power === 'thorns') { item.armor += 14 + floor * 4; }
  } else if (firstPrefix) {
    item.name = firstPrefix + '的' + base.name;
  }

  item.crit = Math.min(0.45, +item.crit.toFixed(2));
  item.spd = +item.spd.toFixed(2);
  item.manaRegen = +item.manaRegen.toFixed(1);
  item.power = itemPower(item);
  return item;
}

export function itemDisplayName(it) {
  if (!it) return '空';
  return it.name + (it.enhance ? ' +' + it.enhance : '');
}

export function itemSummary(it) {
  const parts = [];
  if (it.dmg) parts.push('攻击+' + it.dmg);
  if (it.armor) parts.push('护甲+' + it.armor);
  if (it.hp) parts.push('生命+' + it.hp);
  if (it.mana) parts.push('法力+' + it.mana);
  if (it.manaRegen > 0.1) parts.push('回蓝+' + it.manaRegen.toFixed(1));
  if (it.crit > 0.005) parts.push('暴击+' + Math.round(it.crit * 100) + '%');
  if (it.spd > 0.005) parts.push('移速+' + Math.round(it.spd * 100) + '%');
  if (it.lifesteal > 0.005) parts.push('吸血+' + Math.round(it.lifesteal * 100) + '%');
  if (it.fireDmg > 0.01) parts.push('火伤+' + Math.round(it.fireDmg * 100) + '%');
  if (it.shockDmg > 0.01) parts.push('雷伤+' + Math.round(it.shockDmg * 100) + '%');
  if (it.frostDmg > 0.01) parts.push('冰伤+' + Math.round(it.frostDmg * 100) + '%');
  return parts.join('  ');
}

export function itemStatRows(it, compareTo) {
  if (!it) return [];
  const specs = [
    { key: 'dmg', label: '攻击力', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'armor', label: '护甲', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'hp', label: '最大生命', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'mana', label: '最大法力', fmt: v => '+' + Math.round(v), fmtD: d => (d > 0 ? '+' : '') + Math.round(d) },
    { key: 'manaRegen', label: '法力回复', fmt: v => '+' + v.toFixed(1) + '/s', fmtD: d => (d > 0 ? '+' : '') + d.toFixed(1) },
    { key: 'crit', label: '暴击率', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'spd', label: '攻移速', fmt: v => (v >= 0 ? '+' : '') + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
    { key: 'lifesteal', label: '生命偷取', fmt: v => '+' + Math.round(v * 100) + '%', fmtD: d => (d > 0 ? '+' : '') + Math.round(d * 100) + '%' },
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

export function recalcHeroStats(h, fullHeal = false) {
  if (!h) return;
  const oldMax = h.maxHp || 155;
  const oldManaMax = h.maxMana || 100;
  let dmg = 11 + (h.lvl - 1) * 4;
  let armor = 4 + (h.lvl - 1) * 2;
  let maxHp = 135 + (h.lvl - 1) * 24;
  let maxMana = 100 + (h.lvl - 1) * 8;
  let manaRegen = 5.5 + (h.lvl - 1) * 0.35;
  let crit = 0.08;
  let spd = 4.9;
  let lifesteal = 0;
  let skillBonus = 0;
  let fireDmg = 0, shockDmg = 0, frostDmg = 0;
  let cdr = 1.0;
  const powers = new Set();

  for (const slot of ['weapon', 'shield', 'armor', 'helm']) {
    const it = h.equip[slot];
    if (!it) continue;
    dmg += it.dmg || 0;
    armor += it.armor || 0;
    maxHp += it.hp || 0;
    maxMana += it.mana || 0;
    manaRegen += it.manaRegen || 0;
    crit += it.crit || 0;
    spd *= (1 + (it.spd || 0));
    lifesteal += it.lifesteal || 0;
    skillBonus += it.skillBonus || 0;
    fireDmg += it.fireDmg || 0;
    shockDmg += it.shockDmg || 0;
    frostDmg += it.frostDmg || 0;
    if (it.legendaryPower) {
      powers.add(it.legendaryPower);
      if (it.slot === 'armor' && it.legendaryPower === 'storm') cdr *= 0.78;
    }
  }

  const wp = h.equip.weapon;
  h.stats = {
    dmg: Math.round(dmg),
    armor: Math.round(armor),
    maxHp: Math.round(maxHp),
    maxMana: Math.round(maxMana),
    manaRegen: +manaRegen.toFixed(1),
    crit: Math.min(0.75, crit),
    critMul: powers.has('titan') ? 2.25 : 1.75,
    spd: clamp(spd, 4.0, 8.0),
    lifesteal: Math.min(0.35, lifesteal),
    skillBonus,
    fireDmg, shockDmg, frostDmg,
    cdr,
    reach: wp ? wp.reach : 2.05,
    powers,
    power: Math.round(dmg * 3 + armor * 2 + maxHp * 0.5 + crit * 120),
  };

  h.maxHp = h.stats.maxHp;
  h.maxMana = h.stats.maxMana;
  h.manaRegen = h.stats.manaRegen;
  if (fullHeal) {
    h.hp = h.maxHp;
    h.mana = h.maxMana;
  } else {
    h.hp = clamp(h.hp * (h.maxHp / oldMax), 1, h.maxHp);
    h.mana = clamp(h.mana * (h.maxMana / oldManaMax), 0, h.maxMana);
  }

  const I = KIT.item;
  if (I) {
    h.weapon = wp ? (I[wp.mesh] || I.blade) : I.blade;
    h.weaponTint = wp ? wp.tint : null;
    h.wScale = wp ? wp.wScale : 1.05;
    h.heavy = !!(wp && wp.heavy);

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
  const old = h.equip[item.slot];
  h.equip[item.slot] = item;
  if (fromBagIndex >= 0) h.bag.splice(fromBagIndex, 1);
  if (old) {
    if (h.bag.length < 16) h.bag.unshift(old);
    else {
      const dropped = h.bag.pop();
      G.gold += Math.max(8, Math.round(dropped.power * 0.25));
      h.bag.unshift(old);
    }
  }
  recalcHeroStats(h, false);
  BUS.emit('sfx', { name: 'buildDone', x: h.x, z: h.z, gain: 0.75, p: 0.4 });
  const rar = RARITY[item.rarity];
  fxTimed(4, h.x, h.y + 0.1, h.z, 3.6, 3.6, rar.rgb[0], rar.rgb[1], rar.rgb[2], 0.85, 0.45, { ground: true });
  addFloater(h.x, h.y + 1.9, h.z, '装备 ' + itemDisplayName(item), rar.color, 1.15);
}

export function pickupGroundLoot(index) {
  if (index < 0 || index >= G.loot.length) return false;
  const d = G.loot.splice(index, 1)[0];
  if (d) d.alive = false;
  const h = G.hero;
  if (!h || !d) return false;
  const cur = h.equip[d.item.slot];
  const shouldAuto = G.autoEquip !== false && (!cur || d.item.power >= cur.power);
  if (shouldAuto) {
    equipItem(d.item);
  } else if (h.bag.length < 16) {
    h.bag.unshift(d.item);
    BUS.emit('sfx', { name: 'coin', x: h.x, z: h.z, gain: 0.7, p: 0.5 });
    addFloater(h.x, h.y + 1.8, h.z, '入袋 ' + d.item.name, RARITY[d.item.rarity].color, 0.95);
  } else {
    const val = calcSalvageGold(d.item);
    G.gold += val;
    BUS.emit('sfx', { name: 'sell', x: h.x, z: h.z, gain: 0.65 });
    addFloater(h.x, h.y + 1.8, h.z, '背包已满 分解 +' + val + '金', '#f4c842', 0.95);
  }
  return true;
}

export function salvageItem(bagIndex) {
  const h = G.hero;
  if (!h || bagIndex < 0 || bagIndex >= h.bag.length) return;
  const it = h.bag.splice(bagIndex, 1)[0];
  const val = calcSalvageGold(it);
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
    if (it.rarity === 'common' || it.rarity === 'magic') {
      total += calcSalvageGold(it);
      h.bag.splice(i, 1);
      cnt++;
    }
  }
  if (cnt > 0) {
    G.gold += total;
    BUS.emit('sfx', { name: 'sell', x: h.x, z: h.z, gain: 0.8 });
    addFloater(h.x, h.y + 1.9, h.z, '分解 ' + cnt + ' 件 +' + total + '金', '#f4c842', 1.1);
  } else {
    BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.4 });
  }
}

export function gambleItem() {
  const h = G.hero;
  if (!h) return false;
  const cost = calcGambleCost(G.level);
  if (G.gold < cost) { BUS.emit('sfx', { name: 'uiDeny', x: h.x, z: h.z, gain: 0.6 }); return false; }
  G.gold -= cost;
  const r = rnd();
  const rar = r < 0.16 ? 'legendary' : (r < 0.60 ? 'rare' : 'magic');
  const item = rollItem(G.level, rar);
  const fx = G.forge ? G.forge.x : h.x;
  const fz = G.forge ? G.forge.z : h.z;
  const fy = G.forge ? G.forge.y : h.y;
  spawnLoot(fx + rr(-0.6, 0.6), fy + 0.4, fz + rr(0.6, 1.3), item);
  BUS.emit('sfx', { name: 'hammer', x: fx, z: fz, gain: 0.9, p: 0.6 });
  addFloater(h.x, h.y + 2.0, h.z, '打造出 ' + item.name, RARITY[rar].color, 1.2);
  return true;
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
  if (it.dmg) it.dmg = Math.round(it.dmg * 1.18 + 2);
  if (it.armor) it.armor = Math.round(it.armor * 1.18 + 1);
  if (it.hp) it.hp = Math.round(it.hp * 1.18 + 6);
  it.power = itemPower(it);
  recalcHeroStats(h, false);
  BUS.emit('sfx', { name: 'hammer', x: h.x, z: h.z, gain: 0.95, p: 0.8 });
  fxSparks(h.x, h.y + 1.0, h.z, 16, 4.5, 2.8, 2.1, 0.6, { size: 0.06 });
  addFloater(h.x, h.y + 2.0, h.z, '强化成功 ' + itemDisplayName(it), '#ffd260', 1.2);
  return true;
}
