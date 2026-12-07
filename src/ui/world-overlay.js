import { clamp } from '../core/util.js';
import { RARITY, SLOT_NAME, SHRINE_TYPES, DATA_SOURCES } from '../data/items.js';
import { CONTAINERS, CAMP_STATIONS } from '../data/camp.js';
import { nearestChestGuard } from '../gameplay/containers.js';
import { hasRiftKey } from '../gameplay/raid.js';
import { G } from '../gameplay/state.js';
import { fogExpAt } from '../gameplay/fog.js';
import { getHeroChargeProgress, getChargePalette } from '../gameplay/hero.js';
import { pickupGroundLoot, itemDisplayName, itemSummary, isGearSlot, itemBaseSize, itemValuePerCell } from '../gameplay/inventory.js';
import { U, hexCss, proj } from './context.js';
import {
  addHit, hitContains, isHover, isAsciiOnly, textC, pxText, drawPxIcon, drawGothicPanel, drawWorldTag,
} from './primitives.js';

export function drawWorldOverlays(ctx) {
  if (G.phase === 'crumble' || G.phase === 'rise') {
    const bio = G.B && G.B.bio ? G.B.bio.name : '灰烬岛';
    const camp = !!(G.B && G.B.kind === 'camp');
    drawGothicPanel(ctx, U.W * 0.5 - 160, U.H * 0.5 - 32, 320, 64, { border: '#a87d36' });
    textC(ctx, camp ? '灰烬营地' : '第 ' + (G.level + 1) + ' 层 · ' + bio, U.W * 0.5, U.H * 0.5 - 6, 17, '#f5d284', 'center', '700');
    textC(ctx, camp ? '回到火光旁边...' : '重铸地脉与迷雾之中...', U.W * 0.5, U.H * 0.5 + 16, 12, '#aa9b82', 'center');
    return;
  }
  if (G.phase !== 'play') return;

  if (G.forge && fogExpAt(G.forge.x, G.forge.z) > 0.14) {
    const p = proj(G.forge.x, G.forge.y + 1.45, G.forge.z);
    if (p && p.on) {
      drawWorldTag(ctx, p.x, p.y, '灰烬铁砧 [E]', '#ffae47', 'rgba(20,14,10,0.82)');
    }
  }

  // 基地里的功能点：仓库、悬赏板、升级台
  for (const s of G.stations) {
    if (!s || !s.alive || fogExpAt(s.x, s.z) <= 0.14) continue;
    const p = proj(s.x, s.y + 2.2, s.z);
    if (!p || !p.on) continue;
    const def = CAMP_STATIONS[s.kind];
    drawWorldTag(ctx, p.x, p.y, def.name + ' [E]', def.color, 'rgba(10,14,22,0.85)');
  }

  if (G.shrines) {
    for (const s of G.shrines) {
      if (s.used || fogExpAt(s.x, s.z) <= 0.14) continue;
      const p = proj(s.x, s.y + 1.55, s.z);
      if (p && p.on) {
        const st = (SHRINE_TYPES && SHRINE_TYPES[s.kind]) || {};
        const sc = st.hex !== undefined ? hexCss(st.hex) : '#72dcff';
        drawWorldTag(ctx, p.x, p.y, st.name || '远古祭坛', sc, 'rgba(10,16,24,0.85)');
      }
    }
  }

  const inRaid = G.scene === 'raid';
  if (G.portal) {
    const p = proj(G.portal.x, G.portal.y + 1.9, G.portal.z);
    if (p && p.on) {
      const label = inRaid ? (G.portal.deep ? '裂隙之门 · 撤离 / 深入 [E]' : '裂隙之门 · 撤离 [E]') : '出发门 · 进入裂隙 [E]';
      drawWorldTag(ctx, p.x, p.y, label, G.portal.deep ? '#8ff2dc' : '#6ee7ff', 'rgba(10,20,28,0.88)');
    }
  }
  if (inRaid) {
    for (const e of G.exits) {
      if (!e || fogExpAt(e.x, e.z) <= 0.14) continue;
      const p = proj(e.x, e.y + 1.9, e.z);
      if (!p || !p.on) continue;
      const tag = e.kind === 'boss' ? '首领裂隙 · 撤离 / 深入 [E]' : (G.extracting > 0 ? '撤离中' : (hasRiftKey(G.hero) ? '野外裂隙 · 撤离 [E]' : '野外裂隙 · 需要裂隙钥匙 [E]'));
      drawWorldTag(ctx, p.x, p.y, tag, '#8ff2c0', 'rgba(8,22,18,0.88)');
    }
    const hero = G.hero;
    if (hero) {
      for (const c of G.containers) {
        if (c.opened || Math.hypot(c.x - hero.x, c.z - hero.z) > 9) continue;
        const p = proj(c.x, c.y + 0.9, c.z);
        if (!p || !p.on) continue;
        const def = CONTAINERS[c.kind] || CONTAINERS.crate;
        const guard = (c.kind === 'relic' || c.kind === 'safe') ? nearestChestGuard(c, 14) : null;
        const gTxt = guard ? ((guard.def && guard.def.boss) ? ' · 首领看守' : ' · 精英看守') : '';
        drawWorldTag(ctx, p.x, p.y, (c.customName || def.name) + gTxt + ' [E]', c.kind === 'safe' ? '#ff7a48' : '#e6c07a', 'rgba(18,14,10,0.85)');
      }
      if (G.B && G.B.deepBorder && G.B.deepBorder.gates) {
        const z0 = G.B.deepBorder.z;
        for (const gate of G.B.deepBorder.gates) {
          if (Math.hypot(hero.x - gate.x, hero.z - z0) > 14) continue;
          const gy = G.B.heightAt ? G.B.heightAt(gate.x, z0) : hero.y;
          const p = proj(gate.x, gy + 2.8, z0);
          if (!p || !p.on) continue;
          drawWorldTag(ctx, p.x, p.y, (gate.name || '深区入口') + ' · 建议点火把', '#f2b866', 'rgba(18,12,10,0.82)');
        }
      }
      for (const cp of (G.corpses || [])) {
        if (!cp || cp.looted || Math.hypot(cp.x - hero.x, cp.z - hero.z) > 9) continue;
        const p = proj(cp.x, cp.y + 0.85, cp.z);
        if (!p || !p.on) continue;
        drawWorldTag(ctx, p.x, p.y, '搜刮 ' + cp.name + ' [E]', '#f0cf88', 'rgba(18,14,10,0.85)');
      }
      // 通用读条进度条（开箱、搜尸、喝药、破解保险箱）
      if (G.channel) {
        const ch = G.channel;
        const hp = proj(hero.x, hero.y + 2.0, hero.z);
        if (hp && hp.on) {
          const bw = 120, bh = 8, rx = hp.x - bw * 0.5, ry = hp.y - 16;
          const u = clamp(ch.t / Math.max(0.1, ch.dur), 0, 1);
          ctx.fillStyle = 'rgba(8,6,10,0.88)';
          ctx.fillRect(rx - 1, ry - 1, bw + 2, bh + 2);
          ctx.fillStyle = ch.kind === 'safe' ? '#ff7a48' : (ch.kind === 'potion' ? '#7ef28e' : '#f2c85b');
          ctx.fillRect(rx, ry, bw * u, bh);
          textC(ctx, ch.label + ' ' + Math.max(0, ch.dur - ch.t).toFixed(1) + 's', hp.x, ry - 8, 10.5, '#f5e2b8', 'center', '700');
        }
      }
    }
  }

  // 普攻蓄力条（营地与裂隙通用）
  if (G.hero && !G.hero.dead && G.hero.charging && !G.channel) {
    const hero = G.hero;
    const hp = proj(hero.x, hero.y + 1.85, hero.z);
    if (hp && hp.on) {
      const prog = getHeroChargeProgress(hero);
      const pal = getChargePalette(hero);
      const wStyle = (hero.stats && hero.stats.weaponStyle) || 'melee';
      const lowStam = wStyle === 'melee' && (hero.stamina || 0) < 35;
      const col = lowStam ? '#ff7a6a' : (hero.chargeReady ? pal.readyCss : pal.css);
      const bw = 62, bh = 6, rx = hp.x - bw * 0.5, ry = hp.y - 14;
      ctx.save();
      ctx.fillStyle = 'rgba(8,6,10,0.88)';
      ctx.fillRect(rx - 1, ry - 1, bw + 2, bh + 2);
      ctx.fillStyle = col;
      ctx.fillRect(rx, ry, bw * prog, bh);
      ctx.strokeStyle = hero.chargeReady ? pal.readyCss : '#6e522b';
      ctx.lineWidth = 1;
      ctx.strokeRect(rx - 0.5, ry - 0.5, bw + 1, bh + 1);
      if (hero.chargeReady) {
        ctx.globalAlpha = 0.55 + 0.35 * Math.sin(G.t * 14);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rx - 2, ry - 2, bw + 4, bh + 4);
        ctx.globalAlpha = 1;
        textC(ctx, wStyle === 'ranged' ? '满弦' : '重击', hp.x, ry - 8, 10, col, 'center', '700');
      }
      ctx.restore();
    }
  }

  if (G.loot) {
    for (let i = 0; i < G.loot.length; i++) {
      const d = G.loot[i];
      if (fogExpAt(d.x, d.z) <= 0.14) continue;
      const distHero = G.hero ? Math.hypot(G.hero.x - d.x, G.hero.z - d.z) : 99;
      if (!d.item && distHero > 7) continue;
      const p = proj(d.x, (d.y || 0.3) + 0.62, d.z);
      if (!p || !p.on) continue;

      const txt = d.item ? itemDisplayName(d.item) : (d.gold + ' 金');
      const col = d.item && RARITY[d.item.rarity] ? RARITY[d.item.rarity].color : '#f2c95e';
      const tw = Math.max(54, txt.length * 10 + 18);
      const rx = p.x - tw * 0.5, ry = p.y - 10;
      const hov = isHover(rx, ry, tw, 20);
      drawWorldTag(ctx, p.x, p.y, txt, col, hov ? 'rgba(42,30,18,0.92)' : 'rgba(12,10,15,0.85)', hov);
      addHit(rx, ry, tw, 20, () => {
        pickupGroundLoot(i);
      });
    }
  }

  if (G.hbars) {
    for (const hb of G.hbars) {
      if (!hb || hb.boss) continue;
      const p = proj(hb.x, hb.y, hb.z);
      if (!p || !p.on) continue;
      const w = hb.elite ? 46 : 32;
      const r = clamp(hb.f, 0, 1);
      // 感知标记：警觉黄/橙问号、战斗红叹号
      if (hb.aiState === 'alert') {
        const qCol = (hb.alert || 0) >= 50 ? '#ff9638' : '#ffe052';
        textC(ctx, '?', p.x, p.y - (hb.name ? 22 : 12), 14, qCol, 'center', '700');
      } else if (hb.aiState === 'combat') {
        textC(ctx, '!', p.x, p.y - (hb.name ? 22 : 12), 14, '#ff4d42', 'center', '700');
      }
      if (hb.name) {
        textC(ctx, hb.name, p.x, p.y - 9, 10.5, hb.elite ? '#ffd666' : '#e0cfb0', 'center', '700');
      }
      ctx.fillStyle = 'rgba(8,6,10,0.86)';
      ctx.fillRect(p.x - w * 0.5 - 1, p.y - 1, w + 2, 6);
      ctx.fillStyle = hb.elite ? '#f5b038' : '#cf2e33';
      ctx.fillRect(p.x - w * 0.5, p.y, w * r, 4);
    }
  }

  if (G.floaters) {
    for (const f of G.floaters) {
      const p = proj(f.x, f.y, f.z);
      if (!p || !p.on) continue;
      const alpha = clamp(1 - f.t / Math.max(0.2, f.dur || 0.95), 0, 1);
      const big = (f.scale || 1) >= 1.15;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (isAsciiOnly(f.text || '')) {
        pxText(ctx, f.text, p.x, p.y - f.t * 8, big ? 1.55 : 1.15, f.color || '#fff', 'center');
      } else {
        textC(ctx, f.text, p.x, p.y - f.t * 8, big ? 15 : 12, f.color || '#fff', 'center', big ? '700' : '600');
      }
      ctx.restore();
    }
  }
}

