import { clamp } from '../core/util.js';
import { SKILL_KEY_LABELS, calcSkillCooldown } from '../core/formulas.js';
import { ELITE_AFFIXES } from '../data/monsters.js';
import { SKILLS } from '../data/skills.js';
import { G } from '../gameplay/state.js';
import { fogLiveAt } from '../gameplay/fog.js';
import { addFloater } from '../gameplay/combat-text.js';
import { triggerHeroAttack, triggerHeroDodge, useHealthPotion } from '../gameplay/skills.js';
import {
  U, ROMAN, safeInsets, isCompact, triggerBtnFlash,
  getMoveInput, getSkillAim, castSlotWithFeedback, tryInteract, findNearbyInteract,
} from './context.js';
import { addHit, isHover, textC, pxText, drawPxIcon, drawGothicPanel, drawSocketFrame } from './primitives.js';
import { drawPixelOrb } from './orbs.js';

export function hasActiveBuffs(h) {
  if (!h || !h.buffs) return false;
  return h.buffs.warcry > 0 || h.buffs.frenzy > 0 || h.buffs.shield > 0 || h.buffs.conduit > 0;
}

export function drawBuffRow(ctx, cx, y, h) {
  if (!hasActiveBuffs(h)) return;
  const list = [];
  if (h.buffs.warcry > 0) list.push({ nm: '战吼', t: h.buffs.warcry, c: '#f2b844' });
  if (h.buffs.frenzy > 0) list.push({ nm: '狂热', t: h.buffs.frenzy, c: '#ff7043' });
  if (h.buffs.shield > 0) list.push({ nm: '铁壁', t: h.buffs.shield, c: '#8ab8ff' });
  if (h.buffs.conduit > 0) list.push({ nm: '电涌', t: h.buffs.conduit, c: '#5cf2ff' });
  const bw = 62, gap = 6;
  const startX = cx - (list.length * bw + (list.length - 1) * gap) * 0.5;
  for (let i = 0; i < list.length; i++) {
    const b = list[i], bx = startX + i * (bw + gap);
    drawGothicPanel(ctx, bx, y, bw, 18, { border: b.c, noRivets: true });
    textC(ctx, b.nm + ' ' + Math.ceil(b.t) + 's', bx + bw * 0.5, y + 9, 10.5, b.c, 'center', '700');
  }
}

export function drawInteractPrompt(ctx, cx, y, touchMode) {
  const h = G.hero;
  const inter = findNearbyInteract();
  if (!inter || !h || h.skillChoice || U.forgeOpen || U.invOpen || G.phase !== 'play') return;
  const label = touchMode ? inter.label.replace(/^\[E\]\s*/, '点按 · ') : inter.label;
  const pw = Math.min(300, label.length * 11 + (touchMode ? 44 : 36));
  const ph = touchMode ? 28 : 22;
  const px = cx - pw * 0.5;
  const py = y;
  const hov = isHover(px, py, pw, ph);
  const active = hov || (U._btnFlash.interact || 0) > 0.05;
  drawGothicPanel(ctx, px, py, pw, ph, { border: active ? '#ffe28a' : inter.color, glow: active, noRivets: !touchMode });
  textC(ctx, label, cx, py + ph * 0.5, touchMode ? 12.5 : 12, inter.color, 'center', '700');
  addHit(px, py, pw, ph, () => {
    triggerBtnFlash('interact');
    tryInteract();
  }, null, { flashId: 'interact' });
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
  const bioNm = G.B && G.B.bio ? G.B.bio.name : '灰烬岛';
  textC(ctx, 'Lv.' + h.lvl + ' · 第 ' + (G.level + 1) + ' 层', x + 30, y + (compact ? 13 : 15), compact ? 11.5 : 13, '#f0d89e', 'left', '700');
  textC(ctx, bioNm, x + w - 10, y + (compact ? 13 : 15), compact ? 10 : 11, '#9e8f75', 'right', '500');

  const rY = y + (compact ? 30 : 34);
  drawPxIcon(ctx, 'coin', x + 17, rY + 2, 1.4);
  pxText(ctx, String(G.gold), x + 28, rY, 1.05, '#f0c862', 'left');
  drawPxIcon(ctx, 'skull', x + (compact ? 96 : 112), rY + 2, 1.4);
  pxText(ctx, String(G.slain), x + (compact ? 108 : 124), rY, 1.05, '#d6c6ac', 'left');

  const bx = x + 10, by = y + hBox - 11, bw = w - 20, bh = 5;
  ctx.fillStyle = '#09070b';
  ctx.fillRect(bx, by, bw, bh);
  let objRatio = 1, objCol = '#b57b2e';
  if (G.portal) objCol = '#58d6f5';
  else if (G.bossAlive) objCol = '#d43535';
  else if (G.floorTotal > 0) objRatio = clamp(G.floorSlain / G.floorTotal, 0, 1);
  ctx.fillStyle = objCol;
  ctx.fillRect(bx + 1, by + 1, Math.max(0, (bw - 2) * objRatio), bh - 2);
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

  if (U.hoverMon && !U.hoverMon.dead && fogLiveAt(U.hoverMon.x, U.hoverMon.z) >= 0.16) {
    const m = U.hoverMon;
    const bw = Math.min(270, avail);
    const cx = pickCenter(bw);
    const bx = cx - bw * 0.5, by = 12 + padT;
    drawGothicPanel(ctx, bx, by, bw, 34, { border: m.elite ? '#d4a33b' : '#5e4627' });
    const afx = (m.affixes && m.affixes.length)
      ? ' · ' + m.affixes.map(k => ELITE_AFFIXES[k] ? ELITE_AFFIXES[k].name : k).join('·')
      : '';
    const mName = m.def ? m.def.name : m.type;
    textC(ctx, mName + afx, cx, by + 11, 12, m.elite ? '#ffd666' : '#e0cfb0', 'center', '700');
    const r = clamp(m.hp / Math.max(1, m.maxHp), 0, 1);
    ctx.fillStyle = '#08060a';
    ctx.fillRect(bx + 14, by + 21, bw - 28, 7);
    ctx.fillStyle = m.elite ? '#d98c2b' : '#bd2b31';
    ctx.fillRect(bx + 15, by + 22, Math.max(0, (bw - 30) * r), 5);
  } else if (G.phase === 'play') {
    const msg = G.portal
      ? '首领已陨落 · 传送门 [E]'
      : '清剿怪群以唤醒首领 (' + G.floorSlain + '/' + G.floorTotal + ')';
    const bw = Math.min(285, avail);
    const cx = pickCenter(bw);
    const bx = cx - bw * 0.5, by = 12 + padT;
    drawGothicPanel(ctx, bx, by, bw, 26, { border: G.portal ? '#52c4e3' : '#574225' });
    textC(ctx, msg, cx, by + 13, 11, G.portal ? '#8beaff' : '#cbb994', 'center', '600');
  }
}

