// 物品的右键菜单，以及详情区里同一组操作的按钮（给没有右键的触屏用，桌面上也留着）。
// 能做什么由 gameplay/item-actions.js 决定，这里只负责执行和画。
import { clamp } from '../core/util.js';
import { G, CAMP } from '../gameplay/state.js';
import { itemActions } from '../gameplay/item-actions.js';
import {
  equipItem, salvageItem, dropBagItem, safeStore, safeTake, unequipToBag, safeStoreEquip,
} from '../gameplay/inventory.js';
import { useHealthPotion, useTorch, useWeaponOil } from '../gameplay/skills.js';
import { unequipToStash, insureEquipped, equipFromStash, sellFromStash } from '../gameplay/camp.js';
import { U, closeItemMenu } from './context.js';
import { addHit, isHover, textC, drawGothicPanel } from './primitives.js';

// 配色和详情区原有的按钮一致：保险箱是绿的，分解是红的
const TONE = {
  normal:  { text: '#e6d5b2', border: '#6e522b', hov: '#c9a45c', bg: 'rgba(28,23,26,0.95)' },
  primary: { text: '#ffe394', border: '#d6993e', hov: '#ffe082', bg: 'rgba(66,44,20,0.96)' },
  safe:    { text: '#c8ffe4', border: '#3f8f70', hov: '#8ff2c0', bg: 'rgba(16,40,30,0.95)' },
  danger:  { text: '#e6a695', border: '#63382c', hov: '#c96249', bg: 'rgba(34,18,18,0.94)' },
};

// 执行一项操作。成功后把详情切到东西去了哪里。
export function runItemAction(entry, info) {
  if (!entry || !entry.enabled || !info) return false;
  const h = G.hero, it = info.item;
  if (!h || !it) return false;
  // 菜单开着的时候东西可能动过：动手之前按现状再核对一次下标
  if (info.idx >= 0) {
    const list = info.where === 'bag' ? h.bag : (info.where === 'safe' ? h.safe : CAMP.stash);
    const at = Array.isArray(list) ? list.indexOf(it) : -1;
    if (at < 0) return false;
    info.idx = at;
  }
  // 操作成功后才算下标：东西这时才到了背包或保险箱里
  const toBag = () => ({ kind: 'bag', idx: h.bag.indexOf(it), uid: it.uid });
  const toSafe = () => ({ kind: 'safe', idx: h.safe.indexOf(it), uid: it.uid });
  let ok = false;
  switch (entry.id) {
    // 局内：穿在身上的
    case 'unequip': ok = unequipToBag(info.slot); if (ok) U.invSel = toBag(); break;
    case 'safeEquip': ok = safeStoreEquip(info.slot); if (ok) U.invSel = toSafe(); break;
    // 局内：背包里的
    case 'use':
      if (it.slot === 'consumable') {
        ok = it.cid === 'potion' ? useHealthPotion() : (it.cid === 'torch' ? useTorch() : useWeaponOil(it.cid));
      }
      break;
    case 'equip': equipItem(it, info.idx); ok = h.equip[it.slot] === it; if (ok) U.invSel = { kind: 'equip', slot: it.slot }; break;
    case 'safe': ok = safeStore(info.idx); if (ok) U.invSel = toSafe(); break;
    case 'drop': ok = !!dropBagItem(info.idx); if (ok) U.invSel = null; break;
    case 'salvage': salvageItem(info.idx); ok = !h.bag.includes(it); if (ok) U.invSel = null; break;
    // 局内：保险箱里的
    case 'take': ok = safeTake(info.idx); if (ok) U.invSel = toBag(); break;
    // 基地仓库面板
    case 'unstash': ok = unequipToStash(info.slot); if (ok) U.campSel = { kind: 'stash', uid: it.uid }; break;
    case 'insure': ok = insureEquipped(info.slot); break;
    case 'wear': ok = equipFromStash(info.idx); if (ok) U.campSel = { kind: 'equip', slot: it.slot }; break;
    case 'sell': sellFromStash(info.idx); ok = !CAMP.stash.includes(it); if (ok) U.campSel = null; break;
    default: break;
  }
  return ok;
}

