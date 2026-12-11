// 搜打撤的界面：仓库、基地升级和悬赏面板、出发门与裂隙菜单、撤离读条、结算画面。
import { clamp } from '../core/util.js';
import { calcXpNext } from '../core/formulas.js';
import { BUS } from '../core/bus.js';
import { RARITY, SLOT_NAME, EQUIP_SLOTS, DATA_SOURCES } from '../data/items.js';
import { OPEN_DATA_META, OPEN_DATA_LICENSES } from '../data/license.js';
import {
  BASE_UPGRADES, upgradeCost, stashCapOf, BOUNTY_SLOTS, BOUNTY_REROLL, insuranceCost, PIONEER_PERKS, RIFT_KEY,
  SHOP_SUPPLIES, SHOP_REROLL_COST, SEAL_SHARD_REWARD, SEAL_BONUS_GOLD, SEAL_BONUS_XP,
} from '../data/camp.js';
import { RAID_MAPS, RAID_MAP_ORDER, TURBULENCE_META, isMapUnlocked, getRaidMap } from '../data/maps.js';
import { G, CAMP } from '../gameplay/state.js';
import {
  itemDisplayName, itemStatRows, salvageValue, BAG_CAP, itemBaseSize, bagUsedCells,
  isGearSlot, swapWeaponSlot, equipSecondaryWeapon,
} from '../gameplay/inventory.js';
import { SKILLS } from '../data/skills.js';
import {
  equipFromStash, unequipToStash, sellFromStash, sellAllJunkInStash, restoreLastLoadout,
  buyUpgrade, setStartFloor, departRaid, returnToCamp, stashFree, bountyDef, bountyDesc,
  rerollBounties, insureEquipped, equipSkillToSlot,
  buySupply, buyShopGear, rerollShop, ensureShopStock, insureAllCost, insureAllEquipped, selectRaidMap,
} from '../gameplay/camp.js';
import { currentQuest } from '../gameplay/quests.js';
import { riftOptions, beginExtract, useRiftDeep, formatClock, raidLeft, currentExtractTime, SEAL_HOLD_TIME } from '../gameplay/raid.js';
import { U, safeInsets, isCompact, isTouchHud, openItemMenu, itemIconName } from './context.js';
import {
  addHit, isHover, textC, pxText, drawPxIcon, drawGothicPanel, drawSocketFrame,
  drawFittedLines, drawWrappedText,
} from './primitives.js';

const SLOTS = EQUIP_SLOTS;
const CAMP_TABS = [
  { id: 'stash', label: '仓库' },
  { id: 'shop', label: '商人' },
  { id: 'bounty', label: '悬赏' },
  { id: 'upgrade', label: '升级' },
  { id: 'license', label: '许可' },
];
const mapNameOf = id => (id === 'turbulence' ? TURBULENCE_META.name : getRaidMap(id).name);
const STASH_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'weapon', label: '武器' },
  { id: 'defense', label: '防具' },
  { id: 'accessory', label: '饰品' },
  { id: 'high', label: '绿/金' },
  { id: 'junk', label: '杂物' },
  { id: 'supply', label: '补给' },
];

function matchStashFilter(it, filterId) {
  if (!it) return false;
  if (!filterId || filterId === 'all') return true;
  if (filterId === 'weapon') return it.slot === 'weapon' || it.slot === 'shield';
  if (filterId === 'defense') return it.slot === 'armor' || it.slot === 'helm' || it.slot === 'gloves' || it.slot === 'boots' || it.slot === 'belt';
  if (filterId === 'accessory') return it.slot === 'amulet' || it.slot === 'ring';
  if (filterId === 'high') return it.rarity === 'set' || it.rarity === 'legendary';
  if (filterId === 'junk') return it.slot === 'junk' || it.slot === 'quest';
  if (filterId === 'supply') return it.slot === 'consumable' || it.slot === 'skillbook';
  return true;
}

const click = () => BUS.emit('sfx', { name: 'uiClick', x: G.hero ? G.hero.x : 0, z: G.hero ? G.hero.z : 0, gain: 0.5 });
const itemColor = it => (it && RARITY[it.rarity] ? RARITY[it.rarity].color : '#ddd');

// 站在裂隙旁时看到的悬赏进度：已入库的进度加上这一局到目前的成绩。
function bountyLine() {
  const L = G.raidLog || {}, h = G.hero;
  const allItems = h ? (h.bag || []).concat(h.safe || []).filter(Boolean) : [];
  const live = {
    kills: Math.max(0, G.slain),
    guardians: L.guardians || 0,
    backstabs: L.backstabs || 0,
    visitedRed: L.visitedRed || 0,
    boxes: L.boxes || 0,
    boss: L.boss || 0,
    keyExit: L.keyExit || 0,
    floor: G.level + 1,
    gold: G.raidGold,
    raids: 0,
    junk: allItems.filter(it => it.slot === 'junk').length,
    legendaryGear: allItems.filter(it => it.rarity === 'legendary' && it.slot !== 'quest').length,
  };
  return (CAMP.bounties || []).map(b => {
    const def = bountyDef(b);
    const p = def.stat === 'floor' ? Math.max(b.prog, Math.min(live.floor, b.target)) : Math.min(b.target, b.prog + (live[def.stat] || 0));
    return def.name + ' ' + p + '/' + b.target;
  }).join(' · ');
}

// 统一风格的按钮。enabled 为 false 时画成灰的并且不响应点击。
function button(ctx, x, y, w, h, label, fn, o = {}) {
  const hov = isHover(x, y, w, h);
  const on = o.enabled !== false;
  drawGothicPanel(ctx, x, y, w, h, {
    border: !on ? '#3f3428' : (o.primary ? (hov ? '#ffe082' : '#d6993e') : (hov ? '#c9a45c' : '#6e522b')),
    topBg: !on ? 'rgba(20,17,22,0.95)' : (o.primary ? 'rgba(66,44,20,0.96)' : 'rgba(28,23,26,0.95)'),
    noRivets: true,
    glow: !!o.primary,
  });
  textC(ctx, label, x + w * 0.5, y + h * 0.5, o.size || 12.5, !on ? '#6f6353' : (o.primary ? '#ffe394' : '#e6d5b2'), 'center', '700');
  if (on) addHit(x, y, w, h, fn, null, o.pad ? { pad: o.pad } : null);
}

function closeButton(ctx, cx, cy, fn) {
  drawSocketFrame(ctx, cx, cy, 24, { active: isHover(cx, cy, 24, 24) });
  pxText(ctx, 'X', cx + 12, cy + 6, 1.15, '#e8c488', 'center');
  addHit(cx, cy, 24, 24, fn, null, { close: true, pad: 7 });
}

function dimScreen(ctx, r, g, b, a) {
  ctx.fillStyle = 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  ctx.fillRect(0, 0, U.W, U.H);
}

// 两列的物品名单，最多画 maxRows 行，多出来的归成一行。
function itemGrid(ctx, x, y, w, items, maxRows, dim) {
  const colW = Math.floor(w * 0.5);
  const shown = Math.min(items.length, maxRows * 2);
  ctx.save();
  if (dim) ctx.globalAlpha = 0.6;
  for (let i = 0; i < shown; i++) {
    const it = items[i];
    const col = i % 2, row = Math.floor(i / 2);
    textC(ctx, itemDisplayName(it), x + col * colW, y + row * 18, 10.5, itemColor(it), 'left', '600');
  }
  ctx.restore();
  if (items.length > shown) {
    textC(ctx, '…另有 ' + (items.length - shown) + ' 件', x, y + Math.min(maxRows - 1, Math.floor((shown - 1) / 2)) * 18 + 18, 10.5, '#8f826c', 'left');
  }
  return Math.min(maxRows, Math.ceil(shown / 2)) * 18 + (items.length > shown ? 18 : 0);
}

export function openCampTab(tab) {
  U.campTab = U.campTab === tab ? null : tab;
  U.campSel = null;
  U.campScroll = 0;
  U.campConfirm = null;
  U.campMissingSlots = null;
  U.licenseScroll = 0;
  U._listScroll = null;
  U.itemMenu = null;
  if (U.campTab) {
    U.invOpen = false;
    U.invConfirm = null;
    U.invMove = null;
    U.forgeOpen = false;
    U.worldMapOpen = false;
    U.riftSel = null;
    U.lootTarget = null;
    U.lootSel = null;
    U.lootScroll = 0;
  }
  click();
}

