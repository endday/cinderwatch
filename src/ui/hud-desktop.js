import { clamp } from '../core/util.js';
import { SKILL_KEY_LABELS, calcSkillCooldown, PIONEER_MAX_LVL } from '../core/formulas.js';
import { ELITE_AFFIXES } from '../data/monsters.js';
import { SKILLS } from '../data/skills.js';
import { PIONEER_PERKS } from '../data/camp.js';
import { G, CAMP } from '../gameplay/state.js';
import { tutorialActive, skipTutorial, updateTutorial } from '../gameplay/camp.js';
import { fogLiveAt, isHeroInDeepDark } from '../gameplay/fog.js';
import { raidLeft, formatClock } from '../gameplay/raid.js';
import { BAG_CAP, bagUsedCells, calcRaidLootValue, countBagConsumable, heroSkillMaxCharges, swapWeaponSlot, itemDisplayName } from '../gameplay/inventory.js';
import { currentQuest, questLiveProgress } from '../gameplay/quests.js';
import { addFloater } from '../gameplay/combat-text.js';
import { CHARGE_BURST_DUR, getHeroChargeProgress, getChargePalette } from '../gameplay/hero.js';
import { triggerHeroAttack, triggerHeroDodge, useHealthPotion, useTorch } from '../gameplay/skills.js';
import {
  U, ROMAN, safeInsets, isCompact, isTouchHud, hasOpenModal, closeAllModals, toggleInventory, triggerBtnFlash,
  getMoveInput, getSkillAim, castSlotWithFeedback, tryInteract, findNearbyInteract,
} from './context.js';
import { addHit, isHover, textC, pxText, drawPxIcon, drawGothicPanel, drawSocketFrame, drawFittedLines } from './primitives.js';
import { drawPixelOrb } from './orbs.js';
import { openCampTab } from './camp.js';

export function hasActiveBuffs(h) {
  if (!h || !h.buffs) return false;
  return h.buffs.warcry > 0 || h.buffs.frenzy > 0 || h.buffs.shield > 0 || h.buffs.conduit > 0
    || h.buffs.evasionCrit > 0 || h.buffs.killStamRegen > 0 || h.buffs.counter > 0 || !!h.buffs.freeShove
    || (h.buffs.oilT > 0 && !!h.buffs.oilElem);
}

const OIL_BUFF_META = {
  fire: { nm: '火油', c: '#ff9044' },
  shock: { nm: '雷油', c: '#66e2ff' },
  frost: { nm: '冰油', c: '#96eeff' },
};
const ARMOR_TRAIT = { bone: '骨甲·怕钝击', heavy: '重甲·抗物理', ghost: '灵体·弱元素' };
const ELEM_NAME = { fire: '火', shock: '雷', frost: '冰' };

export function drawBuffRow(ctx, cx, y, h) {
  if (!hasActiveBuffs(h)) return;
  const list = [];
  if (h.buffs.warcry > 0) list.push({ nm: '战吼', t: h.buffs.warcry, c: '#f2b844' });
  if (h.buffs.frenzy > 0) list.push({ nm: '狂热', t: h.buffs.frenzy, c: '#ff7043' });
  if (h.buffs.shield > 0) list.push({ nm: '铁壁', t: h.buffs.shield, c: '#8ab8ff' });
  if (h.buffs.conduit > 0) list.push({ nm: '电涌', t: h.buffs.conduit, c: '#5cf2ff' });
  if (h.buffs.evasionCrit > 0) list.push({ nm: '灵影', t: h.buffs.evasionCrit, c: '#8ff2b4' });
  if (h.buffs.killStamRegen > 0) list.push({ nm: '回耐', t: h.buffs.killStamRegen, c: '#ffd480' });
  if (h.buffs.counter > 0) list.push({ nm: '反击', t: h.buffs.counter, c: '#7af4ff' });
  if (h.buffs.freeShove) list.push({ nm: '免推', t: 0, c: '#d6c6ac' });
  if (h.buffs.oilT > 0 && h.buffs.oilElem && OIL_BUFF_META[h.buffs.oilElem]) {
    const om = OIL_BUFF_META[h.buffs.oilElem];
    list.push({ nm: om.nm, t: h.buffs.oilT, c: om.c });
  }
  const bw = 62, gap = 6;
  const startX = cx - (list.length * bw + (list.length - 1) * gap) * 0.5;
  for (let i = 0; i < list.length; i++) {
    const b = list[i], bx = startX + i * (bw + gap);
    drawGothicPanel(ctx, bx, y, bw, 18, { border: b.c, noRivets: true });
    textC(ctx, b.t > 0 ? (b.nm + ' ' + Math.ceil(b.t) + 's') : b.nm, bx + bw * 0.5, y + 9, 10.5, b.c, 'center', '700');
  }
}

