// Flight model: throttle, pitch and bank in; position, speed, fuel and hull
// out. Deliberately forgiving arcade physics with three honest pressures —
// stall at low speed, speed traded for height, and wind that pushes you off
// the line so throttle and turn discipline matter.

import { PLANE, WORLD } from './config.js';
import { terrainHeight, runwayAt } from './world.js';

export function newAircraft(start) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading || 0,
    pitch: 0, roll: 0,
    speed: start.speed || 0,
    throttle: start.throttle ?? 0,
    fuel: 100, hull: 100,
    verticalSpeed: 0,
    onGround: !!start.onGround,
    stalled: false,
    propPhase: 0,
    shake: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// controls: { pitch: -1..1 (pull up positive), roll: -1..1, throttleDelta,
//             brake: bool }
// wind: { x, z } current wind vector in m/s.
// Returns events: { touched, crashed, hardLanding, splashed } for the caller.
export function stepAircraft(plane, controls, wind, dt) {
  const events = {};
  plane.propPhase += dt * (6 + plane.throttle * 46);

  // Throttle lever.
  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;

  // Fuel burn: idle sip plus a throttle-proportional gulp.
  if (!plane.onGround || plane.throttle > 0.05) {
    plane.fuel = Math.max(0, plane.fuel - (PLANE.idleBurn + PLANE.fuelBurn * plane.throttle * plane.throttle) * dt);
  }

  // Attitude: bank chases the stick, pitch chases the stick, both damped.
  const authority = clamp(plane.speed / 45, 0.25, 1);
  const targetRoll = controls.roll * PLANE.maxBank;
  plane.roll += clamp(targetRoll - plane.roll, -PLANE.rollRate * dt, PLANE.rollRate * dt);
  const targetPitch = controls.pitch * PLANE.maxPitch;
  plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 2.6) * authority;

  // Turning comes from bank; a stalled wing barely answers.
  plane.stalled = !plane.onGround && plane.speed < PLANE.stallSpeed;
  const turnAuthority = plane.stalled ? 0.25 : clamp(plane.speed / 55, 0.35, 1);
  if (!plane.onGround) {
    plane.heading += Math.sin(plane.roll) * PLANE.turnRate * turnAuthority * dt;
  } else if (plane.speed > 8) {
    plane.heading += controls.roll * 0.35 * dt; // rudder steering on the roll
  }

  // Speed: engine pushes toward a throttle-set target, gravity trades
  // height for speed, drag and the air brake bleed it off.
  const engineTarget = plane.throttle * PLANE.maxSpeed;
  const engineRate = plane.onGround ? 0.16 : 0.22;
  plane.speed += (engineTarget - plane.speed) * Math.min(1, dt * engineRate * 3);
  if (!plane.onGround) {
    plane.speed -= Math.sin(plane.pitch) * PLANE.gravityPull * dt;
    plane.speed -= plane.speed * plane.speed * 0.000045 * dt * 60 * 0.016;
    if (controls.brake) plane.speed -= 14 * dt;
    if (Math.abs(plane.roll) > 0.7) plane.speed -= 3.5 * dt; // hard turn drag
  } else {
    plane.speed -= plane.speed * 0.12 * dt; // rolling friction
    if (controls.brake) plane.speed -= 16 * dt;
  }
  plane.speed = clamp(plane.speed, 0, PLANE.maxSpeed * 1.35);

  // Velocity from heading/pitch, plus wind drift once airborne.
  const cosP = Math.cos(plane.pitch);
  const vx = Math.sin(plane.heading) * cosP * plane.speed + (plane.onGround ? 0 : wind.x);
  const vz = -Math.cos(plane.heading) * cosP * plane.speed + (plane.onGround ? 0 : wind.z);
  let vy = Math.sin(plane.pitch) * plane.speed;
  if (plane.stalled) vy -= (PLANE.stallSpeed - plane.speed) * 0.55; // nose drops, sink builds
  if (plane.onGround) vy = 0;
  plane.verticalSpeed = lerp(plane.verticalSpeed, vy, Math.min(1, dt * 5));

  plane.x += vx * dt;
  plane.z += vz * dt;
  plane.y += vy * dt;
  if (plane.y > WORLD.ceiling) plane.y = WORLD.ceiling;

  // Ground contact.
  const ground = Math.max(terrainHeight(plane.x, plane.z), WORLD.seaLevel);
  const gearHeight = 1.6;
  // Liftoff: enough speed and a raised nose and the wing takes the weight.
  if (plane.onGround && plane.speed > PLANE.stallSpeed * 1.18 && plane.pitch > 0.07) {
    plane.onGround = false;
    plane.y = ground + gearHeight + 0.4;
    events.liftoff = true;
  }
  if (plane.y <= ground + gearHeight && !events.liftoff) {
    const sink = -plane.verticalSpeed;
    const strip = runwayAt(plane.x, plane.z);
    const overWater = terrainHeight(plane.x, plane.z) < 1;
    if (!plane.onGround) {
      events.touched = true;
      events.sink = sink;
      events.onRunway = !!strip;
      events.runway = strip ? strip.runway : null;
      if (overWater && sink > 4) {
        events.splashed = true;
        plane.hull = Math.max(0, plane.hull - 55);
      } else if (sink > 9 || Math.abs(plane.roll) > 0.55) {
        events.crashed = true;
        plane.hull = Math.max(0, plane.hull - 70);
      } else if (sink > 5.5) {
        events.hardLanding = true;
        plane.hull = Math.max(0, plane.hull - 22);
      } else if (!strip && plane.speed > 30) {
        events.roughField = true;
        plane.hull = Math.max(0, plane.hull - 12);
      }
    }
    plane.y = ground + gearHeight;
    plane.onGround = true;
    plane.pitch = lerp(plane.pitch, 0, Math.min(1, dt * 6));
    plane.roll = lerp(plane.roll, 0, Math.min(1, dt * 6));
    // Bumpy ground at speed chews the hull.
    if (!strip && plane.speed > 34) plane.hull = Math.max(0, plane.hull - dt * 9);
  } else if (plane.y > ground + gearHeight + 2.5 && plane.speed > PLANE.stallSpeed * 0.8) {
    plane.onGround = false;
  }

  // Camera shake from stall buffet and damage.
  plane.shake = plane.stalled ? 0.5 : Math.max(0, plane.shake - dt * 1.8);
  if (events.hardLanding || events.crashed) plane.shake = 1;
  return events;
}

export function headingDegrees(plane) {
  const deg = ((plane.heading * 180) / Math.PI) % 360;
  return (deg + 360) % 360;
}

export function compassPoint(deg) {
  const points = ['U', 'TL', 'T', 'TG', 'S', 'BD', 'B', 'BL'];
  return points[Math.round(deg / 45) % 8];
}
