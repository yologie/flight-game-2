// Kurir Langit — a dusk package-courier flight game over an island chain.
// Fly the rings, mind the wind, fuel and hull, and put her down on the strip
// at the far end. This module owns the game state and the frame loop; the
// flight model, renderer, HUD, missions, input and audio live in their own
// files beside it.

import { ROUTES, KEYS_HELP } from './config.js';
import { RUNWAYS } from './world.js';
import { newAircraft, stepAircraft } from './aircraft.js';
import { createInput } from './input.js';
import { renderScene, createParticles } from './render.js';
import { drawHud } from './hud.js';
import { startRoute, stepRoute, currentWind, failReason } from './missions.js';
import { createAudio } from './audio.js';
import { shotPreset } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const particles = createParticles();

const game = {
  mode: 'menu', // menu | flying | paused | done | failed
  routeIndex: 0,
  plane: null,
  state: null,
  cameraMode: 'chase',
  time: 0,
  stallBeepAt: 0,
  endTitle: '',
  endLines: [],
};

function parkAtHome() {
  const rw = RUNWAYS.home;
  game.plane = newAircraft({ x: rw.x, y: rw.y + 1.6, z: rw.z + 220, heading: rw.heading, onGround: true });
  game.plane.throttle = 0.1;
}

function beginRoute(index) {
  game.routeIndex = index;
  parkAtHome();
  game.plane.throttle = 0;
  game.state = startRoute(index, game.plane);
  game.state.message = `${ROUTES[index].name}: gas penuh, lepas landas ke utara!`;
  game.state.messageUntil = 4;
  game.mode = 'flying';
  audio.unlock();
}

function applyShot(preset) {
  game.routeIndex = preset.routeIndex;
  game.plane = newAircraft(preset.plane);
  Object.assign(game.plane, preset.plane);
  game.plane.fuel = preset.fuel;
  game.plane.hull = preset.hull;
  game.state = startRoute(preset.routeIndex, game.plane);
  game.plane.fuel = preset.fuel; // startRoute resets to the route tank
  game.plane.hull = preset.hull;
  game.state.ringIndex = preset.ringIndex;
  game.state.ringsHit = preset.ringIndex;
  game.state.phase = preset.phase;
  game.state.time = preset.time;
  game.state.score = preset.score;
  game.cameraMode = preset.cameraMode;
  game.mode = preset.menu ? 'menu' : 'flying';
  if (preset.menu) parkAtHome();
}

function endRoute(won) {
  game.mode = won ? 'done' : 'failed';
  const s = game.state;
  if (won) {
    game.endTitle = 'Paket Terkirim!';
    game.endLines = [
      `Pendaratan ${s.landingQuality} di ${RUNWAYS[s.route.destRunway].name}.`,
      `Cincin ${s.ringsHit}/${s.route.rings.length} · Waktu ${formatTime(s.time)} · Bahan bakar sisa ${Math.round(game.plane.fuel)}`,
      `Skor akhir ${s.score}`,
    ];
    audio.landed();
  } else {
    game.endTitle = 'Sortie Berakhir';
    game.endLines = [
      failReason(s, game.plane),
      `Cincin ${s.ringsHit}/${s.route.rings.length} · Skor ${s.score}`,
    ];
    audio.thud();
  }
}

function formatTime(t) {
  return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
}

function handlePresses() {
  const presses = input.consumePresses();
  if (presses.size) audio.unlock();
  for (const key of presses) {
    if (key === 'm') audio.toggleMute();
    if (key === 'c' && game.mode === 'flying') {
      game.cameraMode = game.cameraMode === 'chase' ? 'cockpit' : 'chase';
    }
    if (key === 'p' && (game.mode === 'flying' || game.mode === 'paused')) {
      game.mode = game.mode === 'flying' ? 'paused' : 'flying';
    }
    if (game.mode === 'menu') {
      if (key === '1' || key === '2' || key === '3') game.routeIndex = Number(key) - 1;
      if (key === 'arrowleft' || key === 'a') game.routeIndex = (game.routeIndex + ROUTES.length - 1) % ROUTES.length;
      if (key === 'arrowright' || key === 'd') game.routeIndex = (game.routeIndex + 1) % ROUTES.length;
      if (key === 'enter') beginRoute(game.routeIndex);
    } else if (game.mode === 'done' || game.mode === 'failed') {
      if (key === 'enter' || key === 'r') beginRoute(game.routeIndex);
      if (key === 'escape') { game.mode = 'menu'; parkAtHome(); }
    } else if (game.mode === 'flying' && key === 'escape') {
      game.mode = 'menu';
      parkAtHome();
    }
  }
}

