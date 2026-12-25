// hud.js — minimap, commission tracker, compass, journal, map and banners.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, PALETTE, clamp, formatDistance, clockLabel, daylight } from './config.js';
import { REGIONS, ROADS, RIVER, TOWNS, regionAt } from './world.js';
import { LANDMARKS, LANTERN_TOWERS } from './landmarks.js';
import { trackedCommission, routeChoices } from './quests.js';

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.save();
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
}
function text(ctx, value, x, y, size = 16, colour = PALETTE.paper, align = 'left', weight = 600) {
  ctx.save();
  ctx.font = `${weight} ${size}px Georgia, serif`;
  ctx.fillStyle = colour; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
  ctx.restore();
}

function etaLabel(minutes) {
  const seconds = Math.round(minutes * 60);
  return seconds < 120 ? `~${seconds}s` : `~${Math.round(minutes)} min`;
}

export function drawTitleBanner(ctx, state) {
  if (state.shot !== 'cover' && state.time > 14) return;
  if (state.shot && state.shot !== 'cover') return;
  const alpha = state.shot ? 1 : clamp(1 - Math.max(0, state.time - 11) / 3, 0, 1);
  ctx.save(); ctx.globalAlpha = alpha;
  panel(ctx, VIEW_W / 2 - 400, 22, 800, 128, 18);
  text(ctx, 'EMBERREACH', VIEW_W / 2, 56, 44, PALETTE.paper, 'center', 700);
  text(ctx, '— The Lantern Road —  light the five towers', VIEW_W / 2, 96, 19, PALETTE.gold, 'center');
  text(ctx, 'a 12,000 × 9,000 open world · five districts · by cart and boat', VIEW_W / 2, 126, 17, '#cfd6ee', 'center');
  ctx.restore();
}