// 详情区里的一行按钮，并排铺满宽 w。
export function drawItemActionRow(ctx, target, x, y, w, bh) {
  const info = itemActions(target);
  if (!info) return false;
  const n = info.list.length, gap = 6, bw = Math.floor((w - gap * (n - 1)) / n);
  for (let i = 0; i < n; i++) {
    const a = info.list[i];
    const bx = x + i * (bw + gap), hov = isHover(bx, y, bw, bh), on = a.enabled;
    drawGothicPanel(ctx, bx, y, bw, bh, {
      border: !on ? '#3f3428' : (hov ? TONE[a.tone].hov : TONE[a.tone].border),
      topBg: on ? TONE[a.tone].bg : 'rgba(20,17,22,0.95)',
      noRivets: true,
    });
    textC(ctx, a.label, bx + bw * 0.5, y + bh * 0.5, bh < 30 ? 11 : 12, !on ? '#6f6353' : TONE[a.tone].text, 'center', '700');
    addHit(bx, y, bw, bh, () => runItemAction(a, info), null, { action: a.id });
  }
  return true;
}

// 右键菜单。画在所有面板之后，所以它的点击区域排在最上面。
export function drawItemMenu(ctx) {
  const m = U.itemMenu;
  if (!m) return;
  // 菜单只属于局内背包面板或基地仓库面板，面板关了菜单也不留
  const hostOpen = (G.scene === 'raid' && U.invOpen) || (G.scene === 'camp' && U.campTab === 'stash');
  const info = hostOpen ? itemActions(m) : null;
  if (!info) { U.itemMenu = null; return; }

  const pad = 5, rowH = 26, noteH = 18, SEP = 7;
  // 宽度按最长的一行估：左边是操作的文字，不可用的右边还跟着原因
  let w = 150;
  for (const a of info.list) w = Math.max(w, a.label.length * 12 + (a.enabled ? 0 : a.reason.length * 10 + 14) + 26, a.sub.length * 10 + 20);
  w = Math.min(w, 210);
  let height = pad * 2 + noteH;
  for (let i = 0; i < info.list.length; i++) height += rowH + (info.list[i].tone === 'danger' && i > 0 ? SEP : 0);

  // 默认弹在鼠标右下，出屏幕就往左、往上翻
  let x = m.x + 2, y = m.y + 2;
  if (x + w > U.W - 6) x = m.x - w - 2;
  if (y + height > U.H - 6) y = m.y - height - 2;
  x = clamp(x, 6, Math.max(6, U.W - w - 6));
  y = clamp(y, 6, Math.max(6, U.H - height - 6));

  // 点菜单外面只关菜单，不会碰到下面的格子
  addHit(0, 0, U.W, U.H, closeItemMenu);
  drawGothicPanel(ctx, x, y, w, height, { border: '#a37736', glow: true, cornerSize: 6 });

  let ry = y + pad, hov = null;
  for (let i = 0; i < info.list.length; i++) {
    const a = info.list[i];
    if (a.tone === 'danger' && i > 0) {
      // 危险操作和上面的隔开
      ctx.strokeStyle = 'rgba(180,140,72,0.28)';
      ctx.beginPath();
      ctx.moveTo(x + 8, ry + 3);
      ctx.lineTo(x + w - 8, ry + 3);
      ctx.stroke();
      ry += SEP;
    }
    const on = isHover(x + 3, ry, w - 6, rowH);
    if (on) hov = a;
    if (on && a.enabled) {
      ctx.fillStyle = 'rgba(255,214,112,0.14)';
      ctx.fillRect(x + 3, ry, w - 6, rowH);
    }
    textC(ctx, a.label, x + 12, ry + rowH * 0.5, 12, a.enabled ? TONE[a.tone].text : '#6f6353', 'left', a.tone === 'danger' ? '700' : '600');
    // 不可用的原因直接写在行里，不用把鼠标移上去才知道为什么是灰的
    if (!a.enabled && a.reason) textC(ctx, a.reason, x + w - 10, ry + rowH * 0.5, 10, '#c98f7a', 'right');
    addHit(x + 3, ry, w - 6, rowH, () => {
      // 不可用的点了不动，说明栏里写着原因
      if (!a.enabled) return;
      closeItemMenu();
      // 菜单开着的时候东西可能动过：按现状再算一次
      const now = itemActions(m);
      const cur = now && now.list.find(e => e.id === a.id);
      if (cur) runItemAction(cur, now);
    }, null, { menu: a.id, on: a.enabled });
    ry += rowH;
  }

  // 最下面一行说明：悬停项的说明，不可用时写原因
  let note = hov ? (hov.sub || hov.reason) : '';
  const maxChars = Math.floor((w - 16) / 10);
  if (note.length > maxChars) note = note.slice(0, Math.max(1, maxChars - 1)) + '…';
  if (note) textC(ctx, note, x + w * 0.5, ry + noteH * 0.5, 10, hov.enabled ? '#a89c86' : '#c98f7a', 'center');
}
