import { PI, TAU, HPI, clamp } from '../core/util.js';
import { calcSkillCooldown } from '../core/formulas.js';
import { STORAGE, STORAGE_KEYS } from '../core/storage.js';
import { SKILLS } from '../data/skills.js';
import { G } from '../gameplay/state.js';
import { BAG_CAP, bagUsedCells, countBagConsumable, heroSkillMaxCharges, swapWeaponSlot } from '../gameplay/inventory.js';
import { addFloater } from '../gameplay/combat-text.js';
import { CHARGE_ENTER_T, CHARGE_BURST_DUR, getHeroChargeProgress, getChargePalette } from '../gameplay/hero.js';
import { tryChannelSweetSpot } from '../gameplay/containers.js';
import { currentExtractTime } from '../gameplay/raid.js';
import { triggerHeroDodge, useHealthPotion, useTorch } from '../gameplay/skills.js';
import {
  U, ROMAN, safeInsets, isCompact, joyMaxR, isTouchHud, hasOpenModal, toggleInventory,
  triggerBtnFlash, banner, getMoveInput, getJoyWorldDir, getCombatAim, castSlotWithFeedback,
  tryInteract, findNearbyInteract,
} from './context.js';
import { addHit, textC, pxText, drawPxIcon, drawGothicPanel, drawSocketFrame, drawRoundSocket } from './primitives.js';
import { drawPixelOrb } from './orbs.js';
import { openCampTab } from './camp.js';
import { hasActiveBuffs, drawBuffRow, drawInteractPrompt, drawTutorialHint } from './hud-desktop.js';

