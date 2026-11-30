// All sound is synthesised with WebAudio: no audio files, no network. A tiny helper builds
// short oscillator blips with an envelope, and the game calls the named sounds below. The
// context is created on the first user gesture, so browsers never block it.

export function createAudio() {
  let context = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (context === null) {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.22;
      master.connect(context.destination);
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  /** One blip: a sine/triangle/sawtooth note sliding from `from` Hz to `to` Hz. */
  function blip({ type = 'sine', from = 440, to = null, dur = 0.12, vol = 1, delay = 0 }) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.5 * vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /** A short burst of filtered noise (a thock, a rustle, a crackle). */
  function noise({ dur = 0.08, vol = 0.8, freq = 1200, delay = 0 }) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    const t0 = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    chop() {
      noise({ dur: 0.07, vol: 0.9, freq: 900 });
      blip({ type: 'triangle', from: 180, to: 90, dur: 0.09, vol: 0.7 });
    },
    pickup() {
      blip({ type: 'sine', from: 660, to: 990, dur: 0.12, vol: 0.8 });
    },
    hit() {
      noise({ dur: 0.12, vol: 1, freq: 500 });
      blip({ type: 'sawtooth', from: 140, to: 60, dur: 0.16, vol: 0.8 });
    },
    hurt() {
      blip({ type: 'sawtooth', from: 220, to: 70, dur: 0.25, vol: 1 });
    },
    craft() {
      blip({ type: 'sine', from: 523, dur: 0.1, vol: 0.8 });
      blip({ type: 'sine', from: 784, dur: 0.14, vol: 0.8, delay: 0.09 });
    },
    eat() {
      blip({ type: 'sine', from: 300, to: 520, dur: 0.1, vol: 0.7 });
      blip({ type: 'sine', from: 380, to: 620, dur: 0.1, vol: 0.6, delay: 0.1 });
    },
    wolf() {
      blip({ type: 'sawtooth', from: 90, to: 55, dur: 0.7, vol: 0.7 });
      blip({ type: 'sawtooth', from: 130, to: 70, dur: 0.5, vol: 0.4, delay: 0.05 });
    },
    dawn() {
      blip({ type: 'sine', from: 392, dur: 0.18, vol: 0.7 });
      blip({ type: 'sine', from: 523, dur: 0.18, vol: 0.7, delay: 0.12 });
      blip({ type: 'sine', from: 659, dur: 0.28, vol: 0.7, delay: 0.24 });
    },
    dusk() {
      blip({ type: 'sine', from: 330, to: 220, dur: 0.4, vol: 0.7 });
      blip({ type: 'sine', from: 220, to: 165, dur: 0.5, vol: 0.6, delay: 0.2 });
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => blip({ type: 'triangle', from: f, dur: 0.3, vol: 0.8, delay: i * 0.14 }));
    },
    lose() {
      [330, 262, 196, 131].forEach((f, i) => blip({ type: 'triangle', from: f, dur: 0.4, vol: 0.7, delay: i * 0.18 }));
    },
    fire() {
      noise({ dur: 0.25, vol: 0.25, freq: 2400 });
    },
  };
}
