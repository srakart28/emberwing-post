// Emberwing Post — main loop and game state machine.
// Title (choose a sortie) -> flying (takeoff, rings/drops, landing) ->
// end report -> fly again. Rendering is layered: sky, rolled world
// (sea, terrain, objects), aircraft, HUD, overlays.

import { createAircraft, placeOnRunway, stepAircraft, gradeFlight } from './aircraft.js';
import { SORTIES, createMission, stepMission, dropParcel } from './missions.js';
import { buildWorld, terrainHeight, runwayLocal } from './world.js';
import { createCamera, updateCamera, beginWorldLayer, endWorldLayer } from './camera.js';
import { drawSky, drawSea, drawClouds, drawBirds } from './render-sky.js';
import { drawGround, drawObjects, drawVolcanoSmoke, drawPlaneShadow } from './render-terrain.js';
import { drawPlane } from './render-plane.js';
import { drawHud, drawTitle, drawPaused, drawEndScreen } from './render-hud.js';
import { createInput, readControls, drainEvents } from './input.js';
import { createAudio, ensureAudio, updateAudio, playEvent, toggleMute } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const world = buildWorld();
const state = {
  mode: 'title', // title | flying | paused | end
  sorties: SORTIES,
  sortieIndex: 0,
  plane: createAircraft(),
  mission: null,
  world,
  time: 0,
  cockpitView: false,
  result: null,
  endTimer: 0,
  stallHornTimer: 0,
  shot: null,
};
state.mission = createMission(SORTIES[0], world);
placeOnRunway(state.plane, world.runways[0]);

const camera = createCamera(1280, 720);
const input = createInput(canvas);
const audio = createAudio();

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  camera.width = canvas.width;
  camera.height = canvas.height;
  camera.cx = canvas.width / 2;
  camera.cy = canvas.height * 0.44;
  camera.focal = canvas.height * 0.8;
}
window.addEventListener('resize', resize);
resize();

function startSortie(index) {
  state.sortieIndex = index;
  state.mission = createMission(SORTIES[index], world);
  state.plane = createAircraft();
  placeOnRunway(state.plane, world.runways[0]);
  state.result = null;
  state.endTimer = 0;
  state.cockpitView = false;
  state.mode = 'flying';
  statusEl.textContent = `${SORTIES[index].name}. ${SORTIES[index].brief}`;
  playEvent(audio, 'confirm');
}

function finishFlight(landed) {
  const { plane, mission } = state;
  mission.finished = true;
  mission.landed = landed;
  state.result = gradeFlight({
    ringsHit: mission.ringsHit,
    ringsTotal: mission.rings.length,
    dropsHit: mission.dropsHit,
    dropsTotal: mission.drops.length,
    damage: plane.damage,
    fuelLeft: plane.fuel,
    seconds: mission.seconds,
    landed,
  });
  state.mode = 'end';
  statusEl.textContent = plane.crashed
    ? `Sortie lost: ${plane.crashReason}. Grade ${state.result.grade}.`
    : `Mail delivered. Score ${state.result.score}, grade ${state.result.grade}.`;
}

function handleEvents(events) {
  for (const event of events) {
    if (input.anyInteraction) ensureAudio(audio);
    if (event === 'mute') {
      const muted = toggleMute(audio);
      state.mission.message = muted ? 'Sound off' : 'Sound on';
      state.mission.messageUntil = state.mission.seconds + 2;
      continue;
    }
    if (state.mode === 'title') {
      if (event.startsWith('sortie')) {
        state.sortieIndex = Number(event.slice(-1)) - 1;
        state.mission = createMission(SORTIES[state.sortieIndex], world);
      } else if (event === 'confirm' || event === 'click') {
        startSortie(state.sortieIndex);
      }
      continue;
    }
    if (state.mode === 'end') {
      if (event.startsWith('sortie')) {
        startSortie(Number(event.slice(-1)) - 1);
      } else if (event === 'confirm' || event === 'restart' || event === 'click') {
        startSortie(state.sortieIndex);
      }
      continue;
    }
    if (event === 'pause') {
      state.mode = state.mode === 'paused' ? 'flying' : 'paused';
    } else if (event === 'restart') {
      startSortie(state.sortieIndex);
    } else if (state.mode === 'flying' && event === 'gear') {
      if (!state.plane.onGround) {
        state.plane.gearDown = !state.plane.gearDown;
        playEvent(audio, 'gear');
        state.mission.message = state.plane.gearDown ? 'Gear down and locked' : 'Gear up — cleaner, faster';
        state.mission.messageUntil = state.mission.seconds + 2.5;
      }
    } else if (state.mode === 'flying' && event === 'view') {
      state.cockpitView = !state.cockpitView;
    } else if (state.mode === 'flying' && event === 'drop') {
      if (dropParcel(state.mission, state.plane)) {
        playEvent(audio, 'drop');
        state.mission.message = 'Parcel away!';
        state.mission.messageUntil = state.mission.seconds + 2;
      }
    }
  }
}