export function drawInteractPrompt(ctx, cx, y, touchMode, maxRightX) {
  const h = G.hero;
  const inter = findNearbyInteract();
  if (!inter || !h || hasOpenModal() || G.phase !== 'play' || G.extracting > 0 || (G.channel && G.channel.kind !== 'potion')) return;
  const label = touchMode ? inter.label.replace(/^\[E\]\s*/, '点按 · ') : inter.label;
  const sf = safeInsets();
  const minLeftX = sf[0] + 8;
  const maxAvailW = (maxRightX !== undefined && Number.isFinite(maxRightX)) ? Math.max(120, maxRightX - minLeftX) : 300;
  const pw = Math.min(300, maxAvailW, label.length * 11 + (touchMode ? 44 : 36));
  const ph = touchMode ? 28 : 22;
  let px = cx - pw * 0.5;
  if (maxRightX !== undefined && Number.isFinite(maxRightX)) {
    px = clamp(px, minLeftX, Math.max(minLeftX, maxRightX - pw));
  }
  const py = y;
  const hov = isHover(px, py, pw, ph);
  const active = hov || (U._btnFlash.interact || 0) > 0.05;
  drawGothicPanel(ctx, px, py, pw, ph, { border: active ? '#ffe28a' : inter.color, glow: active, noRivets: !touchMode });
  textC(ctx, label, px + pw * 0.5, py + ph * 0.5, touchMode ? 12.5 : 12, inter.color, 'center', '700');
  addHit(px, py, pw, ph, () => {
    triggerBtnFlash('interact');
    tryInteract();
  }, null, { flashId: 'interact' });
}

// 新手引导提示条：只在引导局里出现，画在顶部目标条下方，带"跳过"按钮。
// 桌面端和触屏端共用这一个函数（drawConsole / drawMobileConsole 各自调用一次）。
export function drawTutorialHint(ctx) {
  updateTutorial();
  if (!tutorialActive() || G.paused || hasOpenModal() || !G.hero || G.hero.dead) return;
  const step = G.tutorialStep;
  const touch = isTouchHud();
  const sf = safeInsets();
  const minLeft = (U._topLeftMaxX || 210) + 10;
  const maxRight = (U._topRightMinX || (U.W - 180)) - 10;
  const avail = Math.max(150, maxRight - minLeft);
  const cx = (minLeft + maxRight) * 0.5;
  const txt = step === 0
    ? (touch ? '拖动屏幕任意位置移动' : (U.ctrlMode === 'rmb_move' ? '按住右键或 WASD 移动' : 'WASD 移动'))
    : (step === 1
      ? (touch ? '走到箱子旁，点「交互」按钮开箱' : '走到箱子旁，按 E 开箱搜刮')
      : (step === 2
        ? (touch ? '靠近敌人，点右下攻击键（长按蓄力）' : '左键攻击敌人（长按蓄力重击）')
        : '沿路向北去北境堡垒 · 回响之门，站定读条撤离'));
  const fs = touch ? 11.5 : 12;
  const labelW = 52, skipW = touch ? 52 : 46, gap = 22;
  const est = txt.length * fs * 1.02;
  const bw = Math.min(avail, Math.max(230, labelW + skipW + gap + est));
  const txW = Math.max(40, bw - labelW - skipW - gap);
  const bh = est > txW ? 44 : 30;
  const bx = clamp(cx - bw * 0.5, minLeft, Math.max(minLeft, maxRight - bw));
  const by = 12 + sf[1] + 32;
  drawGothicPanel(ctx, bx, by, bw, bh, { border: '#6ee7ff', glow: true, noRivets: true, cornerSize: 4 });
  textC(ctx, '引导 ' + (step + 1) + '/4', bx + 8, by + bh * 0.5, 10, '#8fe9ff', 'left', '700');
  drawFittedLines(ctx, txt, bx + labelW + txW * 0.5, by + bh * 0.5, txW, bh > 30 ? 2 : 1, fs, '#f3e6c4', '700', fs + 3);
  const sw = skipW - 6, sh = 20, sx = bx + bw - skipW, sy = by + (bh - sh) * 0.5;
  const hov = isHover(sx, sy, sw, sh);
  drawGothicPanel(ctx, sx, sy, sw, sh, { border: hov ? '#ffe082' : '#6b5a3c', noRivets: true, cornerSize: 3 });
  textC(ctx, '跳过', sx + sw * 0.5, sy + sh * 0.5, 10.5, hov ? '#ffe9a8' : '#b9a887', 'center', '700');
  addHit(sx, sy, sw, sh, () => skipTutorial(), {
    title: '跳过引导',
    body: '本次出发不再显示新手提示。',
  }, { pad: touch ? 6 : 0 });
}

