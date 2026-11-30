// The screenshot scenes behind ?shot=start|play|night|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot (walk
// to the nearest resource, swing when close, eat when hungry, build when it can afford to), so
// the frame is what a short game really looks like and the same seed always gives the same
// frame. The night scene fast-forwards to the second night with a wave already hunting; the
// end scene runs a careless autopilot until the night takes it.

import { CAMPFIRE, CRAFT, DAY_LENGTH, NIGHT_START, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN, KIND_BUSH, KIND_HERB, KIND_ROCK, KIND_TREE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 40;
const NIGHT_DAY = 2;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;

/** Walk toward the nearest resource worth gathering, or drift back to the fire. Builds happen
 *  only near the campfire, so fences and torches ring the base instead of littering the wood. */
function autopilot(state, careless) {
  const player = state.player;
  const nearFire = Math.hypot(player.x - CAMPFIRE.x, player.y - CAMPFIRE.y) < 260;
  // A creature close by comes first: face it and swing.
  let foe = null;
  let foeD = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (d < foeD) {
      foeD = d;
      foe = e;
    }
  }
  if (foe !== null && foeD < 120) {
    const aim = Math.atan2(foe.y - player.y, foe.x - player.x);
    return { move: { x: 0, y: 0 }, actions: 1, aim };
  }
  if (player.hunger < 30 && state.inv.berry > 0) return { move: { x: 0, y: 0 }, actions: 2 };
  if (nearFire && !careless) {
    if (state.inv.wood >= CRAFT.torch.wood && state.inv.herb >= CRAFT.torch.herb && state.builds.filter((b) => b.kind === 'torch').length < 2) {
      return { move: { x: 0, y: 0 }, actions: 4 };
    }
    if (state.inv.wood >= CRAFT.fence.wood && state.inv.stone >= CRAFT.fence.stone) {
      return { move: { x: 0, y: 0 }, actions: 8 };
    }
  }
  let target = null;
  let bestD = Infinity;
  for (const r of state.resources) {
    const d = Math.hypot(r.x - player.x, r.y - player.y);
    // Prefer resources close to the fire: the base stays in the frame.
    const fromFire = Math.hypot(r.x - CAMPFIRE.x, r.y - CAMPFIRE.y);
    const want = r.kind === KIND_BUSH || r.kind === KIND_HERB ? 0.6 : 1;
    const score = d * want + fromFire * 0.35;
    if (score < bestD) {
      bestD = score;
      target = r;
    }
  }
  if (target === null) return { move: { x: 0, y: 0 }, actions: 0 };
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 62) {
    const aim = Math.atan2(dy, dx);
    return { move: { x: 0, y: 0 }, actions: 1, aim };
  }
  return { move: { x: dx / d, y: dy / d }, actions: 0, aim: Math.atan2(dy, dx) };
}

/** Step the world with the autopilot for `seconds`, stopping early on game over or win. */
function playForward(world, seconds, careless) {
  for (let index = 0; index < seconds / STEP; index += 1) {
    const pilot = autopilot(world.state, careless);
    const events = world.step(STEP, pilot.move, pilot.aim ?? null, pilot.actions, false);
    if (events & (EVENT_OVER | EVENT_WIN)) return events;
  }
  return 0;
}

/**
 * Hold the campfire through the night: stand in the firelight, swing at anything that comes
 * close, and drift back to the fire when the fight pulls the pilot away.
 */
function holdTheFire(world, seconds) {
  for (let index = 0; index < seconds / STEP; index += 1) {
    const state = world.state;
    const player = state.player;
    let foe = null;
    let foeD = Infinity;
    for (const e of state.enemies) {
      if (!e.active) continue;
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d < foeD) {
        foeD = d;
        foe = e;
      }
    }
    let pilot;
    if (foe !== null && foeD < 130) {
      pilot = { move: { x: 0, y: 0 }, actions: 1, aim: Math.atan2(foe.y - player.y, foe.x - player.x) };
    } else {
      const dx = CAMPFIRE.x - player.x;
      const dy = CAMPFIRE.y - player.y;
      const d = Math.hypot(dx, dy);
      pilot = d > 130
        ? { move: { x: dx / d, y: dy / d }, actions: 0, aim: Math.atan2(dy, dx) }
        : { move: { x: 0, y: 0 }, actions: 0, aim: foe !== null ? Math.atan2(foe.y - player.y, foe.x - player.x) : null };
    }
    const events = world.step(STEP, pilot.move, pilot.aim ?? null, pilot.actions, false);
    if (events & (EVENT_OVER | EVENT_WIN)) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene (start, play, night or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'night' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { x: 0, y: 0 }, null, 0, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    playForward(world, PLAY_SECONDS, false);
    // Walk home to the fire, so the frame shows the player, the base and the wood together.
    const home = { x: CAMPFIRE.x + 110, y: CAMPFIRE.y + 80 };
    for (let index = 0; index < 4 / STEP; index += 1) {
      const p = world.state.player;
      const dx = home.x - p.x;
      const dy = home.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 12) break;
      world.step(STEP, { x: dx / d, y: dy / d }, Math.atan2(dy, dx), 0, false);
    }
    world.state.player.facing = Math.atan2(CAMPFIRE.y - world.state.player.y, CAMPFIRE.x - world.state.player.x);
    const over = world.state.over;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'night') {
    // Gather through day one, then jump to the second night with torches lit and a wave in.
    playForward(world, 40, false);
    world.state.day = NIGHT_DAY;
    world.state.clock = NIGHT_START + 0.12;
    world.state.night = true;
    world.state.waveSpawned = true;
    world.spawnWave();
    world.state.inv.wood += 4;
    world.state.inv.herb += 2;
    // Light two torches flanking the fire, then fight for a while.
    world.state.player.x = CAMPFIRE.x - 60;
    world.state.player.y = CAMPFIRE.y + 70;
    world.state.player.facing = -Math.PI / 2;
    world.step(STEP, { x: 0, y: 0 }, null, 4, false);
    world.state.player.x = CAMPFIRE.x + 70;
    world.state.player.y = CAMPFIRE.y + 60;
    world.step(STEP, { x: 0, y: 0 }, null, 4, false);
    holdTheFire(world, 5);
    // Face the nearest living creature for the shot, so the threat is on screen with the player.
    let foe = null;
    let foeD = Infinity;
    for (const e of world.state.enemies) {
      if (!e.active) continue;
      const d = Math.hypot(e.x - world.state.player.x, e.y - world.state.player.y);
      if (d < foeD) {
        foeD = d;
        foe = e;
      }
    }
    if (foe !== null) world.state.player.facing = Math.atan2(foe.y - world.state.player.y, foe.x - world.state.player.x);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  // End: a careless pilot that never eats and walks straight at danger.
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    const events = world.step(STEP, { x: 0.4, y: 0.2 }, null, 1, false);
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
  return { screen: world.state.won ? SCREEN_WIN : SCREEN_OVER, best: world.state.score };
}
