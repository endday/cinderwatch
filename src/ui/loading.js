import { clamp, PI, TAU } from '../core/util.js';
import { G, createLoadingState, showLoading, hideLoading } from '../gameplay/state.js';
import { U } from './context.js';
import { textC } from './primitives.js';

export { createLoadingState, showLoading, hideLoading };

const SPARK_SPECS = [
  { x0: -5.5, phase: 0.04, speed: 0.56, drift: 4.4, freq: 3.1, size: 1.9, height: 34, col: '#ffe394' },
  { x0: 4.5,  phase: 0.21, speed: 0.64, drift: 3.8, freq: 3.6, size: 1.7, height: 38, col: '#ff9c3b' },
  { x0: -2.0, phase: 0.38, speed: 0.49, drift: 3.2, freq: 2.7, size: 2.0, height: 42, col: '#ffe394' },
  { x0: 7.0,  phase: 0.52, speed: 0.58, drift: 5.0, freq: 3.4, size: 1.6, height: 32, col: 'accent' },
  { x0: 1.0,  phase: 0.67, speed: 0.72, drift: 3.5, freq: 4.1, size: 1.5, height: 36, col: '#ff9c3b' },
  { x0: -7.5, phase: 0.81, speed: 0.53, drift: 4.8, freq: 2.9, size: 1.7, height: 35, col: 'accent' },
  { x0: 2.5,  phase: 0.93, speed: 0.61, drift: 2.9, freq: 3.8, size: 1.8, height: 40, col: '#ffe394' },
];

/**
 * 绘制篝火高塔动画（坐标原点位于塔基中心，向上的火盆位于 y = -72）。
 * 可复用于开屏加载、切图加载与任何通用加载遮罩。
 */
