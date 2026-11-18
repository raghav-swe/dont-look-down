import { createComponent, Types } from '@iwsdk/core';

/** A CCTV monitor on the desk. Poke target. */
export const Monitor = createComponent('Monitor', {
  camIndex: { type: Types.Int8, default: 1, min: 1, max: 6 },
  on: { type: Types.Boolean, default: false },
  onTime: { type: Types.Float32, default: 0 }, // seconds the feed has been on (drives the 5 s timeline, step 4)
  dead: { type: Types.Boolean, default: false }, // camera destroyed: permanent static
});

/** The hand-crank on the desk. */
export const Crank = createComponent('Crank', {
  angle: { type: Types.Float32, default: 0 }, // handle angle (rad) about the crank axis
  speed: { type: Types.Float32, default: 0 }, // measured speed, revolutions per second
});

/** The grabbable crank handle (child of the Crank entity). */
export const CrankHandle = createComponent('CrankHandle', {});

/** Singleton game state, inspectable from the CLI (`ecs find --components Game`). */
export const Game = createComponent('Game', {
  battery: { type: Types.Float32, default: 100 },
  doorClosed: { type: Types.Boolean, default: false },
  doorCooldown: { type: Types.Float32, default: 0 },
  crankHeld: { type: Types.Boolean, default: false },
  crankOverSpeed: { type: Types.Boolean, default: false },
  advanceRequests: { type: Types.Int32, default: 0 }, // loud-crank global advances waiting for the AI (step 4)
});

/** The security door slab. */
export const SecurityDoor = createComponent('SecurityDoor', {
  closed: { type: Types.Boolean, default: false },
  openAmount: { type: Types.Float32, default: 1 }, // 0 = closed, 1 = fully open (animated)
});

/** Desk lever that operates the door. */
export const DoorLever = createComponent('DoorLever', {});
