// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled dark. The world is
// painted in layers — ground, clearing, resources, builds, campfire, enemies, player,
// particles — then the night veil with holes of light punched around every flame, then the HUD
// and any panel. All art is drawn with canvas paths: no images, no fonts beyond system-ui.

import { CAMPFIRE, CRAFT, DAY_LENGTH, DAYS_TO_WIN, FIELD, FONT, NIGHT_START, PALETTE, PLAYER } from './config.js';
import { KIND_BUSH, KIND_FENCE, KIND_HERB, KIND_ROCK, KIND_SHADE, KIND_TORCH, KIND_TREE, KIND_WOLF } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;
const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };
const BAR = { w: 190, h: 16 };

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Smooth step between a and b. */
function smooth(a, b, t) {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
}

/** Mix two hex colours by t. */
function mix(hexA, hexB, t) {
  const a = Number.parseInt(hexA.slice(1), 16);
  const b = Number.parseInt(hexB.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t);
  const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t);
  const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * t);
  return `rgb(${r},${g},${bl})`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  /** Offscreen canvas for the night darkness, so light holes can be punched out of it. */
  const dark = document.createElement('canvas');
  dark.width = FIELD.width;
  dark.height = FIELD.height;
  const darkCtx = dark.getContext('2d');

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** 0 = dawn, 0.5 = noon, NIGHT_START = dusk, 1 = dawn again. */
  function skyColors(clock) {
    if (clock < 0.06) return mix(PALETTE.skyNight, PALETTE.skyDay, smooth(0, 0.06, clock));
    if (clock < NIGHT_START - 0.08) return PALETTE.skyDay;
    if (clock < NIGHT_START) return mix(PALETTE.skyDay, PALETTE.skyDusk, smooth(NIGHT_START - 0.08, NIGHT_START, clock));
    if (clock < NIGHT_START + 0.08) return mix(PALETTE.skyDusk, PALETTE.skyNight, smooth(NIGHT_START, NIGHT_START + 0.08, clock));
    return PALETTE.skyNight;
  }

  function nightAmount(clock) {
    if (clock < NIGHT_START) return smooth(NIGHT_START - 0.05, NIGHT_START + 0.05, clock);
    if (clock > 0.94) return 1 - smooth(0.94, 1, clock);
    return 1;
  }

  function drawGround(state) {
    context.fillStyle = skyColors(state.clock);
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // The grass darkens toward night; the ground itself is a soft two-tone meadow.
    const night = nightAmount(state.clock);
    context.fillStyle = mix(PALETTE.grassA, '#2c4a26', night * 0.85);
    context.fillRect(0, 40, FIELD.width, FIELD.height - 40);
    context.fillStyle = mix(PALETTE.grassB, '#263f21', night * 0.85);
    for (let i = 0; i < 18; i += 1) {
      const x = (i * 173) % FIELD.width;
      const y = 70 + ((i * 97) % 600);
      context.beginPath();
      context.ellipse(x, y, 42 + (i % 5) * 10, 18 + (i % 3) * 6, 0, 0, TAU);
      context.fill();
    }
    // Grass tufts.
    context.strokeStyle = mix('#5d8f47', '#334d2c', night * 0.85);
    context.lineWidth = 2;
    for (let i = 0; i < 60; i += 1) {
      const x = (i * 211) % FIELD.width;
      const y = 60 + ((i * 131) % 640);
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x - 4, y - 9);
      context.moveTo(x + 3, y);
      context.lineTo(x + 6, y - 8);
      context.stroke();
    }
    // The trampled dirt clearing around the campfire.
    context.fillStyle = mix(PALETTE.dirt, '#4a3a26', night * 0.7);
    context.beginPath();
    context.ellipse(CAMPFIRE.x, CAMPFIRE.y + 14, 150, 96, 0, 0, TAU);
    context.fill();
    context.fillStyle = mix(PALETTE.dirtDark, '#3d2f1e', night * 0.7);
    context.beginPath();
    context.ellipse(CAMPFIRE.x, CAMPFIRE.y + 14, 108, 66, 0, 0, TAU);
    context.fill();
    // Stars come out at night; the moon hangs over the clearing.
    if (night > 0.15) {
      context.fillStyle = `rgba(255,255,255,${0.85 * night})`;
      for (let i = 0; i < 70; i += 1) {
        const x = (i * 167 + 31) % FIELD.width;
        const y = (i * 89 + 17) % 300;
        const s = 1 + (i % 3) * 0.6;
        context.fillRect(x, y, s, s);
      }
      const mx = FIELD.width - 150;
      const my = 90;
      context.fillStyle = `rgba(240,238,220,${0.95 * night})`;
      context.beginPath();
      context.arc(mx, my, 30, 0, TAU);
      context.fill();
      context.fillStyle = `rgba(200,198,180,${0.9 * night})`;
      context.beginPath();
      context.arc(mx - 10, my - 6, 7, 0, TAU);
      context.arc(mx + 8, my + 10, 5, 0, TAU);
      context.fill();
    }
    // The sun arcs across the day sky.
    if (night < 0.9) {
      const dayT = clamp01(state.clock / NIGHT_START);
      const sx = 90 + dayT * (FIELD.width - 180);
      const sy = 120 - Math.sin(dayT * Math.PI) * 70;
      const glow = context.createRadialGradient(sx, sy, 4, sx, sy, 70);
      glow.addColorStop(0, `rgba(255, 214, 90, ${0.9 * (1 - night)})`);
      glow.addColorStop(1, 'rgba(255, 214, 90, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(sx, sy, 70, 0, TAU);
      context.fill();
      context.fillStyle = `rgba(255, 226, 120, ${1 - night})`;
      context.beginPath();
      context.arc(sx, sy, 26, 0, TAU);
      context.fill();
    }
  }

  function drawResource(r, night) {
    const flash = r.flash > 0;
    context.save();
    context.translate(r.x, r.y);
    if (flash) {
      context.shadowColor = '#ffffff';
      context.shadowBlur = 18;
    }
    if (r.kind === KIND_TREE) {
      context.fillStyle = mix(PALETTE.treeTrunk, '#3a2817', night * 0.6);
      context.fillRect(-5, -6, 10, 22);
      const sway = Math.sin(r.sway + performance.now() / 900) * 0.02;
      context.rotate(sway);
      context.fillStyle = mix(PALETTE.pine, '#1d3a20', night * 0.6);
      context.beginPath();
      context.moveTo(0, -62);
      context.lineTo(-30, -8);
      context.lineTo(30, -8);
      context.closePath();
      context.fill();
      context.fillStyle = mix(PALETTE.pineLight, '#274d2b', night * 0.6);
      context.beginPath();
      context.moveTo(0, -48);
      context.lineTo(-22, -4);
      context.lineTo(22, -4);
      context.closePath();
      context.fill();
      // A tree with one hit left drops a leaf or two.
      if (r.hp === 1) {
        context.fillStyle = mix('#8fbf6a', '#5a7a44', night * 0.6);
        context.beginPath();
        context.arc(-14, -18, 4, 0, TAU);
        context.arc(12, -30, 4, 0, TAU);
        context.fill();
      }
    } else if (r.kind === KIND_ROCK) {
      context.fillStyle = mix(PALETTE.rock, '#565660', night * 0.6);
      context.beginPath();
      context.moveTo(-20, 8);
      context.lineTo(-14, -16);
      context.lineTo(4, -22);
      context.lineTo(20, -6);
      context.lineTo(16, 8);
      context.closePath();
      context.fill();
      context.fillStyle = mix(PALETTE.rockDark, '#45454c', night * 0.6);
      context.beginPath();
      context.moveTo(-14, -16);
      context.lineTo(4, -22);
      context.lineTo(12, -8);
      context.lineTo(-6, -2);
      context.closePath();
      context.fill();
      if (r.hp <= 2) {
        context.strokeStyle = mix('#e8e8ec', '#9a9aa2', night * 0.6);
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(-4, -18);
        context.lineTo(2, -6);
        context.lineTo(-2, 4);
        context.stroke();
      }
    } else if (r.kind === KIND_BUSH) {
      context.fillStyle = mix('#2f6b34', '#1e4522', night * 0.6);
      context.beginPath();
      context.arc(-12, -4, 14, 0, TAU);
      context.arc(10, -8, 16, 0, TAU);
      context.arc(2, -16, 13, 0, TAU);
      context.fill();
      context.fillStyle = mix(PALETTE.berry, '#8f2433', night * 0.6);
      for (let i = 0; i < 5; i += 1) {
        const bx = -16 + (i * 9) % 32;
        const by = -18 + ((i * 13) % 16);
        context.beginPath();
        context.arc(bx, by, 3.4, 0, TAU);
        context.fill();
      }
    } else {
      // Herb: a small plant with glowing leaves.
      context.strokeStyle = mix('#4d8f4a', '#2f5a2e', night * 0.6);
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(-7, -14);
      context.moveTo(0, 0);
      context.lineTo(0, -18);
      context.moveTo(0, 0);
      context.lineTo(8, -13);
      context.stroke();
      context.fillStyle = mix(PALETTE.herb, '#4d8a56', night * 0.5);
      context.beginPath();
      context.arc(-7, -15, 4, 0, TAU);
      context.arc(0, -19, 4, 0, TAU);
      context.arc(8, -14, 4, 0, TAU);
      context.fill();
    }
    context.restore();
  }

  function drawBuild(b, night) {
    context.save();
    context.translate(b.x, b.y);
    if (b.kind === KIND_FENCE) {
      context.fillStyle = mix(PALETTE.fence, '#5a452c', night * 0.6);
      context.fillRect(-16, -18, 6, 26);
      context.fillRect(10, -18, 6, 26);
      context.fillRect(-18, -12, 36, 6);
      context.fillRect(-18, -1, 36, 6);
      if (b.hp < CRAFT.fence.hp * 0.5) {
        context.save();
        context.rotate(0.25);
        context.fillRect(-18, -12, 36, 6);
        context.restore();
      }
    } else {
      // Torch: a stake with a flame that flickers.
      context.fillStyle = mix('#6b4a2a', '#46301c', night * 0.6);
      context.fillRect(-3, -6, 6, 20);
      const flick = Math.sin(performance.now() / 110 + b.x) * 2;
      context.fillStyle = PALETTE.fireMid;
      context.beginPath();
      context.moveTo(0, -26 + flick);
      context.quadraticCurveTo(9, -12, 0, -4);
      context.quadraticCurveTo(-9, -12, 0, -26 + flick);
      context.fill();
      context.fillStyle = PALETTE.fireCore;
      context.beginPath();
      context.moveTo(0, -20 + flick);
      context.quadraticCurveTo(5, -11, 0, -6);
      context.quadraticCurveTo(-5, -11, 0, -20 + flick);
      context.fill();
    }
    context.restore();
  }

  function drawCampfire(state, night) {
    const fire = state.campfire;
    context.save();
    context.translate(fire.x, fire.y);
    // Stone ring.
    context.fillStyle = mix(PALETTE.rock, '#565660', night * 0.6);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TAU;
      context.beginPath();
      context.arc(Math.cos(a) * 24, Math.sin(a) * 16 + 6, 6, 0, TAU);
      context.fill();
    }
    if (fire.lit) {
      const flick = Math.sin(performance.now() / 130) * 3 + Math.sin(performance.now() / 47) * 2;
      const glow = context.createRadialGradient(0, -6, 4, 0, -6, 90);
      glow.addColorStop(0, 'rgba(255, 190, 60, 0.55)');
      glow.addColorStop(1, 'rgba(255, 140, 40, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(0, -6, 90, 0, TAU);
      context.fill();
      context.fillStyle = PALETTE.fireEdge;
      context.beginPath();
      context.moveTo(0, -34 + flick);
      context.quadraticCurveTo(16, -12, 0, 2);
      context.quadraticCurveTo(-16, -12, 0, -34 + flick);
      context.fill();
      context.fillStyle = PALETTE.fireMid;
      context.beginPath();
      context.moveTo(0, -26 + flick);
      context.quadraticCurveTo(11, -10, 0, 2);
      context.quadraticCurveTo(-11, -10, 0, -26 + flick);
      context.fill();
      context.fillStyle = PALETTE.fireCore;
      context.beginPath();
      context.moveTo(0, -18 + flick);
      context.quadraticCurveTo(7, -8, 0, 2);
      context.quadraticCurveTo(-7, -8, 0, -18 + flick);
      context.fill();
      // Logs.
      context.strokeStyle = mix(PALETTE.treeTrunk, '#3a2817', night * 0.6);
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(-12, 4);
      context.lineTo(12, -2);
      context.moveTo(12, 4);
      context.lineTo(-12, -2);
      context.stroke();
    } else {
      // Cold ashes: grey embers and a wisp of smoke.
      context.fillStyle = '#5a5a5e';
      context.beginPath();
      context.ellipse(0, 0, 14, 7, 0, 0, TAU);
      context.fill();
      context.fillStyle = '#3d3d41';
      context.beginPath();
      context.ellipse(-4, -2, 7, 4, 0, 0, TAU);
      context.fill();
    }
    context.restore();
  }

  function drawEnemy(e, night) {
    context.save();
    context.translate(e.x, e.y);
    const bob = Math.sin(e.walkPhase) * 2;
    const flash = e.flash > 0;
    if (flash) {
      context.shadowColor = '#ffffff';
      context.shadowBlur = 16;
    }
    if (e.kind === KIND_WOLF) {
      context.fillStyle = mix(PALETTE.wolf, '#23262e', night * 0.3);
      context.beginPath();
      context.ellipse(0, bob * 0.4, 20, 11, 0, 0, TAU);
      context.fill();
      const dir = e.x < FIELD.width / 2 ? 1 : -1;
      context.beginPath();
      context.arc(dir * 18, -6 + bob * 0.4, 9, 0, TAU);
      context.fill();
      context.beginPath();
      context.moveTo(dir * 14, -13);
      context.lineTo(dir * 18, -21);
      context.lineTo(dir * 22, -12);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(-dir * 18, 0);
      context.lineTo(-dir * 26, -4 + bob);
      context.lineTo(-dir * 24, 4);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.wolfEye;
      context.beginPath();
      context.arc(dir * 21, -8 + bob * 0.4, 2.2, 0, TAU);
      context.fill();
    } else {
      // Shade: a drifting wisp with violet eyes.
      context.fillStyle = mix(PALETTE.shade, '#171226', night * 0.2);
      context.beginPath();
      context.moveTo(0, -22 + bob);
      context.quadraticCurveTo(16, -8, 12, 10 + bob);
      context.lineTo(6, 4 + bob);
      context.lineTo(0, 12 + bob);
      context.lineTo(-6, 4 + bob);
      context.lineTo(-12, 10 + bob);
      context.quadraticCurveTo(-16, -8, 0, -22 + bob);
      context.fill();
      context.fillStyle = PALETTE.shadeEye;
      context.beginPath();
      context.arc(-5, -10 + bob, 2.6, 0, TAU);
      context.arc(5, -10 + bob, 2.6, 0, TAU);
      context.fill();
    }
    context.restore();
  }

  function drawPlayer(state, night) {
    const p = state.player;
    context.save();
    context.translate(p.x, p.y);
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(0, 12, 16, 6, 0, 0, TAU);
    context.fill();
    const blink = p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0;
    if (!blink) {
      const bob = p.moving ? Math.sin(performance.now() / 90) * 2 : 0;
      // Body: a green tunic.
      context.fillStyle = mix('#4d7a45', '#2f4a2a', night * 0.5);
      context.beginPath();
      context.ellipse(0, 2 + bob * 0.3, 13, 12, 0, 0, TAU);
      context.fill();
      // Head and hood.
      context.fillStyle = mix('#e8b98a', '#a8845f', night * 0.5);
      context.beginPath();
      context.arc(0, -12 + bob * 0.3, 9, 0, TAU);
      context.fill();
      context.fillStyle = mix(PALETTE.hood, '#4a2d1b', night * 0.5);
      context.beginPath();
      context.arc(0, -13 + bob * 0.3, 11, Math.PI * 0.95, Math.PI * 2.05);
      context.lineTo(0, -6 + bob * 0.3);
      context.closePath();
      context.fill();
      // Eyes look where the player faces.
      context.fillStyle = '#1d2417';
      context.beginPath();
      context.arc(Math.cos(p.facing) * 3 - 3, -12 + bob * 0.3 + Math.sin(p.facing) * 2, 1.6, 0, TAU);
      context.arc(Math.cos(p.facing) * 3 + 3, -12 + bob * 0.3 + Math.sin(p.facing) * 2, 1.6, 0, TAU);
      context.fill();
      // The axe swing: a sweeping arc in front of the player.
      if (p.swing > 0) {
        const t = 1 - p.swing / PLAYER.swingTime;
        const ang = p.swingAngle - 1.1 + t * 2.2;
        const hx = Math.cos(ang) * 30;
        const hy = Math.sin(ang) * 30;
        context.strokeStyle = 'rgba(255, 240, 180, 0.85)';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(0, 0, 30, p.swingAngle - 1.1, ang);
        context.stroke();
        context.fillStyle = '#c9c9cf';
        context.beginPath();
        context.arc(hx, hy - 4, 7, 0, TAU);
        context.fill();
        context.fillStyle = '#8a6a42';
        context.fillRect(hx - 2, hy - 4, 4, 12);
      } else {
        // Axe resting on the shoulder.
        context.strokeStyle = mix('#8a6a42', '#5a452c', night * 0.5);
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(10, -2);
        context.lineTo(18, -16);
        context.stroke();
        context.fillStyle = '#c9c9cf';
        context.beginPath();
        context.arc(19, -18, 6, 0, TAU);
        context.fill();
      }
    }
    context.restore();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = clamp01(p.life / p.maxLife);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
    for (const f of state.floats) {
      if (!f.active) continue;
      context.globalAlpha = clamp01(f.life);
      text(f.text, f.x, f.y, 18, '#ffffff', 'center');
    }
    context.globalAlpha = 1;
  }

  function drawNightVeil(state) {
    const night = nightAmount(state.clock);
    if (night <= 0.02) return;
    darkCtx.setTransform(1, 0, 0, 1, 0, 0);
    darkCtx.clearRect(0, 0, FIELD.width, FIELD.height);
    darkCtx.fillStyle = PALETTE.nightVeil;
    darkCtx.globalAlpha = night;
    darkCtx.fillRect(0, 0, FIELD.width, FIELD.height);
    darkCtx.globalAlpha = 1;
    darkCtx.globalCompositeOperation = 'destination-out';
    function hole(x, y, radius) {
      const g = darkCtx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      darkCtx.fillStyle = g;
      darkCtx.beginPath();
      darkCtx.arc(x, y, radius, 0, TAU);
      darkCtx.fill();
    }
    if (state.campfire.lit) hole(state.campfire.x, state.campfire.y, CAMPFIRE.lightRadius);
    for (const b of state.builds) {
      if (b.kind === KIND_TORCH) hole(b.x, b.y, CRAFT.torch.lightRadius);
    }
    hole(state.player.x, state.player.y, 90);
    darkCtx.globalCompositeOperation = 'source-over';
    context.drawImage(dark, 0, 0);
  }

  function bar(x, y, value, max, back, fill, label) {
    context.fillStyle = back;
    context.fillRect(x, y, BAR.w, BAR.h);
    context.fillStyle = fill;
    context.fillRect(x + 2, y + 2, (BAR.w - 4) * clamp01(value / max), BAR.h - 4);
    text(label, x + BAR.w + 10, y + BAR.h - 3, 16, PALETTE.text, 'left');
  }

  function drawHud(state, muted) {
    const p = state.player;
    // Top bar.
    context.fillStyle = 'rgba(20, 26, 16, 0.72)';
    context.fillRect(0, 0, FIELD.width, 64);
    text('EMBERWOOD', 20, 40, 26, PALETTE.text, 'left');
    bar(210, 16, p.hp, PLAYER.maxHp, PALETTE.hpBack, PALETTE.hp, `♥ ${Math.ceil(p.hp)}`);
    bar(210, 38, p.hunger, PLAYER.maxHunger, PALETTE.hungerBack, PALETTE.hunger, `🍖 ${Math.ceil(p.hunger)}`);
    // Day clock: a small dial with the sun/moon.
    const cx = 640;
    const cy = 32;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(cx, cy, 20, 0, TAU);
    context.stroke();
    const dayT = state.clock / NIGHT_START;
    const ang = -Math.PI / 2 + clamp01(state.clock) * Math.PI * 2 * 0.5;
    const dialX = cx + Math.cos(ang) * 14;
    const dialY = cy + Math.sin(ang) * 14;
    context.fillStyle = state.night ? '#f0eede' : '#ffd65a';
    context.beginPath();
    context.arc(dialX, dialY, 7, 0, TAU);
    context.fill();
    text(`Day ${Math.min(state.day, DAYS_TO_WIN)} / ${DAYS_TO_WIN}`, cx + 30, 38, 20, PALETTE.text, 'left');
    text(state.night ? '🌙 Night — they hunt' : '☀ Day — gather & build', cx + 30, 58, 14, state.night ? '#ffb3ab' : PALETTE.muted, 'left');
    // Inventory slots, bottom left.
    const slots = [
      ['🪵', 'Wood', state.inv.wood],
      ['🪨', 'Stone', state.inv.stone],
      ['🫐', 'Berry', state.inv.berry],
      ['🌿', 'Herb', state.inv.herb],
    ];
    for (let i = 0; i < slots.length; i += 1) {
      const [icon, name, count] = slots[i];
      const x = 20 + i * 104;
      const y = FIELD.height - 56;
      context.fillStyle = 'rgba(20, 26, 16, 0.72)';
      context.fillRect(x, y, 96, 44);
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 1.5;
      context.strokeRect(x + 0.5, y + 0.5, 96, 44);
      text(icon, x + 10, y + 30, 20, PALETTE.text, 'left');
      text(`${name} ${count}`, x + 38, y + 29, 16, PALETTE.text, 'left');
    }
    // Craft hints, bottom right.
    text('1 Eat berry · 2 Torch (2🪵+1🌿) · 3 Fence (3🪵+2🪨) · 4 Bandage (1🌿) · F Feed fire', FIELD.width - 20, FIELD.height - 40, 14, PALETTE.muted, 'right');
    text('WASD / arrows move · Space or click swing · P pause · M mute', FIELD.width - 20, FIELD.height - 20, 14, PALETTE.muted, 'right');
    if (muted) text('🔇 muted', FIELD.width - 20, 92, 15, PALETTE.muted, 'right');
    // Night wave banner.
    if (state.night && state.waveLeft > 0) {
      text(`⚠ ${state.waveLeft} creature${state.waveLeft === 1 ? '' : 's'} left tonight — stay in the firelight!`, FIELD.width / 2, 92, 19, '#ffb3ab', 'center');
    }
    if (!state.campfire.lit) {
      text('🔥 The fire is OUT — press F near it with 2 wood to relight!', FIELD.width / 2, 116, 18, '#ffb347', 'center');
    }
    if (state.day === DAYS_TO_WIN && !state.night) {
      text('Last day — survive one more night to win!', FIELD.width / 2, 92, 18, '#ffe9a8', 'center');
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10, 14, 8, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = accent ?? PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x + 1.5, y + 1.5, PANEL.width - 3, height - 3);
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + PANEL.top + i * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.fireCore, 'center');
  }

  /** Paint one frame: the world, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, muted) {
    const night = nightAmount(state.clock);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#0d1526';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGround(state);
    // Draw order: resources behind the campfire clearing, then builds, fire, enemies, player.
    const sorted = [...state.resources].sort((a, b) => a.y - b.y);
    for (const r of sorted) drawResource(r, night);
    for (const b of state.builds) drawBuild(b, night);
    drawCampfire(state, night);
    const foes = [...state.enemies].filter((e) => e.active).sort((a, b) => a.y - b.y);
    for (const e of foes) drawEnemy(e, night);
    drawPlayer(state, night);
    drawParticles(state);
    drawNightVeil(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('EMBERWOOD', ['Survive five nights in the Hollow Wood.', 'Gather wood, stone, berries and herbs by day.', 'Build torches and fences. Keep the fire burning.', 'At night the wolves come — the firelight is your shield.', `Best score: ${best}`], 'Press Space or click to begin', PALETTE.fireCore);
      return;
    }
    drawHud(state, muted);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The wood waits for you.'], 'Press P to keep surviving', PALETTE.panelEdge);
    } else if (screen === SCREEN_OVER) {
      const cause = state.player.hunger === 0 ? 'You starved under the Hollow Wood.' : 'The night claimed you.';
      drawPanel('The wood goes quiet', [cause, `You survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'} · ${state.kills} creatures driven off`, `Score ${state.score} · Best ${best}`], 'Press Space or click to try again', PALETTE.hp);
    } else if (screen === SCREEN_WIN) {
      drawPanel('DAWN BREAKS — YOU SURVIVED', ['Five nights in the Hollow Wood, and you are still here.', `Score ${state.score} · Best ${best} · ${state.kills} creatures driven off`], 'Press Space or click to play again', PALETTE.fireCore);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
