// The game's rules and state, with no drawing and no browser in it: the forager, the campfire,
// the resources to gather, the things to build, the night waves, hunger and health, the day
// counter and the win/lose conditions. step() advances one fixed step and returns what happened
// as bit flags, so the caller can react (sounds, announcements) without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.

import { CAMPFIRE, CRAFT, DAY_LENGTH, DAYS_TO_WIN, EAT, FIELD, GATHER, NIGHT_START, PLAYER, SHADE, WOLF, WORLD, waveSize } from './config.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_HERB = 'herb';
export const KIND_WOLF = 'wolf';
export const KIND_SHADE = 'shade';
export const KIND_FENCE = 'fence';
export const KIND_TORCH = 'torch';

export const EVENT_SWING_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_HURT = 4;
export const EVENT_OVER = 8;
export const EVENT_WIN = 16;
export const EVENT_NIGHT = 32;
export const EVENT_DAWN = 64;
export const EVENT_CRAFT = 128;
export const EVENT_EAT = 256;
export const EVENT_FIRE_OUT = 512;
export const EVENT_KILL = 1024;

const TAU = Math.PI * 2;
const ENEMY_POOL = 24;
const PARTICLE_POOL = 160;
const FLOAT_POOL = 24;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2 + 110, hp: PLAYER.maxHp, hunger: PLAYER.maxHunger,
    facing: -Math.PI / 2, swing: 0, swingAngle: 0, invulnerable: 0, moving: false,
  };
  const inv = { wood: 0, stone: 0, berry: 0, herb: 0 };
  const campfire = { x: CAMPFIRE.x, y: CAMPFIRE.y, fuel: CAMPFIRE.fuelMax, lit: true };
  const resources = [];
  const enemies = [];
  for (let i = 0; i < ENEMY_POOL; i += 1) {
    enemies.push({ active: false, kind: KIND_WOLF, x: 0, y: 0, hp: 0, speed: 0, damage: 0, radius: 0, touchCooldown: 0, flash: 0, walkPhase: 0 });
  }
  const builds = [];
  const particles = [];
  for (let i = 0; i < PARTICLE_POOL; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0, size: 0, color: '' });
  }
  const floats = [];
  for (let i = 0; i < FLOAT_POOL; i += 1) {
    floats.push({ active: false, x: 0, y: 0, life: 0, text: '' });
  }
  const state = {
    player, inv, campfire, resources, enemies, builds, particles, floats,
    day: 1, clock: 0, elapsed: 0, score: 0, kills: 0, gathered: 0,
    waveSpawned: false, waveLeft: 0, regrowTimer: WORLD.regrowSeconds,
    night: false, over: false, won: false, fireOut: false,
  };

  function scatterPosition(minClear) {
    for (let tries = 0; tries < 40; tries += 1) {
      const x = 50 + random() * (FIELD.width - 100);
      const y = 60 + random() * (FIELD.height - 120);
      if (distance(x, y, campfire.x, campfire.y) >= minClear) return { x, y };
    }
    return { x: 90 + random() * (FIELD.width - 180), y: 90 + random() * (FIELD.height - 180) };
  }

  function spawnResource(kind) {
    const at = scatterPosition(WORLD.clearRadius);
    const base = { kind, x: at.x, y: at.y, hp: 1, flash: 0, sway: random() * TAU };
    if (kind === KIND_TREE) base.hp = GATHER.tree.hits;
    else if (kind === KIND_ROCK) base.hp = GATHER.rock.hits;
    resources.push(base);
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2 + 110;
    player.hp = PLAYER.maxHp;
    player.hunger = PLAYER.maxHunger;
    player.facing = -Math.PI / 2;
    player.swing = 0;
    player.invulnerable = 0;
    inv.wood = 0;
    inv.stone = 0;
    inv.berry = 0;
    inv.herb = 0;
    campfire.fuel = CAMPFIRE.fuelMax;
    campfire.lit = true;
    resources.length = 0;
    builds.length = 0;
    for (const enemy of enemies) enemy.active = false;
    for (const p of particles) p.active = false;
    for (const f of floats) f.active = false;
    state.day = 1;
    state.clock = 0;
    state.elapsed = 0;
    state.score = 0;
    state.kills = 0;
    state.gathered = 0;
    state.waveSpawned = false;
    state.waveLeft = 0;
    state.regrowTimer = WORLD.regrowSeconds;
    state.night = false;
    state.over = false;
    state.won = false;
    state.fireOut = false;
    for (let i = 0; i < WORLD.trees; i += 1) spawnResource(KIND_TREE);
    for (let i = 0; i < WORLD.rocks; i += 1) spawnResource(KIND_ROCK);
    for (let i = 0; i < WORLD.bushes; i += 1) spawnResource(KIND_BUSH);
    for (let i = 0; i < WORLD.herbs; i += 1) spawnResource(KIND_HERB);
  }

  function freeParticle() {
    for (const p of particles) if (!p.active) return p;
    return particles[0];
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const p = freeParticle();
      const angle = random() * TAU;
      const v = speed * (0.4 + random() * 0.8);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * v;
      p.vy = Math.sin(angle) * v - 30;
      p.maxLife = 0.4 + random() * 0.5;
      p.life = p.maxLife;
      p.size = 2 + random() * 3;
      p.color = color;
    }
  }

  function floatText(x, y, text) {
    for (const f of floats) {
      if (f.active) continue;
      f.active = true;
      f.x = x;
      f.y = y;
      f.life = 1.1;
      f.text = text;
      return;
    }
  }

  function freeEnemy() {
    for (const e of enemies) if (!e.active) return e;
    return null;
  }

  function spawnEnemy(kind, x, y) {
    const e = freeEnemy();
    if (e === null) return;
    const spec = kind === KIND_SHADE ? SHADE : WOLF;
    e.active = true;
    e.kind = kind;
    e.x = x;
    e.y = y;
    e.hp = spec.hp;
    e.speed = spec.speed * (0.9 + random() * 0.2);
    e.damage = spec.damage;
    e.radius = spec.radius;
    e.touchCooldown = 0;
    e.flash = 0;
    e.walkPhase = random() * TAU;
  }

  function spawnWave() {
    const { wolves, shades } = waveSize(state.day);
    state.waveLeft = wolves + shades;
    for (let i = 0; i < wolves; i += 1) {
      const angle = random() * TAU;
      spawnEnemy(KIND_WOLF, FIELD.width / 2 + Math.cos(angle) * 640, FIELD.height / 2 + Math.sin(angle) * 380);
    }
    for (let i = 0; i < shades; i += 1) {
      const angle = random() * TAU;
      spawnEnemy(KIND_SHADE, FIELD.width / 2 + Math.cos(angle) * 660, FIELD.height / 2 + Math.sin(angle) * 400);
    }
  }

  function isNight() {
    return state.clock >= NIGHT_START;
  }

  function inLight(x, y) {
    if (campfire.lit && distance(x, y, campfire.x, campfire.y) < CAMPFIRE.lightRadius) return true;
    for (const b of builds) {
      if (b.kind === KIND_TORCH && distance(x, y, b.x, b.y) < CRAFT.torch.lightRadius) return true;
    }
    return false;
  }

  /** The axe swing: hits the nearest resource or enemy inside the arc in front of the player. */
  function swing() {
    if (player.swing > 0) return 0;
    player.swing = PLAYER.swingTime;
    player.swingAngle = player.facing;
    let events = 0;
    const reach = PLAYER.swingRange + 14;
    /** True when `x, y` lies inside the swing arc from the player. */
    function inArc(x, y) {
      const ang = Math.atan2(y - player.y, x - player.x);
      let diff = Math.abs(ang - player.facing);
      if (diff > Math.PI) diff = TAU - diff;
      return diff < PLAYER.swingArc;
    }
    let best = null;
    let bestD = Infinity;
    let bestEnemy = null;
    let bestEnemyD = Infinity;
    for (const r of resources) {
      const d = distance(player.x, player.y, r.x, r.y);
      if (d < reach + 18 && d < bestD && inArc(r.x, r.y)) {
        best = r;
        bestD = d;
      }
    }
    for (const e of enemies) {
      if (!e.active) continue;
      const d = distance(player.x, player.y, e.x, e.y);
      if (d < reach + e.radius && d < bestEnemyD && inArc(e.x, e.y)) {
        bestEnemy = e;
        bestEnemyD = d;
      }
    }
    // The axe meets whatever is nearest in the arc, friend or foe.
    if (bestEnemy !== null && (best === null || bestEnemyD <= bestD)) {
      const e = bestEnemy;
      e.hp -= PLAYER.damage;
      e.flash = 0.18;
      burst(e.x, e.y, '#ffd23e', 10, 160);
      events |= EVENT_SWING_HIT;
      if (e.hp <= 0) {
        e.active = false;
        state.kills += 1;
        state.waveLeft = Math.max(0, state.waveLeft - 1);
        state.score += 15;
        floatText(e.x, e.y - 20, '+15');
        events |= EVENT_KILL;
      }
      return events;
    }
    if (best !== null) {
      best.hp -= 1;
      best.flash = 0.15;
      burst(best.x, best.y - 10, best.kind === KIND_TREE ? '#7fae5a' : best.kind === KIND_ROCK ? '#b9b9c0' : best.kind === KIND_BUSH ? '#d93b4e' : '#7fe08a', 8, 120);
      events |= EVENT_SWING_HIT;
      if (best.hp <= 0) {
        const index = resources.indexOf(best);
        if (index >= 0) resources.splice(index, 1);
        if (best.kind === KIND_TREE) {
          inv.wood += GATHER.tree.wood;
          floatText(best.x, best.y - 24, `+${GATHER.tree.wood} wood`);
        } else if (best.kind === KIND_ROCK) {
          inv.stone += GATHER.rock.stone;
          floatText(best.x, best.y - 24, `+${GATHER.rock.stone} stone`);
        } else if (best.kind === KIND_BUSH) {
          inv.berry += GATHER.bush.berry;
          floatText(best.x, best.y - 24, `+${GATHER.bush.berry} berries`);
        } else {
          inv.herb += GATHER.herb.herb;
          floatText(best.x, best.y - 24, `+${GATHER.herb.herb} herb`);
        }
        state.gathered += 1;
        events |= EVENT_PICKUP;
      }
      return events;
    }
    return events;
  }

  function tryEat() {
    if (inv.berry <= 0) return 0;
    if (player.hunger >= PLAYER.maxHunger) return 0;
    inv.berry -= 1;
    const nearFire = campfire.lit && distance(player.x, player.y, campfire.x, campfire.y) < CAMPFIRE.eatRadius;
    const gain = nearFire ? EAT.berryCooked : EAT.berryRaw;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + gain);
    floatText(player.x, player.y - 30, nearFire ? `+${gain} (cooked!)` : `+${gain}`);
    return EVENT_EAT;
  }

  function tryTorch() {
    if (inv.wood < CRAFT.torch.wood || inv.herb < CRAFT.torch.herb) return 0;
    inv.wood -= CRAFT.torch.wood;
    inv.herb -= CRAFT.torch.herb;
    builds.push({ kind: KIND_TORCH, x: player.x + Math.cos(player.facing) * 34, y: player.y + Math.sin(player.facing) * 34, hp: 999 });
    floatText(player.x, player.y - 30, 'Torch lit');
    return EVENT_CRAFT;
  }

  function tryFence() {
    if (inv.wood < CRAFT.fence.wood || inv.stone < CRAFT.fence.stone) return 0;
    const x = player.x + Math.cos(player.facing) * 44;
    const y = player.y + Math.sin(player.facing) * 44;
    if (distance(x, y, campfire.x, campfire.y) < 60) return 0;
    inv.wood -= CRAFT.fence.wood;
    inv.stone -= CRAFT.fence.stone;
    builds.push({ kind: KIND_FENCE, x, y, hp: CRAFT.fence.hp });
    floatText(x, y - 24, 'Fence built');
    return EVENT_CRAFT;
  }

  function tryBandage() {
    if (inv.herb < CRAFT.bandage.herb) return 0;
    if (player.hp >= PLAYER.maxHp) return 0;
    inv.herb -= CRAFT.bandage.herb;
    player.hp = Math.min(PLAYER.maxHp, player.hp + CRAFT.bandage.heal);
    floatText(player.x, player.y - 30, `+${CRAFT.bandage.heal} HP`);
    return EVENT_CRAFT;
  }

  function tryRefuel() {
    if (!campfire.lit) {
      if (inv.wood < CAMPFIRE.refuelWood) return 0;
      inv.wood -= CAMPFIRE.refuelWood;
      campfire.lit = true;
      campfire.fuel = CAMPFIRE.refuelAmount;
      floatText(campfire.x, campfire.y - 40, 'Fire relit!');
      return EVENT_CRAFT;
    }
    if (inv.wood < CAMPFIRE.refuelWood || campfire.fuel >= CAMPFIRE.fuelMax - 5) return 0;
    inv.wood -= CAMPFIRE.refuelWood;
    campfire.fuel = Math.min(CAMPFIRE.fuelMax, campfire.fuel + CAMPFIRE.refuelAmount);
    floatText(campfire.x, campfire.y - 40, 'Fire fed');
    return EVENT_CRAFT;
  }

  /**
   * One fixed step. `move` is the normalised movement vector, `aim` the facing angle (or null
   * to keep facing the movement), `actions` the one-shot flags. With `harmless` set (the title
   * screen's backdrop) the clock and the fire run but nothing can hurt or kill the player.
   */
  function step(dt, move, aim, actions, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (!state.over && !state.won) {
      state.clock += dt / DAY_LENGTH;
      if (state.clock >= 1) {
        state.clock -= 1;
        state.day += 1;
        state.waveSpawned = false;
        if (state.day > DAYS_TO_WIN) {
          state.won = true;
          state.score += 500;
          return EVENT_WIN;
        }
        events |= EVENT_DAWN;
      }
    }
    const night = isNight();
    if (night && !state.night) {
      state.night = true;
      if (!harmless && !state.waveSpawned) {
        state.waveSpawned = true;
        spawnWave();
        events |= EVENT_NIGHT;
      }
    } else if (!night && state.night) {
      state.night = false;
      state.waveSpawned = false;
    }

    // Campfire burns down; an unlit fire leaves the clearing dark.
    if (campfire.lit) {
      campfire.fuel -= (night ? CAMPFIRE.fuelDrainNight : CAMPFIRE.fuelDrainDay) * dt;
      if (campfire.fuel <= 0) {
        campfire.fuel = 0;
        campfire.lit = false;
        state.fireOut = true;
        events |= EVENT_FIRE_OUT;
      }
    }

    // Movement and facing.
    const speed = PLAYER.speed * (player.swing > 0 ? 0.55 : 1);
    player.x = Math.min(FIELD.width - 24, Math.max(24, player.x + move.x * speed * dt));
    player.y = Math.min(FIELD.height - 24, Math.max(56, player.y + move.y * speed * dt));
    player.moving = move.x !== 0 || move.y !== 0;
    if (aim !== null) player.facing = aim;
    else if (player.moving) player.facing = Math.atan2(move.y, move.x);
    if (player.swing > 0) player.swing = Math.max(0, player.swing - dt);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

    // Actions.
    if (actions & 1) events |= swing();
    if (actions & 2) events |= tryEat();
    if (actions & 4) events |= tryTorch();
    if (actions & 8) events |= tryFence();
    if (actions & 16) events |= tryBandage();
    if (actions & 32) events |= tryRefuel();

    // Hunger drains; starving drains health.
    if (!harmless && !state.over && !state.won) {
      player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrain * dt);
      if (player.hunger === 0) {
        player.hp -= PLAYER.starveDps * dt;
        if (player.hp <= 0) {
          player.hp = 0;
          state.over = true;
          return events | EVENT_OVER;
        }
      }
    }

    // Enemies hunt the player; fences and firelight slow them down.
    for (const e of enemies) {
      if (!e.active) continue;
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);
      if (e.touchCooldown > 0) e.touchCooldown = Math.max(0, e.touchCooldown - dt);
      e.walkPhase += dt * 10;
      const d = distance(e.x, e.y, player.x, player.y);
      let speed = e.speed;
      if (inLight(e.x, e.y)) speed *= e.kind === KIND_SHADE ? SHADE.lightSlow : WOLF.lightSlow;
      const ang = Math.atan2(player.y - e.y, player.x - e.x);
      let nx = e.x + Math.cos(ang) * speed * dt;
      let ny = e.y + Math.sin(ang) * speed * dt;
      // Fences block: slide along them instead of passing through.
      for (const b of builds) {
        if (b.kind !== KIND_FENCE) continue;
        if (distance(nx, ny, b.x, b.y) < e.radius + 16) {
          const bang = Math.atan2(ny - b.y, nx - b.x);
          nx = b.x + Math.cos(bang) * (e.radius + 16);
          ny = b.y + Math.sin(bang) * (e.radius + 16);
          if (e.touchCooldown === 0) {
            b.hp -= e.damage;
            e.touchCooldown = 0.9;
            burst(b.x, b.y, '#c9a06a', 5, 90);
            if (b.hp <= 0) {
              const bi = builds.indexOf(b);
              if (bi >= 0) builds.splice(bi, 1);
            }
          }
        }
      }
      e.x = Math.min(FIELD.width - 16, Math.max(16, nx));
      e.y = Math.min(FIELD.height - 16, Math.max(56, ny));
      if (!harmless && d < e.radius + PLAYER.radius && player.invulnerable === 0 && !state.over) {
        player.hp -= e.damage;
        player.invulnerable = PLAYER.invulnerable;
        burst(player.x, player.y, '#e5534b', 10, 150);
        events |= EVENT_HURT;
        if (player.hp <= 0) {
          player.hp = 0;
          state.over = true;
          return events | EVENT_OVER;
        }
      }
    }

    // Resources regrow so the map never runs dry.
    state.regrowTimer -= dt;
    if (state.regrowTimer <= 0) {
      state.regrowTimer = WORLD.regrowSeconds;
      const kinds = [KIND_TREE, KIND_ROCK, KIND_BUSH, KIND_HERB];
      const counts = { tree: 0, rock: 0, bush: 0, herb: 0 };
      for (const r of resources) counts[r.kind] += 1;
      const want = { tree: WORLD.trees, rock: WORLD.rocks, bush: WORLD.bushes, herb: WORLD.herbs };
      for (const kind of kinds) {
        if (counts[kind] < want[kind]) {
          spawnResource(kind);
          break;
        }
      }
    }

    // Particles and floating texts decay.
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
    }
    for (const f of floats) {
      if (!f.active) continue;
      f.life -= dt;
      f.y -= 22 * dt;
      if (f.life <= 0) f.active = false;
    }
    for (const r of resources) {
      if (r.flash > 0) r.flash = Math.max(0, r.flash - dt);
    }

    // Campfire embers drift up while it burns.
    if (campfire.lit && random() < dt * 6) {
      const p = freeParticle();
      p.active = true;
      p.x = campfire.x + (random() - 0.5) * 20;
      p.y = campfire.y - 8;
      p.vx = (random() - 0.5) * 12;
      p.vy = -40 - random() * 30;
      p.maxLife = 0.7 + random() * 0.5;
      p.life = p.maxLife;
      p.size = 1.5 + random() * 2;
      p.color = random() < 0.5 ? '#ffd23e' : '#ff8c2e';
    }
    return events;
  }

  reset();
  return { state, reset, step, swing, isNight, inLight, spawnWave };
}