export function drawStatusPanel(ctx, state) {
  const p = state.player;
  panel(ctx, 18, 18, 292, 132);
  text(ctx, regionAt(p.x, p.y).name, 38, 44, 22, PALETTE.paper, 'left', 700);
  const mode = p.mode === 'foot' ? 'On foot' : p.mode === 'cart' ? 'By cart' : 'By boat';
  const weather = { clear: 'Clear', rain: 'Rain', fog: 'Fog', snow: 'Snow' }[state.weather];
  text(ctx, `${mode} · ${weather} · ${clockLabel(state.dayT)}`, 38, 72, 16, '#cfd6ee');
  text(ctx, `◉ ${p.coins} coins    ❖ ${p.rations} rations`, 38, 100, 16, PALETTE.gold);
  // stamina bar
  ctx.fillStyle = 'rgba(246,234,210,0.2)';
  ctx.beginPath(); ctx.roundRect(38, 118, 240, 10, 5); ctx.fill();
  ctx.fillStyle = p.stamina > 28 ? '#8fce6e' : '#e87a5a';
  ctx.beginPath(); ctx.roundRect(38, 118, 240 * clamp(p.stamina / 100, 0, 1), 10, 5); ctx.fill();
  text(ctx, 'stamina', 38, 140, 12, '#9aa4c8');
  // tower pips
  LANTERN_TOWERS.forEach((tower, i) => {
    const lit = state.litTowers.has(tower.id);
    ctx.fillStyle = lit ? PALETTE.gold : 'rgba(246,234,210,0.28)';
    ctx.beginPath(); ctx.arc(206 + i * 24, 140, 7, 0, Math.PI * 2); ctx.fill();
    if (lit) { ctx.strokeStyle = 'rgba(255,205,110,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(206 + i * 24, 140, 11, 0, Math.PI * 2); ctx.stroke(); }
  });
}

export function drawQuestTracker(ctx, state) {
  const tracked = trackedCommission(state);
  panel(ctx, 18, 164, 348, 276);
  text(ctx, 'COMMISSIONS  (Tab to track)', 38, 188, 14, PALETTE.gold, 'left', 700);
  state.commissions.forEach((c, i) => {
    const y = 222 + i * 46;
    const isTracked = tracked && c.id === tracked.id;
    if (isTracked) {
      ctx.fillStyle = 'rgba(242,182,79,0.16)';
      ctx.beginPath(); ctx.roundRect(28, y - 19, 328, 40, 9); ctx.fill();
    }
    text(ctx, isTracked ? '➤' : '·', 40, y, 16, PALETTE.gold);
    const label = c.title.length > 38 ? `${c.title.slice(0, 37)}…` : c.title;
    text(ctx, label, 62, y - 7, 15, isTracked ? PALETTE.paper : '#c8cee6');
    const d = Math.hypot(c.x - state.player.x, c.y - state.player.y);
    text(ctx, `${formatDistance(d)} · ${c.reward} coins`, 62, y + 13, 13, '#9aa4c8');
  });
  // The route choice, priced both ways for the tracked commission.
  const routes = routeChoices(state, tracked);
  if (routes) {
    const ry = 164 + 196;
    ctx.fillStyle = 'rgba(246,234,210,0.14)';
    ctx.fillRect(38, ry - 14, 308, 1.4);
    text(ctx, 'ROUTE CHOICE', 38, ry + 4, 13, PALETTE.gold, 'left', 700);
    text(ctx, `Road  ${formatDistance(routes.road.dist)} · ${etaLabel(routes.road.minutes)} · ${routes.road.note}`,
      38, ry + 26, 14.5, '#ffe9a8');
    text(ctx, `Wilds ${formatDistance(routes.wild.dist)} · ${etaLabel(routes.wild.minutes)} · ${routes.wild.note}`,
      38, ry + 47, 14.5, '#b9e2c8');
    const swiftLeft = tracked.startDistance / 330 - (state.time - tracked.startedAt);
    text(ctx, swiftLeft > 0
      ? `Swift bonus +${Math.round(tracked.reward * 0.5)} coins if done in ${Math.ceil(swiftLeft)}s`
      : 'Swift bonus expired — steady pay still stands',
      38, ry + 68, 13.5, swiftLeft > 0 ? PALETTE.ember : '#9aa4c8', 'left', 700);
  }
}

export function drawMinimap(ctx, state) {
  const size = 216; const x = VIEW_W - size - 18; const y = 18;
  panel(ctx, x - 8, y - 8, size + 16, size * 0.75 + 44, 16);
  text(ctx, 'EMBERREACH  ·  M map', x + size / 2, y + 10, 13, PALETTE.gold, 'center', 700);
  const mapY = y + 24; const mapH = size * 0.75;
  const sx = (wx) => x + (wx / WORLD_W) * size;
  const sy = (wy) => mapY + (wy / WORLD_H) * mapH;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, mapY, size, mapH, 9); ctx.clip();
  for (let gy = 0; gy < 18; gy++) for (let gx = 0; gx < 24; gx++) {
    const wx = (gx / 24) * WORLD_W; const wy = (gy / 18) * WORLD_H;
    ctx.fillStyle = wx < 620 ? '#2f7ea6' : regionAt(wx, wy).ground;
    ctx.fillRect(x + gx * (size / 24), mapY + gy * (mapH / 18), size / 24 + 1, mapH / 18 + 1);
  }
  ctx.fillStyle = '#2f7ea6'; ctx.fillRect(x, mapY, size * 0.07, mapH); // sea
  ctx.strokeStyle = '#46a3c4'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); RIVER.forEach(([wx, wy], i) => (i ? ctx.lineTo(sx(wx), sy(wy)) : ctx.moveTo(sx(wx), sy(wy)))); ctx.stroke();
  ctx.strokeStyle = '#e8d9ae'; ctx.lineWidth = 2.4;
  for (const road of ROADS) {
    ctx.beginPath(); road.forEach(([wx, wy], i) => (i ? ctx.lineTo(sx(wx), sy(wy)) : ctx.moveTo(sx(wx), sy(wy)))); ctx.stroke();
  }
  for (const town of TOWNS) { ctx.fillStyle = '#fff3d8'; ctx.beginPath(); ctx.arc(sx(town.x), sy(town.y), 3.4, 0, Math.PI * 2); ctx.fill(); }
  for (const lm of LANDMARKS) {
    ctx.fillStyle = state.discovered.has(lm.id) ? PALETTE.gold : 'rgba(246,234,210,0.55)';
    ctx.beginPath(); ctx.arc(sx(lm.x), sy(lm.y), 3, 0, Math.PI * 2); ctx.fill();
  }
  for (const tower of LANTERN_TOWERS) {
    ctx.fillStyle = state.litTowers.has(tower.id) ? '#ffd98a' : '#4a4468';
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(sx(tower.x), sy(tower.y), 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  const tracked = trackedCommission(state);
  if (tracked) {
    ctx.strokeStyle = PALETTE.ember; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx(tracked.x), sy(tracked.y), 8 + Math.sin(state.time * 4) * 2, 0, Math.PI * 2); ctx.stroke();
  }
  // player arrow
  ctx.save(); ctx.translate(sx(state.player.x), sy(state.player.y)); ctx.rotate(state.player.facing);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -5.5); ctx.lineTo(-3, 0); ctx.lineTo(-6, 5.5); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  text(ctx, 'N ↑', x + size - 16, mapY + 14, 13, PALETTE.paper, 'center', 700);
}