function drawCampHeaderTabs(ctx, px, py, pw, activeTab) {
  const tight = U.W < 760;
  let tx = px + (tight ? 72 : 102);
  const bw = tight ? 38 : 46, bh = 24, by = py + 10;
  for (const tb of CAMP_TABS) {
    const on = activeTab === tb.id;
    const hov = isHover(tx, by, bw, bh);
    drawGothicPanel(ctx, tx, by, bw, bh, {
      border: on ? '#ffe078' : (hov ? '#b8904a' : '#57432a'),
      topBg: on ? 'rgba(66, 44, 20, 0.96)' : 'rgba(22, 18, 22, 0.92)',
      noRivets: true,
    });
    textC(ctx, tb.label, tx + bw * 0.5, by + bh * 0.5, tight ? 10 : 11, on ? '#ffe394' : '#bfae8c', 'center', '700');
    addHit(tx, by, bw, bh, () => {
      if (U.campTab !== tb.id) {
        U.campTab = tb.id;
        U.campSel = null;
        U.campScroll = 0;
        U.campConfirm = null;
        U.campMissingSlots = null;
        U._listScroll = null;
        U.itemMenu = null;
        click();
      }
    });
    tx += bw + 4;
  }
}

// 仓库：左边是出发要带的，中间是仓库，右边是选中的东西和操作。
export function drawCampPanel(ctx) {
  const tab = U.campTab;
  if (!tab || G.scene !== 'camp' || !G.hero) return;
  dimScreen(ctx, 4, 3, 7, 0.74);
  addHit(0, 0, U.W, U.H, () => openCampTab(null));
  const sf = safeInsets();
  const pw = Math.min(900, U.W - sf[0] - sf[2] - 20), ph = Math.min(500, U.H - sf[1] - sf[3] - 16);
  const px = sf[0] + (U.W - sf[0] - sf[2] - pw) * 0.5, py = sf[1] + (U.H - sf[1] - sf[3] - ph) * 0.5;
  drawGothicPanel(ctx, px, py, pw, ph, { border: '#a37736', glow: true, cornerSize: 10 });
  addHit(px, py, pw, ph, () => {});
  const ly = py + 44, lh = ph - 56;
  const tight = U.W < 760;

  if (tab === 'license') {
    textC(ctx, '✦ 营地', px + 14, py + 22, 14.5, '#f5d284', 'left', '700');
    drawCampHeaderTabs(ctx, px, py, pw, tab);
    closeButton(ctx, px + pw - 32, py + 10, () => openCampTab(null));

    const rx = px + 14, rw = pw - 28;
    drawGothicPanel(ctx, rx, ly, rw, lh, { border: '#5c4627', noRivets: true });
    const wrapChars = Math.max(36, Math.floor((rw - 36) / (tight ? 8.5 : 9.8)));
    const lines = [];
    lines.push({ text: '开放数据来源与署名声明（更新日期 ' + OPEN_DATA_META.fetchedAt + '）', color: '#f5d284', size: 12, bold: true });
    for (const src of OPEN_DATA_META.sources) {
      lines.push({ text: '■ ' + src.name + ' [' + src.license + ']', color: '#9ef2b8', size: 11, bold: true });
      lines.push({ text: '  仓库: ' + src.repo + ' · commit ' + src.commit.slice(0, 12), color: '#b8aa92', size: 10 });
      lines.push({ text: '  用途: ' + src.usage, color: '#d8cbb2', size: 10 });
    }
    for (const lic of OPEN_DATA_LICENSES) {
      lines.push({ text: '── ' + lic.title + ' ──', color: '#ffd478', size: 11, bold: true });
      const raw = String(lic.body || '');
      for (let i = 0; i < raw.length; i += wrapChars) {
        lines.push({ text: raw.slice(i, i + wrapChars), color: '#cfc2ab', size: 10 });
      }
    }
    const rowStep = tight ? 16 : 18;
    const visLines = Math.max(4, Math.floor((lh - 42) / rowStep));
    const maxScroll = Math.max(0, lines.length - visLines);
    U.licenseScroll = clamp(U.licenseScroll | 0, 0, maxScroll);
    U._scrollArea = maxScroll > 0 ? { kind: 'license', x: rx, y: ly + 4, w: rw, h: lh - 32, step: rowStep, max: maxScroll } : null;
    for (let i = 0; i < visLines; i++) {
      const ln = lines[U.licenseScroll + i];
      if (!ln) break;
      textC(ctx, ln.text, rx + 14, ly + 16 + i * rowStep, ln.size, ln.color, 'left', ln.bold ? '700' : '400');
    }
    const page = isTouchHud() ? 5 : 2;
    button(ctx, rx + 12, ly + lh - 26, 36, 22, '▲', () => { U.licenseScroll -= page; }, { enabled: U.licenseScroll > 0, size: 10, pad: 5 });
    button(ctx, rx + rw - 48, ly + lh - 26, 36, 22, '▼', () => { U.licenseScroll += page; }, { enabled: U.licenseScroll < lines.length - visLines, size: 10, pad: 5 });
    textC(
      ctx,
      isTouchHud() ? '上下滑动或点 ▲▼ 翻阅完整 CC-BY 4.0 / ORC / MIT / OGL 1.0a 归属声明' : '滚轮或 ▲▼ 翻阅完整 CC-BY 4.0 / ORC / MIT / OGL 1.0a 归属声明',
      rx + rw * 0.5, ly + lh - 15, 9.5, '#8f826c', 'center'
    );
    return;
  }

  if (tab === 'bounty') {
    textC(ctx, '✦ 营地', px + 14, py + 22, 14.5, '#f5d284', 'left', '700');
    drawCampHeaderTabs(ctx, px, py, pw, tab);
    textC(ctx, '金币 ' + CAMP.gold, px + pw - 48, py + 22, 11.5, '#f2c85b', 'right', '700');
    closeButton(ctx, px + pw - 32, py + 10, () => openCampTab(null));
    const q = currentQuest();
    const rx = px + 14, rw = pw - 28;
    const tightH = lh < 290;
    const qH = tightH ? 42 : 54;
    // 主线任务栏置顶
    drawGothicPanel(ctx, rx, ly, rw, qH, { border: '#d6ab56', glow: !!q, noRivets: true });
    if (q) {
      textC(ctx, '主线第 ' + (CAMP.questIdx + 1) + ' 环 · ' + q.title, rx + 14, ly + (tightH ? 13 : 17), tightH ? 12 : 13, '#ffe28a', 'left', '700');
      textC(ctx, q.desc, rx + 14, ly + (tightH ? 29 : 37), tightH ? 10.5 : 11.5, '#e6d5b2', 'left');
    } else {
      textC(ctx, '✦ 第一期主线（前两章 9 环）已全部完成！', rx + 14, ly + qH * 0.5, 13, '#8ff2c0', 'left', '700');
    }
    const list = CAMP.bounties || [];
    const listTopY = ly + qH + 6;
    const rowH = Math.min(76, Math.floor(((py + ph - 50) - listTopY) / Math.max(1, BOUNTY_SLOTS)));
    const cardH = Math.max(36, rowH - 6);
    for (let i = 0; i < list.length; i++) {
      const b = list[i], def = bountyDef(b);
      const ry = listTopY + i * rowH;
      drawGothicPanel(ctx, rx, ry, rw, cardH, { border: '#4e3b24', noRivets: true });
      const titleY = ry + (cardH < 50 ? 12 : 18);
      textC(ctx, def.name, rx + 14, titleY, cardH < 50 ? 12 : 13, '#f0d89e', 'left', '700');
      textC(ctx, bountyDesc(b), rx + 96, titleY, cardH < 50 ? 10.5 : 11.5, '#cbb994', 'left');
      textC(ctx, '赏金 ' + b.pay + ' 金', rx + rw - 14, titleY, cardH < 50 ? 11 : 12, '#f2c85b', 'right', '700');
      const bx2 = rx + 14, by2 = ry + (cardH < 50 ? 23 : 32), bw2 = rw - 28, bh2 = cardH < 50 ? 7 : 10;
      ctx.fillStyle = '#09070b';
      ctx.fillRect(bx2, by2, bw2, bh2);
      ctx.fillStyle = '#c7933e';
      ctx.fillRect(bx2 + 1, by2 + 1, Math.max(0, (bw2 - 2) * Math.min(1, b.prog / b.target)), bh2 - 2);
      textC(ctx, b.prog + ' / ' + b.target, bx2 + bw2 * 0.5, ry + (cardH < 50 ? 36 : by2 - ry + bh2 + 12), cardH < 50 ? 9.5 : 10.5, '#e6d5b2', 'center', '600');
    }
    textC(ctx, '主线和悬赏均需活着撤离才算完成，在结算时自动领赏。', px + 34, py + ph - 30, 10.5, '#8f826c', 'left');
    button(ctx, px + pw - 14 - 180, py + ph - 46, 180, 32, '换一批 · ' + BOUNTY_REROLL + ' 金', () => { rerollBounties(); }, { enabled: CAMP.gold >= BOUNTY_REROLL });
    return;
  }

  if (tab === 'upgrade') {
    textC(ctx, '✦ 营地', px + 14, py + 22, 14.5, '#f5d284', 'left', '700');
    drawCampHeaderTabs(ctx, px, py, pw, tab);
    textC(ctx, '金币 ' + CAMP.gold, px + pw - 48, py + 22, 11.5, '#f2c85b', 'right', '700');
    closeButton(ctx, px + pw - 32, py + 10, () => openCampTab(null));
    const rx = px + 14, rw = pw - 28;
    if (lh < 340) {
      const colGap = 8;
      const colW = Math.floor((rw - colGap) * 0.5);
      const rows = Math.ceil(BASE_UPGRADES.length / 2);
      const rowH = Math.floor((lh - 22) / rows);
      const cardH = rowH - 5;
      for (let i = 0; i < BASE_UPGRADES.length; i++) {
        const def = BASE_UPGRADES[i], lv = CAMP.up[def.id] || 0;
        const col = i % 2, row = Math.floor(i / 2);
        const sx = rx + col * (colW + colGap);
        const ry = ly + row * rowH;
        drawGothicPanel(ctx, sx, ry, colW, cardH, { border: '#4e3b24', noRivets: true });
        const bw = Math.min(108, Math.floor(colW * 0.42));
        const bh = Math.max(22, Math.min(28, cardH - 12));
        const bx = sx + colW - bw - 8, by = ry + (cardH - bh) * 0.5;
        textC(ctx, def.name, sx + 10, ry + cardH * 0.34, 11.5, '#f0d89e', 'left', '700');
        textC(ctx, 'Lv.' + lv + '/' + def.max, bx - 8, ry + cardH * 0.34, 10, lv >= def.max ? '#ffd466' : '#bfae8c', 'right', '600');
        textC(ctx, def.per, sx + 10, ry + cardH * 0.72, 10, '#a89c86', 'left');
        if (lv >= def.max) {
          button(ctx, bx, by, bw, bh, '已满级', () => {}, { enabled: false, size: 9.5, pad: 3 });
        } else {
          const cost = upgradeCost(def, lv);
          button(ctx, bx, by, bw, bh, '升级 · ' + cost + ' 金', () => { buyUpgrade(def.id); }, { enabled: CAMP.gold >= cost, primary: true, size: 9.5, pad: 3 });
        }
      }
    } else {
      const rowH = Math.min(48, Math.floor((lh - 22) / BASE_UPGRADES.length));
      for (let i = 0; i < BASE_UPGRADES.length; i++) {
        const def = BASE_UPGRADES[i], lv = CAMP.up[def.id] || 0;
        const ry = ly + i * rowH;
        drawGothicPanel(ctx, rx, ry, rw, rowH - 6, { border: '#4e3b24', noRivets: true });
        textC(ctx, def.name, rx + 12, ry + (rowH - 6) * 0.34, 12, '#f0d89e', 'left', '700');
        textC(ctx, 'Lv.' + lv + '/' + def.max, rx + 150, ry + (rowH - 6) * 0.34, 11, lv >= def.max ? '#ffd466' : '#bfae8c', 'left', '600');
        textC(ctx, def.per, rx + 12, ry + (rowH - 6) * 0.72, 10.5, '#a89c86', 'left');
        const bw = 132, bh = Math.max(24, rowH - 16), bx = rx + rw - bw - 10, by = ry + (rowH - 6 - bh) * 0.5;
        if (lv >= def.max) {
          button(ctx, bx, by, bw, bh, '已满级', () => {}, { enabled: false });
        } else {
          const cost = upgradeCost(def, lv);
          button(ctx, bx, by, bw, bh, '升级 · ' + cost + ' 金', () => { buyUpgrade(def.id); }, { enabled: CAMP.gold >= cost, primary: true });
        }
      }
    }
    const nextPerk = PIONEER_PERKS.find(p => p.lvl > (CAMP.lvl || 1));
    const pioneerLine = nextPerk
      ? `开拓者 Lv.${CAMP.lvl || 1}（不加战斗属性）· 下级 Lv.${nextPerk.lvl} 解锁：${nextPerk.title}（${nextPerk.desc}）`
      : `开拓者 Lv.${CAMP.lvl || 1} 已满级（全部功能里程碑已解锁）`;
    textC(ctx, pioneerLine, px + pw * 0.5, py + ph - 16, 10.5, '#a9c8c0', 'center');
    return;
  }

  if (tab === 'shop') {
    ensureShopStock(false);
    const shardStr = (CAMP.sealShards || 0) > 0 ? (' · 碎片' + CAMP.sealShards) : '';
    textC(ctx, '✦ 营地', px + 14, py + 22, 14.5, '#f5d284', 'left', '700');
    drawCampHeaderTabs(ctx, px, py, pw, tab);
    textC(ctx, CAMP.gold + '金' + shardStr + ' · 仓库 ' + CAMP.stash.length + '/' + stashCapOf(CAMP.up, CAMP.lvl), px + pw - 44, py + 22, tight ? 10.5 : 11.5, '#f2c85b', 'right', '700');
    closeButton(ctx, px + pw - 32, py + 10, () => openCampTab(null));

    const gap = 10;
    const w1 = Math.floor((pw - 28 - gap) * 0.46), w2 = pw - 28 - gap - w1;
    const x1 = px + 14, x2 = x1 + w1 + gap;
    drawGothicPanel(ctx, x1, ly, w1, lh, { border: '#5c4627', noRivets: true });
    textC(ctx, '常驻军需补给', x1 + 10, ly + 16, 12, '#f0d89e', 'left', '700');
    textC(ctx, '直入仓库堆叠', x1 + w1 - 10, ly + 16, 9.5, '#8f826c', 'right');
    const supTop = ly + 30;
    const supRowH = Math.floor((lh - 38) / SHOP_SUPPLIES.length);
    const sBtnW = tight ? 64 : 78;
    const descChars = Math.max(12, Math.floor((w1 - 52 - sBtnW) / 9.5));
    for (let i = 0; i < SHOP_SUPPLIES.length; i++) {
      const s = SHOP_SUPPLIES[i];
      const ry = supTop + i * supRowH;
      const rh = supRowH - 4;
      drawGothicPanel(ctx, x1 + 6, ry, w1 - 12, rh, { border: '#463521', noRivets: true });
      const ico = itemIconName(s.kind === 'junk' ? { slot: 'junk', junk: s.junkId } : { slot: 'consumable', cid: s.cid });
      drawPxIcon(ctx, ico, x1 + 20, ry + rh * 0.5, 1.05);
      textC(ctx, s.name, x1 + 34, ry + rh * 0.34, tight ? 10.5 : 11, s.cid === 'oil_fire' ? '#ff9d5c' : (s.cid === 'oil_shock' ? '#70e2ff' : (s.cid === 'oil_frost' ? '#9cf2ff' : '#f0e2c6')), 'left', '700');
      const dStr = s.desc.length > descChars ? (s.desc.slice(0, descChars - 1) + '…') : s.desc;
      textC(ctx, dStr, x1 + 34, ry + rh * 0.72, 9, '#9e9078', 'left');
      const bh = Math.max(20, Math.min(26, rh - 8));
      button(ctx, x1 + w1 - sBtnW - 10, ry + (rh - bh) * 0.5, sBtnW, bh, s.price + ' 金', () => { buySupply(s.id); }, {
        enabled: CAMP.gold >= s.price, primary: s.id === 'riftKey', size: 10, pad: 3,
      });
    }

    drawGothicPanel(ctx, x2, ly, w2, lh, { border: '#5c4627', noRivets: true });
    textC(ctx, '巡回黑市 · 本次进货', x2 + 10, ly + 16, 12, '#8ff2dc', 'left', '700');
    textC(ctx, '撤离/死亡自动换货', x2 + w2 - 10, ly + 16, 9.5, '#8f826c', 'right');
    const stock = CAMP.shopStock || [];
    const cardTop = ly + 30;
    const cardH = Math.floor((lh - 70) / Math.max(1, stock.length));
    const gBtnW = tight ? 72 : 86;
    for (let i = 0; i < stock.length; i++) {
      const entry = stock[i];
      const ry = cardTop + i * cardH;
      const ch = cardH - 6;
      const it = entry.item;
      const rarCol = it && RARITY[it.rarity] ? RARITY[it.rarity].color : '#d9cbb2';
      drawGothicPanel(ctx, x2 + 6, ry, w2 - 12, ch, { border: entry.sold ? '#332b24' : '#57432a', noRivets: true });
      drawPxIcon(ctx, itemIconName(it), x2 + 24, ry + ch * 0.5, 1.35, entry.sold ? 0.35 : 1);
      const disp = it ? itemDisplayName(it) : (entry.name || '货物');
      textC(ctx, disp, x2 + 44, ry + ch * 0.32, tight ? 11 : 12, entry.sold ? '#6d6254' : rarCol, 'left', '700');
      let sub = '';
      if (entry.kind === 'skillbook') {
        const sk = SKILLS[entry.skillId];
        const learned = (CAMP.learnedSkills || []).includes(entry.skillId);
        const rank = (CAMP.skillRanks && CAMP.skillRanks[entry.skillId]) || 1;
        const descTxt = sk ? (typeof sk.desc === 'function' ? sk.desc(rank) : String(sk.desc || '')) : '解锁或提升主动技能';
        sub = descTxt.slice(0, 26) + (learned ? `（已学 Lv.${rank} → 可升级）` : '（未学习）');
      } else if (it) {
        sub = (SLOT_NAME[it.slot] || it.slot) + ' · ' + itemStatRows(it).slice(0, 2).map(r => r.label + r.valText).join(' · ');
      }
      const maxSub = Math.max(14, Math.floor((w2 - 64 - gBtnW) / 9));
      if (sub.length > maxSub) sub = sub.slice(0, maxSub - 1) + '…';
      textC(ctx, sub, x2 + 44, ry + ch * 0.70, 9.5, entry.sold ? '#5a5046' : '#bfb199', 'left');
      const canBuy = !entry.sold && CAMP.gold >= entry.price && stashFree() > 0;
      const bh = Math.max(22, Math.min(28, ch - 10));
      button(ctx, x2 + w2 - gBtnW - 10, ry + (ch - bh) * 0.5, gBtnW, bh, entry.sold ? '已售罄' : (entry.price + ' 金'), () => { buyShopGear(i); }, {
        enabled: canBuy, primary: !entry.sold && CAMP.gold >= entry.price, size: 10.5, pad: 3,
      });
    }
    button(ctx, x2 + 10, ly + lh - 30, w2 - 20, 22, '刷新黑市商品 · ' + SHOP_REROLL_COST + ' 金' + (stashFree() <= 0 ? ' (仓库已满)' : ''), () => { rerollShop(); }, {
      enabled: CAMP.gold >= SHOP_REROLL_COST, size: 10.5,
    });
    return;
  }

  const shardStr = (CAMP.sealShards || 0) > 0 ? (' · 碎片' + CAMP.sealShards) : '';
  textC(ctx, '✦ 营地', px + 14, py + 22, 14.5, '#f5d284', 'left', '700');
  drawCampHeaderTabs(ctx, px, py, pw, tab);
  textC(ctx, CAMP.gold + '金' + shardStr + ' · ' + CAMP.stash.length + '/' + stashCapOf(CAMP.up, CAMP.lvl), px + pw - 44, py + 22, tight ? 10.5 : 11.5, '#f2c85b', 'right', '700');
  closeButton(ctx, px + pw - 32, py + 10, () => openCampTab(null));

  const gap = 8;
  const cw1 = Math.floor((pw - 24 - gap * 2) * 0.28), cw2 = Math.floor((pw - 24 - gap * 2) * 0.40);
  const cw3 = pw - 24 - cw1 - cw2 - gap * 2;
  const x1 = px + 12, x2 = x1 + cw1 + gap, x3 = x2 + cw2 + gap;
  const h = G.hero;

  drawGothicPanel(ctx, x1, ly, cw1, lh, { border: '#5c4627', noRivets: true });
  textC(ctx, '携带装备 (10)', x1 + 8, ly + 13, 10.5, '#e8c67a', 'left', '700');
  button(ctx, x1 + cw1 - 58, ly + 4, 52, 17, '[X] 切武', () => {
    swapWeaponSlot();
    click();
  }, { size: 9 });

  const eqTop = ly + 24;
  const eqColGap = 3, eqRowGap = 3;
  const eqColW = Math.floor((cw1 - 12 - eqColGap) * 0.5);
  const eqH = Math.max(26, Math.min(44, Math.floor((lh - 74 - eqRowGap * 4) / 5)));
  const missingSet = new Set((U.campMissingSlots || []).map(m => m.slot));
  for (let i = 0; i < SLOTS.length; i++) {
    const sl = SLOTS[i];
    const col = i % 2, row = Math.floor(i / 2);
    const sx = x1 + 6 + col * (eqColW + eqColGap);
    const ry = eqTop + row * (eqH + eqRowGap);
    const it = h.equip ? h.equip[sl] : null;
    const sel = U.campSel && U.campSel.kind === 'equip' && U.campSel.slot === sl;
    const isMiss = missingSet.has(sl);
    const hov = isHover(sx, ry, eqColW, eqH);
    drawGothicPanel(ctx, sx, ry, eqColW, eqH, {
      border: sel ? '#ffe078' : (isMiss ? '#ff6b5c' : (it ? (RARITY[it.rarity]?.color || '#6a5330') : (hov ? '#8c6b32' : '#433421'))),
      topBg: sel ? 'rgba(52, 38, 20, 0.96)' : undefined,
      glow: sel || isMiss,
      noRivets: true,
    });
    if (it) {
      textC(ctx, (SLOT_NAME[sl] || sl) + (it.insured ? '·保' : ''), sx + 4, ry + eqH * 0.27, 8, it.insured ? '#8ff2c0' : '#a89c86', 'left');
      drawFittedLines(ctx, itemDisplayName(it), sx + eqColW * 0.5, ry + eqH * 0.68, eqColW - 6, 1, tight ? 9 : 9.5, itemColor(it), '700', 10);
    } else {
      textC(ctx, SLOT_NAME[sl] || sl, sx + eqColW * 0.5, ry + eqH * 0.34, 8.5, isMiss ? '#ff8e7a' : '#7a6c5b', 'center');
      textC(ctx, isMiss ? '缺失' : '空', sx + eqColW * 0.5, ry + eqH * 0.72, 8.5, isMiss ? '#ff8e7a' : '#4e4437', 'center');
    }
    addHit(sx, ry, eqColW, eqH, (btn) => {
      U.campSel = { kind: 'equip', slot: sl }; click();
      if (btn === 2 && it) openItemMenu({ where: 'equip', slot: sl });
    }, null, { slot: sl });
  }
  // 左下：技能配置（并排 Q/F 槽）+ 一键复原上次出战配装
  const learned = CAMP.learnedSkills || ['warcry'];
  const s2 = CAMP.skills[1] ? SKILLS[CAMP.skills[1].id] : null;
  const s3 = CAMP.skills[2] ? SKILLS[CAMP.skills[2].id] : null;
  const r2 = s2 && CAMP.skillRanks && CAMP.skillRanks[s2.id] > 1 ? ('·L' + CAMP.skillRanks[s2.id]) : '';
  const r3 = s3 && CAMP.skillRanks && CAMP.skillRanks[s3.id] > 1 ? ('·L' + CAMP.skillRanks[s3.id]) : '';
  const skBtnW = Math.floor((cw1 - 15) * 0.5);
  button(ctx, x1 + 6, ly + lh - 48, skBtnW, 20, 'Q:' + (s2 ? s2.name + r2 : '空'), () => {
    const cur = CAMP.skills[1] ? learned.indexOf(CAMP.skills[1].id) : -1;
    equipSkillToSlot(1, learned[(cur + 1) % learned.length]);
    click();
  }, { size: 9.5, enabled: learned.length > 0 });
  button(ctx, x1 + 9 + skBtnW, ly + lh - 48, skBtnW, 20, CAMP.lvl >= 3 ? ('F:' + (s3 ? s3.name + r3 : '空')) : 'F:3级锁', () => {
    const cur = CAMP.skills[2] ? learned.indexOf(CAMP.skills[2].id) : -1;
    equipSkillToSlot(2, learned[(cur + 1) % learned.length]);
    click();
  }, { size: 9.5, enabled: CAMP.lvl >= 3 && learned.length > 0 });
  const insAll = insureAllCost();
  const botW1 = Math.floor((cw1 - 15) * 0.56);
  const botW2 = cw1 - 15 - botW1;
  button(ctx, x1 + 6, ly + lh - 24, botW1, 20, '一键复原配装', () => {
    const res = restoreLastLoadout();
    U.campMissingSlots = res.missing && res.missing.length ? res.missing : null;
    if (res.missing && res.missing.length) {
      BUS.emit('ui:banner', { title: '缺件：' + res.missing.map(m => m.slotLabel).join('、'), dur: 2.2, danger: true });
    } else if (res.restored > 0) {
      BUS.emit('ui:banner', { title: '已复原 ' + res.restored + ' 件出战装备', dur: 1.8, danger: false });
    }
    click();
  }, { size: 9.5, enabled: !!CAMP.lastLoadout });
  button(ctx, x1 + 9 + botW1, ly + lh - 24, botW2, 20, insAll.count > 0 ? ('全保 ' + insAll.cost + '金') : '全部已保', () => {
    const res = insureAllEquipped();
    if (res.count > 0) BUS.emit('ui:banner', { title: '已为 ' + res.count + ' 件装备投保（-' + res.cost + '金）', dur: 1.8, danger: false });
  }, { size: 9.5, enabled: insAll.count > 0 && CAMP.gold >= insAll.cost });

  drawGothicPanel(ctx, x2, ly, cw2, lh, { border: '#5c4627', noRivets: true });
  // 仓库 1 行分类过滤栏
  const fGap = 2;
  const fW = Math.floor((cw2 - 12 - fGap * (STASH_FILTERS.length - 1)) / STASH_FILTERS.length);
  for (let i = 0; i < STASH_FILTERS.length; i++) {
    const fl = STASH_FILTERS[i];
    const fx = x2 + 6 + i * (fW + fGap), fy = ly + 5;
    const active = (U.campFilter || 'all') === fl.id;
    drawGothicPanel(ctx, fx, fy, fW, 19, {
      border: active ? '#ffe078' : '#4a3822',
      topBg: active ? 'rgba(66, 44, 20, 0.96)' : 'rgba(22, 18, 22, 0.9)',
      noRivets: true,
    });
    textC(ctx, fl.label, fx + fW * 0.5, fy + 9.5, tight ? 8.5 : 9, active ? '#ffe394' : '#a89c86', 'center', '700');
    addHit(fx, fy, fW, 19, () => {
      U.campFilter = fl.id;
      U.campScroll = 0;
      U.campConfirm = null;
      click();
    });
  }

  const stash = CAMP.stash;
  const filtered = [];
  for (let i = 0; i < stash.length; i++) {
    if (matchStashFilter(stash[i], U.campFilter)) filtered.push({ it: stash[i], idx: i });
  }
  const rowH = 23, listTop = ly + 28;
  const visible = Math.max(1, Math.floor((lh - listTop + ly - 30) / rowH));
  const maxStashScroll = Math.max(0, filtered.length - visible);
  U.campScroll = clamp(U.campScroll | 0, 0, maxStashScroll);
  U._scrollArea = maxStashScroll > 0 ? { kind: 'stash', x: x2 + 4, y: listTop, w: cw2 - 8, h: visible * rowH, step: rowH, max: maxStashScroll } : null;
  const selUid = U.campSel && U.campSel.kind === 'stash' ? U.campSel.uid : -1;
  for (let k = 0; k < visible; k++) {
    const entry = filtered[U.campScroll + k];
    if (!entry) break;
    const it = entry.it;
    const ry = listTop + k * rowH;
    const sel = it.uid === selUid;
    const hov = isHover(x2 + 6, ry, cw2 - 12, rowH - 3);
    if (sel || hov) {
      ctx.fillStyle = sel ? 'rgba(255, 214, 112, 0.16)' : 'rgba(255, 255, 255, 0.05)';
      ctx.fillRect(x2 + 6, ry, cw2 - 12, rowH - 3);
    }
    drawPxIcon(ctx, itemIconName(it), x2 + 18, ry + (rowH - 3) * 0.5, 1);
    textC(ctx, itemDisplayName(it), x2 + 32, ry + (rowH - 3) * 0.5, 10.5, itemColor(it), 'left', sel ? '700' : '600');
    const [sbw, sbh] = itemBaseSize(it);
    textC(ctx, sbw + '×' + sbh + ' · ' + salvageValue(it) + ' 金', x2 + cw2 - 14, ry + (rowH - 3) * 0.5, 9.5, '#a89c86', 'right');
    addHit(x2 + 6, ry, cw2 - 12, rowH - 3, (btn) => {
      U.campSel = { kind: 'stash', uid: it.uid }; U.campConfirm = null; click();
      // 右键：带到身上、卖出
      if (btn === 2) openItemMenu({ where: 'stash', uid: it.uid });
    }, null, { stash: it.uid });
  }
  if (!filtered.length) {
    textC(ctx, stash.length ? '该分类下暂无物品' : '仓库是空的，进裂隙搜点东西回来', x2 + cw2 * 0.5, ly + lh * 0.5, 11, '#756857', 'center');
  }
  // 触屏没有滚轮，支持上下滑动或点一下翻 4 行；中间放【卖杂物】（保留钥匙与首领核心）
  const page = isTouchHud() ? 4 : 1;
  button(ctx, x2 + 6, ly + lh - 26, 30, 22, '▲', () => { U.campScroll -= page; }, { enabled: U.campScroll > 0, pad: 5 });
  const junkCnt = stash.filter(x => x && x.slot === 'junk' && !x.questItem && !x.noSafe && x.junk !== RIFT_KEY.id).length;
  const armSellJunk = U.campConfirm === 'sellJunk' && junkCnt > 0;
  const armSellLabel = cw2 < 240 ? ('确认卖 ' + junkCnt + ' 件?') : ('再次点击确认卖 ' + junkCnt + ' 件杂物');
  button(ctx, x2 + 40, ly + lh - 26, cw2 - 80, 22, armSellJunk ? armSellLabel : ('卖杂物 (' + junkCnt + '件)'), () => {
    if (!armSellJunk) { U.campConfirm = 'sellJunk'; click(); return; }
    const res = sellAllJunkInStash();
    U.campConfirm = null;
    if (res.count > 0) BUS.emit('ui:banner', { title: '卖出 ' + res.count + ' 件杂物 +' + res.gold + ' 金', dur: 1.8, danger: false });
  }, { enabled: junkCnt > 0, primary: armSellJunk, size: 10 });
  button(ctx, x2 + cw2 - 36, ly + lh - 26, 30, 22, '▼', () => { U.campScroll += page; }, { enabled: U.campScroll < filtered.length - visible, pad: 5 });

  drawGothicPanel(ctx, x3, ly, cw3, lh, { border: '#6e522b', noRivets: true });
  let it = null, fromStash = false, stashIdx = -1, eqSlot = null;
  if (U.campSel && U.campSel.kind === 'stash') {
    stashIdx = stash.findIndex(x => x && x.uid === U.campSel.uid);
    if (stashIdx >= 0) { it = stash[stashIdx]; fromStash = true; }
  } else if (U.campSel && U.campSel.kind === 'equip') {
    eqSlot = U.campSel.slot;
    it = h.equip ? h.equip[eqSlot] : null;
  }
  if (!it) {
    textC(ctx, '点选仓库或身上的装备查看详情', x3 + cw3 * 0.5, ly + lh * 0.42, 11.5, '#877863', 'center');
    textC(ctx, '仓库里的东西阵亡不会丢', x3 + cw3 * 0.5, ly + lh * 0.51, 10.5, '#665a4a', 'center');
    return;
  }
  const isGear = isGearSlot(it.slot);
  const compareTo = fromStash && isGear && h.equip ? h.equip[it.slot] : null;
  const [sbw, sbh] = itemBaseSize(it);
  textC(ctx, itemDisplayName(it), x3 + 12, ly + 17, 13, itemColor(it), 'left', '700');
  const where = fromStash ? '仓库' : (eqSlot === 'weapon2' ? '副武器' : '带入中');
  const srcTag = it.source && DATA_SOURCES[it.source] ? (' · ' + DATA_SOURCES[it.source]) : '';
  textC(ctx, where + ' · ' + (RARITY[it.rarity] ? RARITY[it.rarity].name : '') + (SLOT_NAME[it.slot] || '') + ' · ' + sbw + '×' + sbh + '格' + (isGear ? ' · Lv.' + (it.ilvl || 1) : '') + srcTag, x3 + 12, ly + 35, 9.5, '#b8aa92', 'left');
  textC(ctx, '卖价 ' + salvageValue(it) + ' 金', x3 + cw3 - 12, ly + 35, 10, '#e8cb84', 'right', '700');
  let cy = ly + 52;
  if (compareTo) {
    textC(ctx, '对比带入: ' + itemDisplayName(compareTo), x3 + 12, cy, 9.5, '#8d806b', 'left');
    cy += 14;
  }
  const rows = itemStatRows(it, compareTo);
  const maxStatY = ly + lh - ((it.legendaryDesc || it.setId) ? 74 : 54);
  for (let i = 0; i < rows.length && cy < maxStatY; i++) {
    textC(ctx, rows[i].label, x3 + 12, cy, 10.5, '#bfb199', 'left');
    textC(ctx, rows[i].valText, x3 + cw3 - (rows[i].deltaText ? 56 : 12), cy, 10.5, '#f0e2c6', 'right', '600');
    if (rows[i].deltaText) textC(ctx, rows[i].deltaText, x3 + cw3 - 12, cy, 10.5, rows[i].delta > 0 ? '#6ef293' : '#ff6b6b', 'right', '700');
    cy += 16;
  }
  if (it.legendaryDesc) drawWrappedText(ctx, '★ 特效: ' + it.legendaryDesc, x3 + 12, cy, cw3 - 24, 13, 10, '#ff9f4d');
  else if (it.setId) {
    const cnt = (h.stats && h.stats.setCounts && h.stats.setCounts[it.setId]) || 0;
    drawWrappedText(ctx, '套装(' + cnt + '/5) 2件:' + (it.setDesc2 || '') + ' · 4件:' + (it.setDesc4 || ''), x3 + 12, cy, cw3 - 24, 13, 9.5, cnt >= 2 ? '#64e898' : '#7ea892');
  }
  const bH = 30, bY = ly + lh - bH - 8;
  const val = salvageValue(it);
  if (fromStash) {
    if (it.slot === 'skillbook') {
      const skId = it.skillId;
      const isLearned = skId && (CAMP.learnedSkills || []).includes(skId);
      const rank = (CAMP.skillRanks && CAMP.skillRanks[skId]) || (isLearned ? 1 : 0);
      const learnLbl = !isLearned ? '学习技能' : (rank >= 5 ? '已满级 Lv.5' : ('升级 Lv.' + rank + '→' + (rank + 1)));
      const w1 = Math.floor((cw3 - 28) * 0.55);
      button(ctx, x3 + 10, bY, w1, bH, learnLbl, () => { equipFromStash(stashIdx); click(); }, { primary: rank < 5, enabled: rank < 5 });
      button(ctx, x3 + 16 + w1, bY, cw3 - 26 - w1, bH, '卖出 +' + val, () => { sellFromStash(stashIdx); click(); });
    } else if (it.slot === 'consumable') {
      button(ctx, x3 + 10, bY, cw3 - 20, bH, '卖出 +' + val + ' 金', () => { sellFromStash(stashIdx); click(); }, { primary: true });
      const cHint = it.cid === 'arrow' ? '需装备【猎人短弓】发射 · 铁砧可锻造短弓' : '出发时自动带入局内快捷栏使用';
      drawFittedLines(ctx, cHint, x3 + cw3 * 0.5, bY - 12, cw3 - 16, 1, 9.5, '#9ec9b0', '600', 11);
    } else if (it.slot === 'quest' || it.questItem) {
      textC(ctx, '任务核心不可出售或拆解', x3 + cw3 * 0.5, bY + 8, 10, '#f2b866', 'center');
    } else if (it.slot === 'junk') {
      button(ctx, x3 + 10, bY, cw3 - 20, bH, '卖出 +' + val + ' 金', () => { sellFromStash(stashIdx); click(); }, { primary: true });
      textC(ctx, '材料只能卖钱，带回营地才算你的', x3 + cw3 * 0.5, bY - 12, 9.5, '#8f826c', 'center');
    } else if (it.slot === 'weapon') {
      const w1 = Math.floor((cw3 - 28) * 0.36);
      const w2 = Math.floor((cw3 - 28) * 0.32);
      const w3 = cw3 - 28 - w1 - w2;
      button(ctx, x3 + 10, bY, w1, bH, compareTo ? '换主武' : '装主武', () => { equipFromStash(stashIdx); click(); }, { primary: true, size: 11 });
      button(ctx, x3 + 14 + w1, bY, w2, bH, '装副武', () => { equipSecondaryWeapon(it, stashIdx); click(); }, { size: 11 });
      button(ctx, x3 + 18 + w1 + w2, bY, w3, bH, '+' + val, () => { sellFromStash(stashIdx); click(); }, { size: 11 });
    } else {
      const w1 = Math.floor((cw3 - 28) * 0.55);
      button(ctx, x3 + 10, bY, w1, bH, compareTo ? '换到身上' : '带在身上', () => { equipFromStash(stashIdx); click(); }, { primary: true });
      button(ctx, x3 + 16 + w1, bY, cw3 - 26 - w1, bH, '卖出 +' + val, () => { sellFromStash(stashIdx); click(); });
    }
  } else {
    // 带在身上的装备：放回仓库，或者花点钱投保（阵亡后赔回）
    const w1 = Math.floor((cw3 - 32) * 0.5);
    button(ctx, x3 + 10, bY, w1, bH, '放回仓库', () => { unequipToStash(eqSlot); U.campSel = null; click(); }, { enabled: stashFree() > 0 });
    const cost = insuranceCost(it, CAMP.lvl);
    button(ctx, x3 + 16 + w1, bY, cw3 - 26 - w1, bH, it.insured ? '已投保' : ('投保 ' + cost + ' 金'), () => { insureEquipped(eqSlot); click(); }, { enabled: !it.insured && CAMP.gold >= cost });
    drawFittedLines(ctx, it.insured ? '这件装备这一局阵亡也会赔回仓库' : '投保后阵亡时这件装备会赔回仓库，只管一局', x3 + cw3 * 0.5, bY - 12, cw3 - 16, 1, 9.5, '#8ff2c0', '600', 11);
  }
}

