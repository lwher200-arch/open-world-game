// main.js — game state, input, main loop and save/load for Emberreach.
//
// Design notes (for anyone reading the outline): Emberreach is a complete
// open-world game, not a scene. One 12000x9000 world holds five regions
// (Harbour Town, Pinewood, Salt Flats, Ember Canyon, Snowpeak) joined by a
// road network and a river. You cross it on foot (WASD, Shift sprint with
// stamina), by horse cart (fast on roads, slow in the wilds) and by boat
// (river and coast), switching with E. Three commissions are always posted
// (delivery, survey, rescue); finishing one swiftly by choosing a good
// route pays a bonus, so navigation is a decision, not a walk. Ten named
// landmarks fill a discovery journal; a full-screen map (M) matches the
// world road for road, with fog over unexplored ground and click-to-set
// waypoints. Weather (rain mud, fog, snow) and a day-night cycle change
// speed and sight. Lighting the five regional lantern towers (F) wins.
// Files: config (constants), world (regions/roads/river), landmarks,
// player (movement with weight), quests (commissions/discovery/victory),
// render (terrain/towns/travellers/weather), hud (minimap/tracker/map),
// audio (WebAudio synth), shots (deterministic screenshot scenes).
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, DAY_SECONDS, SAVE_KEY, clamp, dist } from './config.js';
import { buildProps, NPCS, regionAt, isRoad } from './world.js';
import { createPlayer, updatePlayer, toggleVehicle, nearestVehicle, VEHICLES } from './player.js';
import { freshQuestState, ensureCommissions, updateQuests, lightNearestTower, nearestTower, trackedCommission } from './quests.js';
import { drawWorld } from './render.js';
import { drawHud } from './hud.js';
import { applyShot } from './shots.js';
import * as audio from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 42);
const shotName = params.get('shot');

export function createState() {
  const quests = freshQuestState(seed);
  const state = {
    time: 0, dayT: 0.34, weather: 'clear', weatherTimer: 55,
    player: createPlayer(1500, 6900),
    vehicles: VEHICLES.map((v) => ({ ...v })),
    ridingId: null,
    props: buildProps(seed),
    npcs: NPCS.map((n, i) => ({ ...n, homeX: n.x, homeY: n.y, phase: i * 1.7, walking: false, walkPhase: 0 })),
    camera: { x: 1500, y: 6900, zoom: 0.62 },
    explored: new Set(), waypoint: null, prompt: null, banner: null,
    showMap: false, showJournal: false, won: false, shot: null, mapRect: null,
    stepTimer: 0, saveTimer: 0,
    ...quests,
  };
  ensureCommissions(state);
  return state;
}

const state = createState();
const input = { up: false, down: false, left: false, right: false, sprint: false };

function showBanner(title, body, seconds = 4.6) {
  state.banner = { title, body, until: state.time + seconds, duration: seconds };
  if (statusEl) statusEl.textContent = `${title}. ${body}`;
}

function saveGame() {
  if (state.shot) return;
  try {
    const p = state.player;
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      x: p.x, y: p.y, coins: p.coins, rations: p.rations,
      discovered: [...state.discovered], litTowers: [...state.litTowers],
      commissionsDone: state.commissionsDone, distanceTravelled: p.distanceTravelled,
      explored: [...state.explored], dayT: state.dayT,
    }));
  } catch { /* storage unavailable: play on without saving */ }
}

function loadGame() {
  if (state.shot) return;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    const p = state.player;
    p.x = clamp(data.x ?? p.x, 90, WORLD_W - 90);
    p.y = clamp(data.y ?? p.y, 90, WORLD_H - 90);
    p.coins = data.coins ?? p.coins;
    p.rations = data.rations ?? p.rations;
    p.distanceTravelled = data.distanceTravelled ?? 0;
    state.discovered = new Set(data.discovered || []);
    state.litTowers = new Set(data.litTowers || []);
    state.commissionsDone = data.commissionsDone || 0;
    state.explored = new Set(data.explored || []);
    state.dayT = data.dayT ?? state.dayT;
    state.camera.x = p.x; state.camera.y = p.y;
    if (state.litTowers.size >= 5) state.won = true;
  } catch { /* a corrupt save never blocks the road */ }
}