// Edge arrows pull the eye toward the tracked task and unlit towers.
export function drawCompassArrows(ctx, state) {
  const targets = [];
  const tracked = trackedCommission(state);
  if (tracked) targets.push({ x: tracked.x, y: tracked.y, label: tracked.targetName, colour: PALETTE.ember });
  for (const tower of LANTERN_TOWERS) {
    if (!state.litTowers.has(tower.id)) targets.push({ x: tower.x, y: tower.y, label: tower.name, colour: PALETTE.gold });
  }
  const shown = targets
    .map((t) => ({ ...t, d: Math.hypot(t.x - state.player.x, t.y - state.player.y) }))
    .filter((t) => t.d > 900)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
  for (const t of shown) {
    const ang = Math.atan2(t.y - state.player.y, t.x - state.player.x);
    const rx = VIEW_W / 2 - 86; const ry = VIEW_H / 2 - 76;
    const ex = VIEW_W / 2 + Math.cos(ang) * rx;
    let ey = VIEW_H / 2 + Math.sin(ang) * ry;
    if (ex > VIEW_W - 300 && ey < 280) ey = 292; // keep clear of the minimap
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
    ctx.fillStyle = t.colour;
    ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-10, -11); ctx.lineTo(-4, 0); ctx.lineTo(-10, 11); ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, `${t.label} ${formatDistance(t.d)}`, ex, ey + 28, 13, PALETTE.paper, 'center');
  }
}

export function drawBanner(ctx, state) {
  if (!state.banner || state.time > state.banner.until) return;
  const remain = state.banner.until - state.time;
  const alpha = clamp(remain / 0.6, 0, 1);
  ctx.save(); ctx.globalAlpha = alpha;
  panel(ctx, VIEW_W / 2 - 360, VIEW_H - 168, 720, 92, 16);
  text(ctx, state.banner.title, VIEW_W / 2, VIEW_H - 138, 26, PALETTE.gold, 'center', 700);
  text(ctx, state.banner.body, VIEW_W / 2, VIEW_H - 104, 17, PALETTE.paper, 'center');
  ctx.restore();
}

export function drawPrompt(ctx, state) {
  if (!state.prompt) return;
  ctx.save();
  ctx.font = '600 17px Georgia, serif';
  const w = ctx.measureText(state.prompt).width + 44;
  panel(ctx, VIEW_W / 2 - w / 2, VIEW_H - 64, w, 42, 21);
  text(ctx, state.prompt, VIEW_W / 2, VIEW_H - 43, 17, PALETTE.paper, 'center');
  ctx.restore();
}

export function drawControlsHint(ctx, state) {
  if (state.shot !== 'cover' && state.time > 20) return;
  if (state.shot && state.shot !== 'cover') return;
  panel(ctx, 18, VIEW_H - 58, 760, 42, 12);
  text(ctx, 'WASD walk · Shift sprint · E cart/boat/talk · F light tower · M map · J journal · Tab track · click waypoint', 36, VIEW_H - 37, 15, '#cfd6ee');
}

