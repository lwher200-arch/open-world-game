// landmarks.js — discoverable landmarks and the five lantern towers to light.
export const LANDMARKS = [
  { id: 'lighthouse', name: 'Harbour Lighthouse', kind: 'lighthouse', x: 820, y: 6350, note: 'Its beam sweeps the bay every dusk, guiding boats home.' },
  { id: 'windmill', name: 'Pinewood Windmill', kind: 'windmill', x: 2750, y: 3050, note: 'Sails creak above the pines; flour dust sweetens the air.' },
  { id: 'old-tower', name: 'The Old Watchtower', kind: 'tower', x: 5400, y: 2900, note: 'A ruin older than the road, still watching the crossing.' },
  { id: 'stone-bridge', name: 'Stone Bridge', kind: 'bridge', x: 5650, y: 5580, note: 'Seven arches carry the Lantern Road over the river.' },
  { id: 'shipwreck', name: 'The Wreck of the Alwen', kind: 'wreck', x: 1050, y: 7900, note: 'Ribs of a salt ship, half-buried where the river meets the sea.' },
  { id: 'salt-arch', name: 'Salt Arch', kind: 'arch', x: 7350, y: 7650, note: 'Wind carved a doorway through a hill of white salt.' },
  { id: 'canyon-gate', name: 'Ember Gate', kind: 'gate', x: 8450, y: 4900, note: 'Two red pillars frame the canyon road like a held breath.' },
  { id: 'shrine', name: 'Snowpeak Shrine', kind: 'shrine', x: 9950, y: 1450, note: 'Bells under the eaves ring when the mountain wind turns.' },
  { id: 'standing-stones', name: 'Standing Stones', kind: 'stones', x: 4500, y: 4700, note: 'Survey stones from the first road-makers, still true north.' },
  { id: 'waterfall', name: 'Lantern Falls', kind: 'falls', x: 9050, y: 2500, note: 'The river leaps here, and spray catches the evening light.' },
];

// Lighting all five wins the game; each stands in a different region.
export const LANTERN_TOWERS = [
  { id: 'tower-harbour', name: 'Harbour Lantern', x: 1180, y: 6620 },
  { id: 'tower-pine', name: 'Pinewood Lantern', x: 3650, y: 3350 },
  { id: 'tower-salt', name: 'Salt Lantern', x: 6550, y: 6780 },
  { id: 'tower-canyon', name: 'Canyon Lantern', x: 7950, y: 4620 },
  { id: 'tower-snow', name: 'Snowpeak Lantern', x: 9420, y: 1780 },
];

export function nearestLandmark(x, y, maxDist = Infinity) {
  let best = null; let bestD = maxDist;
  for (const lm of [...LANDMARKS, ...LANTERN_TOWERS]) {
    const d = Math.hypot(lm.x - x, lm.y - y);
    if (d < bestD) { bestD = d; best = lm; }
  }
  return best ? { landmark: best, distance: bestD } : null;
}