export function drawHoverTooltip(ctx) {
  // 右键菜单开着或拖拽移动格子时不画悬停提示，避免遮挡目标格
  if (!U.inside || U._isTouch || U.itemMenu || (U.invMove && (U.invMove.dragging || U.invMove.tapMode))) return;
  let tip = null;
  for (let i = U._hits.length - 1; i >= 0; i--) {
    const h = U._hits[i];
    if (h.tip && hitContains(h, U.mx, U.my)) {
      tip = h.tip;
      break;
    }
  }
  if (!tip) return;

  const tw = 248;
  let lines = [];
  let titleCol = '#f4d182';
  let title = tip.title || '';

  if (tip.item) {
    const it = tip.item;
    const rc = RARITY[it.rarity] ? RARITY[it.rarity].color : '#ddd';
    const [ibw, ibh] = itemBaseSize(it);
    title = itemDisplayName(it);
    titleCol = rc;
    const srcTag = it.source && DATA_SOURCES[it.source] ? (' · ' + DATA_SOURCES[it.source]) : '';
    const sizeInfo = ' · ' + ibw + '×' + ibh + '格' + (!isGearSlot(it.slot) ? (' · ' + itemValuePerCell(it) + '金/格') : '') + srcTag;
    lines.push((SLOT_NAME[it.slot] || it.slot) + ' · ' + (RARITY[it.rarity] ? RARITY[it.rarity].name : '普通') + sizeInfo);
    lines.push(itemSummary(it));
    if (it.legendaryDesc) lines.push('★ ' + it.legendaryDesc);
    else if (it.setId) {
      const cnt = (G.hero && G.hero.stats && G.hero.stats.setCounts && G.hero.stats.setCounts[it.setId]) || 0;
      lines.push('套装(' + cnt + '/5) 2件:' + (it.setDesc2 || ''));
    }
    if (tip.eqSlot && G.hero && G.hero.equip && G.hero.equip[tip.eqSlot]) {
      const eq = G.hero.equip[tip.eqSlot];
      lines.push('--- 当前穿戴 ---');
      lines.push(itemDisplayName(eq) + ': ' + itemSummary(eq));
    }
    if (tip.bagIdx !== undefined) lines.push('左键查看详情 · 右键操作菜单');
  } else if (tip.body) {
    lines = String(tip.body).split('\n');
  }

  const th = 42 + lines.length * 18;
  let tx = U.mx + 14;
  let ty = U.my - th - 10;
  if (tx + tw > U.W - 10) tx = U.mx - tw - 14;
  if (ty < 10) ty = U.my + 18;
  if (ty + th > U.H - 10) ty = U.H - th - 10;

  drawGothicPanel(ctx, tx, ty, tw, th, { border: titleCol, noRivets: true });
  textC(ctx, title, tx + 12, ty + 16, 13, titleCol, 'left', '700');
  for (let i = 0; i < lines.length; i++) {
    textC(ctx, lines[i], tx + 12, ty + 36 + i * 18, 11.5, '#cfc3ab', 'left');
  }
}

export function drawBannerAndCoins(ctx) {
  if (U._coins.length) {
    for (const c of U._coins) {
      drawPxIcon(ctx, 'coin', c.x, c.y, 1.4);
    }
  }
  if (U._banner) {
    const b = U._banner;
    const a = b.t < 0.25 ? b.t / 0.25 : (b.t > b.dur - 0.5 ? clamp((b.dur - b.t) / 0.5, 0, 1) : 1);
    ctx.save();
    ctx.globalAlpha = a;
    const bw = 340, bh = b.sub ? 58 : 42;
    const bx = U.W * 0.5 - bw * 0.5, by = 78;
    drawGothicPanel(ctx, bx, by, bw, bh, { border: b.accent || '#d6ab56', glow: true });
    textC(ctx, b.title, U.W * 0.5, by + (b.sub ? 20 : 21), 16, b.accent || '#f5d284', 'center', '700');
    if (b.sub) textC(ctx, b.sub, U.W * 0.5, by + 40, 12, '#ded2ba', 'center');
    ctx.restore();
  }
}
