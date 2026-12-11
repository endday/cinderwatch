import * as THREE from '../core/three.js';
import { HASH } from '../core/util.js';
import { STORAGE, STORAGE_KEYS } from '../core/storage.js';
import { SH } from './gfx.js';

// 画质三档。高 = 现状；中 / 低 主要给手机降温：跳过 40-tap 景深、降阴影分辨率、降内部分辨率。
// moon / beacon 是阴影贴图边长（0 = 关掉这盏灯的阴影）；touchFps 只对触屏设备锁帧，桌面不锁。
const TIER_CFG = {
  high: { dof: true, moon: 2048, beacon: 1024, scale: 1, touchFps: 40 },
  mid: { dof: false, moon: 1024, beacon: 512, scale: 0.8, touchFps: 30 },
  low: { dof: false, moon: 1024, beacon: 0, scale: 0.6, touchFps: 30 },
};
export const QUALITY_TIERS = ['high', 'mid', 'low'];

export const R = {
  renderer: null, scene: null, cam: null, canvas: null,
  dw: 2, dh: 2, iw: 2, ih: 2, maxIH: 620, maxPix: 690000, quality: 1,
  cssW: 2, cssH: 2, physW: 2, physH: 2, rot: 0, rotDir: 1, isMobile: false,
  safe: [0, 0, 0, 0], safeCss: [0, 0, 0, 0], lite: 0, opt: !HASH.noopt,
  // 画质档位：tierCfg 是当前档的参数，onTier 是切档后要通知的回调（fx.js 用它改阴影）
  tier: 'high', tierCfg: TIER_CFG.high, tierScale: 1, dofOn: true, fpsCap: 0, onTier: [],
  // 2D HUD 画布的像素比（触屏封顶 2）；0 = 还没算过，UI 那边退回 R.dpr
  hudDpr: 0,
  viewH: 27, fitW: 45, fitTall: 33, shiftY: 0, px: 0.04,
  sub: new THREE.Vector2(), ditherOfs: new THREE.Vector2(),
  focusZ: 60, fade: 0, exposure: 1.0,
  fogTex: null, fogInfo: new THREE.Vector4(-38.4, -38.4, 0, 14.5),
  rt: {}, mats: {}, fsScene: null, fsCam: null, fsMesh: null,
  NL: 12, lightPos: [], lightCol: [],
};

