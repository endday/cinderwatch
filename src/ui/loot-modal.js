// 塔科夫式容器/遗骸分栏搜刮弹窗：左侧容器战利品列表、中间 6×4 网格背包+保险箱、右侧详情与快捷拿取/直接换装/直存保险箱。
import { clamp } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { OIL_IDS, RARITY, SLOT_NAME, DATA_SOURCES } from '../data/items.js';
import { G } from '../gameplay/state.js';
import {
  BAG_COLS, BAG_ROWS, BAG_CAP, bagUsedCells, syncBagGrid, sortBagGrid,
  itemBaseSize, itemGridSize, itemDisplayName, itemStatRows, itemValuePerCell,
  salvageValue, isGearSlot, safeStore, safeTake, equipItem,
} from '../gameplay/inventory.js';
import { useHealthPotion, useTorch, useWeaponOil } from '../gameplay/skills.js';
import { hasLootLeft, takeContainerItem, takeAllContainerItems, putBagItemToContainer } from '../gameplay/containers.js';
import { U, safeInsets, isTouchHud, closeLootModal, itemIconName, itemCellLabel } from './context.js';
import {
  addHit, isHover, textC, pxText, drawPxIcon, drawGothicPanel,
  drawSocketFrame, drawRectSocket, drawFittedLines, drawWrappedText,
} from './primitives.js';

function resolveSelection(target, items, h) {
  let sel = U.lootSel;
  if (sel && sel.side === 'container') {
    let idx = (sel.idx >= 0 && sel.idx < items.length) ? sel.idx : -1;
    if (sel.uid !== undefined && (!items[idx] || items[idx].uid !== sel.uid)) {
      idx = items.findIndex(x => x && x.uid === sel.uid);
    }
    if (idx >= 0 && items[idx]) {
      sel = { side: 'container', idx, uid: items[idx].uid };
      U.lootSel = sel;
      return { sel, item: items[idx] };
    }
    sel = null;
  } else if (sel && sel.side === 'bag') {
    const bag = (h && h.bag) || [];
    let idx = (sel.idx >= 0 && sel.idx < bag.length) ? sel.idx : -1;
    if (sel.uid !== undefined && (!bag[idx] || bag[idx].uid !== sel.uid)) {
      idx = bag.findIndex(x => x && x.uid === sel.uid);
    }
    if (idx >= 0 && bag[idx]) {
      sel = { side: 'bag', idx, uid: bag[idx].uid };
      U.lootSel = sel;
      return { sel, item: bag[idx] };
    }
    sel = null;
  } else if (sel && sel.side === 'safe') {
    const safe = (h && h.safe) || [];
    const it = (sel.idx >= 0 && sel.idx < safe.length) ? safe[sel.idx] : null;
    if (it && (sel.uid === undefined || it.uid === sel.uid)) {
      return { sel, item: it };
    }
    sel = null;
  }

  if (items.length > 0) {
    sel = { side: 'container', idx: 0, uid: items[0].uid };
    U.lootSel = sel;
    return { sel, item: items[0] };
  }
  U.lootSel = null;
  return { sel: null, item: null };
}

function drawActionBtn(ctx, x, y, w, h, label, fn, opts = {}) {
  const on = opts.enabled !== false;
  const hov = isHover(x, y, w, h);
  drawGothicPanel(ctx, x, y, w, h, {
    border: !on ? '#3c3127' : (opts.primary ? (hov ? '#ffe284' : '#d6993e') : (opts.accent ? (hov ? '#8ff2dc' : '#4f9c88') : (hov ? '#d1a862' : '#6b512c'))),
    topBg: !on ? 'rgba(20,17,22,0.95)' : (opts.primary ? 'rgba(66,44,20,0.96)' : 'rgba(26,22,26,0.95)'),
    glow: !!opts.primary && on,
    noRivets: true,
  });
  textC(
    ctx,
    label,
    x + w * 0.5,
    y + h * 0.5,
    opts.size || 11.5,
    !on ? '#6e6253' : (opts.primary ? '#ffe494' : (opts.accent ? '#8ff2dc' : '#e6d5b2')),
    'center',
    '700',
  );
  if (on) addHit(x, y, w, h, fn, null, opts.pad ? { pad: opts.pad } : null);
}

