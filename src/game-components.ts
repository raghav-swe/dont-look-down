import { createComponent, Types } from '@iwsdk/core';

/** A CCTV monitor on the desk. Poke target. */
export const Monitor = createComponent('Monitor', {
  camIndex: { type: Types.Int8, default: 1, min: 1, max: 6 },
  on: { type: Types.Boolean, default: false },
});

/** The hand-crank on the desk. */
export const Crank = createComponent('Crank', {
  angle: { type: Types.Float32, default: 0 },
});

/** The security door slab. */
export const SecurityDoor = createComponent('SecurityDoor', {
  closed: { type: Types.Boolean, default: false },
});

/** Desk lever that operates the door. */
export const DoorLever = createComponent('DoorLever', {});
