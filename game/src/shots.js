// Deterministic screenshot staging (?shot=ring|takeoff|cockpit|landing).
// Each shot places the real aircraft/mission state at a genuine moment of
// a sortie — same renderer, same HUD, no compositing — so the four
// screenshots are honest frames of the game.

import { gradeFlight } from './aircraft.js';

function setPlane(plane, props) {
  Object.assign(plane, props);
  plane.crashed = false;
  plane.crashReason = '';
  plane.stalled = false;
}

export function applyShot(state, shotName) {
  const { plane, mission } = state;
  state.mode = 'flying';
  state.cockpitView = false;

  if (shotName === 'ring') {
    // Cover: banking toward ring 3, volcano left, harbour town right,
    // river below, two rings already threaded.
    mission.rings[0].hit = true;
    mission.rings[1].hit = true;
    mission.ringsHit = 2;
    mission.score = 950;
    mission.seconds = 84;
    mission.phase = 'route';
    mission.message = 'Ring 3 ahead — volcano on your left, town on your right';
    mission.messageUntil = 999;
    setPlane(plane, {
      x: -560, z: -1700, alt: 285, heading: 350, pitch: 3, bank: 11,
      speedKt: 118, throttle: 0.78, gearDown: false, onGround: false,
      fuel: 74, damage: 0, verticalMs: 2.4, airTime: 84,
    });
  } else if (shotName === 'takeoff') {
    // Rotating off Ember Field runway 36, tower and hangars alongside,
    // ring 1 and the volcano ahead.
    mission.seconds = 17;
    mission.phase = 'takeoff';
    mission.message = 'Rotate! Gear up with G once climbing';
    mission.messageUntil = 999;
    setPlane(plane, {
      x: 0, z: 60, alt: 16, heading: 0, pitch: 10, bank: 0,
      speedKt: 74, throttle: 1, gearDown: true, onGround: false,
      fuel: 96, damage: 0, verticalMs: 3.1, airTime: 2,
    });
  } else if (shotName === 'cockpit') {
    // Cockpit view over the eastern sea run: lit gauges, nose and wing
    // roots in frame, ring 6 ahead over Gullhaven island.
    state.cockpitView = true;
    mission.rings.slice(0, 5).forEach((ring) => { ring.hit = true; });
    mission.ringsHit = 5;
    mission.score = 2350;
    mission.seconds = 168;
    mission.phase = 'route';
    mission.message = 'Ring 6 over Gullhaven — check fuel, then land';
    mission.messageUntil = 999;
    setPlane(plane, {
      x: 1150, z: -2900, alt: 322, heading: 80, pitch: 1, bank: -7,
      speedKt: 124, throttle: 0.72, gearDown: false, onGround: false,
      fuel: 58, damage: 6, verticalMs: 0.6, airTime: 168,
    });
  } else if (shotName === 'landing') {
    // Rolled out on Gullhaven runway 09 with the postmaster's report card.
    mission.rings.slice(0, 6).forEach((ring) => { ring.hit = true; });
    mission.ringsHit = 6;
    mission.score = 2750;
    mission.seconds = 231;
    mission.phase = 'landing';
    mission.message = '';
    mission.messageUntil = 0;
    setPlane(plane, {
      x: 2620, z: -3450, alt: 12, heading: 90, pitch: 0, bank: 0,
      speedKt: 34, throttle: 0.1, gearDown: true, onGround: true,
      fuel: 41, damage: 8, verticalMs: 0, airTime: 224,
      landedOnRunway: true, landingSink: 1.8, landingSpeedKt: 71,
    });
    state.result = gradeFlight({
      ringsHit: mission.ringsHit, ringsTotal: mission.rings.length,
      dropsHit: 0, dropsTotal: 0, damage: plane.damage,
      fuelLeft: plane.fuel, seconds: mission.seconds, landed: true,
    });
    state.mode = 'end';
  } else {
    return false;
  }
  state.shot = shotName;
  state.time = 42; // fixed clock: smoke, sparkles and beams compose the same
  return true;
}
