// Neon Ridge Run — boot and the one loop. Input is read every frame, the
// world advances in fixed 1/60 s steps, the renderer paints what is there
// and the DOM HUD reads the instruments. Four screens: title, play, paused
// and end (win / crashed / time up).
//
// ?seed=N fixes the valley. ?shot=start|play|end stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { EVENT_CRASH, EVENT_RING, EVENT_WIN, createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const hud = document.getElementById('hud');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

const $ = (id) => document.getElementById(id);
const hudAlt = $('hud-alt');
const hudSpd = $('hud-spd');
const hudHdg = $('hud-hdg');
const hudVsi = $('hud-vsi');
const hudScore = $('hud-score');
const hudTime = $('hud-time');
const hudRings = $('hud-rings');
const hudBest = $('hud-best');
const hudMsg = $('hud-msg');
const hudFlash = $('hud-flash');
const ringMarker = $('ring-marker');
const ringDist = $('ring-dist');
const horizonInner = $('horizon-inner');
const throttleFill = $('throttle-fill');
const boostFill = $('boost-fill');
const titleScreen = $('screen-title');
const pauseScreen = $('screen-pause');
const endScreen = $('screen-end');
const endTitle = $('end-title');
const endScore = $('end-score');
const endDetail = $('end-detail');
const titleBest = $('title-best');

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}
function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

// ---- Sound: everything synthesised, no audio files, no network. ----
const audio = {
  ctx: null, engine: null, engineGain: null, engineFilter: null, started: false,
  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 55;
      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.value = 82.5;
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 320;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      osc1.connect(this.engineFilter);
      osc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      osc1.start();
      osc2.start();
      this.engine = [osc1, osc2];
      this.started = true;
    } catch {
      this.ctx = null;
    }
  },
  setFlying(speed, throttle, on) {
    if (!this.ctx || !this.started) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(on ? 0.03 + throttle * 0.05 : 0, t, 0.2);
    this.engineFilter.frequency.setTargetAtTime(220 + speed * 3, t, 0.2);
    this.engine[0].frequency.setTargetAtTime(48 + speed * 0.55, t, 0.2);
    this.engine[1].frequency.setTargetAtTime(72 + speed * 0.8, t, 0.2);
  },
  chime() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [880, 1318.5].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.07 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.5);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t + i * 0.07);
      o.stop(t + i * 0.07 + 0.55);
    });
  },
  crash() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const len = 0.5;
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = 0.3;
    src.connect(g);
    g.connect(this.ctx.destination);
    src.start(t);
  },
};

function compass(heading) {
  const deg = ((heading * 180) / Math.PI % 360 + 360) % 360;
  const points = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return `${String(Math.round(deg)).padStart(3, '0')}° ${points[Math.round(deg / 22.5) % 16]}`;
}