function stepFlying(dt) {
  const { plane, mission } = state;
  const sortie = mission.sortie;
  const env = {
    windKt: sortie.windKt,
    windFromDeg: sortie.windFromDeg,
    gustKt: sortie.gustKt,
    time: state.time,
  };
  const flightEvents = stepAircraft(plane, readControls(input), env, world, dt);
  const missionEvents = stepMission(mission, plane, world, dt);
  for (const event of [...flightEvents, ...missionEvents]) {
    playEvent(audio, event);
    if (event === 'landing' || event === 'firm-landing') {
      mission.message = event === 'landing'
        ? 'Smooth touchdown — roll out and stop'
        : 'Firm arrival! Roll out and stop';
      mission.messageUntil = mission.seconds + 4;
    }
    if (event === 'rough-landing') {
      mission.message = 'Rough field landing — the airframe took a beating';
      mission.messageUntil = mission.seconds + 4;
    }
  }

  // Stall horn, once a second while the wing is complaining.
  state.stallHornTimer -= dt;
  if (plane.stalled && state.stallHornTimer <= 0) {
    playEvent(audio, 'stall');
    state.stallHornTimer = 1;
  }

  if (plane.crashed) {
    state.endTimer += dt;
    if (state.endTimer > 1.4) finishFlight(false);
    return;
  }
  // Finished: stopped on the Gullhaven strip after the route, or stopped
  // anywhere with an empty tank (the postmaster still grades the attempt).
  const dest = world.runways[1];
  const local = runwayLocal(dest, plane.x, plane.z);
  const onDestStrip = Math.abs(local.along) < dest.length / 2
    && Math.abs(local.side) < dest.width / 2 + 8;
  if (plane.onGround && plane.speedKt < 6 && mission.phase === 'landing' && onDestStrip) {
    finishFlight(true);
  } else if (plane.onGround && plane.speedKt < 3 && plane.fuel <= 0 && mission.phase !== 'takeoff') {
    finishFlight(onDestStrip);
  }
}

function render() {
  const { plane, mission } = state;
  updateCamera(camera, plane, state.cockpitView);
  drawSky(ctx, camera, state.time);
  beginWorldLayer(ctx, camera);
  drawSea(ctx, camera, state.time);
  drawClouds(ctx, camera, world, state.time);
  drawGround(ctx, camera, world);
  drawVolcanoSmoke(ctx, camera, world, state.time);
  drawPlaneShadow(ctx, camera, plane, terrainHeight(world, plane.x, plane.z));
  drawObjects(ctx, camera, world, mission, state.time);
  drawBirds(ctx, camera, state.time);
  endWorldLayer(ctx);
  drawPlane(ctx, camera, plane, state.time, state.cockpitView);

  if (state.mode === 'title') {
    drawHud(ctx, camera, state);
    drawTitle(ctx, camera, state);
  } else {
    drawHud(ctx, camera, state);
    if (state.mode === 'paused') drawPaused(ctx, camera);
    if (state.mode === 'end' && state.result) drawEndScreen(ctx, camera, state);
  }
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min((now - lastTimestamp) / 1000, 0.05);
  lastTimestamp = now;
  handleEvents(drainEvents(input));
  if (state.mode !== 'paused' && !state.shot) {
    state.time += dt;
    // On the title screen the plane idles on the runway, prop ticking over.
    if (state.mode === 'title') {
      state.plane.propAngle += dt * 7;
    }
    if (state.mode === 'flying') stepFlying(dt);
  }
  updateAudio(audio, state.plane, state.mode === 'flying');
  render();
  requestAnimationFrame(frame);
}

// Screenshot staging: ?shot=ring|takeoff|cockpit|landing renders one
// deterministic frame of real gameplay state (used for screenshots/).
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName && applyShot(state, shotName)) {
  statusEl.textContent = `Emberwing Post screenshot staging: ${shotName}`;
} else {
  statusEl.textContent = 'Emberwing Post: choose a sortie, press Enter to fly.';
}

// Exposed for the headless play-test (and curious pilots in devtools).
window.__game = {
  state,
  world,
  startSortie,
  step(dt, controls) {
    const env = { windKt: 6, windFromDeg: 320, gustKt: 2, time: state.time };
    const events = stepAircraft(state.plane, controls, env, world, dt);
    events.push(...stepMission(state.mission, state.plane, world, dt));
    state.time += dt;
    return events;
  },
};

requestAnimationFrame(frame);
