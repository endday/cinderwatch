import { TAU, clamp } from '../core/util.js';
import { U, FONT_ZH } from './context.js';
import { PX } from './pixelfont.js';

export function addHit(x, y, w, h, fn, tip, opts) {
  U._hits.push({ x, y, w, h, fn, tip: tip || null, opts: opts || null });
}

export function hitContains(h, gx, gy, touchPad) {
  if (h.opts && h.opts.shape === 'circle') {
    const pad = touchPad ? (h.opts.pad !== undefined ? h.opts.pad : 6) : 2;
    return Math.hypot(gx - h.opts.cx, gy - h.opts.cy) <= h.opts.r + pad;
  }
  const rp = touchPad && h.opts && h.opts.pad ? h.opts.pad : 0;
  return gx >= h.x - rp && gx <= h.x + h.w + rp && gy >= h.y - rp && gy <= h.y + h.h + rp;
}

export function findHitAt(gx, gy, isTouch, btn) {
  let bestCombat = null, bestCombatDist = 1e9;
  for (let i = U._hits.length - 1; i >= 0; i--) {
    const h = U._hits[i];
    if (btn !== undefined && btn !== 0 && h.opts && h.opts.leftOnly) continue;
    if (h.opts && h.opts.combatCircle) {
      const pad = isTouch ? (h.opts.pad !== undefined ? h.opts.pad : 8) : 2;
      const d = Math.hypot(gx - h.opts.cx, gy - h.opts.cy);
      if (d <= h.opts.r + pad && d < bestCombatDist) {
        bestCombatDist = d;
        bestCombat = h;
      }
    } else if (hitContains(h, gx, gy, isTouch)) {
      return bestCombat || h;
    }
  }
  return bestCombat;
}

export function isHover(x, y, w, h) {
  return U.inside && U.mx >= x && U.mx <= x + w && U.my >= y && U.my <= y + h;
}

export function isAsciiOnly(str) {
  for (let i = 0; i < str.length; i++) {
    if (str.charCodeAt(i) > 126) return false;
  }
  return true;
}

export function textC(ctx, str, x, y, size, color, align, weight) {
  const s = String(str == null ? '' : str);
  if (!s) return;
  ctx.save();
  ctx.font = (weight || '600') + ' ' + size + 'px ' + FONT_ZH;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#050407';
  ctx.fillText(s, Math.round(x) + 1, Math.round(y) + 1);
  ctx.fillStyle = color || '#e3d5ba';
  ctx.fillText(s, Math.round(x), Math.round(y));
  ctx.restore();
}

export function pxText(ctx, str, x, y, s, color, align) {
  const txt = String(str == null ? '' : str);
  if (!txt) return;
  if (isAsciiOnly(txt) && PX) {
    PX.text(ctx, txt, Math.round(x), Math.round(y), s || 1, color || '#e3d5ba', {
      align: align || 'left',
      outline: '#060508',
    });
  } else {
    textC(ctx, txt, x, y + (s || 1) * 3.5, (s || 1) * 9, color, align);
  }
}

export function drawPxIcon(ctx, name, cx, cy, s, alpha) {
  if (!name || !PX || !PX.icons || PX.icons.indexOf(name) < 0) return;
  const sz = PX.iconSize ? PX.iconSize(name) : [12, 12];
  const sc = Math.max(1, Math.round(s || 1));
  const x = Math.round(cx - (sz[0] || 12) * sc * 0.5);
  const y = Math.round(cy - (sz[1] || 12) * sc * 0.5);
  PX.icon(ctx, name, x, y, sc, alpha === undefined ? 1 : alpha);
}

