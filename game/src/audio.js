// audio.js — small WebAudio synth for steps, chimes, weather and tower bells.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; return muted; }
export function isMuted() { return muted; }

function ensureContext() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, when = 0, slideTo = null) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t = ac.currentTime + when;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t); osc.stop(t + dur + 0.05);
}

export function playStep(onRoad) { tone(onRoad ? 140 : 95, 0.07, 'triangle', 0.025); }
export function playCoin() { tone(880, 0.12, 'sine', 0.07); tone(1318, 0.18, 'sine', 0.06, 0.07); }
export function playDiscovery() { [523, 659, 784].forEach((f, i) => tone(f, 0.32, 'sine', 0.07, i * 0.11)); }
export function playTowerBell() { tone(392, 1.4, 'sine', 0.11); tone(587, 1.1, 'sine', 0.06, 0.05); tone(784, 0.9, 'sine', 0.045, 0.1); }
export function playVictory() { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.7, 'triangle', 0.09, i * 0.16)); }
export function playBoard() { tone(220, 0.14, 'triangle', 0.06, 0, 330); }
export function playTalk() { tone(440, 0.09, 'sine', 0.04); tone(554, 0.11, 'sine', 0.04, 0.08); }
export function unlockAudio() { ensureContext(); }