export function drawLootModal(ctx) {
  const lt = U.lootTarget;
  const h = G.hero;
  if (!lt || !lt.target || !h || G.scene !== 'raid') {
    U.lootTarget = null;
    return;
  }
  const target = lt.target;
  if (!Array.isArray(target.items)) target.items = [];
  const items = target.items;

  ctx.fillStyle = 'rgba(4, 3, 7, 0.62)';
  ctx.fillRect(0, 0, U.W, U.H);
  addHit(0, 0, U.W, U.H, () => closeLootModal());

  const sf = safeInsets();
  const safeH = U.H - sf[1] - sf[3] - 16;
  const pw = Math.min(860, U.W - sf[0] - sf[2] - 20);
  const ph = Math.min(460, safeH);
  const tight = ph < 365 || pw < 680;
  const px = sf[0] + (U.W - sf[0] - sf[2] - pw) * 0.5;
  const py = sf[1] + (U.H - sf[1] - sf[3] - ph) * 0.5;

  drawGothicPanel(ctx, px, py, pw, ph, { border: '#a87d38', glow: true, cornerSize: 10 });
  addHit(px, py, pw, ph, () => {});

  const touch = isTouchHud();
  const titleName = lt.name || '搜刮容器';
  textC(ctx, '✦ ' + titleName + ' · 余 ' + items.length + ' 件', px + 14, py + (tight ? 20 : 22), tight ? 13 : 14.5, '#f5d284', 'left', '700');
  const usedCells = bagUsedCells(h.bag);
  if (!tight) {
    textC(ctx, touch ? '点击拿取 · 点选看详情' : '实时模式 · [F] 全拿 · [Esc]/[E] 关闭', px + pw * 0.56, py + 22, 10.5, '#9d9078', 'center');
  }
  textC(ctx, '行囊 ' + usedCells + '/' + BAG_CAP, px + pw - 42, py + (tight ? 20 : 22), tight ? 10.5 : 11.5, usedCells >= BAG_CAP ? '#ff8a7a' : '#f2c85b', 'right', '700');

  const cxBtn = px + pw - 32, cyBtn = py + 8;
  drawSocketFrame(ctx, cxBtn, cyBtn, 24, { active: isHover(cxBtn, cyBtn, 24, 24) });
  pxText(ctx, 'X', cxBtn + 12, cyBtn + 6, 1.15, '#e8c488', 'center');
  addHit(cxBtn, cyBtn, 24, 24, () => closeLootModal(), null, { close: true, pad: 7 });

  const ly = py + (tight ? 38 : 42);
  const lh = ph - (tight ? 46 : 52);
  const gap = tight ? 6 : 8;
  const iw = pw - 20;
  const cw1 = Math.floor(iw * 0.36);
  const cw2 = Math.floor(iw * 0.37);
  const cw3 = iw - cw1 - cw2 - gap * 2;
  const x1 = px + 10, x2 = x1 + cw1 + gap, x3 = x2 + cw2 + gap;

  // ---------- 左栏：容器 / 遗骸内物品列表 ----------
  drawGothicPanel(ctx, x1, ly, cw1, lh, { border: '#5c4627', noRivets: true });
  textC(ctx, '容器战利品 (' + items.length + ')', x1 + 9, ly + 13, tight ? 10.5 : 11.5, '#e8c67a', 'left', '700');
  if (!touch) textC(ctx, '右键快拿', x1 + cw1 - 8, ly + 13, 9, '#8b7e68', 'right');

  const listTop = ly + 24;
  const botH = tight ? 32 : 34;
  const rowH = tight ? 36 : 42;
  const vis = Math.max(1, Math.floor((lh - 26 - botH) / rowH));
  const maxScroll = Math.max(0, items.length - vis);
  U.lootScroll = clamp(U.lootScroll | 0, 0, maxScroll);
  U._scrollArea = maxScroll > 0 ? { kind: 'loot', x: x1 + 4, y: listTop, w: cw1 - 8, h: vis * rowH, step: rowH, max: maxScroll } : null;

  const { sel, item: selItem } = resolveSelection(target, items, h);

  if (!items.length) {
    textC(ctx, '容器已搜刮一空', x1 + cw1 * 0.5, ly + lh * 0.44, 11.5, '#8a7c66', 'center');
    textC(ctx, '可从中间背包放回低价值物品腾格', x1 + cw1 * 0.5, ly + lh * 0.53, 9.5, '#685b4a', 'center');
  } else {
    const qBtnW = tight ? 34 : 40;
    const qBtnH = Math.max(20, rowH - 14);
    for (let k = 0; k < vis; k++) {
      const idx = U.lootScroll + k;
      const it = items[idx];
      if (!it) break;
      const ry = listTop + k * rowH;
      const rh = rowH - 4;
      const rc = RARITY[it.rarity] ? RARITY[it.rarity].color : '#d9cfb8';
      const isSel = !!(sel && sel.side === 'container' && sel.idx === idx);
      const hov = isHover(x1 + 6, ry, cw1 - 12, rh);
      drawGothicPanel(ctx, x1 + 6, ry, cw1 - 12, rh, {
        border: isSel ? '#ffe078' : (hov ? '#a88446' : '#4a3822'),
        topBg: isSel ? 'rgba(62,44,20,0.95)' : 'rgba(20,17,22,0.92)',
        noRivets: true,
      });
      ctx.fillStyle = rc;
      ctx.fillRect(x1 + 7, ry + 3, 2.5, rh - 6);
      drawPxIcon(ctx, itemIconName(it), x1 + 22, ry + rh * 0.5, tight ? 1.0 : 1.15);

      let disp = itemDisplayName(it);
      if (isGearSlot(it.slot) && h.equip && h.equip[it.slot]) {
        const dp = (it.power || 0) - (h.equip[it.slot].power || 0);
        if (dp > 0) disp += ' ▲';
        else if (dp < 0) disp += ' ▼';
      }
      const maxNmChars = Math.max(7, Math.floor((cw1 - 48 - qBtnW) / (tight ? 9 : 10)));
      if (disp.length > maxNmChars) disp = disp.slice(0, maxNmChars - 1) + '…';
      textC(ctx, disp, x1 + 36, ry + rh * 0.34, tight ? 10 : 10.5, rc, 'left', '700');

      const [ibw, ibh] = itemBaseSize(it);
      const val = salvageValue(it);
      const subTxt = (it.slot === 'consumable' ? ('×' + (it.qty || 1) + ' · ') : '') + ibw + '×' + ibh + '格' + (val > 0 ? (' · ' + val + '金') : '');
      textC(ctx, subTxt, x1 + 36, ry + rh * 0.72, 9, '#a59880', 'left');

      const qbx = x1 + cw1 - qBtnW - 10;
      const qby = ry + (rh - qBtnH) * 0.5;
      addHit(x1 + 6, ry, cw1 - 16 - qBtnW, rh, (btn) => {
        if (btn === 2 || isSel) {
          const res = takeContainerItem(target, idx);
          if (res.ok && !hasLootLeft(target)) closeLootModal();
        } else {
          U.lootSel = { side: 'container', idx, uid: it.uid };
          BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.4 });
        }
      }, { item: it, eqSlot: isGearSlot(it.slot) ? it.slot : null });

      drawActionBtn(ctx, qbx, qby, qBtnW, qBtnH, '拿', () => {
        const res = takeContainerItem(target, idx);
        if (res.ok && !hasLootLeft(target)) closeLootModal();
      }, { size: 10, pad: 2, primary: it.rarity === 'legendary' || it.rarity === 'set' || !!it.questItem });
    }
  }

  const botY = ly + lh - botH + 2;
  const botBtnH = botH - 6;
  if (maxScroll > 0) {
    const scW = 24;
    const allW = cw1 - 16 - scW * 2 - 8;
    drawActionBtn(ctx, x1 + 6, botY, scW, botBtnH, '▲', () => { U.lootScroll = Math.max(0, U.lootScroll - 2); }, { enabled: U.lootScroll > 0, size: 10, pad: 3 });
    drawActionBtn(ctx, x1 + 10 + scW + allW, botY, scW, botBtnH, '▼', () => { U.lootScroll = Math.min(maxScroll, U.lootScroll + 2); }, { enabled: U.lootScroll < maxScroll, size: 10, pad: 3 });
    drawActionBtn(ctx, x1 + 8 + scW, botY, allW, botBtnH, items.length > 0 ? ('一键拿取' + (touch ? '' : ' [F]')) : '已拿完', () => {
      const res = takeAllContainerItems(target);
      if (res.left === 0) closeLootModal();
    }, { primary: items.length > 0, enabled: items.length > 0, size: 11 });
  } else {
    drawActionBtn(ctx, x1 + 6, botY, cw1 - 12, botBtnH, items.length > 0 ? ('一键拿取全部' + (touch ? '' : ' [F]')) : '已拿完', () => {
      const res = takeAllContainerItems(target);
      if (res.left === 0) closeLootModal();
    }, { primary: items.length > 0, enabled: items.length > 0, size: 11 });
  }

  // ---------- 中栏：6×4 网格背包 + 保险箱 ----------
  U._bagGrid = null;
  syncBagGrid(h.bag);
  drawGothicPanel(ctx, x2, ly, cw2, lh, { border: '#5c4627', noRivets: true });
  const capCol = usedCells >= BAG_CAP ? '#ff8a7a' : (usedCells >= BAG_CAP * 0.8 ? '#ffd260' : '#e8c67a');
  textC(ctx, '行囊 ' + usedCells + '/' + BAG_CAP + '格', x2 + 9, ly + 13, tight ? 10.5 : 11.5, capCol, 'left', '700');

  const sortW = 42, sortH = 18;
  drawActionBtn(ctx, x2 + cw2 - sortW - 8, ly + 5, sortW, sortH, '整理', () => {
    if (!h.bag.length) return;
    sortBagGrid(h.bag);
    BUS.emit('sfx', { name: 'buildDone', x: h.x, z: h.z, gain: 0.5, p: 0.7 });
  }, { enabled: h.bag.length > 0, size: 9.5, pad: 3 });

  const gGap = 3;
  const hasSafe = !!(h.safe && h.safe.length);
  const hCell = Math.floor((cw2 - 14 - (BAG_COLS - 1) * gGap) / BAG_COLS);
  const vBudget = lh - 26 - (hasSafe ? 44 : 12) - (BAG_ROWS - 1) * gGap;
  const vCell = Math.floor(vBudget / BAG_ROWS);
  const cell = Math.max(22, Math.min(48, hCell, vCell));
  const gx = x2 + Math.floor((cw2 - (BAG_COLS * cell + (BAG_COLS - 1) * gGap)) * 0.5);
  const gy = ly + 26;

  for (let r = 0; r < BAG_ROWS; r++) {
    for (let c = 0; c < BAG_COLS; c++) {
      drawSocketFrame(ctx, gx + c * (cell + gGap), gy + r * (cell + gGap), cell, { border: '#2e2419' });
    }
  }

  for (let i = 0; i < h.bag.length; i++) {
    const it = h.bag[i];
    if (!it || !Number.isInteger(it.gx) || it.gx < 0 || !Number.isInteger(it.gy) || it.gy < 0) continue;
    const [gw, gh] = itemGridSize(it);
    const sx = gx + it.gx * (cell + gGap);
    const sy = gy + it.gy * (cell + gGap);
    const sw = gw * cell + (gw - 1) * gGap;
    const sh = gh * cell + (gh - 1) * gGap;
    const isSel = !!(sel && sel.side === 'bag' && sel.uid === it.uid);
    const hov = isHover(sx, sy, sw, sh);
    const rc = RARITY[it.rarity] ? RARITY[it.rarity].color : '#d9cfb8';

    drawRectSocket(ctx, sx, sy, sw, sh, { active: isSel || hov, border: isSel ? '#ffe278' : rc });
    const iconSc = Math.min(sw, sh) >= 64 ? 2 : 1;
    drawPxIcon(ctx, itemIconName(it), sx + sw * 0.5, sy + sh * 0.36, iconSc);
    const lbl = itemCellLabel(it, gw);
    const fontSz = gw >= 2 ? (cell >= 36 ? 9.5 : 8.5) : (cell >= 38 ? 8 : 7.5);
    drawFittedLines(ctx, lbl, sx + sw * 0.5, sy + sh * 0.72, sw - 5, (gh >= 2 || gw >= 2) ? 2 : 1, fontSz, rc, '700', fontSz + 1.5);

    if (isGearSlot(it.slot) && h.equip && h.equip[it.slot]) {
      const diff = (it.power || 0) - (h.equip[it.slot].power || 0);
      if (diff !== 0) textC(ctx, diff > 0 ? '▲' : '▼', sx + 4, sy + 7, 8, diff > 0 ? '#6ef293' : '#ff6b6b', 'left', '700');
    }
    if (it.slot === 'consumable') {
      pxText(ctx, 'x' + (it.qty || 1), sx + sw - 3, sy + 2, 0.8, '#9ef2b8', 'right');
    }
    addHit(sx, sy, sw, sh, (btn) => {
      if (btn === 2) {
        putBagItemToContainer(target, i);
      } else {
        U.lootSel = { side: 'bag', idx: i, uid: it.uid };
        BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.4 });
      }
    }, { item: it, eqSlot: isGearSlot(it.slot) ? it.slot : null });
  }

  if (hasSafe) {
    const safeY = gy + BAG_ROWS * cell + (BAG_ROWS - 1) * gGap + 4;
    const safeCell = Math.max(24, Math.min(34, cell));
    textC(ctx, '保险箱 · 阵亡也能带回', x2 + 9, safeY + 6, 8.5, '#8ff2c0', 'left', '700');
    const sgx = x2 + Math.floor((cw2 - (h.safe.length * safeCell + (h.safe.length - 1) * 4)) * 0.5);
    for (let si = 0; si < h.safe.length; si++) {
      const sx = sgx + si * (safeCell + 4), sy = safeY + 13;
      const it = h.safe[si];
      const isSel = !!(sel && sel.side === 'safe' && sel.idx === si);
      drawSocketFrame(ctx, sx, sy, safeCell, { active: isSel, border: '#3f8f70' });
      if (!it) continue;
      const rc = RARITY[it.rarity] ? RARITY[it.rarity].color : '#ddd';
      drawPxIcon(ctx, itemIconName(it), sx + safeCell * 0.5, sy + safeCell * 0.36, 1);
      drawFittedLines(ctx, itemCellLabel(it, 1), sx + safeCell * 0.5, sy + safeCell * 0.74, safeCell - 4, 1, 7.5, rc, '700', 8.5);
      addHit(sx, sy, safeCell, safeCell, (btn) => {
        if (btn === 2) {
          safeTake(si);
        } else {
          U.lootSel = { side: 'safe', idx: si, uid: it.uid };
          BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.4 });
        }
      }, { item: it });
    }
  }

  // ---------- 右栏：详情对比与操作 ----------
  drawGothicPanel(ctx, x3, ly, cw3, lh, { border: '#6e522b', noRivets: true });
  if (!selItem || !sel) {
    textC(ctx, '点选左侧物品查看详情', x3 + cw3 * 0.5, ly + lh * 0.42, 11, '#877863', 'center');
    textC(ctx, touch ? '可拿入背包、直接换装或直存保险箱' : '左键选中 · 右键可快速双向转移', x3 + cw3 * 0.5, ly + lh * 0.52, 9.5, '#665a4a', 'center');
    return;
  }

  const rarDef = RARITY[selItem.rarity] || { name: '普通', color: '#e6dfd0' };
  const [sbw, sbh] = itemBaseSize(selItem);
  const srcTag = selItem.source && DATA_SOURCES[selItem.source] ? (' · ' + DATA_SOURCES[selItem.source]) : '';
  const whereTxt = sel.side === 'container' ? '容器内' : (sel.side === 'bag' ? '行囊中' : '保险箱');
  drawFittedLines(ctx, itemDisplayName(selItem), x3 + cw3 * 0.5, ly + 16, cw3 - 14, 1, tight ? 11.5 : 12.5, rarDef.color, '700', 14);
  textC(ctx, whereTxt + ' · ' + rarDef.name + (SLOT_NAME[selItem.slot] || '') + ' · ' + sbw + '×' + sbh + '格' + srcTag, x3 + 10, ly + 33, 9, '#b0a28a', 'left');

  const val = salvageValue(selItem);
  const valStr = val > 0 ? ('估价 ' + val + '金' + (!isGearSlot(selItem.slot) ? ' (' + itemValuePerCell(selItem) + '/格)' : '')) : '不可出售';
  textC(ctx, valStr, x3 + 10, ly + 47, 9.5, val > 0 ? '#e8cb84' : '#f2b866', 'left', '700');

  const isGear = isGearSlot(selItem.slot);
  const compareTo = (sel.side !== 'safe' && isGear && h.equip) ? h.equip[selItem.slot] : null;
  let cy = ly + 62;
  if (compareTo) {
    textC(ctx, '对比已穿: ' + itemDisplayName(compareTo), x3 + 10, cy, 9, '#8d806b', 'left');
    cy += 13;
  }

  const hasEmptySafe = !!(h.safe && h.safe.some(x => !x));
  const safeBlocked = !!(selItem.noSafe || selItem.questItem);
  const bH = tight ? 24 : 27;
  const bGap = 4;

  const actions = [];
  if (sel.side === 'container') {
    actions.push({
      label: '拿进背包',
      primary: true,
      fn: () => {
        const res = takeContainerItem(target, sel.idx);
        if (res.ok && !hasLootLeft(target)) closeLootModal();
      },
    });
    if (isGear) {
      const eqCur = h.equip ? h.equip[selItem.slot] : null;
      actions.push({
        label: eqCur ? '直接换装 (旧装入箱)' : '直接穿戴',
        accent: true,
        fn: () => {
          const res = takeContainerItem(target, sel.idx, { equip: true });
          if (res.ok && !hasLootLeft(target)) closeLootModal();
        },
      });
    }
    if (!safeBlocked) {
      actions.push({
        label: hasEmptySafe ? '直存保险箱' : '保险箱已满',
        enabled: hasEmptySafe,
        fn: () => {
          const res = takeContainerItem(target, sel.idx, { toSafe: true });
          if (res.ok && !hasLootLeft(target)) closeLootModal();
        },
      });
    }
  } else if (sel.side === 'bag') {
    actions.push({
      label: selItem.questItem ? '任务核心不可移出' : '放入容器腾格',
      primary: !selItem.questItem,
      enabled: !selItem.questItem,
      fn: () => putBagItemToContainer(target, sel.idx),
    });
    if (!safeBlocked) {
      actions.push({
        label: hasEmptySafe ? '存入保险箱' : '保险箱已满',
        enabled: hasEmptySafe,
        fn: () => safeStore(sel.idx),
      });
    }
    if (isGear) {
      const eqCur = h.equip ? h.equip[selItem.slot] : null;
      actions.push({
        label: eqCur ? '替换穿戴' : '穿戴',
        accent: true,
        fn: () => equipItem(selItem, sel.idx),
      });
    } else if (selItem.slot === 'consumable' && (selItem.cid === 'potion' || selItem.cid === 'torch' || OIL_IDS.includes(selItem.cid))) {
      actions.push({
        label: selItem.cid === 'potion' ? '饮用治疗' : (selItem.cid === 'torch' ? '点燃火把' : '武器涂油'),
        accent: true,
        fn: () => {
          if (selItem.cid === 'potion') useHealthPotion();
          else if (selItem.cid === 'torch') useTorch();
          else useWeaponOil(selItem.cid);
        },
      });
    }
  } else if (sel.side === 'safe') {
    actions.push({
      label: '取回背包',
      primary: true,
      fn: () => safeTake(sel.idx),
    });
  }

  const statMaxY = ly + lh - actions.length * (bH + bGap) - 8;
  const rows = itemStatRows(selItem, compareTo);
  const stStep = tight ? 13 : 15;
  for (let i = 0; i < rows.length && cy < statMaxY; i++) {
    textC(ctx, rows[i].label, x3 + 10, cy, 10, '#bfb199', 'left');
    textC(ctx, rows[i].valText, x3 + cw3 - (rows[i].deltaText ? 48 : 10), cy, 10, '#f0e2c6', 'right', '600');
    if (rows[i].deltaText) textC(ctx, rows[i].deltaText, x3 + cw3 - 10, cy, 10, rows[i].delta > 0 ? '#6ef293' : '#ff6b6b', 'right', '700');
    cy += stStep;
  }
  if (selItem.legendaryDesc && cy < statMaxY) {
    drawWrappedText(ctx, '★ ' + selItem.legendaryDesc, x3 + 10, cy, cw3 - 20, 12, 9.5, '#ff9f4d');
  } else if (selItem.setId && cy < statMaxY) {
    const cnt = (h.stats && h.stats.setCounts && h.stats.setCounts[selItem.setId]) || 0;
    drawWrappedText(ctx, '套装(' + cnt + '/5) ' + (selItem.setDesc2 || ''), x3 + 10, cy, cw3 - 20, 12, 9, cnt >= 2 ? '#64e898' : '#7ea892');
  }

  let by = ly + lh - actions.length * (bH + bGap) - 4;
  for (const act of actions) {
    drawActionBtn(ctx, x3 + 10, by, cw3 - 20, bH, act.label, act.fn, {
      primary: act.primary,
      accent: act.accent,
      enabled: act.enabled,
      size: tight ? 10.5 : 11,
    });
    by += bH + bGap;
  }
}
