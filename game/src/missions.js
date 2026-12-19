// Route state machine: rings in order, then the landing. Owns the clock,
// the wind (steady vector plus slow gusts), scoring, and the objective line
// the HUD shows.

import { ROUTES, SCORE } from './config.js';
import { RUNWAYS } from './world.js';

export function startRoute(index, plane) {
  const route = ROUTES[index];
  plane.fuel = route.fuel;
  plane.hull = 100;
  return {
    index,
    route,
    ringIndex: 0,
    ringsHit: 0,
    time: 0,
    phase: 'rings', // rings -> land -> done | failed
    message: '',
    messageUntil: 0,
    score: 0,
    landingQuality: null,
    gustPhase: Math.random() * 100,
  };
}

export function currentWind(state) {
  const w = state.route.wind;
  const t = state.time + state.gustPhase;
  const gust = Math.sin(t * 0.35) * 0.6 + Math.sin(t * 1.13) * 0.4;
  return {
    x: w.x + gust * w.gust,
    z: w.z + Math.cos(t * 0.27) * w.gust * 0.7,
    gustStrength: Math.abs(gust) * w.gust,
  };
}

export function objectiveText(state) {
  if (state.phase === 'rings') {
    return `Cincin ${state.ringIndex + 1} dari ${state.route.rings.length} — ${state.route.name}`;
  }
  if (state.phase === 'land') {
    return `Mendarat di ${RUNWAYS[state.route.destRunway].name}`;
  }
  return '';
}

export function targetPoint(state) {
  if (state.phase === 'rings') return state.route.rings[state.ringIndex];
  const rw = RUNWAYS[state.route.destRunway];
  return { x: rw.x, y: rw.y + 30, z: rw.z };
}

// Advance the route. Returns event strings: 'ring', 'rings-done', 'landed',
// 'crashed', 'splashed', 'out-of-fuel' handled by caller via plane state.
export function stepRoute(state, plane, flightEvents, dt) {
  const events = [];
  if (state.phase === 'done' || state.phase === 'failed') return events;
  state.time += dt;

  if (state.phase === 'rings') {
    const ring = state.route.rings[state.ringIndex];
    const dx = plane.x - ring.x;
    const dy = plane.y - ring.y;
    const dz = plane.z - ring.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < state.route.ringRadius) {
      state.ringsHit += 1;
      state.ringIndex += 1;
      state.score += SCORE.ring;
      events.push('ring');
      if (state.ringIndex >= state.route.rings.length) {
        state.phase = 'land';
        events.push('rings-done');
        state.message = `Semua cincin kena! Mendarat di ${RUNWAYS[state.route.destRunway].name}.`;
      } else {
        state.message = `Cincin ${state.ringsHit} kena! +${SCORE.ring}`;
      }
      state.messageUntil = state.time + 2.6;
    }
  }

  if (flightEvents.crashed || flightEvents.splashed || plane.hull <= 0) {
    state.phase = 'failed';
    events.push(flightEvents.splashed ? 'splashed' : 'crashed');
    return events;
  }

  // A landing counts when the plane is rolling slowly on the destination
  // strip after every ring. Touching down early is fine — take off again.
  if (state.phase === 'land' && plane.onGround && plane.speed < 9) {
    const rw = RUNWAYS[state.route.destRunway];
    const dx = plane.x - rw.x;
    const dz = plane.z - rw.z;
    if (Math.sqrt(dx * dx + dz * dz) < rw.length / 2 + 40) {
      state.phase = 'done';
      const smooth = state.lastSink !== undefined && state.lastSink < 3.2;
      state.landingQuality = smooth ? 'mulus' : 'kasar';
      state.score += smooth ? SCORE.smoothLanding : SCORE.roughLanding;
      state.score += Math.round(plane.fuel) * SCORE.fuelLeftEach;
      state.score += Math.round(plane.hull) * SCORE.hullEach;
      if (state.time < state.route.parTime) {
        state.score += Math.round(state.route.parTime - state.time) * SCORE.underParSecond;
      }
      events.push('landed');
    }
  }
  if (flightEvents.touched) state.lastSink = flightEvents.sink;
  return events;
}

export function failReason(state, plane) {
  if (plane.hull <= 0) return 'Badan pesawat hancur.';
  if (plane.fuel <= 0 && plane.onGround) return 'Bahan bakar habis di tempat yang salah.';
  return 'Pesawat jatuh.';
}
