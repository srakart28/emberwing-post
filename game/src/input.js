// Keyboard + mouse input. Keys are tracked as a held set; one-shot
// actions (gear, drop, pause...) are queued as events the main loop drains.
// Mouse steering: hold and drag — offset from the drag start banks and
// pitches the plane, like pulling a yoke.

import { clamp } from './config.js';

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    events: [],
    mouseSteer: { active: false, bank: 0, pitch: 0 },
    anyInteraction: false,
  };

  const oneShot = {
    Space: 'drop',
    KeyG: 'gear',
    KeyC: 'view',
    KeyP: 'pause',
    KeyM: 'mute',
    KeyR: 'restart',
    Enter: 'confirm',
    Digit1: 'sortie1',
    Digit2: 'sortie2',
    Digit3: 'sortie3',
    Escape: 'pause',
  };

  window.addEventListener('keydown', (event) => {
    input.anyInteraction = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat && oneShot[event.code]) input.events.push(oneShot[event.code]);
    input.keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => input.keys.delete(event.code));
  window.addEventListener('blur', () => input.keys.clear());

  let dragStart = null;
  canvas.addEventListener('pointerdown', (event) => {
    input.anyInteraction = true;
    dragStart = { x: event.clientX, y: event.clientY };
    input.mouseSteer.active = true;
    input.events.push('click');
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragStart) return;
    const dx = event.clientX - dragStart.x;
    const dy = event.clientY - dragStart.y;
    input.mouseSteer.bank = clamp(dx / 190, -1, 1);
    input.mouseSteer.pitch = clamp(-dy / 170, -1, 1);
  });
  const endDrag = () => {
    dragStart = null;
    input.mouseSteer.active = false;
    input.mouseSteer.bank = 0;
    input.mouseSteer.pitch = 0;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  return input;
}

/** Translate held keys / mouse drag into flight controls for one frame. */
export function readControls(input) {
  const keys = input.keys;
  let throttleDelta = 0;
  if (keys.has('KeyW') || keys.has('ShiftLeft')) throttleDelta += 1;
  if (keys.has('KeyS') || keys.has('ControlLeft')) throttleDelta -= 1;

  let bankInput = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) bankInput -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) bankInput += 1;

  let pitchInput = 0;
  // ArrowUp pushes the nose down (stick forward), ArrowDown pulls up.
  if (keys.has('ArrowDown')) pitchInput += 1;
  if (keys.has('ArrowUp')) pitchInput -= 1;

  if (input.mouseSteer.active) {
    if (Math.abs(input.mouseSteer.bank) > Math.abs(bankInput)) {
      bankInput = input.mouseSteer.bank;
    }
    if (Math.abs(input.mouseSteer.pitch) > Math.abs(pitchInput)) {
      pitchInput = input.mouseSteer.pitch;
    }
  }
  return { throttleDelta, bankInput, pitchInput };
}

/** Drain queued one-shot events. */
export function drainEvents(input) {
  const events = input.events;
  input.events = [];
  return events;
}
