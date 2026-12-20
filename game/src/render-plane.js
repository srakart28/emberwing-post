// The Emberwing mail plane, drawn large in chase view: cream-and-ember
// high-wing monoplane with a blurred prop, lit nav lights, mail sacks in
// the rear window and gear that visibly comes down for landing.
// Cockpit view swaps in a dashboard, nose and wing roots instead.

import { PALETTE, clamp, deg2rad } from './config.js';

/**
 * Draw the aircraft. In chase view it sits centre-low, banked with the
 * flight model; pitch shifts it slightly against the horizon.
 */
export function drawPlane(ctx, camera, plane, time, cockpitView) {
  if (cockpitView) {
    drawCockpitFrame(ctx, camera, plane, time);
    return;
  }
  const { width, height } = camera;
  const cx = width / 2;
  const cy = height * 0.655 - plane.pitch * height * 0.0016;
  const span = width * 0.54;              // wingspan on screen
  const bodyLen = height * 0.34;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(deg2rad(plane.bank * 0.82));

  // Propeller blur disc ahead of the nose.
  const propY = -bodyLen * 0.52;
  const propR = span * 0.115;
  const blur = ctx.createRadialGradient(0, propY, propR * 0.1, 0, propY, propR);
  blur.addColorStop(0, 'rgba(40, 44, 52, 0.02)');
  blur.addColorStop(0.8, 'rgba(40, 44, 52, 0.07)');
  blur.addColorStop(0.97, 'rgba(40, 44, 52, 0.13)');
  blur.addColorStop(1, 'rgba(40, 44, 52, 0)');
  ctx.fillStyle = blur;
  ctx.beginPath();
  ctx.ellipse(0, propY, propR, propR * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  // Two ghost blades sweeping inside the disc.
  ctx.strokeStyle = 'rgba(30, 32, 38, 0.34)';
  ctx.lineWidth = span * 0.012;
  for (let i = 0; i < 2; i++) {
    const a = plane.propAngle + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * propR * 0.16, propY + Math.sin(a) * propR * 0.15);
    ctx.lineTo(Math.cos(a) * propR * 0.95, propY + Math.sin(a) * propR * 0.9);
    ctx.stroke();
  }

  // Main wing (behind fuselage top), slight dihedral, ember tips.
  const wingY = -bodyLen * 0.16;
  const wingChord = bodyLen * 0.30;
  for (const side of [-1, 1]) {
    const tipX = side * span / 2;
    const tipY = wingY - span * 0.028;
    const grad = ctx.createLinearGradient(0, wingY, tipX, tipY);
    grad.addColorStop(0, PALETTE.planeCream);
    grad.addColorStop(0.78, '#f3ddba');
    grad.addColorStop(1, PALETTE.planeBody);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * span * 0.045, wingY - wingChord * 0.42);
    ctx.lineTo(tipX, tipY - wingChord * 0.30);
    ctx.quadraticCurveTo(tipX + side * span * 0.012, tipY, tipX, tipY + wingChord * 0.34);
    ctx.lineTo(side * span * 0.045, wingY + wingChord * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(23, 63, 95, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Aileron hinge line + registration letters on the wing.
    ctx.strokeStyle = 'rgba(23, 63, 95, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(side * span * 0.2, wingY + wingChord * 0.30);
    ctx.lineTo(side * span * 0.46, tipY + wingChord * 0.22);
    ctx.stroke();
    // Wing strut down to the fuselage.
    ctx.strokeStyle = PALETTE.planeTrim;
    ctx.lineWidth = span * 0.009;
    ctx.beginPath();
    ctx.moveTo(side * span * 0.30, wingY + wingChord * 0.34);
    ctx.lineTo(side * span * 0.055, bodyLen * 0.16);
    ctx.stroke();
    // Nav light: red port, green starboard, blinking strobe.
    const blink = (time * 1.4 + (side > 0 ? 0.5 : 0)) % 1 < 0.12;
    ctx.fillStyle = side < 0 ? '#ff4b3e' : '#37e08b';
    ctx.beginPath();
    ctx.arc(tipX, tipY, span * 0.011, 0, Math.PI * 2);
    ctx.fill();
    if (blink) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(tipX, tipY, span * 0.02, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.save();
  ctx.font = `900 ${span * 0.032}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(23, 63, 95, 0.8)';
  ctx.fillText('EMBERWING', -span * 0.27, wingY + wingChord * 0.12);
  ctx.fillText('POST', span * 0.27, wingY + wingChord * 0.12);
  ctx.restore();

  // Fuselage: tapered body from tail (near camera) to cowling.
  const tailW = span * 0.085;
  const noseW = span * 0.052;
  const bodyGrad = ctx.createLinearGradient(-tailW, 0, tailW, 0);
  bodyGrad.addColorStop(0, '#d9c9a8');
  bodyGrad.addColorStop(0.32, PALETTE.planeCream);
  bodyGrad.addColorStop(0.55, '#fff8ea');
  bodyGrad.addColorStop(1, '#c9b48d');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-tailW, bodyLen * 0.46);
  ctx.quadraticCurveTo(-tailW * 1.06, -bodyLen * 0.05, -noseW, -bodyLen * 0.44);
  ctx.quadraticCurveTo(0, -bodyLen * 0.55, noseW, -bodyLen * 0.44);
  ctx.quadraticCurveTo(tailW * 1.06, -bodyLen * 0.05, tailW, bodyLen * 0.46);
  ctx.quadraticCurveTo(0, bodyLen * 0.56, -tailW, bodyLen * 0.46);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(23, 63, 95, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Ember cheatline sweeping along the body.
  ctx.fillStyle = PALETTE.planeBody;
  ctx.beginPath();
  ctx.moveTo(-tailW * 0.98, bodyLen * 0.30);
  ctx.quadraticCurveTo(-tailW * 0.9, -bodyLen * 0.1, -noseW * 0.96, -bodyLen * 0.40);
  ctx.lineTo(-noseW * 0.4, -bodyLen * 0.40);
  ctx.quadraticCurveTo(-tailW * 0.45, -bodyLen * 0.05, -tailW * 0.4, bodyLen * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(tailW * 0.98, bodyLen * 0.30);
  ctx.quadraticCurveTo(tailW * 0.9, -bodyLen * 0.1, noseW * 0.96, -bodyLen * 0.40);
  ctx.lineTo(noseW * 0.4, -bodyLen * 0.40);
  ctx.quadraticCurveTo(tailW * 0.45, -bodyLen * 0.05, tailW * 0.4, bodyLen * 0.34);
  ctx.closePath();
  ctx.fill();

  // Canopy glass with sky reflection and a pilot silhouette.
  const canopyY = -bodyLen * 0.20;
  const canopyW = span * 0.041;
  const canopyH = bodyLen * 0.24;
  const glass = ctx.createLinearGradient(-canopyW, canopyY, canopyW, canopyY + canopyH);
  glass.addColorStop(0, '#bfe3f2');
  glass.addColorStop(0.45, '#4d84a8');
  glass.addColorStop(1, '#173f5f');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, canopyY + canopyH * 0.32, canopyW, canopyH * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.planeTrim;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-canopyW * 0.38, canopyY + canopyH * 0.12, canopyW * 0.3, canopyH * 0.2, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // Pilot head + headset.
  ctx.fillStyle = '#2c3540';
  ctx.beginPath();
  ctx.arc(0, canopyY + canopyH * 0.42, canopyW * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffc93c';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, canopyY + canopyH * 0.42, canopyW * 0.4, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();

  // Rear window with mail sacks stacked behind the pilot.
  ctx.fillStyle = '#8a5a34';
  ctx.beginPath();
  ctx.ellipse(0, bodyLen * 0.20, tailW * 0.62, bodyLen * 0.085, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c98d4b';
  ctx.beginPath();
  ctx.ellipse(-tailW * 0.26, bodyLen * 0.19, tailW * 0.3, bodyLen * 0.055, 0.3, 0, Math.PI * 2);
  ctx.ellipse(tailW * 0.28, bodyLen * 0.22, tailW * 0.28, bodyLen * 0.05, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Tailplane + fin with the post horn roundel.
  const tailY = bodyLen * 0.44;
  for (const side of [-1, 1]) {
    ctx.fillStyle = PALETTE.planeCream;
    ctx.beginPath();
    ctx.moveTo(side * tailW * 0.5, tailY - bodyLen * 0.05);
    ctx.lineTo(side * span * 0.17, tailY - bodyLen * 0.015);
    ctx.lineTo(side * span * 0.17, tailY + bodyLen * 0.055);
    ctx.lineTo(side * tailW * 0.5, tailY + bodyLen * 0.075);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(23, 63, 95, 0.5)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = PALETTE.planeBody;
    ctx.fillRect(side > 0 ? span * 0.145 : -span * 0.17, tailY - bodyLen * 0.015, span * 0.025, bodyLen * 0.07);
  }
  ctx.fillStyle = PALETTE.planeBody;
  ctx.beginPath();
  ctx.moveTo(-span * 0.012, tailY + bodyLen * 0.06);
  ctx.quadraticCurveTo(-span * 0.016, tailY - bodyLen * 0.24, span * 0.004, tailY - bodyLen * 0.27);
  ctx.quadraticCurveTo(span * 0.03, tailY - bodyLen * 0.16, span * 0.026, tailY + bodyLen * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff2dc';
  ctx.beginPath();
  ctx.arc(span * 0.006, tailY - bodyLen * 0.13, span * 0.016, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.planeTrim;
  ctx.font = `900 ${span * 0.02}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✉', span * 0.006, tailY - bodyLen * 0.128);

  // Landing gear: legs, spats and wheels when down; tucked bumps when up.
  if (plane.gearDown) {
    for (const side of [-1, 1]) {
      const legTopX = side * span * 0.075;
      const wheelX = side * span * 0.115;
      const wheelY = bodyLen * 0.34;
      ctx.strokeStyle = '#3c4148';
      ctx.lineWidth = span * 0.011;
      ctx.beginPath();
      ctx.moveTo(legTopX, bodyLen * 0.12);
      ctx.lineTo(wheelX, wheelY);
      ctx.stroke();
      ctx.fillStyle = PALETTE.planeBody;
      ctx.beginPath();
      ctx.ellipse(wheelX, wheelY - bodyLen * 0.015, span * 0.02, bodyLen * 0.075, side * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22262c';
      ctx.beginPath();
      ctx.ellipse(wheelX, wheelY + bodyLen * 0.045, span * 0.017, bodyLen * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d8d2c2';
      ctx.beginPath();
      ctx.arc(wheelX, wheelY + bodyLen * 0.045, span * 0.007, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tail wheel.
    ctx.fillStyle = '#22262c';
    ctx.beginPath();
    ctx.arc(0, tailY + bodyLen * 0.1, span * 0.011, 0, Math.PI * 2);
    ctx.fill();
  }

  // Exhaust shimmer + damage smoke when the airframe is hurt.
  if (plane.damage > 35 && !plane.onGround) {
    for (let i = 0; i < 6; i++) {
      const t = ((time * 1.6 + i / 6) % 1);
      ctx.fillStyle = `rgba(60, 58, 58, ${0.34 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(Math.sin(time * 3 + i) * span * 0.02, bodyLen * (0.1 + t * 0.5),
        span * (0.016 + t * 0.05), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Cockpit frame: glareshield, nose, wing roots and the prop disc. */
function drawCockpitFrame(ctx, camera, plane, time) {
  const { width, height } = camera;
  const cx = width / 2;
  // Wing roots sweeping in from the lower corners.
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(cx, height, cx + side * width * 0.5, height * 0.72);
    grad.addColorStop(0, '#e8d3ae');
    grad.addColorStop(1, PALETTE.planeBody);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx + side * width * 0.06, height * 0.86);
    ctx.lineTo(cx + side * width * 0.52, height * 0.70);
    ctx.lineTo(cx + side * width * 0.52, height * 0.84);
    ctx.lineTo(cx + side * width * 0.10, height);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(23, 63, 95, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Nose cowling ahead, prop disc beyond it.
  const noseY = height * 0.80;
  const propR = height * 0.21;
  const blur = ctx.createRadialGradient(cx, noseY - height * 0.10, propR * 0.1, cx, noseY - height * 0.10, propR);
  blur.addColorStop(0, 'rgba(40,44,52,0.04)');
  blur.addColorStop(0.9, 'rgba(40,44,52,0.20)');
  blur.addColorStop(1, 'rgba(40,44,52,0)');
  ctx.fillStyle = blur;
  ctx.beginPath();
  ctx.arc(cx, noseY - height * 0.10, propR, 0, Math.PI * 2);
  ctx.fill();
  const cowling = ctx.createLinearGradient(cx - width * 0.09, 0, cx + width * 0.09, 0);
  cowling.addColorStop(0, '#c94a22');
  cowling.addColorStop(0.5, PALETTE.planeBody);
  cowling.addColorStop(1, '#a83c1c');
  ctx.fillStyle = cowling;
  ctx.beginPath();
  ctx.moveTo(cx - width * 0.085, height);
  ctx.quadraticCurveTo(cx - width * 0.055, noseY, cx, noseY - height * 0.035);
  ctx.quadraticCurveTo(cx + width * 0.055, noseY, cx + width * 0.085, height);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,242,220,0.85)';
  ctx.font = `900 ${height * 0.026}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EMBERWING POST', cx, height * 0.93);
  // Windscreen posts.
  ctx.strokeStyle = 'rgba(23, 45, 60, 0.85)';
  ctx.lineWidth = width * 0.007;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * width * 0.30, height);
    ctx.lineTo(cx + side * width * 0.24, height * 0.42);
    ctx.stroke();
  }
  // Dashboard mass across the bottom; gauges are drawn by the HUD layer.
  const dash = ctx.createLinearGradient(0, height * 0.86, 0, height);
  dash.addColorStop(0, '#24313d');
  dash.addColorStop(1, '#141d26');
  ctx.fillStyle = dash;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, height * 0.92);
  ctx.quadraticCurveTo(cx, height * 0.845, width, height * 0.92);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 201, 60, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  void time;
  void clamp;
}
