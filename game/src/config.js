// Neon Ridge Run — tuning, palette and course in one place.
// Sunset flight through a river valley: take off from the runway, chase
// 12 neon rings down the valley, land the score before the timer runs out.

export const STEP = 1 / 60;
export const GAME_TIME = 150; // seconds on the clock
export const RING_COUNT = 12;
export const RING_SCORE = 250;

export const PLANE = {
  minSpeed: 48, // m/s — below this the wing stops flying and she sinks
  cruiseSpeed: 95,
  maxSpeed: 150,
  boostSpeed: 185,
  accel: 26, // m/s per second toward the throttle target
  maxBank: 1.05, // radians of roll at full stick
  turnRate: 0.55, // heading change per second at full bank
  maxPitch: 0.5,
  climbSink: 7, // m/s sink when stalled
};

export const WORLD = {
  size: 4200, // terrain spans -2100..2100 on x and z
  bound: 2350, // soft boundary — "TURN BACK" beyond this (course ends z=-1980)
  waterLevel: 45,
  runwayY: 42,
};

// The course: take off from the runway (z ~ +1500) and fly north (-z)
// down the river valley. Every ring sits well clear of the terrain.
export const COURSE = [
  { x: 0, y: 95, z: 1180 },
  { x: -140, y: 130, z: 880 },
  { x: 170, y: 150, z: 560 },
  { x: -210, y: 140, z: 240 },
  { x: 90, y: 185, z: -80 },
  { x: -170, y: 165, z: -400 },
  { x: 210, y: 215, z: -720 },
  { x: -90, y: 190, z: -1020 },
  { x: 130, y: 235, z: -1300 },
  { x: -60, y: 210, z: -1560 },
  { x: 40, y: 180, z: -1780 },
  { x: 0, y: 150, z: -1980 },
];

export const PALETTE = {
  skyTop: '#1b1440',
  skyMid: '#5b2a6e',
  skyHorizon: '#ff7a3c',
  sun: '#ffd166',
  valley: '#3a7a44',
  valleyDry: '#7a7a3f',
  rock: '#5d5a66',
  snow: '#e8ecf5',
  river: '#2fa8d8',
  runway: '#23262e',
  runwayLine: '#f5f2e8',
  neonCyan: '#22e6ff',
  neonGold: '#ffc53d',
  neonPink: '#ff4d9d',
  hudText: '#eaf6ff',
  hudMuted: '#8fb8cc',
  panel: 'rgba(8, 18, 34, 0.72)',
  danger: '#ff4d5e',
};

export const BEST_KEY = 'neon-ridge-run.best';
