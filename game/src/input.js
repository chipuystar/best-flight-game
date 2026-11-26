// Keyboard + mouse. Held keys steer; one-shot presses (start, pause,
// restart) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const THROTTLE_UP = new Set(['ShiftLeft', 'ShiftRight', 'KeyE']);
const THROTTLE_DOWN = new Set(['ControlLeft', 'ControlRight', 'KeyQ']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const BOOST = new Set(['Space']);

export function createInput(canvas) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let thrUp = false;
  let thrDown = false;
  let boost = false;
  let actions = 0;
  // Mouse steer: -1..1 across the window, eased toward centre.
  let mouseX = 0;
  let mouseY = 0;
  let mouseActive = false;
  let lastMouseMove = 0;

  function onKeyDown(event) {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (THROTTLE_UP.has(event.code)) thrUp = true;
    else if (THROTTLE_DOWN.has(event.code)) thrDown = true;
    else if (CONFIRM.has(event.code)) {
      // Space is both "start the game" and "boost": confirm first, then
      // hold boost — checked before BOOST below, or Space would never start.
      if (!event.repeat) actions |= ACTION_CONFIRM;
      if (BOOST.has(event.code)) boost = true;
    } else if (BOOST.has(event.code)) boost = true;
    else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  }
  function onKeyUp(event) {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (THROTTLE_UP.has(event.code)) thrUp = false;
    else if (THROTTLE_DOWN.has(event.code)) thrDown = false;
    else if (BOOST.has(event.code)) boost = false;
  }
  function onBlur() {
    left = right = up = down = thrUp = thrDown = boost = false;
    mouseActive = false;
  }
  function onMouseMove(event) {
    mouseX = (event.clientX / window.innerWidth) * 2 - 1;
    mouseY = (event.clientY / window.innerHeight) * 2 - 1;
    mouseActive = true;
    lastMouseMove = performance.now();
  }
  function onPointerDown() {
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    // -1 left .. 1 right; mouse nudges the same axis when no key is held.
    steer() {
      const keys = (right ? 1 : 0) - (left ? 1 : 0);
      if (keys !== 0) return keys;
      if (mouseActive && performance.now() - lastMouseMove < 2500) {
        return Math.max(-1, Math.min(1, mouseX * 0.9));
      }
      return 0;
    },
    pitch() {
      const keys = (up ? 1 : 0) - (down ? 1 : 0);
      if (keys !== 0) return keys;
      if (mouseActive && performance.now() - lastMouseMove < 2500) {
        return Math.max(-1, Math.min(1, -mouseY * 0.7));
      }
      return 0;
    },
    throttle() {
      return (thrUp ? 1 : 0) - (thrDown ? 1 : 0);
    },
    boost() {
      return boost;
    },
    mouse() {
      return { x: mouseX, y: mouseY, active: mouseActive };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