function resetGame() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
  const fresh = createState();
  Object.assign(state, fresh);
  showBanner('A new journey', 'Five lanterns wait across Emberreach. The road is yours.');
}

function nearestNpc(maxDist = 190) {
  let best = null; let bestD = maxDist;
  for (const npc of state.npcs) {
    const d = dist(npc.x, npc.y, state.player.x, state.player.y);
    if (d < bestD) { bestD = d; best = npc; }
  }
  return best;
}

function interact() {
  const vehicleMessage = toggleVehicle(state);
  if (vehicleMessage) { showBanner(state.player.mode === 'foot' ? 'On foot' : 'Under way', vehicleMessage, 3.4); audio.playBoard(); return; }
  const npc = nearestNpc();
  if (npc) { showBanner(npc.name, npc.line, 5); audio.playTalk(); }
}

function handleEvent(event) {
  if (!event) return;
  showBanner(event.title, event.body, event.type === 'victory' ? 8 : 5);
  if (event.type === 'commission') audio.playCoin();
  else if (event.type === 'discovery') audio.playDiscovery();
  else if (event.type === 'tower') audio.playTowerBell();
  else if (event.type === 'victory') audio.playVictory();
  saveGame();
}

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
};

window.addEventListener('keydown', (event) => {
  audio.unlockAudio();
  if (KEYMAP[event.code]) { input[KEYMAP[event.code]] = true; event.preventDefault(); return; }
  if (event.repeat) return;
  if (event.code === 'KeyE') interact();
  else if (event.code === 'KeyF') handleEvent(lightNearestTower(state));
  else if (event.code === 'KeyM') { state.showMap = !state.showMap; state.showJournal = false; }
  else if (event.code === 'KeyJ') { state.showJournal = !state.showJournal; state.showMap = false; }
  else if (event.code === 'Escape') { state.showMap = false; state.showJournal = false; }
  else if (event.code === 'Tab') {
    event.preventDefault();
    state.tracked = (state.tracked + 1) % Math.max(1, state.commissions.length);
    const tracked = trackedCommission(state);
    if (tracked) showBanner('Now tracking', tracked.title, 2.6);
  } else if (event.code === 'KeyN') {
    showBanner('Sound', audio.setMuted(!audio.isMuted()) ? 'Muted.' : 'On.', 1.8);
  } else if (event.code === 'KeyR' && state.won) resetGame();
  else if (event.code === 'Equal') state.camera.zoom = clamp(state.camera.zoom * 1.12, 0.34, 1.05);
  else if (event.code === 'Minus') state.camera.zoom = clamp(state.camera.zoom / 1.12, 0.34, 1.05);
});
window.addEventListener('keyup', (event) => {
  if (KEYMAP[event.code]) input[KEYMAP[event.code]] = false;
});

canvas.addEventListener('pointerdown', (event) => {
  audio.unlockAudio();
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (VIEW_W / rect.width);
  const py = (event.clientY - rect.top) * (VIEW_H / rect.height);
  if (state.showMap && state.mapRect) {
    const { mx, my, mw, mh } = state.mapRect;
    if (px >= mx && px <= mx + mw && py >= my && py <= my + mh) {
      state.waypoint = { x: ((px - mx) / mw) * WORLD_W, y: ((py - my) / mh) * WORLD_H };
      showBanner('Waypoint set', 'The dotted trail will guide you there.', 2.4);
    }
    return;
  }
  const wx = state.camera.x + (px - VIEW_W / 2) / state.camera.zoom;
  const wy = state.camera.y + (py - VIEW_H / 2) / state.camera.zoom;
  state.waypoint = { x: clamp(wx, 0, WORLD_W), y: clamp(wy, 0, WORLD_H) };
});