export function drawVirtualJoystick(ctx) {
  const sf = safeInsets(), padL = sf[0], padB = sf[3];
  const compact = isCompact();
  const j = U._joy;
  const canShow = G.phase === 'play' && !G.paused && !hasOpenModal();

  if (canShow && isTouchHud() && !j.usedOnce && j.hintT > 0 && j.alpha < 0.05) {
    const hx = padL + (compact ? 82 : 104);
    const hy = U.H - padB - (compact ? 88 : 110);
    const hr = compact ? 38 : 44;
    const pulse = 0.55 + 0.45 * Math.sin(G.t * 4);
    const fade = clamp(j.hintT / 0.8, 0, 1);
    ctx.save();
    ctx.globalAlpha = 0.42 * fade * (0.7 + 0.3 * pulse);
    ctx.fillStyle = 'rgba(14, 11, 18, 0.55)';
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#c99944';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(hx, hy, 12, 0, TAU);
    ctx.stroke();
    textC(ctx, '拖动任意区域移动', hx, hy + hr + 14, 10.5, '#e8d09a', 'center', '600');
    ctx.restore();
  }

  if (j.alpha <= 0.01) return;
  const maxR = joyMaxR();
  const knobR = compact ? 18 : 21;
  ctx.save();
  ctx.globalAlpha = clamp(j.alpha, 0, 1);

  const bg = ctx.createRadialGradient(j.ox, j.oy, 4, j.ox, j.oy, maxR);
  bg.addColorStop(0, 'rgba(26, 20, 31, 0.44)');
  bg.addColorStop(1, 'rgba(9, 8, 13, 0.62)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(j.ox, j.oy, maxR, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = '#050406';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(j.ox, j.oy, maxR, 0, TAU);
  ctx.stroke();

  ctx.strokeStyle = j.mag > 0.85 ? '#e6b85c' : '#8a6832';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(j.ox, j.oy, maxR - 1.5, 0, TAU);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(214, 171, 86, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(j.ox, j.oy, 12, 0, TAU);
  ctx.stroke();

  ctx.fillStyle = '#c49644';
  ctx.fillRect(Math.round(j.ox - 1), Math.round(j.oy - maxR + 2), 2, 5);
  ctx.fillRect(Math.round(j.ox - 1), Math.round(j.oy + maxR - 7), 2, 5);
  ctx.fillRect(Math.round(j.ox - maxR + 2), Math.round(j.oy - 1), 5, 2);
  ctx.fillRect(Math.round(j.ox + maxR - 7), Math.round(j.oy - 1), 5, 2);

  if (j.mag > 0.05) {
    const ang = Math.atan2(j.ny, j.nx);
    ctx.strokeStyle = 'rgba(255, 212, 112, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(j.ox, j.oy, maxR - 3, ang - 0.52, ang + 0.52);
    ctx.stroke();
  }

  drawRoundSocket(ctx, j.kx, j.ky, knobR, {
    active: j.mag > 0.05,
    fillTop: j.mag > 0.85 ? '#4a3519' : '#2d232f',
    fillBot: '#120e16',
    border: j.mag > 0.85 ? '#ffe082' : '#c29240',
  });
  ctx.restore();
}

function drawRingProgress(ctx, cx, cy, r, frac, color, opts) {
  const o = opts || {};
  const f = clamp(frac, 0, 1);
  const lw = o.lineWidth || 3.5;
  ctx.save();
  ctx.lineWidth = lw;
  ctx.strokeStyle = o.trackColor || 'rgba(6, 5, 10, 0.78)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.stroke();

  if (f > 0.005) {
    const startA = -HPI;
    const endA = startA + f * TAU;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, endA);
    ctx.stroke();

    if (o.glowTip) {
      const tx = cx + Math.cos(endA) * r;
      const ty = cy + Math.sin(endA) * r;
      ctx.fillStyle = o.tipColor || '#fff6d6';
      ctx.beginPath();
      ctx.arc(tx, ty, lw * 0.65, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawMobileConsole(ctx) {
  const h = G.hero;
  if (!h) return;
  drawTutorialHint(ctx);

  const sf = safeInsets(), padL = sf[0], padR = sf[2], padB = sf[3];
  const compact = isCompact();
  const atkCX = U.W - padR - (compact ? 64 : 76);
  const atkCY = U.H - padB - (compact ? 74 : 88);
  const atkR = compact ? 34 : 38;
  const arcR = compact ? 88 : 100;
  const btnR = compact ? 25 : 28;
  const intR = btnR;
  const intCX = atkCX - (compact ? 132 : 150);
  const intCY = atkCY - (compact ? 53 : 60);

  const orbDia = compact ? 56 : 68;
  const uSock = compact ? 30 : 34;
  const uGap = 5;
  const barW = 3 * uSock + 2 * uGap + 20;
  const barH = compact ? 52 : 60;
  const botY = U.H - (compact ? 6 : 10) - padB;
  const barY = botY - barH;
  const orbCY = botY - orbDia * 0.5 - 2;
  const wheelLeft = atkCX - arcR - btnR;
  const orbOuterHalf = barW * 0.5 + orbDia * 0.36 + orbDia * 0.5;
  const minCX = padL + orbOuterHalf + 8;
  const maxCX = wheelLeft - orbOuterHalf - 10;
  const cx = clamp(U.W * 0.5 - (compact ? 26 : 30), minCX, Math.max(minCX, maxCX));
  const barX = cx - barW * 0.5;
  const leftOrbCX = barX - orbDia * 0.36;
  const rightOrbCX = barX + barW + orbDia * 0.36;

  drawBuffRow(ctx, cx, barY - 22, h);
  drawInteractPrompt(ctx, cx, barY - (hasActiveBuffs(h) ? 54 : 34), true, intCX - intR - 8);

  drawGothicPanel(ctx, barX - 8, barY, barW + 16, barH, { cornerSize: 7 });
  addHit(barX - 8, barY, barW + 16, barH, () => {});
  addHit(leftOrbCX - orbDia * 0.5, orbCY - orbDia * 0.5, orbDia, orbDia, () => {}, null, {
    shape: 'circle', cx: leftOrbCX, cy: orbCY, r: orbDia * 0.5,
  });
  addHit(rightOrbCX - orbDia * 0.5, orbCY - orbDia * 0.5, orbDia, orbDia, () => {}, null, {
    shape: 'circle', cx: rightOrbCX, cy: orbCY, r: orbDia * 0.5,
  });

  const xpX = barX + 8, xpY = barY + 5, xpW = barW - 16, xpH = 6;
  drawSocketFrame(ctx, xpX, xpY - 2, 15, { active: false, bg: '#18121b' });
  pxText(ctx, '' + h.lvl, xpX + 7.5, xpY + 1, 0.95, '#f4d17a', 'center');

  const segAreaX = xpX + 20;
  const segAreaW = xpW - 20;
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

  const sockY = barY + (compact ? 16 : 19);
  const startX = barX + 10;
  const pots = Math.max(h.potions || 0, countBagConsumable(h, 'potion'));
  const sx0 = startX;
  drawSocketFrame(ctx, sx0, sockY, uSock, { active: (U._btnFlash.pot || 0) > 0, border: pots > 0 ? '#a14343' : '#3a2d20' });
  drawPxIcon(ctx, 'skPotion', sx0 + uSock * 0.5, sockY + uSock * 0.48, 1.65, pots > 0 ? 1 : 0.35);
  pxText(ctx, 'x' + pots, sx0 + uSock - 3, sockY + 2, 0.85, pots > 0 ? '#ff8b8b' : '#6c5a5a', 'right');
  addHit(sx0, sockY, uSock, uSock, () => { triggerBtnFlash('pot'); useHealthPotion(); }, null, { flashId: 'pot', pad: 4 });

  const sx1 = startX + (uSock + uGap);
  const inCampBag = G.scene === 'camp';
  const bagUsed = inCampBag ? (h.bag ? h.bag.length : 0) : bagUsedCells(h.bag);
  const bagNew = bagUsed > 0;
  drawSocketFrame(ctx, sx1, sockY, uSock, { active: U.invOpen || (U._btnFlash.bag || 0) > 0 });
  drawPxIcon(ctx, 'bag', sx1 + uSock * 0.5, sockY + uSock * 0.5, 1.85);
  if (bagNew) pxText(ctx, String(bagUsed), sx1 + uSock - 3, sockY + 2, 0.85, (!inCampBag && bagUsed >= BAG_CAP) ? '#ff8a7a' : '#f2cf78', 'right');
  addHit(sx1, sockY, uSock, uSock, () => {
    triggerBtnFlash('bag');
    // 营地里背包就是仓库，打开带卖出和投保的仓库面板
    if (G.scene === 'camp') { openCampTab('stash'); return; }
    toggleInventory();
  }, null, { flashId: 'bag', pad: 4 });

  const sx2 = startX + 2 * (uSock + uGap);
  // 铁砧是基地的功能，局内不能用（和交互提示一样）
  const inCamp = G.scene === 'camp';
  const nearForge = !!(inCamp && G.forge && Math.hypot(h.x - G.forge.x, h.z - G.forge.z) < 4.5);
  drawSocketFrame(ctx, sx2, sockY, uSock, {
    active: U.forgeOpen || (U._btnFlash.forge || 0) > 0,
    border: nearForge ? '#c27e35' : '#3a2d20',
  });
  drawPxIcon(ctx, 'forge', sx2 + uSock * 0.5, sockY + uSock * 0.5, 1.85, nearForge ? 1 : 0.4);
  addHit(sx2, sockY, uSock, uSock, () => {
    triggerBtnFlash('forge');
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
        U.itemMenu = null;
      }
    }
    else addFloater(h.x, h.y + 1.5, h.z, inCamp ? '需靠近灰烬铁砧' : '铁砧只能在营地使用', '#d9984e', 1.0);
  }, null, { flashId: 'forge', pad: 4 });

  drawPixelOrb(ctx, 'hp', leftOrbCX, orbCY, orbDia, h.hp, h.maxHp, U._visHp, false);
  const visStam = clamp((h.stamina || 0) / Math.max(1, h.maxStamina || 100), 0, 1);
  drawPixelOrb(ctx, 'mp', rightOrbCX, orbCY, orbDia, h.stamina || 0, h.maxStamina || 100, visStam, U.manaDeny > 0);

  const wStyle = (h.stats && h.stats.weaponStyle) || 'melee';
  const canChargeStyle = wStyle === 'melee' || wStyle === 'ranged';
  const chargeProg = getHeroChargeProgress(h);
  const charging = !!(h.charging && canChargeStyle);
  const chargeReady = !!(charging && h.chargeReady);
  const burst = clamp((h.chargeBurstT || 0) / CHARGE_BURST_DUR, 0, 1);
  const lowStam = !!(charging && wStyle === 'melee' && (h.stamina || 0) < 35);
  const holdPre = (!charging && canChargeStyle && U._touchAtkDown && h.atk < 0 && !G.channel && h.spinT <= 0)
    ? clamp((h.atkHoldT || 0) / CHARGE_ENTER_T, 0, 1)
    : 0;
  const pal = getChargePalette(h);
  const progColor = lowStam ? '#ff7a6a' : (chargeReady ? pal.readyCss : pal.css);

  drawRoundSocket(ctx, atkCX, atkCY, atkR, {
    active: U._touchAtkDown || charging,
    fillTop: chargeReady ? '#4a3114' : (charging ? '#3c2116' : '#33161a'),
    fillBot: '#16090c',
    border: charging ? progColor : (U._touchAtkDown ? '#ffe894' : (U.autoAtk ? '#d99e48' : '#a86d34')),
    flash: U._btnFlash.atk || 0,
  });

  if (charging || burst > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(atkCX, atkCY, Math.max(2, atkR - 2), 0, TAU);
    ctx.clip();
    const fillH = (atkR - 2) * 2 * (charging ? chargeProg : 1);
    const fillTopY = atkCY + (atkR - 2) - fillH;
    ctx.globalAlpha = charging ? (chargeReady ? 0.34 : 0.24) : 0.28 * burst;
    ctx.fillStyle = progColor;
    ctx.fillRect(atkCX - atkR, fillTopY, atkR * 2, fillH + 2);
    if (charging && chargeProg > 0.02 && chargeProg < 0.995) {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#fff5d4';
      ctx.fillRect(atkCX - atkR, fillTopY, atkR * 2, 1.5);
    }
    if (chargeReady || burst > 0) {
      const pAlpha = chargeReady ? (0.14 + 0.10 * Math.sin(G.t * 14)) : (0.28 * burst);
      ctx.globalAlpha = pAlpha;
      const rg = ctx.createRadialGradient(atkCX, atkCY, 2, atkCX, atkCY, atkR - 2);
      rg.addColorStop(0, '#fff4cf');
      rg.addColorStop(1, progColor);
      ctx.fillStyle = rg;
      ctx.fillRect(atkCX - atkR, atkCY - atkR, atkR * 2, atkR * 2);
    }
    ctx.restore();
  }

  const ringR = atkR + (compact ? 3.5 : 4);
  if (charging) {
    drawRingProgress(ctx, atkCX, atkCY, ringR, chargeProg, progColor, {
      lineWidth: compact ? 4 : 4.6,
      glowTip: !chargeReady,
    });
  } else if (holdPre > 0.35) {
    drawRingProgress(ctx, atkCX, atkCY, ringR, holdPre * 0.15, pal.css, {
      lineWidth: compact ? 3 : 3.5,
      trackColor: 'rgba(6, 5, 10, 0.35)',
    });
  }

  if (chargeReady && !lowStam) {
    const pulseA = 0.45 + 0.45 * Math.sin(G.t * 14);
    ctx.save();
    ctx.strokeStyle = progColor;
    ctx.globalAlpha = pulseA;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(atkCX, atkCY, ringR + 3, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  if (burst > 0) {
    ctx.save();
    ctx.strokeStyle = pal.readyCss;
    ctx.globalAlpha = burst * 0.85;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(atkCX, atkCY, atkR + 4 + (1 - burst) * 14, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  drawPxIcon(ctx, 'skSword', atkCX, atkCY - 5, compact ? 2.5 : 2.8);
  const atkLabel = lowStam
    ? '耐力不足'
    : (chargeReady
      ? (wStyle === 'ranged' ? '满弦!' : '重击!')
      : (charging
        ? ('蓄 ' + Math.round(chargeProg * 100) + '%')
        : (canChargeStyle ? '普攻/蓄' : '普攻')));
  textC(ctx, atkLabel, atkCX, atkCY + (compact ? 17 : 19), compact ? 9.5 : 10.5, charging ? progColor : '#f2d89f', 'center', '700');
  addHit(atkCX - atkR, atkCY - atkR, atkR * 2, atkR * 2, () => {
    // 短按轻击、长按 0.22s 直接蓄力，由 updateHero 统一处理，避免按下瞬间甩轻击破背刺
  }, null, { shape: 'circle', cx: atkCX, cy: atkCY, r: atkR, holdAtk: true, combatCircle: true, pad: 8, flashId: 'atk' });

  const degs = [180, 143, 106, 69];
  for (let k = 0; k < degs.length; k++) {
    const rad = (degs[k] * PI) / 180;
    const bx = atkCX + Math.cos(rad) * arcR;
    const by = atkCY - Math.sin(rad) * arcR;

    if (k === 0) {
      const dcd = h.dodgeCd || 0;
      const maxDcd = Math.max(0.2, 1.15 * ((h.stats && h.stats.cdr) || 1));
      const cdFrac = dcd > 0 ? clamp(dcd / maxDcd, 0, 1) : 0;
      drawRoundSocket(ctx, bx, by, btnR, {
        active: dcd <= 0 && (U._btnFlash.dash || 0) > 0,
        border: dcd > 0 ? '#4d3c28' : '#967139',
        cdFrac,
        flash: U._btnFlash.dash || 0,
      });
      drawPxIcon(ctx, 'skDash', bx, by - 2, compact ? 2.0 : 2.2, dcd > 0 ? 0.45 : 1);
      if (dcd > 0) pxText(ctx, dcd.toFixed(1), bx, by - 2, 1.05, '#f4d082', 'center');
      else textC(ctx, '闪', bx, by + btnR - 9, 9.5, '#cbb68d', 'center', '700');
      addHit(bx - btnR, by - btnR, btnR * 2, btnR * 2, () => {
        triggerBtnFlash('dash');
        const mv = getMoveInput();
        const jDir = getJoyWorldDir();
        const dx = mv[0] || (jDir ? jDir[0] : Math.sin(h.yaw));
        const dz = mv[1] || (jDir ? jDir[1] : Math.cos(h.yaw));
        triggerHeroDodge(dx, dz);
      }, null, { shape: 'circle', cx: bx, cy: by, r: btnR, combatCircle: true, pad: 8, flashId: 'dash' });
    } else {
      const slotIdx = k - 1;
      const sl = h.skillSlots ? h.skillSlots[slotIdx] : null;
      const sk = sl ? SKILLS[sl.id] : null;
      const cd = (h.skillCds && h.skillCds[slotIdx]) || 0;
      const isSpell = !!(sk && sk.type === 'spell');
      const charges = isSpell ? ((h.skillCharges && h.skillCharges[slotIdx]) || 0) : 0;
      const maxCh = isSpell ? heroSkillMaxCharges(h, sk.id, sl.rank || 1) : 0;
      const noMana = !!(sk && (isSpell ? charges <= 0 : ((sk.stamina || 0) > 0 && h.stamina < sk.stamina)));
      const maxCd = sk ? calcSkillCooldown(sk, sl.rank || 1, (h.stats && h.stats.cdr) || 1) : 1;
      const cdFrac = (sk && cd > 0) ? clamp(cd / maxCd, 0, 1) : 0;
      const flashId = 'sk' + slotIdx;

      drawRoundSocket(ctx, bx, by, btnR, {
        active: !!sk && (U._btnFlash[flashId] || 0) > 0,
        border: noMana ? '#38629e' : (sk ? '#9c773a' : '#3a2d20'),
        cdFrac,
        flash: U._btnFlash[flashId] || 0,
      });

      if (sk) {
        drawPxIcon(ctx, sk.icon, bx, by - 2, compact ? 2.0 : 2.2, (cd > 0 || noMana) ? 0.45 : 1);
        if (noMana && cd <= 0) {
          ctx.save();
          ctx.fillStyle = 'rgba(26, 72, 165, 0.35)';
          ctx.beginPath();
          ctx.arc(bx, by, btnR - 2, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        if (cd > 0) {
          pxText(ctx, cd >= 10 ? Math.ceil(cd) + '' : cd.toFixed(1), bx, by - 2, 1.1, '#f6d68c', 'center');
        }
        pxText(ctx, slotIdx === 0 ? '武' : (ROMAN[sl.rank || 1] || 'I'), bx - btnR + 7, by - btnR + 6, 0.85, '#ffd76d', 'left');
        const cTxt = isSpell ? (charges + '/' + maxCh) : (sk.stamina > 0 ? ('' + sk.stamina) : '');
        if (cTxt) pxText(ctx, cTxt, bx, by + btnR - 9, 0.85, noMana ? '#ff6969' : '#7ac2ff', 'center');
      } else {
        textC(ctx, '技' + (slotIdx + 1), bx, by, 10.5, '#5a4e42', 'center', '600');
      }

      addHit(bx - btnR, by - btnR, btnR * 2, btnR * 2, () => {
        triggerBtnFlash(flashId);
        castSlotWithFeedback(slotIdx);
      }, null, { shape: 'circle', cx: bx, cy: by, r: btnR, combatCircle: true, pad: 8, flashId });
    }
  }

  // 独立交互按钮（位于技能弧线左侧，方便右手拇指一键触发机关/拾取/搜刮/撤离）
  const ch = G.channel && G.channel.kind !== 'potion' ? G.channel : null;
  const extracting = G.extracting > 0;
  const inter = (!ch && !extracting) ? findNearbyInteract() : null;

  if (ch) {
    const chCol = ch.kind === 'safe' ? '#ff7a48' : '#f2c85b';
    const chProg = clamp(ch.t / Math.max(0.1, ch.dur), 0, 1);
    let inSweet = false;
    if (Array.isArray(ch.sweetSpots)) {
      for (const s of ch.sweetSpots) {
        if (!s.used && Math.abs(chProg - s.pos) <= s.half) { inSweet = true; break; }
      }
    }
    drawRoundSocket(ctx, intCX, intCY, intR, {
      active: true,
      fillTop: inSweet ? '#4c3818' : '#332418',
      fillBot: '#120d0a',
      border: inSweet ? '#ffe26a' : chCol,
      flash: U._btnFlash.interact || 0,
    });
    drawRingProgress(ctx, intCX, intCY, intR + 2.5, chProg, chCol, {
      lineWidth: compact ? 3.2 : 3.6,
      glowTip: true,
    });
    if (Array.isArray(ch.sweetSpots)) {
      for (const s of ch.sweetSpots) {
        if (s.used) continue;
        const sa = -HPI + clamp(s.pos - s.half, 0, 1) * TAU;
        const ea = -HPI + clamp(s.pos + s.half, 0, 1) * TAU;
        ctx.save();
        ctx.strokeStyle = inSweet ? '#ffffff' : '#ffe26a';
        ctx.lineWidth = (compact ? 3.2 : 3.6) + (inSweet ? 2 : 1);
        ctx.beginPath();
        ctx.arc(intCX, intCY, intR + 2.5, sa, ea);
        ctx.stroke();
        ctx.restore();
      }
    }
    pxText(ctx, Math.max(0, ch.dur - ch.t).toFixed(1), intCX, intCY - 4, 1.0, '#fff0c8', 'center');
    textC(ctx, inSweet ? '点!' : (ch.kind === 'safe' ? '破解' : '搜刮'), intCX, intCY + intR - 9, 9.5, inSweet ? '#ffe26a' : chCol, 'center', '700');
    addHit(intCX - intR, intCY - intR, intR * 2, intR * 2, () => {
      triggerBtnFlash('interact');
      tryChannelSweetSpot();
    }, null, { shape: 'circle', cx: intCX, cy: intCY, r: intR, combatCircle: true, pad: 8, flashId: 'interact' });
  } else if (extracting) {
    const extProg = clamp(1 - G.extracting / currentExtractTime(), 0, 1);
    drawRoundSocket(ctx, intCX, intCY, intR, {
      active: true,
      fillTop: '#163024',
      fillBot: '#09140f',
      border: '#5cf0a0',
      flash: U._btnFlash.interact || 0,
    });
    drawRingProgress(ctx, intCX, intCY, intR + 2.5, extProg, '#5cf0a0', {
      lineWidth: compact ? 3.2 : 3.6,
      glowTip: true,
    });
    pxText(ctx, G.extracting.toFixed(1), intCX, intCY - 4, 1.0, '#d8ffea', 'center');
    textC(ctx, '撤离', intCX, intCY + intR - 9, 9.5, '#5cf0a0', 'center', '700');
    addHit(intCX - intR, intCY - intR, intR * 2, intR * 2, () => {
      triggerBtnFlash('interact');
    }, null, { shape: 'circle', cx: intCX, cy: intCY, r: intR, combatCircle: true, pad: 8, flashId: 'interact' });
  } else if (inter) {
    const enabled = !inter.disabled;
    const pulse = enabled ? (0.45 + 0.45 * Math.sin(G.t * 6)) : 0;
    if (enabled) {
      ctx.save();
      ctx.strokeStyle = inter.color || '#ffe28a';
      ctx.globalAlpha = 0.25 + 0.45 * pulse;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(intCX, intCY, intR + 3.5, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    drawRoundSocket(ctx, intCX, intCY, intR, {
      active: enabled || (U._btnFlash.interact || 0) > 0,
      fillTop: enabled ? '#2e2418' : '#1b171c',
      fillBot: '#0e0b10',
      border: enabled ? (inter.color || '#e5b85c') : '#5a4a36',
      flash: U._btnFlash.interact || 0,
    });
    drawPxIcon(ctx, inter.icon || 'hand', intCX, intCY - 3, compact ? 1.9 : 2.1, enabled ? 1 : 0.45);
    textC(ctx, inter.shortLabel || '交互', intCX, intCY + intR - 9, 9.5, enabled ? (inter.color || '#f4d182') : '#8f826c', 'center', '700');
    addHit(intCX - intR, intCY - intR, intR * 2, intR * 2, () => {
      triggerBtnFlash('interact');
      tryInteract();
    }, null, { shape: 'circle', cx: intCX, cy: intCY, r: intR, combatCircle: true, pad: 8, flashId: 'interact' });
  } else {
    drawRoundSocket(ctx, intCX, intCY, intR, {
      active: (U._btnFlash.interact || 0) > 0,
      border: '#4a3a26',
      flash: U._btnFlash.interact || 0,
    });
    drawPxIcon(ctx, 'hand', intCX, intCY - 3, compact ? 1.9 : 2.1, 0.35);
    textC(ctx, '交互', intCX, intCY + intR - 9, 9.5, '#7a6f5e', 'center', '700');
    addHit(intCX - intR, intCY - intR, intR * 2, intR * 2, () => {
      triggerBtnFlash('interact');
      if (!tryInteract()) {
        addFloater(h.x, h.y + 1.5, h.z, '附近无可交互目标', '#9a8f7a', 0.9);
      }
    }, null, { shape: 'circle', cx: intCX, cy: intCY, r: intR, combatCircle: true, pad: 8, flashId: 'interact' });
  }

  // V1.3 手机端保留潜行切换 + 火把 + 自动近战 + 副武器快捷切换（右Aligned 绝不遮挡血/耐力球）
  const autoW = compact ? 46 : 56;
  const stW = compact ? 46 : 56;
  const tcW = compact ? 42 : 48;
  const swW = compact ? 42 : 48;
  const rowGap = compact ? 4 : 6;
  const autoH = compact ? 20 : 22;
  const autoY = atkCY + atkR + (compact ? 8 : 9);
  const autoX = U.W - padR - 6 - autoW;
  drawGothicPanel(ctx, autoX, autoY, autoW, autoH, {
    border: U.autoAtk ? '#e0b052' : '#4a3a26',
    glow: U.autoAtk,
    noRivets: true,
  });
  textC(ctx, U.autoAtk ? '自动' : '手动', autoX + autoW * 0.5, autoY + autoH * 0.5, compact ? 9 : 10, U.autoAtk ? '#ffe08a' : '#8f826c', 'center', '700');
  addHit(autoX, autoY, autoW, autoH, () => {
    triggerBtnFlash('auto');
    U.autoAtk = !U.autoAtk;
    STORAGE.setBool(STORAGE_KEYS.autoAtk, U.autoAtk);
    banner(U.autoAtk ? '已开启近战自动攻击' : '已关闭自动攻击', 1.3, false);
  }, null, { flashId: 'auto', pad: 4 });

  // 潜行切换按钮（紧邻自动按钮左侧）
  const stX = autoX - stW - rowGap;
  drawGothicPanel(ctx, stX, autoY, stW, autoH, {
    border: U.stealthToggle ? '#7de0c8' : '#4a3a26',
    glow: U.stealthToggle,
    noRivets: true,
  });
  textC(ctx, U.stealthToggle ? '潜行:开' : '潜行', stX + stW * 0.5, autoY + autoH * 0.5, compact ? 9 : 10, U.stealthToggle ? '#8ff2dc' : '#8f826c', 'center', '700');
  addHit(stX, autoY, stW, autoH, () => {
    U.stealthToggle = !U.stealthToggle;
    banner(U.stealthToggle ? '进入潜行（视觉减半/无声）' : '退出潜行', 1.1, false);
  }, null, { pad: 4 });

  // 火把按钮（潜行按钮左侧）
  const tcX = stX - tcW - rowGap;
  drawGothicPanel(ctx, tcX, autoY, tcW, autoH, {
    border: (h.torchT || 0) > 0 ? '#ffb860' : '#4a3a26',
    glow: (h.torchT || 0) > 0,
    noRivets: true,
  });
  textC(ctx, (h.torchT || 0) > 0 ? ('火' + Math.ceil(h.torchT) + 's') : '火把', tcX + tcW * 0.5, autoY + autoH * 0.5, compact ? 9 : 10, '#ffb860', 'center', '700');
  addHit(tcX, autoY, tcW, autoH, () => { useTorch(); }, null, { pad: 4 });

  // 切副武器按钮（火把按钮左侧）
  const swX = tcX - swW - rowGap;
  const hasAlt = !!(h.equip && h.equip.weapon2);
  drawGothicPanel(ctx, swX, autoY, swW, autoH, {
    border: hasAlt ? '#a6c8ff' : '#3a2d20',
    noRivets: true,
  });
  textC(ctx, '切武', swX + swW * 0.5, autoY + autoH * 0.5, compact ? 9 : 10, hasAlt ? '#b8d8ff' : '#6e6050', 'center', '700');
  addHit(swX, autoY, swW, autoH, () => { swapWeaponSlot(); }, null, { pad: 4, flashId: 'swap' });
}