function drawWrappedTextSafe(ctx, str, x, y, w) {
  // 不引入额外的绘制原语：一行放不下就截断
  let line = str;
  if (line.length > Math.floor(w / 11)) line = line.slice(0, Math.max(2, Math.floor(w / 11) - 1)) + '…';
  textC(ctx, line, x, y + 6, 10, '#ff9f4d', 'left');
}

// 站在裂隙旁按 E / 交互弹出的选择：撤离还是深入（营地里是出发）。
export function drawRiftMenu(ctx) {
  const t = U.riftSel;
  if (!t) return;
  const opt = riftOptions(t);
  if (!opt) { U.riftSel = null; return; }
  const sf = safeInsets();
  const pw = Math.min(460, U.W - sf[0] - sf[2] - 24), ph = Math.min(290, U.H - sf[1] - sf[3] - 16);
  const px = sf[0] + (U.W - sf[0] - sf[2] - pw) * 0.5, py = sf[1] + (U.H - sf[1] - sf[3] - ph) * 0.5;
  const closeRift = () => { U.riftSel = null; click(); };
  const touch = isTouchHud();
  const tight = ph < 275;

  if (G.scene === 'camp') {
    // 站在出发门前：选择出战地图，查看危险度/遗骸提示，确认出发
    const mw = Math.min(540, U.W - sf[0] - sf[2] - 24), mh = Math.min(336, U.H - sf[1] - sf[3] - 16);
    const mpx = sf[0] + (U.W - sf[0] - sf[2] - mw) * 0.5, mpy = sf[1] + (U.H - sf[1] - sf[3] - mh) * 0.5;
    const selId = CAMP.selectedMap || 'ashen_edge';
    const selMeta = selId === 'turbulence' ? TURBULENCE_META : getRaidMap(selId);
    const mtight = mh < 320;
    dimScreen(ctx, 4, 3, 7, 0.6);
    addHit(0, 0, U.W, U.H, closeRift);
    drawGothicPanel(ctx, mpx, mpy, mw, mh, { border: '#5fd0c0', glow: true, cornerSize: 10 });
    addHit(mpx, mpy, mw, mh, () => {});
    closeButton(ctx, mpx + mw - 32, mpy + 10, closeRift);
    textC(ctx, '✦ 出发门 · 战区选择 ✦', mpx + mw * 0.5, mpy + 22, 17, '#8ff2dc', 'center', '700');
    textC(ctx, '每局限时 ' + Math.round(G.raidLimit / 60) + ' 分钟 · 搜到的东西带回基地才算你的', mpx + mw * 0.5, mpy + 42, 10.5, '#a9c8c0', 'center');
    textC(ctx, selMeta.name + ' · ' + selMeta.desc, mpx + mw * 0.5, mpy + 58, 10, '#d8cbb2', 'center');

    // 4张战区卡片从 mpy+70 开始，确保 U.H=375 时 (U.W*0.5, U.H*0.5-105) 保持在非交互顶部区域
    const cGap = 6, cardTop = mpy + 70, cardH = mtight ? 60 : 66;
    const cardW = Math.floor((mw - 28 - cGap * 3) / 4);
    for (let i = 0; i < RAID_MAP_ORDER.length; i++) {
      const id = RAID_MAP_ORDER[i];
      const meta = id === 'turbulence' ? TURBULENCE_META : (RAID_MAPS[id] || getRaidMap(id));
      const unlocked = isMapUnlocked(id, CAMP);
      const active = selId === id;
      const cx = mpx + 14 + i * (cardW + cGap);
      const hov = isHover(cx, cardTop, cardW, cardH);
      drawGothicPanel(ctx, cx, cardTop, cardW, cardH, {
        border: active ? '#ffe078' : (!unlocked ? '#382e26' : (hov ? '#8cd6c4' : '#57432a')),
        topBg: active ? 'rgba(64,44,20,0.96)' : (unlocked ? 'rgba(20,18,24,0.94)' : 'rgba(14,12,16,0.94)'),
        glow: active,
        noRivets: true,
      });
      textC(ctx, meta.name, cx + cardW * 0.5, cardTop + 15, mtight ? 10.5 : 11.5, unlocked ? (active ? '#ffe394' : '#e8dcc4') : '#6e6254', 'center', '700');
      textC(ctx, meta.riskLabel || '标准', cx + cardW * 0.5, cardTop + 32, 9.5, unlocked ? (meta.riskCol || '#8ff2c0') : '#5d5246', 'center', '700');
      const corpseHere = CAMP.corpse && CAMP.corpse.mapId === id;
      const tagTxt = corpseHere ? '⚠ 遗骸待取' : (unlocked ? (meta.bossName ? ('Boss:' + meta.bossName) : '已解锁') : (meta.unlockDesc || '未解锁'));
      const tagCol = corpseHere ? '#5cf2ff' : (unlocked ? '#9ec8b8' : '#8a6c5a');
      drawFittedLines(ctx, tagTxt, cx + cardW * 0.5, cardTop + cardH - 13, cardW - 8, 1, 8.5, tagCol, corpseHere ? '700' : '600', 10);
      if (unlocked) addHit(cx, cardTop, cardW, cardH, () => { selectRaidMap(id); click(); });
    }

    const corpseInfo = CAMP.corpse
      ? ('⚠ 你在上局【' + mapNameOf(CAMP.corpse.mapId) + '】留有遗骸，进该图可取回战利品（仅保留 1 局）')
      : ('当前首领：' + (selMeta.bossName || '随机双头目') + ' · 危险度：' + (selMeta.riskLabel || '标准'));
    textC(ctx, corpseInfo, mpx + mw * 0.5, cardTop + cardH + 14, 10, CAMP.corpse ? '#5cf2ff' : '#9e9078', 'center', CAMP.corpse ? '700' : '400');

    const btnY = cardTop + cardH + 26;
    button(ctx, mpx + 20, btnY, mw - 40, 40, '进入战区 · ' + selMeta.name + (touch ? '' : '  [1]'), () => { U.riftSel = null; click(); departRaid(); }, { primary: true, size: 14.5 });
    const lines = [
      '背包和保险箱清空，只带身上装备与仓库药水/涂油/箭矢。',
      '普通撤离会招来拦截怪；钥匙近道静默；封印祭坛需守点 16 秒。',
      '阵亡会掉落未投保装备与背包，保险箱和已投保装备安全带回。',
    ];
    for (let i = 0; i < lines.length; i++) textC(ctx, lines[i], mpx + mw * 0.5, btnY + 52 + i * (mtight ? 13 : 15), 9.8, '#b8b09c', 'center');
    button(ctx, mpx + mw * 0.5 - 64, mpy + mh - 32, 128, 24, touch ? '暂不出发' : '离开  [Esc]', closeRift, { size: 11, pad: 4 });
    return;
  }

  dimScreen(ctx, 4, 3, 7, 0.6);
  addHit(0, 0, U.W, U.H, closeRift);
  drawGothicPanel(ctx, px, py, pw, ph, { border: opt.isSeal ? '#ffb84d' : '#5fd0c0', glow: true, cornerSize: 10 });
  addHit(px, py, pw, ph, () => {});
  closeButton(ctx, px + pw - 32, py + 10, closeRift);
  textC(ctx, '✦ ' + opt.name + ' ✦', px + pw * 0.5, py + 24, 17, opt.isSeal ? '#ffd175' : '#8ff2dc', 'center', '700');
  textC(ctx, '第 ' + (G.level + 1) + ' 层 · 剩余 ' + formatClock(raidLeft()) + ' · 背包 ' + (G.hero ? bagUsedCells(G.hero.bag) : 0) + '/' + BAG_CAP + '格', px + pw * 0.5, py + 44, 11, '#a9c8c0', 'center');
  // 这一局到目前的成绩和悬赏进度，方便决定是走是留
  textC(ctx, '本局：击杀 ' + G.slain + ' · 开箱 ' + ((G.raidLog && G.raidLog.boxes) || 0) + ' · 背包材料 ' + (G.hero ? G.hero.bag.filter(it => it.slot === 'junk').length : 0) + ' · 金币 ' + G.gold, px + pw * 0.5, py + 60, 10.5, '#a9c8c0', 'center');
  textC(ctx, '悬赏：' + bountyLine(), px + pw * 0.5, py + 76, 10, '#c0b8a4', 'center');

  const bw = pw - 40, bx = px + 20;
  const b1 = py + (tight ? 84 : 88), bh1 = tight ? 36 : 40;
  const b1Label = opt.isSeal
    ? (opt.sealActive ? '封印仪式进行中 · 请留在 8m 光环内' : ('启动封印仪式 (守点 ' + SEAL_HOLD_TIME + 's)' + (touch ? '' : '  [1]')))
    : ('撤离回基地' + (touch ? '' : '  [1]'));
  button(ctx, bx, b1, bw, bh1, b1Label, () => { U.riftSel = null; beginExtract(t); }, { primary: true, enabled: opt.canExtract, size: opt.isSeal ? 13 : 14 });
  if (opt.extractHint) textC(ctx, opt.extractHint, px + pw * 0.5, b1 + bh1 + 10, 10, opt.canExtract ? (opt.isSeal ? '#ffd175' : '#8ff2c0') : '#ff9a7a', 'center');
  textC(ctx, opt.isSeal
    ? '守点期间可在 8m 光环内自由走位迎敌，出圈暂停进度。'
    : ('原地读条 ' + currentExtractTime() + ' 秒：移动取消，受击回退 1.5 秒，重击打断。'),
    px + pw * 0.5, b1 + bh1 + 23, 10, '#8f826c', 'center');

  const b2 = b1 + bh1 + (tight ? 34 : 38), bh2 = tight ? 32 : 36;
  button(ctx, bx, b2, bw, bh2, '深入第 ' + opt.nextFloor + ' 层' + (touch ? '' : '  [2]'), () => { U.riftSel = null; useRiftDeep(t); }, { enabled: opt.canDeep, size: 14 });
  const deepMsg = opt.canDeep ? (opt.deepHint || '更难的怪，更好的掉落，计时重新开始。') : (opt.deepHint || '当前版本暂未开放（一局一撤）');
  textC(ctx, deepMsg, px + pw * 0.5, b2 + bh2 + 10, 10.5, (opt.deepHint && !opt.canDeep) ? '#ff9a7a' : '#8f826c', 'center');
  button(ctx, px + pw * 0.5 - 64, py + ph - 32, 128, 24, touch ? '关闭 / 离开' : '离开  [Esc]', closeRift, { size: 11, pad: 4 });
}

