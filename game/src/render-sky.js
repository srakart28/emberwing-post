// Sky, sun, sea and clouds — the backdrop every screenshot is judged on.
// Late-afternoon light: warm horizon, blue zenith, glitter path on the sea.

import { PALETTE, clamp, deg2rad } from './config.js';
import { projectWorld, sizeAtDepth } from './camera.js';

export function drawSky(ctx, camera, time) {
  const { width, height, horizonY } = camera;
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.55, PALETTE.skyMid);
  sky.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Sun sits north-west, so the morning route flies toward the light.
  const sunBearing = 315;
  const rel = ((sunBearing - camera.heading + 540) % 360) - 180;
  if (Math.abs(rel) < 80) {
    const sx = camera.cx + Math.tan(deg2rad(rel)) * camera.focal;
    const sy = horizonY - height * 0.34;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, height * 0.42);
    glow.addColorStop(0, 'rgba(255, 243, 196, 0.95)');
    glow.addColorStop(0.18, 'rgba(255, 220, 150, 0.45)');
    glow.addColorStop(1, 'rgba(255, 220, 150, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.beginPath();
    ctx.arc(sx, sy, height * 0.045, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.sun;
    ctx.fill();
  }
}

export function drawSea(ctx, camera, time) {
  const { width, height, horizonY } = camera;
  const top = clamp(horizonY, 0, height);
  const sea = ctx.createLinearGradient(0, top, 0, height);
  sea.addColorStop(0, PALETTE.seaLight);
  sea.addColorStop(0.25, PALETTE.seaDeep);
  sea.addColorStop(1, '#0d4a63');
  ctx.fillStyle = sea;
  ctx.fillRect(-width * 0.35, top - 2, width * 1.7, height - top + height * 0.35);

  // Sun glitter: short bright dashes scattered on the water, denser and
  // longer toward the bottom of the frame (nearer the camera).
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, width, height - top);
  ctx.clip();
  for (let i = 0; i < 90; i++) {
    const seed = i * 37.7;
    const yRatio = ((seed % 1) + (i % 9) / 9) % 1;
    const y = top + yRatio * yRatio * (height - top);
    const spread = 0.12 + yRatio * 0.5;
    const x = camera.cx + Math.sin(seed * 12.3 + time * 0.35) * width * spread
      + Math.sin(seed * 3.1) * width * 0.3;
    const len = 6 + yRatio * 46;
    ctx.strokeStyle = `rgba(255, 240, 200, ${0.1 + yRatio * 0.34})`;
    ctx.lineWidth = 1 + yRatio * 2.2;
    ctx.beginPath();
    ctx.moveTo(x - len / 2, y);
    ctx.lineTo(x + len / 2, y);
    ctx.stroke();
  }
  // Gentle swell lines sweeping toward the viewer.
  ctx.strokeStyle = 'rgba(191, 232, 236, 0.16)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const t = ((time * 0.05 + i / 7) % 1);
    const y = top + t * t * (height - top);
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= width; x += 64) {
      ctx.lineTo(x, y + Math.sin(x * 0.012 + i * 2 + time) * 3);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Puffy billboard clouds, drawn far-to-near with soft shading. */
export function drawClouds(ctx, camera, world, time) {
  const sorted = world.clouds
    .map((cloud) => ({ cloud, dist: Math.hypot(cloud.x - camera.x, cloud.z - camera.z) }))
    .sort((a, b) => b.dist - a.dist);
  for (const { cloud, dist } of sorted) {
    const driftX = cloud.x + ((time * 6) % 800);
    const s = projectWorld(camera, driftX, cloud.z, cloud.alt);
    if (!s || s.f > 8500) continue;
    const w = sizeAtDepth(camera, cloud.scale, s.f);
    if (w < 8) continue;
    const fade = clamp(1.15 - dist / 8000, 0.25, 0.95);
    for (let i = 0; i < cloud.puffs; i++) {
      const px = s.x + Math.sin(cloud.seed + i * 2.4) * w * 0.34;
      const py = s.y + Math.cos(cloud.seed * 2 + i * 1.7) * w * 0.07;
      const pr = w * (0.2 + 0.09 * Math.sin(cloud.seed + i));
      const puff = ctx.createRadialGradient(px, py - pr * 0.3, pr * 0.1, px, py, pr);
      puff.addColorStop(0, `rgba(255, 252, 246, ${fade})`);
      puff.addColorStop(0.75, `rgba(244, 238, 228, ${fade * 0.75})`);
      puff.addColorStop(1, 'rgba(244, 238, 228, 0)');
      ctx.fillStyle = puff;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Warm underside where the low sun catches the cloud base.
    ctx.fillStyle = `rgba(246, 201, 150, ${fade * 0.35})`;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + w * 0.1, w * 0.42, w * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Distant bird specks wheeling over the harbour — cheap life. */
export function drawBirds(ctx, camera, time) {
  ctx.strokeStyle = 'rgba(23, 45, 60, 0.75)';
  ctx.lineWidth = 1.8;
  for (let flock = 0; flock < 2; flock++) {
    const baseX = camera.cx + (flock === 0 ? -0.3 : 0.34) * camera.width
      + Math.sin(time * 0.11 + flock * 3) * 40;
    const baseY = camera.horizonY - camera.height * (0.16 + flock * 0.07);
    for (let i = 0; i < 5; i++) {
      const x = baseX + (i % 3) * 26 - 26 + Math.sin(time + i) * 4;
      const y = baseY + Math.floor(i / 3) * 16 + Math.cos(time * 1.3 + i * 2) * 3;
      const flap = Math.sin(time * 7 + i * 1.9) * 4;
      ctx.beginPath();
      ctx.moveTo(x - 7, y + flap);
      ctx.quadraticCurveTo(x, y - 3, x + 7, y + flap);
      ctx.stroke();
    }
  }
}
