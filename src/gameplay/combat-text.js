import { rr } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { G } from './state.js';

export const DAMAGE_COLORS = {
  phys: '#f4eee2',
  crit: '#ffe26a',
  fire: '#ff9442',
  ember: '#ff9442',
  frost: '#9de6ff',
  storm: '#7fd0ff',
  poison: '#82ee6b',
  heal: '#7ef28e',
  hero: '#ff5c4a',
};

const MAX_FLOATERS = 64;

function pushFloater(entry) {
  if (G.floaters.length >= MAX_FLOATERS) {
    const evictIdx = G.floaters.findIndex(f => !f.isCrit);
    if (evictIdx >= 0) G.floaters.splice(evictIdx, 1);
    else G.floaters.shift();
  }
  G.floaters.push(entry);
  return entry;
}

export function addFloater(x, y, z, text, color = '#efe4cd', scale = 1.0, extra = null) {
  return pushFloater(Object.assign({
    x, y, z, text, color, scale,
    t: 0, dur: 0.95, vy: 1.55,
    isDmg: false, isCrit: false, isKill: false, isHero: false,
  }, extra));
}

export function spawnDamageNumber(target, dmg, opts = {}) {
  if (!target) return null;
  const isCrit = !!opts.isCrit;
  const isKill = !!opts.isKill;
  const isHero = !!opts.isHero;
  const eff = opts.eff || null;
  const kind = opts.kind || (isHero ? 'hero' : (isCrit ? 'crit' : 'phys'));
  const val = Math.max(1, Math.round(dmg));

  const offX = isHero ? 0 : rr(-0.25, 0.25);
  const offY = isHero ? 1.7 : ((target.hitH || 0.7) + 0.55);
  let color = isHero
    ? DAMAGE_COLORS.hero
    : (isCrit ? DAMAGE_COLORS.crit : (DAMAGE_COLORS[kind] || DAMAGE_COLORS.phys));
  let text = isHero ? ('-' + val) : ((isCrit ? '暴击 ' : '') + val);
  let scale = isHero ? 1.05 : (isCrit ? 1.22 : 0.92);
  if (!isHero && eff === 'weak') {
    color = '#ffe45e';
    text = '弱点 ' + text;
    scale = Math.max(scale, 1.18);
  } else if (!isHero && eff === 'res') {
    if (!isCrit) color = '#9ea4b0';
    text = text + ' 抗';
    scale = Math.min(scale, 0.88);
  }

  const entry = pushFloater({
    x: target.x + offX,
    y: target.y + offY,
    z: target.z,
    text,
    color,
    scale,
    t: 0,
    dur: 0.95,
    vy: 1.55,
    vx: isHero ? 0 : rr(-0.55, 0.55),
    vz: isHero ? 0 : rr(-0.25, 0.25),
    isDmg: true,
    isCrit,
    isKill,
    isHero,
    kind,
    dmg: val,
    target,
    offX,
  });

  BUS.emit('combat:damage', { target, dmg: val, isCrit, kind, isKill, isHero });
  return entry;
}

export function updateFloaters(dt) {
  const dampK = Math.exp(-4.5 * dt);
  for (let i = G.floaters.length - 1; i >= 0; i--) {
    const f = G.floaters[i];
    f.t += dt;
    f.y += (f.vy || 1.55) * dt;
    if (f.vx || f.vz) {
      f.x += (f.vx || 0) * dt;
      f.z += (f.vz || 0) * dt;
      f.vx *= dampK;
      f.vz *= dampK;
    }
    if (f.t >= (f.dur || 0.95)) G.floaters.splice(i, 1);
  }
}

export function clearFloaters() {
  G.floaters.length = 0;
}
