// config.js — world size, palette, tuning constants and seeded randomness.
export const VIEW_W = 1280;
export const VIEW_H = 800;
export const WORLD_W = 12000;
export const WORLD_H = 9000;
export const DAY_SECONDS = 360; // one full day-night cycle
export const SAVE_KEY = 'emberreach-lantern-road-v1';

export const PALETTE = {
  ink: '#1c1a2e', paper: '#f6ead2', gold: '#f2b64f', ember: '#ff8a4c',
  teal: '#2e7f86', panel: 'rgba(24,22,44,0.82)', panelEdge: 'rgba(246,234,210,0.35)',
};

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const angleTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);

export function formatDistance(px) {
  const m = Math.round(px / 10);
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`;
}

export function clockLabel(dayT) {
  const hours = ((dayT % 1) + 1) % 1 * 24;
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// Daylight factor 0 (deep night) .. 1 (noon), with a long golden dusk.
export function daylight(dayT) {
  const s = Math.sin((((dayT % 1) + 1) % 1) * Math.PI * 2 - Math.PI / 2);
  return clamp(0.5 + s * 0.62, 0, 1);
}
export function duskFactor(dayT) {
  const t = ((dayT % 1) + 1) % 1;
  const d = Math.min(Math.abs(t - 0.76), Math.abs(t - 0.27));
  return clamp(1 - d / 0.09, 0, 1);
}
