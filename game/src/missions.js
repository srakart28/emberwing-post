// Sorties for the Emberwing post run. Three different days of work:
// a calm ring route, a parcel-drop round, and a windy dash where the
// gusts are the real opponent. Each sortie ends with a landing at
// Gullhaven Strip; the grade comes from rings, drops, damage and fuel.

import { headingDelta } from './config.js';

export const SORTIES = [
  {
    id: 'ring-run',
    name: 'Sortie 1 · Morning Ring Run',
    brief: 'Thread all 7 golden rings north to Gullhaven, then land on runway 09.',
    windKt: 6, windFromDeg: 320, gustKt: 2,
    ringCount: 7, dropCount: 0, parcels: 0,
    parSeconds: 210,
  },
  {
    id: 'parcel-round',
    name: 'Sortie 2 · Parcel Round',
    brief: 'Fly 4 rings, drop parcels on the town square and lighthouse (Space), land at Gullhaven.',
    windKt: 11, windFromDeg: 250, gustKt: 5,
    ringCount: 4, dropCount: 2, parcels: 4,
    parSeconds: 260,
  },
  {
    id: 'gale-dash',
    name: 'Sortie 3 · Gale Dash',
    brief: 'A hard westerly is gusting over the volcano. 7 rings, 1 dock drop, land if you can.',
    windKt: 24, windFromDeg: 270, gustKt: 13,
    ringCount: 7, dropCount: 1, parcels: 2,
    parSeconds: 240,
  },
];

export function createMission(sortie, world) {
  return {
    sortie,
    phase: 'takeoff',           // takeoff -> route -> landing -> done
    rings: world.rings.slice(0, sortie.ringCount).map((r) => ({ ...r, hit: false, missed: false })),
    drops: world.dropTargets.slice(0, sortie.dropCount).map((d) => ({ ...d, hit: false })),
    parcelsLeft: sortie.parcels,
    parcelsInFlight: [],
    ringsHit: 0,
    dropsHit: 0,
    score: 0,
    seconds: 0,
    message: 'Throttle up with W, rotate past 58 kt',
    messageUntil: 6,
    finished: false,
    landed: false,
  };
}

/** The current objective point the guide arrow should point at. */
export function currentObjective(mission, world) {
  const ring = mission.rings.find((r) => !r.hit && !r.missed);
  if (ring) return { kind: 'ring', x: ring.x, z: ring.z, alt: ring.alt, ring };
  const drop = mission.drops.find((d) => !d.hit);
  if (drop && mission.parcelsLeft > 0) {
    return { kind: 'drop', x: drop.x, z: drop.z, alt: 0, drop };
  }
  const dest = world.runways[1];
  return { kind: 'runway', x: dest.cx, z: dest.cz, alt: 0, runway: dest };
}

function say(mission, text, seconds = 4) {
  mission.message = text;
  mission.messageUntil = mission.seconds + seconds;
}

/**
 * Check ring passes, parcel drops and phase changes for one frame.
 * Returns event strings for sound/effects ('ring', 'drop-hit', ...).
 */
export function stepMission(mission, plane, world, dt) {
  const events = [];
  if (mission.finished) return events;
  mission.seconds += dt;

  if (mission.phase === 'takeoff' && !plane.onGround) {
    mission.phase = 'route';
    say(mission, 'Airborne! Follow the gold arrow to ring 1');
    events.push('airborne');
  }

  // Ring pass: close to the ring centre, roughly through its plane.
  const objective = currentObjective(mission, world);
  if (objective.kind === 'ring' && !plane.onGround) {
    const ring = objective.ring;
    const dist = Math.hypot(plane.x - ring.x, plane.z - ring.z, plane.alt - ring.alt);
    if (dist < ring.radius * 0.92) {
      ring.hit = true;
      mission.ringsHit += 1;
      mission.score += 400;
      const centred = dist < ring.radius * 0.4;
      if (centred) mission.score += 150;
      say(mission, centred
        ? `Dead centre! Ring ${mission.ringsHit}/${mission.rings.length}  +550`
        : `Ring ${mission.ringsHit}/${mission.rings.length}  +400`);
      events.push('ring');
    } else if (dist < ring.radius * 1.5 && Math.abs(plane.alt - ring.alt) < ring.radius) {
      // Clipping the rim: a scrape, some damage, ring still counts as missed
      // only once you are clearly past it — handled by distance below.
      plane.damage = Math.min(96, plane.damage + dt * 7);
    }
  }

  // Parcels fall with the plane's momentum and a little drag.
  for (const parcel of mission.parcelsInFlight) {
    parcel.vy -= 9.8 * dt;
    parcel.x += parcel.vx * dt;
    parcel.z += parcel.vz * dt;
    parcel.alt += parcel.vy * dt;
    if (parcel.alt <= 4 && !parcel.landed) {
      parcel.landed = true;
      const target = mission.drops.find((d) => !d.hit
        && Math.hypot(parcel.x - d.x, parcel.z - d.z) < d.radius);
      if (target) {
        target.hit = true;
        mission.dropsHit += 1;
        mission.score += 650;
        say(mission, `Parcel delivered to ${target.name}!  +650`);
        events.push('drop-hit');
      } else {
        say(mission, 'Parcel splashed down wide of the mark');
        events.push('drop-miss');
      }
    }
  }
  mission.parcelsInFlight = mission.parcelsInFlight.filter((p) => !p.landed);

  // Phase: once objectives are done the job is simply to land at Gullhaven.
  const next = currentObjective(mission, world);
  if (mission.phase === 'route' && next.kind === 'runway') {
    mission.phase = 'landing';
    say(mission, 'All mail delivered — land on Gullhaven runway 09 (gear: G)', 6);
    events.push('final-approach');
  }
  return events;
}

/** Drop a parcel from the cargo door, if any are left. */
export function dropParcel(mission, plane) {
  if (mission.parcelsLeft <= 0 || plane.onGround) return false;
  mission.parcelsLeft -= 1;
  const h = (plane.heading * Math.PI) / 180;
  const speed = plane.speedKt * 0.514444;
  mission.parcelsInFlight.push({
    x: plane.x, z: plane.z, alt: plane.alt - 3,
    vx: Math.sin(h) * speed * 0.92,
    vz: -Math.cos(h) * speed * 0.92,
    vy: plane.verticalMs,
    landed: false,
  });
  return true;
}

/** Bearing/distance readout for the guide arrow and mission panel. */
export function objectiveReadout(mission, plane, world) {
  const objective = currentObjective(mission, world);
  const dx = objective.x - plane.x;
  const dz = objective.z - plane.z;
  const bearing = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const distance = Math.hypot(dx, dz);
  return {
    ...objective,
    bearing: ((bearing % 360) + 360) % 360,
    relative: headingDelta(plane.heading, bearing),
    distance,
  };
}
