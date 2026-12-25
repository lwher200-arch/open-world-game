// render.js — terrain, roads, river, towns, landmarks, travellers and weather.
import { VIEW_W, VIEW_H, PALETTE, clamp, daylight, duskFactor } from './config.js';
import { REGIONS, ROADS, RIVER, regionAt, isWater, COAST_X } from './world.js';
import { LANDMARKS, LANTERN_TOWERS } from './landmarks.js';

export function worldToScreen(state, x, y) {
  return [(x - state.camera.x) * state.camera.zoom + VIEW_W / 2,
          (y - state.camera.y) * state.camera.zoom + VIEW_H / 2];
}
function visible(state, x, y, pad = 260) {
  const [sx, sy] = worldToScreen(state, x, y);
  return sx > -pad && sx < VIEW_W + pad && sy > -pad && sy < VIEW_H + pad;
}
function hash2(x, y) {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

export function drawTerrain(ctx, state) {
  const z = state.camera.zoom;
  const cell = 120;
  const x0 = state.camera.x - VIEW_W / 2 / z - cell;
  const x1 = state.camera.x + VIEW_W / 2 / z + cell;
  const y0 = state.camera.y - VIEW_H / 2 / z - cell;
  const y1 = state.camera.y + VIEW_H / 2 / z + cell;
  for (let gy = Math.floor(y0 / cell); gy * cell < y1; gy++) {
    for (let gx = Math.floor(x0 / cell); gx * cell < x1; gx++) {
      const wx = gx * cell; const wy = gy * cell;
      const [sx, sy] = worldToScreen(state, wx, wy);
      const size = cell * z + 1;
      if (wx + cell / 2 < COAST_X + Math.sin(wy / 700) * 160) {
        const depth = clamp((COAST_X - wx) / 900, 0, 1);
        ctx.fillStyle = depth > 0.55 ? '#1d4e6e' : depth > 0.25 ? '#27698c' : '#3a8aa8';
        ctx.fillRect(sx, sy, size, size);
        if (hash2(gx, gy) > 0.72) { // foam flecks
          ctx.fillStyle = 'rgba(240,250,255,0.35)';
          ctx.fillRect(sx + hash2(gy, gx) * size * 0.7, sy + hash2(gx + 9, gy) * size * 0.8, 22 * z, 3 * z);
        }
        continue;
      }
      const region = regionAt(wx + cell / 2, wy + cell / 2);
      ctx.fillStyle = region.ground;
      ctx.fillRect(sx, sy, size, size);
      ctx.globalAlpha = 0.18 + hash2(gx, gy) * 0.4;
      ctx.fillStyle = region.ground2;
      ctx.fillRect(sx, sy, size, size);
      ctx.globalAlpha = 1;
      if (hash2(gx + 31, gy) > 0.82) {
        ctx.fillStyle = region.accent + '55';
        ctx.beginPath();
        ctx.ellipse(sx + size / 2, sy + size / 2, size * 0.34, size * 0.2, hash2(gx, gy + 7) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  drawRiver(ctx, state);
  drawRoads(ctx, state);
}

function strokePath(ctx, state, points, width, style, dash = null) {
  ctx.save();
  ctx.strokeStyle = style;
  ctx.lineWidth = width * state.camera.zoom;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (dash) ctx.setLineDash(dash.map((d) => d * state.camera.zoom));
  ctx.beginPath();
  points.forEach(([x, y], i) => {
    const [sx, sy] = worldToScreen(state, x, y);
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
  ctx.stroke();
  ctx.restore();
}

export function drawRiver(ctx, state) {
  strokePath(ctx, state, RIVER, 168, '#d9c08d'); // sandy banks
  strokePath(ctx, state, RIVER, 128, '#2f7ea6');
  strokePath(ctx, state, RIVER, 70, '#46a3c4');
  const flow = (state.time * 46) % 90;
  ctx.save();
  ctx.lineDashOffset = -flow * state.camera.zoom;
  strokePath(ctx, state, RIVER, 7, 'rgba(230,248,255,0.55)', [46, 44]);
  ctx.restore();
}

export function drawRoads(ctx, state) {
  for (const road of ROADS) {
    strokePath(ctx, state, road, 96, '#a98a5f');
    strokePath(ctx, state, road, 74, '#cbb083');
    strokePath(ctx, state, road, 5, 'rgba(246,234,210,0.65)', [34, 40]);
  }
}

// The tracked commission's route: a dotted lantern trail across the world.
export function drawRoute(ctx, state, target) {
  if (!target) return;
  const p = state.player;
  const midX = (p.x + target.x) / 2 + Math.sin(state.time * 0.7) * 60;
  const midY = (p.y + target.y) / 2 - 120;
  ctx.save();
  ctx.strokeStyle = 'rgba(242,182,79,0.9)';
  ctx.lineWidth = 4;
  ctx.setLineDash([2, 16]);
  ctx.lineCap = 'round';
  ctx.lineDashOffset = -state.time * 60;
  const [ax, ay] = worldToScreen(state, p.x, p.y);
  const [mx, my] = worldToScreen(state, midX, midY);
  const [bx, by] = worldToScreen(state, target.x, target.y);
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke();
  ctx.setLineDash([]);
  const pulse = 12 + Math.sin(state.time * 4) * 4;
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(bx, by, pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = PALETTE.ember;
  ctx.beginPath(); ctx.arc(bx, by, 6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function shadow(ctx, sx, sy, rx, ry) {
  ctx.fillStyle = 'rgba(20,24,40,0.28)';
  ctx.beginPath(); ctx.ellipse(sx + rx * 0.35, sy + ry * 0.4, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

export function drawProp(ctx, state, prop) {
  if (!visible(state, prop.x, prop.y, 180)) return;
  const [sx, sy] = worldToScreen(state, prop.x, prop.y);
  const s = prop.s * state.camera.zoom;
  ctx.save(); ctx.translate(sx, sy);
  if (prop.kind === 'house') {
    shadow(ctx, 0, 10 * s, 52 * s, 16 * s);
    ctx.fillStyle = '#efe3c8'; ctx.fillRect(-42 * s, -26 * s, 84 * s, 58 * s);
    ctx.fillStyle = prop.roof || '#b5523c';
    ctx.beginPath(); ctx.moveTo(-52 * s, -24 * s); ctx.lineTo(0, -66 * s); ctx.lineTo(52 * s, -24 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.moveTo(0, -66 * s); ctx.lineTo(52 * s, -24 * s); ctx.lineTo(0, -24 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a3a28'; ctx.fillRect(-9 * s, 2 * s, 18 * s, 30 * s);
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(-32 * s, -12 * s, 14 * s, 14 * s); ctx.fillRect(19 * s, -12 * s, 14 * s, 14 * s);
  } else if (prop.kind === 'market') {
    shadow(ctx, 0, 12 * s, 58 * s, 15 * s);
    ctx.fillStyle = '#8a6238'; ctx.fillRect(-50 * s, -4 * s, 100 * s, 26 * s);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#f2e3c2' : (prop.roof || '#b5523c');
      ctx.beginPath(); ctx.moveTo((-56 + i * 23) * s, -6 * s); ctx.lineTo((-45 + i * 23) * s, -44 * s); ctx.lineTo((-33 + i * 23) * s, -6 * s); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#e8a13c'; ctx.beginPath(); ctx.arc(-26 * s, 8 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7fae5a'; ctx.beginPath(); ctx.arc(8 * s, 8 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c94f4f'; ctx.beginPath(); ctx.arc(34 * s, 8 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
  } else if (prop.kind === 'well') {
    shadow(ctx, 0, 8 * s, 30 * s, 10 * s);
    ctx.fillStyle = '#8d929e'; ctx.beginPath(); ctx.ellipse(0, 0, 30 * s, 18 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#274b63'; ctx.beginPath(); ctx.ellipse(0, -2 * s, 20 * s, 11 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a3a28'; ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.moveTo(-26 * s, 0); ctx.lineTo(-26 * s, -52 * s); ctx.moveTo(26 * s, 0); ctx.lineTo(26 * s, -52 * s); ctx.stroke();
    ctx.fillStyle = '#b5523c';
    ctx.beginPath(); ctx.moveTo(-36 * s, -50 * s); ctx.lineTo(0, -76 * s); ctx.lineTo(36 * s, -50 * s); ctx.closePath(); ctx.fill();
  } else if (prop.kind === 'pine' || prop.kind === 'snowpine') {
    shadow(ctx, 0, 6 * s, 26 * s, 9 * s);
    ctx.fillStyle = '#5a3a28'; ctx.fillRect(-4 * s, -16 * s, 8 * s, 22 * s);
    const greens = prop.kind === 'pine' ? ['#2c5a38', '#356b42', '#41804f'] : ['#3a6a72', '#4a7f88', '#e8f2f8'];
    greens.forEach((colour, i) => {
      const w = (44 - i * 11) * s; const top = (-96 + i * 30) * s;
      ctx.fillStyle = colour;
      ctx.beginPath(); ctx.moveTo(-w / 2, top + 44 * s); ctx.lineTo(0, top); ctx.lineTo(w / 2, top + 44 * s); ctx.closePath(); ctx.fill();
    });
  } else if (prop.kind === 'tree') {
    shadow(ctx, 0, 8 * s, 34 * s, 11 * s);
    ctx.fillStyle = '#6b4630'; ctx.fillRect(-5 * s, -30 * s, 10 * s, 38 * s);
    const blobs = [[0, -62, 38], [-28, -44, 27], [28, -46, 29], [0, -36, 30]];
    blobs.forEach(([bx, by, r], i) => {
      ctx.fillStyle = ['#4d8a44', '#5d9c50', '#6fae5a', '#558f4a'][i];
      ctx.beginPath(); ctx.arc(bx * s, by * s, r * s, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,214,140,0.5)';
    ctx.beginPath(); ctx.arc(-14 * s, -70 * s, 13 * s, 0, Math.PI * 2); ctx.fill();
  } else if (prop.kind === 'rock') {
    shadow(ctx, 0, 6 * s, 30 * s, 10 * s);
    ctx.fillStyle = '#8d929e';
    ctx.beginPath(); ctx.moveTo(-34 * s, 8 * s); ctx.lineTo(-16 * s, -30 * s); ctx.lineTo(12 * s, -42 * s); ctx.lineTo(36 * s, 6 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aab0bc';
    ctx.beginPath(); ctx.moveTo(-16 * s, -30 * s); ctx.lineTo(12 * s, -42 * s); ctx.lineTo(16 * s, 4 * s); ctx.lineTo(-8 * s, 6 * s); ctx.closePath(); ctx.fill();
  } else if (prop.kind === 'cactus') {
    shadow(ctx, 0, 6 * s, 20 * s, 7 * s);
    ctx.fillStyle = '#3f7d52';
    ctx.fillRect(-8 * s, -58 * s, 16 * s, 64 * s);
    ctx.fillRect(-26 * s, -42 * s, 12 * s, 26 * s); ctx.fillRect(15 * s, -50 * s, 12 * s, 30 * s);
    ctx.fillStyle = '#e87a9a'; ctx.beginPath(); ctx.arc(0, -62 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
  } else if (prop.kind === 'saltcrystal') {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath(); ctx.moveTo(-20 * s, 8 * s); ctx.lineTo(-6 * s, -34 * s); ctx.lineTo(4 * s, 8 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(210,230,245,0.9)';
    ctx.beginPath(); ctx.moveTo(2 * s, 8 * s); ctx.lineTo(16 * s, -24 * s); ctx.lineTo(24 * s, 8 * s); ctx.closePath(); ctx.fill();
  } else if (prop.kind === 'field') {
    ctx.save(); ctx.rotate(prop.rot);
    ctx.fillStyle = 'rgba(232,200,122,0.42)'; ctx.fillRect(-70 * s, -34 * s, 140 * s, 68 * s);
    ctx.fillStyle = 'rgba(190,150,70,0.65)';
    for (let i = -3; i <= 3; i++) for (let j = -6; j <= 6; j++) {
      ctx.beginPath(); ctx.arc(j * 11 * s, i * 10 * s, 2.6 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  } else if (prop.kind === 'lamp') {
    const glow = 0.35 + (1 - daylight(state.dayT)) * 0.65;
    const grad = ctx.createRadialGradient(0, -46 * s, 2, 0, -46 * s, 58 * s);
    grad.addColorStop(0, `rgba(255,196,96,${0.55 * glow})`);
    grad.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(0, -46 * s, 58 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a3348'; ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.moveTo(0, 8 * s); ctx.lineTo(0, -42 * s); ctx.stroke();
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(-8 * s, -56 * s, 16 * s, 18 * s);
    ctx.fillStyle = '#3a3348'; ctx.fillRect(-11 * s, -62 * s, 22 * s, 7 * s);
  } else { // grass tuft
    ctx.strokeStyle = 'rgba(46,90,50,0.65)'; ctx.lineWidth = 2.4 * s;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(i * 5 * s, 4 * s);
      ctx.quadraticCurveTo(i * 7 * s, -10 * s, i * 10 * s, -18 * s); ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawLandmark(ctx, state, lm) {
  if (!visible(state, lm.x, lm.y, 420)) return;
  const [sx, sy] = worldToScreen(state, lm.x, lm.y);
  const s = state.camera.zoom * 1.15;
  const discovered = state.discovered.has(lm.id);
  ctx.save(); ctx.translate(sx, sy);
  shadow(ctx, 0, 14 * s, 62 * s, 17 * s);
  if (lm.kind === 'lighthouse') {
    const beam = 0.25 + (1 - daylight(state.dayT)) * 0.75;
    const ang = state.time * 0.35;
    const grad = ctx.createRadialGradient(0, -238 * s, 4, Math.cos(ang) * 340 * s, -238 * s + Math.sin(ang) * 60 * s, 360 * s);
    grad.addColorStop(0, `rgba(255,226,150,${0.5 * beam})`); grad.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(0, -238 * s);
    ctx.lineTo(Math.cos(ang - 0.16) * 380 * s, -238 * s + Math.sin(ang - 0.16) * 380 * s * 0.35);
    ctx.lineTo(Math.cos(ang + 0.16) * 380 * s, -238 * s + Math.sin(ang + 0.16) * 380 * s * 0.35);
    ctx.closePath(); ctx.fill();
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#c94f4f' : '#f6ead2';
      const w = (64 - i * 7) * s;
      ctx.fillRect(-w / 2, (-52 - i * 40) * s, w, 42 * s);
    }
    ctx.fillStyle = '#2c2a44'; ctx.fillRect(-24 * s, -258 * s, 48 * s, 34 * s);
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(0, -241 * s, 13 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b5523c';
    ctx.beginPath(); ctx.moveTo(-32 * s, -258 * s); ctx.lineTo(0, -292 * s); ctx.lineTo(32 * s, -258 * s); ctx.closePath(); ctx.fill();
  } else if (lm.kind === 'windmill') {
    ctx.fillStyle = '#efe3c8';
    ctx.beginPath(); ctx.moveTo(-42 * s, 10 * s); ctx.lineTo(-24 * s, -150 * s); ctx.lineTo(24 * s, -150 * s); ctx.lineTo(42 * s, 10 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d7a4a';
    ctx.beginPath(); ctx.moveTo(-34 * s, -148 * s); ctx.lineTo(0, -196 * s); ctx.lineTo(34 * s, -148 * s); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(0, -158 * s); ctx.rotate(state.time * 0.45);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#f6ead2'; ctx.fillRect(6 * s, -108 * s, 26 * s, 104 * s);
      ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 4 * s; ctx.strokeRect(6 * s, -108 * s, 26 * s, 104 * s);
    }
    ctx.restore();
    ctx.fillStyle = '#5a3a28'; ctx.beginPath(); ctx.arc(0, -158 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
  } else if (lm.kind === 'tower' || lm.kind === 'shrine') {
    ctx.fillStyle = lm.kind === 'shrine' ? '#dfe9f2' : '#9aa0ac';
    ctx.fillRect(-38 * s, -168 * s, 76 * s, 178 * s);
    ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(8 * s, -168 * s, 30 * s, 178 * s);
    ctx.fillStyle = lm.kind === 'shrine' ? '#4a6a8a' : '#6e7482';
    for (let i = -1; i <= 1; i++) ctx.fillRect(i * 30 * s - 11 * s, -196 * s, 22 * s, 30 * s);
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(-11 * s, -128 * s, 22 * s, 30 * s);
    ctx.fillStyle = '#3a3348'; ctx.fillRect(-14 * s, -52 * s, 28 * s, 62 * s);
    if (lm.kind === 'shrine') {
      ctx.fillStyle = '#c94f4f';
      ctx.beginPath(); ctx.moveTo(-58 * s, -190 * s); ctx.lineTo(0, -238 * s); ctx.lineTo(58 * s, -190 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f2b64f';
      [-44, 0, 44].forEach((bx) => { ctx.beginPath(); ctx.arc(bx * s, -184 * s, 8 * s, 0, Math.PI * 2); ctx.fill(); });
    }
  } else if (lm.kind === 'bridge') {
    ctx.fillStyle = '#aab0bc'; ctx.fillRect(-190 * s, -34 * s, 380 * s, 34 * s);
    ctx.fillStyle = '#8d929e';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc((-140 + i * 70) * s, 0, 27 * s, Math.PI, 0); ctx.fill(); }
    ctx.fillStyle = '#cbb083'; ctx.fillRect(-190 * s, -46 * s, 380 * s, 14 * s);
    [-170, -60, 60, 170].forEach((lx) => {
      ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(lx * s, -66 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a3348'; ctx.lineWidth = 4 * s;
      ctx.beginPath(); ctx.moveTo(lx * s, -46 * s); ctx.lineTo(lx * s, -60 * s); ctx.stroke();
    });
  } else if (lm.kind === 'wreck') {
    ctx.save(); ctx.rotate(-0.22);
    ctx.fillStyle = '#6b4630';
    ctx.beginPath(); ctx.moveTo(-150 * s, 0); ctx.quadraticCurveTo(0, 62 * s, 160 * s, -34 * s);
    ctx.lineTo(120 * s, -6 * s); ctx.quadraticCurveTo(0, 30 * s, -112 * s, -22 * s); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 9 * s;
    for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 38 * s, 16 * s); ctx.quadraticCurveTo(i * 44 * s, -52 * s, i * 30 * s, -92 * s); ctx.stroke(); }
    ctx.strokeStyle = '#5a3a28'; ctx.lineWidth = 8 * s;
    ctx.beginPath(); ctx.moveTo(20 * s, 0); ctx.lineTo(66 * s, -190 * s); ctx.stroke();
    ctx.fillStyle = 'rgba(246,234,210,0.85)';
    ctx.beginPath(); ctx.moveTo(66 * s, -190 * s); ctx.lineTo(66 * s, -96 * s); ctx.lineTo(128 * s, -110 * s); ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if (lm.kind === 'arch' || lm.kind === 'gate' || lm.kind === 'stones') {
    const stone = lm.kind === 'arch' ? '#f4ecd8' : lm.kind === 'gate' ? '#b5523c' : '#8d929e';
    ctx.fillStyle = stone;
    if (lm.kind === 'stones') {
      [[-90, 120], [-34, 168], [30, 140], [88, 104]].forEach(([ox, h]) => {
        ctx.fillRect((ox - 20) * s, -h * s, 40 * s, h * s);
        ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(ox * s, -h * s, 20 * s, h * s); ctx.fillStyle = stone;
      });
    } else {
      ctx.fillRect(-104 * s, -170 * s, 44 * s, 180 * s);
      ctx.fillRect(60 * s, -170 * s, 44 * s, 180 * s);
      ctx.beginPath(); ctx.moveTo(-122 * s, -164 * s); ctx.quadraticCurveTo(0, -252 * s, 122 * s, -164 * s);
      ctx.lineTo(96 * s, -138 * s); ctx.quadraticCurveTo(0, -206 * s, -96 * s, -138 * s); ctx.closePath(); ctx.fill();
    }
  } else if (lm.kind === 'falls') {
    ctx.fillStyle = '#8fb0cc';
    ctx.beginPath(); ctx.moveTo(-130 * s, 20 * s); ctx.lineTo(-70 * s, -190 * s); ctx.lineTo(90 * s, -190 * s); ctx.lineTo(140 * s, 20 * s); ctx.closePath(); ctx.fill();
    const grad = ctx.createLinearGradient(0, -190 * s, 0, 30 * s);
    grad.addColorStop(0, '#bfe6f5'); grad.addColorStop(1, '#46a3c4');
    ctx.fillStyle = grad; ctx.fillRect(-34 * s, -190 * s, 68 * s, 216 * s);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 5 * s;
    for (let i = -2; i <= 2; i++) {
      const off = ((state.time * 130 + i * 47) % 200) * s;
      ctx.beginPath(); ctx.moveTo(i * 14 * s, -190 * s + off); ctx.lineTo(i * 14 * s, -150 * s + off); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(240,250,255,0.8)';
    ctx.beginPath(); ctx.ellipse(0, 30 * s, 86 * s, 20 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (discovered) {
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(0, -300 * s + Math.sin(state.time * 2.4) * 5 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  drawNamePlate(ctx, state, lm.x, lm.y - 330, lm.name, discovered);
}

export function drawNamePlate(ctx, state, x, y, text, bright = false) {
  const [sx, sy] = worldToScreen(state, x, y);
  if (sx < -160 || sx > VIEW_W + 160 || sy < -40 || sy > VIEW_H + 40) return;
  ctx.save();
  ctx.font = '600 15px Georgia, serif';
  const w = ctx.measureText(text).width + 22;
  ctx.fillStyle = bright ? 'rgba(90,58,20,0.82)' : 'rgba(24,22,44,0.72)';
  ctx.beginPath(); ctx.roundRect(sx - w / 2, sy - 14, w, 28, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(246,234,210,0.4)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#f6ead2'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, sx, sy + 1);
  ctx.restore();
}

export function drawLanternTower(ctx, state, tower) {
  if (!visible(state, tower.x, tower.y, 460)) return;
  const [sx, sy] = worldToScreen(state, tower.x, tower.y);
  const s = state.camera.zoom * 1.15;
  const lit = state.litTowers.has(tower.id);
  ctx.save(); ctx.translate(sx, sy);
  if (lit) {
    const grad = ctx.createRadialGradient(0, -212 * s, 6, 0, -212 * s, 330 * s);
    grad.addColorStop(0, 'rgba(255,205,110,0.62)'); grad.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(0, -212 * s, 330 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,140,0.5)'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(0, -212 * s); ctx.lineTo(0, -560 * s); ctx.stroke();
  }
  shadow(ctx, 0, 14 * s, 56 * s, 16 * s);
  ctx.fillStyle = '#4a4468';
  ctx.beginPath(); ctx.moveTo(-40 * s, 12 * s); ctx.lineTo(-24 * s, -176 * s); ctx.lineTo(24 * s, -176 * s); ctx.lineTo(40 * s, 12 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.moveTo(-24 * s, -176 * s); ctx.lineTo(0, -176 * s); ctx.lineTo(-8 * s, 12 * s); ctx.lineTo(-40 * s, 12 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = lit ? '#ffd98a' : '#6e7482';
  ctx.beginPath(); ctx.arc(0, -212 * s, 30 * s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2c2a44'; ctx.lineWidth = 6 * s; ctx.stroke();
  ctx.fillStyle = lit ? '#fff3c8' : '#9aa0ac';
  ctx.beginPath(); ctx.arc(0, -212 * s, 15 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2c2a44';
  ctx.beginPath(); ctx.moveTo(-40 * s, -240 * s); ctx.lineTo(0, -286 * s); ctx.lineTo(40 * s, -240 * s); ctx.closePath(); ctx.fill();
  ctx.restore();
  drawNamePlate(ctx, state, tower.x, tower.y - 330, lit ? `${tower.name} ✦ lit` : tower.name, lit);
}

export function drawVehicle(ctx, state, vehicle) {
  if (!visible(state, vehicle.x, vehicle.y, 260)) return;
  if (state.ridingId === vehicle.id) return; // drawn under the player instead
  const [sx, sy] = worldToScreen(state, vehicle.x, vehicle.y);
  drawVehicleBody(ctx, sx, sy, vehicle.angle, state.camera.zoom, vehicle.kind, state.time);
}

export function drawVehicleBody(ctx, sx, sy, angle, zoom, kind, time) {
  const s = zoom;
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(angle);
  shadow(ctx, 0, 10 * s, 74 * s, 20 * s);
  if (kind === 'cart') {
    ctx.fillStyle = '#7a5230'; // horse
    ctx.beginPath(); ctx.ellipse(72 * s, 0, 42 * s, 20 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(116 * s, -8 * s, 22 * s, 13 * s, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 7 * s;
    [[52, -14], [52, 14], [92, -14], [92, 14]].forEach(([lx, ly]) => {
      ctx.beginPath(); ctx.moveTo(lx * s, ly * s); ctx.lineTo((lx - 6) * s, (ly + (ly < 0 ? -16 : 16)) * s); ctx.stroke();
    });
    ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = 6 * s; // mane and tail
    ctx.beginPath(); ctx.moveTo(104 * s, -20 * s); ctx.quadraticCurveTo(88 * s, -4 * s, 96 * s, 14 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(32 * s, 0); ctx.quadraticCurveTo(8 * s, 8 * s, 14 * s, 30 * s); ctx.stroke();
    ctx.strokeStyle = '#5a3a28'; ctx.lineWidth = 6 * s; // shafts
    ctx.beginPath(); ctx.moveTo(38 * s, -16 * s); ctx.lineTo(-6 * s, -22 * s); ctx.moveTo(38 * s, 16 * s); ctx.lineTo(-6 * s, 22 * s); ctx.stroke();
    ctx.fillStyle = '#a06a3c'; ctx.fillRect(-78 * s, -40 * s, 84 * s, 80 * s); // cart bed
    ctx.fillStyle = '#c9a35c'; ctx.fillRect(-78 * s, -40 * s, 84 * s, 14 * s); ctx.fillRect(-78 * s, 26 * s, 84 * s, 14 * s);
    ctx.fillStyle = '#e8dcc0'; // canvas cover
    ctx.beginPath(); ctx.ellipse(-38 * s, 0, 40 * s, 34 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b8a888'; ctx.lineWidth = 3 * s;
    [-58, -38, -18].forEach((ox) => { ctx.beginPath(); ctx.moveTo(ox * s, -32 * s); ctx.quadraticCurveTo((ox + 6) * s, 0, ox * s, 32 * s); ctx.stroke(); });
    [-46, 46].forEach((wy) => { // wheels
      ctx.fillStyle = '#4a3220'; ctx.beginPath(); ctx.arc(-36 * s, wy * s, 21 * s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#c9a35c'; ctx.lineWidth = 4 * s;
      ctx.beginPath(); ctx.arc(-36 * s, wy * s, 15 * s, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(8 * s, -30 * s, 8 * s, 0, Math.PI * 2); ctx.fill(); // cart lantern
  } else {
    const bob = Math.sin(time * 2.1) * 3 * s;
    ctx.translate(0, bob);
    ctx.fillStyle = 'rgba(230,248,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-70 * s, 0, 60 * s, 24 * s, 0, 0, Math.PI * 2); ctx.fill(); // wake
    ctx.fillStyle = '#7a4a30';
    ctx.beginPath(); ctx.moveTo(-96 * s, 0); ctx.quadraticCurveTo(-40 * s, -46 * s, 78 * s, -30 * s);
    ctx.quadraticCurveTo(124 * s, -12 * s, 128 * s, 0); ctx.quadraticCurveTo(124 * s, 12 * s, 78 * s, 30 * s);
    ctx.quadraticCurveTo(-40 * s, 46 * s, -96 * s, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a06a3c';
    ctx.beginPath(); ctx.moveTo(-78 * s, 0); ctx.quadraticCurveTo(-30 * s, -34 * s, 66 * s, -22 * s);
    ctx.quadraticCurveTo(100 * s, -8 * s, 104 * s, 0); ctx.quadraticCurveTo(100 * s, 8 * s, 66 * s, 22 * s);
    ctx.quadraticCurveTo(-30 * s, 34 * s, -78 * s, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a3a28'; ctx.lineWidth = 7 * s;
    ctx.beginPath(); ctx.moveTo(6 * s, 0); ctx.lineTo(6 * s, -118 * s); ctx.stroke(); // mast
    ctx.fillStyle = '#f6ead2'; // sail
    ctx.beginPath(); ctx.moveTo(12 * s, -114 * s); ctx.quadraticCurveTo(74 * s, -70 * s, 14 * s, -16 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c94f4f';
    ctx.beginPath(); ctx.moveTo(12 * s, -114 * s); ctx.lineTo(48 * s, -104 * s); ctx.lineTo(12 * s, -92 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(112 * s, 0, 8 * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawTraveller(ctx, state, person, isPlayer = false) {
  const [sx, sy] = worldToScreen(state, person.x, person.y);
  const s = state.camera.zoom;
  if (isPlayer && person.mode !== 'foot') {
    drawVehicleBody(ctx, sx, sy, person.facing, s, person.mode, state.time);
  }
  const bob = person.moving || person.walking ? Math.abs(Math.sin(person.walkPhase || state.time * 6)) * 5 * s : 0;
  const lift = isPlayer && person.mode === 'cart' ? -34 * s : isPlayer && person.mode === 'boat' ? -16 * s : 0;
  ctx.save(); ctx.translate(sx, sy + lift - bob);
  shadow(ctx, 0, 16 * s - lift, 22 * s, 8 * s);
  const cloak = isPlayer ? '#b5523c' : (person.hue || '#2e7f86');
  ctx.fillStyle = cloak; // cloak
  ctx.beginPath(); ctx.moveTo(0, -34 * s);
  ctx.quadraticCurveTo(24 * s, -6 * s, 19 * s, 22 * s);
  ctx.quadraticCurveTo(0, 30 * s, -19 * s, 22 * s);
  ctx.quadraticCurveTo(-24 * s, -6 * s, 0, -34 * s); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.moveTo(0, -34 * s); ctx.quadraticCurveTo(24 * s, -6 * s, 19 * s, 22 * s); ctx.quadraticCurveTo(6 * s, 26 * s, 2 * s, -30 * s); ctx.fill();
  ctx.fillStyle = '#e8b98a'; ctx.beginPath(); ctx.arc(0, -38 * s, 14 * s, 0, Math.PI * 2); ctx.fill(); // head
  ctx.fillStyle = isPlayer ? '#f2b64f' : '#3a3348'; // hood / hat
  ctx.beginPath(); ctx.arc(0, -44 * s, 15 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(-17 * s, -46 * s, 34 * s, 5 * s);
  if (isPlayer) { // the traveller's lantern, always lit
    const grad = ctx.createRadialGradient(24 * s, -4 * s, 2, 24 * s, -4 * s, 74 * s);
    grad.addColorStop(0, 'rgba(255,205,110,0.5)'); grad.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(24 * s, -4 * s, 56 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a3348'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(12 * s, -16 * s); ctx.lineTo(24 * s, -12 * s); ctx.stroke();
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(17 * s, -12 * s, 14 * s, 17 * s);
    ctx.fillStyle = '#3a3348'; ctx.fillRect(15 * s, -16 * s, 18 * s, 5 * s);
  }
  ctx.restore();
  if (!isPlayer && person.name) drawNamePlate(ctx, state, person.x, person.y - 86, person.name);
}

// Day-night tint, dusk warmth, weather and a soft vignette over the world.
export function drawAtmosphere(ctx, state) {
  const light = daylight(state.dayT);
  const dusk = duskFactor(state.dayT);
  if (dusk > 0.03) {
    ctx.fillStyle = `rgba(255,138,76,${0.16 * dusk})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (light < 0.98) {
    ctx.fillStyle = `rgba(16,20,52,${(1 - light) * 0.52})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (state.weather === 'fog') {
    ctx.fillStyle = 'rgba(214,226,236,0.34)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    for (let i = 0; i < 7; i++) {
      const fx = ((i * 263 + state.time * 22) % (VIEW_W + 420)) - 210;
      const fy = 90 + i * 104 + Math.sin(state.time * 0.4 + i) * 22;
      const grad = ctx.createRadialGradient(fx, fy, 10, fx, fy, 240);
      grad.addColorStop(0, 'rgba(240,246,250,0.4)'); grad.addColorStop(1, 'rgba(240,246,250,0)');
      ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(fx, fy, 240, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (state.weather === 'rain' || state.weather === 'snow') {
    const snow = state.weather === 'snow';
    ctx.save();
    ctx.strokeStyle = snow ? 'rgba(255,255,255,0.9)' : 'rgba(190,220,245,0.65)';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = snow ? 1 : 1.6;
    for (let i = 0; i < 170; i++) {
      const seedX = (i * 197.3) % VIEW_W;
      const speed = snow ? 62 : 560;
      const y = (i * 89.7 + state.time * speed) % (VIEW_H + 40) - 20;
      const x = (seedX + state.time * (snow ? 26 : 120) + Math.sin(i + state.time) * 8) % VIEW_W;
      if (snow) { ctx.beginPath(); ctx.arc(x, y, 1.6 + (i % 3), 0, Math.PI * 2); ctx.fill(); }
      else { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 17); ctx.stroke(); }
    }
    ctx.restore();
  }
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(10,10,26,0.34)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

// Distant peaks on the northern horizon: the Snowpeak range is visible
// from anywhere, so the eye always has somewhere far to travel toward.
export function drawHorizon(ctx, state) {
  const light = daylight(state.dayT);
  ctx.save();
  ctx.globalAlpha = 0.52 + 0.34 * light;
  ctx.fillStyle = '#5a5f8c';
  ctx.beginPath(); ctx.moveTo(0, 196);
  for (let i = 0; i <= 16; i++) {
    const wx = state.camera.x * 0.12 + i * 340;
    const peak = 70 + hash2(Math.floor(wx / 340), 7) * 118;
    ctx.lineTo((i / 16) * VIEW_W, 196 - peak);
    ctx.lineTo(((i + 0.5) / 16) * VIEW_W, 196 - peak * 0.42);
  }
  ctx.lineTo(VIEW_W, 196); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#eef3fb';
  for (let i = 0; i <= 16; i++) {
    const wx = state.camera.x * 0.12 + i * 340;
    const peak = 70 + hash2(Math.floor(wx / 340), 7) * 118;
    if (peak < 128) continue;
    const px = (i / 16) * VIEW_W; const py = 196 - peak;
    ctx.beginPath(); ctx.moveTo(px - 17, py + 24); ctx.lineTo(px, py); ctx.lineTo(px + 17, py + 24);
    ctx.lineTo(px + 6, py + 15); ctx.lineTo(px, py + 21); ctx.lineTo(px - 7, py + 14);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// A lit tower throws a slow beam across the land: progress you can see
// from the next district, pulling the traveller onward.
export function drawTowerBeams(ctx, state) {
  const light = daylight(state.dayT);
  if (light > 0.92) return;
  ctx.save();
  for (const tower of LANTERN_TOWERS) {
    if (!state.litTowers.has(tower.id)) continue;
    const [sx, sy] = worldToScreen(state, tower.x, tower.y - 150);
    if (sx < -700 || sx > VIEW_W + 700 || sy < -400 || sy > VIEW_H + 400) continue;
    const angle = state.time * 0.14 + tower.x * 0.001;
    for (const flip of [0, Math.PI]) {
      const a = angle + flip;
      const grad = ctx.createLinearGradient(sx, sy, sx + Math.cos(a) * 640, sy + Math.sin(a) * 640);
      grad.addColorStop(0, `rgba(255,217,138,${0.46 * (1 - light) + 0.14})`);
      grad.addColorStop(1, 'rgba(255,217,138,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a - 0.055) * 640, sy + Math.sin(a - 0.055) * 640);
      ctx.lineTo(sx + Math.cos(a + 0.055) * 640, sy + Math.sin(a + 0.055) * 640);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

export function drawWorld(ctx, state, tracked) {
  drawTerrain(ctx, state);
  drawHorizon(ctx, state);
  drawTowerBeams(ctx, state);
  drawRoute(ctx, state, tracked);
  for (const prop of state.props) drawProp(ctx, state, prop);
  for (const lm of LANDMARKS) drawLandmark(ctx, state, lm);
  for (const tower of LANTERN_TOWERS) drawLanternTower(ctx, state, tower);
  for (const vehicle of state.vehicles) drawVehicle(ctx, state, vehicle);
  for (const npc of state.npcs) drawTraveller(ctx, state, npc);
  drawTraveller(ctx, state, state.player, true);
  drawAtmosphere(ctx, state);
}

export { REGIONS, isWater };
