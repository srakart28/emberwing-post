// Chase camera and perspective projection. The world is drawn with a
// simple pinhole model: rotate each point into camera space (forward /
// right / up), clip against the near plane, then divide by depth.
// Bank rolls the whole world layer; pitch slides the horizon.

import { VIEW, deg2rad, clamp } from './config.js';
import { headingVectors } from './world.js';

export function createCamera(width, height) {
  return {
    width, height,
    cx: width / 2,
    cy: height * VIEW.horizonRatio,
    focal: height * VIEW.focalScale,
    x: 0, z: 0, alt: 0,
    heading: 0, pitch: 0, bank: 0,
    forward: { x: 0, z: -1 },
    right: { x: 1, z: 0 },
    horizonY: height * VIEW.horizonRatio,
  };
}

/** Park the camera behind and above the aircraft, looking along its nose. */
export function updateCamera(camera, plane, cockpitView) {
  const { forward, right } = headingVectors(plane.heading);
  camera.forward = forward;
  camera.right = right;
  camera.heading = plane.heading;
  camera.pitch = plane.pitch;
  camera.bank = plane.bank;
  const back = cockpitView ? -6 : VIEW.cameraBack;
  const up = cockpitView ? 4.5 : VIEW.cameraUp;
  camera.x = plane.x - forward.x * back;
  camera.z = plane.z - forward.z * back;
  camera.alt = Math.max(plane.alt + up, 14);
  // Pitching up pushes the horizon down the screen, and vice versa.
  camera.horizonY = camera.cy + Math.tan(deg2rad(plane.pitch)) * camera.focal * 0.72;
}

/** World point -> camera space {f: forward, r: right, u: up}. */
export function toCamera(camera, x, z, alt) {
  const dx = x - camera.x;
  const dz = z - camera.z;
  return {
    f: dx * camera.forward.x + dz * camera.forward.z,
    r: dx * camera.right.x + dz * camera.right.z,
    u: alt - camera.alt,
  };
}

/** Camera-space point -> screen pixels. Caller ensures f > near plane. */
export function project(camera, cam) {
  const scale = camera.focal / cam.f;
  return {
    x: camera.cx + cam.r * scale,
    y: camera.horizonY - cam.u * scale,
    scale,
    f: cam.f,
  };
}

/** Convenience: world point straight to screen, or null if behind us. */
export function projectWorld(camera, x, z, alt) {
  const cam = toCamera(camera, x, z, alt);
  if (cam.f < VIEW.nearPlane) return null;
  return project(camera, cam);
}

/**
 * Clip a polygon (array of camera-space points) against the near plane
 * with Sutherland–Hodgman, so islands and runways slide past the camera
 * instead of popping out when a corner goes behind us.
 */
export function clipNearPlane(points) {
  const near = VIEW.nearPlane;
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const aIn = a.f >= near;
    const bIn = b.f >= near;
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      const t = (near - a.f) / (b.f - a.f);
      out.push({
        f: near,
        r: a.r + (b.r - a.r) * t,
        u: a.u + (b.u - a.u) * t,
      });
    }
  }
  return out;
}

/** Draw a filled world-space ground polygon (flat, at one altitude). */
export function fillGroundPolygon(ctx, camera, outline, alt, colour) {
  const camPoints = outline.map((p) => toCamera(camera, p.x, p.z, alt));
  const clipped = clipNearPlane(camPoints);
  if (clipped.length < 3) return false;
  ctx.beginPath();
  clipped.forEach((cam, i) => {
    const s = project(camera, cam);
    if (i === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
  return true;
}

/** Screen-space size of a world length at a given depth, clamped sane. */
export function sizeAtDepth(camera, metres, depth) {
  return clamp((metres * camera.focal) / Math.max(depth, 1), 0, camera.height * 2);
}

/** Apply the bank roll to the world layer; call ctx.restore() after. */
export function beginWorldLayer(ctx, camera) {
  ctx.save();
  ctx.translate(camera.cx, camera.horizonY);
  ctx.rotate(deg2rad(-camera.bank * 0.55));
  ctx.translate(-camera.cx, -camera.horizonY);
}

export function endWorldLayer(ctx) {
  ctx.restore();
}
