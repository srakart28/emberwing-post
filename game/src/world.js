// The Emberwing archipelago: two runway islands, a smoking volcano, a
// winding river, a harbour town, pine forest, a lighthouse and the ring
// route the mail plane flies. Everything is generated once from a fixed
// seed, so screenshots and play-tests see the same world every time.
//
// Coordinates: metres, x east, z south (so north is -z), alt up.
// Heading 0 = north, 90 = east, matching the HUD compass.

import { makeRng, deg2rad } from './config.js';

/** Forward/right unit vectors for a heading in degrees. */
export function headingVectors(headingDeg) {
  const h = deg2rad(headingDeg);
  return {
    forward: { x: Math.sin(h), z: -Math.cos(h) },
    right: { x: Math.cos(h), z: Math.sin(h) },
  };
}

/** A blobby island outline around (cx, cz). */
function islandOutline(rng, cx, cz, radius, squash = 1) {
  const points = [];
  const lobes = 9 + Math.floor(rng() * 4);
  const wobble = Array.from({ length: lobes }, () => 0.72 + rng() * 0.5);
  const steps = 42;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const lobe = wobble[Math.floor((i / steps) * lobes) % lobes];
    const r = radius * lobe * (0.92 + 0.08 * Math.sin(a * 3 + cx));
    points.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r * squash });
  }
  return points;
}

/** Shrink an outline toward its centre (for the grass layer over sand). */
function insetOutline(points, cx, cz, factor) {
  return points.map((p) => ({
    x: cx + (p.x - cx) * factor,
    z: cz + (p.z - cz) * factor,
  }));
}

/** A runway: centre, heading, length, width and the numbers painted on it. */
function makeRunway(name, cx, cz, heading, length, width, numbers) {
  const { forward, right } = headingVectors(heading);
  const half = length / 2;
  const hw = width / 2;
  const corner = (along, side) => ({
    x: cx + forward.x * along + right.x * side,
    z: cz + forward.z * along + right.z * side,
  });
  return {
    name, cx, cz, heading, length, width, numbers,
    corners: [corner(-half, -hw), corner(half, -hw), corner(half, hw), corner(-half, hw)],
    threshold: corner(-half + 60, 0),
    farEnd: corner(half - 40, 0),
  };
}

/** Distance from a point to a runway centreline segment, plus along-track. */
export function runwayLocal(runway, x, z) {
  const { forward, right } = headingVectors(runway.heading);
  const dx = x - runway.cx;
  const dz = z - runway.cz;
  return {
    along: dx * forward.x + dz * forward.z,
    side: dx * right.x + dz * right.z,
  };
}

