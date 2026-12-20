// Flight model for the Emberwing mail plane: an honest arcade model with
// the decisions that matter — throttle discipline, bank turns, stall,
// gear drag, fuel burn, wind gusts and damage. Pure state + step function,
// so the play-test can fly it headlessly without a canvas.

import { AIRCRAFT, clamp, deg2rad, ktToMs, wrapHeading } from './config.js';
import { headingVectors, runwayLocal, terrainHeight } from './world.js';

export function createAircraft() {
  return {
    x: 0, z: 330, alt: 7,          // parked at the south end of runway 36
    heading: 0, pitch: 0, bank: 0,
    speedKt: 0, throttle: 0,
    verticalMs: 0,
    gearDown: true,
    onGround: true,
    fuel: AIRCRAFT.fuelCapacity,
    damage: 0,                      // 0 pristine .. 100 wrecked
    stalled: false,
    crashed: false,
    crashReason: '',
    propAngle: 0,
    airTime: 0,
  };
}

/** Reset onto a runway threshold, ready for another sortie. */
export function placeOnRunway(plane, runway) {
  const { forward } = headingVectors(runway.heading);
  plane.x = runway.cx - forward.x * (runway.length / 2 - 90);
  plane.z = runway.cz - forward.z * (runway.length / 2 - 90);
  plane.alt = 7;
  plane.heading = runway.heading;
  plane.pitch = 0;
  plane.bank = 0;
  plane.speedKt = 0;
  plane.throttle = 0;
  plane.verticalMs = 0;
  plane.gearDown = true;
  plane.onGround = true;
  plane.fuel = AIRCRAFT.fuelCapacity;
  plane.damage = 0;
  plane.stalled = false;
  plane.crashed = false;
  plane.crashReason = '';
  plane.airTime = 0;
}

/**
 * Advance the flight model by dt seconds.
 * controls: { throttleDelta, bankInput, pitchInput } each roughly -1..1.
 * env: { windKt, windFromDeg, gustKt, time }.
 * Returns a list of event strings ('liftoff', 'touchdown', 'crash', ...).
 */
export function stepAircraft(plane, controls, env, world, dt) {
  const events = [];
  if (plane.crashed) return events;
  dt = clamp(dt, 0, 0.05);

  // Throttle lever moves at a human pace; an empty tank means no thrust.
  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt * 0.85, 0, 1);
  const thrust = plane.fuel > 0 ? plane.throttle : 0;
  if (plane.fuel > 0) {
    plane.fuel = Math.max(0, plane.fuel - dt * (0.25 + thrust * 1.15));
  }

  // Attitude: inputs ask for bank/pitch, the airframe eases toward them.
  const bankTarget = controls.bankInput * AIRCRAFT.maxBankDeg;
  const pitchTarget = controls.pitchInput * AIRCRAFT.maxPitchDeg;
  plane.bank += (bankTarget - plane.bank) * Math.min(1, dt * 3.2);
  if (plane.onGround) {
    // On the runway the nose only lifts once there is flying speed.
    const canRotate = plane.speedKt > AIRCRAFT.rotateSpeedKt;
    plane.pitch += ((canRotate ? Math.max(0, pitchTarget) : 0) - plane.pitch) * Math.min(1, dt * 3);
  } else {
    plane.pitch += (pitchTarget - plane.pitch) * Math.min(1, dt * 2.6);
  }

  // Speed: thrust against drag, gravity along the flight path, gear drag.
  const gearDrag = plane.gearDown && !plane.onGround ? AIRCRAFT.gearDragKt : 0;
  const targetSpeed = thrust * AIRCRAFT.maxSpeedKt - gearDrag
    - Math.sin(deg2rad(plane.pitch)) * 46;
  const accel = plane.onGround ? 0.3 : 0.34;
  plane.speedKt += (clamp(targetSpeed, 0, AIRCRAFT.maxSpeedKt + 30) - plane.speedKt)
    * Math.min(1, dt * accel * (plane.speedKt < targetSpeed ? 1.6 : 1));
  if (plane.onGround && thrust < 0.05) {
    plane.speedKt = Math.max(0, plane.speedKt - dt * 14); // brakes / rolling drag
  }

  // Stall: too slow and airborne, the nose drops and the sink builds.
  plane.stalled = !plane.onGround && plane.speedKt < AIRCRAFT.stallSpeedKt;
  if (plane.stalled) {
    plane.pitch += (-14 - plane.pitch) * Math.min(1, dt * 1.8);
  }

  // Heading turns with bank, faster at low speed like a real light plane.
  if (!plane.onGround) {
    const turnRate = Math.tan(deg2rad(plane.bank)) * 26
      * clamp(95 / Math.max(plane.speedKt, 40), 0.55, 1.5);
    plane.heading = wrapHeading(plane.heading + turnRate * dt);
  }

  // Vertical speed from pitch and speed, minus stall sink.
  if (plane.onGround) {
    plane.verticalMs = 0;
  } else {
    const climb = Math.sin(deg2rad(plane.pitch)) * ktToMs(plane.speedKt) * 0.82;
    const stallSink = plane.stalled
      ? (AIRCRAFT.stallSpeedKt - plane.speedKt) * 0.42 : 0;
    plane.verticalMs = climb - stallSink;
  }

  // Move through the air, then let the wind push the whole picture.
  const { forward } = headingVectors(plane.heading);
  const groundSpeed = ktToMs(plane.speedKt);
  const wind = headingVectors(env.windFromDeg + 180);
  const gust = env.gustKt * Math.sin(env.time * 1.7) * Math.sin(env.time * 0.43 + 2);
  const windMs = ktToMs(env.windKt + gust) * (plane.onGround ? 0.15 : 1);
  plane.x += (forward.x * groundSpeed + wind.forward.x * windMs) * dt;
  plane.z += (forward.z * groundSpeed + wind.forward.z * windMs) * dt;
  plane.alt += plane.verticalMs * dt;
  plane.propAngle += dt * (6 + thrust * 46);
  if (!plane.onGround) plane.airTime += dt;

  // Ground contact: runway, land or sea — each judged differently.
  const groundAlt = terrainHeight(world, plane.x, plane.z) + 6;
  if (plane.alt <= groundAlt) {
    const onRunway = world.runways.some((r) => {
      const local = runwayLocal(r, plane.x, plane.z);
      return Math.abs(local.along) < r.length / 2 && Math.abs(local.side) < r.width / 2 + 6;
    });
    if (plane.onGround) {
      plane.alt = groundAlt;
      if (!onRunway && plane.speedKt > 30) {
        plane.damage += dt * 26; // bouncing over rough ground hurts
        if (plane.damage >= 100) crash(plane, events, 'Wrecked bouncing over rough ground');
      }
      if (plane.pitch > 7 && plane.speedKt > AIRCRAFT.rotateSpeedKt) {
        plane.onGround = false;
        plane.alt = groundAlt + 2;
        events.push('liftoff');
      }
    } else {
      landOrCrash(plane, events, onRunway, groundAlt);
    }
  } else if (plane.onGround && plane.alt > groundAlt + 3) {
    plane.onGround = false;
    events.push('liftoff');
  }

  // Volcano flanks and high ground are solid even at altitude.
  const terrain = terrainHeight(world, plane.x, plane.z);
  if (!plane.onGround && terrain > 60 && plane.alt < terrain + 8) {
    crash(plane, events, 'Flew into the volcano flank');
  }
  plane.alt = Math.min(plane.alt, 2400);
  return events;
}