export function drawBonfireTower(ctx, cx, baseY, opts = {}) {
  const t = opts.t || 0;
  const sc = opts.scale !== undefined ? +opts.scale : 1;
  const accent = opts.accent || '#e8b04a';
  const intensity = clamp(opts.intensity !== undefined ? +opts.intensity : 1, 0.25, 1.3);

  const flicker = 0.08 * Math.sin(t * 9.3) + 0.05 * Math.sin(t * 16.7 + 1.1) + 0.03 * Math.cos(t * 23.1);
  const flameK = intensity * (1 + flicker);
  const sway = (Math.sin(t * 4.4) * 1.6 + Math.sin(t * 7.8 + 0.8) * 0.9) * intensity;

  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(sc, sc);
  const baseAlpha = ctx.globalAlpha;

  // 1. 塔顶火光暖色辉光 + 淡淡的符文金环与对称旋转弧线
  const glowR = 68 * (0.9 + 0.1 * intensity);
  const glow = ctx.createRadialGradient(0, -76, 2, 0, -76, glowR);
  glow.addColorStop(0, 'rgba(255, 154, 58, 0.34)');
  glow.addColorStop(0.45, 'rgba(218, 102, 34, 0.14)');
  glow.addColorStop(1, 'rgba(18, 10, 8, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -76, glowR, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = 'rgba(214, 171, 86, 0.18)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, -72, 34, 0, TAU);
  ctx.stroke();

  ctx.save();
  ctx.translate(0, -72);
  ctx.rotate(t * 0.9);
  ctx.globalAlpha = baseAlpha * 0.72;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 34, -0.45, 0.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 34, PI - 0.45, PI + 0.55);
  ctx.stroke();
  ctx.restore();

  // 2. 两侧低矮残垣剪影与嶙峋暗石地基 + 地面微弱金线
  ctx.fillStyle = '#13121a';
  ctx.beginPath();
  ctx.moveTo(-48, 0);
  ctx.lineTo(-48, -8);
  ctx.lineTo(-37, -11);
  ctx.lineTo(-35, -7);
  ctx.lineTo(-27, -10);
  ctx.lineTo(-17, -10);
  ctx.lineTo(-17, 0);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.lineTo(17, -9);
  ctx.lineTo(28, -9);
  ctx.lineTo(31, -12);
  ctx.lineTo(39, -8);
  ctx.lineTo(48, -6);
  ctx.lineTo(48, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#0f0e15';
  ctx.beginPath();
  ctx.moveTo(-46, 4);
  ctx.lineTo(-34, -3);
  ctx.lineTo(-19, -5);
  ctx.lineTo(19, -5);
  ctx.lineTo(36, -3);
  ctx.lineTo(46, 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#2b242c';
  ctx.beginPath();
  ctx.moveTo(-34, -3);
  ctx.lineTo(-19, -5);
  ctx.lineTo(19, -5);
  ctx.lineTo(36, -3);
  ctx.lineTo(20, -2);
  ctx.lineTo(-20, -2);
  ctx.closePath();
  ctx.fill();

  const lineG = ctx.createLinearGradient(-58, 3, 58, 3);
  lineG.addColorStop(0, 'rgba(214, 171, 86, 0)');
  lineG.addColorStop(0.5, 'rgba(214, 171, 86, 0.55)');
  lineG.addColorStop(1, 'rgba(214, 171, 86, 0)');
  ctx.fillStyle = lineG;
  ctx.fillRect(-58, 2.5, 116, 1.1);

  // 3. 八角收分石塔主躯干 (y = -6 到 -58)
  const shaftG = ctx.createLinearGradient(0, -58, 0, -6);
  shaftG.addColorStop(0, '#342c33');
  shaftG.addColorStop(0.45, '#1f1c26');
  shaftG.addColorStop(1, '#14121b');
  ctx.fillStyle = shaftG;
  ctx.beginPath();
  ctx.moveTo(-17, -6);
  ctx.lineTo(-13, -58);
  ctx.lineTo(13, -58);
  ctx.lineTo(17, -6);
  ctx.closePath();
  ctx.fill();

  // 左亮面斜角 & 右暗面斜角
  ctx.fillStyle = '#29232c';
  ctx.beginPath();
  ctx.moveTo(-17, -6);
  ctx.lineTo(-13, -58);
  ctx.lineTo(-8.5, -58);
  ctx.lineTo(-11.5, -6);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#14121b';
  ctx.beginPath();
  ctx.moveTo(11.5, -6);
  ctx.lineTo(8.5, -58);
  ctx.lineTo(13, -58);
  ctx.lineTo(17, -6);
  ctx.closePath();
  ctx.fill();

  // 塔顶受火盆映照的暖橘色辉光漫射
  const washG = ctx.createLinearGradient(0, -58, 0, -38);
  washG.addColorStop(0, 'rgba(255, 136, 48, 0.24)');
  washG.addColorStop(1, 'rgba(255, 136, 48, 0)');
  ctx.fillStyle = washG;
  ctx.beginPath();
  ctx.moveTo(-14.5, -38);
  ctx.lineTo(-13, -58);
  ctx.lineTo(13, -58);
  ctx.lineTo(14.5, -38);
  ctx.closePath();
  ctx.fill();

  // 微弱水平砖石层线
  for (const ry of [-18, -28, -38, -48]) {
    const hw = 17 - ((-ry - 6) / 52) * 4;
    ctx.fillStyle = 'rgba(6, 5, 10, 0.48)';
    ctx.fillRect(-hw + 0.6, ry, hw * 2 - 1.2, 1);
    ctx.fillStyle = 'rgba(255, 224, 175, 0.08)';
    ctx.fillRect(-hw + 0.6, ry + 1, hw * 2 - 1.2, 0.7);
  }

  // 阶梯状塔基护墩
  ctx.fillStyle = '#1b1721';
  ctx.fillRect(-20, -10, 40, 4);
  ctx.fillStyle = '#241e29';
  ctx.fillRect(-18, -14, 36, 4);
  ctx.fillStyle = '#382f37';
  ctx.fillRect(-18, -14, 36, 1);

  // 底部拱门洞与微弱门坎余烬
  ctx.fillStyle = '#08070d';
  ctx.beginPath();
  ctx.moveTo(-4.5, -6);
  ctx.lineTo(-4.5, -13);
  ctx.lineTo(0, -17.5);
  ctx.lineTo(4.5, -13);
  ctx.lineTo(4.5, -6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6c341d';
  ctx.fillRect(-3.5, -6.5, 7, 1.1);

  // 两扇狭长箭窗（内透暖光）
  for (const [wx, wy] of [[-9.5, -24], [9.5, -40]]) {
    ctx.fillStyle = '#09070d';
    ctx.fillRect(wx - 1.4, wy - 3.2, 2.8, 6.4);
    ctx.fillStyle = '#ff9a3d';
    ctx.fillRect(wx - 0.8, wy - 2.6, 1.6, 5.2);
    ctx.fillStyle = '#ffd884';
    ctx.fillRect(wx - 0.5, wy - 1.6, 1.0, 2.8);
  }

  // 随风轻摆的红金燕尾守望战旗 (y = -45 到 -25)
  const bSway = Math.sin(t * 2.5 + 0.4) * 1.4;
  ctx.fillStyle = '#5d4727';
  ctx.fillRect(-6.5, -46, 9, 1.5);
  ctx.fillStyle = '#6e1f26';
  ctx.beginPath();
  ctx.moveTo(-5.5, -44.5);
  ctx.lineTo(1.5, -44.5);
  ctx.lineTo(1.5 + bSway, -25);
  ctx.lineTo(-2.0 + bSway * 0.9, -29.2);
  ctx.lineTo(-5.5 + bSway, -25);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#8c2b31';
  ctx.beginPath();
  ctx.moveTo(-5.5, -44.5);
  ctx.lineTo(-3.2, -44.5);
  ctx.lineTo(-3.2 + bSway, -27.2);
  ctx.lineTo(-5.5 + bSway, -25);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#d6ab56';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-5.5, -44.5);
  ctx.lineTo(-5.5 + bSway, -25);
  ctx.lineTo(-2.0 + bSway * 0.9, -29.2);
  ctx.lineTo(1.5 + bSway, -25);
  ctx.lineTo(1.5, -44.5);
  ctx.stroke();

  // 4. 塔顶木质挑梁、外扩女墙平台与 4 座垛口
  ctx.strokeStyle = '#3b2820';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-13, -53.5);
  ctx.lineTo(-17.5, -55.5);
  ctx.moveTo(13, -53.5);
  ctx.lineTo(17.5, -55.5);
  ctx.stroke();

  ctx.fillStyle = '#2c242b';
  ctx.beginPath();
  ctx.moveTo(-13, -56);
  ctx.lineTo(-19, -61);
  ctx.lineTo(19, -61);
  ctx.lineTo(13, -56);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6b4c35';
  ctx.fillRect(-19, -61, 38, 1.5);

  for (const mx of [-18, -8, 2, 12]) {
    ctx.fillStyle = '#2d252c';
    ctx.fillRect(mx, -67, 6, 6);
    ctx.fillStyle = '#a86d3c';
    ctx.fillRect(mx, -67, 6, 1.4);
  }

  // 5. 烽火底座、斜铁支架、铁铸火盆与燃木余烬
  ctx.fillStyle = '#292129';
  ctx.fillRect(-6, -66, 12, 4);
  ctx.fillStyle = '#5b4333';
  ctx.fillRect(-6, -66, 12, 1.2);

  ctx.strokeStyle = '#3a323e';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-6, -63);
  ctx.lineTo(-11, -72);
  ctx.moveTo(6, -63);
  ctx.lineTo(11, -72);
  ctx.stroke();

  ctx.fillStyle = '#1b1821';
  ctx.strokeStyle = '#4e4452';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-12, -72);
  ctx.lineTo(12, -72);
  ctx.lineTo(8, -67);
  ctx.lineTo(-8, -67);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ff6f28';
  ctx.fillRect(-9.5, -73.4, 19, 2.2);

  ctx.strokeStyle = '#2c1c16';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-9, -71.5);
  ctx.lineTo(8, -74.5);
  ctx.moveTo(-8, -74.5);
  ctx.lineTo(9, -71.5);
  ctx.stroke();
  ctx.strokeStyle = '#8f3b18';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-6, -72.2);
  ctx.lineTo(6, -73.8);
  ctx.stroke();

  // 6. 三层多边形摇曳篝火舌 (锚点 y = -72)
  const lickL = Math.sin(t * 11.2) * 2.2 * intensity;
  const lickR = Math.sin(t * 12.6 + 2.1) * 2.0 * intensity;

  const outG = ctx.createLinearGradient(0, -72, 0, -72 - 26 * flameK);
  outG.addColorStop(0, '#e84f1d');
  outG.addColorStop(1, '#ff882b');
  ctx.fillStyle = outG;
  ctx.beginPath();
  ctx.moveTo(-8.5, -72);
  ctx.lineTo(-10.5 + sway * 0.25, -78 - lickL * 0.4);
  ctx.lineTo(-6.2 + sway * 0.45, -86 - lickL);
  ctx.lineTo(-3.2 + sway * 0.65, -83);
  ctx.lineTo(sway, -72 - 26 * flameK);
  ctx.lineTo(3.4 + sway * 0.65, -84);
  ctx.lineTo(6.6 + sway * 0.45, -85 - lickR);
  ctx.lineTo(10.5 + sway * 0.25, -78 - lickR * 0.4);
  ctx.lineTo(8.5, -72);
  ctx.closePath();
  ctx.fill();

  const midG = ctx.createLinearGradient(0, -72, 0, -72 - 19.5 * flameK);
  midG.addColorStop(0, '#ff9c32');
  midG.addColorStop(1, '#ffd15c');
  ctx.fillStyle = midG;
  ctx.beginPath();
  ctx.moveTo(-5.8, -72);
  ctx.lineTo(-6.5 + sway * 0.3, -80);
  ctx.lineTo(-2.8 + sway * 0.55, -82 - lickL * 0.35);
  ctx.lineTo(sway * 0.72, -72 - 19.5 * flameK);
  ctx.lineTo(3.2 + sway * 0.55, -81 - lickR * 0.35);
  ctx.lineTo(6.4 + sway * 0.3, -79);
  ctx.lineTo(5.8, -72);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fff0b3';
  ctx.beginPath();
  ctx.moveTo(-3.2, -72);
  ctx.lineTo(-3.5 + sway * 0.2, -77);
  ctx.lineTo(sway * 0.42, -72 - 11.5 * flameK);
  ctx.lineTo(3.5 + sway * 0.2, -77);
  ctx.lineTo(3.2, -72);
  ctx.closePath();
  ctx.fill();

  // 7. 上升火星粒子与地面轻雾
  for (let i = 0; i < SPARK_SPECS.length; i++) {
    const sp = SPARK_SPECS[i];
    const life = ((t * sp.speed + sp.phase) % 1 + 1) % 1;
    const sx = sp.x0 + Math.sin(t * sp.freq + i * 1.7) * sp.drift + sway * life * 0.7;
    const sy = -76 - life * sp.height * (0.75 + 0.25 * intensity);
    const sz = sp.size * (1 - life * 0.35);
    ctx.globalAlpha = baseAlpha * Math.sin(life * PI) * 0.92;
    ctx.fillStyle = sp.col === 'accent' ? accent : sp.col;
    ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz);
  }

  for (let i = 0; i < 2; i++) {
    const mx = Math.sin(t * (0.7 + i * 0.25) + i * 2.2) * 14;
    const my = i === 0 ? -2 : 2;
    const mw = i === 0 ? 52 : 40;
    ctx.globalAlpha = baseAlpha * 0.22;
    ctx.fillStyle = '#332b34';
    ctx.fillRect(mx - mw * 0.5, my, mw, 2);
  }

  ctx.globalAlpha = baseAlpha;
  ctx.restore();
}

