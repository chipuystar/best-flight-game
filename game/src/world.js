// The flight model and the valley. Pure simulation — no DOM, no Three.js —
// so the screenshot stager can fly the same rules forward with an autopilot
// and land on the exact same frame every time.
import { COURSE, GAME_TIME, PLANE, RING_COUNT, RING_SCORE, STEP, WORLD } from './config.js';
import { makeNoise } from './random.js';

export const EVENT_RING = 1;
export const EVENT_CRASH = 2;
export const EVENT_WIN = 4;
export const EVENT_TIME = 8;

const noise = makeNoise(20261126);

// The river snakes down the valley floor.
export function riverX(z) {
  return 260 * Math.sin(z * 0.0009 + 1.3) + 90 * Math.sin(z * 0.0021 + 0.4);
}

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Height of the valley floor at (x, z). The runway strip is flattened to
// runway level and the river carves a channel through the floor.
export function terrainHeight(x, z) {
  const n = noise(x * 0.0011, z * 0.0011);
  let h = 62 + 88 * n;
  h += 150 * smoothstep(500, 1300, Math.abs(x)); // valley walls rise east/west
  h += 70 * smoothstep(900, 1800, -z); // high country far north
  h += 45 * smoothstep(1200, 1900, z); // hills behind the runway, south
  const riverD = Math.abs(x - riverX(z));
  if (riverD < 70) h = Math.min(h, 44 + riverD * 0.25); // river channel
  // Flatten the runway apron: |x| < 150, z in 1250..1750.
  const dx = Math.max(0, Math.abs(x) - 150);
  const dz = Math.max(0, Math.max(1250 - z, z - 1750));
  const d = Math.hypot(dx, dz);
  const flat = 1 - smoothstep(0, 260, d);
  return h * (1 - flat) + WORLD.runwayY * flat;
}