export function drawTopLeft(ctx) {
  const h = G.hero;
  if (!h) return;
  const sf = safeInsets(), padL = sf[0], padT = sf[1];
  const compact = isCompact();
  const x = 14 + padL, y = 12 + padT, w = compact ? 196 : 236, hBox = compact ? 52 : 60;
  U._topLeftMaxX = x + w;
  drawGothicPanel(ctx, x, y, w, hBox, { cornerSize: 7 });

  drawPxIcon(ctx, 'banner', x + 17, y + (compact ? 14 : 16), compact ? 1.4 : 2);
  const bioNm = (G.B && G.B.mapDef && G.B.mapDef.name) || (G.B && G.B.bio ? G.B.bio.name : '灰烬边陲');
  const camp = !!(G.B && G.B.kind === 'camp');
  const zone = (!camp && G.B && G.B.zoneAt) ? G.B.zoneAt(h.x, h.z) : 'green';
  const zoneLabel = zone === 'red' ? '深区' : (zone === 'yellow' ? '腹地' : '外围');
  const zoneCol = zone === 'red' ? '#ff7a6a' : (zone === 'yellow' ? '#f2cf78' : '#8ff2b8');
  textC(ctx, camp ? 'Lv.' + h.lvl + ' · 灰烬营地' : 'Lv.' + h.lvl + ' · ' + bioNm, x + 30, y + (compact ? 13 : 15), compact ? 11.5 : 13, '#f0d89e', 'left', '700');
  if (!camp) textC(ctx, zoneLabel, x + w - 10, y + (compact ? 13 : 15), compact ? 10 : 11, zoneCol, 'right', '700');

  const rY = y + (compact ? 30 : 34);
  drawPxIcon(ctx, 'coin', x + 17, rY + 2, 1.4);
  const rawVal = camp ? G.gold : calcRaidLootValue(h);
  const dispGold = camp ? G.gold : (U._lastLootVal !== null ? Math.round(U._visLootVal) : rawVal);
  const valCol = (!camp && (U._lootValFlash || 0) > 0.05) ? '#fff2a6' : '#f0c862';
  pxText(ctx, camp ? String(dispGold) : ('val ' + dispGold), x + 28, rY, 1.0, valCol, 'left');
  drawPxIcon(ctx, 'swords', x + (compact ? 124 : 148), rY + 2, 1.4);
  pxText(ctx, String(G.slain), x + (compact ? 136 : 160), rY, 1.05, '#d6c6ac', 'left');

  const bx = x + 10, by = y + hBox - 11, bw = w - 20, bh = 5;
  ctx.fillStyle = '#09070b';
  ctx.fillRect(bx, by, bw, bh);
  // 底部细条显示当前耐力百分比，直观读出连砍余量
  const stamRatio = clamp((h.stamina || 0) / Math.max(1, h.maxStamina || 100), 0, 1);
  ctx.fillStyle = h.stamina < 15 ? '#d9483b' : '#e0b24c';
  ctx.fillRect(bx + 1, by + 1, Math.max(0, (bw - 2) * stamRatio), bh - 2);

  if (G.scene === 'raid' && G.phase === 'play' && rawVal >= 300) {
    const subY = y + hBox + 4;
    const tierTxt = rawVal >= 1200 ? '◆ 暴富 · 快撤!' : (rawVal >= 650 ? '✦ 满载而归' : '小有所获');
    const tierCol = rawVal >= 1200 ? '#ff9f43' : (rawVal >= 650 ? '#ffe26a' : '#8ff2b8');
    drawGothicPanel(ctx, x, subY, w, 17, { border: tierCol, noRivets: true });
    textC(ctx, tierTxt, x + w * 0.5, subY + 8.5, 9.5, tierCol, 'center', '700');
  } else if (G.scene === 'camp' && G.phase === 'play' && !hasOpenModal()) {
    const touch = isTouchHud();
    const qy = y + hBox + 6;
    const bhQ = touch ? 24 : 21;
    const gapQ = 3;
    const qbw = Math.floor((w - gapQ * 4) / 5);
    const items = [
      { id: 'stash', label: '仓库', col: '#7fc8ff', fn: () => openCampTab('stash') },
      { id: 'bounty', label: '悬赏', col: '#ffe07a', fn: () => openCampTab('bounty') },
      { id: 'upgrade', label: '升级', col: '#8ff2c0', fn: () => openCampTab('upgrade') },
      { id: 'forge', label: '铁砧', col: '#ffae47', fn: () => { closeAllModals(); U.forgeOpen = true; } },
      { id: 'depart', label: '出发', col: '#6ee7ff', fn: () => { closeAllModals(); U.riftSel = { kind: 'portal' }; } },
    ];
    for (let i = 0; i < items.length; i++) {
      const it = items[i], qx = x + i * (qbw + gapQ);
      const hov = isHover(qx, qy, qbw, bhQ);
      drawGothicPanel(ctx, qx, qy, qbw, bhQ, {
        border: hov ? '#ffe082' : it.col,
        topBg: i === 4 ? 'rgba(18, 42, 46, 0.94)' : 'rgba(22, 18, 25, 0.92)',
        noRivets: true,
      });
      textC(ctx, it.label, qx + qbw * 0.5, qy + bhQ * 0.5, compact ? 9.5 : 10, it.col, 'center', '700');
      addHit(qx, qy, qbw, bhQ, it.fn, null, { quickPrep: it.id, pad: touch ? 3 : 0 });
    }
  }
}

