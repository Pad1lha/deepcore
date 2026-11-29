/**
 * Synthesized sound effects (Web Audio, no audio files).
 * The context is created on the first user gesture, as browsers require.
 */
type Sfx = 'buy' | 'buyBig' | 'coin' | 'rare' | 'region' | 'achievement' | 'unlock' | 'error' | 'tick' | 'rupture';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;
const lastPlay: Record<string, number> = {};

export function setSoundEnabled(v: boolean) { enabled = v; }
export function soundEnabled() { return enabled; }

function ensure() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);
  } catch { ctx = null; }
  return ctx;
}

/** Call from a user gesture to unlock audio. */
export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, slideTo?: number) {
  const c = ctx!;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g); g.connect(master!);
  o.start(start); o.stop(start + dur + 0.02);
}

function noise(start: number, dur: number, vol: number, freq: number) {
  const c = ctx!;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master!);
  src.start(start);
}

export function play(name: Sfx) {
  if (!enabled) return;
  const c = ensure();
  if (!c || c.state !== 'running') return;
  const now = c.currentTime;
  // rate limit per sound so bursts never become noise
  const min = name === 'coin' ? 0.09 : name === 'tick' ? 0.05 : 0.04;
  if (now - (lastPlay[name] ?? -1) < min) return;
  lastPlay[name] = now;
  switch (name) {
    case 'buy':
      tone(520, now, 0.08, 'square', 0.25, 880);
      tone(1040, now + 0.05, 0.1, 'triangle', 0.18);
      break;
    case 'buyBig':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, now + i * 0.05, 0.16, 'triangle', 0.25));
      break;
    case 'coin':
      tone(1320, now, 0.06, 'square', 0.12);
      tone(1760, now + 0.04, 0.09, 'square', 0.1);
      break;
    case 'tick':
      tone(300, now, 0.03, 'triangle', 0.06);
      break;
    case 'rare':
      [784, 988, 1318, 1568].forEach((f, i) => tone(f, now + i * 0.07, 0.35, 'sine', 0.22));
      noise(now, 0.4, 0.08, 6000);
      break;
    case 'region':
      tone(110, now, 1.2, 'sawtooth', 0.18, 55);
      noise(now, 1.0, 0.25, 300);
      [392, 523, 659].forEach((f, i) => tone(f, now + 0.3 + i * 0.12, 0.6, 'triangle', 0.18));
      break;
    case 'achievement':
      [659, 784, 988, 1318].forEach((f, i) => tone(f, now + i * 0.09, 0.3, 'triangle', 0.22));
      break;
    case 'unlock':
      tone(440, now, 0.15, 'triangle', 0.2, 880);
      tone(880, now + 0.12, 0.3, 'sine', 0.18);
      break;
    case 'error':
      tone(180, now, 0.12, 'square', 0.12, 120);
      break;
    case 'rupture':
      tone(60, now, 2, 'sawtooth', 0.3, 30);
      noise(now, 1.6, 0.4, 200);
      [262, 330, 392, 523, 659].forEach((f, i) => tone(f, now + 0.8 + i * 0.1, 1, 'sine', 0.2));
      break;
  }
}