export const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const GLSL_BAYER = `
float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a){ return bayer4(0.5 * a) * 0.25 + bayer2(a); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;

export function fsMat(frag, uniforms) {
  return new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
}

export function initRenderer() {
  const canvas = R.canvas = document.getElementById('gl');
  const r = R.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
  r.setPixelRatio(1);
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.NoToneMapping;
  r.setClearColor(new THREE.Color(0.0035, 0.005, 0.011), 1);
  r.info.autoReset = false;
  R.scene = new THREE.Scene();
  R.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 220);
  R.scene.add(R.cam);
  for (let i = 0; i < R.NL; i++) { R.lightPos.push(new THREE.Vector3()); R.lightCol.push(new THREE.Vector3()); }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  R.fsScene = new THREE.Scene(); R.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  R.fsMesh = new THREE.Mesh(g, null); R.fsMesh.frustumCulled = false; R.fsScene.add(R.fsMesh);
  const fb = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  fb.needsUpdate = true; R.fogTex = fb;

  const M = R.mats;
  M.atmo = fsMat(`
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tDepth; uniform sampler2D tFog;
uniform mat4 uInvVP; uniform vec3 uCamDir; uniform vec2 uPx; uniform float uTime;
uniform vec3 uLightPos[${R.NL}]; uniform vec3 uLightCol[${R.NL}];
uniform vec3 uMistAmb; uniform vec4 uMist;
uniform vec3 uAO; uniform vec4 uFogInfo;
uniform vec2 uDither; uniform vec2 uWind;
${GLSL_BAYER}
vec3 wpos(vec2 uv, float d){ vec4 p = uInvVP * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec3 col = texture2D(tColor, vUv).rgb;
  float d = texture2D(tDepth, vUv).x;
  float fogVis = 1.0;
  if (d < 0.9999) {
    vec3 P = wpos(vUv, d);
    float dr = texture2D(tDepth, vUv + vec2(uPx.x, 0.0)).x, dl = texture2D(tDepth, vUv - vec2(uPx.x, 0.0)).x;
    float du = texture2D(tDepth, vUv + vec2(0.0, uPx.y)).x, dd = texture2D(tDepth, vUv - vec2(0.0, uPx.y)).x;
    vec3 ddx = abs(dr - d) < abs(d - dl) ? wpos(vUv + vec2(uPx.x, 0.0), dr) - P : P - wpos(vUv - vec2(uPx.x, 0.0), dl);
    vec3 ddy = abs(du - d) < abs(d - dd) ? wpos(vUv + vec2(0.0, uPx.y), du) - P : P - wpos(vUv - vec2(0.0, uPx.y), dd);
    vec3 N = normalize(cross(ddx, ddy)); if (dot(N, uCamDir) > 0.0) N = -N;
    float occ = 0.0, ang = bayer4(gl_FragCoord.xy + uDither) * 6.2831853;
    for (int i = 0; i < 10; i++) {
      float fi = (float(i) + 0.5) / 10.0, a = ang + float(i) * 2.39996;
      vec2 suv = vUv + vec2(cos(a), sin(a)) * uAO.y * sqrt(fi) * uPx;
      vec3 V = wpos(suv, texture2D(tDepth, suv).x) - P;
      float vv = dot(V, V);
      occ += max(0.0, dot(V, N) - 0.035) / (vv + 0.03) * step(vv, uAO.z);
    }
    float ao = clamp(1.0 - occ * uAO.x * 0.1, 0.0, 1.0);
    col *= ao;
    float n = vn(P.xz * 0.16 + uWind) * 0.65 + vn(P.xz * 0.47 - uWind * 1.7) * 0.35;
    float tau = min(uMist.z * exp(-(max(P.y, -1.0) - uMist.x) / uMist.y), 1.25) * smoothstep(0.34, 0.86, n) * smoothstep(-2.4, -1.1, P.y);
    float f = 1.0 - exp(-tau);
    vec3 L = uMistAmb; vec3 Pm = P + vec3(0.0, 0.35, 0.0);
    for (int i = 0; i < ${R.NL}; i++) { vec3 dv = uLightPos[i] - Pm; L += uLightCol[i] / (dot(dv, dv) + 2.0); }
    col = mix(col, L * uMist.w, f);
    if (uFogInfo.z > 0.0001) {
      vec2 fuv = (P.xz - uFogInfo.xy) * uFogInfo.z;
      vec2 fg = (fuv.x >= 0.0 && fuv.x <= 1.0 && fuv.y >= 0.0 && fuv.y <= 1.0)
        ? texture2D(tFog, fuv).rg
        : vec2(0.0, 0.0);
      float fn = (vn(P.xz * 0.24 + uWind * 1.4) - 0.5) * 0.22;
      float expV = smoothstep(0.06, 0.36, fg.r + fn * 0.35);
      float liveV = smoothstep(0.10, 0.72, fg.g + fn);
      fogVis = mix(expV * 0.34, 1.0, liveV);
      col *= fogVis;
    }
  }
  gl_FragColor = vec4(col, fogVis);
}`, {
    tColor: { value: null }, tDepth: { value: null }, tFog: { value: R.fogTex }, uInvVP: { value: new THREE.Matrix4() }, uCamDir: { value: new THREE.Vector3() }, uPx: { value: new THREE.Vector2() }, uTime: SH.uTime,
    uLightPos: { value: R.lightPos }, uLightCol: { value: R.lightCol }, uMistAmb: { value: new THREE.Vector3(0.05, 0.08, 0.14) }, uMist: { value: new THREE.Vector4(-0.3, 0.42, 0.75, 0.1) },
    uAO: { value: new THREE.Vector3(1.0, 18, 0.7) }, uFogInfo: { value: R.fogInfo }, uDither: { value: R.ditherOfs }, uWind: { value: new THREE.Vector2() },
  });

  M.dof = fsMat(`
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 uPx;
uniform vec4 uDof; uniform vec4 uNear;
uniform vec2 uDither;
${GLSL_BAYER}
float cocAt(float d){ float z = d - uDof.x; return z > 0.0 ? clamp((z - uDof.y) / uDof.z, 0.0, 1.0) * uDof.w : clamp((-z - uNear.x) / uNear.y, 0.0, 1.0) * uDof.w * uNear.z; }
void main(){
  float dc = texture2D(tDepth, vUv).x, cc = cocAt(dc);
  vec4 tc0 = texture2D(tColor, vUv);
  vec3 col = tc0.rgb; float fogVis = tc0.a; float tot = 1.0;
  if (cc < uNear.w) {
    float near = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982; vec2 o = vec2(cos(a), sin(a)) * uPx * uDof.w * (mod(float(i), 2.0) < 0.5 ? 0.95 : 0.5);
      float sd = texture2D(tDepth, vUv + o).x; if (sd < dc) near = max(near, cocAt(sd));
    }
    if (near < 0.5) { gl_FragColor = vec4(col, fogVis); return; }
  }
  float rad = 0.75, ang = bayer4(gl_FragCoord.xy + uDither) * 6.2831853;
  for (int i = 0; i < 40; i++) {
    ang += 2.39996323;
    vec2 tc = vUv + vec2(cos(ang), sin(ang)) * uPx * rad;
    float sd = texture2D(tDepth, tc).x, sc = cocAt(sd);
    if (sd > dc) sc = clamp(sc, 0.0, cc * 2.0);
    float m = smoothstep(rad - 0.5, rad + 0.5, sc);
    col += mix(col / tot, texture2D(tColor, tc).rgb, m); tot += 1.0;
    rad += 1.35 / rad; if (rad > uDof.w) break;
  }
  gl_FragColor = vec4(col / tot, fogVis);
}`, { tColor: { value: null }, tDepth: { value: null }, uPx: { value: new THREE.Vector2() }, uDof: { value: new THREE.Vector4(0.3, 0.02, 0.06, 9) }, uNear: { value: new THREE.Vector4(0.05, 0.04, 0.5, 0.25) }, uDither: { value: R.ditherOfs } });

  M.bright = fsMat(`