export function drawConsole(ctx) {
  const h = G.hero;
  if (!h) return;

  const sf = safeInsets(), padB = sf[3], padR = sf[2];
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

  const startX = barX + 12;
  const sockY = barY + (compact ? 16 : 19);
  const sLabels = ['LMB', SKILL_KEY_LABELS[0], SKILL_KEY_LABELS[1], SKILL_KEY_LABELS[2], 'SPC', 'R/4'];
  const aimNow = getSkillAim('attack');

  for (let i = 0; i < 6; i++) {
    const sx = startX + i * (sockSize + sockGap);
    const hov = isHover(sx, sockY, sockSize, sockSize);

    if (i === 0) {
      drawSocketFrame(ctx, sx, sockY, sockSize, { active: U.lmbDown || hov });
      drawPxIcon(ctx, 'skSword', sx + sockSize * 0.5, sockY + sockSize * 0.44, 1.9);
      pxText(ctx, sLabels[0], sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, '#c9b489', 'center');
      addHit(sx, sockY, sockSize, sockSize, () => triggerHeroAttack(aimNow.x, aimNow.z), {
        title: '左键 · 移动 / 斩击',
        body: '点击移动或追击目标，Shift+左键原地挥砍，每次命中回复 9 点法力。',
      });
    } else if (i >= 1 && i <= 3) {
      const slotIdx = i - 1;
      const sl = h.skillSlots ? h.skillSlots[slotIdx] : null;
      const sk = sl ? SKILLS[sl.id] : null;
      const cd = (h.skillCds && h.skillCds[slotIdx]) || 0;
      const noMana = !!(sk && h.mana < sk.mana);

      drawSocketFrame(ctx, sx, sockY, sockSize, {
        active: hov && !!sk,
        border: noMana ? '#38629e' : (sk ? '#8a6933' : '#3a2d20'),
      });

      if (sk) {
        drawPxIcon(ctx, sk.icon, sx + sockSize * 0.5, sockY + sockSize * 0.44, 1.9, (cd > 0 || noMana) ? 0.45 : 1);
        if (noMana && cd <= 0) {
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
        pxText(ctx, ROMAN[sl.rank || 1] || String(sl.rank || 1), sx + 4, sockY + 3, 0.9, '#ffd76d', 'left');
        pxText(ctx, '' + sk.mana, sx + sockSize - 4, sockY + 3, 0.9, noMana ? '#ff6969' : '#6cb7ff', 'right');
        pxText(ctx, sLabels[i], sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, '#c9b489', 'center');

        addHit(sx, sockY, sockSize, sockSize, () => castSlotWithFeedback(slotIdx), {
          title: sk.name + ' (' + (ROMAN[sl.rank || 1] || 'I') + ')',
          body: '消耗 ' + sk.mana + ' 法力 · 冷却 ' + sk.cd + 's\n' + (typeof sk.desc === 'function' ? sk.desc(sl.rank || 1) : (sk.desc || '')),
        });
      } else {
        ctx.strokeStyle = 'rgba(130, 105, 65, 0.28)';
        ctx.strokeRect(sx + 7, sockY + 7, sockSize - 14, sockSize - 14);
        textC(ctx, '空槽', sx + sockSize * 0.5, sockY + sockSize * 0.42, 10, '#5a4e42', 'center');
        pxText(ctx, sLabels[i], sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, '#6e6050', 'center');
        addHit(sx, sockY, sockSize, sockSize, () => {}, {
          title: '空技能槽 [' + sLabels[i] + ']',
          body: '升级角色后可从暗黑祭坛三选一学习新技能。',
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
      }, { title: '幽影闪避 [Space]', body: '短暂无敌冲刺并脱困。' });
    } else {
      const pots = h.potions || 0;
      drawSocketFrame(ctx, sx, sockY, sockSize, { active: hov && pots > 0, border: pots > 0 ? '#a14343' : '#3a2d20' });
      drawPxIcon(ctx, 'skPotion', sx + sockSize * 0.5, sockY + sockSize * 0.44, 1.9, pots > 0 ? 1 : 0.35);
      pxText(ctx, 'x' + pots, sx + sockSize - 4, sockY + 3, 0.95, pots > 0 ? '#ff8b8b' : '#6c5a5a', 'right');
      pxText(ctx, sLabels[5], sx + sockSize * 0.5, sockY + sockSize - 9, 0.85, '#c9b489', 'center');
      addHit(sx, sockY, sockSize, sockSize, () => useHealthPotion(), {
        title: '血瓶 [R / 4]',
        body: '立即恢复 48% 最大生命 (剩余 ' + pots + '/' + h.maxPotions + ')',
      });
    }
  }

  const uBtn = compact ? 28 : 32;
  const uGap = 4;
  const utilX = Math.min(rightOrbCX + orbDia * 0.5 + 8, U.W - padR - uBtn - 8);
  const utilTopY = botY - (uBtn * 2 + uGap);
  const bagNew = h.bag && h.bag.length > 0;
  const nearForge = !!(G.forge && Math.hypot(h.x - G.forge.x, h.z - G.forge.z) < 4.5);

  if (utilX >= rightOrbCX + orbDia * 0.5 + 2) {
    drawSocketFrame(ctx, utilX, utilTopY, uBtn, { active: U.invOpen || isHover(utilX, utilTopY, uBtn, uBtn) });
    drawPxIcon(ctx, 'bag', utilX + uBtn * 0.5, utilTopY + uBtn * 0.5, 2);
    if (bagNew) pxText(ctx, String(h.bag.length), utilX + uBtn - 3, utilTopY + 2, 0.85, '#f2cf78', 'right');
    addHit(utilX, utilTopY, uBtn, uBtn, () => { U.invOpen = !U.invOpen; if (U.invOpen) { U.forgeOpen = false; U.worldMapOpen = false; } }, {
      title: '行囊与属性 [I / Tab]',
      body: '查看角色属性、穿戴装备或分解战利品。',
    });

    const fy = utilTopY + uBtn + uGap;
    drawSocketFrame(ctx, utilX, fy, uBtn, {
      active: U.forgeOpen || (nearForge && isHover(utilX, fy, uBtn, uBtn)),
      border: nearForge ? '#c27e35' : '#3a2d20',
    });
    drawPxIcon(ctx, 'forge', utilX + uBtn * 0.5, fy + uBtn * 0.5, 2, nearForge ? 1 : 0.4);
    addHit(utilX, fy, uBtn, uBtn, () => {
      if (nearForge) { U.forgeOpen = !U.forgeOpen; if (U.forgeOpen) { U.invOpen = false; U.worldMapOpen = false; } }
      else addFloater(h.x, h.y + 1.5, h.z, '需靠近灰烬铁砧开启', '#d9984e', 1.0);
    }, {
      title: '灰烬铁砧 [E]',
      body: nearForge ? '点击打开赌博盲盒与装备强化。' : '请先返回中央安全区靠近灰烬铁砧。',
    });
  }

  drawPixelOrb(ctx, 'hp', leftOrbCX, orbCY, orbDia, h.hp, h.maxHp, U._visHp, false);
  drawPixelOrb(ctx, 'mp', rightOrbCX, orbCY, orbDia, h.mana, h.maxMana, U._visMana, U.manaDeny > 0);
}