export function buildWorld() {
  const rng = makeRng(20261219);
  const world = {
    islands: [],
    fields: [],
    river: [],
    volcano: { x: -1150, z: -2450, baseR: 640, height: 395 },
    town: { x: -250, z: -2350, buildings: [] },
    forest: [],
    lighthouse: { x: 1180, z: -760 },
    hangars: [],
    tower: { x: 150, z: -120 },
    clouds: [],
    boats: [],
    runways: [],
    rings: [],
    dropTargets: [],
  };

  // Home island (south) and destination island (north-east), plus islets.
  const home = { cx: 0, cz: -500, r: 1250 };
  home.outline = islandOutline(rng, home.cx, home.cz, home.r, 1.25);
  home.grass = insetOutline(home.outline, home.cx, home.cz, 0.9);
  const dest = { cx: 2850, cz: -3450, r: 980 };
  dest.outline = islandOutline(rng, dest.cx, dest.cz, dest.r, 0.95);
  dest.grass = insetOutline(dest.outline, dest.cx, dest.cz, 0.9);
  const volcanoIsle = { cx: -800, cz: -2400, r: 1050 };
  volcanoIsle.outline = islandOutline(rng, volcanoIsle.cx, volcanoIsle.cz, volcanoIsle.r, 1);
  volcanoIsle.grass = insetOutline(volcanoIsle.outline, volcanoIsle.cx, volcanoIsle.cz, 0.88);
  world.islands.push(home, dest, volcanoIsle);
  for (const [cx, cz, r] of [[-950, -900, 300], [1500, -1650, 360], [900, 650, 280], [-2100, -600, 340], [3400, -1900, 300]]) {
    const isle = { cx, cz, r };
    isle.outline = islandOutline(rng, cx, cz, r, 0.9);
    isle.grass = insetOutline(isle.outline, cx, cz, 0.86);
    world.islands.push(isle);
  }

  // Patchwork fields on the home island, east of the runway.
  for (let i = 0; i < 14; i++) {
    const fx = 260 + rng() * 620;
    const fz = -150 - rng() * 900;
    const w = 130 + rng() * 160;
    const d = 110 + rng() * 150;
    world.fields.push({
      corners: [
        { x: fx, z: fz }, { x: fx + w, z: fz },
        { x: fx + w, z: fz - d }, { x: fx, z: fz - d },
      ],
      colour: ['#8fbf5a', '#d9b95c', '#6fae4e', '#c9a44e', '#7fb84f'][i % 5],
    });
  }

  // River: from the volcano foothills, past the town, out to the harbour.
  const riverPath = [
    [-820, -2250], [-560, -2120], [-330, -2260], [-80, -2050],
    [180, -1880], [420, -1720], [640, -1480], [760, -1200],
    [920, -960], [1120, -820],
  ];
  for (let i = 0; i < riverPath.length - 1; i++) {
    const [ax, az] = riverPath[i];
    const [bx, bz] = riverPath[i + 1];
    for (let t = 0; t < 1; t += 0.16) {
      world.river.push({
        x: ax + (bx - ax) * t + Math.sin((i + t) * 5) * 26,
        z: az + (bz - az) * t,
        width: 34 + Math.sin(i * 2.1) * 8,
      });
    }
  }

  // Harbour town: two streets of houses with lit windows, a church spire.
  for (let i = 0; i < 46; i++) {
    const street = i % 3;
    const along = Math.floor(i / 3);
    world.town.buildings.push({
      x: world.town.x - 190 + street * 150 + (rng() - 0.5) * 46,
      z: world.town.z + 260 - along * 44 + (rng() - 0.5) * 22,
      w: 30 + rng() * 26,
      d: 28 + rng() * 22,
      h: 16 + rng() * 30,
      tone: Math.floor(rng() * 5),
      spire: i === 22,
    });
  }

  // Pine forest clusters on the home island's west and the islets.
  const forestSpots = [
    [-620, -350, 330], [-480, -1050, 300], [420, -1350, 260],
    [2850, -3950, 380], [2350, -3100, 260], [-950, -900, 200],
    [1500, -1650, 230], [-650, -2950, 240],
  ];
  for (const [cx, cz, spread] of forestSpots) {
    for (let i = 0; i < 42; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * spread;
      world.forest.push({
        x: cx + Math.cos(a) * r,
        z: cz + Math.sin(a) * r,
        h: 17 + rng() * 15,
        tone: rng(),
      });
    }
  }

  // Airfield furniture at home: hangars, fuel drums, windsock pole.
  world.hangars = [
    { x: 190, z: 60, w: 90, d: 70, h: 26 },
    { x: 205, z: -60, w: 80, d: 64, h: 23 },
    { x: -185, z: -240, w: 84, d: 66, h: 24 },
  ];

  // Clouds drift slowly east; boats bob in the harbour channel.
  for (let i = 0; i < 26; i++) {
    world.clouds.push({
      x: -3200 + rng() * 7600,
      z: -5200 + rng() * 6200,
      alt: 520 + rng() * 420,
      scale: 130 + rng() * 230,
      puffs: 4 + Math.floor(rng() * 4),
      seed: rng() * 100,
    });
  }
  world.boats = [
    { x: 1250, z: -640, heading: 40 },
    { x: 1420, z: -1050, heading: 115 },
    { x: -420, z: 820, heading: 300 },
    { x: 2250, z: -2650, heading: 75 },
  ];

  // Runways: home 36 (north) and destination 09 (east).
  world.runways = [
    makeRunway('Ember Field', 0, -100, 0, 1050, 52, ['36', '18']),
    makeRunway('Gullhaven Strip', 2850, -3450, 90, 950, 50, ['09', '27']),
  ];

  // The mail route: golden rings climbing north, curving east to Gullhaven.
  const ringRoute = [
    [0, -950, 150], [-380, -1480, 230], [-650, -2050, 300],
    [-120, -2620, 340], [700, -2780, 360], [1650, -3080, 330],
    [2480, -3450, 210],
  ];
  world.rings = ringRoute.map(([x, z, alt], i) => ({
    x, z, alt, radius: 46, index: i,
    heading: i === 0 ? 0 : Math.atan2(x - ringRoute[i - 1][0], -(z - ringRoute[i - 1][1])) * 180 / Math.PI,
  }));

  // Parcel drop targets: town square, lighthouse point, Gullhaven dock.
  world.dropTargets = [
    { x: -250, z: -2280, name: 'Harbour Town square', radius: 95 },
    { x: 1180, z: -700, name: 'Lighthouse point', radius: 85 },
    { x: 2400, z: -3180, name: 'Gullhaven dock', radius: 90 },
  ];

  return world;
}

/** Rough terrain height at a point: volcano cone, islands, else sea level. */
export function terrainHeight(world, x, z) {
  const v = world.volcano;
  const dv = Math.hypot(x - v.x, z - v.z);
  if (dv < v.baseR) {
    return Math.max(6, v.height * (1 - dv / v.baseR) ** 1.35);
  }
  for (const isle of world.islands) {
    const d = Math.hypot(x - isle.cx, z - isle.cz);
    if (d < isle.r * 0.92) return 6;
  }
  return 0;
}

/** True when (x, z) is over land rather than open sea. */
export function overLand(world, x, z) {
  return terrainHeight(world, x, z) > 0;
}
