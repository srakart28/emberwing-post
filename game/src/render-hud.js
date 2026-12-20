// HUD and screens: big ALT / SPD / HDG readouts, compass strip, lit
// round gauges (airspeed, altimeter, artificial horizon, fuel), mission
// panel, throttle bar, minimap, guide arrow, warnings, and the title /
// pause / finish / crash overlays. Everything is sized to stay readable
// when a screenshot is shrunk to thumbnail size.

import {
  PALETTE, KEYS_HELP, clamp, compassPoint, deg2rad, formatScore,
  metresToFeet, wrapHeading,
} from './config.js';
import { objectiveReadout } from './missions.js';

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudPanelEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function label(ctx, text, x, y, size, colour = PALETTE.hudDim, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

export function drawHud(ctx, camera, state) {
  const { plane, mission, world, time, cockpitView } = state;
  const { width, height } = camera;
  const u = height / 720; // scale unit so HUD tracks canvas size

  drawTopBar(ctx, width, u, plane, mission);
  drawCompass(ctx, width, u, plane);
  if (state.mode !== 'end') drawMissionPanel(ctx, width, u, mission, plane, world);
  drawGauges(ctx, width, height, u, plane, cockpitView);
  drawThrottle(ctx, height, u, plane);
  if (state.mode !== 'end') {
    drawMinimap(ctx, width, height, u, plane, mission, world);
    drawGuideArrow(ctx, width, height, u, plane, mission, world, time);
  }
  drawWarnings(ctx, width, height, u, plane, mission, time);
  if (mission.message && mission.seconds < mission.messageUntil) {
    drawMessage(ctx, width, height, u, mission.message);
  }
  label(ctx, 'W/S throttle · ←→ bank · ↑↓ pitch · Space drop · G gear · C view · P pause · R restart',
    width / 2, height - 14 * u, 14.5 * u, 'rgba(253,246,227,0.82)', 'center', 600);
}

function drawTopBar(ctx, width, u, plane, mission) {
  const w = 560 * u;
  const x = (width - w) / 2;
  panel(ctx, x, 12 * u, w, 76 * u, 14 * u);
  const altFt = Math.max(0, Math.round(metresToFeet(plane.alt - 6)));
  const cells = [
    ['ALTITUDE', `${formatScore(altFt)} ft`],
    ['AIRSPEED', `${Math.round(plane.speedKt)} kt`],
    ['HEADING', `${String(Math.round(wrapHeading(plane.heading))).padStart(3, '0')}° ${compassPoint(plane.heading)}`],
  ];
  cells.forEach(([name, value], i) => {
    const cx = x + (i + 0.5) * (w / 3);
    label(ctx, name, cx, 32 * u, 14 * u, PALETTE.hudAccent, 'center', 800);
    label(ctx, value, cx, 62 * u, 31 * u, PALETTE.hudText, 'center', 900);
    if (i > 0) {
      ctx.strokeStyle = 'rgba(255,201,60,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + i * (w / 3), 22 * u);
      ctx.lineTo(x + i * (w / 3), 78 * u);
      ctx.stroke();
    }
  });
  void mission;
}

function drawCompass(ctx, width, u, plane) {
  const w = 430 * u;
  const x = (width - w) / 2;
  const y = 96 * u;
  panel(ctx, x, y, w, 34 * u, 10 * u);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, 28 * u, 8 * u);
  ctx.clip();
  const pxPerDeg = w / 110;
  for (let d = -60; d <= 60; d += 5) {
    const heading = wrapHeading(Math.round(plane.heading / 5) * 5 + d);
    const offset = ((heading - plane.heading + 540) % 360) - 180;
    const tx = width / 2 + offset * pxPerDeg;
    if (heading % 30 === 0) {
      const name = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[heading]
        ?? String(heading / 10).padStart(2, '0');
      label(ctx, name, tx, y + 17 * u, 17 * u,
        heading % 90 === 0 ? PALETTE.hudAccent : PALETTE.hudText, 'center', 900);
    } else {
      ctx.strokeStyle = 'rgba(253,246,227,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tx, y + 22 * u);
      ctx.lineTo(tx, y + 29 * u);
      ctx.stroke();
    }
  }
  ctx.restore();
  // Centre lubber marker.
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8 * u, y + 2 * u);
  ctx.lineTo(width / 2 + 8 * u, y + 2 * u);
  ctx.lineTo(width / 2, y + 13 * u);
  ctx.closePath();
  ctx.fill();
}

