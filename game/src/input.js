// Keyboard and mouse input, folded into one controls object the flight
// model reads each frame. Mouse position steers gently; keys override.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false, down: false };
  let wheelDelta = 0;
  const pressedOnce = new Set();

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (!keys.has(k)) pressedOnce.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('mouseleave', () => { mouse.active = false; });
  canvas.addEventListener('mousedown', () => { mouse.down = true; });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    wheelDelta += e.deltaY < 0 ? 0.09 : -0.09;
  }, { passive: false });

  const held = (...names) => names.some((n) => keys.has(n));

  return {
    mouse,
    // One-shot key presses since the last call (menu navigation, toggles).
    consumePresses() {
      const out = new Set(pressedOnce);
      pressedOnce.clear();
      return out;
    },
    readControls(dt) {
      let pitch = 0;
      let roll = 0;
      if (held('w', 'arrowup')) pitch += 1;
      if (held('s', 'arrowdown')) pitch -= 1;
      if (held('a', 'arrowleft')) roll -= 1;
      if (held('d', 'arrowright')) roll += 1;
      if (pitch === 0 && roll === 0 && mouse.active) {
        // Dead zone in the middle so the plane flies straight hands-off.
        const dz = (v) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88);
        roll = dz(mouse.x) * 0.85;
        pitch = -dz(mouse.y) * 0.8;
      }
      let throttleDelta = 0;
      if (held('shift')) throttleDelta += 0.55;
      if (held('control')) throttleDelta -= 0.55;
      if (wheelDelta !== 0) {
        throttleDelta += wheelDelta / Math.max(dt, 0.001);
        wheelDelta = 0;
      }
      return { pitch, roll, throttleDelta, brake: held(' ') };
    },
  };
}
