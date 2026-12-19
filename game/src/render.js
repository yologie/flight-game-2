// Chase-camera renderer. Everything is drawn with plain canvas paths from a
// pinhole projection: dusk sky and sun, sea, a flat-shaded island heightfield,
// runways with edge lights, glowing target rings, palms, and a built-up
// low-poly courier plane with a spinning prop and lit nav lights.

import { WORLD } from './config.js';
import { terrainHeight, RUNWAYS, landmarksNear, SUN } from './world.js';

const PALETTE = {
  skyTop: '#1d2447',
  skyMid: '#5a3d6e',
  skyLow: '#c65d3b',
  horizon: '#f2a65a',
  seaDeep: '#1c3a5e',
  seaNear: '#2a5a7a',
  fog: [242, 166, 90],
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

function mixColor(rgb, target, t) {
  return `rgb(${Math.round(lerp(rgb[0], target[0], t))},${Math.round(lerp(rgb[1], target[1], t))},${Math.round(lerp(rgb[2], target[2], t))})`;
}

function terrainColor(h, slope, dist) {
  let base;
  if (h < 3) base = [217, 160, 91]; // sand
  else if (h < 85) base = [104, 134, 62]; // grass
  else if (h < 175) base = [66, 98, 54]; // forest
  else if (h < 265) base = [116, 98, 84]; // rock
  else base = [168, 150, 134]; // pale peak
  const shade = clamp(0.62 + slope * 0.55, 0.45, 1.18);
  const lit = [base[0] * shade, base[1] * shade, base[2] * shade];
  const fogT = clamp((dist - 900) / 4200, 0, 0.82);
  return mixColor(lit, PALETTE.fog, fogT);
}

// Camera basis from heading/pitch/roll (roll damped so the horizon stays kind).
export function cameraFor(plane, mode, time) {
  const shakeAmp = plane.shake * 0.35;
  const shakeX = Math.sin(time * 47) * shakeAmp;
  const shakeY = Math.cos(time * 39) * shakeAmp;
  const fwd = {
    x: Math.sin(plane.heading) * Math.cos(plane.pitch),
    y: Math.sin(plane.pitch),
    z: -Math.cos(plane.heading) * Math.cos(plane.pitch),
  };
  let pos;
  let look;
  if (mode === 'cockpit') {
    pos = { x: plane.x + fwd.x * 2.2, y: plane.y + 1.7 + shakeY * 0.3, z: plane.z + fwd.z * 2.2 };
    look = { x: pos.x + fwd.x * 100, y: pos.y + fwd.y * 100, z: pos.z + fwd.z * 100 };
  } else {
    const back = 30;
    const up = 10.5;
    pos = {
      x: plane.x - fwd.x * back + shakeX,
      y: plane.y - fwd.y * back * 0.55 + up + shakeY,
      z: plane.z - fwd.z * back,
    };
    const ground = terrainHeight(pos.x, pos.z);
    if (pos.y < ground + 3.5) pos.y = ground + 3.5;
    look = { x: plane.x + fwd.x * 55, y: plane.y + fwd.y * 30 + 2, z: plane.z + fwd.z * 55 };
  }
  const f = norm(sub(look, pos));
  const worldUp = { x: Math.sin(plane.roll * 0.5) * Math.cos(plane.heading), y: 1, z: Math.sin(plane.roll * 0.5) * Math.sin(plane.heading) };
  const right = norm(cross(f, worldUp));
  const up = cross(right, f);
  return { pos, fwd: f, right, up };
}

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
function norm(v) {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

export function makeProjector(cam, width, height) {
  const focal = (height / 2) / Math.tan((62 * Math.PI) / 360);
  return function project(p) {
    const d = sub(p, cam.pos);
    const z = dot(d, cam.fwd);
    if (z < 2) return null;
    const x = dot(d, cam.right);
    const y = dot(d, cam.up);
    return { x: width / 2 + (x / z) * focal, y: height / 2 - (y / z) * focal, z, scale: focal / z };
  };
}

function drawSky(ctx, w, h, cam, project, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.42, PALETTE.skyMid);
  grad.addColorStop(0.68, PALETTE.skyLow);
  grad.addColorStop(0.82, PALETTE.horizon);
  grad.addColorStop(1, PALETTE.seaDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Early stars up top.
  ctx.fillStyle = 'rgba(255,244,214,0.8)';
  for (let i = 0; i < 90; i++) {
    const sx = ((i * 173.3) % w);
    const sy = ((i * 97.7) % (h * 0.34));
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.7 + i));
    ctx.globalAlpha = tw * (1 - sy / (h * 0.4));
    ctx.fillRect(sx, sy, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;

  // Sun disc and glow, placed by its world direction.
  const sunDir = {
    x: Math.sin(SUN.azimuth) * Math.cos(SUN.elevation),
    y: Math.sin(SUN.elevation),
    z: -Math.cos(SUN.azimuth) * Math.cos(SUN.elevation),
  };
  const sunPoint = {
    x: cam.pos.x + sunDir.x * 8000,
    y: cam.pos.y + sunDir.y * 8000,
    z: cam.pos.z + sunDir.z * 8000,
  };
  const sp = project(sunPoint);
  if (sp) {
    const glow = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 260);
    glow.addColorStop(0, 'rgba(255,214,140,0.95)');
    glow.addColorStop(0.18, 'rgba(255,166,88,0.55)');
    glow.addColorStop(1, 'rgba(255,140,66,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sp.x - 260, sp.y - 260, 520, 520);
    ctx.fillStyle = '#ffe3ae';
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drifting dusk clouds: soft ellipses seeded around the world.
  for (let i = 0; i < 18; i++) {
    const seed = i * 137.5;
    const cx = cam.pos.x + Math.sin(seed) * 4600 + ((time * 6 + seed * 10) % 900) - 450;
    const cz = cam.pos.z + Math.cos(seed * 1.7) * 4600;
    const cy = 640 + (i % 5) * 110;
    const p = project({ x: cx, y: cy, z: cz });
    if (!p || p.x < -300 || p.x > w + 300) continue;
    const cw = 90 * p.scale * 60;
    ctx.fillStyle = 'rgba(90,52,84,0.32)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, clamp(cw, 30, 190), clamp(cw * 0.15, 5, 26), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(242,140,90,0.22)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + clamp(cw * 0.05, 3, 10), clamp(cw * 0.92, 28, 175), clamp(cw * 0.09, 4, 16), 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSea(ctx, w, h, cam, project, time) {
  const R = WORLD.viewDistance;
  const corners = [
    { x: cam.pos.x - R, y: 0, z: cam.pos.z - R },
    { x: cam.pos.x + R, y: 0, z: cam.pos.z - R },
    { x: cam.pos.x + R, y: 0, z: cam.pos.z + R },
    { x: cam.pos.x - R, y: 0, z: cam.pos.z + R },
  ];
  const pts = corners.map(project);
  // Horizon line from the far edge midpoint; fill everything below it.
  const far = project({ x: cam.pos.x + cam.fwd.x * R, y: 0, z: cam.pos.z + cam.fwd.z * R });
  const horizonY = far ? clamp(far.y, 0, h) : h * 0.55;
  const grad = ctx.createLinearGradient(0, horizonY, 0, h);
  grad.addColorStop(0, '#7a4a63');
  grad.addColorStop(0.25, PALETTE.seaNear);
  grad.addColorStop(1, PALETTE.seaDeep);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(w, horizonY);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  void pts;

  // Sun glitter path on the water.
  ctx.strokeStyle = 'rgba(255,190,110,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 46; i++) {
    const dist = 260 + i * 95;
    const jitter = Math.sin(i * 91.7 + time * 1.7) * (30 + i * 7);
    const gx = cam.pos.x + Math.sin(SUN.azimuth) * dist + Math.cos(SUN.azimuth) * jitter;
    const gz = cam.pos.z - Math.cos(SUN.azimuth) * dist + Math.sin(SUN.azimuth) * jitter;
    const p = project({ x: gx, y: 0.4, z: gz });
    if (!p || p.x < 0 || p.x > w || p.y < horizonY) continue;
    const len = clamp(900 / dist * 26, 4, 60);
    ctx.globalAlpha = clamp(1.15 - dist / 4200, 0.08, 0.75);
    ctx.beginPath();
    ctx.moveTo(p.x - len / 2, p.y);
    ctx.lineTo(p.x + len / 2, p.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawTerrain(ctx, cam, project) {
  const sunVec = norm({
    x: Math.sin(SUN.azimuth),
    y: 0.55,
    z: -Math.cos(SUN.azimuth),
  });
  const layers = [
    { step: 360, radius: WORLD.viewDistance },
    { step: 120, radius: 1750 },
  ];
  for (const layer of layers) {
    const { step, radius } = layer;
    const cx = Math.round(cam.pos.x / step) * step;
    const cz = Math.round(cam.pos.z / step) * step;
    const n = Math.ceil(radius / step);
    const heights = new Map();
    const heightAt = (gx, gz) => {
      const key = gx * 100000 + gz;
      let v = heights.get(key);
      if (v === undefined) {
        v = terrainHeight(cx + gx * step, cz + gz * step);
        heights.set(key, v);
      }
      return v;
    };
    const tris = [];
    for (let gx = -n; gx < n; gx++) {
      for (let gz = -n; gz < n; gz++) {
        const wx = cx + (gx + 0.5) * step;
        const wz = cz + (gz + 0.5) * step;
        const dist = Math.hypot(wx - cam.pos.x, wz - cam.pos.z);
        if (dist > radius) continue;
        if (layer.step === 360 && dist < 1500) continue; // near layer covers it
        const h00 = heightAt(gx, gz);
        const h10 = heightAt(gx + 1, gz);
        const h01 = heightAt(gx, gz + 1);
        const h11 = heightAt(gx + 1, gz + 1);
        if (Math.max(h00, h10, h01, h11) < 0.4) continue; // open water
        tris.push({ gx, gz, h00, h10, h01, h11, dist });
      }
    }
    tris.sort((a, b) => b.dist - a.dist);
    for (const t of tris) {
      const x0 = cx + t.gx * step;
      const z0 = cz + t.gz * step;
      const corners = [
        { x: x0, y: Math.max(t.h00, -2), z: z0 },
        { x: x0 + step, y: Math.max(t.h10, -2), z: z0 },
        { x: x0 + step, y: Math.max(t.h11, -2), z: z0 + step },
        { x: x0, y: Math.max(t.h01, -2), z: z0 + step },
      ];
      const pts = corners.map(project);
      if (pts.some((p) => !p)) continue;
      if (pts.every((p) => p.x < -80) || pts.every((p) => p.x > ctx.canvas.width + 80)) continue;
      const avgH = (t.h00 + t.h10 + t.h01 + t.h11) / 4;
      // Slope shading from the height gradient against the sun.
      const gradX = (t.h10 + t.h11 - t.h00 - t.h01) / (2 * step);
      const gradZ = (t.h01 + t.h11 - t.h00 - t.h10) / (2 * step);
      const normal = norm({ x: -gradX, y: 1, z: -gradZ });
      const slope = dot(normal, sunVec);
      ctx.fillStyle = terrainColor(avgH, slope, t.dist);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function runwayCorners(rw) {
  const sin = Math.sin(rw.heading);
  const cos = Math.cos(rw.heading);
  const fwd = { x: sin, z: -cos };
  const right = { x: cos, z: sin };
  const corner = (along, across) => ({
    x: rw.x + fwd.x * along + right.x * across,
    y: rw.y + 0.6,
    z: rw.z + fwd.z * along + right.z * across,
  });
  return { corner, fwd, right };
}

function drawRunways(ctx, cam, project, destId, time) {
  for (const rw of Object.values(RUNWAYS)) {
    const dist = Math.hypot(rw.x - cam.pos.x, rw.z - cam.pos.z);
    if (dist > 4600) continue;
    const { corner } = runwayCorners(rw);
    const hl = rw.length / 2;
    const hw = rw.width / 2;
    const quad = [corner(-hl, -hw), corner(hl, -hw), corner(hl, hw), corner(-hl, hw)].map(project);
    if (quad.some((p) => !p)) continue;
    ctx.fillStyle = rw.id === destId ? '#4a4238' : '#3f3a36';
    ctx.beginPath();
    quad.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();

    // Centreline dashes and threshold bars.
    ctx.strokeStyle = 'rgba(255,240,200,0.85)';
    ctx.lineWidth = Math.max(1, quad[0].scale * 1.1);
    for (let a = -hl + 30; a < hl - 20; a += 55) {
      const p1 = project(corner(a, 0));
      const p2 = project(corner(a + 26, 0));
      if (!p1 || !p2) continue;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,240,200,0.9)';
    for (const end of [-hl + 8, hl - 8]) {
      for (let s = -3; s <= 3; s++) {
        const p = project(corner(end, s * hw * 0.24));
        if (!p) continue;
        const r = Math.max(1.2, p.scale * 2.4);
        ctx.fillRect(p.x - r / 2, p.y - r / 2, r, r * 0.5);
      }
    }
    // Edge lights, amber, brighter on the destination strip.
    const isDest = rw.id === destId;
    for (let a = -hl; a <= hl; a += 62) {
      for (const side of [-hw - 3, hw + 3]) {
        const p = project({ ...corner(a, side), y: rw.y + 1.6 });
        if (!p) continue;
        const r = clamp(p.scale * 1.5, 1, 5);
        ctx.fillStyle = isDest ? 'rgba(255,196,86,0.95)' : 'rgba(255,176,102,0.6)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (isDest) {
      // Light column so the strip reads from far off.
      const base = project({ x: rw.x, y: rw.y, z: rw.z });
      const top = project({ x: rw.x, y: rw.y + 260, z: rw.z });
      if (base && top) {
        const pulse = 0.35 + 0.2 * Math.sin(time * 2.4);
        const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
        grad.addColorStop(0, 'rgba(255,196,86,0)');
        grad.addColorStop(1, `rgba(255,196,86,${pulse})`);
        ctx.fillStyle = grad;
        const wHalf = clamp(base.scale * 9, 3, 26);
        ctx.fillRect(base.x - wHalf, top.y, wHalf * 2, base.y - top.y);
      }
    }
  }
}

function drawRings(ctx, project, route, ringIndex, time) {
  route.rings.forEach((ring, i) => {
    if (i < ringIndex) return; // already threaded
    const isNext = i === ringIndex;
    const prev = i === 0 ? { x: 0, y: ring.y, z: 250 } : route.rings[i - 1];
    const axis = norm({ x: ring.x - prev.x, y: ring.y - prev.y, z: ring.z - prev.z });
    const side = norm(cross(axis, { x: 0, y: 1, z: 0 }));
    const up = cross(side, axis);
    const radius = route.ringRadius * (isNext ? 1 + Math.sin(time * 3.2) * 0.03 : 1);
    const segments = 36;
    const pts = [];
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const p = {
        x: ring.x + (side.x * Math.cos(a) + up.x * Math.sin(a)) * radius,
        y: ring.y + (side.y * Math.cos(a) + up.y * Math.sin(a)) * radius,
        z: ring.z + (side.z * Math.cos(a) + up.z * Math.sin(a)) * radius,
      };
      pts.push(project(p));
    }
    if (pts.some((p) => !p)) return;
    const center = project(ring);
    const lineW = clamp(center.scale * (isNext ? 2.6 : 1.6), 1.5, 14);
    ctx.lineJoin = 'round';
    if (isNext) {
      ctx.strokeStyle = 'rgba(255,176,66,0.35)';
      ctx.lineWidth = lineW * 3.2;
      ctx.beginPath();
      pts.forEach((p, j) => (j === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    }
    ctx.strokeStyle = isNext ? '#ffc44d' : 'rgba(94,220,205,0.55)';
    ctx.lineWidth = lineW;
    ctx.beginPath();
    pts.forEach((p, j) => (j === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    // Chevrons on the next ring pointing through it.
    if (isNext && center) {
      ctx.fillStyle = 'rgba(255,220,140,0.9)';
      const bob = Math.sin(time * 3.2) * 4;
      ctx.beginPath();
      ctx.moveTo(center.x, center.y - 14 + bob);
      ctx.lineTo(center.x - 10, center.y - 26 + bob);
      ctx.lineTo(center.x + 10, center.y - 26 + bob);
      ctx.closePath();
      ctx.fill();
    }
  });
}

function drawLandmarks(ctx, cam, project) {
  const marks = landmarksNear(cam.pos.x, cam.pos.z, 1500);
  const drawn = [];
  for (const m of marks) {
    const p = project({ x: m.x, y: m.y, z: m.z });
    if (!p) continue;
    drawn.push({ m, p });
  }
  drawn.sort((a, b) => b.p.z - a.p.z);
  for (const { m, p } of drawn) {
    const s = p.scale * m.scale;
    if (m.kind === 'rock') {
      ctx.fillStyle = '#6e5f55';
      ctx.beginPath();
      ctx.moveTo(p.x - 7 * s, p.y);
      ctx.lineTo(p.x - 2 * s, p.y - 9 * s);
      ctx.lineTo(p.x + 5 * s, p.y - 6 * s);
      ctx.lineTo(p.x + 8 * s, p.y);
      ctx.closePath();
      ctx.fill();
    } else {
      // Palm: leaning trunk and a fan of fronds, dark against the dusk.
      const lean = 3.2 * s;
      const topY = p.y - 15 * s;
      ctx.strokeStyle = '#4a3826';
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo(p.x + lean * 0.4, p.y - 8 * s, p.x + lean, topY);
      ctx.stroke();
      ctx.strokeStyle = '#2f5230';
      ctx.lineWidth = Math.max(1, 1.3 * s);
      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2 + m.x;
        ctx.beginPath();
        ctx.moveTo(p.x + lean, topY);
        ctx.quadraticCurveTo(
          p.x + lean + Math.cos(a) * 7 * s, topY - 3.4 * s,
          p.x + lean + Math.cos(a) * 10 * s, topY + 2.6 * s,
        );
        ctx.stroke();
      }
    }
  }
}

// The courier plane as flat-shaded faces in local space: +Z nose, +X right
// wing, +Y up. Cream fuselage, ember-red wings and tail, glass canopy.
function planeFaces() {
  const cream = [238, 226, 198];
  const red = [196, 64, 44];
  const dark = [52, 48, 54];
  const glass = [120, 190, 220];
  const F = [];
  const quad = (a, b, c, d, color) => F.push({ pts: [a, b, c, d], color });
  const tri = (a, b, c, color) => F.push({ pts: [a, b, c], color });
  // Fuselage: nose (z 5.2) to tail (z -5.4), tapered box sections.
  const sec = [
    { z: 5.2, w: 0.55, top: 0.75, bot: -0.7 },
    { z: 2.4, w: 1.05, top: 1.25, bot: -1.0 },
    { z: -1.2, w: 1.0, top: 1.15, bot: -0.95 },
    { z: -4.2, w: 0.55, top: 0.8, bot: -0.5 },
    { z: -5.6, w: 0.22, top: 0.55, bot: -0.1 },
  ];
  for (let i = 0; i < sec.length - 1; i++) {
    const a = sec[i];
    const b = sec[i + 1];
    quad([a.w, a.top, a.z], [b.w, b.top, b.z], [b.w, b.bot, b.z], [a.w, a.bot, a.z], cream); // right
    quad([-b.w, b.top, b.z], [-a.w, a.top, a.z], [-a.w, a.bot, a.z], [-b.w, b.bot, b.z], cream); // left
    quad([-a.w, a.top, a.z], [a.w, a.top, a.z], [b.w, b.top, b.z], [-b.w, b.top, b.z], cream); // top
    quad([a.w, a.bot, a.z], [-a.w, a.bot, a.z], [-b.w, b.bot, b.z], [b.w, b.bot, b.z], dark); // belly
  }
  // Red cheatline stripe along both sides.
  quad([1.06, 0.25, 2.4], [1.01, 0.25, -1.2], [0.56, 0.2, -4.2], [1.06, -0.25, 2.4], red);
  quad([-1.01, 0.25, -1.2], [-1.06, 0.25, 2.4], [-1.06, -0.25, 2.4], [-0.56, 0.2, -4.2], red);
  // Canopy.
  quad([-0.62, 1.28, 1.9], [0.62, 1.28, 1.9], [0.55, 1.75, 0.2], [-0.55, 1.75, 0.2], glass);
  quad([0.62, 1.28, 1.9], [0.55, 1.75, 0.2], [0.5, 1.3, -1.1], [0.72, 1.18, -0.4], glass);
  quad([-0.55, 1.75, 0.2], [-0.62, 1.28, 1.9], [-0.72, 1.18, -0.4], [-0.5, 1.3, -1.1], glass);
  // Main wing (high wing) with slight dihedral, red tips.
  quad([-8.6, 1.75, 1.15], [8.6, 1.75, 1.15], [8.6, 1.75, -0.75], [-8.6, 1.75, -0.75], cream);
  quad([-8.6, 1.55, 1.15], [-8.6, 1.55, -0.75], [8.6, 1.55, -0.75], [8.6, 1.55, 1.15], dark);
  quad([6.4, 1.78, 1.15], [8.6, 1.78, 1.15], [8.6, 1.78, -0.75], [6.4, 1.78, -0.75], red);
  quad([-8.6, 1.78, 1.15], [-6.4, 1.78, 1.15], [-6.4, 1.78, -0.75], [-8.6, 1.78, -0.75], red);
  // Tailplane and fin.
  quad([-3.1, 0.75, -4.7], [3.1, 0.75, -4.7], [3.1, 0.75, -5.9], [-3.1, 0.75, -5.9], red);
  tri([0, 0.6, -3.9], [0, 2.5, -5.2], [0, 0.6, -5.9], red);
  // Wheels and struts.
  quad([-1.5, -1.0, 1.6], [-1.1, -1.0, 1.6], [-1.1, -2.1, 1.6], [-1.5, -2.1, 1.6], dark);
  quad([1.1, -1.0, 1.6], [1.5, -1.0, 1.6], [1.5, -2.1, 1.6], [1.1, -2.1, 1.6], dark);
  quad([-0.22, -0.6, 4.0], [0.22, -0.6, 4.0], [0.22, -1.9, 4.0], [-0.22, -1.9, 4.0], dark);
  return F;
}

const FACES = planeFaces();

function drawPlane(ctx, plane, project, time) {
  const fwd = {
    x: Math.sin(plane.heading) * Math.cos(plane.pitch),
    y: Math.sin(plane.pitch),
    z: -Math.cos(plane.heading) * Math.cos(plane.pitch),
  };
  const right0 = { x: Math.cos(plane.heading), y: 0, z: Math.sin(plane.heading) };
  const up0 = cross(right0, fwd);
  const cosR = Math.cos(plane.roll);
  const sinR = Math.sin(plane.roll);
  const right = {
    x: right0.x * cosR + up0.x * sinR,
    y: right0.y * cosR + up0.y * sinR,
    z: right0.z * cosR + up0.z * sinR,
  };
  const up = {
    x: up0.x * cosR - right0.x * sinR,
    y: up0.y * cosR - right0.y * sinR,
    z: up0.z * cosR - right0.z * sinR,
  };
  const toWorld = ([lx, ly, lz]) => ({
    x: plane.x + right.x * lx + up.x * ly + fwd.x * lz,
    y: plane.y + right.y * lx + up.y * ly + fwd.y * lz,
    z: plane.z + right.z * lx + up.z * ly + fwd.z * lz,
  });
  const sunVec = norm({ x: Math.sin(SUN.azimuth), y: 0.5, z: -Math.cos(SUN.azimuth) });
  const drawn = [];
  for (const face of FACES) {
    const world = face.pts.map(toWorld);
    const pts = world.map(project);
    if (pts.some((p) => !p)) continue;
    const depth = pts.reduce((s, p) => s + p.z, 0) / pts.length;
    const n = norm(cross(sub(world[1], world[0]), sub(world[2], world[0])));
    const shade = clamp(0.55 + Math.abs(dot(n, sunVec)) * 0.6, 0.4, 1.15);
    drawn.push({ pts, depth, color: mixColor([face.color[0] * shade, face.color[1] * shade, face.color[2] * shade], PALETTE.fog, 0) });
  }
  drawn.sort((a, b) => b.depth - a.depth);
  for (const d of drawn) {
    ctx.fillStyle = d.color;
    ctx.beginPath();
    d.pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
  }
  // Propeller: translucent disc plus two blurred blades.
  const hub = project(toWorld([0, 0.05, 5.45]));
  if (hub) {
    const r = hub.scale * 2.5;
    ctx.fillStyle = 'rgba(30,28,34,0.28)';
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,18,24,0.75)';
    ctx.lineWidth = Math.max(2, r * 0.14);
    for (const off of [0, Math.PI]) {
      const a = plane.propPhase + off;
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(hub.x + Math.cos(a) * r, hub.y + Math.sin(a) * r * 0.92);
      ctx.stroke();
    }
    ctx.fillStyle = '#c4402c';
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, Math.max(2, r * 0.16), 0, Math.PI * 2);
    ctx.fill();
  }
  // Nav lights: red port, green starboard, white tail strobe.
  const lights = [
    { at: [-8.6, 1.7, 0.2], color: '#ff4a3d' },
    { at: [8.6, 1.7, 0.2], color: '#3dff7a' },
  ];
  if (Math.sin(time * 6) > 0.55) lights.push({ at: [0, 0.7, -5.9], color: '#ffffff' });
  for (const light of lights) {
    const p = project(toWorld(light.at));
    if (!p) continue;
    ctx.fillStyle = light.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2, p.scale * 0.32), 0, Math.PI * 2);
    ctx.fill();
  }
}

// Simple particle pool for ring bursts, splashes and landing dust.
export function createParticles() {
  const pool = [];
  return {
    burst(x, y, z, color, count, spread) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = (0.3 + Math.random() * 0.7) * spread;
        pool.push({
          x, y, z,
          vx: Math.cos(a) * v, vy: Math.random() * spread * 0.7, vz: Math.sin(a) * v,
          life: 0.9 + Math.random() * 0.7, age: 0, color,
        });
      }
    },
    step(dt) {
      for (let i = pool.length - 1; i >= 0; i--) {
        const p = pool[i];
        p.age += dt;
        if (p.age > p.life) { pool.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= 9 * dt;
      }
    },
    draw(ctx, project) {
      for (const p of pool) {
        const s = project(p);
        if (!s) continue;
        ctx.globalAlpha = 1 - p.age / p.life;
        ctx.fillStyle = p.color;
        const r = clamp(s.scale * 0.55, 1, 7);
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}

export function renderScene(ctx, view) {
  const { width: w, height: h } = ctx.canvas;
  const cam = cameraFor(view.plane, view.cameraMode, view.time);
  const project = makeProjector(cam, w, h);
  drawSky(ctx, w, h, cam, project, view.time);
  drawSea(ctx, w, h, cam, project, view.time);
  drawTerrain(ctx, cam, project);
  drawRunways(ctx, cam, project, view.destRunwayId, view.time);
  drawLandmarks(ctx, cam, project);
  if (view.route) drawRings(ctx, project, view.route, view.ringIndex, view.time);
  if (view.particles) view.particles.draw(ctx, project);
  if (view.cameraMode !== 'cockpit') drawPlane(ctx, view.plane, project, view.time);
  else drawCockpitFrame(ctx, w, h, view.plane);
  return { cam, project };
}

// Cockpit view dressing: glareshield, nose and lit instrument glow at the
// bottom of the frame so the instruments read as flown, not pasted on.
function drawCockpitFrame(ctx, w, h, plane) {
  const baseY = h * 0.86;
  ctx.fillStyle = '#241d20';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, baseY + 26);
  ctx.quadraticCurveTo(w * 0.5, baseY - 34, w, baseY + 26);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  // Nose cowling centre.
  ctx.fillStyle = '#3a2c28';
  ctx.beginPath();
  ctx.moveTo(w * 0.42, baseY + 8);
  ctx.quadraticCurveTo(w * 0.5, baseY - 52, w * 0.58, baseY + 8);
  ctx.lineTo(w * 0.58, h);
  ctx.lineTo(w * 0.42, h);
  ctx.closePath();
  ctx.fill();
  // Prop blur arc over the nose.
  ctx.strokeStyle = 'rgba(24,20,26,0.35)';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.arc(w * 0.5, baseY - 30, 120, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  // Lit gauge dots on the panel.
  const gauges = ['#ffc44d', '#5edccd', '#ff8a5c', '#ffc44d', '#5edccd'];
  gauges.forEach((color, i) => {
    const gx = w * (0.3 + i * 0.1);
    const gy = baseY + 44 + Math.abs(i - 2) * 7;
    ctx.fillStyle = '#171216';
    ctx.beginPath();
    ctx.arc(gx, gy, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    const a = -2.2 + (plane.throttle * 2.6 + i * 0.35) % 3.4;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(a) * 13, gy + Math.sin(a) * 13);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(gx, gy, 2.4, 0, Math.PI * 2);
    ctx.fill();
  });
}