function drawMissionPanel(ctx, width, u, mission, plane, world) {
  const w = 300 * u;
  const x = width - w - 14 * u;
  const y = 12 * u;
  const readout = objectiveReadout(mission, plane, world);
  panel(ctx, x, y, w, 150 * u, 14 * u);
  label(ctx, mission.sortie.name.toUpperCase(), x + 16 * u, y + 24 * u, 15.5 * u, PALETTE.hudAccent, 'left', 900);
  const objectiveText = readout.kind === 'ring'
    ? `Ring ${mission.ringsHit + 1} of ${mission.rings.length}`
    : readout.kind === 'drop'
      ? `Drop: ${readout.drop.name}`
      : 'Land · Gullhaven RWY 09';
  label(ctx, objectiveText, x + 16 * u, y + 52 * u, 20 * u, PALETTE.hudText, 'left', 800);
  label(ctx, `${(readout.distance / 1000).toFixed(1)} km · brg ${String(Math.round(readout.bearing)).padStart(3, '0')}°`,
    x + 16 * u, y + 78 * u, 16 * u, PALETTE.hudDim, 'left', 700);
  // Progress pips for rings and parcels.
  mission.rings.forEach((ring, i) => {
    const px = x + 22 * u + i * 30 * u;
    ctx.beginPath();
    ctx.arc(px, y + 106 * u, 10 * u, 0, Math.PI * 2);
    ctx.strokeStyle = ring.hit ? PALETTE.hudGood : PALETTE.hudAccent;
    ctx.lineWidth = 3.4 * u;
    ctx.stroke();
    if (ring.hit) {
      ctx.fillStyle = PALETTE.hudGood;
      ctx.beginPath();
      ctx.arc(px, y + 106 * u, 4.4 * u, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const mins = Math.floor(mission.seconds / 60);
  const secs = Math.floor(mission.seconds % 60);
  label(ctx, `SCORE ${formatScore(mission.score)}`, x + 16 * u, y + 134 * u, 18 * u, PALETTE.hudText, 'left', 900);
  label(ctx, `${mins}:${String(secs).padStart(2, '0')}`, x + w - 16 * u, y + 134 * u, 18 * u, PALETTE.hudDim, 'right', 800);
  if (mission.sortie.parcels > 0) {
    label(ctx, `✉ parcels ${mission.parcelsLeft}`, x + w - 16 * u, y + 106 * u, 16 * u, PALETTE.hudText, 'right', 800);
  }
}

/** One round lit gauge with ticks, needle and caption. */
function gauge(ctx, cx, cy, r, fraction, caption, valueText, dangerFrom = null) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#101c26';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 201, 60, 0.75)';
  ctx.lineWidth = Math.max(2, r * 0.045);
  ctx.stroke();
  const start = deg2rad(135);
  const sweep = deg2rad(270);
  for (let i = 0; i <= 10; i++) {
    const a = start + (i / 10) * sweep;
    const inner = r * (i % 5 === 0 ? 0.76 : 0.84);
    ctx.strokeStyle = dangerFrom !== null && i / 10 >= dangerFrom
      ? PALETTE.hudBad : 'rgba(253,246,227,0.85)';
    ctx.lineWidth = Math.max(1.4, r * 0.03);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93);
    ctx.stroke();
  }
  const needle = start + clamp(fraction, 0, 1) * sweep;
  ctx.strokeStyle = PALETTE.hudAccent;
  ctx.lineWidth = Math.max(2.4, r * 0.055);
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needle) * r * 0.16, cy - Math.sin(needle) * r * 0.16);
  ctx.lineTo(cx + Math.cos(needle) * r * 0.8, cy + Math.sin(needle) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = '#fdf6e3';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, caption, cx, cy + r * 0.52, r * 0.3, PALETTE.hudDim, 'center', 800);
  label(ctx, valueText, cx, cy - r * 0.42, r * 0.36, PALETTE.hudText, 'center', 900);
}