// 撤离读条或封印祭坛守点充能条：画在角色下方。
export function drawExtractBar(ctx) {
  const seal = G.extracting <= 0
    ? ((G.exits || []).find(e => e && e.alive && e.kind === 'seal' && e.active) || (G.sealExitActive && G.sealExitActive.active ? G.sealExitActive : null))
    : null;
  if (G.extracting <= 0 && !seal) return;
  const w = 240, h = 14, x = U.W * 0.5 - w * 0.5, y = U.H * 0.5 + 72;
  if (G.extracting > 0) {
    const u = clamp(1 - G.extracting / currentExtractTime(), 0, 1);
    drawGothicPanel(ctx, x - 8, y - 8, w + 16, h + 36, { border: '#5cf0a0', glow: true, noRivets: true });
    ctx.fillStyle = '#07110c';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#5cf0a0';
    ctx.fillRect(x + 1, y + 1, (w - 2) * u, h - 2);
    textC(ctx, '撤离中 ' + G.extracting.toFixed(1) + 's · 不要移动', x + w * 0.5, y + h + 11, 11, '#c8ffe4', 'center', '700');
  } else if (seal) {
    const dur = Math.max(0.1, seal.holdDur || SEAL_HOLD_TIME);
    const holdT = clamp(seal.holdT || 0, 0, dur);
    const u = clamp(holdT / dur, 0, 1);
    const inRing = seal.inRing !== false;
    drawGothicPanel(ctx, x - 8, y - 8, w + 16, h + 36, { border: inRing ? '#ffb84d' : '#ff6b5c', glow: true, noRivets: true });
    ctx.fillStyle = '#140e06';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = inRing ? '#ffbe4a' : '#b85a48';
    ctx.fillRect(x + 1, y + 1, (w - 2) * u, h - 2);
    const lbl = inRing
      ? ('封印充能 ' + holdT.toFixed(1) + '/' + dur + 's · 留在 8m 圈内迎敌')
      : ('⚠ 已出 8m 圈 · 进度暂停 ' + holdT.toFixed(1) + '/' + dur + 's');
    textC(ctx, lbl, x + w * 0.5, y + h + 11, 10.5, inRing ? '#ffe5a3' : '#ff9a88', 'center', '700');
  }
}