// Full-screen map: the same roads, river and regions as the world itself,
// with explored ground bright and the unknown under fog.
export function drawFullMap(ctx, state) {
  ctx.fillStyle = 'rgba(14,16,34,0.88)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const mx = 90; const my = 74; const mw = VIEW_W - 180; const mh = VIEW_H - 150;
  const sx = (wx) => mx + (wx / WORLD_W) * mw;
  const sy = (wy) => my + (wy / WORLD_H) * mh;
  panel(ctx, mx - 14, my - 48, mw + 28, mh + 92, 18);
  text(ctx, 'EMBERREACH — THE LANTERN ROAD', VIEW_W / 2, my - 24, 28, PALETTE.paper, 'center', 700);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 12); ctx.clip();
  // region ground
  const cell = 26;
  for (let gy = 0; gy < mh / cell; gy++) {
    for (let gx = 0; gx < mw / cell; gx++) {
      const wx = (gx * cell / mw) * WORLD_W; const wy = (gy * cell / mh) * WORLD_H;
      const explored = state.explored.has(`${Math.floor(wx / 600)},${Math.floor(wy / 600)}`);
      ctx.fillStyle = explored ? (wx < 620 ? '#2f7ea6' : regionAt(wx, wy).ground) : '#4c526e';
      ctx.fillRect(mx + gx * cell, my + gy * cell, cell, cell);
    }
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#46a3c4'; ctx.lineWidth = 13; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); RIVER.forEach(([wx, wy], i) => (i ? ctx.lineTo(sx(wx), sy(wy)) : ctx.moveTo(sx(wx), sy(wy)))); ctx.stroke();
  for (const road of ROADS) {
    ctx.strokeStyle = '#a98a5f'; ctx.lineWidth = 9;
    ctx.beginPath(); road.forEach(([wx, wy], i) => (i ? ctx.lineTo(sx(wx), sy(wy)) : ctx.moveTo(sx(wx), sy(wy)))); ctx.stroke();
    ctx.strokeStyle = '#e8d9ae'; ctx.lineWidth = 5;
    ctx.beginPath(); road.forEach(([wx, wy], i) => (i ? ctx.lineTo(sx(wx), sy(wy)) : ctx.moveTo(sx(wx), sy(wy)))); ctx.stroke();
  }
  const tracked = trackedCommission(state);
  if (tracked) {
    // Both routes drawn: gold curve is the road way, green dashes cut wild.
    const px = sx(state.player.x); const py = sy(state.player.y);
    const tx = sx(tracked.x); const ty = sy(tracked.y);
    const bendX = (px + tx) / 2 + (ty - py) * 0.22;
    const bendY = (py + ty) / 2 - (tx - px) * 0.22;
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(bendX, bendY, tx, ty); ctx.stroke();
    ctx.strokeStyle = '#7fd79a'; ctx.lineWidth = 3.4; ctx.setLineDash([3, 11]);
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.setLineDash([]);
    const routes = routeChoices(state, tracked);
    if (routes) {
      text(ctx, `— road ${formatDistance(routes.road.dist)} · ${etaLabel(routes.road.minutes)}`,
        bendX, bendY - 14, 15, '#ffe9a8', 'center', 700);
      text(ctx, `- - wilds ${formatDistance(routes.wild.dist)} · ${etaLabel(routes.wild.minutes)}`,
        (px + tx) / 2, (py + ty) / 2 + 24, 15, '#b9e2c8', 'center', 700);
    }
    ctx.strokeStyle = PALETTE.ember; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx(tracked.x), sy(tracked.y), 15, 0, Math.PI * 2); ctx.stroke();
    text(ctx, `➤ ${tracked.title}`, sx(tracked.x), sy(tracked.y) - 28, 16, '#ffb37a', 'center', 700);
  }
  if (state.waypoint) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(sx(state.waypoint.x), sy(state.waypoint.y), 6, 0, Math.PI * 2); ctx.fill();
    text(ctx, 'waypoint', sx(state.waypoint.x), sy(state.waypoint.y) - 18, 14, PALETTE.paper, 'center');
  }
  for (const region of REGIONS) {
    text(ctx, region.name.toUpperCase(), sx(region.x), Math.max(my + 26, sy(region.y) - 120), 19, 'rgba(246,234,210,0.92)', 'center', 700);
  }
  for (const town of TOWNS) {
    ctx.fillStyle = '#fff3d8'; ctx.strokeStyle = '#5a3a28'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx(town.x), sy(town.y), 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    text(ctx, town.name, sx(town.x), sy(town.y) + 24, 15, '#2c2a44', 'center', 700);
  }
  for (const lm of LANDMARKS) {
    const found = state.discovered.has(lm.id);
    ctx.fillStyle = found ? PALETTE.gold : 'rgba(246,234,210,0.5)';
    ctx.beginPath(); ctx.arc(sx(lm.x), sy(lm.y), 5, 0, Math.PI * 2); ctx.fill();
    if (found) text(ctx, lm.name, sx(lm.x), sy(lm.y) - 16, 13.5, '#5a3a14', 'center', 700);
  }
  for (const tower of LANTERN_TOWERS) {
    const lit = state.litTowers.has(tower.id);
    ctx.fillStyle = lit ? '#ffd98a' : '#4a4468';
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(sx(tower.x), sy(tower.y), 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    text(ctx, lit ? `${tower.name} ✦` : tower.name, sx(tower.x), sy(tower.y) + 28, 14, lit ? '#ffe9a8' : '#cfd6ee', 'center', 700);
  }
  ctx.save(); ctx.translate(sx(state.player.x), sy(state.player.y)); ctx.rotate(state.player.facing);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#b5523c'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -9); ctx.lineTo(-5, 0); ctx.lineTo(-10, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  text(ctx, 'YOU', sx(state.player.x), sy(state.player.y) - 26, 14, '#ffffff', 'center', 700);
  ctx.restore();
  text(ctx, `Lanterns lit ${state.litTowers.size}/5 · Discovered ${state.discovered.size}/${LANDMARKS.length} · Commissions ${state.commissionsDone} · M or Esc to close · click map to set waypoint`,
    VIEW_W / 2, my + mh + 30, 16, '#cfd6ee', 'center');
  state.mapRect = { mx, my, mw, mh };
}

