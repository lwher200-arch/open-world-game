// world.js — the five regions, terrain, road and river network of Emberreach.
import { WORLD_W, WORLD_H, mulberry32, clamp, dist } from './config.js';

export const REGIONS = [
  { id: 'harbour', name: 'Harbour Town', x: 1500, y: 6800, ground: '#7fae5a', ground2: '#67954a', accent: '#e8c87a' },
  { id: 'pinewood', name: 'Pinewood', x: 3300, y: 3600, ground: '#4e7d4a', ground2: '#3c653c', accent: '#2c4f33' },
  { id: 'saltflats', name: 'Salt Flats', x: 6800, y: 7000, ground: '#e3d3a8', ground2: '#d3bd8d', accent: '#b98d5e' },
  { id: 'canyon', name: 'Ember Canyon', x: 8200, y: 4200, ground: '#c47a4a', ground2: '#a85f38', accent: '#7c4028' },
  { id: 'snowpeak', name: 'Snowpeak', x: 9800, y: 1500, ground: '#dfe9f2', ground2: '#c3d4e6', accent: '#8fb0cc' },
];

export const TOWNS = [
  { id: 'harbour-town', name: 'Harbour Town', x: 1500, y: 6900, houses: 26, roof: '#b5523c' },
  { id: 'pine-village', name: 'Pine Village', x: 3400, y: 3700, houses: 16, roof: '#5d7a4a' },
  { id: 'salt-camp', name: 'Salt Camp', x: 6800, y: 7050, houses: 12, roof: '#c9a35c' },
  { id: 'canyon-post', name: 'Canyon Post', x: 8200, y: 4350, houses: 12, roof: '#8a4a34' },
  { id: 'peak-shrine-town', name: 'Shrine Hamlet', x: 9650, y: 2050, houses: 10, roof: '#4a6a8a' },
];

// Roads join every town to the next; the Lantern Road is the spine of the game.
export const ROADS = [
  [[1500, 6900], [2300, 6000], [2900, 4800], [3400, 3700]],
  [[3400, 3700], [4700, 3300], [6100, 3600], [7400, 4000], [8200, 4350]],
  [[8200, 4350], [8800, 3300], [9300, 2600], [9650, 2050]],
  [[1500, 6900], [3200, 7300], [5000, 7200], [6800, 7050]],
  [[6800, 7050], [7500, 5800], [8000, 5000], [8200, 4350]],
  [[3400, 3700], [4200, 5200], [5200, 6500], [6800, 7050]],
];

export const RIVER = [[10500, 600], [9200, 1900], [8400, 3200], [7200, 4700], [5600, 5600], [3900, 6400], [2400, 7400], [900, 8300], [200, 9000]];
export const COAST_X = 620; // sea west of this line, harbour bay carved below

export function regionAt(x, y) {
  let best = REGIONS[0]; let bestD = Infinity;
  for (const r of REGIONS) { const d = dist(x, y, r.x, r.y); if (d < bestD) { bestD = d; best = r; } }
  return best;
}

function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax; const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return dist(px, py, ax + dx * t, ay + dy * t);
}

export function polylineDistance(points, x, y) {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    best = Math.min(best, segmentDistance(x, y, points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]));
  }
  return best;
}

export function isWater(x, y) {
  if (x < COAST_X + Math.sin(y / 700) * 160) return true; // western sea
  return polylineDistance(RIVER, x, y) < 95; // the river
}
export function isRoad(x, y) {
  return ROADS.some((road) => polylineDistance(road, x, y) < 62);
}
export function isMountain(x, y) {
  return dist(x, y, 10100, 1100) < 780 || dist(x, y, 8800, 900) < 560 || dist(x, y, 11000, 2600) < 620;
}

