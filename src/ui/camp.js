// 搜打撤的界面：仓库、基地升级和悬赏面板、出发门与裂隙菜单、撤离读条、结算画面。
import { clamp } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { RARITY, SLOT_NAME, EQUIP_SLOTS, DATA_SOURCES } from '../data/items.js';
import { OPEN_DATA_META, OPEN_DATA_LICENSES } from '../data/license.js';
import {
  BASE_UPGRADES, upgradeCost, stashCapOf, BOUNTY_SLOTS, BOUNTY_REROLL, insuranceCost, PIONEER_PERKS, RIFT_KEY,
} from '../data/camp.js';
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
} from '../gameplay/camp.js';
import { currentQuest } from '../gameplay/quests.js';
import { riftOptions, beginExtract, useRiftDeep, formatClock, raidLeft, currentExtractTime } from '../gameplay/raid.js';
import { U, safeInsets, isCompact, isTouchHud, openItemMenu, itemIconName } from './context.js';
import {
  addHit, isHover, textC, pxText, drawPxIcon, drawGothicPanel, drawSocketFrame,
  drawFittedLines, drawWrappedText,
} from './primitives.js';

const SLOTS = EQUIP_SLOTS;
const CAMP_TABS = [
  { id: 'stash', label: '仓库' },
  { id: 'bounty', label: '悬赏' },
  { id: 'upgrade', label: '升级' },
  { id: 'license', label: '许可' },
];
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
  const live = {
    kills: Math.max(0, G.slain), boxes: L.boxes || 0, boss: L.boss || 0, keyExit: L.keyExit || 0, floor: G.level + 1,
    gold: G.raidGold, raids: 0,
    junk: h ? (h.bag || []).concat(h.safe || []).filter(it => it && it.slot === 'junk').length : 0,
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
  if (on) addHit(x, y, w, h, fn);
}

function closeButton(ctx, cx, cy, fn) {
  drawSocketFrame(ctx, cx, cy, 24, { active: isHover(cx, cy, 24, 24) });
  pxText(ctx, 'X', cx + 12, cy + 6, 1.15, '#e8c488', 'center');
  addHit(cx, cy, 24, 24, fn);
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
  if (U.campTab) {
    U.invOpen = false;
    U.forgeOpen = false;
    U.worldMapOpen = false;
  }
  click();
}

