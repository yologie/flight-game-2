// Screenshot presets: ?shot=1..4 places the plane in a composed moment of
// real gameplay (cover chase view, cockpit, final approach, route menu) so
// screenshots/ are honest renders of the game's own code.

import { ROUTES } from './config.js';
import { RUNWAYS } from './world.js';

function headingToward(from, to) {
  return Math.atan2(to.x - from.x, -(to.z - from.z));
}

export function shotPreset(search) {
  const match = /[?&]shot=([1-4])/.exec(search || '');
  if (!match) return null;
  const n = Number(match[1]);

  if (n === 1) {
    // Cover: chase view banking toward the second ring over the islands.
    const route = ROUTES[0];
    const plane = { x: 925, y: 318, z: -1515, speed: 66, throttle: 0.72, roll: 0.22, pitch: 0.05 };
    plane.heading = headingToward(plane, route.rings[1]);
    return { n, routeIndex: 0, ringIndex: 1, phase: 'rings', cameraMode: 'chase', plane, fuel: 88, hull: 100, time: 41, score: 400 };
  }
  if (n === 2) {
    // Cockpit over the lighthouse route, crosswind on the gauge.
    const route = ROUTES[1];
    const plane = { x: -1880, y: 300, z: -1960, speed: 74, throttle: 0.8, roll: -0.3, pitch: -0.04 };
    plane.heading = headingToward(plane, route.rings[2]);
    return { n, routeIndex: 1, ringIndex: 2, phase: 'rings', cameraMode: 'cockpit', plane, fuel: 47, hull: 92, time: 63, score: 800 };
  }
  if (n === 3) {
    // Final approach to Pulau Karang, strip lights ahead, gear down.
    const rw = RUNWAYS.karang;
    const back = 720;
    const plane = {
      x: rw.x - Math.sin(rw.heading) * back,
      y: rw.y + 112,
      z: rw.z + Math.cos(rw.heading) * back,
      heading: rw.heading,
      speed: 40, throttle: 0.34, roll: 0.04, pitch: -0.07,
    };
    return { n, routeIndex: 0, ringIndex: 5, phase: 'land', cameraMode: 'chase', plane, fuel: 36, hull: 100, time: 138, score: 2000 };
  }
  // Route menu with the plane parked on the home strip at dusk.
  const rw = RUNWAYS.home;
  const plane = { x: rw.x, y: rw.y + 1.6, z: rw.z + 190, heading: 0, speed: 0, throttle: 0.12, roll: 0, pitch: 0, onGround: true };
  return { n, routeIndex: 0, ringIndex: 0, phase: 'rings', cameraMode: 'chase', plane, fuel: 100, hull: 100, time: 0, score: 0, menu: true };
}
