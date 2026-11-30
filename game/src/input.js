// Keyboard and pointer input. Held movement keys give a steering vector; one-shot presses
// (swing, eat, craft, refuel, pause, mute) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice. A mouse click swings
// the axe toward that point instead of the movement direction.

export const ACTION_SWING = 1;
export const ACTION_EAT = 2;
export const ACTION_TORCH = 4;
export const ACTION_FENCE = 8;
export const ACTION_BANDAGE = 16;
export const ACTION_REFUEL = 32;
export const ACTION_PAUSE = 64;
export const ACTION_MUTE = 128;
export const ACTION_CONFIRM = 256;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SWING = new Set(['Space', 'KeyE']);
const PAUSE = new Set(['KeyP', 'Escape']);
const CONFIRM = new Set(['Enter']);
const CRAFT_KEYS = { Digit1: ACTION_EAT, Digit2: ACTION_TORCH, Digit3: ACTION_FENCE, Digit4: ACTION_BANDAGE, KeyF: ACTION_REFUEL, KeyM: ACTION_MUTE };

export function createInput(target) {
  const held = { up: false, down: false, left: false, right: false };
  let actions = 0;
  /** Where the mouse last clicked, in canvas CSS pixels; the loop converts it to field space. */
  let clickPoint = null;

  function queue(code, repeat) {
    if (repeat) return;
    // Space both swings and confirms, so it starts the game from the title screen.
    if (SWING.has(code)) actions |= ACTION_SWING | ACTION_CONFIRM;
    else if (PAUSE.has(code)) actions |= ACTION_PAUSE;
    else if (CONFIRM.has(code)) actions |= ACTION_CONFIRM;
    else if (code in CRAFT_KEYS) actions |= CRAFT_KEYS[code];
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else {
      queue(event.code, event.repeat);
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    clickPoint = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    // A click both swings and confirms, so it starts the game from the title screen.
    actions |= ACTION_SWING | ACTION_CONFIRM;
  });

  return {
    /** Normalised movement vector from the held keys: {x, y} in [-1, 1]. */
    move() {
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      const len = Math.hypot(x, y);
      return len === 0 ? { x: 0, y: 0 } : { x: x / len, y: y / len };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click point (canvas CSS pixels), or null; cleared when taken. */
    takeClick() {
      const point = clickPoint;
      clickPoint = null;
      return point;
    },
  };
}