function horizonGauge(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(deg2rad(-plane.bank));
  const pitchPx = clamp(plane.pitch, -30, 30) * r * 0.028;
  ctx.fillStyle = '#3d7fb8';
  ctx.fillRect(-r * 1.4, -r * 1.4 + pitchPx, r * 2.8, r * 1.4);
  ctx.fillStyle = '#8a5a34';
  ctx.fillRect(-r * 1.4, pitchPx, r * 2.8, r * 1.4);
  ctx.strokeStyle = '#fdf6e3';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 1.4, pitchPx);
  ctx.lineTo(r * 1.4, pitchPx);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 201, 60, 0.75)';
  ctx.lineWidth = Math.max(2, r * 0.045);
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = PALETTE.hudAccent;
  ctx.lineWidth = Math.max(2.4, r * 0.06);
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy);
  ctx.lineTo(cx - r * 0.18, cy);
  ctx.lineTo(cx, cy + r * 0.14);
  ctx.lineTo(cx + r * 0.18, cy);
  ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  label(ctx, 'HORIZON', cx, cy + r * 0.68, r * 0.28, PALETTE.hudDim, 'center', 800);
}

function drawGauges(ctx, width, height, u, plane, cockpitView) {
  const r = (cockpitView ? 56 : 52) * u;
  const baseY = height - (cockpitView ? 80 : 92) * u;
  const startX = cockpitView ? 158 * u : 152 * u;
  const step = r * 2.24;
  panel(ctx, startX - r - 14 * u, baseY - r - 14 * u, step * 3 + r * 2 + 28 * u, r * 2 + 28 * u, 16 * u);
  gauge(ctx, startX, baseY, r, plane.speedKt / 180, 'KNOTS', String(Math.round(plane.speedKt)), 0.78);
  horizonGauge(ctx, startX + step, baseY, r, plane);
  gauge(ctx, startX + step * 2, baseY, r,
    (metresToFeet(Math.max(0, plane.alt - 6)) % 1000) / 1000,
    'ALT ×1000', String(Math.floor(metresToFeet(Math.max(0, plane.alt - 6)) / 100)));
  gauge(ctx, startX + step * 3, baseY, r, plane.fuel / 100, 'FUEL', `${Math.round(plane.fuel)}%`);
  // Gear + damage lamps under the cluster.
  const lampY = baseY + r + 26 * u;
  const gearColour = plane.gearDown ? PALETTE.hudGood : PALETTE.hudDim;
  ctx.fillStyle = gearColour;
  ctx.beginPath();
  ctx.arc(startX - r * 0.6, lampY - 8 * u, 7 * u, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, plane.gearDown ? 'GEAR DOWN' : 'GEAR UP', startX - r * 0.35, lampY - 8 * u, 15 * u, gearColour, 'left', 900);
  if (plane.damage > 4) {
    label(ctx, `DAMAGE ${Math.round(plane.damage)}%`, startX + step * 1.6, lampY - 8 * u, 15 * u,
      plane.damage > 55 ? PALETTE.hudBad : PALETTE.hudWarn, 'left', 900);
  }
}

