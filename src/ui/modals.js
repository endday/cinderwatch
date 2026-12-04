import { clamp } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { SKILL_KEY_LABELS, calcSalvageGold, calcGambleCost, calcEnhanceCost } from '../core/formulas.js';
import { STORAGE, STORAGE_KEYS } from '../core/storage.js';
import { SKILLS, SKILL_IDS } from '../data/skills.js';
import { RARITY, SLOT_NAME } from '../data/items.js';
import { G, CAMP } from '../gameplay/state.js';
import { addFloater } from '../gameplay/combat-text.js';
import { selectOrConfirmSkillCard, selectOrConfirmReplaceSlot, cancelReplaceSkill } from '../gameplay/skill-tree.js';
import { gambleItem, enhanceEquipped, itemDisplayName, itemSummary, itemStatRows, safeStore, safeTake, salvageValue, salvageItem, BAG_CAP } from '../gameplay/inventory.js';
import { returnToCamp } from '../gameplay/camp.js';
import { safeCapOf } from '../data/camp.js';
import {
  U, safeInsets, validateInvState, selectInvBag, selectInvEquip, confirmOrArmInvAction, openItemMenu, isTouchHud,
} from './context.js';
import {
  addHit, isHover, textC, pxText, drawPxIcon, drawGothicPanel, drawSocketFrame, drawWrappedText,
} from './primitives.js';
import { drawItemActionRow } from './item-menu.js';

export function drawPauseModal(ctx) {
  if (!G.paused || U.invOpen || U.forgeOpen || U.worldMapOpen || (G.hero && G.hero.skillChoice) || G.phase !== 'play') return;
  ctx.fillStyle = 'rgba(4, 3, 7, 0.52)';
  ctx.fillRect(0, 0, U.W, U.H);
  const sf = safeInsets();
  const safeH = U.H - sf[1] - sf[3] - 16;
  const pw = Math.min(340, U.W - sf[0] - sf[2] - 24);
  const ph = Math.min(180, safeH);
  const px = sf[0] + (U.W - sf[0] - sf[2] - pw) * 0.5;
  const py = sf[1] + (U.H - sf[1] - sf[3] - ph) * 0.5;
  drawGothicPanel(ctx, px, py, pw, ph, { border: '#c7933e', glow: true, cornerSize: 9 });
  textC(ctx, '✦ 游戏已暂停 ✦', px + pw * 0.5, py + ph * 0.28, 18, '#f5d284', 'center', '700');
  textC(ctx, '可在右上角随时切换静音、暂停或横屏旋转', px + pw * 0.5, py + ph * 0.49, 11.5, '#bfb093', 'center');
  const bw = 156, bh = 36, bx = px + pw * 0.5 - bw * 0.5, by = py + ph - 50;
  const hov = isHover(bx, by, bw, bh);
  drawGothicPanel(ctx, bx, by, bw, bh, { border: hov ? '#ffe082' : '#9c7131' });
  textC(ctx, '继续战斗 [P]', bx + bw * 0.5, by + bh * 0.5, 13.5, '#ffe394', 'center', '700');
  addHit(bx, by, bw, bh, () => { G.paused = false; });
}