function crash(plane, events, reason) {
  plane.crashed = true;
  plane.crashReason = reason;
  plane.damage = 100;
  plane.speedKt = 0;
  plane.throttle = 0;
  events.push('crash');
}

/** Judge a touchdown: gentle + aligned + gear down = landing, else damage. */
function landOrCrash(plane, events, onRunway, groundAlt) {
  const sink = -plane.verticalMs;
  const aligned = Math.abs(plane.bank) < 16;
  if (!plane.gearDown) {
    crash(plane, events, 'Belly landing — the gear was still up');
    return;
  }
  if (sink > 7.5 || !aligned || plane.speedKt > 132) {
    crash(plane, events, sink > 7.5
      ? 'Slammed into the ground too hard'
      : 'Touched down banked over / far too fast');
    return;
  }
  plane.alt = groundAlt;
  plane.onGround = true;
  plane.pitch = 0;
  plane.bank *= 0.3;
  if (!onRunway) {
    plane.damage = Math.min(96, plane.damage + 34);
    events.push('rough-landing');
  } else if (sink > 3.4) {
    plane.damage = Math.min(96, plane.damage + 12);
    events.push('firm-landing');
  } else {
    events.push('landing');
  }
  plane.landingSink = sink;
  plane.landingSpeedKt = plane.speedKt;
  plane.landedOnRunway = onRunway;
}

/** Grade a finished flight the way the postmaster would. */
export function gradeFlight({ ringsHit, ringsTotal, dropsHit, dropsTotal, damage, fuelLeft, seconds, landed }) {
  let score = ringsHit * 400 + dropsHit * 650;
  score += Math.round(fuelLeft) * 6;
  score -= Math.round(damage) * 9;
  score -= Math.max(0, Math.round(seconds) - 150) * 2;
  if (landed) score += 800;
  score = Math.max(0, score);
  const objectives = ringsTotal + dropsTotal;
  const done = ringsHit + dropsHit;
  let grade = 'D';
  if (landed && done === objectives && damage < 15) grade = 'S';
  else if (landed && done >= objectives - 1 && damage < 35) grade = 'A';
  else if (done >= Math.ceil(objectives * 0.6)) grade = 'B';
  else if (done > 0) grade = 'C';
  return { score, grade };
}