canvas.addEventListener('click', (e) => {
  audio.unlock();
  if (game.mode !== 'menu') return;
  const r = canvas.getBoundingClientRect();
  const mx = ((e.clientX - r.left) / r.width) * canvas.width;
  const my = ((e.clientY - r.top) / r.height) * canvas.height;
  ROUTES.forEach((route, i) => {
    const card = routeCardRect(i);
    if (mx > card.x && mx < card.x + card.w && my > card.y && my < card.y + card.h) {
      if (game.routeIndex === i) beginRoute(i);
      else game.routeIndex = i;
    }
  });
});

function routeCardRect(i) {
  const w = canvas.width;
  const cardW = Math.min(330, w * 0.28);
  const gap = 22;
  const total = cardW * 3 + gap * 2;
  return { x: w / 2 - total / 2 + i * (cardW + gap), y: canvas.height * 0.52, w: cardW, h: 196 };
}

function step(dt) {
  game.time += dt;
  handlePresses();
  particles.step(dt);

  if (game.mode === 'menu') {
    game.plane.propPhase += dt * 9;
    audio.update(game.plane, false);
    return;
  }
  if (game.mode !== 'flying') {
    audio.update(game.plane, false);
    return;
  }

  const wind = currentWind(game.state);
  const controls = input.readControls(dt);
  const flightEvents = stepAircraft(game.plane, controls, wind, dt);
  const routeEvents = stepRoute(game.state, game.plane, flightEvents, dt);

  for (const ev of routeEvents) {
    if (ev === 'ring') {
      const ring = game.state.route.rings[game.state.ringIndex - 1];
      particles.burst(ring.x, ring.y, ring.z, '#ffc44d', 42, 26);
      audio.ringChime();
    }
    if (ev === 'rings-done') audio.ringsDone();
    if (ev === 'landed') endRoute(true);
    if (ev === 'crashed' || ev === 'splashed') {
      particles.burst(game.plane.x, game.plane.y + 2, game.plane.z, ev === 'splashed' ? '#bfe6ff' : '#ff8a5c', 70, 20);
      endRoute(false);
    }
  }
  if (flightEvents.touched && game.mode === 'flying') {
    particles.burst(game.plane.x, game.plane.y, game.plane.z, '#d9c8a8', 26, 11);
    if (flightEvents.hardLanding) {
      game.state.message = 'Pendaratan keras! Badan pesawat rusak.';
      game.state.messageUntil = game.state.time + 2.6;
      audio.thud();
    }
  }
  if (game.plane.stalled && game.time - game.stallBeepAt > 0.9) {
    game.stallBeepAt = game.time;
    audio.stallWarn();
  }
  if (game.plane.fuel <= 0 && game.plane.onGround && game.plane.speed < 4 && game.mode === 'flying') {
    game.state.phase = 'failed';
    endRoute(false);
  }
  audio.update(game.plane, true);
}