function drawCampHeaderTabs(ctx, px, py, pw, activeTab) {
  const tight = U.W < 760;
  let tx = px + (tight ? 86 : 112);
  const bw = tight ? 42 : 48, bh = 24, by = py + 10;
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
  const sf = safeInsets();
  const pw = Math.min(900, U.W - sf[0] - sf[2] - 20), ph = Math.min(500, U.H - sf[1] - sf[3] - 16);
  const px = sf[0] + (U.W - sf[0] - sf[2] - pw) * 0.5, py = sf[1] + (U.H - sf[1] - sf[3] - ph) * 0.5;
  drawGothicPanel(ctx, px, py, pw, ph, { border: '#a37736', glow: true, cornerSize: 10 });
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
    U.licenseScroll = clamp(U.licenseScroll | 0, 0, Math.max(0, lines.length - visLines));
    for (let i = 0; i < visLines; i++) {
      const ln = lines[U.licenseScroll + i];
      if (!ln) break;
      textC(ctx, ln.text, rx + 14, ly + 16 + i * rowStep, ln.size, ln.color, 'left', ln.bold ? '700' : '400');
    }
    const page = isTouchHud() ? 5 : 2;
    button(ctx, rx + 12, ly + lh - 26, 36, 22, '▲', () => { U.licenseScroll -= page; }, { enabled: U.licenseScroll > 0, size: 10 });
    button(ctx, rx + rw - 48, ly + lh - 26, 36, 22, '▼', () => { U.licenseScroll += page; }, { enabled: U.licenseScroll < lines.length - visLines, size: 10 });
    textC(ctx, '滚轮或 ▲▼ 翻阅完整 CC-BY 4.0 / ORC / MIT / OGL 1.0a 归属声明', rx + rw * 0.5, ly + lh - 15, 9.5, '#8f826c', 'center');
    return;
  }

  if (tab === 'bounty') {
    textC(ctx, '✦ 营地', px + 14, py + 22, 14.5, '#f5d284', 'left', '700');
    drawCampHeaderTabs(ctx, px, py, pw, tab);
    textC(ctx, '金币 ' + CAMP.gold, px + pw - 48, py + 22, 11.5, '#f2c85b', 'right', '700');
    closeButton(ctx, px + pw - 32, py + 10, () => openCampTab(null));
    const q = currentQuest();
    const rx = px + 14, rw = pw - 28;
    // 主线任务栏置顶
    drawGothicPanel(ctx, rx, ly, rw, 54, { border: '#d6ab56', glow: !!q, noRivets: true });
    if (q) {
      textC(ctx, '主线第 ' + (CAMP.questIdx + 1) + ' 环 · ' + q.title, rx + 14, ly + 17, 13, '#ffe28a', 'left', '700');
      textC(ctx, q.desc, rx + 14, ly + 37, 11.5, '#e6d5b2', 'left');
    } else {
      textC(ctx, '✦ 第一期主线（前两章 9 环）已全部完成！', rx + 14, ly + 27, 13, '#8ff2c0', 'left', '700');
    }
    const list = CAMP.bounties || [];
    const listTopY = ly + 62;
    const rowH = Math.min(76, Math.floor((lh - 118) / Math.max(1, BOUNTY_SLOTS)));
    for (let i = 0; i < list.length; i++) {
      const b = list[i], def = bountyDef(b);
      const ry = listTopY + i * rowH;
      drawGothicPanel(ctx, rx, ry, rw, rowH - 8, { border: '#4e3b24', noRivets: true });
      textC(ctx, def.name, rx + 14, ry + 18, 13, '#f0d89e', 'left', '700');
      textC(ctx, bountyDesc(b), rx + 96, ry + 18, 11.5, '#cbb994', 'left');
      textC(ctx, '赏金 ' + b.pay + ' 金', rx + rw - 14, ry + 18, 12, '#f2c85b', 'right', '700');
      const bx2 = rx + 14, by2 = ry + 32, bw2 = rw - 28, bh2 = 10;
      ctx.fillStyle = '#09070b';
      ctx.fillRect(bx2, by2, bw2, bh2);
      ctx.fillStyle = '#c7933e';
      ctx.fillRect(bx2 + 1, by2 + 1, Math.max(0, (bw2 - 2) * Math.min(1, b.prog / b.target)), bh2 - 2);
      textC(ctx, b.prog + ' / ' + b.target, bx2 + bw2 * 0.5, by2 + bh2 + 12, 10.5, '#e6d5b2', 'center', '600');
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
    const rowH = Math.min(48, Math.floor((lh - 12) / BASE_UPGRADES.length));
    const rx = px + 14, rw = pw - 28;
    for (let i = 0; i < BASE_UPGRADES.length; i++) {
      const def = BASE_UPGRADES[i], lv = CAMP.up[def.id] || 0;
      const ry = ly + i * rowH;
      drawGothicPanel(ctx, rx, ry, rw, rowH - 6, { border: '#4e3b24', noRivets: true });
      textC(ctx, def.name, rx + 12, ry + (rowH - 6) * 0.34, 12, '#f0d89e', 'left', '700');
      textC(ctx, 'Lv.' + lv + '/' + def.max, rx + 150, ry + (rowH - 6) * 0.34, 11, lv >= def.max ? '#ffd466' : '#bfae8c', 'left', '600');
      textC(ctx, def.per, rx + 12, ry + (rowH - 6) * 0.72, 10.5, '#a89c86', 'left');
      const bw = 132, bx = rx + rw - bw - 10;
      if (lv >= def.max) {
        button(ctx, bx, ry + 6, bw, rowH - 18, '已满级', () => {}, { enabled: false });
      } else {
        const cost = upgradeCost(def, lv);
        button(ctx, bx, ry + 6, bw, rowH - 18, '升级 · ' + cost + ' 金', () => { buyUpgrade(def.id); }, { enabled: CAMP.gold >= cost, primary: true });
      }
    }
    const nextPerk = PIONEER_PERKS.find(p => p.lvl > (CAMP.lvl || 1));
    const pioneerLine = nextPerk
      ? `开拓者 Lv.${CAMP.lvl || 1}（不加战斗属性）· 下级 Lv.${nextPerk.lvl} 解锁：${nextPerk.title}（${nextPerk.desc}）`
      : `开拓者 Lv.${CAMP.lvl || 1} 已满级（全部功能里程碑已解锁）`;
    textC(ctx, pioneerLine, px + pw * 0.5, py + ph - 16, 10.5, '#a9c8c0', 'center');
    return;
  }

  textC(ctx, '✦ 营地', px + 14, py + 22, 14.5, '#f5d284', 'left', '700');
  drawCampHeaderTabs(ctx, px, py, pw, tab);
  textC(ctx, CAMP.gold + '金 · ' + CAMP.stash.length + '/' + stashCapOf(CAMP.up, CAMP.lvl), px + pw - 44, py + 22, tight ? 10.5 : 11.5, '#f2c85b', 'right', '700');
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
  const skBtnW = Math.floor((cw1 - 15) * 0.5);
  button(ctx, x1 + 6, ly + lh - 48, skBtnW, 20, 'Q:' + (s2 ? s2.name : '空'), () => {
    const cur = CAMP.skills[1] ? learned.indexOf(CAMP.skills[1].id) : -1;
    equipSkillToSlot(1, learned[(cur + 1) % learned.length]);
    click();
  }, { size: 9.5, enabled: learned.length > 0 });
  button(ctx, x1 + 9 + skBtnW, ly + lh - 48, skBtnW, 20, CAMP.lvl >= 3 ? ('F:' + (s3 ? s3.name : '空')) : 'F:3级锁', () => {
    const cur = CAMP.skills[2] ? learned.indexOf(CAMP.skills[2].id) : -1;
    equipSkillToSlot(2, learned[(cur + 1) % learned.length]);
    click();
  }, { size: 9.5, enabled: CAMP.lvl >= 3 && learned.length > 0 });
  button(ctx, x1 + 6, ly + lh - 24, cw1 - 12, 20, '一键复原上次出战配装', () => {
    const res = restoreLastLoadout();
    U.campMissingSlots = res.missing && res.missing.length ? res.missing : null;
    if (res.missing && res.missing.length) {
      BUS.emit('ui:banner', { title: '缺件：' + res.missing.map(m => m.slotLabel).join('、'), dur: 2.2, danger: true });
    } else if (res.restored > 0) {
      BUS.emit('ui:banner', { title: '已复原 ' + res.restored + ' 件出战装备', dur: 1.8, danger: false });
    }
    click();
  }, { size: 9.5, enabled: !!CAMP.lastLoadout });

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
  U.campScroll = clamp(U.campScroll | 0, 0, Math.max(0, filtered.length - visible));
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
  // 触屏没有滚轮，点一下翻 4 行；中间放【卖杂物】（保留钥匙与首领核心）
  const page = isTouchHud() ? 4 : 1;
  button(ctx, x2 + 6, ly + lh - 26, 30, 22, '▲', () => { U.campScroll -= page; }, { enabled: U.campScroll > 0 });
  const junkCnt = stash.filter(x => x && x.slot === 'junk' && !x.questItem && !x.noSafe && x.junk !== RIFT_KEY.id).length;
  const armSellJunk = U.campConfirm === 'sellJunk' && junkCnt > 0;
  button(ctx, x2 + 40, ly + lh - 26, cw2 - 80, 22, armSellJunk ? ('再次点击确认卖 ' + junkCnt + ' 件杂物') : ('卖杂物 (' + junkCnt + '件)'), () => {
    if (!armSellJunk) { U.campConfirm = 'sellJunk'; click(); return; }
    const res = sellAllJunkInStash();
    U.campConfirm = null;
    if (res.count > 0) BUS.emit('ui:banner', { title: '卖出 ' + res.count + ' 件杂物 +' + res.gold + ' 金', dur: 1.8, danger: false });
  }, { enabled: junkCnt > 0, primary: armSellJunk, size: 10 });
  button(ctx, x2 + cw2 - 36, ly + lh - 26, 30, 22, '▼', () => { U.campScroll += page; }, { enabled: U.campScroll < filtered.length - visible });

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
      const w1 = Math.floor((cw3 - 28) * 0.55);
      button(ctx, x3 + 10, bY, w1, bH, '学习技能', () => { equipFromStash(stashIdx); click(); }, { primary: true });
      button(ctx, x3 + 16 + w1, bY, cw3 - 26 - w1, bH, '卖出 +' + val, () => { sellFromStash(stashIdx); click(); });
    } else if (it.slot === 'consumable') {
      button(ctx, x3 + 10, bY, cw3 - 20, bH, '卖出 +' + val + ' 金', () => { sellFromStash(stashIdx); click(); }, { primary: true });
      const cHint = it.cid === 'arrow' ? '需装备【猎人短弓】发射 · 铁砧可锻造短弓' : '出发时自动带入局内快捷栏使用';
      textC(ctx, cHint, x3 + cw3 * 0.5, bY - 12, 9.5, '#9ec9b0', 'center');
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
    textC(ctx, it.insured ? '这件装备这一局阵亡也会赔回仓库' : '投保后阵亡时这件装备会赔回仓库，只管一局', x3 + cw3 * 0.5, bY - 12, 9.5, '#8ff2c0', 'center');
  }
}

