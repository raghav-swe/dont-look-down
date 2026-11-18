// Every tunable number lives here (CONTEXT.md section 0.2).
export const GameConfig = {
  shiftSeconds: 300,
  room: {}, // geometry now comes from `panorama` below
  desk: {
    size: [1.5, 0.05, 0.6] as const,
    topY: 0.72,
    position: [0, 0.72, -0.55] as const,
  },
  monitors: {
    cols: 3,
    rows: 2,
    size: [1.536, 0.864] as const,
    gap: 0.08, // space between monitors (m)
    // Grid is centred on the front wall horizontally and vertically, flush on it.
    centerYOffset: 0.05, // calibration so it looks centred against the photographed wall
  },
  game: {
    zombies: 3, // Level 1
    roomCapacity: 1, // max zombies per room (clips show a single zombie)
    spawnRoom: 'patient_ward',
    spawnTimes: [0, 20, 40] as const, // seconds into the shift each zombie is released (waits for a free spawn room)
    tickSeconds: 8, // each zombie's movement opportunity interval
    randomMoveChance: 0.5, // else one step toward the Security Room
  },
  timeline: { alert: 2, haywire: 3, destroy: 5, revisitStart: 1 }, // seconds, per monitor with a zombie present
  scare: {
    seconds: 1.6, // fallback scare length (borrowed zombie clip)
    clipStart: 3.7,
    panelDelay: 2.2,
    // Optional custom jump-scare clip (zombie leaps at the player). If this
    // file exists it plays on a loss; otherwise the fallback above is used.
    clip: 'assets/scare/zombie_jump.mp4',
    maxSeconds: 6,
  },
  distraction: {
    cooldownSec: 60, // whole console: after any room's button, all rooms wait this long
    batteryCost: 4,
    flickerSeconds: 6, // the room's feed flickers (brightness/contrast) this long
    freezeSeconds: 15, // zombies already in that room stay put this long
    console: {
      position: [-0.34, 0.745, -0.62] as const,
      size: [0.5, 0.3] as const,
      tiltDeg: 38,
    },
  },
  map: {
    // Facility map board on a pole at the desk's front-left corner.
    position: [-0.78, 0.745, -0.38] as const,
    poleHeight: 0.42,
    size: [0.52, 0.42] as const,
    tiltDeg: 18,
    yawDeg: 28,
  },
  battery: {
    start: 100,
    idlePerSec: 0.1,
    perMonitorPerSec: 0.08,
    doorClosedPerSec: 0.12,
    doorOperationCost: 2,
    drainMultiplier: 1.0, // Level 3 = 2.0
  },
  crankRules: {
    chargePerSec: 3.0, // battery %/s at the safe speed
    safeRevPerSec: 1.2, // above this: grinding + global zombie advance
    minRevPerSec: 0.15, // ignore slower jitter
    lookDownPitchDeg: -35, // head must pitch below this to grip
    advanceIntervalSec: 3, // one global advance per N s of continuous over-speed
    speedSmoothing: 0.25, // 0..1 low-pass on measured speed
  },
  doorRules: {
    cooldownSec: 0, // no cooldown: hold it shut and drain the battery if you dare
    animSec: 0.6,
    openScaleY: 0.02, // shutter rolled up
  },
  crank: {
    // Mounted on the desk's front edge, axis pointing at the player (+z).
    position: [0.45, 0.83, -0.25] as const,
    shaftLength: 0.1,
    armLength: 0.12,
  },
  // Door slab is sized/placed from panorama.door (see doorwayRect in roomBox.ts).
  door: {
    thickness: 0.08,
    frameBar: 0.06,
  },
  // The panorama is projected onto a real box room. Distances are in units of
  // `scale` metres, measured from the camera that took the photo.
  panorama: {
    scale: 3.5, // bigger = bigger room (and bigger door)
    uFront: 0.0111, // panorama u of the direction that points at the front wall
    frontDist: 0.622, // capture point -> front wall (monitor wall)
    backDist: 1.0,
    leftDist: 0.7626, // door wall
    rightDist: 0.7038, // window wall
    camHeight: 0.332, // capture-point height above the floor
    height: 0.754, // floor to ceiling
    // Photographed doorway (panorama u/v) on the left wall.
    door: { u: [0.7145, 0.8345] as const, v: [0.38, 0.636] as const },
  },
  lcd: {
    size: [0.26, 0.1] as const,
    position: [0, 0.745, -0.45] as const, // on the desk, centre
    tiltDeg: 40,
    messageSeconds: 1.6, // how long "MAX FEEDS" shows
  },
  shader: {
    grain: 0.05,
    scanlines: 0.07,
    vignette: 0.35,
    chroma: 0.0012,
    flicker: 0.015,
    powerSeconds: 0.45, // CRT power-on time
  },
  ui: {
    panel: { size: [1.0, 0.532] as const, position: [0, 1.16, -0.72] as const, tiltDeg: 20 },
    clock: { size: [0.16, 0.06] as const, position: [0.3, 0.745, -0.62] as const, tiltDeg: 35 },
  },
  floorMat: { radius: 0.9, position: [0, 0.003, -0.2] as const },
  lever: {
    position: [-0.5, 0.78, -0.4] as const,
  },
  colors: {
    background: 0x050607,
    wall: 0x2b2e31,
    floor: 0x0c0d0f,
    desk: 0x3a3d40,
    monitorFrame: 0x15171a,
    monitorOff: 0x0a0b0c,
    metal: 0x555a60,
    crank: 0xb8860b,
    door: 0x4a5058,
    lever: 0xaa2222,
  },
} as const;
