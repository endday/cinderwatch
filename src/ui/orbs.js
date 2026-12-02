import { TAU, clamp } from '../core/util.js';
import { G } from '../gameplay/state.js';
import { BAYER4, U } from './context.js';
import { pxText } from './primitives.js';

const ORB_N = 36;
const _orbCache = { hp: null, mp: null };

function ensureOrbState(kind) {
  if (!_orbCache[kind]) {
    const cv = document.createElement('canvas');
    cv.width = ORB_N;
    cv.height = ORB_N;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(ORB_N, ORB_N);
    _orbCache[kind] = { cv, ctx, img, tBucket: -1, pctQ: -1, flash: null };
    U[kind === 'hp' ? '_hpOrb' : '_mpOrb'] = cv;
  }
  return _orbCache[kind];
}

function setPx(data, off, r, g, b, hi) {
  if (hi) {
    data[off] = (r * 0.58 + 255 * 0.42) | 0;
    data[off + 1] = (g * 0.58 + 245 * 0.42) | 0;
    data[off + 2] = (b * 0.58 + 232 * 0.42) | 0;
  } else {
    data[off] = r;
    data[off + 1] = g;
    data[off + 2] = b;
  }
  data[off + 3] = 255;
}

export function paintPixelOrb(kind, pct, t, flash) {
  const st = ensureOrbState(kind);
  const p = clamp(pct, 0, 1);
  const tBucket = Math.floor(t * 30);
  const pctQ = Math.round(p * 180);
  const fl = !!flash;

  if (st.tBucket === tBucket && st.pctQ === pctQ && st.flash === fl) {
    return st.cv;
  }
  st.tBucket = tBucket;
  st.pctQ = pctQ;
  st.flash = fl;

  const data = st.img.data;
  data.fill(0);

  const cx = 17.5, cy = 17.5, R_OUT = 17.0, R_IN = 14.2;
  const qt = tBucket / 30;
  const b1y = Math.floor(cy + R_IN - ((qt * 14) % (R_IN * 1.6)));
  const b2y = Math.floor(cy + R_IN - ((qt * 11 + 9) % (R_IN * 1.5)));
  const hasWave = p > 0.01 && p < 0.99;

  for (let y = 0; y < ORB_N; y++) {
    const dy = y - cy;
    const dy2 = dy * dy;
    const bRow = BAYER4[y & 3];
    for (let x = 0; x < ORB_N; x++) {
      const dx = x - cx;
      const d = Math.hypot(dx, dy);
      if (d > R_OUT) continue;

      const off = (y * ORB_N + x) * 4;
      const specDist = Math.hypot(x - 11.5, y - 10.5);
      const isRimHighlight = d > R_IN - 1.3 && dx + dy < -6;
      const hi = (specDist < 2.2 && ((x + y) & 1) === 0) || isRimHighlight;

      if (d > R_IN) {
        const ang = Math.atan2(dy, dx);
        const notch = Math.abs(Math.sin(ang * 4)) > 0.92;
        if (d > R_OUT - 1.2) {
          setPx(data, off, 7, 5, 9, hi);
        } else if (notch || (d > R_IN + 1.1 && d < R_OUT - 1.3)) {
          if (fl) setPx(data, off, 123, 184, 255, hi);
          else if (dx + dy < 0) setPx(data, off, 168, 125, 57, hi);
          else setPx(data, off, 74, 54, 30, hi);
        } else {
          setPx(data, off, 36, 28, 36, hi);
        }
        continue;
      }

      const wave = hasWave
        ? (Math.sin(x * 0.36 + qt * 4.4) * 0.85 + Math.cos(x * 0.21 - qt * 2.9) * 0.45)
        : 0;
      const topY = (cy + R_IN) - p * (R_IN * 2) + wave;
      const bayer = bRow[x & 3] / 16;

      if (y >= topY) {
        const nz = clamp(1 - (dx * dx + dy2) / (R_IN * R_IN), 0, 1);
        const light = clamp(nz * 0.65 - (dx + dy) / (R_IN * 2.6) + 0.35, 0, 1);
        const crest = y - topY < 1.3;
        const level = light + (bayer - 0.5) * 0.22;
        const bubble = (x === 14 && y === b1y && y > topY + 2) || (x === 21 && y === b2y && y > topY + 2);

        if (kind === 'hp') {
          if (bubble) setPx(data, off, 255, 166, 158, hi);
          else if (crest) setPx(data, off, 255, 114, 107, hi);
          else if (level > 0.72) setPx(data, off, 224, 41, 47, hi);
          else if (level > 0.45) setPx(data, off, 168, 19, 29, hi);
          else if (level > 0.22) setPx(data, off, 109, 10, 18, hi);
          else setPx(data, off, 59, 4, 8, hi);
        } else {
          if (bubble) setPx(data, off, 174, 226, 255, hi);
          else if (fl) setPx(data, off, 156, 224, 255, hi);
          else if (crest) setPx(data, off, 111, 196, 255, hi);
          else if (level > 0.72) setPx(data, off, 41, 121, 239, hi);
          else if (level > 0.45) setPx(data, off, 20, 76, 180, hi);
          else if (level > 0.22) setPx(data, off, 12, 42, 112, hi);
          else setPx(data, off, 7, 20, 59, hi);
        }
      } else {
        if (bayer > 0.5) setPx(data, off, 20, 16, 26, hi);
        else setPx(data, off, 14, 11, 19, hi);
      }
    }
  }

  st.ctx.putImageData(st.img, 0, 0);
  return st.cv;
}

export function drawPixelOrb(ctx, kind, cx, cy, dia, curVal, maxVal, visPct, flash) {
  const spr = paintPixelOrb(kind, visPct, G.t, flash);
  const x = Math.round(cx - dia * 0.5);
  const y = Math.round(cy - dia * 0.5);
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.68)';
  ctx.beginPath();
  ctx.arc(cx, cy + 2, dia * 0.5 + 2, 0, TAU);
  ctx.fill();

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(spr, x, y, dia, dia);
  ctx.imageSmoothingEnabled = true;

  ctx.fillStyle = flash ? '#77c7ff' : '#9c7333';
  ctx.fillRect(cx - 4, y - 1, 8, 4);
  ctx.fillRect(cx - 4, y + dia - 3, 8, 4);
  ctx.fillRect(x - 1, cy - 4, 4, 8);
  ctx.fillRect(x + dia - 3, cy - 4, 4, 8);

  const smallOrb = dia <= 60;
  const txt = Math.ceil(curVal) + '/' + Math.ceil(maxVal);
  pxText(ctx, txt, cx, cy - (smallOrb ? 3 : 4), smallOrb ? 1.0 : 1.25, '#f7ebd2', 'center');
  const sub = kind === 'hp' ? 'LIFE' : 'MANA';
  pxText(ctx, sub, cx, cy + (smallOrb ? 7 : 9), smallOrb ? 0.85 : 1, kind === 'hp' ? '#f29e98' : '#97cbff', 'center');
  ctx.restore();
}