function drawWrappedTextSafe(ctx, str, x, y, w) {
  // 不引入额外的绘制原语：一行放不下就截断
  let line = str;
  if (line.length > Math.floor(w / 11)) line = line.slice(0, Math.max(2, Math.floor(w / 11) - 1)) + '…';
  textC(ctx, line, x, y + 6, 10, '#ff9f4d', 'left');
}

// 站在裂隙旁按 E 弹出的选择：撤离还是深入。
export function drawRiftMenu(ctx) {
  const t = U.riftSel;
  if (!t) return;
  const opt = riftOptions(t);
  if (!opt) { U.riftSel = null; return; }
  const sf = safeInsets();
  const pw = Math.min(460, U.W - sf[0] - sf[2] - 24), ph = Math.min(290, U.H - sf[1] - sf[3] - 16);
  const px = sf[0] + (U.W - sf[0] - sf[2] - pw) * 0.5, py = sf[1] + (U.H - sf[1] - sf[3] - ph) * 0.5;

  if (G.scene === 'camp') {
    // 站在出发门前：选起始层，确认出发
    dimScreen(ctx, 4, 3, 7, 0.6);
    drawGothicPanel(ctx, px, py, pw, ph, { border: '#5fd0c0', glow: true, cornerSize: 10 });
    const floor = CAMP.startFloor + 1, unlocked = CAMP.unlockedFloor + 1, touch = isTouchHud();
    textC(ctx, '✦ 出发门 ✦', px + pw * 0.5, py + 26, 18, '#8ff2dc', 'center', '700');
    textC(ctx, '每层限时 ' + Math.round(G.raidLimit / 60) + ' 分钟 · 越深越难，掉落也越好', px + pw * 0.5, py + 50, 11, '#a9c8c0', 'center');
    // 起始层：桌面是减号和加号，触屏点一下换一层
    const ry0 = py + 66, rh = 34;
    if (touch) {
      button(ctx, px + pw * 0.5 - 92, ry0, 184, rh, '从第 ' + floor + ' 层进入' + (CAMP.unlockedFloor > 0 ? ' ▸' : ''), () => {
        setStartFloor(CAMP.startFloor >= CAMP.unlockedFloor ? 0 : CAMP.startFloor + 1);
        click();
      }, { enabled: CAMP.unlockedFloor > 0, size: 13 });
    } else {
      textC(ctx, '起始层', px + 110, ry0 + rh * 0.5, 12, '#cbb994', 'right');
      button(ctx, px + 122, ry0, 32, rh, '-', () => { setStartFloor(CAMP.startFloor - 1); click(); }, { enabled: CAMP.startFloor > 0, size: 15 });
      drawGothicPanel(ctx, px + 160, ry0, 96, rh, { border: '#574225', noRivets: true });
      textC(ctx, '第 ' + floor + ' 层', px + 208, ry0 + rh * 0.5, 13, '#f0d89e', 'center', '700');
      button(ctx, px + 262, ry0, 32, rh, '+', () => { setStartFloor(CAMP.startFloor + 1); click(); }, { enabled: CAMP.startFloor < CAMP.unlockedFloor, size: 15 });
    }
    textC(ctx, CAMP.unlockedFloor > 0 ? '已解锁到第 ' + unlocked + ' 层' + (touch ? '' : '，左右方向键也能换') : '从第 1 层开始；成功撤离一次就能选更深的一层', px + pw * 0.5, py + 114, 10, '#8f826c', 'center');
    button(ctx, px + 20, py + 130, pw - 40, 44, '进入裂隙 · 第 ' + floor + ' 层  [1]', () => { U.riftSel = null; click(); departRaid(); }, { primary: true, size: 15 });
    const lines = [
      '背包和保险箱清空，只带身上穿的装备和药水。',
      '搜到的东西带回基地才算你的。',
      '阵亡会丢掉带入和本局搜到的，保险箱里的除外。',
    ];
    for (let i = 0; i < lines.length; i++) textC(ctx, lines[i], px + pw * 0.5, py + 190 + i * 17, 10.5, '#c0b8a4', 'center');
    textC(ctx, '[Esc] 离开', px + pw * 0.5, py + ph - 14, 10, '#6f6353', 'center');
    return;
  }

  dimScreen(ctx, 4, 3, 7, 0.6);
  drawGothicPanel(ctx, px, py, pw, ph, { border: '#5fd0c0', glow: true, cornerSize: 10 });
  textC(ctx, '✦ ' + opt.name + ' ✦', px + pw * 0.5, py + 24, 17, '#8ff2dc', 'center', '700');
  textC(ctx, '第 ' + (G.level + 1) + ' 层 · 剩余 ' + formatClock(raidLeft()) + ' · 背包 ' + (G.hero ? bagUsedCells(G.hero.bag) : 0) + '/' + BAG_CAP + '格', px + pw * 0.5, py + 44, 11, '#a9c8c0', 'center');
  // 这一局到目前的成绩和悬赏进度，方便决定是走是留
  textC(ctx, '本局：击杀 ' + G.slain + ' · 开箱 ' + ((G.raidLog && G.raidLog.boxes) || 0) + ' · 背包材料 ' + (G.hero ? G.hero.bag.filter(it => it.slot === 'junk').length : 0) + ' · 金币 ' + G.gold, px + pw * 0.5, py + 60, 10.5, '#a9c8c0', 'center');
  textC(ctx, '悬赏：' + bountyLine(), px + pw * 0.5, py + 76, 10, '#c0b8a4', 'center');

  const bw = pw - 40, bx = px + 20;
  const b1 = py + 90;
  button(ctx, bx, b1, bw, 42, '撤离回基地  [1]', () => { U.riftSel = null; beginExtract(t); }, { primary: true, enabled: opt.canExtract, size: 14 });
  if (opt.extractHint) textC(ctx, opt.extractHint, px + pw * 0.5, b1 + 52, 10.5, opt.canExtract ? '#8ff2c0' : '#ff9a7a', 'center');
  textC(ctx, '原地读条 ' + currentExtractTime() + ' 秒：移动取消，受击回退 1.5 秒，重击打断。', px + pw * 0.5, b1 + 66, 10, '#8f826c', 'center');

  const b2 = py + 176;
  button(ctx, bx, b2, bw, 42, '深入第 ' + opt.nextFloor + ' 层  [2]', () => { U.riftSel = null; useRiftDeep(t); }, { enabled: opt.canDeep, size: 14 });
  textC(ctx, opt.deepHint || '更难的怪，更好的掉落，计时重新开始。', px + pw * 0.5, b2 + 54, 10.5, opt.canDeep ? '#8f826c' : '#ff9a7a', 'center');
  textC(ctx, '[Esc] 离开', px + pw * 0.5, py + ph - 14, 10, '#6f6353', 'center');
}