export function drawSkillAltarModal(ctx) {
  const h = G.hero;
  if (!h || !h.skillChoice) return;
  const ch = h.skillChoice;

  ctx.fillStyle = 'rgba(4, 3, 7, 0.76)';
  ctx.fillRect(0, 0, U.W, U.H);

  const sf = safeInsets(), padL = sf[0], padT = sf[1], padR = sf[2], padB = sf[3];
  const safeH = U.H - padT - padB - 16;
  const pw = Math.min(700, U.W - padL - padR - 24);
  const ph = Math.min(ch.replaceCard ? 365 : 350, safeH);
  const tight = ph < 310;
  const px = padL + (U.W - padL - padR - pw) * 0.5;
  const py = padT + (U.H - padT - padB - ph) * 0.5;
  drawGothicPanel(ctx, px, py, pw, ph, { border: '#c7933e', glow: true, cornerSize: 10 });

  if (ch.replaceCard) {
    const rc = ch.replaceCard;
    const rcId = typeof rc === 'string' ? rc : rc.id;
    const rcSk = SKILLS[rcId];
    textC(ctx, '✦ 技能槽位已满 · 选择替换的槽位 ✦', px + pw * 0.5, py + (tight ? 20 : 26), tight ? 15 : 17, '#ffcf6e', 'center', '700');
    textC(ctx, '时间已暂停 · 待学习：' + (rcSk ? rcSk.name : rcId) + ' (Lv.1) · 点击选中槽位，再次点击确认 [1/2/3]', px + pw * 0.5, py + (tight ? 40 : 50), tight ? 11 : 12, '#d6c6a5', 'center');

    const cw = (pw - 56) / 3;
    const cy = py + (tight ? 54 : 76), chH = ph - (tight ? 102 : 138);
    for (let i = 0; i < 3; i++) {
      const sx = px + 18 + i * (cw + 10);
      const cur = h.skillSlots[i];
      const curSk = cur ? SKILLS[cur.id] : null;
      const sel = ch.replaceIdx === i;
      const hov = isHover(sx, cy, cw, chH);
      drawGothicPanel(ctx, sx, cy, cw, chH, {
        border: sel ? '#ff9f68' : (hov ? '#ffd06b' : '#735428'),
        topBg: sel ? 'rgba(56,30,18,0.98)' : (hov ? 'rgba(42,30,22,0.96)' : 'rgba(20,16,24,0.95)'),
        glow: sel,
      });
      textC(ctx, '槽位 ' + (i + 1) + ' [' + SKILL_KEY_LABELS[i] + ']' + (sel ? ' ★' : ''), sx + cw * 0.5, cy + 15, 11.5, sel ? '#ffd4a3' : '#bda478', 'center', sel ? '700' : '600');
      if (curSk) {
        const sock = tight ? 36 : 46;
        drawSocketFrame(ctx, sx + cw * 0.5 - sock * 0.5, cy + (tight ? 25 : 33), sock, { active: sel || hov });
        drawPxIcon(ctx, curSk.icon, sx + cw * 0.5, cy + (tight ? 43 : 56), 2);
        textC(ctx, curSk.name + ' (Lv.' + (cur.rank || 1) + ')', sx + cw * 0.5, cy + (tight ? 72 : 94), tight ? 12 : 13.5, '#f2d28b', 'center', '700');
        textC(ctx, '替换为 -> ' + (rcSk ? rcSk.name : rcId), sx + cw * 0.5, cy + (tight ? 91 : 116), 11, '#ff8e70', 'center');
        if (chH >= 158) {
          const dtxt = typeof curSk.desc === 'function' ? curSk.desc(cur.rank || 1) : (curSk.desc || '');
          drawWrappedText(ctx, dtxt, sx + 12, cy + (tight ? 108 : 135), cw - 24, 14, 10.5, '#9f9482');
        }
      }
      const ctaH = tight ? 22 : 26, ctaW = cw - 20, ctaX = sx + 10, ctaY = cy + chH - ctaH - 7;
      if (sel) {
        drawGothicPanel(ctx, ctaX, ctaY, ctaW, ctaH, {
          border: '#ff9f68',
          topBg: 'rgba(125, 52, 22, 0.92)',
          botBg: 'rgba(68, 25, 10, 0.95)',
          glow: true,
          noRivets: true,
        });
        textC(ctx, '再次点击 · 确认替换', sx + cw * 0.5, ctaY + ctaH * 0.5, 11.5, '#ffe0b8', 'center', '700');
      } else {
        textC(ctx, '点击选中此槽位', sx + cw * 0.5, ctaY + ctaH * 0.5, 11, '#9c8564', 'center', '600');
      }
      addHit(sx, cy, cw, chH, () => selectOrConfirmReplaceSlot(i));
    }

    const bw = 148, bh = tight ? 30 : 34, bx = px + pw * 0.5 - bw * 0.5, by = py + ph - bh - 10;
    const bhov = isHover(bx, by, bw, bh);
    drawGothicPanel(ctx, bx, by, bw, bh, { border: bhov ? '#f0c467' : '#785a2c' });
    textC(ctx, '返回三选一 [Esc]', bx + bw * 0.5, by + bh * 0.5, 12.5, '#e8d7b2', 'center', '600');
    addHit(bx, by, bw, bh, () => cancelReplaceSkill());
    return;
  }

  textC(ctx, '✦ 晋升 Lv.' + h.lvl + ' · 暗黑技能祭坛 ✦', px + pw * 0.5, py + (tight ? 20 : 26), tight ? 15.5 : 18, '#f6d17a', 'center', '700');
  textC(ctx, '时间已暂停 · 点击选中技能，再次点击确认 [1 / 2 / 3]', px + pw * 0.5, py + (tight ? 40 : 50), tight ? 11.5 : 12.5, '#bfb093', 'center');

  const cards = ch.cards || [];
  const hasEmptySlot = !!(h.skillSlots && h.skillSlots.some(s => !s));
  const cw = (pw - 56) / 3;
  const cy = py + (tight ? 54 : 72), chH = ph - (tight ? 68 : 92);
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    const cid = typeof card === 'string' ? card : card.id;
    const sk = SKILLS[cid];
    if (!sk) continue;
    const nextRk = card.nextRank || card.rank || 1;
    const isUp = nextRk > 1;
    const sx = px + 18 + i * (cw + 10);
    const sel = ch.selectedIdx === i;
    const hov = isHover(sx, cy, cw, chH);

    drawGothicPanel(ctx, sx, cy, cw, chH, {
      border: sel ? '#ffe278' : (hov ? '#d4a348' : (isUp ? '#9c6a27' : '#5e4726')),
      topBg: sel ? 'rgba(54, 39, 20, 0.98)' : (hov ? 'rgba(34, 26, 20, 0.96)' : 'rgba(18, 15, 22, 0.96)'),
      glow: sel,
    });

    pxText(ctx, '[' + (i + 1) + ']', sx + 8, cy + 8, 1, sel ? '#ffe890' : '#9c8b6d', 'left');
    if (sel) textC(ctx, '★ 已选中', sx + 34, cy + 13, 10.5, '#ffe890', 'left', '700');
    const badge = isUp ? '升级 Lv.' + (nextRk - 1) + '->' + nextRk : '新技能';
    textC(ctx, badge, sx + cw - 8, cy + 13, 11, isUp ? '#ffd166' : '#7ae0ff', 'right', '700');

    const sock = tight ? 38 : 50;
    drawSocketFrame(ctx, sx + cw * 0.5 - sock * 0.5, cy + (tight ? 23 : 31), sock, { active: sel || hov || isUp });
    drawPxIcon(ctx, sk.icon, sx + cw * 0.5, cy + (tight ? 42 : 56), 2);

    textC(ctx, sk.name, sx + cw * 0.5, cy + (tight ? 74 : 98), tight ? 13 : 14.5, '#f5d996', 'center', '700');
    textC(ctx, '法力 ' + sk.mana + ' · 冷却 ' + sk.cd + 's', sx + cw * 0.5, cy + (tight ? 91 : 118), 11, '#7cbdff', 'center');

    const descTxt = typeof sk.desc === 'function' ? sk.desc(nextRk) : (sk.desc || '');
    drawWrappedText(ctx, descTxt, sx + 12, cy + (tight ? 108 : 138), cw - 24, tight ? 14 : 16, tight ? 10.5 : 11.5, '#d8ccb4');

    const ctaH = tight ? 24 : 28, ctaW = cw - 20, ctaX = sx + 10, ctaY = cy + chH - ctaH - 8;
    if (sel) {
      drawGothicPanel(ctx, ctaX, ctaY, ctaW, ctaH, {
        border: '#ffe078',
        topBg: 'rgba(120, 76, 20, 0.92)',
        botBg: 'rgba(66, 38, 10, 0.95)',
        glow: true,
        noRivets: true,
      });
      const cTxt = isUp ? '再次点击 · 确认升级' : (hasEmptySlot ? '再次点击 · 确认习得' : '再次点击 · 选择替换');
      textC(ctx, cTxt, sx + cw * 0.5, ctaY + ctaH * 0.5, tight ? 11 : 11.5, '#fff0b3', 'center', '700');
    } else {
      textC(ctx, isUp ? '点击选中 · 强化技能' : '点击选中 · 习得技能', sx + cw * 0.5, ctaY + ctaH * 0.5, 11.5, hov ? '#f0cf88' : '#b89450', 'center', '600');
    }

    addHit(sx, cy, cw, chH, () => selectOrConfirmSkillCard(i));
  }
}

