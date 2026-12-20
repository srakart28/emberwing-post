// Emberwing Post — shared constants, palette and small math helpers.
// The whole game is plain ES modules on a 2D canvas: no build step, no
// network, no library. World units are metres; the HUD speaks feet/knots.

export const GAME_TITLE = 'Emberwing Post';
export const GAME_TAGLINE = 'Volcano-island airmail, flown by hand';

export const VIEW = {
  focalScale: 0.8,        // focal length as a multiple of canvas height
  horizonRatio: 0.44,      // where the horizon sits before pitch offset
  cameraBack: 42,          // chase camera distance behind the aircraft (m)
  cameraUp: 11,            // chase camera height above the aircraft (m)
  nearPlane: 4,            // camera-space forward clip distance (m)
  farPlane: 9000,          // features beyond this are not drawn (m)
};

export const AIRCRAFT = {
  stallSpeedKt: 46,        // below this the wing stops holding you up
  rotateSpeedKt: 58,       // speed at which the nose can lift off a runway
  maxSpeedKt: 168,
  cruiseKt: 112,
  maxBankDeg: 62,
  maxPitchDeg: 26,
  fuelCapacity: 100,       // percent; a sortie burns roughly half of it
  gearDragKt: 9,           // speed penalty with the gear hanging down
};

export const PALETTE = {
  skyTop: '#2e6fb8',
  skyMid: '#7db8dd',
  skyLow: '#f6d9a8',
  sun: '#fff3c4',
  seaDeep: '#14607e',
  seaLight: '#2b8aa8',
  seaFoam: '#bfe8ec',
  sand: '#ecd9a0',
  grass: '#5da653',
  grassDark: '#3f7d3c',
  forest: '#2e6b3a',
  forestLight: '#4c9950',
  rock: '#7a6a5e',
  volcano: '#6e5648',
  lava: '#ff7a2f',
  river: '#57b6d9',
  runway: '#3c4148',
  runwayEdge: '#f4f1e4',
  townRoof: ['#c65b3f', '#a84a3a', '#d98a4b', '#8f5a44', '#bf7048'],
  townWall: ['#f2e3c2', '#e8d3ae', '#f7ecd4', '#dfc49a'],
  planeBody: '#e8572a',
  planeCream: '#fff2dc',
  planeTrim: '#173f5f',
  ringGold: '#ffc93c',
  ringNext: '#ffe27a',
  hudPanel: 'rgba(10, 26, 38, 0.72)',
  hudPanelEdge: 'rgba(255, 201, 60, 0.55)',
  hudText: '#fdf6e3',
  hudDim: '#b9d2de',
  hudAccent: '#ffc93c',
  hudGood: '#7ee787',
  hudWarn: '#ffb454',
  hudBad: '#ff6b5e',
};

export const KEYS_HELP = [
  ['W / S', 'Throttle up / down'],
  ['← → or A / D', 'Bank and turn'],
  ['↑ ↓', 'Pitch nose down / up'],
  ['Mouse drag', 'Steer (optional)'],
  ['Space', 'Drop the mail parcel'],
  ['G', 'Landing gear'],
  ['C', 'Cockpit / chase view'],
  ['P', 'Pause'],
  ['M', 'Mute'],
  ['R', 'Restart sortie'],
];

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const deg2rad = (d) => (d * Math.PI) / 180;
export const rad2deg = (r) => (r * 180) / Math.PI;

/** Wrap a heading into [0, 360). */
export function wrapHeading(deg) {
  return ((deg % 360) + 360) % 360;
}

/** Smallest signed turn from heading a to heading b, in degrees. */
export function headingDelta(a, b) {
  let d = wrapHeading(b) - wrapHeading(a);
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

/** Compass label for a heading, e.g. 35 -> "NE". */
export function compassPoint(deg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(wrapHeading(deg) / 45) % 8];
}

export const metresToFeet = (m) => m * 3.28084;
export const ktToMs = (kt) => kt * 0.514444;

/** Deterministic PRNG so the archipelago is the same on every load. */
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Format a number with thousands separators for score readouts. */
export function formatScore(n) {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