/**
 * 全屏通用加载遮罩，默认读取 G.loading，也可直接传入任意自定义 loading 状态对象复用。
 */
export function drawLoadingOverlay(ctx, state = G.loading) {
  const ld = state;
  if (!ld || !(ld.alpha > 0.005)) return;
  const W = U.W || 1280, H = U.H || 720;
  const cx = W * 0.5, cy = H * 0.5;
  const t = ld.t || 0;
  const accent = ld.accent || '#e8b04a';
  const sc = H < 380 ? clamp(H / 380, 0.72, 1) : 1;
  const baseY = Math.round(cy - 18 * sc);
  const prog = clamp(ld.progress || 0, 0, 1);

  ctx.save();
  ctx.globalAlpha = clamp(ld.alpha, 0, 1);

  ctx.fillStyle = '#05060b';
  ctx.fillRect(0, 0, W, H);
  const rg = ctx.createRadialGradient(cx, baseY - 76 * sc, 10, cx, baseY - 76 * sc, Math.max(W, H) * 0.6);
  rg.addColorStop(0, 'rgba(64, 38, 20, 0.34)');
  rg.addColorStop(0.45, 'rgba(28, 19, 14, 0.22)');
  rg.addColorStop(1, 'rgba(3, 4, 8, 0.98)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);

  drawBonfireTower(ctx, cx, baseY, {
    t,
    scale: sc,
    accent,
    intensity: 0.62 + 0.42 * prog,
  });

  textC(ctx, ld.title || '深渊突围', cx, cy + 14 * sc, 22, '#f5d284', 'center', '700');
  if (ld.subtitle) {
    textC(ctx, ld.subtitle, cx, cy + 40 * sc, 12.5, accent, 'center', '600');
  }

  const bw = clamp(Math.round(W - 88), 200, 320);
  const bh = 7;
  const bx = Math.round(cx - bw * 0.5);
  const by = Math.round(cy + 62 * sc);

  ctx.fillStyle = 'rgba(18, 15, 22, 0.92)';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = '#5e4726';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

  ctx.fillStyle = '#d6ab56';
  const dcy = by + bh * 0.5;
  for (const dcx of [bx, bx + bw]) {
    ctx.beginPath();
    ctx.moveTo(dcx, dcy - 4);
    ctx.lineTo(dcx + 4, dcy);
    ctx.lineTo(dcx, dcy + 4);
    ctx.lineTo(dcx - 4, dcy);
    ctx.closePath();
    ctx.fill();
  }

  const fw = Math.max(0, Math.round((bw - 2) * prog));
  if (fw > 0) {
    const fg = ctx.createLinearGradient(bx + 1, by, bx + 1 + Math.max(1, fw), by);
    fg.addColorStop(0, '#7a5422');
    fg.addColorStop(0.55, accent);
    fg.addColorStop(1, '#f8dfa0');
    ctx.fillStyle = fg;
    ctx.fillRect(bx + 1, by + 1, fw, bh - 2);

    if (prog < 0.999) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx + 1, by + 1, fw, bh - 2);
      ctx.clip();
      const span = fw + 48;
      const sx = bx + 1 + ((t * 140) % span) - 24;
      const sg = ctx.createLinearGradient(sx - 12, by, sx + 12, by);
      sg.addColorStop(0, 'rgba(255, 245, 210, 0)');
      sg.addColorStop(0.5, 'rgba(255, 245, 210, 0.45)');
      sg.addColorStop(1, 'rgba(255, 245, 210, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sx - 12, by + 1, 24, bh - 2);
      ctx.restore();
    }
  }

  if (ld.hint) {
    textC(ctx, ld.hint, cx, cy + 86 * sc, 11.5, '#9c8e76', 'center', '400');
  }

  ctx.restore();
}
