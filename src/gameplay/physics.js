import { clamp } from '../core/util.js';
import { BH, ROAD_HALF } from '../world/constants.js';
import { G } from './state.js';

export function surfaceY(B, x, z) {
  if (B.bridges) {
    for (let i = 0; i < B.bridges.length; i++) {
      const br = B.bridges[i];
      if (Math.hypot(x - br.x, z - br.z) < 3.8 && B.dRoadAt(x, z) < ROAD_HALF + 0.85) {
        return br.y + 0.04;
      }
    }
  }
  return B.heightAt(x, z);
}

export function isWalkable(B, x, z, rad = 0.3) {
  const lim = BH - 2.3 - rad;
  if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
  // 基地：围墙里才走得进去（保险，真正挡住人的是围墙的碰撞体）
  if (B.campWalkR && Math.hypot(x, z) > B.campWalkR) return false;
  if (B.isBlockedByWall && B.isBlockedByWall(x, z, rad)) return false;
  if (B.cliffAt && B.cliffAt(x, z) > 0.72) return false;

  const onRoad = B.dRoadAt(x, z) < ROAD_HALF + 0.5;
  if (!onRoad) {
    if (B.dStrAt && B.dStrAt(x, z) < 1.3 + rad * 0.5) return false;
    if (B.pondDistAt) {
      if (B.pondDistAt(x, z) < 0.4 + rad * 0.5) return false;
    } else if (B.ponds) {
      for (const q of B.ponds) {
        if (Math.hypot(x - q.x, z - q.z) < q.r + 0.4 + rad * 0.5) return false;
      }
    }
  }
  return true;
}

export function pushOutCapsule(x, z, r, c) {
  const abx = c.bx - c.ax, abz = c.bz - c.az;
  const l2 = abx * abx + abz * abz;
  const t = l2 > 1e-6 ? clamp(((x - c.ax) * abx + (z - c.az) * abz) / l2, 0, 1) : 0;
  const px = c.ax + abx * t, pz = c.az + abz * t;
  const dx = x - px, dz = z - pz;
  const minD = c.r + r, d2 = dx * dx + dz * dz;
  if (d2 < minD * minD && d2 > 1e-8) {
    const d = Math.sqrt(d2);
    return [px + (dx / d) * minD, pz + (dz / d) * minD];
  }
  return [x, z];
}

export function resolveMove(B, ent, nx, nz) {
  const r = ent.rad || 0.32;
  let x = clamp(nx, -BH + 2.4, BH - 2.4);
  let z = clamp(nz, -BH + 2.4, BH - 2.4);

  const pushCircle = o => {
    const dx = x - o.x, dz = z - o.z;
    const minD = o.r + r, d2 = dx * dx + dz * dz;
    if (d2 < minD * minD && d2 > 1e-8) {
      const d = Math.sqrt(d2);
      x = o.x + (dx / d) * minD;
      z = o.z + (dz / d) * minD;
    }
  };
  const pushCap = c => {
    const p = pushOutCapsule(x, z, r, c);
    x = p[0]; z = p[1];
  };

  for (let pass = 0; pass < 2; pass++) {
    if (B.forEachColliderNear) {
      B.forEachColliderNear(x, z, pushCircle, pushCap);
    } else {
      const circles = B.colliders ? B.colliders.circles : (B.obstacles || []);
      const capsules = B.colliders ? B.colliders.capsules : [];
      for (let i = 0; i < circles.length; i++) pushCircle(circles[i]);
      for (let i = 0; i < capsules.length; i++) pushCap(capsules[i]);
    }
    for (let i = 0; i < G.chests.length; i++) {
      const ch = G.chests[i];
      if (ch.broken) continue;
      const dx = x - ch.x, dz = z - ch.z;
      if (Math.abs(dx) > 2.2 || Math.abs(dz) > 2.2) continue;
      const minD = 0.45 + r, d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 1e-8) { const d = Math.sqrt(d2); x = ch.x + (dx / d) * minD; z = ch.z + (dz / d) * minD; }
    }
    for (let i = 0; i < G.shrines.length; i++) {
      const sh = G.shrines[i];
      const dx = x - sh.x, dz = z - sh.z;
      if (Math.abs(dx) > 2.4 || Math.abs(dz) > 2.4) continue;
      const minD = 0.65 + r, d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 1e-8) { const d = Math.sqrt(d2); x = sh.x + (dx / d) * minD; z = sh.z + (dz / d) * minD; }
    }
    if (G.forge) {
      const fg = G.forge, dx = x - fg.x, dz = z - fg.z, minD = 0.8 + r, d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 1e-8) { const d = Math.sqrt(d2); x = fg.x + (dx / d) * minD; z = fg.z + (dz / d) * minD; }
    }
  }

  if (!isWalkable(B, x, z, r)) {
    if (isWalkable(B, x, ent.z, r)) z = ent.z;
    else if (isWalkable(B, ent.x, z, r)) x = ent.x;
    else { x = ent.x; z = ent.z; }
  }

  const y0 = surfaceY(B, ent.x, ent.z);
  const y1 = surfaceY(B, x, z);
  if (y1 - y0 > 0.85 && B.dRoadAt(x, z) > ROAD_HALF + 0.6) {
    x = ent.x; z = ent.z;
  }

  ent.x = x;
  ent.z = z;
  ent.y = surfaceY(B, x, z);
}