function drawMenu() {
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = 'rgba(16,12,26,0.34)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9c4';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('KURIR LANGIT', w / 2, h * 0.17);
  ctx.fillStyle = '#ffc44d';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Antar paket antar pulau sebelum gelap — cincin, angin, bahan bakar, dan landasan pendek.', w / 2, h * 0.17 + 38);
  ctx.fillStyle = 'rgba(255,233,196,0.9)';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Pilih rute (1/2/3 atau klik), lalu Enter untuk lepas landas. Klik dua kali kartu untuk langsung terbang.', w / 2, h * 0.17 + 68);

  ROUTES.forEach((route, i) => {
    const card = routeCardRect(i);
    const selected = i === game.routeIndex;
    ctx.fillStyle = selected ? 'rgba(58,38,30,0.92)' : 'rgba(18,14,24,0.78)';
    ctx.beginPath();
    ctx.roundRect(card.x, card.y, card.w, card.h, 14);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffc44d' : 'rgba(255,233,196,0.35)';
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffc44d';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${route.name}`, card.x + 20, card.y + 40);
    ctx.fillStyle = '#ffe9c4';
    ctx.font = '500 15px system-ui, sans-serif';
    wrapText(route.brief, card.x + 20, card.y + 70, card.w - 40, 21);
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = '#5edccd';
    const windSpeed = Math.hypot(route.wind.x, route.wind.z).toFixed(0);
    ctx.fillText(`${route.rings.length} cincin · angin ${windSpeed} m/dtk · tangki ${route.fuel}`, card.x + 20, card.y + card.h - 42);
    ctx.fillStyle = 'rgba(255,233,196,0.85)';
    ctx.fillText(`Par ${formatTime(route.parTime)} · mendarat di ${RUNWAYS[route.destRunway].name}`, card.x + 20, card.y + card.h - 18);
  });

  // Controls card.
  const helpW = 560;
  const helpX = w / 2 - helpW / 2;
  const helpY = h * 0.52 + 210;
  ctx.fillStyle = 'rgba(18,14,24,0.72)';
  ctx.beginPath();
  ctx.roundRect(helpX, helpY, helpW, 132, 12);
  ctx.fill();
  ctx.font = '600 14px system-ui, sans-serif';
  KEYS_HELP.forEach(([key, what], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = helpX + 26 + col * 282;
    const y = helpY + 30 + row * 21;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffc44d';
    ctx.fillText(key, x, y);
    ctx.fillStyle = '#ffe9c4';
    ctx.fillText(what, x + 118, y);
  });
}

function wrapText(text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}

function drawEndCard() {
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = 'rgba(16,12,26,0.45)';
  ctx.fillRect(0, 0, w, h);
  const cardW = 620;
  const cardH = 250;
  const x = w / 2 - cardW / 2;
  const y = h / 2 - cardH / 2;
  ctx.fillStyle = 'rgba(24,18,32,0.94)';
  ctx.beginPath();
  ctx.roundRect(x, y, cardW, cardH, 16);
  ctx.fill();
  ctx.strokeStyle = game.mode === 'done' ? '#5edccd' : '#ff8a5c';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9c4';
  ctx.font = '800 42px system-ui, sans-serif';
  ctx.fillText(game.endTitle, w / 2, y + 66);
  ctx.font = '600 18px system-ui, sans-serif';
  game.endLines.forEach((line, i) => ctx.fillText(line, w / 2, y + 112 + i * 30));
  ctx.fillStyle = '#ffc44d';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Enter — terbang lagi rute ini · Esc — pilih rute lain', w / 2, y + cardH - 26);
}

function draw() {
  const wind = game.state ? currentWind(game.state) : { x: 0, z: 0 };
  const { project } = renderScene(ctx, {
    plane: game.plane,
    cameraMode: game.cameraMode,
    time: game.time,
    route: game.mode === 'menu' ? null : game.state.route,
    ringIndex: game.state ? game.state.ringIndex : 0,
    destRunwayId: game.state && game.state.phase === 'land' ? game.state.route.destRunway : null,
    particles,
  });
  drawHud(ctx, { plane: game.plane, state: game.mode === 'menu' ? null : game.state, wind, project, time: game.time });
  if (game.mode === 'menu') drawMenu();
  if (game.mode === 'done' || game.mode === 'failed') drawEndCard();
  if (game.mode === 'paused') {
    ctx.fillStyle = 'rgba(16,12,26,0.5)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffe9c4';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JEDA — P untuk lanjut', canvas.width / 2, canvas.height / 2);
  }
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

const preset = shotPreset(window.location.search);
if (preset) {
  applyShot(preset);
  // A few warm-up frames so particles, prop and HUD settle before capture.
  for (let i = 0; i < 8; i++) { game.time += 1 / 30; draw(); }
  window.__shotReady = true;
} else {
  parkAtHome();
  game.state = startRoute(0, game.plane);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!preset) step(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