function fmtTime(s) {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

function updateHUD(state, best) {
  const p = state.plane;
  hudAlt.textContent = `${Math.max(0, Math.round(p.y))} m`;
  hudSpd.textContent = `${Math.round(p.speed * 3.6)} km/h`;
  hudHdg.textContent = compass(p.heading);
  const vsi = Math.round(Math.sin(p.pitch) * p.speed);
  hudVsi.textContent = `${vsi >= 0 ? '+' : ''}${vsi} m/s`;
  hudScore.textContent = String(state.score).padStart(5, '0');
  hudTime.textContent = fmtTime(state.timeLeft);
  hudTime.classList.toggle('low', state.timeLeft < 30);
  hudRings.textContent = `RING ${state.ringsPassed} / ${state.rings.length}`;
  hudBest.textContent = `BEST ${Math.max(best, state.score)}`;
  hudMsg.textContent = state.status === 'play' && state.messageTime > 0 ? state.message : '';
  hudFlash.textContent = state.status === 'play' && state.ringFlash > 0 ? 'RING!' : '';
  horizonInner.style.transform = `rotate(${-p.roll}rad) translateY(${p.pitch * 60}px)`;
  throttleFill.style.height = `${p.throttle * 100}%`;
  boostFill.style.height = `${p.boost * 100}%`;
  const next = world.nextRing();
  if (next && state.status === 'play') {
    const proj = renderer.project(next.x, next.y, next.z);
    const d = Math.hypot(next.x - p.x, next.y - p.y, next.z - p.z);
    if (!proj.behind && proj.x > 40 && proj.x < window.innerWidth - 40 && proj.y > 40 && proj.y < window.innerHeight - 40) {
      ringMarker.style.display = 'block';
      ringMarker.style.left = `${proj.x}px`;
      ringMarker.style.top = `${proj.y}px`;
      ringDist.textContent = `${Math.round(d)} m`;
    } else {
      ringMarker.style.display = 'none';
    }
  } else {
    ringMarker.style.display = 'none';
  }
}

function showScreen(name) {
  titleScreen.classList.toggle('hidden', name !== 'title');
  pauseScreen.classList.toggle('hidden', name !== 'pause');
  endScreen.classList.toggle('hidden', name !== 'end');
  hud.classList.toggle('dim', name === 'title');
}

function runShot(name) {
  const scene = stageShot(name, world);
  const state = world.state;
  // Paint ~30 frames before declaring the shot ready: the chase camera
  // eases toward the jet over several frames, and the wingtip trails need
  // a few frames of history — two paints would leave the camera behind.
  let painted = 0;
  function paint() {
    // Snap the chase camera on the first paint: in shot mode the camera
    // starts 1.3 km from the staged plane, and a 30-frame ease would still
    // leave it tens of metres short, framing the jet off-centre.
    renderer.draw(state, scene.screen, 1 / 60, state.time || 16, painted === 0);
    updateHUD(state, scene.best);
    if (scene.screen === 'title') showScreen('title');
    else if (scene.screen === 'win' || scene.screen === 'over') {
      endTitle.textContent = scene.screen === 'win' ? 'MISSION COMPLETE' : state.crash ? 'CRASHED' : 'TIME UP';
      endScore.textContent = String(state.score).padStart(5, '0');
      endDetail.textContent = scene.screen === 'win'
        ? `ALL 12 RINGS · TIME BONUS BANKED`
        : `RINGS ${state.ringsPassed} / 12 · SCORE ${state.score}`;
      showScreen('end');
    } else showScreen('play');
    titleBest.textContent = `BEST ${scene.best}`;
    painted += 1;
    if (painted < 30) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = 'title';
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let simTime = 0;

  titleBest.textContent = `BEST ${best}`;
  showScreen('title');
  world.state.status = 'title';

  function announce(message) {
    statusEl.textContent = message;
  }

  function startGame() {
    audio.init();
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
    world.reset();
    screen = 'play';
    showScreen('play');
    announce('Flying. Chase the gold ring.');
  }

  function endGame(kind) {
    screen = 'end';
    const state = world.state;
    if (state.score > best) {
      best = state.score;
      saveBest(best);
    }
    endTitle.textContent = kind === 'win' ? 'MISSION COMPLETE' : kind === 'time' ? 'TIME UP' : 'CRASHED';
    endScore.textContent = String(state.score).padStart(5, '0');
    endDetail.textContent = kind === 'win'
      ? `ALL 12 RINGS · TIME BONUS +${Math.round(state.timeLeft) * 10}`
      : `RINGS ${state.ringsPassed} / 12 · BEST ${best}`;
    showScreen('end');
    announce(`${endTitle.textContent}. Score ${state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && screen !== 'title') startGame();
    else if (actions & ACTION_CONFIRM && (screen === 'title' || screen === 'end')) startGame();
    else if (actions & ACTION_PAUSE && screen === 'play') {
      screen = 'pause';
      showScreen('pause');
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === 'pause') {
      screen = 'play';
      showScreen('play');
      announce('Flying.');
    }
  }

  function step() {
    const state = world.state;
    const events = world.step(STEP, {
      steer: input.steer(),
      pitch: input.pitch(),
      throttle: input.throttle(),
      boost: input.boost() ? 1 : 0,
    });
    simTime += STEP;
    if (events & EVENT_RING) {
      const ring = state.rings[state.ringsPassed - 1];
      if (ring) renderer.burst(ring.x, ring.y, ring.z, 0xffc53d, 26, 70);
      audio.chime();
      announce(`Ring ${state.ringsPassed} of ${state.rings.length}. Score ${state.score}.`);
    }
    if (events & EVENT_CRASH) {
      if (state.crash) renderer.burst(state.crash.x, state.crash.y + 4, state.crash.z, 0xff5a3c, 34, 110);
      audio.crash();
      endGame('crash');
    } else if (events & EVENT_WIN) {
      endGame('win');
    } else if (state.status === 'over') {
      endGame('time');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === 'play') {
      while (accumulator >= STEP && screen === 'play') {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const state = world.state;
    renderer.draw(state, screen, 1 / 60, simTime);
    updateHUD(state, best);
    audio.setFlying(state.plane.speed, state.plane.throttle, screen === 'play');
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'pause';
      showScreen('pause');
      announce('Paused.');
    }
  });
  // Debug handle for play-tests: the live world state and screen.
  window.__game = { world, screen: () => screen };
  $('btn-start').addEventListener('click', startGame);
  $('btn-again').addEventListener('click', startGame);
  $('btn-resume').addEventListener('click', () => {
    screen = 'play';
    showScreen('play');
  });

  announce('Neon Ridge Run. Press Space or click Start to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