export function drawTopCenterObjective(ctx) {
  const sf = safeInsets(), padT = sf[1];
  const minLeft = (U._topLeftMaxX || 210) + 10;
  const maxRight = (U._topRightMinX || (U.W - 180)) - 10;
  const avail = Math.max(150, maxRight - minLeft);
  const centerOfGap = (minLeft + maxRight) * 0.5;
  const pickCenter = (desiredW) => {
    const half = desiredW * 0.5;
    const mid = U.W * 0.5;
    if (mid - half >= minLeft && mid + half <= maxRight) return mid;
    return centerOfGap;
  };

  let boss = null;
  if (G.bossAlive && G.mons) {
    for (const m of G.mons) {
      if (m.def && m.def.boss && !m.dead) { boss = m; break; }
    }
  }
  if (boss) {
    const bw = Math.min(390, avail);
    const cx = pickCenter(bw);
    const bx = cx - bw * 0.5, by = 12 + padT;
    drawGothicPanel(ctx, bx, by, bw, 44, {
      border: boss.bossPhase2 ? '#e64d2e' : '#a87c38',
      glow: boss.bossPhase2,
    });
    const ratio = clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1);
    const afx = (boss.affixes && boss.affixes.length)
      ? ' [' + boss.affixes.map(k => ELITE_AFFIXES[k] ? ELITE_AFFIXES[k].name : k).join('·') + ']'
      : '';
    const phaseTag = boss.bossPhase2 ? ' · 狂暴二阶段' : '';
    const bossName = boss.def ? boss.def.name : '裂隙领主';
    textC(ctx, bossName + afx + phaseTag, cx, by + 13, 12.5, boss.bossPhase2 ? '#ff8966' : '#f4cf82', 'center', '700');

    const barX = bx + 12, barY = by + 23, barW = bw - 24, barH = 12;
    ctx.fillStyle = '#070509';
    ctx.fillRect(barX, barY, barW, barH);
    const g = ctx.createLinearGradient(barX, barY, barX, barY + barH);
    g.addColorStop(0, boss.bossPhase2 ? '#ff5938' : '#d42c33');
    g.addColorStop(1, boss.bossPhase2 ? '#911d0f' : '#731117');
    ctx.fillStyle = g;
    ctx.fillRect(barX + 1, barY + 1, Math.max(0, (barW - 2) * ratio), barH - 2);
    ctx.strokeStyle = '#634926';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barW, barH);
    pxText(ctx, Math.ceil(boss.hp) + '/' + Math.ceil(boss.maxHp), cx, barY + 2, 1, '#fff1dc', 'center');
    return;
  }

  if (U.hoverMon && !U.hoverMon.dead && (fogLiveAt(U.hoverMon.x, U.hoverMon.z) >= 0.08 || U.hoverMon.aggro)) {
    const m = U.hoverMon;
    const def = m.def || {};
    const traits = [];
    const aType = def.armorType || (def.armor && def.armor < 0.9 ? 'heavy' : null);
    if (aType && ARMOR_TRAIT[aType]) traits.push(ARMOR_TRAIT[aType]);
    if (def.weak && ELEM_NAME[def.weak]) traits.push('弱' + ELEM_NAME[def.weak]);
    if (def.res && ELEM_NAME[def.res]) traits.push('抗' + ELEM_NAME[def.res]);
    const bw = Math.min(280, avail);
    const bh = traits.length ? 44 : 34;
    const cx = pickCenter(bw);
    const bx = cx - bw * 0.5, by = 12 + padT;
    drawGothicPanel(ctx, bx, by, bw, bh, { border: m.elite ? '#d4a33b' : '#5e4627' });
    const afx = (m.affixes && m.affixes.length)
      ? ' · ' + m.affixes.map(k => ELITE_AFFIXES[k] ? ELITE_AFFIXES[k].name : k).join('·')
      : '';
    const mName = def.name || m.type;
    textC(ctx, mName + afx, cx, by + 11, 12, m.elite ? '#ffd666' : '#e0cfb0', 'center', '700');
    const r = clamp(m.hp / Math.max(1, m.maxHp), 0, 1);
    ctx.fillStyle = '#08060a';
    ctx.fillRect(bx + 14, by + 20, bw - 28, 7);
    ctx.fillStyle = m.elite ? '#d98c2b' : '#bd2b31';
    ctx.fillRect(bx + 15, by + 21, Math.max(0, (bw - 30) * r), 5);
    if (traits.length) {
      textC(ctx, traits.join(' · '), cx, by + 35, 9.5, '#f2d085', 'center', '600');
    }
  } else if (G.scene === 'raid' && G.phase === 'play') {
    // V1.3：去掉清剿进度，显示剩余时间、撤离距离、深区黑暗提示、封印进度与主线任务进度
    const left = raidLeft();
    const h = G.hero;
    const q = currentQuest();
    const qTxt = q ? (' · ' + q.title + ' ' + Math.min(q.target, questLiveProgress(q, G.raidLog, h)) + '/' + q.target) : '';
    const gateDist = (h && G.portal) ? Math.round(Math.hypot(G.portal.x - h.x, G.portal.z - h.z)) : 0;
    const seal = (G.exits || []).find(e => e && e.alive && e.kind === 'seal' && e.active)
      || (G.sealExitActive && G.sealExitActive.active ? G.sealExitActive : null);
    let msg, col = '#cbb994', border = '#574225';
    if (G.collapse) { msg = '裂隙崩塌 · 每秒掉 3% 生命 · 立即撤离'; col = '#ff7a6a'; border = '#c23a2e'; }
    else if (G.extracting > 0) { msg = '撤离中 ' + G.extracting.toFixed(1) + 's · 移动取消 / 受击回退'; col = '#8ff2c0'; border = '#5cf0a0'; }
    else if (seal) {
      const pct = Math.min(100, Math.round(((seal.holdT || 0) / Math.max(0.1, seal.holdDur || 16)) * 100));
      msg = seal.inRing === false ? ('⚠ 离开封印圈 · 进度暂停 ' + pct + '%') : ('封印充能 ' + pct + '% · 守住 8m 圈内！');
      col = seal.inRing === false ? '#ff8e7a' : '#ffd175';
      border = seal.inRing === false ? '#c23a2e' : '#ffb84d';
    } else if (isHeroInDeepDark(h, G.B)) { msg = '深区摸黑 · 暴击减半/易伤+15% · ' + (isTouchHud() ? '点右下火把' : '[T]点火把') + ' · 剩余 ' + formatClock(left); col = '#ffb870'; border = '#b8682e'; }
    else {
      msg = '剩余 ' + formatClock(left) + ' · 回响之门 ' + gateDist + 'm' + qTxt;
      if (left < 120) { col = '#ff9a7a'; border = '#c23a2e'; }
    }
    const bw = Math.min(400, avail);
    const cx = pickCenter(bw);
    const bx = cx - bw * 0.5, by = 12 + padT;
    drawGothicPanel(ctx, bx, by, bw, 26, { border });
    textC(ctx, msg, cx, by + 13, 11, col, 'center', '600');
    if (h && h.bag && h.bag.some(it => it && it.questItem)) {
      const cw = Math.min(248, avail);
      const ccx = pickCenter(cw);
      drawGothicPanel(ctx, ccx - cw * 0.5, by + 30, cw, 18, { border: '#ff8a30', glow: true, noRivets: true });
      textC(ctx, '◆ 携带首领核心 · 务必活着撤离', ccx, by + 39, 10, '#ffb46a', 'center', '700');
    }
  } else if (G.phase === 'play') {
    // 新号第一次进营地：把"去哪、怎么出发"直接写出来，触屏和键鼠各用各的说法
    const first = !CAMP.tutorialDone;
    const msg = first
      ? (isTouchHud() ? '新手：走进北面堡垒的出发门，点「交互」按钮出发' : '新手：走进北面堡垒的出发门，按 E 出发')
      : '灰烬营地 · 出发门在北面的堡垒里';
    const bw = Math.min(first ? 310 : 220, avail);
    const cx = pickCenter(bw);
    const bx = cx - bw * 0.5, by = 12 + padT;
    drawGothicPanel(ctx, bx, by, bw, 26, { border: first ? '#6ee7ff' : '#574225' });
    drawFittedLines(ctx, msg, cx, by + 13, bw - 16, 1, 11, first ? '#d8f6ff' : '#cbb994', '600');
  }
}

