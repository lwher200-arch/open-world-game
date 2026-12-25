// quests.js — commissions, discovery journal and the five-tower victory.
import { mulberry32, dist } from './config.js';
import { TOWNS } from './world.js';
import { LANDMARKS, LANTERN_TOWERS } from './landmarks.js';

const KINDS = [
  { kind: 'delivery', verb: 'Deliver parcel →', reward: [18, 34] },
  { kind: 'survey', verb: 'Survey marker →', reward: [22, 40] },
  { kind: 'rescue', verb: 'Bring rations →', reward: [26, 46] },
];

export function makeCommission(rng, fromX, fromY, serial) {
  const targets = [...TOWNS, ...LANDMARKS];
  let target = targets[Math.floor(rng() * targets.length)];
  let guard = 0;
  while (dist(fromX, fromY, target.x, target.y) < 1800 && guard++ < 24) {
    target = targets[Math.floor(rng() * targets.length)];
  }
  const spec = KINDS[Math.floor(rng() * KINDS.length)];
  const journey = dist(fromX, fromY, target.x, target.y);
  const reward = Math.round(spec.reward[0] + rng() * (spec.reward[1] - spec.reward[0]) + journey / 260);
  return {
    id: `commission-${serial}`, kind: spec.kind,
    title: `${spec.verb} ${target.name}`,
    targetName: target.name, x: target.x, y: target.y,
    reward, startedAt: 0, startDistance: journey, routeBonus: 0,
  };
}

// Always three commissions on the board; finishing one posts a fresh one.
export function ensureCommissions(state) {
  while (state.commissions.length < 3) {
    state.commissionSerial += 1;
    const c = makeCommission(state.rng, state.player.x, state.player.y, state.commissionSerial);
    c.startedAt = state.time;
    state.commissions.push(c);
  }
}

// Returns events the main loop turns into banners, sound and saved progress.
export function updateQuests(state, dt) {
  const events = [];
  const p = state.player;
  ensureCommissions(state);
  for (const c of [...state.commissions]) {
    if (dist(p.x, p.y, c.x, c.y) < 210) {
      const swift = state.time - c.startedAt < c.startDistance / 330;
      const bonus = swift ? Math.round(c.reward * 0.5) : 0; // a chosen route pays
      const paid = c.reward + bonus;
      p.coins += paid;
      if (c.kind === 'rescue') p.rations += 1;
      state.commissionsDone += 1;
      state.commissions = state.commissions.filter((item) => item.id !== c.id);
      events.push({ type: 'commission', title: 'Commission complete', body: `${c.targetName} · +${paid} coins${bonus ? ' (swift route bonus)' : ''}` });
      ensureCommissions(state);
    }
  }
  for (const lm of LANDMARKS) {
    if (!state.discovered.has(lm.id) && dist(p.x, p.y, lm.x, lm.y) < 460) {
      state.discovered.add(lm.id);
      p.coins += 12;
      events.push({ type: 'discovery', title: `Discovered: ${lm.name}`, body: `${lm.note} (+12 coins)` });
    }
  }
  void dt;
  return events;
}

export function nearestTower(state, maxDist = 260) {
  let best = null; let bestD = maxDist;
  for (const tower of LANTERN_TOWERS) {
    const d = dist(state.player.x, state.player.y, tower.x, tower.y);
    if (d < bestD) { bestD = d; best = tower; }
  }
  return best;
}

// Light a tower with F. Lighting the fifth wins the game.
export function lightNearestTower(state) {
  const tower = nearestTower(state);
  if (!tower) return null;
  if (state.litTowers.has(tower.id)) return { type: 'info', title: tower.name, body: 'This lantern already burns.' };
  state.litTowers.add(tower.id);
  const lit = state.litTowers.size;
  if (lit >= LANTERN_TOWERS.length) {
    state.won = true;
    return { type: 'victory', title: 'The Lantern Road is lit', body: 'Five towers answer each other across Emberreach.' };
  }
  return { type: 'tower', title: `${tower.name} lit (${lit}/5)`, body: 'Its light joins the road. Four regions still wait.' };
}

// Two honest ways to every commission: the road is longer but fast and
// safe; cross-country is shorter, slower, and passes undiscovered places.
// Speeds mirror player.js terrain rules, so the choice the panel shows is
// the choice the world enforces.
export function routeChoices(state, target) {
  if (!target) return null;
  const direct = Math.hypot(target.x - state.player.x, target.y - state.player.y);
  const mode = state.player.mode;
  const roadSpeed = mode === 'cart' ? 330 : mode === 'boat' ? 300 : 215;
  const wildSpeed = mode === 'cart' ? 120 : mode === 'boat' ? 300 : 128;
  const rain = state.weather === 'rain' ? 0.72 : 1;
  const roadDist = direct * 1.38;
  return {
    road: { dist: roadDist, minutes: roadDist / roadSpeed / 60, note: 'fast, safe' },
    wild: { dist: direct, minutes: direct / (wildSpeed * rain) / 60, note: state.weather === 'rain' ? 'mud slows you' : 'slow, discoveries' },
  };
}

export function trackedCommission(state) {
  if (!state.commissions.length) return null;
  return state.commissions[state.tracked % state.commissions.length];
}

export function freshQuestState(seed = 42) {
  return {
    rng: mulberry32(seed + 777), commissions: [], commissionSerial: 0,
    commissionsDone: 0, discovered: new Set(), litTowers: new Set(), tracked: 0,
  };
}