export function drawGothicPanel(ctx, x, y, w, h, opts) {
  const o = opts || {};
  const px = Math.round(x), py = Math.round(y), pw = Math.round(w), ph = Math.round(h);
  ctx.save();
  const bg = ctx.createLinearGradient(px, py, px, py + ph);
  bg.addColorStop(0, o.topBg || 'rgba(22, 18, 25, 0.95)');
  bg.addColorStop(1, o.botBg || 'rgba(10, 9, 13, 0.96)');
  ctx.fillStyle = bg;
  ctx.fillRect(px, py, pw, ph);

  ctx.strokeStyle = '#050406';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, pw, ph);

  ctx.strokeStyle = o.border || (o.glow ? '#c7933e' : '#6e522b');
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px + 1.5, py + 1.5, pw - 3, ph - 3);

  ctx.strokeStyle = 'rgba(255,220,150,0.08)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 3, py + 3, pw - 6, ph - 6);

  const cs = o.cornerSize || 6;
  const cc = o.corner || '#b8893c';
  ctx.fillStyle = cc;
  ctx.fillRect(px, py, cs, 2); ctx.fillRect(px, py, 2, cs);
  ctx.fillRect(px + pw - cs, py, cs, 2); ctx.fillRect(px + pw - 2, py, 2, cs);
  ctx.fillRect(px, py + ph - 2, cs, 2); ctx.fillRect(px, py + ph - cs, 2, cs);
  ctx.fillRect(px + pw - cs, py + ph - 2, cs, 2); ctx.fillRect(px + pw - 2, py + ph - cs, 2, cs);

  if (!o.noRivets && pw >= 44 && ph >= 44) {
    ctx.fillStyle = '#deb260';
    ctx.fillRect(px + 3, py + 3, 2, 2);
    ctx.fillRect(px + pw - 5, py + 3, 2, 2);
    ctx.fillRect(px + 3, py + ph - 5, 2, 2);
    ctx.fillRect(px + pw - 5, py + ph - 5, 2, 2);
  }
  ctx.restore();
}

export function drawSocketFrame(ctx, x, y, s, opts) {
  const o = opts || {};
  const rx = Math.round(x), ry = Math.round(y), rs = Math.round(s);
  ctx.save();
  ctx.fillStyle = o.bg || '#110e15';
  ctx.fillRect(rx, ry, rs, rs);
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(rx + 2, ry + 2, rs - 4, 2);
  ctx.fillRect(rx + 2, ry + 2, 2, rs - 4);

  ctx.strokeStyle = o.border || (o.active ? '#e5b85c' : '#5e4726');
  ctx.lineWidth = o.active ? 2 : 1.5;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rs - 1, rs - 1);

  ctx.fillStyle = o.active ? '#f6d687' : '#8c6934';
  ctx.fillRect(rx, ry, 3, 3);
  ctx.fillRect(rx + rs - 3, ry, 3, 3);
  ctx.fillRect(rx, ry + rs - 3, 3, 3);
  ctx.fillRect(rx + rs - 3, ry + rs - 3, 3, 3);
  ctx.restore();
}

export function drawRectSocket(ctx, x, y, w, h, opts) {
  const o = opts || {};
  const rx = Math.round(x), ry = Math.round(y), rw = Math.round(w), rh = Math.round(h);
  ctx.save();
  ctx.fillStyle = o.bg || '#110e15';
  ctx.fillRect(rx, ry, rw, rh);
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(rx + 2, ry + 2, Math.max(0, rw - 4), 2);
  ctx.fillRect(rx + 2, ry + 2, 2, Math.max(0, rh - 4));

  ctx.strokeStyle = o.border || (o.active ? '#e5b85c' : '#5e4726');
  ctx.lineWidth = o.active ? 2 : 1.5;
  ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1));

  ctx.fillStyle = o.active ? '#f6d687' : '#8c6934';
  ctx.fillRect(rx, ry, 3, 3);
  ctx.fillRect(rx + rw - 3, ry, 3, 3);
  ctx.fillRect(rx, ry + rh - 3, 3, 3);
  ctx.fillRect(rx + rw - 3, ry + rh - 3, 3, 3);
  ctx.restore();
}

