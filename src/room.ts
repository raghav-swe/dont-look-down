import {
  AmbientLight,
  AssetManager,
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  createSystem,
} from '@iwsdk/core';
import { CCTV_EMPTY_IDS } from './assets.js';
import { GameConfig as C } from './config/gameConfig.js';
import { createGroundedDome } from './groundedDome.js';
import { Crank, DoorLever, Monitor, SecurityDoor } from './game-components.js';


const mat = (color: number, rough = 0.85, metal = 0.1) =>
  new MeshStandardMaterial({ color, roughness: rough, metalness: metal });

/** Security Room: panorama shell + real 3D desk, monitors, crank, door, lever. */
export class RoomSystem extends createSystem({}) {
  private screens: Mesh[] = [];

  init(): void {
    const { world } = this;
    world.scene.background = new Color(C.colors.background);

    const root = new Group();
    root.name = 'SecurityRoom';
    // Lights: 2 max (CONTEXT.md section 13).
    root.add(new AmbientLight(0x6a7480, 0.9));
    const lamp = new PointLight(0x9fb4c8, 5, 6, 1.6);
    lamp.name = 'RoomLight';
    lamp.position.set(0, 2.2, -0.4);
    root.add(lamp);

    const [dw, dh, dd] = C.desk.size;
    const desk = new Mesh(new BoxGeometry(dw, dh, dd), mat(C.colors.desk));
    desk.position.set(...C.desk.position);
    desk.name = 'Desk';
    root.add(desk);
    for (const sx of [-1, 1]) {
      const leg = new Mesh(
        new BoxGeometry(0.05, C.desk.topY, 0.05),
        mat(C.colors.metal, 0.6, 0.5),
      );
      leg.position.set(
        C.desk.position[0] + sx * (dw / 2 - 0.05),
        C.desk.topY / 2,
        C.desk.position[2] - dd / 2 + 0.05,
      );
      root.add(leg);
    }

    world.createTransformEntity(root);

    this.buildMonitors();
    this.buildCrank();
    this.buildDoor();
    void this.loadTextures();
  }

  private async loadTextures(): Promise<void> {
    try {
      const pano = await AssetManager.loadTextureById('security-panorama');
      pano.colorSpace = SRGBColorSpace;
      pano.needsUpdate = true;
      const dome = createGroundedDome(pano, C.room.photoHeight, C.room.domeRadius);
      dome.rotation.y = C.panorama.yaw;
      this.world.createTransformEntity(dome);
    } catch (err) {
      console.warn('[room] panorama failed to load', err);
    }
    await Promise.all(
      CCTV_EMPTY_IDS.map(async (id, i) => {
        try {
          const t = await AssetManager.loadTextureById(id);
          t.colorSpace = SRGBColorSpace;
          t.anisotropy = 8;
          t.needsUpdate = true;
          const screen = this.screens[i];
          if (screen) {
            const m = screen.material as MeshBasicMaterial;
            m.map = t;
            m.color.set(0xffffff);
            m.needsUpdate = true;
          }
        } catch (err) {
          console.warn(`[room] ${id} failed to load`, err);
        }
      }),
    );
  }

  private buildMonitors(): void {
    const M = C.monitors;
    const frameMat = mat(C.colors.monitorFrame, 0.5, 0.3);
    let cam = 1;
    for (let row = 0; row < M.rows; row++) {
      for (let col = 0; col < M.cols; col++) {
        const g = new Group();
        g.name = `Monitor_${cam}`;
        const frame = new Mesh(
          new BoxGeometry(M.size[0] + 0.03, M.size[1] + 0.03, 0.03),
          frameMat,
        );
        // Unlit so the feed reads like a lit screen; step 2 swaps in the CCTV shader.
        const screen = new Mesh(
          new PlaneGeometry(M.size[0], M.size[1]),
          new MeshBasicMaterial({ color: C.colors.monitorOff }),
        );
        screen.name = 'Screen';
        screen.position.z = 0.016;
        this.screens.push(screen);
        g.add(frame, screen);
        g.position.set(
          (col - (M.cols - 1) / 2) * M.spacingX,
          M.centerY + ((M.rows - 1) / 2 - row) * M.spacingY,
          M.z,
        );
        g.rotation.x = -MathUtils.degToRad(M.tiltBackDeg);
        const e = this.world.createTransformEntity(g);
        e.addComponent(Monitor, { camIndex: cam, on: false });
        cam++;
      }
    }
  }

  /** Horizontal crank on the desk's front edge; spins about the z axis. */
  private buildCrank(): void {
    const K = C.crank;
    const metal = mat(C.colors.metal, 0.5, 0.6);
    const brass = mat(C.colors.crank, 0.4, 0.6);
    const g = new Group();
    g.name = 'Crank';
    // Bracket sitting on the desk surface, flush with the front edge.
    const bracket = new Mesh(new BoxGeometry(0.1, 0.09, 0.08), metal);
    bracket.position.set(0, -0.045, -0.04);
    // Shaft pointing at the player.
    const shaft = new Mesh(new CylinderGeometry(0.015, 0.015, K.shaftLength, 14), metal);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = K.shaftLength / 2 - 0.02;
    // Arm + handle rotate with the crank angle.
    const spin = new Group();
    spin.name = 'CrankSpin';
    spin.position.z = K.shaftLength - 0.02;
    const arm = new Mesh(new BoxGeometry(K.armLength, 0.02, 0.02), brass);
    arm.position.x = K.armLength / 2;
    const handle = new Mesh(new CylinderGeometry(0.017, 0.017, 0.08, 12), brass);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(K.armLength, 0, 0.04);
    spin.add(arm, handle);
    g.add(bracket, shaft, spin);
    g.position.set(...K.position);
    this.world.createTransformEntity(g).addComponent(Crank, { angle: 0 });
  }

  private buildDoor(): void {
    const [dw, dh, dd] = C.door.size;
    const door = new Group();
    door.name = 'SecurityDoor';
    const slab = new Mesh(new BoxGeometry(dw, dh, dd), mat(C.colors.door, 0.6, 0.6));
    door.add(slab);
    // Frame so the closed shutter reads as a door.
    const frameMat = mat(C.colors.metal, 0.5, 0.5);
    const t = 0.06;
    for (const [sx, sy, px, py] of [
      [dw + 2 * t, t, 0, dh / 2 + t / 2],
      [dw + 2 * t, t, 0, -dh / 2 - t / 2],
      [t, dh, -dw / 2 - t / 2, 0],
      [t, dh, dw / 2 + t / 2, 0],
    ] as const) {
      const f = new Mesh(new BoxGeometry(sx, sy, dd + 0.04), frameMat);
      f.position.set(px, py, 0);
      door.add(f);
    }
    door.position.set(...C.door.position);
    door.rotation.y = Math.PI / 2; // slab faces the player (door is on the -x side)
    this.world.createTransformEntity(door).addComponent(SecurityDoor, { closed: true });

    const lever = new Group();
    lever.name = 'DoorLever';
    const plate = new Mesh(new BoxGeometry(0.1, 0.02, 0.1), mat(C.colors.metal, 0.5, 0.5));
    const stick = new Mesh(new BoxGeometry(0.02, 0.1, 0.02), mat(C.colors.lever, 0.5, 0.2));
    stick.position.y = 0.06;
    stick.rotation.z = MathUtils.degToRad(20);
    lever.add(plate, stick);
    lever.position.set(...C.lever.position);
    this.world.createTransformEntity(lever).addComponent(DoorLever, {});
  }
}
