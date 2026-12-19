// Flight instruments drawn over the scene: speed and altitude tapes, a
// heading compass strip, fuel/hull/throttle bars, a route minimap with wind,
// the objective banner and an off-screen target pointer. Amber-on-dark glass
// so it reads as lit instruments at dusk.

import { headingDegrees, compassPoint } from './aircraft.js';
import { objectiveText, targetPoint } from './missions.js';
import { RUNWAYS, terrainHeight } from './world.js';

const AMBER = '#ffc44d';
const TEAL = '#5edccd';
const PAPER = '#ffe9c4';
const PANEL = 'rgba(18,14,24,0.55)';

function panel(ctx, x, y, w, h, r = 10) {
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,77,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function tape(ctx, x, y, w, h, value, step, label, unit, format) {
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const pxPerUnit = h / (step * 6);
  const first = Math.floor((value - step * 3.2) / step) * step;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let v = first; v < value + step * 3.4; v += step) {
    if (v < 0) continue;
    const ty = y + h / 2 - (v - value) * pxPerUnit;
    ctx.strokeStyle = 'rgba(255,233,196,0.55)';
    ctx.beginPath();
    ctx.moveTo(x + 6, ty);
    ctx.lineTo(x + 16, ty);
    ctx.moveTo(x + w - 16, ty);
    ctx.lineTo(x + w - 6, ty);
    ctx.stroke();
    ctx.fillStyle = PAPER;
    ctx.fillText(String(Math.round(v)), x + w / 2, ty + 4);
  }
  ctx.restore();
  // Current value readout in the middle.
  ctx.fillStyle = '#171216';
  ctx.fillRect(x + 4, y + h / 2 - 15, w - 8, 30);
  ctx.strokeStyle = AMBER;
  ctx.strokeRect(x + 4, y + h / 2 - 15, w - 8, 30);
  ctx.fillStyle = AMBER;
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(format(value), x + w / 2, y + h / 2 + 7);
  ctx.fillStyle = PAPER;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText(`${label} ${unit}`, x + w / 2, y - 8);
}