export function drawJournal(ctx, state) {
  ctx.fillStyle = 'rgba(14,16,34,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 420, 70, 840, 660, 18);
  text(ctx, 'DISCOVERY JOURNAL', VIEW_W / 2, 112, 30, PALETTE.paper, 'center', 700);
  text(ctx, `${state.discovered.size} of ${LANDMARKS.length} landmarks found · ${state.litTowers.size} of 5 lanterns lit`, VIEW_W / 2, 146, 17, PALETTE.gold, 'center');
  LANDMARKS.forEach((lm, i) => {
    const y = 192 + i * 50;
    const found = state.discovered.has(lm.id);
    text(ctx, found ? '✦' : '·', VIEW_W / 2 - 380, y, 18, found ? PALETTE.gold : '#6e7482', 'center');
    text(ctx, found ? lm.name : 'Undiscovered landmark', VIEW_W / 2 - 348, y - 8, 18, found ? PALETTE.paper : '#8a92b4', 'left', 700);
    if (found) text(ctx, lm.note, VIEW_W / 2 - 348, y + 15, 14.5, '#b9c0dc');
  });
  text(ctx, 'J or Esc to close', VIEW_W / 2, 706, 15, '#9aa4c8', 'center');
}

export function drawVictory(ctx, state) {
  ctx.fillStyle = 'rgba(10,12,30,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // answering lights across the night
  LANTERN_TOWERS.forEach((tower, i) => {
    const x = 190 + i * 225; const y = 210 + Math.sin(i * 1.7) * 36;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, 130);
    grad.addColorStop(0, 'rgba(255,214,140,0.85)'); grad.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(x, y, 130, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
    text(ctx, tower.name, x, y + 34, 14, '#ffe9a8', 'center');
  });
  panel(ctx, VIEW_W / 2 - 400, 320, 800, 330, 20);
  text(ctx, 'THE LANTERN ROAD IS LIT', VIEW_W / 2, 386, 42, PALETTE.paper, 'center', 700);
  text(ctx, 'Five towers answer each other across Emberreach.', VIEW_W / 2, 432, 20, PALETTE.gold, 'center');
  const p = state.player;
  const stats = [
    `Commissions completed  ${state.commissionsDone}`,
    `Landmarks discovered  ${state.discovered.size} / ${LANDMARKS.length}`,
    `Distance travelled  ${formatDistance(p.distanceTravelled)}`,
    `Coins earned  ${p.coins}`,
  ];
  stats.forEach((line, i) => text(ctx, line, VIEW_W / 2, 486 + i * 36, 20, PALETTE.paper, 'center'));
  text(ctx, 'Press R to walk the road again', VIEW_W / 2, 622, 17, '#9aa4c8', 'center');
}

export function drawHud(ctx, state) {
  if (state.showMap) { drawFullMap(ctx, state); return; }
  if (state.showJournal) { drawJournal(ctx, state); return; }
  if (state.won) { drawVictory(ctx, state); return; }
  drawStatusPanel(ctx, state);
  drawQuestTracker(ctx, state);
  drawMinimap(ctx, state);
  drawCompassArrows(ctx, state);
  drawTitleBanner(ctx, state);
  drawBanner(ctx, state);
  drawPrompt(ctx, state);
  drawControlsHint(ctx, state);
}

export { daylight };