// 一局结束：撤离带回了什么，或者阵亡丢了什么。
export function drawRaidResult(ctx) {
  const r = G.result;
  if (!r || G.scene !== 'result') return;
  const ok = r.kind === 'extract';
  const animT = U._resultRef === r ? (U._resultAnimT || 0) : 99;
  const animP = clamp(animT / 1.15, 0, 1);
  const ease = 1 - Math.pow(1 - animP, 3);
  dimScreen(ctx, ok ? 4 : 14, ok ? 8 : 4, ok ? 7 : 6, 0.72);
  addHit(0, 0, U.W, U.H, () => {
    if (U._resultRef === r && (U._resultAnimT || 0) < 1.4) U._resultAnimT = 99;
  });
  const sf = safeInsets();
  const pw = Math.min(620, U.W - sf[0] - sf[2] - 24), ph = Math.min(470, U.H - sf[1] - sf[3] - 16);
  const px = sf[0] + (U.W - sf[0] - sf[2] - pw) * 0.5, py = sf[1] + (U.H - sf[1] - sf[3] - ph) * 0.5;
  drawGothicPanel(ctx, px, py, pw, ph, { border: ok ? '#5cf0a0' : '#bd3333', glow: true });
  textC(ctx, ok ? '✦ 撤离成功 ✦' : '陨落在第 ' + r.floor + ' 层', px + pw * 0.5, py + 32, ok ? 24 : 26, ok ? '#8ff2c0' : '#ff6868', 'center', '700');
  if (ok && r.grade) {
    const gCol = r.grade === 'S' ? '#ffe066' : (r.grade === 'A' ? '#8ff29c' : (r.grade === 'B' ? '#70d6ff' : '#c8bda8'));
    drawGothicPanel(ctx, px + pw - 86, py + 16, 62, 34, { border: gCol, glow: r.grade === 'S', noRivets: true });
    textC(ctx, r.grade + ' 级', px + pw - 55, py + 33, 15, gCol, 'center', '700');
  }
  textC(ctx, '用时 ' + formatClock(r.time) + ' · 击杀 ' + r.kills + ' · 等级 Lv.' + r.lvl + ' · 抵达第 ' + r.floor + ' 层', px + pw * 0.5, py + 60, 12, '#d9cbb2', 'center');

  let cy = py + 86;
  const listX = px + 34, listW = pw - 68;
  const bottom = py + ph - 78; // 按钮上方（留出提示文字行）
  if (ok) {
    const shownVal = Math.round((r.raidValue || 0) * ease);
    const shownGold = Math.round((r.gold || 0) * ease);
    const shownXp = Math.round((r.xpGain || 0) * ease);
    const greedTxt = r.greedBonusPct > 0 ? (' (胆识+' + r.greedBonusPct + '%)') : '';
    textC(ctx, '总值 ' + shownVal + ' · 金币 +' + shownGold + ' · 开拓者经验 +' + shownXp + greedTxt + (r.leveled ? (' (升级 Lv.' + r.lvl + '!)') : ''), px + 34, cy, 11.5, '#f2c85b', 'left', '700');
    cy += 18;
    const xpNext = Math.max(1, calcXpNext(r.lvl || 1));
    const curXp = Math.min(xpNext, CAMP.xp || 0);
    const xpFill = clamp((curXp / xpNext) * ease, 0, 1);
    const barW = Math.max(120, Math.min(280, listW - 125));
    ctx.fillStyle = '#09070b';
    ctx.fillRect(listX, cy - 3, barW, 8);
    const xg = ctx.createLinearGradient(listX, cy - 3, listX + barW, cy + 5);
    xg.addColorStop(0, '#f0c456');
    xg.addColorStop(1, '#ffe994');
    ctx.fillStyle = xg;
    ctx.fillRect(listX + 1, cy - 2, Math.max(0, (barW - 2) * xpFill), 6);
    ctx.strokeStyle = r.leveled ? '#8ff2c0' : '#634926';
    ctx.lineWidth = 1;
    ctx.strokeRect(listX, cy - 3, barW, 8);
    textC(ctx, 'Lv.' + (r.lvl || 1) + '  ' + Math.round(curXp * ease) + '/' + xpNext + (r.leveled ? ' · 升级!' : ''), listX + barW + 8, cy + 1, 10, r.leveled ? '#8ff2c0' : '#cbb994', 'left', '600');
    cy += 16;
    if (r.viaSeal || r.sealShards > 0) {
      textC(ctx, '封印守点奖：+' + (r.sealGold || 0) + ' 金 · +' + (r.sealXp || 0) + ' 经验 · 裂隙碎片 +' + (r.sealShards || 0), listX, cy, 11, '#ffd175', 'left', '700');
      cy += 18;
    }
    if (r.unlockedMaps && r.unlockedMaps.length) {
      textC(ctx, '解锁新战区：' + r.unlockedMaps.map(id => mapNameOf(id)).join(' / '), listX, cy, 11.5, '#5cf2ff', 'left', '700');
      cy += 18;
    }
    if (r.unlockedPerks && r.unlockedPerks.length) {
      const unlockTxt = r.unlockedPerks.map(p => `${p.title}（${p.desc}）`).join(' / ');
      textC(ctx, '新里程碑：' + unlockTxt, listX, cy, 11.5, '#8ff2c0', 'left', '700');
      cy += 20;
    }
    if (r.questDone) {
      textC(ctx, '主线完成：' + r.questDone.title + '（' + r.questDone.notes.join('，') + '）', listX, cy, 12, '#ffe28a', 'left', '700');
      cy += 20;
    }
    const rowsLeft = Math.floor((bottom - cy - 20 * ((r.bounties || []).length)) / 18);
    const visKept = animT >= 1.4
      ? r.kept
      : r.kept.slice(0, Math.min(r.kept.length, Math.max(0, Math.floor((animT - 0.12) * 16))));
    if (r.kept.length) {
      if (visKept.length) cy += itemGrid(ctx, listX, cy, listW, visKept, Math.max(1, Math.min(8, rowsLeft)), false) + 6;
    } else {
      textC(ctx, '这次什么都没带回来', listX, cy, 11, '#8f826c', 'left');
      cy += 24;
    }
    for (const b of r.bounties || []) {
      textC(ctx, '悬赏完成：' + b.name + ' · 赏金 +' + b.pay + ' 金', listX, cy, 12, '#8ff2dc', 'left', '700');
      cy += 20;
    }
    if (r.floor >= CAMP.unlockedFloor && cy < bottom) {
      textC(ctx, '已解锁起始层：第 ' + (CAMP.unlockedFloor + 1) + ' 层', listX, cy, 11, '#8ff2dc', 'left', '600');
    }
    if (animT < 1.4) {
      textC(ctx, '点击任意处跳过结算动画', px + pw * 0.5, py + ph - 70, 10, '#8f826c', 'center');
    }
  } else {
    textC(ctx, '丢掉 ' + r.lost.length + ' 件东西和 ' + r.goldLost + ' 金币', px + 34, cy, 12.5, '#ff9a7a', 'left', '700');
    cy += 22;
    const resvIns = (r.insured || []).length ? 42 : 0;
    const resvSafe = 40;
    const lostBudget = Math.max(1, Math.floor((bottom - cy - resvIns - resvSafe) / 18));
    if (r.lost.length) cy += itemGrid(ctx, listX, cy, listW, r.lost, Math.min(5, lostBudget), true) + 6;
    if ((r.insured || []).length) {
      const insBudget = Math.max(1, Math.floor((bottom - cy - 22 - resvSafe) / 18));
      textC(ctx, '投保赔回了 ' + r.insured.length + ' 件', px + 34, cy, 12.5, '#8ff2c0', 'left', '700');
      cy += 22;
      cy += itemGrid(ctx, listX, cy, listW, r.insured, Math.min(3, insBudget), false) + 4;
    }
    if (cy <= bottom - 18) {
      textC(ctx, '保险箱带回了 ' + r.safe.length + ' 件', px + 34, cy, 12.5, '#8ff2c0', 'left', '700');
      cy += 22;
      const safeBudget = Math.max(1, Math.floor((bottom - cy) / 18));
      if (r.safe.length && cy <= bottom) cy += itemGrid(ctx, listX, cy, listW, r.safe, Math.min(3, safeBudget), false);
      else if (!r.safe.length) { textC(ctx, '保险箱是空的。下次把最值钱的东西放进去', listX, cy, 10.5, '#8f826c', 'left'); }
    }
    textC(ctx, r.hasCorpse
      ? '⚠ 下局重返该战区可沿青色信标拾回部分遗骸战利品（仅保留 1 局）'
      : '等级和技能还在，回营地重新武装',
      px + 34, py + ph - 70, 11, r.hasCorpse ? '#5cf2ff' : '#a9c8c0', 'left');
  }

  let junkGold = 0;
  if (ok) {
    for (const it of CAMP.stash || []) {
      if (!it || it.slot !== 'junk' || it.questItem || it.noSafe || it.junk === RIFT_KEY.id) continue;
      junkGold += salvageValue(it);
    }
  }
  const by = py + ph - 58, bh = 40;
  if (ok && junkGold > 0) {
    const bw1 = 185, bw2 = Math.min(165, Math.floor((pw - 40) * 0.42));
    const bx1 = px + pw * 0.5 - Math.floor((bw1 + bw2 + 12) * 0.5) - 10;
    button(ctx, bx1, by, bw1, bh, isTouchHud() ? '返回基地' : '返回基地 [R]', () => { click(); returnToCamp(); }, { primary: true, size: 13.5 });
    button(ctx, bx1 + bw1 + 12, by, bw2, bh, '卖杂物 +' + junkGold + '金', () => {
      click();
      returnToCamp();
      const res = sellAllJunkInStash();
      if (res.count > 0) BUS.emit('ui:banner', { title: '卖出 ' + res.count + ' 件杂物 +' + res.gold + ' 金', dur: 1.8, danger: false });
    }, { size: 12 });
  } else {
    const bw = 200, bx = px + pw * 0.5 - bw * 0.5;
    button(ctx, bx, by, bw, bh, isTouchHud() ? '返回基地' : '返回基地 [R]', () => { click(); returnToCamp(); }, { primary: true, size: 14 });
  }
}
