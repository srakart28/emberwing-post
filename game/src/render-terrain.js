// Terrain and world objects: islands, fields, river, volcano, town,
// forest, lighthouse, airfield, runways, mail rings and drop targets.
// Ground shapes are clipped polygons; upright things are painter-sorted
// billboards/boxes so nearer objects correctly cover farther ones.

import { PALETTE, clamp, deg2rad } from './config.js';
import { fillGroundPolygon, projectWorld, sizeAtDepth, toCamera, project, clipNearPlane } from './camera.js';
import { headingVectors } from './world.js';

function depthOf(camera, x, z) {
  return Math.hypot(x - camera.x, z - camera.z);
}

export function drawGround(ctx, camera, world) {
  // Islands far-to-near: sand rim, then grass, with a foam edge.
  const islands = [...world.islands].sort(
    (a, b) => depthOf(camera, b.cx, b.cz) - depthOf(camera, a.cx, a.cz));
  for (const isle of islands) {
    fillGroundPolygon(ctx, camera, isle.outline, 1.5, PALETTE.sand);
    fillGroundPolygon(ctx, camera, isle.grass, 4, PALETTE.grass);
    // Shaded slope band so the island reads as raised land, not a decal.
    const inner = isle.grass.map((p) => ({
      x: isle.cx + (p.x - isle.cx) * 0.78,
      z: isle.cz + (p.z - isle.cz) * 0.78,
    }));
    fillGroundPolygon(ctx, camera, inner, 5, PALETTE.grassDark);
  }

  // Patchwork fields east of Ember Field.
  for (const field of world.fields) {
    fillGroundPolygon(ctx, camera, field.corners, 5.5, field.colour);
  }

  // River: a chain of overlapping discs reads as one winding ribbon.
  for (const seg of world.river) {
    const s = projectWorld(camera, seg.x, seg.z, 5);
    if (!s || s.f > 5200) continue;
    const w = sizeAtDepth(camera, seg.width, s.f);
    if (w < 1.5) continue;
    ctx.fillStyle = PALETTE.river;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, w * 0.62, Math.max(w * 0.2, 1), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(s.x - w * 0.14, s.y - w * 0.04, w * 0.3, Math.max(w * 0.07, 0.6), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawVolcano(ctx, camera, world);
  for (const runway of world.runways) drawRunway(ctx, camera, runway);
  for (const target of world.dropTargets) drawDropTarget(ctx, camera, target);
}

/** Volcano as a shaded cone silhouette with lava streaks and crater glow. */
function drawVolcano(ctx, camera, world) {
  const v = world.volcano;
  const dist = depthOf(camera, v.x, v.z);
  if (dist > 9500) return;
  const apex = projectWorld(camera, v.x, v.z, v.height);
  const baseCentre = projectWorld(camera, v.x, v.z, 4);
  if (!apex || !baseCentre) return;
  // Project the base circle; its screen extremes give the cone's feet.
  let left = null;
  let right = null;
  const basePoints = [];
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2;
    const p = projectWorld(camera, v.x + Math.cos(a) * v.baseR, v.z + Math.sin(a) * v.baseR, 4);
    if (!p) continue;
    basePoints.push(p);
    if (!left || p.x < left.x) left = p;
    if (!right || p.x > right.x) right = p;
  }
  if (!left || !right) return;
  const footY = Math.max(left.y, right.y, baseCentre.y);
  // Cone body with a sunlit west face and shaded east face.
  const grad = ctx.createLinearGradient(left.x, apex.y, right.x, footY);
  grad.addColorStop(0, '#8a6a52');
  grad.addColorStop(0.45, PALETTE.volcano);
  grad.addColorStop(1, '#4e3d33');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(left.x, footY);
  ctx.quadraticCurveTo(
    left.x + (apex.x - left.x) * 0.42, apex.y + (footY - apex.y) * 0.38,
    apex.x - (right.x - left.x) * 0.045, apex.y);
  ctx.lineTo(apex.x + (right.x - left.x) * 0.045, apex.y);
  ctx.quadraticCurveTo(
    right.x - (right.x - apex.x) * 0.42, apex.y + (footY - apex.y) * 0.38,
    right.x, footY);
  ctx.quadraticCurveTo(baseCentre.x, footY + (footY - apex.y) * 0.10, left.x, footY);
  ctx.closePath();
  ctx.fill();
  // Green foothill skirt.
  ctx.fillStyle = 'rgba(74, 116, 64, 0.85)';
  ctx.beginPath();
  const skirtY = apex.y + (footY - apex.y) * 0.78;
  ctx.moveTo(left.x + (apex.x - left.x) * 0.16, skirtY);
  ctx.quadraticCurveTo(baseCentre.x, skirtY - (footY - apex.y) * 0.06,
    right.x - (right.x - apex.x) * 0.16, skirtY);
  ctx.lineTo(right.x, footY);
  ctx.quadraticCurveTo(baseCentre.x, footY + (footY - apex.y) * 0.10, left.x, footY);
  ctx.closePath();
  ctx.fill();
  // Erosion gullies running down from the crater.
  ctx.strokeStyle = 'rgba(46, 34, 28, 0.4)';
  ctx.lineWidth = Math.max(1, (right.x - left.x) * 0.0035);
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const footX = baseCentre.x + i * (right.x - left.x) * 0.11;
    ctx.beginPath();
    ctx.moveTo(apex.x + i * (right.x - left.x) * 0.012, apex.y + (footY - apex.y) * 0.05);
    ctx.quadraticCurveTo(
      apex.x + (footX - apex.x) * 0.45, apex.y + (footY - apex.y) * 0.5,
      footX, footY - (footY - apex.y) * 0.04);
    ctx.stroke();
  }
  // Lava streaks glowing through the ash near the summit.
  ctx.strokeStyle = 'rgba(255, 122, 47, 0.85)';
  ctx.lineWidth = Math.max(1.4, (right.x - left.x) * 0.0038);
  for (const lean of [-0.16, 0.05, 0.22]) {
    ctx.beginPath();
    ctx.moveTo(apex.x, apex.y + 2);
    ctx.quadraticCurveTo(
      apex.x + lean * (right.x - left.x) * 0.4, apex.y + (footY - apex.y) * 0.22,
      apex.x + lean * (right.x - left.x) * 0.7, apex.y + (footY - apex.y) * 0.30);
    ctx.stroke();
  }
  // Glowing crater.
  const w = sizeAtDepth(camera, 84, apex.f);
  const glow = ctx.createRadialGradient(apex.x, apex.y, 1, apex.x, apex.y, w);
  glow.addColorStop(0, 'rgba(255, 180, 70, 0.95)');
  glow.addColorStop(0.5, 'rgba(255, 102, 31, 0.5)');
  glow.addColorStop(1, 'rgba(255, 102, 31, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(apex.x, apex.y, w, w * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawVolcanoSmoke(ctx, camera, world, time) {
  const v = world.volcano;
  for (let i = 0; i < 9; i++) {
    const t = ((time * 0.045 + i / 9) % 1);
    const x = v.x + t * 420 + Math.sin(time * 0.4 + i * 2) * 30;
    const alt = v.height + 30 + t * 330;
    const s = projectWorld(camera, x, v.z - t * 90, alt);
    if (!s) continue;
    const r = sizeAtDepth(camera, 60 + t * 190, s.f);
    const alpha = 0.42 * (1 - t) + 0.06;
    const puff = ctx.createRadialGradient(s.x, s.y, r * 0.1, s.x, s.y, r);
    puff.addColorStop(0, `rgba(250, 246, 240, ${alpha})`);
    puff.addColorStop(1, 'rgba(250, 246, 240, 0)');
    ctx.fillStyle = puff;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRunway(ctx, camera, runway) {
  const { forward, right } = headingVectors(runway.heading);
  const at = (along, side, alt = 6) => ({
    x: runway.cx + forward.x * along + right.x * side,
    z: runway.cz + forward.z * along + right.z * side,
    alt,
  });
  const half = runway.length / 2;
  const hw = runway.width / 2;
  // Apron shoulder, then asphalt.
  fillGroundPolygon(ctx, camera, [
    at(-half - 26, -hw - 16), at(half + 26, -hw - 16),
    at(half + 26, hw + 16), at(-half - 26, hw + 16),
  ], 5.6, '#8a8f7a');
  fillGroundPolygon(ctx, camera, runway.corners, 6.2, PALETTE.runway);

  const line = (a, b, colour, widthM) => {
    const camA = toCamera(camera, a.x, a.z, a.alt);
    const camB = toCamera(camera, b.x, b.z, b.alt);
    const clipped = clipNearPlane([camA, camB, camB, camA]);
    if (clipped.length < 2) return;
    const pa = project(camera, camA.f >= 4 ? camA : clipped[0]);
    const pb = project(camera, camB.f >= 4 ? camB : clipped[clipped.length - 1]);
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(1, sizeAtDepth(camera, widthM, Math.max(camA.f, camB.f, 30)));
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  };

  // Edge stripes and centreline dashes.
  line(at(-half, -hw + 2, 6.6), at(half, -hw + 2, 6.6), PALETTE.runwayEdge, 1.4);
  line(at(-half, hw - 2, 6.6), at(half, hw - 2, 6.6), PALETTE.runwayEdge, 1.4);
  for (let along = -half + 90; along < half - 60; along += 92) {
    line(at(along, 0, 6.6), at(along + 44, 0, 6.6), PALETTE.runwayEdge, 1.8);
  }
  // Threshold piano keys at both ends.
  for (const endSign of [-1, 1]) {
    for (let k = -3; k <= 3; k++) {
      if (k === 0) continue;
      const along = endSign * (half - 34);
      line(at(along - 20, k * 6.4, 6.6), at(along + 20, k * 6.4, 6.6), PALETTE.runwayEdge, 3.2);
    }
  }
  // Painted runway numbers near each threshold.
  runway.numbers.forEach((number, i) => {
    const along = (i === 0 ? -half + 130 : half - 130);
    const s = projectWorld(camera, at(along, 0).x, at(along, 0).z, 6.8);
    if (!s || s.f > 2600) return;
    const size = clamp(sizeAtDepth(camera, 34, s.f), 0, 90);
    if (size < 9) return;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(1, 0.42);
    ctx.font = `900 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(244, 241, 228, 0.92)';
    ctx.fillText(number, 0, 0);
    ctx.restore();
  });
  // Edge lights: amber dots that sell the strip at a glance.
  for (let along = -half; along <= half; along += 105) {
    for (const side of [-hw - 5, hw + 5]) {
      const p = at(along, side, 7);
      const s = projectWorld(camera, p.x, p.z, p.alt);
      if (!s || s.f > 3400) continue;
      const r = clamp(sizeAtDepth(camera, 2.6, s.f), 1, 6);
      ctx.fillStyle = '#ffd97a';
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawDropTarget(ctx, camera, target) {
  if (target.hit) return;
  const s = projectWorld(camera, target.x, target.z, 7);
  if (!s || s.f > 4200) return;
  for (const [r, colour] of [[target.radius, 'rgba(255,201,60,0.85)'], [target.radius * 0.55, 'rgba(255,255,255,0.8)'], [target.radius * 0.22, 'rgba(232,87,42,0.95)']]) {
    const points = [];
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      points.push({ x: target.x + Math.cos(a) * r, z: target.z + Math.sin(a) * r });
    }
    const camPoints = points.map((p) => toCamera(camera, p.x, p.z, 7));
    const clipped = clipNearPlane(camPoints);
    if (clipped.length < 3) continue;
    ctx.beginPath();
    clipped.forEach((cam, i) => {
      const p = project(camera, cam);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(1.5, sizeAtDepth(camera, 4, s.f));
    ctx.stroke();
  }
}

/** All upright objects, painter-sorted far to near. */
export function drawObjects(ctx, camera, world, mission, time) {
  const jobs = [];
  const add = (x, z, draw) => jobs.push({ dist: depthOf(camera, x, z), draw });

  for (const b of world.town.buildings) add(b.x, b.z, () => drawBuilding(ctx, camera, b));
  for (const tree of world.forest) add(tree.x, tree.z, () => drawTree(ctx, camera, tree));
  for (const h of world.hangars) add(h.x, h.z, () => drawHangar(ctx, camera, h));
  add(world.tower.x, world.tower.z, () => drawTower(ctx, camera, world.tower));
  add(world.lighthouse.x, world.lighthouse.z, () => drawLighthouse(ctx, camera, world.lighthouse, time));
  for (const boat of world.boats) add(boat.x, boat.z, () => drawBoat(ctx, camera, boat, time));
  if (mission) {
    mission.rings.forEach((ring, i) => {
      const isNext = !ring.hit && mission.rings.slice(0, i).every((r) => r.hit || r.missed);
      add(ring.x, ring.z, () => drawRing(ctx, camera, ring, isNext, time));
    });
    for (const parcel of mission.parcelsInFlight) {
      add(parcel.x, parcel.z, () => drawParcel(ctx, camera, parcel));
    }
  }
  jobs.sort((a, b) => b.dist - a.dist);
  for (const job of jobs) if (job.dist < 9000) job.draw();
}

function drawBuilding(ctx, camera, b) {
  const base = projectWorld(camera, b.x, b.z, 6);
  if (!base || base.f > 5200) return;
  const w = sizeAtDepth(camera, b.w, base.f);
  const h = sizeAtDepth(camera, b.h, base.f);
  if (w < 2) return;
  const side = w * 0.34;
  const lift = h * 0.16;
  // Side wall, front wall, roof — a simple readable house volume.
  ctx.fillStyle = '#c9ae83';
  ctx.beginPath();
  ctx.moveTo(base.x + w / 2, base.y);
  ctx.lineTo(base.x + w / 2 + side, base.y - lift);
  ctx.lineTo(base.x + w / 2 + side, base.y - lift - h);
  ctx.lineTo(base.x + w / 2, base.y - h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.townWall[b.tone];
  ctx.fillRect(base.x - w / 2, base.y - h, w, h);
  ctx.fillStyle = PALETTE.townRoof[b.tone];
  ctx.beginPath();
  ctx.moveTo(base.x - w / 2 - w * 0.08, base.y - h);
  ctx.lineTo(base.x, base.y - h - h * 0.42);
  ctx.lineTo(base.x + w / 2 + side, base.y - h - lift);
  ctx.lineTo(base.x + w / 2, base.y - h);
  ctx.closePath();
  ctx.fill();
  if (b.spire) {
    ctx.fillStyle = '#5d4a3a';
    ctx.beginPath();
    ctx.moveTo(base.x - w * 0.16, base.y - h - h * 0.3);
    ctx.lineTo(base.x, base.y - h - h * 1.5);
    ctx.lineTo(base.x + w * 0.16, base.y - h - h * 0.3);
    ctx.closePath();
    ctx.fill();
  }
  // Lit windows when close enough to read as a lived-in town.
  if (w > 15) {
    ctx.fillStyle = 'rgba(255, 214, 120, 0.95)';
    const cols = Math.max(2, Math.floor(w / 13));
    const rows = Math.max(1, Math.floor(h / 16));
    for (let cx = 0; cx < cols; cx++) {
      for (let ry = 0; ry < rows; ry++) {
        if ((cx * 7 + ry * 13 + b.tone) % 3 === 0) continue;
        ctx.fillRect(
          base.x - w / 2 + 4 + cx * ((w - 8) / cols),
          base.y - h + 5 + ry * ((h - 9) / rows),
          Math.max(2.4, w * 0.09), Math.max(3, h * 0.11));
      }
    }
  }
}

function drawTree(ctx, camera, tree) {
  const base = projectWorld(camera, tree.x, tree.z, 5);
  if (!base || base.f > 3400) return;
  const h = sizeAtDepth(camera, tree.h, base.f);
  if (h < 3) return;
  const w = h * 0.52;
  ctx.fillStyle = '#5a4230';
  ctx.fillRect(base.x - w * 0.05, base.y - h * 0.22, w * 0.1, h * 0.22);
  ctx.fillStyle = tree.tone > 0.5 ? PALETTE.forest : PALETTE.forestLight;
  for (let tier = 0; tier < 3; tier++) {
    const tw = w * (1 - tier * 0.26);
    const ty = base.y - h * (0.16 + tier * 0.27);
    ctx.beginPath();
    ctx.moveTo(base.x - tw / 2, ty);
    ctx.lineTo(base.x, ty - h * 0.42);
    ctx.lineTo(base.x + tw / 2, ty);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHangar(ctx, camera, h) {
  const base = projectWorld(camera, h.x, h.z, 6);
  if (!base || base.f > 4200) return;
  const w = sizeAtDepth(camera, h.w, base.f);
  const height = sizeAtDepth(camera, h.h, base.f);
  if (w < 4) return;
  ctx.fillStyle = '#9db3ad';
  ctx.beginPath();
  ctx.moveTo(base.x - w / 2, base.y);
  ctx.lineTo(base.x - w / 2, base.y - height * 0.55);
  ctx.quadraticCurveTo(base.x, base.y - height * 1.25, base.x + w / 2, base.y - height * 0.55);
  ctx.lineTo(base.x + w / 2, base.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5f7a74';
  ctx.fillRect(base.x - w * 0.3, base.y - height * 0.62, w * 0.6, height * 0.62);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = Math.max(1, w * 0.012);
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(base.x + i * w * 0.12, base.y - height * 0.62);
    ctx.lineTo(base.x + i * w * 0.12, base.y);
    ctx.stroke();
  }
}

function drawTower(ctx, camera, tower) {
  const base = projectWorld(camera, tower.x, tower.z, 6);
  if (!base || base.f > 4200) return;
  const w = sizeAtDepth(camera, 22, base.f);
  const h = sizeAtDepth(camera, 58, base.f);
  if (w < 3) return;
  ctx.fillStyle = '#e8e0cc';
  ctx.fillRect(base.x - w * 0.28, base.y - h, w * 0.56, h);
  ctx.fillStyle = PALETTE.planeBody;
  ctx.fillRect(base.x - w * 0.28, base.y - h * 0.72, w * 0.56, h * 0.1);
  // Glass cab with a warm interior glow.
  ctx.fillStyle = '#173f5f';
  ctx.fillRect(base.x - w / 2, base.y - h - h * 0.24, w, h * 0.24);
  ctx.fillStyle = 'rgba(255, 214, 120, 0.9)';
  ctx.fillRect(base.x - w * 0.42, base.y - h - h * 0.19, w * 0.84, h * 0.13);
  ctx.fillStyle = '#3c4148';
  ctx.beginPath();
  ctx.moveTo(base.x - w * 0.62, base.y - h - h * 0.24);
  ctx.lineTo(base.x, base.y - h - h * 0.44);
  ctx.lineTo(base.x + w * 0.62, base.y - h - h * 0.24);
  ctx.closePath();
  ctx.fill();
}

function drawLighthouse(ctx, camera, lh, time) {
  const base = projectWorld(camera, lh.x, lh.z, 4);
  if (!base || base.f > 6000) return;
  const w = sizeAtDepth(camera, 20, base.f);
  const h = sizeAtDepth(camera, 74, base.f);
  if (w < 2) return;
  for (let i = 0; i < 5; i++) {
    const y0 = base.y - (h * i) / 5;
    const y1 = base.y - (h * (i + 1)) / 5;
    const w0 = w * (1 - i * 0.09);
    const w1 = w * (1 - (i + 1) * 0.09);
    ctx.fillStyle = i % 2 === 0 ? '#f4f1e4' : '#d64533';
    ctx.beginPath();
    ctx.moveTo(base.x - w0 / 2, y0);
    ctx.lineTo(base.x - w1 / 2, y1);
    ctx.lineTo(base.x + w1 / 2, y1);
    ctx.lineTo(base.x + w0 / 2, y0);
    ctx.closePath();
    ctx.fill();
  }
  const lampY = base.y - h - h * 0.07;
  ctx.fillStyle = '#2c3540';
  ctx.fillRect(base.x - w * 0.34, lampY - h * 0.06, w * 0.68, h * 0.13);
  ctx.fillStyle = '#ffe9a3';
  ctx.beginPath();
  ctx.arc(base.x, lampY, Math.max(2, w * 0.16), 0, Math.PI * 2);
  ctx.fill();
  // Rotating beam, sweeping the harbour.
  const beamAngle = Math.sin(time * 0.55) * 0.9;
  const beamLen = sizeAtDepth(camera, 520, base.f);
  const grad = ctx.createLinearGradient(base.x, lampY, base.x + Math.cos(beamAngle) * beamLen, lampY + Math.sin(beamAngle) * beamLen * 0.24);
  grad.addColorStop(0, 'rgba(255, 233, 163, 0.4)');
  grad.addColorStop(1, 'rgba(255, 233, 163, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(base.x, lampY);
  ctx.lineTo(base.x + Math.cos(beamAngle - 0.07) * beamLen, lampY + Math.sin(beamAngle - 0.07) * beamLen * 0.24);
  ctx.lineTo(base.x + Math.cos(beamAngle + 0.07) * beamLen, lampY + Math.sin(beamAngle + 0.07) * beamLen * 0.24);
  ctx.closePath();
  ctx.fill();
}

function drawBoat(ctx, camera, boat, time) {
  const s = projectWorld(camera, boat.x, boat.z, 3 + Math.sin(time * 1.4 + boat.x) * 0.7);
  if (!s || s.f > 5200) return;
  const w = sizeAtDepth(camera, 34, s.f);
  if (w < 4) return;
  ctx.fillStyle = '#7a4a30';
  ctx.beginPath();
  ctx.moveTo(s.x - w / 2, s.y);
  ctx.lineTo(s.x + w / 2, s.y);
  ctx.lineTo(s.x + w * 0.34, s.y + w * 0.18);
  ctx.lineTo(s.x - w * 0.34, s.y + w * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#4a3826';
  ctx.lineWidth = Math.max(1, w * 0.03);
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(s.x, s.y - w * 0.95);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 250, 238, 0.96)';
  ctx.beginPath();
  ctx.moveTo(s.x + w * 0.04, s.y - w * 0.92);
  ctx.lineTo(s.x + w * 0.04, s.y - w * 0.08);
  ctx.lineTo(s.x + w * 0.46, s.y - w * 0.08);
  ctx.closePath();
  ctx.fill();
}

/** A golden mail ring standing in the sky, facing the route direction. */
function drawRing(ctx, camera, ring, isNext, time) {
  const { right } = headingVectors(ring.heading);
  const points = [];
  for (let k = 0; k <= 36; k++) {
    const a = (k / 36) * Math.PI * 2;
    const side = Math.cos(a) * ring.radius;
    const up = Math.sin(a) * ring.radius;
    const cam = toCamera(camera, ring.x + right.x * side, ring.z + right.z * side, ring.alt + up);
    if (cam.f < 6) return; // passing through it; skip the pop
    points.push(project(camera, cam));
  }
  const centre = projectWorld(camera, ring.x, ring.z, ring.alt);
  if (!centre) return;
  const pulse = isNext ? 1 + Math.sin(time * 4) * 0.06 : 1;
  const lineW = clamp(sizeAtDepth(camera, 3.4, centre.f) * pulse, 2, 26);

  const trace = () => {
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
  };
  if (ring.hit) {
    ctx.strokeStyle = 'rgba(126, 231, 135, 0.5)';
    ctx.lineWidth = lineW * 0.7;
    trace();
    ctx.stroke();
    return;
  }
  // Halo, body, hot core — the ring must read at thumbnail size.
  ctx.strokeStyle = isNext ? 'rgba(255, 201, 60, 0.34)' : 'rgba(255, 201, 60, 0.07)';
  ctx.lineWidth = lineW * 3.1;
  trace();
  ctx.stroke();
  ctx.strokeStyle = isNext ? PALETTE.ringNext : 'rgba(255, 201, 60, 0.42)';
  ctx.lineWidth = lineW;
  trace();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = Math.max(1, lineW * 0.34);
  trace();
  ctx.stroke();
  // Sparkle markers around the next ring + its number.
  if (isNext) {
    ctx.fillStyle = '#fff7d6';
    for (let k = 0; k < 8; k++) {
      const p = points[Math.floor((k / 8) * 36 + time * 3) % 36];
      const r = clamp(lineW * 0.55, 2, 9);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const labelSize = clamp(sizeAtDepth(camera, 17, centre.f), 13, 54);
    ctx.font = `900 ${labelSize}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = labelSize * 0.18;
    ctx.strokeStyle = 'rgba(90, 52, 0, 0.85)';
    ctx.strokeText(String(ring.index + 1), centre.x, centre.y - sizeAtDepth(camera, ring.radius + 14, centre.f));
    ctx.fillStyle = '#ffe27a';
    ctx.fillText(String(ring.index + 1), centre.x, centre.y - sizeAtDepth(camera, ring.radius + 14, centre.f));
  }
}

function drawParcel(ctx, camera, parcel) {
  const s = projectWorld(camera, parcel.x, parcel.z, parcel.alt);
  if (!s) return;
  const w = clamp(sizeAtDepth(camera, 4.5, s.f), 3, 30);
  ctx.fillStyle = '#c98d4b';
  ctx.fillRect(s.x - w / 2, s.y - w / 2, w, w * 0.78);
  ctx.strokeStyle = '#7a4a30';
  ctx.lineWidth = Math.max(1, w * 0.09);
  ctx.strokeRect(s.x - w / 2, s.y - w / 2, w, w * 0.78);
  ctx.beginPath();
  ctx.moveTo(s.x, s.y - w / 2);
  ctx.lineTo(s.x, s.y + w * 0.28);
  ctx.stroke();
  // Little parachute so the drop reads from the cockpit.
  ctx.fillStyle = 'rgba(232, 87, 42, 0.92)';
  ctx.beginPath();
  ctx.arc(s.x, s.y - w * 0.72, w * 0.72, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
}

/** Soft contact shadow so altitude over ground/sea is readable. */
export function drawPlaneShadow(ctx, camera, plane, groundAlt) {
  const s = projectWorld(camera, plane.x, plane.z, groundAlt + 1);
  if (!s) return;
  const heightAbove = Math.max(0, plane.alt - groundAlt);
  const w = sizeAtDepth(camera, 17, s.f) * (1 + heightAbove / 900);
  const alpha = clamp(0.42 - heightAbove / 1400, 0.05, 0.42);
  ctx.fillStyle = `rgba(8, 30, 40, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(s.x, s.y, w, w * 0.24, deg2rad(-plane.bank * 0.4), 0, Math.PI * 2);
  ctx.fill();
}