export function drawForgeModal(ctx) {
  if (!U.forgeOpen || !G.hero) return;
  const h = G.hero;
  const sf = safeInsets(), padL = sf[0], padT = sf[1], padR = sf[2], padB = sf[3];
  const safeH = U.H - padT - padB - 16;
  const pw = Math.min(620, U.W - padL - padR - 24);
  const ph = Math.min(370, safeH);
  const tight = ph < 320;
  const px = padL + (U.W - padL - padR - pw) * 0.5;
  const py = padT + (U.H - padT - padB - ph) * 0.5;

  drawGothicPanel(ctx, px, py, pw, ph, { border: '#d48735', glow: true, cornerSize: 10 });
  textC(ctx, '✦ 灰烬铁砧 · 神秘铸造 ✦', px + pw * 0.5, py + (tight ? 19 : 24), tight ? 15 : 17, '#ffbe66', 'center', '700');

  const cxBtn = px + pw - 32, cyBtn = py + 8;
  drawSocketFrame(ctx, cxBtn, cyBtn, 24, { active: isHover(cxBtn, cyBtn, 24, 24) });
  pxText(ctx, 'X', cxBtn + 12, cyBtn + 6, 1.15, '#e8c488', 'center');
  addHit(cxBtn, cyBtn, 24, 24, () => { U.forgeOpen = false; });

  const lw = Math.floor(pw * 0.42) - 16, lx = px + 14, ly = py + (tight ? 38 : 50), lh = ph - (tight ? 48 : 64);
  drawGothicPanel(ctx, lx, ly, lw, lh, { border: '#755229', noRivets: true });
  textC(ctx, '古旧赌博盲盒', lx + lw * 0.5, ly + (tight ? 16 : 22), 13.5, '#f2cc7e', 'center', '700');
  const iconBox = tight ? 40 : 52;
  drawSocketFrame(ctx, lx + lw * 0.5 - iconBox * 0.5, ly + (tight ? 30 : 42), iconBox, { active: true });
  drawPxIcon(ctx, 'forge', lx + lw * 0.5, ly + (tight ? 50 : 68), 2);
  textC(ctx, '随机铸造高阶装备', lx + lw * 0.5, ly + (tight ? 84 : 110), 11.5, '#cbbba0', 'center');
  textC(ctx, '较高概率出产稀有 / 暗金', lx + lw * 0.5, ly + (tight ? 100 : 128), 11, '#e89d41', 'center');

  const gambleCost = calcGambleCost(G.scene === 'raid' ? G.level : (CAMP.unlockedFloor | 0));
  const canGam = G.gold >= gambleCost;
  const gbh = tight ? 32 : 38;
  const gbx = lx + 16, gby = ly + (tight ? 116 : 154), gbw = lw - 32;
  const ghov = isHover(gbx, gby, gbw, gbh);
  drawGothicPanel(ctx, gbx, gby, gbw, gbh, {
    border: canGam ? (ghov ? '#ffe082' : '#d6993e') : '#4a3d2e',
    topBg: canGam ? 'rgba(65,38,18,0.95)' : 'rgba(24,20,24,0.95)',
  });
  textC(ctx, '赌博 (' + gambleCost + ' 金)', gbx + gbw * 0.5, gby + gbh * 0.5, 12.5, canGam ? '#ffd770' : '#7a6c5e', 'center', '700');
  addHit(gbx, gby, gbw, gbh, () => {
    const ok = gambleItem();
    if (ok) {
      const last = G.loot[G.loot.length - 1];
      const it = ok && ok.slot ? ok : (last && last.item);
      U._gambleMsg = it
        ? { name: '铸出: ' + itemDisplayName(it), col: RARITY[it.rarity] ? RARITY[it.rarity].color : '#ffd260' }
        : { name: '铸造成功！', col: '#ffd260' };
    } else {
      U._gambleMsg = { name: '金币不足', col: '#ff6e6e' };
    }
  });

  if (U._gambleMsg) {
    textC(ctx, U._gambleMsg.name, lx + lw * 0.5, gby + gbh + 18, 11, U._gambleMsg.col, 'center', '700');
  }
  pxText(ctx, 'GOLD: ' + G.gold, lx + lw * 0.5, ly + lh - 18, 1.1, '#f2c85b', 'center');

  const rx = lx + lw + 12, rw = pw - lw - 40;
  drawGothicPanel(ctx, rx, ly, rw, lh, { border: '#755229', noRivets: true });
  textC(ctx, '装备精炼强化 (+1 ~ +5)', rx + rw * 0.5, ly + (tight ? 16 : 22), 13.5, '#f2cc7e', 'center', '700');

  const slots = ['weapon', 'shield', 'armor', 'helm'];
  const rowTop = ly + (tight ? 32 : 40);
  const rowGap = 4;
  const rowH = Math.max(40, Math.min(58, Math.floor((lh - (rowTop - ly) - 8 - rowGap * 3) / 4)));
  for (let i = 0; i < slots.length; i++) {
    const sl = slots[i];
    const ry = rowTop + i * (rowH + rowGap);
    const it = h.equip ? h.equip[sl] : null;
    drawGothicPanel(ctx, rx + 8, ry, rw - 16, rowH, { border: '#4e3b24', noRivets: true });
    if (it) {
      const rc = RARITY[it.rarity] ? RARITY[it.rarity].color : '#d9cfb8';
      const enh = it.enhance || 0;
      const cost = calcEnhanceCost(enh);
      textC(ctx, itemDisplayName(it), rx + 16, ry + rowH * 0.32, 12, rc, 'left', '700');
      textC(ctx, itemSummary(it), rx + 16, ry + rowH * 0.68, 10, '#a89c86', 'left');

      const ebw = 82, ebh = Math.min(32, rowH - 10), ebx = rx + rw - ebw - 14, eby = ry + (rowH - ebh) * 0.5;
      const maxOut = enh >= 5;
      const canEnh = !maxOut && G.gold >= cost;
      const ehov = isHover(ebx, eby, ebw, ebh);
      drawGothicPanel(ctx, ebx, eby, ebw, ebh, {
        border: maxOut ? '#6d5e3a' : (canEnh ? (ehov ? '#ffd978' : '#b57b2d') : '#45382c'),
        noRivets: true,
      });
      textC(ctx, maxOut ? '已满级' : ('强化 ' + cost + '金'), ebx + ebw * 0.5, eby + ebh * 0.5, 11, maxOut ? '#a89668' : (canEnh ? '#ffe08a' : '#7a6c5e'), 'center', '700');
      addHit(ebx, eby, ebw, ebh, () => {
        enhanceEquipped(sl);
      });
    } else {
      textC(ctx, (SLOT_NAME[sl] || sl) + ' · 未穿戴', rx + 16, ry + rowH * 0.5, 11.5, '#695d4f', 'left');
    }
  }
}