precision highp float; varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uPx; uniform vec2 uThr;
void main(){
  vec3 c = texture2D(tColor, vUv + uPx * vec2(-0.5, -0.5)).rgb + texture2D(tColor, vUv + uPx * vec2(0.5, -0.5)).rgb + texture2D(tColor, vUv + uPx * vec2(-0.5, 0.5)).rgb + texture2D(tColor, vUv + uPx * vec2(0.5, 0.5)).rgb;
  c *= 0.25; float l = max(c.r, max(c.g, c.b));
  c *= smoothstep(uThr.x, uThr.x + uThr.y, l);
  gl_FragColor = vec4(min(c, vec3(24.0)), 1.0);
}`, { tColor: { value: null }, uPx: { value: new THREE.Vector2() }, uThr: { value: new THREE.Vector2(1.1, 1.6) } });

  M.blur = fsMat(`
precision highp float; varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uDir;
void main(){
  vec3 c = texture2D(tColor, vUv).rgb * 0.227027;
  c += (texture2D(tColor, vUv + uDir * 1.3846).rgb + texture2D(tColor, vUv - uDir * 1.3846).rgb) * 0.316216;
  c += (texture2D(tColor, vUv + uDir * 3.2308).rgb + texture2D(tColor, vUv - uDir * 3.2308).rgb) * 0.070270;
  gl_FragColor = vec4(c, 1.0);
}`, { tColor: { value: null }, uDir: { value: new THREE.Vector2() } });

  M.comp = fsMat(`
