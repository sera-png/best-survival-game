// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is there.
// The game moves between five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the world's pattern. ?shot=start|play|night|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. window.__game exposes the live state for play-testing.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_CRAFT, EVENT_DAWN, EVENT_EAT, EVENT_FIRE_OUT, EVENT_HURT, EVENT_KILL, EVENT_NIGHT, EVENT_OVER, EVENT_PICKUP, EVENT_SWING_HIT, EVENT_WIN } from './world.js';
import {
  ACTION_BANDAGE, ACTION_CONFIRM, ACTION_EAT, ACTION_FENCE, ACTION_MUTE, ACTION_PAUSE, ACTION_REFUEL, ACTION_SWING, ACTION_TORCH, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

/** The live game, exposed so a play-test can read and poke it. */
window.__game = { state: world.state, world, audio, seed };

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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, audio.isMuted());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Gather by day, survive the night.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (won) audio.win();
    else audio.lose();
    announce(won ? `You survived! Score ${world.state.score}.` : `Game over. Score ${world.state.score}. Best ${best}.`);
  }

  /** Turn world events into sounds and announcements. */
  function react(events) {
    if (events & EVENT_SWING_HIT) audio.chop();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_HURT) audio.hurt();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_KILL) audio.hit();
    if (events & EVENT_NIGHT) {
      audio.dusk();
      audio.wolf();
      announce(`Night ${world.state.day} — the wolves are coming. Stay in the firelight!`);
    }
    if (events & EVENT_DAWN) {
      audio.dawn();
      announce(`Day ${world.state.day} dawns. You survived the night.`);
    }
    if (events & EVENT_FIRE_OUT) {
      announce('The campfire went out! Press F near it with 2 wood to relight.');
    }
  }

  /** Confirm/pause/mute from this frame's presses; the rest (swing, craft, ...) is returned. */
  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
      return 0;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return actions & (ACTION_SWING | ACTION_EAT | ACTION_TORCH | ACTION_FENCE | ACTION_BANDAGE | ACTION_REFUEL);
  }

  function step(actions) {
    const click = input.takeClick();
    let aim = null;
    if (click !== null) {
      // Convert the click from canvas CSS pixels to field coordinates.
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / 1280, rect.height / 720);
      const fx = (click.x - (rect.width - 1280 * scale) / 2) / scale;
      const fy = (click.y - (rect.height - 720 * scale) / 2) / scale;
      aim = Math.atan2(fy - world.state.player.y, fx - world.state.player.x);
      world.state.player.facing = aim;
    }
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0 }, null, 0, true);
      return;
    }
    const events = world.step(STEP, input.move(), aim, actions, false);
    react(events);
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions(input.takeActions());
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      // One-shot actions apply to the first step of the frame only, never twice.
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, audio.isMuted());
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwood. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
