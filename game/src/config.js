// Kurir Langit — shared tuning constants and the three delivery routes.
// World units are metres. Headings are radians, 0 = north (-Z), clockwise.

export const WORLD = {
  seaLevel: 0,
  ceiling: 900,
  viewDistance: 5200,
  terrainStep: 130,
};

export const PLANE = {
  maxSpeed: 92, // m/s at full throttle, level
  stallSpeed: 26,
  cruiseThrottle: 0.62,
  turnRate: 0.85, // rad/s at full bank
  pitchRate: 0.55, // rad/s
  rollRate: 2.4, // rad/s toward target bank
  maxBank: 1.05,
  maxPitch: 0.62,
  gravityPull: 26, // m/s^2 of speed traded in a climb/dive
  fuelBurn: 0.55, // units/s at full throttle (tank is 100)
  idleBurn: 0.05,
};

// Each route: start on the home strip, thread every ring in order, then land
// on the destination strip. Wind is a steady vector plus gusts; fuel and the
// clock are what turn a route into decisions.
export const ROUTES = [
  {
    id: 'senja',
    name: 'Rute Senja',
    brief: 'Antar paket obat ke Pulau Karang. Lima cincin panduan, angin ringan, mendarat sebelum gelap.',
    rings: [
      { x: 500, y: 210, z: -900 },
      { x: 1150, y: 300, z: -1750 },
      { x: 1750, y: 240, z: -2600 },
      { x: 2250, y: 330, z: -3450 },
      { x: 2650, y: 265, z: -4250 },
    ],
    ringRadius: 46,
    wind: { x: 2.5, z: 1.0, gust: 1.2 },
    fuel: 100,
    parTime: 150,
    destRunway: 'karang',
  },
  {
    id: 'kilat',
    name: 'Paket Kilat',
    brief: 'Suku cadang untuk mercusuar, diburu waktu. Angin silang kencang dan tangki tidak penuh.',
    rings: [
      { x: -650, y: 180, z: -850 },
      { x: -1500, y: 360, z: -1500 },
      { x: -2150, y: 230, z: -2350 },
      { x: -1650, y: 420, z: -3200 },
      { x: -2350, y: 260, z: -4050 },
      { x: -2950, y: 170, z: -4750 },
    ],
    ringRadius: 40,
    wind: { x: 7.5, z: -2.0, gust: 3.4 },
    fuel: 70,
    parTime: 135,
    destRunway: 'mercusuar',
  },
  {
    id: 'batu',
    name: 'Mendarat di Batu',
    brief: 'Landasan pendek di atas batu karang, cincin rendah di atas ombak, angin berembus tak menentu.',
    rings: [
      { x: 350, y: 120, z: -800 },
      { x: 450, y: 105, z: -1700 },
      { x: 650, y: 210, z: -2450 },
      { x: 1300, y: 110, z: -3300 },
      { x: 1750, y: 160, z: -4100 },
    ],
    ringRadius: 36,
    wind: { x: -4.5, z: 3.0, gust: 5.5 },
    fuel: 80,
    parTime: 145,
    destRunway: 'batu',
  },
];

export const SCORE = {
  ring: 400,
  smoothLanding: 900,
  roughLanding: 350,
  fuelLeftEach: 6,
  hullEach: 8,
  underParSecond: 12,
};

export const KEYS_HELP = [
  ['W / S atau ↑ / ↓', 'hidung naik / turun'],
  ['A / D atau ← / →', 'miring & belok'],
  ['Shift / Ctrl', 'gas naik / turun'],
  ['Mouse gerak', 'kemudi halus'],
  ['Roda mouse', 'gas'],
  ['Spasi', 'rem udara'],
  ['C', 'kamera kejar / kokpit'],
  ['P', 'jeda'],
  ['M', 'suara on/off'],
  ['Enter', 'mulai / ulangi'],
];
