// player.js — walking, cart and boat movement with weight, stamina and terrain.
import { WORLD_W, WORLD_H, clamp } from './config.js';
import { terrainSpeed, isWater } from './world.js';

export function createPlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, facing: -Math.PI / 2, walkPhase: 0,
    mode: 'foot', stamina: 100, coins: 24, rations: 3,
    distanceTravelled: 0, moving: false, speedNow: 0,
  };
}

export const VEHICLES = [
  { id: 'cart-harbour', kind: 'cart', name: 'Harbour cart', x: 1620, y: 6780, angle: -0.6 },
  { id: 'boat-harbour', kind: 'boat', name: 'River boat', x: 2320, y: 7350, angle: 0.8 },
  { id: 'cart-pine', kind: 'cart', name: 'Pinewood cart', x: 3520, y: 3820, angle: 0.4 },
  { id: 'cart-salt', kind: 'cart', name: 'Salt cart', x: 6920, y: 7160, angle: -1.2 },
  { id: 'boat-bridge', kind: 'boat', name: 'Bridge boat', x: 5480, y: 5720, angle: -0.4 },
  { id: 'cart-canyon', kind: 'cart', name: 'Canyon cart', x: 8320, y: 4460, angle: 1.1 },
];

const BASE_SPEED = { foot: 265, cart: 470, boat: 520 };
const ACCEL = { foot: 1500, cart: 620, boat: 520 }; // vehicles have weight
const DRAG = { foot: 7.5, cart: 1.9, boat: 1.35 };

export function updatePlayer(player, input, dt, weather) {
  const ix = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const iy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const mag = Math.hypot(ix, iy);
  let sprint = 1;
  if (player.mode === 'foot' && input.sprint && mag > 0 && player.stamina > 1) {
    sprint = 1.55;
    player.stamina = Math.max(0, player.stamina - dt * 16);
  } else {
    player.stamina = Math.min(100, player.stamina + dt * (mag > 0 ? 5 : 13));
  }
  const terrain = terrainSpeed(player.x, player.y, player.mode, weather);
  if (mag > 0) {
    const a = ACCEL[player.mode] * terrain * sprint;
    player.vx += (ix / mag) * a * dt;
    player.vy += (iy / mag) * a * dt;
    player.facing = Math.atan2(iy, ix);
  }
  const drag = Math.exp(-DRAG[player.mode] * dt);
  player.vx *= drag; player.vy *= drag;
  const maxSpeed = BASE_SPEED[player.mode] * terrain * sprint;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > maxSpeed && speed > 0) {
    player.vx *= maxSpeed / speed; player.vy *= maxSpeed / speed;
  }
  const nx = clamp(player.x + player.vx * dt, 90, WORLD_W - 90);
  const ny = clamp(player.y + player.vy * dt, 90, WORLD_H - 90);
  // A boat grounds on land; a cart will not swim. Foot can wade anywhere.
  if (player.mode === 'boat' && !isWater(nx, ny) && speed > 40) {
    player.vx *= 0.25; player.vy *= 0.25;
  } else if (player.mode === 'cart' && isWater(nx, ny)) {
    player.vx *= 0.3; player.vy *= 0.3;
  } else {
    player.distanceTravelled += Math.hypot(nx - player.x, ny - player.y);
    player.x = nx; player.y = ny;
  }
  player.speedNow = Math.hypot(player.vx, player.vy);
  player.moving = player.speedNow > 24;
  if (player.moving) player.walkPhase += dt * player.speedNow / 26;
  return player;
}

// Board or leave the nearest vehicle; returns a message for the HUD.
export function toggleVehicle(state) {
  const p = state.player;
  if (p.mode !== 'foot') {
    const v = state.vehicles.find((item) => item.id === state.ridingId);
    if (v) { v.x = p.x; v.y = p.y; v.angle = p.facing; }
    const name = p.mode === 'cart' ? 'cart' : 'boat';
    p.mode = 'foot'; state.ridingId = null;
    p.x += Math.cos(p.facing + Math.PI / 2) * 46;
    p.y += Math.sin(p.facing + Math.PI / 2) * 46;
    return `You step down from the ${name}.`;
  }
  let best = null; let bestD = 170;
  for (const v of state.vehicles) {
    const d = Math.hypot(v.x - p.x, v.y - p.y);
    if (d < bestD) { bestD = d; best = v; }
  }
  if (!best) return null;
  p.mode = best.kind; state.ridingId = best.id;
  p.x = best.x; p.y = best.y; p.facing = best.angle;
  return best.kind === 'cart'
    ? 'You take the cart. Roads are fast, wilds are slow.'
    : 'You push off in the boat. Follow the river and the coast.';
}

export function nearestVehicle(state, maxDist = 190) {
  if (state.player.mode !== 'foot') return null;
  let best = null; let bestD = maxDist;
  for (const v of state.vehicles) {
    const d = Math.hypot(v.x - state.player.x, v.y - state.player.y);
    if (d < bestD) { bestD = d; best = v; }
  }
  return best;
}
