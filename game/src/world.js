// The archipelago: island heightfield, runways carved flat into it, and the
// lookup every other system uses to ask "how high is the ground here?".

import { WORLD } from './config.js';

// Island bumps: centre, radius, peak height. Overlapping bumps make ridges.
const ISLANDS = [
  { x: 0, z: 500, r: 1500, h: 150 }, // home island, strip on its north shore
  { x: -1700, z: -600, r: 1100, h: 260 },
  { x: 1600, z: -1400, r: 1250, h: 320 },
  { x: -600, z: -2400, r: 1000, h: 210 },
  { x: 2400, z: -3200, r: 1150, h: 280 },
  { x: -2600, z: -3300, r: 1200, h: 300 },
  { x: 3050, z: -4900, r: 1300, h: 190 }, // Pulau Karang
  { x: -3350, z: -5400, r: 1250, h: 240 }, // mercusuar island
  { x: 2150, z: -4900, r: 700, h: 120 }, // batu karang, short strip
  { x: 300, z: -4300, r: 900, h: 170 },
  { x: -1200, z: -5200, r: 1050, h: 230 },
  { x: 4200, z: -1800, r: 1100, h: 260 },
  { x: -4300, z: -1600, r: 1150, h: 290 },
  { x: 900, z: 1900, r: 1200, h: 200 },
  { x: -2400, z: 1500, r: 1000, h: 180 },
];

// Runways: centre, heading (rad), length, width, surface height. The terrain
// is flattened toward the surface near each strip so landings read cleanly.
export const RUNWAYS = {
  home: { id: 'home', name: 'Pangkalan Senja', x: 0, z: 250, heading: 0, length: 620, width: 46, y: 26 },
  karang: { id: 'karang', name: 'Pulau Karang', x: 2900, z: -4950, heading: 0.5, length: 560, width: 44, y: 34 },
  mercusuar: { id: 'mercusuar', name: 'Mercusuar', x: -3200, z: -5450, heading: -0.35, length: 520, width: 42, y: 40 },
  batu: { id: 'batu', name: 'Batu Karang', x: 2050, z: -4950, heading: 0.22, length: 340, width: 34, y: 30 },
};

function hashNoise(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function smoothNoise(x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hashNoise(xi, zi);
  const b = hashNoise(xi + 1, zi);
  const c = hashNoise(xi, zi + 1);
  const d = hashNoise(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function islandHeight(x, z) {
  let h = -14; // sea floor
  for (const isl of ISLANDS) {
    const dx = x - isl.x;
    const dz = z - isl.z;
    const d2 = (dx * dx + dz * dz) / (isl.r * isl.r);
    if (d2 < 4) h += isl.h * Math.exp(-d2 * 1.9);
  }
  if (h > 2) {
    // Craggy detail only above the waterline, scaled by altitude.
    const detail = smoothNoise(x / 260, z / 260) * 26 + smoothNoise(x / 90, z / 90) * 8;
    h += detail * Math.min(1, h / 120);
  }
  return h;
}

// Distance along/across a runway's axis for a world point.
export function runwayFrame(rw, x, z) {
  const dx = x - rw.x;
  const dz = z - rw.z;
  const sin = Math.sin(rw.heading);
  const cos = Math.cos(rw.heading);
  return {
    along: dx * sin - dz * cos, // + toward the far threshold (heading dir)
    across: dx * cos + dz * sin,
  };
}

export function terrainHeight(x, z) {
  let h = islandHeight(x, z);
  for (const rw of Object.values(RUNWAYS)) {
    const f = runwayFrame(rw, x, z);
    const halfL = rw.length / 2 + 880;
    const halfW = rw.width / 2 + 300;
    if (Math.abs(f.along) < halfL && Math.abs(f.across) < halfW) {
      const tAlong = 1 - Math.abs(f.along) / halfL;
      const tAcross = 1 - Math.abs(f.across) / halfW;
      const t = Math.min(1, Math.min(tAlong, tAcross) * 2.6);
      h = h + (rw.y - h) * (t * t * (3 - 2 * t));
    }
  }
  return h;
}

export function runwayAt(x, z) {
  for (const rw of Object.values(RUNWAYS)) {
    const f = runwayFrame(rw, x, z);
    if (Math.abs(f.along) <= rw.length / 2 && Math.abs(f.across) <= rw.width / 2) {
      return { runway: rw, along: f.along, across: f.across };
    }
  }
  return null;
}

// Scattered palms/rocks/lamps as cheap landmarks, seeded so every visit to a
// spot looks the same. Only above-water points survive.
export function landmarksNear(cx, cz, radius) {
  const out = [];
  const cell = 180;
  const x0 = Math.floor((cx - radius) / cell);
  const x1 = Math.floor((cx + radius) / cell);
  const z0 = Math.floor((cz - radius) / cell);
  const z1 = Math.floor((cz + radius) / cell);
  for (let gx = x0; gx <= x1; gx++) {
    for (let gz = z0; gz <= z1; gz++) {
      const n = hashNoise(gx * 3.7, gz * 9.1);
      if (n < 0.42) continue;
      const x = gx * cell + hashNoise(gx, gz) * cell;
      const z = gz * cell + hashNoise(gz, gx) * cell;
      const y = terrainHeight(x, z);
      if (y < 3 || y > 210) continue;
      if (runwayAt(x, z)) continue;
      out.push({ x, y, z, kind: n > 0.86 ? 'rock' : 'palm', scale: 0.8 + hashNoise(gx * 7, gz * 5) * 0.9 });
    }
  }
  return out;
}

export const SUN = { azimuth: -0.9, elevation: 0.16 }; // low in the west-northwest
export { WORLD };