precision highp float; varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tBloomA; uniform sampler2D tBloomB;
uniform vec4 uGrade;
uniform vec3 uBloom;
uniform vec3 uLift; uniform vec2 uDither; uniform vec2 uRes;
${GLSL_BAYER}
vec3 filmic(vec3 x){ x = max(x, 0.0); return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main(){
  vec4 tc = texture2D(tColor, vUv);
  vec3 c = tc.rgb;
  float fogVis = tc.a;
  c += (texture2D(tBloomA, vUv).rgb * uBloom.x + texture2D(tBloomB, vUv).rgb * uBloom.y) * smoothstep(0.02, 0.32, fogVis);
  c *= uGrade.x;
  vec2 q = (vUv - 0.5) * vec2(1.0, 0.92);
  float vig = smoothstep(0.9, 0.3, length(q) * 1.25);
  c *= mix(1.0 - uGrade.z, 1.0, vig);
  c = filmic(c);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uGrade.y);
  c += uLift * (1.0 - smoothstep(0.0, 0.3, l)) * mix(0.55, 1.0, vig) * smoothstep(0.0, 0.25, fogVis);
  c = pow(c, vec3(1.0 / 2.2)) * uGrade.w;
  float b = bayer8(gl_FragCoord.xy + uDither);
  c = floor(c * uBloom.z + b) / uBloom.z;
  gl_FragColor = vec4(c, 1.0);
}`, {
    tColor: { value: null }, tBloomA: { value: null }, tBloomB: { value: null },
    uGrade: { value: new THREE.Vector4(1.0, 0.92, 0.55, 1.0) }, uBloom: { value: new THREE.Vector3(0.35, 0.5, 28) },
    uLift: { value: new THREE.Vector3(0.010, 0.016, 0.030) }, uDither: { value: R.ditherOfs }, uRes: { value: new THREE.Vector2() },
  });

  M.up = fsMat(`