function compassStrip(ctx, w, headingDeg) {
  const stripW = 380;
  const x = w / 2 - stripW / 2;
  const y = 14;
  panel(ctx, x, y, stripW, 44);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, stripW, 44);
  ctx.clip();
  const pxPerDeg = stripW / 90;
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
    const tx = w / 2 + (deg - headingDeg + (deg - headingDeg > 180 ? -360 : deg - headingDeg < -180 ? 360 : 0)) * pxPerDeg;
    if (tx < x || tx > x + stripW) continue;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? AMBER : 'rgba(255,233,196,0.5)';
    ctx.beginPath();
    ctx.moveTo(tx, y + 30);
    ctx.lineTo(tx, y + (major ? 18 : 24));
    ctx.stroke();
    if (major) {
      ctx.fillStyle = deg === 0 ? '#ff8a5c' : PAPER;
      ctx.fillText(compassPoint(deg), tx, y + 15);
    } else if (deg % 15 === 0) {
      ctx.fillStyle = 'rgba(255,233,196,0.75)';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText(String(deg / 10), tx, y + 15);
      ctx.font = '700 14px system-ui, sans-serif';
    }
  }
  ctx.restore();
  // Lubber line and digital heading.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 7, y + 44);
  ctx.lineTo(w / 2 + 7, y + 44);
  ctx.lineTo(w / 2, y + 34);
  ctx.closePath();
  ctx.fill();
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(headingDeg)).padStart(3, '0')}° ${compassPoint(headingDeg)}`, w / 2, y + 64);
}

function bar(ctx, x, y, w, label, frac, color, warnBelow) {
  ctx.fillStyle = PAPER;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 4);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x, y, w, 11);
  const low = frac < warnBelow;
  ctx.fillStyle = low ? '#ff5a3d' : color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), 11);
  ctx.strokeStyle = 'rgba(255,233,196,0.4)';
  ctx.strokeRect(x, y, w, 11);
}

function minimap(ctx, x, y, size, plane, state) {
  panel(ctx, x, y, size, size + 26);
  const scale = size / 9000;
  const toMap = (wx, wz) => ({
    x: x + size / 2 + (wx - plane.x) * scale,
    y: y + size / 2 + (wz - plane.z) * scale,
  });
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.clip();
  ctx.fillStyle = 'rgba(28,58,94,0.85)';
  ctx.fillRect(x, y, size, size);
  // Island blobs sampled from the heightfield.
  ctx.fillStyle = 'rgba(109,138,66,0.9)';
  const cell = 420;
  for (let gx = -11; gx <= 11; gx++) {
    for (let gz = -11; gz <= 11; gz++) {
      const wx = Math.round(plane.x / cell) * cell + gx * cell;
      const wz = Math.round(plane.z / cell) * cell + gz * cell;
      if (terrainHeight(wx, wz) < 3) continue;
      const p = toMap(wx, wz);
      ctx.beginPath();
      ctx.arc(p.x, p.y, cell * scale * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Route line: rings then destination.
  if (state) {
    ctx.strokeStyle = 'rgba(255,196,77,0.75)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    const start = toMap(plane.x, plane.z);
    ctx.moveTo(start.x, start.y);
    state.route.rings.slice(state.ringIndex).forEach((ring) => {
      const p = toMap(ring.x, ring.z);
      ctx.lineTo(p.x, p.y);
    });
    const dest = RUNWAYS[state.route.destRunway];
    const dp = toMap(dest.x, dest.z);
    ctx.lineTo(dp.x, dp.y);
    ctx.stroke();
    ctx.setLineDash([]);
    state.route.rings.forEach((ring, i) => {
      if (i < state.ringIndex) return;
      const p = toMap(ring.x, ring.z);
      ctx.strokeStyle = i === state.ringIndex ? AMBER : TEAL;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, i === state.ringIndex ? 6 : 4, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.fillStyle = AMBER;
    ctx.fillRect(dp.x - 5, dp.y - 2, 10, 4);
  }
  ctx.restore();
  // Plane marker, rotated to heading (map is north-up).
  const cx = x + size / 2;
  const cy = y + size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = PAPER;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PETA RUTE', x + size / 2, y + size + 18);
}

export function drawHud(ctx, view) {
  const { plane, state, wind, project, time } = view;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const headingDeg = headingDegrees(plane);
  const altitude = Math.max(0, plane.y - Math.max(terrainHeight(plane.x, plane.z), 0));
  const speedKmh = plane.speed * 3.6;

  compassStrip(ctx, w, headingDeg);
  tape(ctx, 22, h * 0.3, 76, h * 0.4, speedKmh, 40, 'KECEPATAN', 'km/j', (v) => String(Math.round(v)));
  tape(ctx, w - 98, h * 0.3, 76, h * 0.4, plane.y, 100, 'KETINGGIAN', 'm', (v) => String(Math.round(v)));

  // Vertical speed + radio altitude in a slim panel left of the minimap.
  panel(ctx, w - 332, h - 128, 118, 106);
  ctx.fillStyle = PAPER;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DI ATAS TANAH', w - 273, h - 104);
  ctx.fillStyle = altitude < 45 && !plane.onGround ? '#ff8a5c' : AMBER;
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(`${Math.round(altitude)} m`, w - 273, h - 76);
  const vs = plane.verticalSpeed;
  ctx.fillStyle = PAPER;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText('KECEPATAN VERTIKAL', w - 273, h - 54);
  ctx.fillStyle = vs < -6 ? '#ff5a3d' : TEAL;
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText(`${vs >= 0 ? '▲' : '▼'} ${Math.abs(vs).toFixed(1)} m/dtk`, w - 273, h - 32);

  // Objective, clock and score top-left.
  if (state) {
    panel(ctx, 22, 14, 330, 78);
    ctx.fillStyle = AMBER;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(objectiveText(state), 38, 40);
    const mins = Math.floor(state.time / 60);
    const secs = Math.floor(state.time % 60);
    ctx.fillStyle = PAPER;
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(`Waktu ${mins}:${String(secs).padStart(2, '0')}  ·  Par ${Math.floor(state.route.parTime / 60)}:${String(state.route.parTime % 60).padStart(2, '0')}`, 38, 63);
    ctx.fillText(`Skor ${state.score}`, 38, 83);
    // Wind readout top-right.
    panel(ctx, w - 212, 14, 190, 58);
    const windSpeed = Math.hypot(wind.x, wind.z);
    const windFrom = (Math.atan2(-wind.x, wind.z) * 180) / Math.PI;
    ctx.fillStyle = PAPER;
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText('ANGIN', w - 196, 36);
    ctx.fillStyle = windSpeed > 9 ? '#ff8a5c' : TEAL;
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(`${windSpeed.toFixed(0)} m/dtk dari ${String(Math.round((windFrom + 360) % 360)).padStart(3, '0')}°`, w - 196, 60);
  }

  // Fuel, hull, throttle bottom-left.
  panel(ctx, 22, h - 128, 218, 106);
  bar(ctx, 38, h - 96, 186, `BAHAN BAKAR ${Math.round(plane.fuel)}`, plane.fuel / 100, AMBER, 0.22);
  bar(ctx, 38, h - 66, 186, `BADAN PESAWAT ${Math.round(plane.hull)}`, plane.hull / 100, TEAL, 0.3);
  bar(ctx, 38, h - 36, 186, `GAS ${Math.round(plane.throttle * 100)}%`, plane.throttle, '#ff8a5c', -1);

  minimap(ctx, w - 196, h - 222, 174, plane, state);

  // Target marker with distance; arrow at screen edge when off-view.
  if (state && project) {
    const target = targetPoint(state);
    const dist = Math.hypot(target.x - plane.x, target.y - plane.y, target.z - plane.z);
    const p = project(target);
    const label = dist > 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`;
    if (p && p.x > 60 && p.x < w - 60 && p.y > 60 && p.y < h - 60) {
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 2;
      const r = 17 + Math.sin(time * 4) * 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = AMBER;
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, p.x, p.y - r - 8);
    } else {
      // Bearing relative to nose, shown as an edge arrow.
      const bearing = Math.atan2(target.x - plane.x, -(target.z - plane.z));
      let rel = bearing - plane.heading;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const ax = w / 2 + Math.sin(rel) * (w * 0.36);
      const ay = h * 0.3 - Math.cos(rel) * 40 + (target.y < plane.y ? 60 : -30);
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(rel);
      ctx.fillStyle = AMBER;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(11, 10);
      ctx.lineTo(0, 4);
      ctx.lineTo(-11, 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, ax, ay + 30);
    }
  }

  // Centre message and stall warning.
  if (state && state.message && state.time < state.messageUntil) {
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(state.message).width;
    panel(ctx, w / 2 - tw / 2 - 22, h * 0.18, tw + 44, 48, 12);
    ctx.fillStyle = PAPER;
    ctx.fillText(state.message, w / 2, h * 0.18 + 32);
  }
  if (plane.stalled && Math.sin(time * 9) > -0.2) {
    ctx.fillStyle = '#ff5a3d';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STALL — TURUNKAN HIDUNG', w / 2, h * 0.66);
  }
  if (plane.fuel < 15 && plane.fuel > 0 && Math.sin(time * 5) > 0) {
    ctx.fillStyle = '#ff8a5c';
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BAHAN BAKAR MENIPIS', w / 2, h * 0.72);
  }
}
