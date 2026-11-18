// Every tunable number lives here (CONTEXT.md section 0.2).
export const GameConfig = {
  shiftSeconds: 300,
  room: {
    width: 3.2, // x
    depth: 3.2, // z
    height: 2.6,
    centerZ: -0.4,
    domeRadius: 3.2, // panorama dome radius: bigger = bigger room
    photoHeight: 1.6, // height the panorama was shot from (floor magnification)
  },
  desk: {
    size: [1.5, 0.05, 0.6] as const,
    topY: 0.72,
    position: [0, 0.72, -0.55] as const,
  },
  monitors: {
    cols: 3,
    rows: 2,
    size: [0.96, 0.54] as const,
    spacingX: 1.0,
    spacingY: 0.58,
    centerY: 1.55,
    z: -1.08,
    tiltBackDeg: 12,
  },
  crank: {
    // Mounted on the desk's front edge, axis pointing at the player (+z).
    position: [0.45, 0.83, -0.25] as const,
    shaftLength: 0.1,
    armLength: 0.12,
  },
  door: {
    // Shutter in front of the panorama's doorway, to the player's left.
    position: [-2.4, 1.15, 0] as const,
    size: [1.7, 2.3, 0.06] as const,
  },
  panorama: {
    // Yaw (radians) that puts the image's doorway on the player's left (-x).
    yaw: -1.45,
  },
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
