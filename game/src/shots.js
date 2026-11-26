// The screenshot scenes behind ?shot=start|play|play2|end. Each one flies
// the real rules forward from a fresh world with the autopilot, so the frame
// is what a real flight looks like and the same seed always gives the same
// frame: start on the runway at sunset, play chasing the gold ring, end
// with the mission complete.
//
// The play scenes do not stop at a fixed second: they fly on until the
// first frame where the next ring is straight ahead, close, and the wings
// are near level — the frame a human would actually screenshot. A fixed
// second can land mid-turn, with the ring out of frame and the jet banked
// edge-on to the camera.
import { STEP, WORLD } from './config.js';
import { EVENT_CRASH, EVENT_WIN, angleDiff, angleTo } from './world.js';

function flyToBestFrame(world, minSeconds, maxSeconds) {
  const state = world.state;
  for (let i = 0; i < maxSeconds / STEP; i += 1) {
    const events = world.step(STEP, world.autopilot());
    if (events & EVENT_CRASH) break;
    if (state.status !== 'play') break;
    if (state.time < minSeconds) continue;
    const ring = world.nextRing();
    if (!ring) break;
    const p = state.plane;
    const dh = angleDiff(angleTo(p.x, p.z, ring.x, ring.z), p.heading);
    const dist = Math.hypot(ring.x - p.x, ring.y - p.y, ring.z - p.z);
    if (Math.abs(dh) < 0.08 && dist > 140 && dist < 300 && Math.abs(p.roll) < 0.3) break;
  }
}

export function stageShot(name, world) {
  const state = world.state;
  if (name === 'start') {
    world.reset();
    state.status = 'title';
    state.plane.x = 0;
    state.plane.y = WORLD.runwayY + 2;
    state.plane.z = 1500;
    state.plane.heading = 0;
    state.plane.speed = 0;
    state.plane.throttle = 0.55;
    return { screen: 'title', best: 0 };
  }
  if (name === 'end') {
    world.reset();
    // Fly the whole course on autopilot until the mission ends.
    for (let i = 0; i < 200 / STEP; i += 1) {
      const events = world.step(STEP, world.autopilot());
      if (events & (EVENT_WIN | EVENT_CRASH)) break;
      if (state.status !== 'play') break;
    }
    return { screen: state.status === 'win' ? 'win' : 'over', best: state.score };
  }
  // play: at least 8 s in, then the best frame. play2: at least 24 s in —
  // deeper in the valley, more rings banked, mountains closing in.
  world.reset();
  flyToBestFrame(world, name === 'play2' ? 24 : 8, name === 'play2' ? 60 : 40);
  return { screen: 'play', best: state.score };
}