function updateWeather(dt) {
  state.weatherTimer -= dt;
  if (state.weatherTimer > 0) return;
  state.weatherTimer = 48 + state.rng() * 50;
  const region = regionAt(state.player.x, state.player.y).id;
  const roll = state.rng();
  if (region === 'snowpeak') state.weather = roll < 0.55 ? 'snow' : roll < 0.75 ? 'fog' : 'clear';
  else if (region === 'harbour') state.weather = roll < 0.3 ? 'rain' : roll < 0.5 ? 'fog' : 'clear';
  else state.weather = roll < 0.22 ? 'rain' : roll < 0.38 ? 'fog' : 'clear';
}

function updateNpcs(dt) {
  for (const npc of state.npcs) {
    npc.phase += dt * 0.24;
    const tx = npc.homeX + Math.cos(npc.phase) * 210;
    const ty = npc.homeY + Math.sin(npc.phase * 1.31) * 150;
    const d = dist(npc.x, npc.y, tx, ty);
    npc.walking = d > 12;
    if (npc.walking) {
      npc.x += ((tx - npc.x) / d) * 62 * dt;
      npc.y += ((ty - npc.y) / d) * 62 * dt;
      npc.walkPhase += dt * 7;
    }
  }
}

function updatePrompt() {
  const tower = nearestTower(state);
  const vehicle = nearestVehicle(state);
  const npc = nearestNpc();
  if (state.player.mode !== 'foot') state.prompt = `E — step down from the ${state.player.mode}`;
  else if (tower && !state.litTowers.has(tower.id)) state.prompt = `F — light the ${tower.name} (${state.litTowers.size}/5)`;
  else if (vehicle) state.prompt = `E — take the ${vehicle.name}`;
  else if (npc) state.prompt = `E — talk to ${npc.name}`;
  else if (state.waypoint && dist(state.player.x, state.player.y, state.waypoint.x, state.waypoint.y) > 240) {
    state.prompt = `Waypoint ${Math.round(dist(state.player.x, state.player.y, state.waypoint.x, state.waypoint.y) / 10)} m — M for map`;
  } else state.prompt = null;
}

export function update(dt) {
  state.time += dt;
  state.dayT = (state.dayT + dt / DAY_SECONDS) % 1;
  if (!state.showMap && !state.showJournal) {
    updatePlayer(state.player, input, dt, state.weather);
    for (const event of updateQuests(state, dt)) handleEvent(event);
    updateNpcs(dt);
    updateWeather(dt);
  }
  const p = state.player;
  state.explored.add(`${Math.floor(p.x / 600)},${Math.floor(p.y / 600)}`);
  // Camera leads the traveller so the road ahead and landmarks stay framed.
  const leadX = p.x + p.vx * 0.55;
  const leadY = p.y + p.vy * 0.55;
  const follow = 1 - Math.exp(-dt * 3.4);
  state.camera.x += (leadX - state.camera.x) * follow;
  state.camera.y += (leadY - state.camera.y) * follow;
  if (p.moving && p.mode === 'foot') {
    state.stepTimer -= dt * p.speedNow / 150;
    if (state.stepTimer <= 0) { state.stepTimer = 0.42; audio.playStep(isRoad(p.x, p.y)); }
  }
  if (state.waypoint && dist(p.x, p.y, state.waypoint.x, state.waypoint.y) < 150) {
    state.waypoint = null;
    showBanner('Waypoint reached', 'The road goes on. Pick another horizon.', 2.6);
  }
  updatePrompt();
  state.saveTimer += dt;
  if (state.saveTimer > 12) { state.saveTimer = 0; saveGame(); }
}

export function render() {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  const tracked = state.waypoint
    ? { x: state.waypoint.x, y: state.waypoint.y }
    : trackedCommission(state);
  drawWorld(ctx, state, tracked);
  drawHud(ctx, state);
}

loadGame();
if (shotName) {
  applyShot(state, shotName);
  ensureCommissions(state);
  render();
  window.__shotReady = true;
} else {
  showBanner('Emberreach — The Lantern Road', 'Light the five towers. Take commissions, discover landmarks, choose your route.', 7);
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Exposed for the local smoke test; harmless in play.
window.__emberreach = { state, input, update, render, interact };