export function drawFittedLines(ctx, str, cx, cy, maxW, maxLines, fontSize, color, weight = '700', lineH = fontSize + 2) {
  const s = String(str == null ? '' : str);
  if (!s) return;
  ctx.save();
  ctx.font = weight + ' ' + fontSize + 'px ' + FONT_ZH;
  const lines = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const test = cur + ch;
    if (ctx.measureText(test).width > maxW && cur.length > 0) {
      if (lines.length + 1 >= maxLines) {
        let trimmed = cur;
        while (trimmed.length > 1 && ctx.measureText(trimmed + '…').width > maxW) {
          trimmed = trimmed.slice(0, -1);
        }
        lines.push(trimmed + '…');
        cur = '';
        break;
      }
      lines.push(cur);
      cur = ch;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  const startY = cy - ((lines.length - 1) * lineH) * 0.5;
  for (let i = 0; i < lines.length; i++) {
    textC(ctx, lines[i], cx, startY + i * lineH, fontSize, color, 'center', weight);
  }
  ctx.restore();
}

export function drawRoundSocket(ctx, cx, cy, r, opts) {
  const o = opts || {};
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  ctx.beginPath();
  ctx.arc(cx, cy + 2, r + 2, 0, TAU);
  ctx.fill();

  const g = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.1, cx, cy, r);
  g.addColorStop(0, o.fillTop || '#211b27');
  g.addColorStop(1, o.fillBot || '#0c0a10');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();

  if (o.cdFrac > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, r - 2), 0, TAU);
    ctx.clip();
    const ch = (r - 2) * 2 * clamp(o.cdFrac, 0, 1);
    ctx.fillStyle = 'rgba(6, 5, 10, 0.78)';
    ctx.fillRect(cx - r, cy + (r - 2) - ch, r * 2, ch + 2);
    ctx.restore();
  }

  ctx.strokeStyle = '#050406';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.stroke();

  ctx.strokeStyle = o.active ? '#ffd670' : (o.border || '#8a6933');
  ctx.lineWidth = o.active ? 2.2 : 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1.5, 0, TAU);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 225, 160, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2, r - 3.5), 0, TAU);
  ctx.stroke();

  if (o.flash > 0.02) {
    ctx.strokeStyle = 'rgba(255, 224, 130, ' + clamp(o.flash * 0.75, 0, 0.85).toFixed(3) + ')';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 2.5, 0, TAU);
    ctx.stroke();
  }

  const rvCol = o.active ? '#ffe18c' : '#a88142';
  ctx.fillStyle = rvCol;
  const rvD = r - 1.5;
  ctx.fillRect(Math.round(cx - 1), Math.round(cy - rvD - 1), 2, 2);
  ctx.fillRect(Math.round(cx - 1), Math.round(cy + rvD - 1), 2, 2);
  ctx.fillRect(Math.round(cx - rvD - 1), Math.round(cy - 1), 2, 2);
  ctx.fillRect(Math.round(cx + rvD - 1), Math.round(cy - 1), 2, 2);
  ctx.restore();
}

export function drawWorldTag(ctx, cx, cy, label, borderCol, bgCol, bright) {
  const w = Math.max(52, label.length * 10.2 + 18);
  const x = Math.round(cx - w * 0.5), y = Math.round(cy - 10);
  ctx.save();
  ctx.fillStyle = bgCol || 'rgba(12,10,15,0.86)';
  ctx.fillRect(x, y, w, 19);
  ctx.strokeStyle = bright ? '#ffe688' : (borderCol || '#9e7c44');
  ctx.lineWidth = bright ? 1.4 : 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 18);
  textC(ctx, label, cx, cy, 11, borderCol || '#f0dec0', 'center', '600');
  ctx.restore();
}

export function drawWrappedText(ctx, str, x, y, maxW, lineH, fontSize, color) {
  if (!str) return;
  const paragraphs = String(str).split('\n');
  let cy = y;
  ctx.save();
  ctx.font = '500 ' + fontSize + 'px ' + FONT_ZH;
  for (const para of paragraphs) {
    let line = '';
    for (let i = 0; i < para.length; i++) {
      const test = line + para[i];
      if (ctx.measureText(test).width > maxW && line.length > 0) {
        textC(ctx, line, x, cy, fontSize, color, 'left', '500');
        line = para[i];
        cy += lineH;
      } else {
        line = test;
      }
    }
    if (line) {
      textC(ctx, line, x, cy, fontSize, color, 'left', '500');
      cy += lineH;
    }
  }
  ctx.restore();
}
