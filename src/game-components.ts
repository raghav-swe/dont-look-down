import { createComponent, Types } from '@iwsdk/core';

/** A CCTV monitor on the desk. Poke target. */
export const Monitor = createComponent('Monitor', {
  camIndex: { type: Types.Int8, default: 1, min: 1, max: 6 },
  on: { type: Types.Boolean, default: false },
  onTime: { type: Types.Float32, default: 0 }, // seconds the feed has been on (drives the 5 s timeline, step 4)
  dead: { type: Types.Boolean, default: false }, // camera destroyed: permanent static
  seq: { type: Types.Float32, default: -1 }, // 5 s zombie timeline clock (-1 = not running)
  distract: { type: Types.Float32, default: 0 }, // seconds of distraction flicker left on this feed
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
  advanceRequests: { type: Types.Int32, default: 0 }, // loud-crank global advances waiting for the AI
  phase: { type: Types.Int8, default: 0 }, // 0 menu, 1 playing, 2 won, 3 lost
  shiftTime: { type: Types.Float32, default: 0 }, // seconds into the shift
  level: { type: Types.Int8, default: 1 },
  loseRoom: { type: Types.Int8, default: -1 }, // room index the killer came from
  distractCooldown: { type: Types.Float32, default: 0 }, // console-wide distraction cooldown (s)
});

/** A zombie (pure simulation: no mesh; seen only through the CCTV clips). */
export const Zombie = createComponent('Zombie', {
  room: { type: Types.Int8, default: -1 }, // index into rooms.json order, -1 = not spawned
  timer: { type: Types.Float32, default: 0 }, // time to next movement opportunity
  frozen: { type: Types.Float32, default: 0 }, // distraction freeze (P1)
  spawnAt: { type: Types.Float32, default: 0 },
  lure: { type: Types.Int8, default: -1 }, // distraction: room to walk into on the next movement tick
});

/** A pokeable UI button; `action` is interpreted by UISystem. */
export const UiButton = createComponent('UiButton', {
  action: { type: Types.Int8, default: 0 },
});

/** The security door slab. */
export const SecurityDoor = createComponent('SecurityDoor', {
  closed: { type: Types.Boolean, default: false },
  openAmount: { type: Types.Float32, default: 1 }, // 0 = closed, 1 = fully open (animated)
});

/** Desk lever that operates the door. */
export const DoorLever = createComponent('DoorLever', {});

/** A distraction button on the desk console; `room` is the room index (0..5). */
export const DistractButton = createComponent('DistractButton', {
  room: { type: Types.Int8, default: 0 },
});