export function drawInventoryModal(ctx) {
  if (!U.invOpen || !G.hero) return;
  const h = G.hero;
  validateInvState(h);

  ctx.fillStyle = 'rgba(4, 3, 7, 0.72)';
  ctx.fillRect(0, 0, U.W, U.H);

  const sf = safeInsets(), padL = sf[0], padT = sf[1], padR = sf[2], padB = sf[3];
  const safeH = U.H - padT - padB - 16;
  const pw = Math.min(760, U.W - padL - padR - 20);
  const ph = Math.min(440, safeH);
  const tight = ph < 365 || pw < 620;
  const px = padL + (U.W - padL - padR - pw) * 0.5;
  const py = padT + (U.H - padT - padB - ph) * 0.5;

  drawGothicPanel(ctx, px, py, pw, ph, { border: '#a37736', glow: true, cornerSize: 10 });

  const hdrH = tight ? 28 : 32;
  const hdrY = py + 8;
  const eqSkillCount = h.skillSlots ? h.skillSlots.filter(Boolean).length : 0;
  const tabs = [
    { id: 'gear', label: '装备与行囊' },
    { id: 'skills', label: '已装技能 (' + eqSkillCount + '/3)' },
  ];
  let txCur = px + 12;
  for (const tb of tabs) {
    const tw = tb.id === 'skills' ? (tight ? 114 : 128) : (tight ? 98 : 112);
    const act = U.invTab === tb.id;
    const hov = isHover(txCur, hdrY, tw, hdrH);
    drawGothicPanel(ctx, txCur, hdrY, tw, hdrH, {
      border: act ? '#ffd670' : (hov ? '#b38945' : '#574225'),
      topBg: act ? 'rgba(66, 46, 22, 0.96)' : 'rgba(20, 16, 24, 0.94)',
      noRivets: true,
    });
    textC(ctx, tb.label, txCur + tw * 0.5, hdrY + hdrH * 0.5, tight ? 11.5 : 12.5, act ? '#ffe596' : '#baa888', 'center', act ? '700' : '600');
    addHit(txCur, hdrY, tw, hdrH, () => {
      if (U.invTab !== tb.id) {
        U.invTab = tb.id;
        U.invConfirm = null;
        U.invSel = tb.id === 'skills' ? { kind: 'skill', slotIdx: 0 } : null;
        validateInvState(h);
        BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.45 });
      }
    });
    txCur += tw + 8;
  }

  const cxBtn = px + pw - 32, cyBtn = py + 8;
  if (U.invTab === 'gear') {
    const aeOn = G.autoEquip !== false;
    const aeW = tight ? 96 : 108;
    const aeX = cxBtn - aeW - 8;
    const aeHov = isHover(aeX, hdrY, aeW, hdrH);
    drawGothicPanel(ctx, aeX, hdrY, aeW, hdrH, {
      border: aeOn ? (aeHov ? '#8ff2a8' : '#4a9e60') : (aeHov ? '#b39562' : '#524436'),
      topBg: aeOn ? 'rgba(22, 46, 28, 0.95)' : 'rgba(24, 21, 28, 0.94)',
      noRivets: true,
    });
    textC(ctx, '自动换装: ' + (aeOn ? '开' : '关'), aeX + aeW * 0.5, hdrY + hdrH * 0.5, tight ? 11 : 12, aeOn ? '#8bf2a6' : '#a89982', 'center', '700');
    addHit(aeX, hdrY, aeW, hdrH, () => {
      G.autoEquip = !(G.autoEquip !== false);
      STORAGE.setBool(STORAGE_KEYS.autoEquip, G.autoEquip);
      BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.5 });
      addFloater(h.x, h.y + 1.8, h.z, '拾取自动换装: ' + (G.autoEquip ? '开启' : '关闭'), G.autoEquip ? '#8bf2a6' : '#cbb892', 1.0);
    }, {
      title: '拾取自动换装开关',
      body: '开启时捡到战力更高的地面装备会自动穿戴；\n关闭时所有拾取装备均放入背包，需手动确认更换。',
    });
  }

  drawSocketFrame(ctx, cxBtn, cyBtn, 24, { active: isHover(cxBtn, cyBtn, 24, 24) });
  pxText(ctx, 'X', cxBtn + 12, cyBtn + 6, 1.15, '#e8c488', 'center');
  addHit(cxBtn, cyBtn, 24, 24, () => { U.invOpen = false; U.invConfirm = null; });

  const ly = py + hdrH + (tight ? 14 : 18);
  const lh = ph - (ly - py) - (tight ? 10 : 12);
  const st = h.stats || {};

  if (U.invTab === 'skills') {
    const gapS = 10;
    const lwS = Math.floor((pw - 24 - gapS) * 0.43);
    const lxS = px + 12;
    const rxS = lxS + lwS + gapS;
    const rwS = pw - 24 - lwS - gapS;

    drawGothicPanel(ctx, lxS, ly, lwS, lh, { border: '#5c4627', noRivets: true });
    textC(ctx, '已装备主动技能槽位', lxS + 12, ly + 14, 12, '#e8c67a', 'left', '700');

    const cdr = st.cdr || 1;
    const slotTop = ly + 26;
    const slotFoot = 28;
    const slotGap = 5;
    const slotH = Math.max(46, Math.floor((lh - (slotTop - ly) - slotFoot - slotGap * 2) / 3));
    const selIdx = (U.invSel && U.invSel.kind === 'skill') ? clamp(U.invSel.slotIdx, 0, 2) : 0;

    for (let i = 0; i < 3; i++) {
      const sy = slotTop + i * (slotH + slotGap);
      const sl = h.skillSlots ? h.skillSlots[i] : null;
      const sk = sl && SKILLS[sl.id] ? SKILLS[sl.id] : null;
      const sel = selIdx === i;
      const hov = isHover(lxS + 8, sy, lwS - 16, slotH);
      drawGothicPanel(ctx, lxS + 8, sy, lwS - 16, slotH, {
        border: sel ? '#ffd870' : (hov ? '#a88446' : (sk ? '#574328' : '#33281d')),
        topBg: sel ? 'rgba(54, 40, 22, 0.96)' : 'rgba(18, 15, 22, 0.94)',
        glow: sel,
        noRivets: true,
      });
      const icSz = Math.min(36, slotH - 12);
      const icX = lxS + 14, icY = sy + (slotH - icSz) * 0.5;
      drawSocketFrame(ctx, icX, icY, icSz, { active: sel || !!sk, border: sk ? sk.col : '#3a2d20' });
      if (sk) {
        drawPxIcon(ctx, sk.icon, icX + icSz * 0.5, icY + icSz * 0.5, icSz >= 34 ? 2 : 1.5);
        textC(ctx, sk.name, icX + icSz + 10, sy + slotH * 0.34, tight ? 12 : 13, sk.col || '#f5d996', 'left', '700');
        textC(ctx, 'Lv.' + (sl.rank || 1) + '/5', lxS + lwS - 16, sy + slotH * 0.34, 11, '#ffd466', 'right', '700');
        const effCd = (sk.cd * cdr).toFixed(1);
        textC(ctx, '[' + SKILL_KEY_LABELS[i] + '] · 耗蓝 ' + sk.mana + ' · ' + effCd + 's', icX + icSz + 10, sy + slotH * 0.70, 10.5, '#b6aa94', 'left');
      } else {
        pxText(ctx, String(i + 1), icX + icSz * 0.5, icY + icSz * 0.5 - 3, 1.1, '#615342', 'center');
        textC(ctx, '槽位 ' + (i + 1) + ' [' + SKILL_KEY_LABELS[i] + '] · 未解锁', icX + icSz + 10, sy + slotH * 0.36, 11.5, '#7a6c5a', 'left', '600');
        textC(ctx, '升级后于技能祭坛习得', icX + icSz + 10, sy + slotH * 0.70, 10, '#5c5042', 'left');
      }
      addHit(lxS + 8, sy, lwS - 16, slotH, () => {
        U.invSel = { kind: 'skill', slotIdx: i };
        BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.45 });
      });
    }
    textC(
      ctx,
      '技能增伤 +' + Math.round((st.skillBonus || 0) * 100) + '% · 冷却缩减 ' + Math.round((1 - cdr) * 100) + '%',
      lxS + lwS * 0.5, ly + lh - 13, 10.5, '#cbb68e', 'center'
    );

    drawGothicPanel(ctx, rxS, ly, rwS, lh, { border: '#6e522b', noRivets: true });
    const curSl = h.skillSlots ? h.skillSlots[selIdx] : null;
    const curSk = curSl && SKILLS[curSl.id] ? SKILLS[curSl.id] : null;
    if (curSk) {
      const rk = curSl.rank || 1;
      const effCd = (curSk.cd * cdr).toFixed(1);
      drawSocketFrame(ctx, rxS + 14, ly + 14, 44, { active: true, border: curSk.col });
      drawPxIcon(ctx, curSk.icon, rxS + 36, ly + 36, 2);
      textC(ctx, curSk.name, rxS + 68, ly + 26, tight ? 15 : 16.5, curSk.col || '#ffd880', 'left', '700');
      textC(ctx, '槽位 ' + (selIdx + 1) + ' [' + SKILL_KEY_LABELS[selIdx] + '] · Lv.' + rk + ' / 5', rxS + 68, ly + 47, 11.5, '#e8d4a6', 'left');

      const chipY = ly + 66;
      const chips = [
        ['消耗: ' + curSk.mana + ' 法力', '#79beff'],
        ['基础冷却: ' + curSk.cd.toFixed(1) + 's', '#cbb894'],
        ['实际冷却: ' + effCd + 's', cdr < 0.99 ? '#8ff2a8' : '#e6d5b2'],
      ];
      const chipW = Math.floor((rwS - 36) / 3);
      for (let c = 0; c < chips.length; c++) {
        const cxC = rxS + 14 + c * (chipW + 4);
        drawGothicPanel(ctx, cxC, chipY, chipW, 24, { border: '#473621', noRivets: true });
        textC(ctx, chips[c][0], cxC + chipW * 0.5, chipY + 12, 10.5, chips[c][1], 'center', '600');
      }

      const effY = chipY + 38;
      textC(ctx, '当前效果 (Lv.' + rk + ')', rxS + 14, effY, 12, '#f0ce82', 'left', '700');
      const curDesc = typeof curSk.desc === 'function' ? curSk.desc(rk) : (curSk.desc || '');
      drawWrappedText(ctx, curDesc, rxS + 14, effY + 18, rwS - 28, tight ? 15 : 17, tight ? 11.5 : 12.5, '#dfd3bc');

      const nxtY = effY + (tight ? 62 : 76);
      textC(ctx, rk < 5 ? ('下一级预览 (Lv.' + (rk + 1) + ')') : '已达最高等级', rxS + 14, nxtY, 12, rk < 5 ? '#7ae0ff' : '#ffd466', 'left', '700');
      const nxtDesc = rk < 5
        ? (typeof curSk.desc === 'function' ? curSk.desc(rk + 1) : '')
        : '★ 该技能已强化至满级 (Lv.5)，后续升级祭坛将提供其他未满级技能。';
      drawWrappedText(ctx, nxtDesc, rxS + 14, nxtY + 18, rwS - 28, tight ? 15 : 17, tight ? 11 : 12, rk < 5 ? '#b9d4e3' : '#d6b66f');

      const elemTxt = '面板伤害加成: 基础攻击 ' + Math.round(st.dmg || 0)
        + (st.skillBonus ? ' · 技能 +' + Math.round(st.skillBonus * 100) + '%' : '')
        + (st.fireDmg ? ' · 火 +' + Math.round(st.fireDmg * 100) + '%' : '')
        + (st.shockDmg ? ' · 雷 +' + Math.round(st.shockDmg * 100) + '%' : '')
        + (st.frostDmg ? ' · 冰 +' + Math.round(st.frostDmg * 100) + '%' : '');
      textC(ctx, elemTxt, rxS + 14, ly + lh - 14, 10.5, '#a89a82', 'left');
    } else {
      textC(ctx, '槽位 ' + (selIdx + 1) + ' [' + SKILL_KEY_LABELS[selIdx] + '] · 空槽位', rxS + 14, ly + 22, 14, '#e6c57a', 'left', '700');
      drawWrappedText(
        ctx,
        '升级触发「暗黑技能祭坛」三选一时可自由习得新技能（最多装备 3 个主动技能，满槽后可二步确认替换任意槽位）。',
        rxS + 14, ly + 44, rwS - 28, tight ? 15 : 17, 11.5, '#cfc1a7'
      );
      textC(ctx, '技能池总览 (共 ' + SKILL_IDS.length + ' 种)', rxS + 14, ly + 90, 11.5, '#b89f6d', 'left', '700');
      const rowTop = ly + 108;
      const colW = Math.floor((rwS - 34) / 2);
      const rStep = Math.floor((lh - 116) / 4);
      for (let k = 0; k < SKILL_IDS.length; k++) {
        const sk = SKILLS[SKILL_IDS[k]];
        const col = k % 2, row = Math.floor(k / 2);
        const sx = rxS + 14 + col * (colW + 6);
        const sy = rowTop + row * rStep;
        const eqSlot = h.skillSlots ? h.skillSlots.findIndex(s => s && s.id === sk.id) : -1;
        drawGothicPanel(ctx, sx, sy, colW, Math.max(28, rStep - 5), { border: eqSlot >= 0 ? sk.col : '#3e3020', noRivets: true });
        textC(ctx, sk.name + (eqSlot >= 0 ? ' [已装]' : ''), sx + 8, sy + Math.max(28, rStep - 5) * 0.5, 11, sk.col || '#ddd', 'left', eqSlot >= 0 ? '700' : '600');
        textC(ctx, sk.mana + '蓝/' + sk.cd + 's', sx + colW - 8, sy + Math.max(28, rStep - 5) * 0.5, 10, '#8ca8c4', 'right');
      }
    }
    return;
  }

  const iw = pw - 24;
  const colGap = 8;
  const cw1 = Math.floor(iw * 0.29);
  const cw2 = Math.floor(iw * 0.35);
  const cw3 = iw - cw1 - cw2 - colGap * 2;
  const x1 = px + 12, x2 = x1 + cw1 + colGap, x3 = x2 + cw2 + colGap;

  drawGothicPanel(ctx, x1, ly, cw1, lh, { border: '#5c4627', noRivets: true });
  const statLines = [
    ['攻击力', Math.round(st.dmg || 0), '#f2b866'],
    ['护甲', Math.round(st.armor || 0), '#9bb8d4'],
    ['生命', Math.round(h.maxHp || 0), '#eb6565'],
    ['法力', Math.round(h.maxMana || 0), '#69abff'],
    ['暴击', Math.round((st.crit || 0) * 100) + '%', '#ffd466'],
    ['回蓝', (h.manaRegen || 0).toFixed(1) + '/s', '#8ad2ff'],
    ['减CD', Math.round((1 - (st.cdr || 1)) * 100) + '%', '#b39cff'],
    ['吸血', Math.round((st.lifesteal || 0) * 100) + '%', '#ff8080'],
  ];
  const stStep = tight ? 16 : 19;
  const halfSt = (cw1 - 16) * 0.5;
  for (let i = 0; i < statLines.length; i++) {
    const col = i % 2, row = Math.floor(i / 2);
    const sx = x1 + 8 + col * (halfSt + 4);
    const sy = ly + 12 + row * stStep;
    textC(ctx, statLines[i][0], sx, sy, tight ? 10 : 10.5, '#9e9078', 'left');
    textC(ctx, String(statLines[i][1]), sx + halfSt - 4, sy, tight ? 10.5 : 11, statLines[i][2], 'right', '700');
  }

  const eqLabelY = ly + 12 + stStep * 4 + (tight ? 5 : 8);
  const eqHint = isTouchHud() ? '点选看详情' : (tight ? '右键操作' : '点选看详情 · 右键操作');
  textC(ctx, '已穿戴装备 (' + eqHint + ')', x1 + 8, eqLabelY, 11, '#deb466', 'left', '700');
  const slots = ['weapon', 'shield', 'armor', 'helm'];
  const eqTop = eqLabelY + 11;
  const eqGap = 4;
  const eqH = Math.max(34, Math.min(54, Math.floor((lh - (eqTop - ly) - 6 - eqGap * 3) / 4)));
  for (let i = 0; i < slots.length; i++) {
    const sl = slots[i], ry = eqTop + i * (eqH + eqGap);
    const it = h.equip ? h.equip[sl] : null;
    const isSel = U.invSel && U.invSel.kind === 'equip' && U.invSel.slot === sl;
    const hov = isHover(x1 + 6, ry, cw1 - 12, eqH);
    drawGothicPanel(ctx, x1 + 6, ry, cw1 - 12, eqH, {
      border: isSel ? '#ffe078' : (hov && it ? '#c99c49' : '#4a3822'),
      topBg: isSel ? 'rgba(52, 38, 20, 0.96)' : undefined,
      glow: isSel,
      noRivets: true,
    });
    if (it) {
      const rc = RARITY[it.rarity] ? RARITY[it.rarity].color : '#ddd';
      textC(ctx, itemDisplayName(it), x1 + 12, ry + eqH * 0.34, tight ? 10.5 : 11.5, rc, 'left', '700');
      textC(ctx, (SLOT_NAME[sl] || sl) + ' · 战力 ' + (it.power || 0), x1 + 12, ry + eqH * 0.72, 9.5, '#a89c86', 'left');
      // 左键选中看详情，右键弹这件装备能做的事（卸下、放进保险箱）
      addHit(x1 + 6, ry, cw1 - 12, eqH, (btn) => {
        selectInvEquip(sl);
        if (btn === 2) openItemMenu({ where: 'equip', slot: sl });
      }, { item: it, eqSlot: null }, { slot: sl });
    } else {
      textC(ctx, (SLOT_NAME[sl] || sl) + ' · 空', x1 + 12, ry + eqH * 0.5, 10.5, '#594e40', 'left');
      addHit(x1 + 6, ry, cw1 - 12, eqH, () => selectInvEquip(sl), null, { slot: sl });
    }
  }

  drawGothicPanel(ctx, x2, ly, cw2, lh, { border: '#5c4627', noRivets: true });
  textC(ctx, '背包 (' + h.bag.length + '/' + BAG_CAP + ')', x2 + 10, ly + 14, 11.5, '#e8c67a', 'left', '700');
  textC(ctx, isTouchHud() ? '点选查看详情' : '右键操作', x2 + cw2 - 10, ly + 14, 10, '#9c8d74', 'right');

  const cols = 4;
  const sbh = tight ? 26 : 30;
  const inRaid = G.scene === 'raid';
  const safeRow = inRaid ? (tight ? 60 : 80) : 0; // 局内在格子下面多一行保险箱
  const cell = Math.max(32, Math.min(
    Math.floor((cw2 - 16 - (cols - 1) * 4) / cols),
    Math.floor((lh - 30 - sbh - 14 - (cols - 1) * 4 - safeRow) / 4)
  ));
  const gx = x2 + Math.floor((cw2 - (cols * cell + (cols - 1) * 4)) * 0.5);
  const gy = ly + 26;
  for (let i = 0; i < BAG_CAP; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    const sx = gx + c * (cell + 4);
    const sy = gy + r * (cell + 4);
    const it = h.bag[i];
    const isSel = it && U.invSel && U.invSel.kind === 'bag' && U.invSel.idx === i && U.invSel.uid === it.uid;
    const hov = isHover(sx, sy, cell, cell);
    const rc = it && RARITY[it.rarity] ? RARITY[it.rarity].color : '#423322';
    drawSocketFrame(ctx, sx, sy, cell, {
      active: isSel || (hov && !!it),
      border: isSel ? '#ffe278' : (it ? rc : '#362a1d'),
    });
    if (it) {
      if (isSel || it.rarity === 'rare' || it.rarity === 'legendary') {
        ctx.fillStyle = isSel ? '#ffd670' : rc;
        ctx.globalAlpha = isSel ? 0.22 : 0.14;
        ctx.fillRect(sx + 2, sy + 2, cell - 4, cell - 4);
        ctx.globalAlpha = 1;
      }
      const iconNm = it.slot === 'junk' ? 'coin' : (it.slot === 'helm' ? 'helm' : (it.slot === 'weapon' ? 'skSword' : (it.slot === 'shield' ? 'hand' : 'bag')));
      drawPxIcon(ctx, iconNm, sx + cell * 0.5, sy + cell * 0.40, cell >= 46 ? 2 : 1);
      const shortSlot = (SLOT_NAME[it.slot] || it.slot || '').slice(0, 2);
      textC(ctx, shortSlot, sx + cell * 0.5, sy + cell - 8, 9, rc, 'center', '700');

      const eqCur = h.equip && h.equip[it.slot];
      const diffP = (it.power || 0) - (eqCur ? (eqCur.power || 0) : 0);
      if (diffP !== 0) {
        textC(ctx, diffP > 0 ? '▲' : '▼', sx + 5, sy + 7, 8.5, diffP > 0 ? '#6ef293' : '#ff6b6b', 'left', '700');
      }
      if ((it.enhance || 0) > 0) pxText(ctx, '+' + it.enhance, sx + cell - 3, sy + 3, 0.85, '#ffd666', 'right');

      addHit(sx, sy, cell, cell, (btn) => {
        selectInvBag(i);
        // 右键弹操作菜单（穿戴、放进保险箱、分解）
        if (btn === 2) openItemMenu({ where: 'bag', idx: i, uid: it.uid });
      }, { item: it, eqSlot: it.slot, bagIdx: i });
    }
  }

  // 保险箱：阵亡时只有这里面的东西能带回营地
  if (inRaid && h.safe && h.safe.length) {
    const cap = h.safe.length;
    const safeY = gy + 4 * (cell + 4) + 2;
    textC(ctx, '保险箱 · 阵亡也能带回', x2 + 10, safeY + 7, 9, '#8ff2c0', 'left', '700');
    const sgx = x2 + Math.floor((cw2 - (cap * cell + (cap - 1) * 4)) * 0.5);
    for (let i = 0; i < cap; i++) {
      const sx = sgx + i * (cell + 4), sy = safeY + 14;
      const it = h.safe[i];
      const isSel = !!it && !!U.invSel && U.invSel.kind === 'safe' && U.invSel.idx === i;
      drawSocketFrame(ctx, sx, sy, cell, { active: isSel, border: '#3f8f70' });
      if (!it) continue;
      const rc = RARITY[it.rarity] ? RARITY[it.rarity].color : '#ddd';
      ctx.fillStyle = '#5cf0a0';
      ctx.globalAlpha = isSel ? 0.22 : 0.10;
      ctx.fillRect(sx + 2, sy + 2, cell - 4, cell - 4);
      ctx.globalAlpha = 1;
      const iconNm = it.slot === 'junk' ? 'coin' : (it.slot === 'helm' ? 'helm' : (it.slot === 'weapon' ? 'skSword' : (it.slot === 'shield' ? 'hand' : 'bag')));
      drawPxIcon(ctx, iconNm, sx + cell * 0.5, sy + cell * 0.40, cell >= 46 ? 2 : 1);
      textC(ctx, (SLOT_NAME[it.slot] || it.slot || '').slice(0, 2), sx + cell * 0.5, sy + cell - 8, 9, rc, 'center', '700');
      addHit(sx, sy, cell, cell, (btn) => {
        U.invSel = { kind: 'safe', idx: i, uid: it.uid };
        U.invConfirm = null;
        BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.45 });
        if (btn === 2) openItemMenu({ where: 'safe', idx: i, uid: it.uid });
      }, null, { safe: i });
    }
  }

  let lowCnt = 0, lowGold = 0;
  for (const x of h.bag) {
    if (x && (x.rarity === 'common' || x.rarity === 'magic')) {
      lowCnt++;
      lowGold += calcSalvageGold(x);
    }
  }
  const armLow = !!(U.invConfirm && U.invConfirm.action === 'salvageLow');
  const sbw = cw2 - 16, sbx = x2 + 8, sby = ly + lh - sbh - 7;
  const shov = isHover(sbx, sby, sbw, sbh);
  drawGothicPanel(ctx, sbx, sby, sbw, sbh, {
    border: armLow ? '#ff8b5c' : (shov ? '#f2be63' : '#7a5929'),
    topBg: armLow ? 'rgba(92, 34, 18, 0.94)' : undefined,
    noRivets: true,
  });
  textC(
    ctx,
    armLow ? ('再次点击确认分解 ' + lowCnt + '件 (+' + lowGold + '金)') : ('一键分解白/蓝 (' + lowCnt + '件)'),
    sbx + sbw * 0.5, sby + sbh * 0.5, tight ? 10.5 : 11.5,
    armLow ? '#ffd9c2' : (lowCnt > 0 ? '#f0ce82' : '#786b59'),
    'center', '700'
  );
  addHit(sbx, sby, sbw, sbh, () => confirmOrArmInvAction('salvageLow'));

  drawGothicPanel(ctx, x3, ly, cw3, lh, { border: '#6e522b', noRivets: true });
  let selItem = null, selBagIdx = -1, selEqSlot = null, selSafeIdx = -1;
  if (U.invSel && U.invSel.kind === 'safe' && h.safe && h.safe[U.invSel.idx]) {
    selSafeIdx = U.invSel.idx;
    selItem = h.safe[selSafeIdx];
  } else if (U.invSel && U.invSel.kind === 'bag' && h.bag[U.invSel.idx]) {
    selBagIdx = U.invSel.idx;
    selItem = h.bag[selBagIdx];
  } else if (U.invSel && U.invSel.kind === 'equip') {
    selEqSlot = U.invSel.slot;
    selItem = h.equip ? h.equip[selEqSlot] : null;
  }

  if (!selItem) {
    textC(ctx, selEqSlot ? ((SLOT_NAME[selEqSlot] || selEqSlot) + ' · 尚未穿戴') : '请选择装备查看详情', x3 + cw3 * 0.5, ly + lh * 0.45, 12, '#877863', 'center');
    textC(ctx, '点击左侧已穿装备或中间背包格子', x3 + cw3 * 0.5, ly + lh * 0.54, 10.5, '#665a4a', 'center');
    return;
  }

  const rarDef = RARITY[selItem.rarity] || { name: '普通', color: '#e6dfd0' };
  const rc = rarDef.color;
  const compareTo = selBagIdx >= 0 && h.equip ? h.equip[selItem.slot] : null;
  const slotLabel = SLOT_NAME[selItem.slot] || selItem.slot;

  textC(ctx, itemDisplayName(selItem), x3 + 12, ly + 17, tight ? 12.5 : 14, rc, 'left', '700');
  textC(ctx, rarDef.name + slotLabel + ' · Lv.' + (selItem.ilvl || 1), x3 + 12, ly + 35, 10.5, '#b8aa92', 'left');
  const pDiff = compareTo ? ((selItem.power || 0) - (compareTo.power || 0)) : 0;
  const pTxt = (selItem.slot === 'junk' ? '价值 ' + (selItem.value || 0) : '战力 ' + (selItem.power || 0)) + (compareTo && pDiff !== 0 ? (pDiff > 0 ? ' (▲+' + pDiff + ')' : ' (▼' + pDiff + ')') : '');
  textC(ctx, pTxt, x3 + cw3 - 12, ly + 35, 10.5, pDiff > 0 ? '#72f096' : (pDiff < 0 ? '#ff7474' : '#e8cb84'), 'right', '700');

  let cyStat = ly + 52;
  if (selSafeIdx >= 0) {
    textC(ctx, '在保险箱里 · 阵亡也能带回', x3 + 12, cyStat, 10, '#8ff2c0', 'left');
    cyStat += 16;
  } else if (selBagIdx >= 0) {
    const cmpLbl = compareTo ? ('对比已穿: ' + itemDisplayName(compareTo)) : '对比已穿: 空槽位 (直接穿戴)';
    textC(ctx, cmpLbl, x3 + 12, cyStat, 10, '#8d806b', 'left');
    cyStat += 16;
  } else {
    textC(ctx, '当前已穿戴 · 强化 +' + (selItem.enhance || 0) + '/5', x3 + 12, cyStat, 10, '#83b8e8', 'left');
    cyStat += 16;
  }

  ctx.strokeStyle = 'rgba(180,140,72,0.28)';
  ctx.beginPath();
  ctx.moveTo(x3 + 10, cyStat - 5);
  ctx.lineTo(x3 + cw3 - 10, cyStat - 5);
  ctx.stroke();

  const rows = itemStatRows(selItem, selBagIdx >= 0 ? compareTo : null);
  // 底部要留出按钮的高度：保险箱一件按钮；背包里的东西局内多一行存保险箱；材料只有卖出；
  // 穿在身上的装备局内是一行按钮，桌面上方还有一句右键提示
  const footReserve = selSafeIdx >= 0 ? 44
    : (selBagIdx >= 0 ? (inRaid ? (tight ? 90 : 104) : (tight ? 58 : 68))
      : (inRaid ? (isTouchHud() ? 44 : 60) : 34));
  const rowStep = tight ? 16 : 18;
  const maxStatY = ly + lh - footReserve - (selItem.legendaryDesc ? (tight ? 34 : 40) : 6);

  if (!rows.length) {
    textC(ctx, '暂无额外附加词缀', x3 + 12, cyStat + 4, 11, '#756857', 'left');
  } else {
    for (let i = 0; i < rows.length; i++) {
      if (cyStat + rowStep > maxStatY) break;
      const rw = rows[i];
      textC(ctx, rw.label, x3 + 12, cyStat + 4, tight ? 10.5 : 11.5, '#bfb199', 'left');
      textC(ctx, rw.valText, x3 + cw3 - (rw.deltaText ? 60 : 12), cyStat + 4, tight ? 10.5 : 11.5, '#f0e2c6', 'right', '600');
      if (rw.deltaText) {
        textC(ctx, rw.deltaText, x3 + cw3 - 12, cyStat + 4, tight ? 10.5 : 11.5, rw.delta > 0 ? '#6ef293' : '#ff6b6b', 'right', '700');
      }
      cyStat += rowStep;
    }
  }

  if (selItem.legendaryDesc) {
    drawWrappedText(ctx, '★ 特效: ' + selItem.legendaryDesc, x3 + 12, Math.min(maxStatY + 4, cyStat + 4), cw3 - 24, 14, 10.5, '#ff9f4d');
  }

  // 详情区底部那一行按钮的位置：背包、保险箱和已穿戴三个分支共用
  const bH = tight ? 28 : 32;
  const bY = ly + lh - bH - 8;
  if (selBagIdx >= 0) {
    const salvVal = salvageValue(selItem);
    const armEq = !!(U.invConfirm && U.invConfirm.action === 'equip' && U.invConfirm.bagIdx === selBagIdx && U.invConfirm.uid === selItem.uid);
    const armSal = !!(U.invConfirm && U.invConfirm.action === 'salvage' && U.invConfirm.bagIdx === selBagIdx && U.invConfirm.uid === selItem.uid);

    // 局内：背包里的东西可以放进保险箱
    if (inRaid) {
      const sBW = cw3 - 26, sBY = bY - bH - 6;
      const sHov = isHover(x3 + 10, sBY, sBW, bH);
      drawGothicPanel(ctx, x3 + 10, sBY, sBW, bH, {
        border: sHov ? '#8ff2c0' : '#3f8f70',
        topBg: 'rgba(16, 40, 30, 0.95)',
        noRivets: true,
      });
      textC(ctx, '存入保险箱 · 阵亡也能带回', x3 + 10 + sBW * 0.5, sBY + bH * 0.5, tight ? 11 : 12, '#c8ffe4', 'center', '700');
      addHit(x3 + 10, sBY, sBW, bH, () => { safeStore(selBagIdx); }, null, { action: 'safe' });
    }
    if (armEq || armSal) {
      const hintMsg = armEq
        ? (compareTo ? ('将换下: ' + itemDisplayName(compareTo)) : '再次点击确认穿戴此装备')
        : ('不可撤销 · 将获得 +' + salvVal + ' 金币');
      textC(ctx, hintMsg, x3 + 12, bY - 12, 10, armEq ? '#ffd480' : '#ff9988', 'left', '600');
      textC(ctx, '取消', x3 + cw3 - 12, bY - 12, 10, '#a89c86', 'right');
      addHit(x3 + cw3 - 42, bY - 22, 36, 18, () => { U.invConfirm = null; });
    }

    if (selItem.slot === 'junk') {
      // 材料：只能卖
      const jBW = cw3 - 26, jHov = isHover(x3 + 10, bY, jBW, bH);
      drawGothicPanel(ctx, x3 + 10, bY, jBW, bH, {
        border: jHov ? '#c96249' : '#63382c',
        topBg: 'rgba(34, 18, 18, 0.94)',
        noRivets: true,
      });
      textC(ctx, '卖出 +' + salvVal + ' 金', x3 + 10 + jBW * 0.5, bY + bH * 0.5, tight ? 11 : 12, '#e6a695', 'center', '700');
      addHit(x3 + 10, bY, jBW, bH, () => salvageItem(selBagIdx), null, { action: 'salvage' });
    } else {
    const eqBW = Math.floor((cw3 - 26) * 0.56);
    const salBW = cw3 - 26 - eqBW - 6;
    const eqBX = x3 + 10, salBX = eqBX + eqBW + 6;
    const eqHov = isHover(eqBX, bY, eqBW, bH);
    const salHov = isHover(salBX, bY, salBW, bH);

    drawGothicPanel(ctx, eqBX, bY, eqBW, bH, {
      border: armEq ? '#ffe078' : (eqHov ? '#e0b050' : '#8c6b32'),
      topBg: armEq ? 'rgba(130, 82, 22, 0.96)' : 'rgba(42, 30, 18, 0.95)',
      glow: armEq,
      noRivets: true,
    });
    textC(
      ctx,
      armEq ? (compareTo ? '确认更换?' : '确认穿戴?') : (compareTo ? '替换穿戴' : '穿戴装备'),
      eqBX + eqBW * 0.5, bY + bH * 0.5, tight ? 11 : 12, armEq ? '#fff0b3' : '#f5d284', 'center', '700'
    );
    addHit(eqBX, bY, eqBW, bH, () => confirmOrArmInvAction('equip', selBagIdx));

    drawGothicPanel(ctx, salBX, bY, salBW, bH, {
      border: armSal ? '#ff6b6b' : (salHov ? '#c96249' : '#63382c'),
      topBg: armSal ? 'rgba(128, 28, 26, 0.96)' : 'rgba(34, 18, 18, 0.94)',
      glow: armSal,
      noRivets: true,
    });
    textC(
      ctx,
      armSal ? '确认分解?' : ('分解 +' + salvVal),
      salBX + salBW * 0.5, bY + bH * 0.5, tight ? 10.5 : 11, armSal ? '#ffd2cf' : '#e6a695', 'center', '700'
    );
    addHit(salBX, bY, salBW, bH, () => confirmOrArmInvAction('salvage', selBagIdx));
    }
  } else if (selSafeIdx >= 0) {
    // 保险箱里的东西：取回背包
    const tBW = cw3 - 26, tHov = isHover(x3 + 10, bY, tBW, bH);
    drawGothicPanel(ctx, x3 + 10, bY, tBW, bH, {
      border: tHov ? '#8ff2c0' : '#3f8f70',
      topBg: 'rgba(16, 40, 30, 0.95)',
      noRivets: true,
    });
    textC(ctx, '取回背包', x3 + 10 + tBW * 0.5, bY + bH * 0.5, tight ? 11 : 12, '#c8ffe4', 'center', '700');
    addHit(x3 + 10, bY, tBW, bH, () => { safeTake(selSafeIdx); }, null, { action: 'take' });
  } else {
    // 穿在身上的装备：局内能卸下或放进保险箱，和右键装备槽是同一组操作
    if (inRaid) {
      drawItemActionRow(ctx, { where: 'equip', slot: selEqSlot }, x3 + 10, bY, cw3 - 20, bH);
      if (!isTouchHud()) textC(ctx, '也可以右键装备槽', x3 + cw3 * 0.5, bY - 12, 10, '#8f826c', 'center');
    } else {
      textC(ctx, '带回营地后可以在灰烬铁砧强化', x3 + cw3 * 0.5, ly + lh - 14, 10, '#8f826c', 'center');
    }
  }
}