// 撤离读条：画在角色下方。
export function drawExtractBar(ctx) {
  if (G.extracting <= 0) return;
  const u = clamp(1 - G.extracting / currentExtractTime(), 0, 1);
  const w = 220, h = 14, x = U.W * 0.5 - w * 0.5, y = U.H * 0.5 + 72;
  drawGothicPanel(ctx, x - 8, y - 8, w + 16, h + 36, { border: '#5cf0a0', glow: true, noRivets: true });
  ctx.fillStyle = '#07110c';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#5cf0a0';
  ctx.fillRect(x + 1, y + 1, (w - 2) * u, h - 2);
  textC(ctx, '撤离中 ' + G.extracting.toFixed(1) + 's · 不要移动', x + w * 0.5, y + h + 11, 11, '#c8ffe4', 'center', '700');
}

// 一局结束：撤离带回了什么，或者阵亡丢了什么。
export function drawRaidResult(ctx) {
  const r = G.result;
  if (!r || G.scene !== 'result') return;
  const ok = r.kind === 'extract';
  dimScreen(ctx, ok ? 4 : 14, ok ? 8 : 4, ok ? 7 : 6, 0.72);
  const sf = safeInsets();
  const pw = Math.min(620, U.W - sf[0] - sf[2] - 24), ph = Math.min(470, U.H - sf[1] - sf[3] - 16);
  const px = sf[0] + (U.W - sf[0] - sf[2] - pw) * 0.5, py = sf[1] + (U.H - sf[1] - sf[3] - ph) * 0.5;
  drawGothicPanel(ctx, px, py, pw, ph, { border: ok ? '#5cf0a0' : '#bd3333', glow: true });
  textC(ctx, ok ? '✦ 撤离成功 ✦' : '陨落在第 ' + r.floor + ' 层', px + pw * 0.5, py + 32, ok ? 24 : 26, ok ? '#8ff2c0' : '#ff6868', 'center', '700');
  textC(ctx, '用时 ' + formatClock(r.time) + ' · 击杀 ' + r.kills + ' · 等级 Lv.' + r.lvl + ' · 抵达第 ' + r.floor + ' 层', px + pw * 0.5, py + 60, 12, '#d9cbb2', 'center');

  let cy = py + 86;
  const listX = px + 34, listW = pw - 68;
  const bottom = py + ph - 72; // 按钮上方
  if (ok) {
    textC(ctx, '总值 ' + (r.raidValue || 0) + ' · 金币 +' + r.gold + ' · 开拓者经验 +' + (r.xpGain || 0) + (r.leveled ? (' (升级到 Lv.' + r.lvl + '!)') : ''), px + 34, cy, 12, '#f2c85b', 'left', '700');
    cy += 22;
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
    if (r.kept.length) cy += itemGrid(ctx, listX, cy, listW, r.kept, Math.max(1, Math.min(8, rowsLeft)), false) + 6;
    else { textC(ctx, '这次什么都没带回来', listX, cy, 11, '#8f826c', 'left'); cy += 24; }
    for (const b of r.bounties || []) {
      textC(ctx, '悬赏完成：' + b.name + ' · 赏金 +' + b.pay + ' 金', listX, cy, 12, '#8ff2dc', 'left', '700');
      cy += 20;
    }
    if (r.floor >= CAMP.unlockedFloor && cy < bottom) {
      textC(ctx, '已解锁起始层：第 ' + (CAMP.unlockedFloor + 1) + ' 层', listX, cy, 11, '#8ff2dc', 'left', '600');
    }
  } else {
    textC(ctx, '丢掉 ' + r.lost.length + ' 件东西和 ' + r.goldLost + ' 金币', px + 34, cy, 12.5, '#ff9a7a', 'left', '700');
    cy += 24;
    if (r.lost.length) cy += itemGrid(ctx, listX, cy, listW, r.lost, 5, true) + 6;
    if ((r.insured || []).length) {
      textC(ctx, '投保赔回了 ' + r.insured.length + ' 件', px + 34, cy, 12.5, '#8ff2c0', 'left', '700');
      cy += 22;
      cy += itemGrid(ctx, listX, cy, listW, r.insured, 3, false);
    }
    textC(ctx, '保险箱带回了 ' + r.safe.length + ' 件', px + 34, cy, 12.5, '#8ff2c0', 'left', '700');
    cy += 22;
    if (r.safe.length) cy += itemGrid(ctx, listX, cy, listW, r.safe, 3, false);
    else { textC(ctx, '保险箱是空的。下次把最值钱的东西放进去', listX, cy, 10.5, '#8f826c', 'left'); }
    textC(ctx, '等级和技能还在，回营地重新武装', px + 34, py + ph - 70, 11, '#a9c8c0', 'left');
  }

  const bw = 200, bh = 40, bx = px + pw * 0.5 - bw * 0.5, by = py + ph - 58;
  button(ctx, bx, by, bw, bh, '返回基地 [R]', () => { click(); returnToCamp(); }, { primary: true, size: 14 });
}