// Speed multiplier for a traveller: roads reward route choice, wilds tax it.
export function terrainSpeed(x, y, mode, weather) {
  if (mode === 'boat') return isWater(x, y) ? 1 : 0.12;
  if (isWater(x, y)) return 0.34; // wading the shallows
  let s = 1;
  if (isRoad(x, y)) s = mode === 'cart' ? 1.45 : 1.18;
  else if (mode === 'cart') s = 0.62;
  if (isMountain(x, y)) s *= 0.55;
  const region = regionAt(x, y).id;
  if (region === 'saltflats' && !isRoad(x, y)) s *= 0.85;
  if (region === 'snowpeak' && !isRoad(x, y)) s *= 0.8;
  if (weather === 'rain' && !isRoad(x, y)) s *= 0.82; // mud
  return s;
}

// Deterministic scatter: trees, rocks, houses, fields, lamps along the roads.
export function buildProps(seed = 42) {
  const rng = mulberry32(seed);
  const props = [];
  for (let i = 0; i < 2600; i++) {
    const x = 500 + rng() * (WORLD_W - 900);
    const y = 300 + rng() * (WORLD_H - 600);
    if (isWater(x, y) || isRoad(x, y)) continue;
    const region = regionAt(x, y).id;
    const roll = rng();
    let kind = 'grass';
    if (region === 'pinewood') kind = roll < 0.78 ? 'pine' : 'rock';
    else if (region === 'snowpeak') kind = roll < 0.5 ? 'snowpine' : 'rock';
    else if (region === 'canyon') kind = roll < 0.55 ? 'rock' : 'cactus';
    else if (region === 'saltflats') kind = roll < 0.4 ? 'saltcrystal' : 'grass';
    else kind = roll < 0.45 ? 'tree' : roll < 0.6 ? 'field' : 'grass';
    props.push({ kind, x, y, s: 0.75 + rng() * 0.7, rot: rng() * Math.PI * 2 });
  }
  for (const town of TOWNS) {
    for (let i = 0; i < town.houses; i++) {
      const a = rng() * Math.PI * 2;
      const r = 90 + rng() * 430;
      const x = town.x + Math.cos(a) * r;
      const y = town.y + Math.sin(a) * r * 0.78;
      if (isWater(x, y)) continue;
      props.push({ kind: 'house', x, y, s: 0.85 + rng() * 0.55, rot: (rng() - 0.5) * 0.5, roof: town.roof });
    }
    props.push({ kind: 'well', x: town.x, y: town.y, s: 1, rot: 0 });
    props.push({ kind: 'market', x: town.x + 150, y: town.y + 90, s: 1, rot: 0, roof: town.roof });
  }
  // Lantern posts line the Lantern Road so routes read at dusk.
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, ay] = road[i]; const [bx, by] = road[i + 1];
      const steps = Math.floor(dist(ax, ay, bx, by) / 520);
      for (let sIdx = 1; sIdx < steps; sIdx++) {
        const t = sIdx / steps;
        props.push({ kind: 'lamp', x: ax + (bx - ax) * t + 70, y: ay + (by - ay) * t - 40, s: 1, rot: 0 });
      }
    }
  }
  props.sort((a, b) => a.y - b.y);
  return props;
}

export const NPCS = [
  { name: 'Mara the ferryman', x: 1750, y: 6650, line: 'The river road is quicker by boat, if the fog lets you see it.', hue: '#2e7f86' },
  { name: 'Old Tobin', x: 3350, y: 3600, line: 'Pinewood paths hide survey stones. Walk slow, look often.', hue: '#5d7a4a' },
  { name: 'Sef of the Salt Camp', x: 6850, y: 6950, line: 'Cross the flats at dawn. By noon the salt sings and stings.', hue: '#c9a35c' },
  { name: 'Rook the canyon guide', x: 8150, y: 4250, line: 'Canyon wind pushes carts sideways. Keep to the lantern posts.', hue: '#8a4a34' },
  { name: 'Sister Wren', x: 9600, y: 1980, line: 'Light all five towers and the whole road answers with light.', hue: '#4a6a8a' },
  { name: 'Pell the carter', x: 4800, y: 6900, line: 'A cart flies on the road and crawls off it. Choose your route.', hue: '#b5523c' },
];