export function drawConsole(ctx) {
  const h = G.hero;
  if (!h) return;
  drawTutorialHint(ctx);

  const sf = safeInsets(), padL = sf[0], padR = sf[2], padB = sf[3];
  const compact = isCompact();
  const orbDia = compact ? 66 : 92;
  const sockSize = compact ? 36 : 44;
  const sockGap = compact ? 5 : 8;
  const nSocks = 6;
  const barW = nSocks * sockSize + (nSocks - 1) * sockGap + 24;
  const barH = compact ? 58 : 72;
  const cx = U.W * 0.5;
  const botY = U.H - (compact ? 6 : 10) - padB;
  const barY = botY - barH;
  const orbCY = botY - orbDia * 0.5 - 2;
  const barX = cx - barW * 0.5;
  const leftOrbCX = barX - orbDia * 0.36;
  const rightOrbCX = barX + barW + orbDia * 0.36;

  drawBuffRow(ctx, cx, barY - 22, h);
  drawInteractPrompt(ctx, cx, barY - (hasActiveBuffs(h) ? 46 : 26), false);

  drawGothicPanel(ctx, barX - 8, barY, barW + 16, barH, { cornerSize: 8 });

  const xpX = barX + 10, xpY = barY + (compact ? 5 : 6), xpW = barW - 20, xpH = compact ? 6 : 8;
  drawSocketFrame(ctx, xpX, xpY - 2, 16, { active: false, bg: '#18121b' });
  pxText(ctx, '' + h.lvl, xpX + 8, xpY + 1, 1, '#f4d17a', 'center');

  const segAreaX = xpX + 22;
  const segAreaW = xpW - 22;
  const segGap = 2;
  const segW = (segAreaW - segGap * 9) / 10;
  ctx.fillStyle = '#070509';
  ctx.fillRect(segAreaX - 1, xpY - 1, segAreaW + 2, xpH + 2);
  for (let s = 0; s < 10; s++) {
    const sx = segAreaX + s * (segW + segGap);
    const segMin = s * 0.1;
    const segFill = clamp((U._visXp - segMin) / 0.1, 0, 1);
    ctx.fillStyle = '#1b1620';
    ctx.fillRect(sx, xpY, segW, xpH);
    if (segFill > 0) {
      const g = ctx.createLinearGradient(sx, xpY, sx, xpY + xpH);
      g.addColorStop(0, '#f0c456');
      g.addColorStop(1, '#8c5f1a');
      ctx.fillStyle = g;
      ctx.fillRect(sx, xpY, segW * segFill, xpH);
    }
    ctx.strokeStyle = '#3c2d17';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(sx, xpY, segW, xpH);
  }
  const activePerks = PIONEER_PERKS.filter(p => p.lvl > 1 && p.lvl <= h.lvl);
  const nextPerk = PIONEER_PERKS.find(p => p.lvl > h.lvl);
  const xpBody = [
    '仅撤离结算获得经验；不加战斗属性，只解锁功能与后勤里程碑。',
    activePerks.length ? ('已生效：' + activePerks.map(p => p.title).join('、')) : '已生效：初始双技能槽',
    nextPerk ? (`下级 Lv.${nextPerk.lvl}：${nextPerk.title}（${nextPerk.desc}）`) : '已达满级，全部里程碑已解锁。',
  ].join('\n');
  addHit(xpX, xpY - 2, xpW, xpH + 6, () => {}, {
    title: `开拓者 Lv.${h.lvl}/${PIONEER_MAX_LVL}` + (h.lvl < PIONEER_MAX_LVL ? ` · ${h.xp}/${h.xpNext} 经验` : ' · 已满级'),
    body: xpBody,
  });

  const startX = barX + 12;
  const sockY = barY + (compact ? 16 : 19);
  const isRmbMove = U.ctrlMode === 'rmb_move';
  const sLabels = ['LMB', isRmbMove ? '1/C' : SKILL_KEY_LABELS[0], SKILL_KEY_LABELS[1], SKILL_KEY_LABELS[2], 'SPC', 'R/4'];
  const aimNow = getSkillAim('attack');

  for (let i = 0; i < 6; i++) {
    const sx = startX + i * (sockSize + sockGap);
    const hov = isHover(sx, sockY, sockSize, sockSize);

    if (i === 0) {
      const chargeProg = getHeroChargeProgress(h);
      const charging = !!h.charging;
      const chargeReady = !!(charging && h.chargeReady);
      const burst = clamp((h.chargeBurstT || 0) / CHARGE_BURST_DUR, 0, 1);
      const lowStam = !!(charging && ((h.stats && h.stats.weaponStyle) || 'melee') === 'melee' && (h.stamina || 0) < 35);
      const pal = getChargePalette(h);
      const progCol = lowStam ? '#ff7a6a' : (chargeReady ? pal.readyCss : pal.css);

      drawSocketFrame(ctx, sx, sockY, sockSize, {
        active: U.lmbDown || hov || charging,
        border: charging ? progCol : undefined,
      });
      if (charging || burst > 0) {
        const inner = sockSize - 4;
        const fh = inner * (charging ? chargeProg : 1);
        const fy = sockY + 2 + inner - fh;
        ctx.save();
        ctx.globalAlpha = charging ? (chargeReady ? 0.36 : 0.25) : 0.28 * burst;
        ctx.fillStyle = progCol;
        ctx.fillRect(sx + 2, fy, inner, fh);
        if (charging && chargeProg > 0.02 && chargeProg < 0.995) {
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = '#fff5d4';
          ctx.fillRect(sx + 2, fy, inner, 1.5);
        }
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = 'rgba(6, 5, 10, 0.82)';
        ctx.fillRect(sx + 2, sockY + sockSize - 5, inner, 3);
        ctx.fillStyle = progCol;
        ctx.fillRect(sx + 2, sockY + sockSize - 5, inner * (charging ? chargeProg : 1), 3);
        if (chargeReady || burst > 0) {
          ctx.globalAlpha = chargeReady ? (0.55 + 0.35 * Math.sin(G.t * 14)) : burst * 0.8;
          ctx.strokeStyle = progCol;
          ctx.lineWidth = 2;
          ctx.strokeRect(sx - 1.5, sockY - 1.5, sockSize + 3, sockSize + 3);
        }
        ctx.restore();
      }
      drawPxIcon(ctx, 'skSword', sx + sockSize * 0.5, sockY + sockSize * 0.44, 1.9);
      const lmbTxt = chargeReady ? 'MAX' : (charging ? (Math.round(chargeProg * 100) + '%') : sLabels[0]);
      pxText(ctx, lmbTxt, sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, charging ? progCol : '#c9b489', 'center');
      addHit(sx, sockY, sockSize, sockSize, () => triggerHeroAttack(aimNow.x, aimNow.z), {
        title: '左键 · 攻击 / 蓄力 / 交互',
        body: isRmbMove
          ? '左键朝指针挥砍/蓄力（点箱子/尸体/设施自动走近交互），不再点偏冲脸！\n右键点击或按住移动（WASD 同样可用），1 / C / 鼠标侧键释放武器武技。'
          : '左键朝指针挥砍/蓄力（点箱子/尸体/设施自动走近交互）；短按轻击、长按蓄力重击。\nWASD 移动，右键或 1 释放武器武技。',
      });
    } else if (i >= 1 && i <= 3) {
      const slotIdx = i - 1;
      const sl = h.skillSlots ? h.skillSlots[slotIdx] : null;
      const sk = sl ? SKILLS[sl.id] : null;
      const cd = (h.skillCds && h.skillCds[slotIdx]) || 0;
      const isSpell = !!(sk && sk.type === 'spell');
      const charges = isSpell ? ((h.skillCharges && h.skillCharges[slotIdx]) || 0) : 0;
      const maxCh = isSpell ? heroSkillMaxCharges(h, sk.id, sl.rank || 1) : 0;
      const noRes = !!(sk && (isSpell ? charges <= 0 : ((sk.stamina || 0) > 0 && h.stamina < sk.stamina)));

      drawSocketFrame(ctx, sx, sockY, sockSize, {
        active: hov && !!sk,
        border: noRes ? '#38629e' : (sk ? '#8a6933' : '#3a2d20'),
      });

      if (sk) {
        drawPxIcon(ctx, sk.icon, sx + sockSize * 0.5, sockY + sockSize * 0.44, 1.9, (cd > 0 || noRes) ? 0.45 : 1);
        if (noRes && cd <= 0) {
          ctx.fillStyle = 'rgba(26, 72, 165, 0.35)';
          ctx.fillRect(sx + 2, sockY + 2, sockSize - 4, sockSize - 4);
        }
        if (cd > 0) {
          const maxCd = calcSkillCooldown(sk, sl.rank || 1, (h.stats && h.stats.cdr) || 1);
          const frac = clamp(cd / maxCd, 0, 1);
          ctx.fillStyle = 'rgba(6, 5, 10, 0.76)';
          ctx.fillRect(sx + 2, sockY + 2 + (sockSize - 4) * (1 - frac), sockSize - 4, (sockSize - 4) * frac);
          pxText(ctx, cd >= 10 ? Math.ceil(cd) + '' : cd.toFixed(1), sx + sockSize * 0.5, sockY + sockSize * 0.36, 1.15, '#f6d68c', 'center');
        }
        pxText(ctx, slotIdx === 0 ? '武' : (ROMAN[sl.rank || 1] || 'I'), sx + 4, sockY + 3, 0.85, '#ffd76d', 'left');
        const costTxt = isSpell ? (charges + '/' + maxCh) : (sk.stamina > 0 ? ('' + sk.stamina) : '');
        if (costTxt) pxText(ctx, costTxt, sx + sockSize - 4, sockY + 3, 0.85, noRes ? '#ff6969' : (isSpell ? '#7fd0ff' : '#f2c860'), 'right');
        pxText(ctx, sLabels[i], sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, '#c9b489', 'center');

        const resLine = isSpell ? ('剩余记忆 ' + charges + '/' + maxCh + ' · 冷却 ' + sk.cd + 's') : ((sk.stamina ? '消耗耐力 ' + sk.stamina + ' · ' : '') + '冷却 ' + sk.cd + 's');
        addHit(sx, sockY, sockSize, sockSize, () => castSlotWithFeedback(slotIdx), {
          title: sk.name + (slotIdx === 0 ? ' [武器武技]' : ''),
          body: resLine + '\n' + (typeof sk.desc === 'function' ? sk.desc(sl.rank || 1) : (sk.desc || '')),
        });
      } else {
        ctx.strokeStyle = 'rgba(130, 105, 65, 0.28)';
        ctx.strokeRect(sx + 7, sockY + 7, sockSize - 14, sockSize - 14);
        textC(ctx, slotIdx === 2 && h.lvl < 3 ? '3级开' : '空槽', sx + sockSize * 0.5, sockY + sockSize * 0.42, 9.5, '#5a4e42', 'center');
        pxText(ctx, sLabels[i], sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, '#6e6050', 'center');
        addHit(sx, sockY, sockSize, sockSize, () => {}, {
          title: '空技能槽 [' + sLabels[i] + ']',
          body: slotIdx === 2 && h.lvl < 3 ? '开拓者达到 3 级后解锁第 3 技能槽。' : '带回技能书后可在营地仓库配置主动技能。',
        });
      }
    } else if (i === 4) {
      const dcd = h.dodgeCd || 0;
      drawSocketFrame(ctx, sx, sockY, sockSize, { active: hov && dcd <= 0 });
      drawPxIcon(ctx, 'skDash', sx + sockSize * 0.5, sockY + sockSize * 0.44, 1.9, dcd > 0 ? 0.42 : 1);
      if (dcd > 0) {
        ctx.fillStyle = 'rgba(6,5,10,0.72)';
        ctx.fillRect(sx + 2, sockY + 2, sockSize - 4, sockSize - 4);
        pxText(ctx, dcd.toFixed(1), sx + sockSize * 0.5, sockY + sockSize * 0.36, 1.1, '#f4d082', 'center');
      }
      pxText(ctx, sLabels[4], sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, '#c9b489', 'center');
      addHit(sx, sockY, sockSize, sockSize, () => {
        const mv = getMoveInput();
        const dx = mv[0] || (aimNow.x - h.x), dz = mv[1] || (aimNow.z - h.z);
        triggerHeroDodge(dx, dz);
      }, { title: '翻滚 [Space] · 耐力 25', body: '0.34s 无敌翻滚，可打断读条和蓄力。' });
    } else {
      const pots = Math.max(h.potions || 0, countBagConsumable(h, 'potion'));
      const torches = countBagConsumable(h, 'torch');
      const arrows = countBagConsumable(h, 'arrow');
      const oils = countBagConsumable(h, 'oil_fire') + countBagConsumable(h, 'oil_shock') + countBagConsumable(h, 'oil_frost');
      const oilTip = (h.buffs && h.buffs.oilT > 0 && h.buffs.oilElem && OIL_BUFF_META[h.buffs.oilElem])
        ? ('（' + OIL_BUFF_META[h.buffs.oilElem].nm + ' ' + Math.ceil(h.buffs.oilT) + 's）')
        : '';
      drawSocketFrame(ctx, sx, sockY, sockSize, { active: hov && pots > 0, border: pots > 0 ? '#a14343' : '#3a2d20' });
      drawPxIcon(ctx, 'skPotion', sx + sockSize * 0.5, sockY + sockSize * 0.44, 1.9, pots > 0 ? 1 : 0.35);
      pxText(ctx, 'x' + pots, sx + sockSize - 4, sockY + 3, 0.95, pots > 0 ? '#ff8b8b' : '#6c5a5a', 'right');
      pxText(ctx, 'R/T', sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, '#c9b489', 'center');
      addHit(sx, sockY, sockSize, sockSize, (btn) => (btn === 2 ? useTorch() : useHealthPotion()), {
        title: '补给 [R 喝药 / T 火把 / G 涂油]',
        body: '治疗药水 ×' + pots + '（读条 1.2s 回 45% 血）\n火把 ×' + torches + (h.torchT > 0 ? (' · 燃烧剩 ' + Math.ceil(h.torchT) + 's') : '') + '\n箭矢 ×' + arrows + ' · 涂油 ×' + oils + oilTip,
      });
    }
  }

  const uBtn = compact ? 28 : 32;
  const uGap = 4;
  const utilX = Math.min(rightOrbCX + orbDia * 0.5 + 8, U.W - padR - uBtn - 8);
  const utilTopY = botY - (uBtn * 2 + uGap);
  const inCamp = G.scene === 'camp';
  const bagUsed = inCamp ? (h.bag ? h.bag.length : 0) : bagUsedCells(h.bag);
  const bagNew = bagUsed > 0;
  // 铁砧是基地的功能：局内出生点旁虽然放着一座，但不能用（和按 E 一样）
  const nearForge = !!(inCamp && G.forge && Math.hypot(h.x - G.forge.x, h.z - G.forge.z) < 4.5);
  // 营地里背包就是仓库：这个按钮和 B / I / Tab 一样打开仓库面板
  const bagOpen = U.invOpen || U.campTab === 'stash';

  if (utilX >= rightOrbCX + orbDia * 0.5 + 2) {
    drawSocketFrame(ctx, utilX, utilTopY, uBtn, { active: bagOpen || isHover(utilX, utilTopY, uBtn, uBtn) });
    drawPxIcon(ctx, 'bag', utilX + uBtn * 0.5, utilTopY + uBtn * 0.5, 2);
    if (bagNew) pxText(ctx, String(bagUsed), utilX + uBtn - 3, utilTopY + 2, 0.85, (!inCamp && bagUsed >= BAG_CAP) ? '#ff8a7a' : '#f2cf78', 'right');
    addHit(utilX, utilTopY, uBtn, uBtn, () => {
      if (inCamp) { openCampTab('stash'); return; }
      toggleInventory();
    }, {
      title: inCamp ? '仓库 [B / I]' : '行囊与属性 [I / Tab]',
      body: inCamp ? '带入的装备、仓库、出售和投保。' : '查看角色属性、穿戴装备或分解战利品。',
    });

    const fy = utilTopY + uBtn + uGap;
    drawSocketFrame(ctx, utilX, fy, uBtn, {
      active: U.forgeOpen || (nearForge && isHover(utilX, fy, uBtn, uBtn)),
      border: nearForge ? '#c27e35' : '#3a2d20',
    });
    drawPxIcon(ctx, 'forge', utilX + uBtn * 0.5, fy + uBtn * 0.5, 2, nearForge ? 1 : 0.4);
    addHit(utilX, fy, uBtn, uBtn, () => {
      if (nearForge) {
        U.forgeOpen = !U.forgeOpen;
        if (U.forgeOpen) {
          U.invOpen = false;
          U.invConfirm = null;
          U.invMove = null;
          U.worldMapOpen = false;
          U.campTab = null;
          U.campConfirm = null;
          U.campMissingSlots = null;
          U._listScroll = null;
          U.riftSel = null;
          U.lootTarget = null;
          U.lootSel = null;
          U.lootScroll = 0;
          U.itemMenu = null;
        }
      }
      else addFloater(h.x, h.y + 1.5, h.z, inCamp ? '需靠近灰烬铁砧' : '铁砧只能在营地使用', '#d9984e', 1.0);
    }, {
      title: '灰烬铁砧 [E]',
      body: nearForge ? '点击打开赌博盲盒与装备强化。' : (inCamp ? '走到基地里的灰烬铁砧旁使用。' : '回营地的灰烬铁砧才能使用。'),
    });
  }

  const swBtnX = leftOrbCX - orbDia * 0.5 - uBtn - 8;
  const swBtnY = botY - uBtn - 6;
  if (swBtnX >= padL + 6) {
    const hasAlt = !!(h.equip && h.equip.weapon2);
    const swCd = (h.swapCd || 0) > 0;
    drawSocketFrame(ctx, swBtnX, swBtnY, uBtn, {
      active: hasAlt && isHover(swBtnX, swBtnY, uBtn, uBtn),
      border: hasAlt ? '#8c6b32' : '#3a2d20',
    });
    drawPxIcon(ctx, 'swap', swBtnX + uBtn * 0.5, swBtnY + uBtn * 0.44, 1.8, hasAlt && !swCd ? 1 : 0.4);
    pxText(ctx, 'X', swBtnX + uBtn * 0.5, swBtnY + uBtn - 8, 0.8, hasAlt ? '#f2d085' : '#6e6050', 'center');
    addHit(swBtnX, swBtnY, uBtn, uBtn, () => { swapWeaponSlot(); }, {
      title: '切换主/副武器 [X]',
      body: '当前副武器：' + (hasAlt ? itemDisplayName(h.equip.weapon2) : '未装备') + '\n切回营地或局内随时按 X 切换（冷却 0.4s，法术记忆独立记录）。',
    });
  }

  drawPixelOrb(ctx, 'hp', leftOrbCX, orbCY, orbDia, h.hp, h.maxHp, U._visHp, false);
  // 右球实时显示耐力（V1.3 取消法力值）
  const visStam = clamp((h.stamina || 0) / Math.max(1, h.maxStamina || 100), 0, 1);
  drawPixelOrb(ctx, 'mp', rightOrbCX, orbCY, orbDia, h.stamina || 0, h.maxStamina || 100, visStam, U.manaDeny > 0);
}