function drawThrottle(ctx, height, u, plane) {
  const x = 22 * u;
  const y = height - 330 * u;
  const h = 190 * u;
  panel(ctx, x - 8 * u, y - 34 * u, 64 * u, h + 62 * u, 12 * u);
  label(ctx, 'THR', x + 24 * u, y - 16 * u, 15 * u, PALETTE.hudAccent, 'center', 900);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.roundRect(x + 12 * u, y, 24 * u, h, 8 * u);
  ctx.fill();
  const fillH = h * plane.throttle;
  const grad = ctx.createLinearGradient(0, y + h, 0, y);
  grad.addColorStop(0, '#37e08b');
  grad.addColorStop(0.7, '#ffc93c');
  grad.addColorStop(1, '#ff6b5e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x + 12 * u, y + h - fillH, 24 * u, fillH, 8 * u);
  ctx.fill();
  label(ctx, `${Math.round(plane.throttle * 100)}%`, x + 24 * u, y + h + 18 * u, 16 * u, PALETTE.hudText, 'center', 900);
}

function drawMinimap(ctx, width, height, u, plane, mission, world) {
  const r = 86 * u;
  const cx = width - r - 18 * u;
  const cy = height - r - 34 * u;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(13, 58, 80, 0.82)';
  ctx.fill();
  ctx.clip();
  const scale = r / 4300;
  const toMap = (x, z) => [cx + (x - plane.x) * scale, cy + (z - plane.z) * scale];
  for (const isle of world.islands) {
    const [ix, iy] = toMap(isle.cx, isle.cz);
    ctx.fillStyle = 'rgba(93, 166, 83, 0.9)';
    ctx.beginPath();
    ctx.arc(ix, iy, isle.r * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  const [vx, vy] = toMap(world.volcano.x, world.volcano.z);
  ctx.fillStyle = '#ff7a2f';
  ctx.beginPath();
  ctx.arc(vx, vy, 7 * u, 0, Math.PI * 2);
  ctx.fill();
  for (const runway of world.runways) {
    const [rx, ry] = toMap(runway.cx, runway.cz);
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(deg2rad(runway.heading));
    ctx.fillStyle = '#fdf6e3';
    ctx.fillRect(-3 * u, -runway.length * scale / 2, 6 * u, runway.length * scale);
    ctx.restore();
  }
  mission.rings.forEach((ring) => {
    const [rx, ry] = toMap(ring.x, ring.z);
    ctx.beginPath();
    ctx.arc(rx, ry, 6 * u, 0, Math.PI * 2);
    ctx.strokeStyle = ring.hit ? PALETTE.hudGood : PALETTE.hudAccent;
    ctx.lineWidth = 2.6 * u;
    ctx.stroke();
  });
  const readout = objectiveReadout(mission, plane, world);
  const [ox, oy] = toMap(readout.x, readout.z);
  ctx.strokeStyle = 'rgba(255, 201, 60, 0.8)';
  ctx.setLineDash([5 * u, 5 * u]);
  ctx.lineWidth = 2 * u;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(ox, oy);
  ctx.stroke();
  ctx.setLineDash([]);
  // Own aircraft arrow, rotated to heading (north up).
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(deg2rad(plane.heading));
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -10 * u);
  ctx.lineTo(6 * u, 8 * u);
  ctx.lineTo(0, 4 * u);
  ctx.lineTo(-6 * u, 8 * u);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = PALETTE.hudPanelEdge;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  label(ctx, 'N', cx, cy - r + 13 * u, 15 * u, PALETTE.hudAccent, 'center', 900);
}

function drawGuideArrow(ctx, width, height, u, plane, mission, world, time) {
  if (plane.onGround && mission.phase === 'takeoff') return;
  const readout = objectiveReadout(mission, plane, world);
  const cx = width / 2;
  const cy = height * 0.265;
  const bob = Math.sin(time * 3) * 4 * u;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(deg2rad(clamp(readout.relative, -120, 120)));
  ctx.fillStyle = 'rgba(255, 201, 60, 0.92)';
  ctx.strokeStyle = 'rgba(90, 52, 0, 0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -26 * u);
  ctx.lineTo(17 * u, 12 * u);
  ctx.lineTo(0, 3 * u);
  ctx.lineTo(-17 * u, 12 * u);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  const what = readout.kind === 'ring' ? `RING ${mission.ringsHit + 1}`
    : readout.kind === 'drop' ? 'DROP ZONE' : 'GULLHAVEN 09';
  label(ctx, `${what} · ${(readout.distance / 1000).toFixed(1)} km`,
    cx, cy + 34 * u, 16 * u, PALETTE.hudText, 'center', 900);
}

function drawWarnings(ctx, width, height, u, plane, mission, time) {
  const warnings = [];
  if (plane.stalled) warnings.push(['STALL — nose down, add power', PALETTE.hudBad]);
  if (plane.fuel <= 0) warnings.push(['FUEL EMPTY — glide to a runway', PALETTE.hudBad]);
  else if (plane.fuel < 18) warnings.push(['LOW FUEL', PALETTE.hudWarn]);
  if (!plane.gearDown && mission.phase === 'landing' && plane.alt < 220) {
    warnings.push(['GEAR UP — press G before landing', PALETTE.hudWarn]);
  }
  if (plane.damage > 60) warnings.push(['AIRFRAME BADLY DAMAGED', PALETTE.hudBad]);
  warnings.forEach(([text, colour], i) => {
    const flash = Math.sin(time * 6) > -0.35;
    if (!flash && i === 0) return;
    const w = 460 * u;
    const x = (width - w) / 2;
    const y = height * 0.185 + i * 44 * u;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 38 * u, 10 * u);
    ctx.fillStyle = 'rgba(60, 14, 10, 0.78)';
    ctx.fill();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.stroke();
    label(ctx, `⚠ ${text}`, width / 2, y + 19 * u, 19 * u, colour, 'center', 900);
  });
}

function drawMessage(ctx, width, height, u, message) {
  const w = Math.min(width * 0.72, 760 * u);
  const x = (width - w) / 2;
  const y = height * 0.695;
  panel(ctx, x, y, w, 46 * u, 12 * u);
  label(ctx, message, width / 2, y + 23 * u, 21 * u, PALETTE.hudText, 'center', 800);
}

/** Title screen over the live airfield scene. */
export function drawTitle(ctx, camera, state) {
  const { width, height } = camera;
  const u = height / 720;
  ctx.fillStyle = 'rgba(8, 24, 38, 0.34)';
  ctx.fillRect(0, 0, width, height);
  const w = Math.min(860 * u, width * 0.92);
  const x = (width - w) / 2;
  const y = height * 0.10;
  panel(ctx, x, y, w, 500 * u, 22 * u);
  label(ctx, '✉  EMBERWING POST', width / 2, y + 58 * u, 54 * u, PALETTE.hudText, 'center', 900);
  label(ctx, 'Volcano-island airmail, flown by hand', width / 2, y + 102 * u, 22 * u, PALETTE.hudAccent, 'center', 700);
  label(ctx, 'Take off from Ember Field, thread the golden rings over the river and',
    width / 2, y + 140 * u, 19 * u, PALETTE.hudDim, 'center', 600);
  label(ctx, 'harbour town, drop the parcels, and land at Gullhaven before fuel runs out.',
    width / 2, y + 166 * u, 19 * u, PALETTE.hudDim, 'center', 600);

  state.sorties.forEach((sortie, i) => {
    const sy = y + (196 + i * 62) * u;
    const selected = i === state.sortieIndex;
    ctx.beginPath();
    ctx.roundRect(x + 40 * u, sy, w - 80 * u, 52 * u, 12 * u);
    ctx.fillStyle = selected ? 'rgba(255, 201, 60, 0.22)' : 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = selected ? PALETTE.hudAccent : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = selected ? 2.4 : 1.2;
    ctx.stroke();
    label(ctx, `${i + 1}.  ${sortie.name}`, x + 64 * u, sy + 17 * u, 20 * u,
      selected ? PALETTE.hudText : PALETTE.hudDim, 'left', 900);
    label(ctx, sortie.brief, x + 64 * u, sy + 39 * u, 15.5 * u, PALETTE.hudDim, 'left', 600);
  });

  label(ctx, 'Press 1–3 to choose a sortie · ENTER or click to fly',
    width / 2, y + 452 * u, 21 * u, PALETTE.hudAccent, 'center', 900);
  const help = KEYS_HELP.slice(0, 5).map(([k, v]) => `${k}: ${v}`).join('   ·   ');
  label(ctx, help, width / 2, y + 482 * u, 14 * u, 'rgba(253,246,227,0.75)', 'center', 600);
}

export function drawPaused(ctx, camera) {
  const { width, height } = camera;
  const u = height / 720;
  ctx.fillStyle = 'rgba(8, 24, 38, 0.45)';
  ctx.fillRect(0, 0, width, height);
  panel(ctx, width / 2 - 220 * u, height / 2 - 80 * u, 440 * u, 160 * u, 18 * u);
  label(ctx, 'PAUSED', width / 2, height / 2 - 28 * u, 40 * u, PALETTE.hudText, 'center', 900);
  label(ctx, 'P to resume · R to restart sortie', width / 2, height / 2 + 26 * u, 18 * u, PALETTE.hudDim, 'center', 700);
}

/** Finish / crash report card, translucent over the scene. */
export function drawEndScreen(ctx, camera, state) {
  const { width, height } = camera;
  const u = height / 720;
  const { plane, mission, result } = state;
  ctx.fillStyle = 'rgba(8, 24, 38, 0.16)';
  ctx.fillRect(0, 0, width, height);
  const w = 560 * u;
  const x = width - w - 36 * u;
  const y = height * 0.19;
  panel(ctx, x, y, w, 430 * u, 20 * u);
  const crashed = plane.crashed;
  label(ctx, crashed ? '✕  SORTIE LOST' : '✉  MAIL DELIVERED',
    x + w / 2, y + 48 * u, 38 * u, crashed ? PALETTE.hudBad : PALETTE.hudGood, 'center', 900);
  label(ctx, crashed ? plane.crashReason : 'Gullhaven postmaster sends thanks.',
    x + w / 2, y + 88 * u, 18 * u, PALETTE.hudDim, 'center', 700);

  // Big grade stamp.
  ctx.save();
  ctx.translate(x + w - 92 * u, y + 150 * u);
  ctx.rotate(deg2rad(-10));
  ctx.beginPath();
  ctx.arc(0, 0, 52 * u, 0, Math.PI * 2);
  ctx.strokeStyle = PALETTE.hudAccent;
  ctx.lineWidth = 5 * u;
  ctx.stroke();
  label(ctx, result.grade, 0, 2 * u, 58 * u, PALETTE.hudAccent, 'center', 900);
  ctx.restore();
  label(ctx, 'GRADE', x + w - 92 * u, y + 222 * u, 14 * u, PALETTE.hudDim, 'center', 800);

  const rows = [
    ['Rings threaded', `${mission.ringsHit} / ${mission.rings.length}`],
    ['Parcels delivered', `${mission.dropsHit} / ${mission.drops.length}`],
    ['Flight time', `${Math.floor(mission.seconds / 60)}:${String(Math.floor(mission.seconds % 60)).padStart(2, '0')}`],
    ['Fuel remaining', `${Math.round(plane.fuel)}%`],
    ['Airframe damage', `${Math.round(plane.damage)}%`],
    ['Landing', crashed ? '—' : (plane.landedOnRunway ? 'On the strip' : 'Rough field')],
  ];
  rows.forEach(([name, value], i) => {
    const ry = y + (138 + i * 36) * u;
    label(ctx, name, x + 34 * u, ry, 19 * u, PALETTE.hudDim, 'left', 700);
    label(ctx, value, x + w - 190 * u, ry, 20 * u, PALETTE.hudText, 'right', 900);
  });
  label(ctx, `SCORE  ${formatScore(result.score)}`, x + 34 * u, y + 372 * u, 30 * u, PALETTE.hudAccent, 'left', 900);
  label(ctx, 'ENTER / R — fly again · 1–3 — change sortie',
    x + w / 2, y + 406 * u, 16.5 * u, PALETTE.hudDim, 'center', 700);
}