export function drawDefeatModal(ctx) {
  if (G.phase !== 'defeat') return;
  ctx.fillStyle = 'rgba(14, 4, 6, 0.65)';
  ctx.fillRect(0, 0, U.W, U.H);
  const sf = safeInsets();
  const safeH = U.H - sf[1] - sf[3] - 16;
  const pw = Math.min(360, U.W - sf[0] - sf[2] - 24), ph = Math.min(200, safeH);
  const px = sf[0] + (U.W - sf[0] - sf[2] - pw) * 0.5, py = sf[1] + (U.H - sf[1] - sf[3] - ph) * 0.5;
  drawGothicPanel(ctx, px, py, pw, ph, { border: '#bd3333', glow: true });
  textC(ctx, '英雄陨落', px + pw * 0.5, py + ph * 0.23, 24, '#ff6868', 'center', '700');
  textC(ctx, '止步第 ' + (G.level + 1) + ' 层 · 击杀 ' + G.slain + ' 怪物 · 金币 ' + G.gold, px + pw * 0.5, py + ph * 0.45, 13, '#d9cbb2', 'center');

  const bw = 180, bh = 40, bx = px + pw * 0.5 - bw * 0.5, by = py + ph - 60;
  const hov = isHover(bx, by, bw, bh);
  drawGothicPanel(ctx, bx, by, bw, bh, { border: hov ? '#ffd670' : '#a8692c' });
  textC(ctx, '重燃篝火再战 [R]', bx + bw * 0.5, by + bh * 0.5, 14, '#ffe194', 'center', '700');
  addHit(bx, by, bw, bh, () => returnToCamp());
}
