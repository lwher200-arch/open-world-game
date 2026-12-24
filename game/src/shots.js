// shots.js — deterministic screenshot scenes (?shot=cover|map|discovery|victory).
import { LANDMARKS, LANTERN_TOWERS } from './landmarks.js';

// Each scene poses the real game state; nothing is composited or faked.
export function applyShot(state, name) {
  state.shot = name;
  state.banner = null;
  if (name === 'cover') {
    // Golden dusk in Harbour Town: traveller and cart on the road, the
    // lighthouse ahead, commissions and minimap on show.
    state.player.x = 1700; state.player.y = 6720;
    state.player.mode = 'cart'; state.ridingId = 'cart-harbour';
    state.player.facing = -2.25; state.player.coins = 86; state.player.rations = 4;
    state.dayT = 0.755; state.weather = 'clear'; state.time = 6;
    state.camera.x = 1300; state.camera.y = 6380; state.camera.zoom = 0.55;
    state.discovered.add('lighthouse');
    state.litTowers.add('tower-harbour');
    state.commissionsDone = 2;
  } else if (name === 'map') {
    state.player.x = 5650; state.player.y = 5450;
    state.dayT = 0.42; state.weather = 'clear'; state.time = 30;
    state.showMap = true;
    for (const lm of LANDMARKS.slice(0, 6)) state.discovered.add(lm.id);
    state.litTowers.add('tower-harbour'); state.litTowers.add('tower-pine');
    state.commissionsDone = 5;
    for (let gx = 0; gx < 20; gx++) for (let gy = 0; gy < 15; gy++) {
      if (gx < 13 || gy > 5) state.explored.add(`${gx},${gy}`);
    }
    state.waypoint = { x: 8200, y: 4350 };
  } else if (name === 'discovery') {
    // Snowfall at the Snowpeak Shrine, discovery banner and journal count.
    state.player.x = 10160; state.player.y = 1660;
    state.player.mode = 'foot'; state.player.facing = -0.7;
    state.player.coins = 164; state.player.rations = 5;
    state.dayT = 0.68; state.weather = 'snow'; state.time = 40;
    state.camera.x = 9780; state.camera.y = 1580; state.camera.zoom = 0.62;
    for (const lm of LANDMARKS.slice(0, 7)) state.discovered.add(lm.id);
    state.discovered.add('shrine');
    state.litTowers.add('tower-harbour'); state.litTowers.add('tower-pine');
    state.litTowers.add('tower-salt'); state.litTowers.add('tower-canyon');
    state.commissionsDone = 9;
    state.banner = {
      title: 'Discovered: Snowpeak Shrine',
      body: 'Bells under the eaves ring when the mountain wind turns. (+12 coins)',
      until: state.time + 30, duration: 30,
    };
  } else if (name === 'victory') {
    state.player.x = 9420; state.player.y = 1900;
    state.dayT = 0.02; state.weather = 'clear'; state.time = 50;
    state.camera.x = 9420; state.camera.y = 1820; state.camera.zoom = 0.6;
    for (const lm of LANDMARKS) state.discovered.add(lm.id);
    for (const tower of LANTERN_TOWERS) state.litTowers.add(tower.id);
    state.commissionsDone = 14;
    state.player.coins = 342;
    state.player.distanceTravelled = 68400;
    state.won = true;
  }
  state.camera.x = state.camera.x ?? state.player.x;
  state.camera.y = state.camera.y ?? state.player.y;
  return state;
}