precision highp float; varying vec2 vUv;
uniform sampler2D tColor; uniform vec2 uTex; uniform vec2 uOut; uniform vec2 uSub; uniform float uGrain; uniform float uSeed;
${GLSL_BAYER}
void main(){
  vec2 texel = vUv * uTex + uSub, scale = max(uOut / uTex, vec2(1.0));
  vec2 tf = floor(texel), f = texel - tf, region = 0.5 - 0.5 / scale, cen = f - 0.5;
  vec2 off = (cen - clamp(cen, -region, region)) * scale + 0.5;
  vec3 c = texture2D(tColor, (tf + off) / uTex).rgb;
  float g = hash12(gl_FragCoord.xy + uSeed) - 0.5;
  c += g * uGrain * (0.35 + 0.65 * (1.0 - dot(c, vec3(0.333))));
  gl_FragColor = vec4(c, 1.0);
}`, { tColor: { value: null }, uTex: { value: new THREE.Vector2() }, uOut: { value: new THREE.Vector2() }, uSub: { value: R.sub }, uGrain: { value: 0.035 }, uSeed: { value: 0 } });
}

export function detectMobile() {
  if (typeof window === 'undefined') return false;
  const coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const ua = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  const touchSmall = ('ontouchstart' in window) && Math.min(window.innerWidth || 999, window.innerHeight || 999) <= 920;
  return coarse || ua || touchSmall;
}

function isTouchDevice() {
  if (R.isMobile) return true;
  return typeof window !== 'undefined' && !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
}

// 把当前档位的参数写进 R（不改渲染目标，改尺寸由 resizeRenderer 负责）
function applyTier() {
  const cfg = TIER_CFG[R.tier] || TIER_CFG.high;
  R.tierCfg = cfg;
  R.tierScale = cfg.scale;
  R.dofOn = cfg.dof;
  R.fpsCap = isTouchDevice() ? cfg.touchFps : 0;
}

export function getQualityTier() {
  return R.tier;
}

/**
 * 切换画质档位：立即生效并写存档。非法值按 high 处理。
 * @param {'high'|'mid'|'low'} tier
 * @param {boolean} [persist=true] 是否写入 localStorage（启动时读存档传 false）
 * @returns {string} 实际生效的档位
 */
export function setQualityTier(tier, persist = true) {
  const t = QUALITY_TIERS.includes(tier) ? tier : 'high';
  R.tier = t;
  if (persist) STORAGE.setString(STORAGE_KEYS.quality, t);
  applyTier();
  // 渲染器还没建（启动早期）就不用重建渲染目标，initLights 会按档位取阴影尺寸
  if (R.renderer) resizeRenderer();
  for (const fn of R.onTier) fn(t);
  return t;
}

export function computeRotation(physW, physH) {
  if (HASH.rotate === '0') return 0;
  if (HASH.rotate === '1') return 1;
  if (HASH.rotate === '-1') return -1;
  if (R.isMobile && physH > physW) return R.rotDir === -1 ? -1 : 1;
  return 0;
}

export function clientToGame(cx, cy) {
  if (R.rot === 1) return [cy, R.physW - cx];
  if (R.rot === -1) return [R.physH - cy, cx];
  return [cx, cy];
}

export function resizeRenderer() {
  const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 3);
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  const physW = Math.max(8, Math.round(vv ? vv.width : ((typeof window !== 'undefined' && window.innerWidth) || 1280)));
  const physH = Math.max(8, Math.round(vv ? vv.height : ((typeof window !== 'undefined' && window.innerHeight) || 720)));
  R.isMobile = detectMobile();
  // 设备类型可能变了（横竖屏、外接屏），锁帧上限要跟着重算
  applyTier();
  R.hudDpr = Math.min(dpr, R.isMobile ? 2 : 3);
  R.physW = physW;
  R.physH = physH;
  R.rot = computeRotation(physW, physH);

  const logW = R.rot ? physH : physW;
  const logH = R.rot ? physW : physH;
  const st = typeof document !== 'undefined' ? document.getElementById('stage') : null;
  if (st && st.style) {
    st.style.width = logW + 'px';
    st.style.height = logH + 'px';
    st.style.transform = R.rot === 1
      ? 'translate(' + physW + 'px, 0px) rotate(90deg)'
      : (R.rot === -1 ? 'translate(0px, ' + physH + 'px) rotate(-90deg)' : 'none');
  }

  const dw = Math.max(8, Math.floor(logW * dpr)), dh = Math.max(8, Math.floor(logH * dpr));
  R.dw = dw; R.dh = dh; R.dpr = dpr; R.cssW = logW; R.cssH = logH;
  {
    const el = typeof document !== 'undefined' ? document.getElementById('safe') : null;
    const cs = el && typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
    const pv = k => cs ? (parseFloat(cs[k]) || 0) : 0;
    const sL = pv('paddingLeft'), sT = pv('paddingTop'), sR = pv('paddingRight'), sB = pv('paddingBottom');
    R.safeCss = R.rot === 1
      ? [sT, sR, sB, sL]
      : (R.rot === -1 ? [sB, sL, sT, sR] : [sL, sT, sR, sB]);
    R.safe = R.safeCss.map(v => Math.round(v * dpr));
  }
  R.renderer.setSize(dw, dh, false);
  const texel = Math.max(2, Math.sqrt(dw * dh / R.maxPix), Math.min(dw, dh) / R.maxIH);
  let ih = Math.round(dh / texel * R.quality * R.tierScale);
  ih = Math.max(ih, Math.min(dh, 240));
  let iw = Math.max(8, Math.round(dw * ih / dh));
  if (iw > 1500) { ih = Math.round(ih * 1500 / iw); iw = 1500; }
  R.iw = iw; R.ih = ih;
  for (const k in R.rt) { if (!R.rt[k]) continue; R.rt[k].dispose(); if (R.rt[k].depthTexture) R.rt[k].depthTexture.dispose(); }
  const mk = (w, h, type, filter, depth) => {
    const t = new THREE.WebGLRenderTarget(w, h, { type, format: THREE.RGBAFormat, minFilter: filter, magFilter: filter, depthBuffer: !!depth, stencilBuffer: false, generateMipmaps: false });
    if (depth) { t.depthTexture = new THREE.DepthTexture(w, h); t.depthTexture.type = THREE.UnsignedIntType; }
    return t;
  };
  const HF = THREE.HalfFloatType, NE = THREE.NearestFilter, LI = THREE.LinearFilter;
  R.rt.scene = mk(iw, ih, HF, NE, true);
  // 跳过景深时 atmo 直接喂给亮通（那里按半像素偏移取样），所以改用线性过滤；省掉 dof 那张渲染目标
  R.rt.atmo = mk(iw, ih, HF, R.dofOn ? NE : LI, false);
  R.rt.dof = R.dofOn ? mk(iw, ih, HF, LI, false) : null;
  const bw = Math.max(4, iw >> 1), bh = Math.max(4, ih >> 1), cw = Math.max(2, iw >> 2), ch = Math.max(2, ih >> 2);
  R.rt.bA = mk(bw, bh, HF, LI, false); R.rt.bA2 = mk(bw, bh, HF, LI, false);
  R.rt.bB = mk(cw, ch, HF, LI, false); R.rt.bB2 = mk(cw, ch, HF, LI, false);
  R.rt.final = mk(iw, ih, THREE.UnsignedByteType, LI, false);
  const hud = document.getElementById('hud');
  if (hud) { hud.width = Math.max(8, Math.floor(logW * R.hudDpr)); hud.height = Math.max(8, Math.floor(logH * R.hudDpr)); }
}

export function fsPass(mat, target) {
  R.fsMesh.material = mat; R.renderer.setRenderTarget(target); R.renderer.render(R.fsScene, R.fsCam);
}

const _ivp = new THREE.Matrix4();
export function renderFrame({ fogScale = 0, movingShadows = false, onScheduleShadows = null } = {}) {
  const r = R.renderer, M = R.mats, T = R.rt, cam = R.cam;
  r.info.reset();
  if (onScheduleShadows) onScheduleShadows(movingShadows);
  r.setRenderTarget(T.scene); r.render(R.scene, cam);
  const px = M.atmo.uniforms.uPx.value.set(1 / R.iw, 1 / R.ih);
  let u = M.atmo.uniforms;
  u.tColor.value = T.scene.texture; u.tDepth.value = T.scene.depthTexture; u.tFog.value = R.fogTex;
  R.fogInfo.z = fogScale;
  _ivp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); u.uInvVP.value.copy(_ivp);
  cam.getWorldDirection(u.uCamDir.value);
  u.uAO.value.y = 0.85 / R.px;
  u.uWind.value.set(SH.uTime.value * 0.05, SH.uTime.value * 0.021);
  fsPass(M.atmo, T.atmo);
  // 中 / 低画质整段跳过景深：atmo 的输出直接当成后面的底图（alpha 通道同样带着 fogVis）
  let src = T.atmo;
  if (R.dofOn && T.dof) {
    u = M.dof.uniforms; u.tColor.value = T.atmo.texture; u.tDepth.value = T.scene.depthTexture; u.uPx.value.copy(px);
    const zr = cam.far - cam.near;
    const dsc = R.dofScale || 1;
    u.uDof.value.set((R.focusZ - cam.near) / zr, 3.2 * dsc / zr, 11.5 * dsc / zr, HASH.nodof || R.lite ? 0.6 : Math.max(2, Math.min(R.ih, R.iw * 1.6) * 0.0145));
    const nd = R.dofD || 20;
    u.uNear.value.set(Math.max(4 * dsc, 0.55 * nd) / zr, Math.max(6, nd) / zr, 0.6, R.opt ? 0.25 : -1);
    fsPass(M.dof, T.dof);
    src = T.dof;
  }
  u = M.bright.uniforms; u.tColor.value = src.texture; u.uPx.value.copy(px); fsPass(M.bright, T.bA);
  u = M.blur.uniforms;
  u.tColor.value = T.bA.texture; u.uDir.value.set(1 / T.bA.width, 0); fsPass(M.blur, T.bA2);
  u.tColor.value = T.bA2.texture; u.uDir.value.set(0, 1 / T.bA.height); fsPass(M.blur, T.bA);
  u.tColor.value = T.bA.texture; u.uDir.value.set(1 / T.bB.width, 0); fsPass(M.blur, T.bB2);
  u.tColor.value = T.bB2.texture; u.uDir.value.set(0, 1 / T.bB.height); fsPass(M.blur, T.bB);
  u.tColor.value = T.bB.texture; u.uDir.value.set(1.6 / T.bB.width, 0); fsPass(M.blur, T.bB2);
  u.tColor.value = T.bB2.texture; u.uDir.value.set(0, 1.6 / T.bB.height); fsPass(M.blur, T.bB);
  u = M.comp.uniforms; u.tColor.value = src.texture; u.tBloomA.value = T.bA.texture; u.tBloomB.value = T.bB.texture;
  u.uGrade.value.x = R.exposure; u.uGrade.value.w = R.fade; u.uRes.value.set(R.iw, R.ih);
  fsPass(M.comp, T.final);
  u = M.up.uniforms; u.tColor.value = T.final.texture; u.uTex.value.set(R.iw, R.ih); u.uOut.value.set(R.dw, R.dh); u.uSeed.value = (SH.uTime.value * 60 % 1000) * 7.13;
  fsPass(M.up, null);
}