function angleTo(fromX, fromZ, toX, toZ) {
  // Heading convention: 0 faces -z (north); forward = (sin h, -cos h).
  // atan2(dx, -dz) gives the heading that faces (to - from).
  return Math.atan2(toX - fromX, -(toZ - fromZ));
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Exported for the screenshot stager: the heading that faces a target,
// and the wrapped difference between two headings.
export { angleTo, angleDiff };

export function createWorld(seed) {
  const state = {
    seed,
    status: 'title', // title | play | over | win
    time: 0,
    timeLeft: GAME_TIME,
    score: 0,
    combo: 0,
    ringsPassed: 0,
    ringFlash: 0, // seconds since the last ring, for the HUD pop
    message: '',
    messageTime: 0,
    plane: {
      x: 0, y: WORLD.runwayY + 2, z: 1500,
      heading: 0, pitch: 0, roll: 0,
      speed: 0, throttle: 0.55, boost: 0,
    },
    rings: COURSE.slice(0, RING_COUNT).map((r) => ({ ...r, passed: false })),
    crash: null,
  };

  function reset() {
    state.status = 'play';
    state.time = 0;
    state.timeLeft = GAME_TIME;
    state.score = 0;
    state.combo = 0;
    state.ringsPassed = 0;
    state.ringFlash = 0;
    state.message = '';
    state.messageTime = 0;
    state.crash = null;
    state.plane.x = 0;
    state.plane.y = WORLD.runwayY + 2;
    state.plane.z = 1500;
    state.plane.heading = 0;
    state.plane.pitch = 0;
    state.plane.roll = 0;
    state.plane.speed = 0;
    state.plane.throttle = 0.55;
    state.plane.boost = 0;
    for (const ring of state.rings) ring.passed = false;
  }

  function nextRing() {
    return state.rings.find((r) => !r.passed) ?? null;
  }

  // input: { steer: -1..1 (left..right), pitch: -1..1 (down..up),
  //          throttle: -1..1, boost: 0..1 }
  function step(dt, input) {
    if (state.status !== 'play') return 0;
    const p = state.plane;
    state.time += dt;
    state.timeLeft = Math.max(0, GAME_TIME - state.time);
    if (state.ringFlash > 0) state.ringFlash -= dt;
    if (state.messageTime > 0) state.messageTime -= dt;

    p.throttle = Math.max(0, Math.min(1, p.throttle + (input.throttle || 0) * dt * 0.7));
    p.boost = Math.max(0, Math.min(1, p.boost + ((input.boost ? 1 : 0) - p.boost) * dt * 2));
    const targetSpeed =
      PLANE.minSpeed + p.throttle * (PLANE.cruiseSpeed - PLANE.minSpeed) +
      (p.boost > 0.5 ? PLANE.boostSpeed - PLANE.cruiseSpeed : 0) * p.boost;
    p.speed += Math.max(-PLANE.accel * 1.6, Math.min(PLANE.accel, targetSpeed - p.speed)) * dt;

    const targetRoll = (input.steer || 0) * PLANE.maxBank;
    p.roll += (targetRoll - p.roll) * Math.min(1, dt * 5);
    const targetPitch = (input.pitch || 0) * PLANE.maxPitch;
    p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 4);

    p.heading += p.roll * PLANE.turnRate * dt * (0.35 + (p.speed / PLANE.cruiseSpeed) * 0.65);

    const stalled = p.speed < 52;
    const fx = Math.sin(p.heading);
    const fz = -Math.cos(p.heading);
    const flat = Math.cos(p.pitch) * p.speed;
    p.x += fx * flat * dt;
    p.z += fz * flat * dt;
    p.y += Math.sin(p.pitch) * p.speed * dt;
    if (stalled) p.y -= PLANE.climbSink * dt;
    if (p.y < WORLD.runwayY + 1.5 && p.speed < 30) p.y = WORLD.runwayY + 1.5;

    // Soft boundary: steer home when the valley ends.
    const distC = Math.hypot(p.x, p.z - 200);
    if (distC > WORLD.bound) {
      const home = angleTo(p.x, p.z, 0, 200);
      p.heading += angleDiff(home, p.heading) * Math.min(1, dt * 1.2);
      if (!state.message || state.message !== 'TURN BACK') {
        state.message = 'TURN BACK — VALLEY ENDS';
        state.messageTime = 2;
      }
    }
    if (stalled && p.y > terrainHeight(p.x, p.z) + 25) {
      state.message = 'STALL — THROTTLE UP';
      state.messageTime = 1;
    }

    // Ring passes: within 17 m of the ring centre.
    const ring = nextRing();
    let events = 0;
    if (ring) {
      const d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
      if (d < 17) {
        ring.passed = true;
        state.ringsPassed += 1;
        state.combo += 1;
        const gained = RING_SCORE + (state.combo - 1) * 50;
        state.score += gained;
        state.ringFlash = 1;
        state.message = `RING +${gained}`;
        state.messageTime = 1.4;
        events |= EVENT_RING;
        if (state.ringsPassed >= RING_COUNT) {
          state.score += Math.round(state.timeLeft) * 10; // time bonus
          state.status = 'win';
          return events | EVENT_WIN;
        }
      }
    }

    // Terrain contact. On the runway apron a slow plane is just rolling —
    // touching down or taking off — so hold her on the strip, no crash.
    // Anywhere else, hitting the ground at speed is a crash; a slow
    // touchdown off the strip just settles her on the dirt.
    const ground = terrainHeight(p.x, p.z);
    if (p.y <= ground + 2) {
      const onApron = Math.abs(p.x) < 140 && p.z > 1260 && p.z < 1740;
      if (onApron || p.speed <= 40) {
        p.y = ground + 2;
        if (!onApron) p.speed *= 1 - dt * 0.5;
      } else {
        state.status = 'over';
        state.crash = { x: p.x, y: ground + 2, z: p.z };
        events |= EVENT_CRASH;
        return events;
      }
    }
    if (state.timeLeft <= 0) {
      state.status = 'over';
      events |= EVENT_TIME;
      return events;
    }
    return events;
  }

  // Autopilot for the screenshot stager: steer and pitch toward the next
  // ring, throttle up, boost on the straights.
  function autopilot() {
    const p = state.plane;
    const ring = nextRing();
    if (!ring) return { steer: 0, pitch: 0, throttle: 0, boost: 0 };
    const wantHeading = angleTo(p.x, p.z, ring.x, ring.z);
    const dh = angleDiff(wantHeading, p.heading);
    const steer = Math.max(-1, Math.min(1, dh * 1.6));
    const dy = ring.y - p.y;
    const pitch = Math.max(-1, Math.min(1, dy * 0.03 + 0.12));
    const dist = Math.hypot(ring.x - p.x, ring.y - p.y, ring.z - p.z);
    // Boost only on a long straight run at the ring — not mid-turn, where
    // the extra speed just widens the turn and wastes the clock.
    const boost = dist > 400 && Math.abs(dh) < 0.25 ? 1 : 0;
    return { steer, pitch, throttle: dist > 120 ? 1 : 0.2, boost };
  }

  return { state, reset, step, nextRing, autopilot, terrainHeight };
}
