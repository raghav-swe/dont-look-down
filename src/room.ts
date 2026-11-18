import {
  AmbientLight,
  AssetManager,
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  MathUtils,
  MeshBasicMaterial,
  OneHandGrabbable,
  SphereGeometry,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  PokeInteractable,
  RayInteractable,
  type ShaderMaterial,
  SRGBColorSpace,
  createSystem,
} from '@iwsdk/core';
import { CCTV_EMPTY_IDS } from './assets.js';
import { GameConfig as C } from './config/gameConfig.js';
import { createCctvMaterial, setCctvTexture } from './cctvShader.js';
import { createPanoramaBox, doorwayRect, RoomBounds } from './roomBox.js';
import { Crank, CrankHandle, DoorLever, Monitor, SecurityDoor } from './game-components.js';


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
    lamp.position.set(0, RoomBounds.height - 0.3, -0.4);
    root.add(lamp);

    // Dark mat under the seat/desk: hides the tripod mark at the panorama's nadir.
    const mate = new Mesh(new CircleGeometry(C.floorMat.radius, 40), mat(C.colors.floor, 0.95, 0));
    mate.rotation.x = -Math.PI / 2;
    mate.position.set(...C.floorMat.position);
    mate.name = 'FloorMat';
    root.add(mate);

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
      this.world.createTransformEntity(createPanoramaBox(pano));
    } catch (err) {
      console.warn('[room] panorama failed to load', err);
    }
    await Promise.all(
      CCTV_EMPTY_IDS.map(async (id, i) => {
        try {
          const t = await AssetManager.loadTextureById(id);
          const screen = this.screens[i];
          if (screen) {
            setCctvTexture(screen.material as ShaderMaterial, t);
          }
        } catch (err) {
          console.warn(`[room] ${id} failed to load`, err);
        }
      }),
    );
  }

  /**
   * Monitors are mounted flush on the room's real front wall, as a 3x2 grid
   * centred on that wall horizontally and vertically.
   */
  private buildMonitors(): void {
    const M = C.monitors;
    const [mw, mh] = M.size;
    const stepX = mw + M.gap;
    const stepY = mh + M.gap;
    const wallZ = RoomBounds.minZ;
    const centerX = (RoomBounds.minX + RoomBounds.maxX) / 2;
    const centerY = RoomBounds.height / 2 + M.centerYOffset;
    const frameD = 0.03;

    const frameMat = mat(C.colors.monitorFrame, 0.5, 0.3);
    let cam = 1;
    for (let row = 0; row < M.rows; row++) {
      for (let col = 0; col < M.cols; col++) {
        const g = new Group();
        g.name = `Monitor_${cam}`;
        const frame = new Mesh(
          new BoxGeometry(mw + 0.03, mh + 0.03, frameD),
          frameMat,
        );
        // Unlit so the feed reads like a lit screen; step 2 swaps in the CCTV shader.
        const screen = new Mesh(
          new PlaneGeometry(mw, mh),
          createCctvMaterial(cam),
        );
        screen.name = 'Screen';
        screen.position.z = frameD / 2 + 0.001;
        this.screens.push(screen);
        g.add(frame, screen);
        g.position.set(
          centerX + (col - (M.cols - 1) / 2) * stepX,
          centerY + ((M.rows - 1) / 2 - row) * stepY,
          wallZ + frameD / 2, // back of the frame touches the wall
        );
        const e = this.world.createTransformEntity(g);
        e.addComponent(Monitor, { camIndex: cam, on: false });
        e.addComponent(PokeInteractable); // finger poke
        e.addComponent(RayInteractable); // hand/controller ray + mouse (reach from the seat)
        cam++;
      }
    }
  }

  /** Invisible, generously sized hit volume so hands/rays can find small parts. */
  private proxy(geometry: BoxGeometry | SphereGeometry, name: string): Mesh {
    const m = new Mesh(
      geometry,
      new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    m.name = name;
    return m;
  }

  /** Horizontal crank on the desk's front edge; the handle spins about the z axis. */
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
    g.add(bracket, shaft);
    g.position.set(...K.position);
    const crankEntity = this.world.createTransformEntity(g);
    crankEntity.addComponent(Crank, { angle: 0, speed: 0 });

    // Arm + handle: a separate grabbable entity (CrankSystem rotates it).
    const spin = new Group();
    spin.name = 'CrankHandle';
    spin.position.z = K.shaftLength - 0.02;
    const arm = new Mesh(new BoxGeometry(K.armLength, 0.02, 0.02), brass);
    arm.position.x = K.armLength / 2;
    const handle = new Mesh(new CylinderGeometry(0.017, 0.017, 0.08, 12), brass);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(K.armLength, 0, 0.04);
    const hit = this.proxy(new SphereGeometry(0.07, 12, 8), 'CrankGrabProxy');
    hit.position.set(K.armLength, 0, 0.04);
    spin.add(arm, handle, hit);
    const handleEntity = this.world.createTransformEntity(spin, { parent: crankEntity });
    handleEntity.addComponent(CrankHandle);
    // IWSDK finds the grab (proximity + pinch/squeeze); CrankSystem does the rotation.
    handleEntity.addComponent(OneHandGrabbable, { translate: false, rotate: false });
  }

  private buildDoor(): void {
    const rect = doorwayRect();
    const dd = C.door.thickness;
    const dw = rect.width;
    const dh = rect.height;
    // Group origin is the TOP edge, so scaling Y rolls the shutter up into the lintel.
    const door = new Group();
    door.name = 'SecurityDoor';
    const inner = new Group();
    inner.position.y = -dh / 2;
    door.add(inner);
    // Slab spans the photographed doorway exactly (local x = along the wall).
    const slab = new Mesh(new BoxGeometry(dw, dh, dd), mat(C.colors.door, 0.6, 0.6));
    inner.add(slab);
    // Frame bars sit inside the slab edges so nothing overhangs the opening.
    const frameMat = mat(C.colors.metal, 0.5, 0.5);
    const t = C.door.frameBar;
    for (const [sx, sy, px, py] of [
      [dw, t, 0, dh / 2 - t / 2],
      [dw, t, 0, -dh / 2 + t / 2],
      [t, dh, -dw / 2 + t / 2, 0],
      [t, dh, dw / 2 - t / 2, 0],
    ] as const) {
      const f = new Mesh(new BoxGeometry(sx, sy, dd + 0.02), frameMat);
      f.position.set(px, py, 0);
      inner.add(f);
    }
    door.position.set(rect.x - dd / 2 + 0.01, rect.y + dh / 2, rect.z); // front face on the wall plane
    door.rotation.y = Math.PI / 2; // slab lies flat on the left wall, facing +x
    door.scale.y = C.doorRules.openScaleY; // starts open (rolled up)
    this.world
      .createTransformEntity(door)
      .addComponent(SecurityDoor, { closed: false, openAmount: 1 });

    const lever = new Group();
    lever.name = 'DoorLever';
    const plate = new Mesh(new BoxGeometry(0.1, 0.02, 0.1), mat(C.colors.metal, 0.5, 0.5));
    plate.position.y = 0.01;
    const pivot = new Group();
    pivot.name = 'LeverStick';
    pivot.position.y = 0.02;
    const stick = new Mesh(new BoxGeometry(0.02, 0.11, 0.02), mat(C.colors.lever, 0.5, 0.2));
    stick.position.y = 0.055;
    const knob = new Mesh(new SphereGeometry(0.022, 12, 8), mat(C.colors.lever, 0.4, 0.2));
    knob.position.y = 0.115;
    pivot.add(stick, knob);
    pivot.rotation.z = MathUtils.degToRad(20); // door open
    const hit = this.proxy(new BoxGeometry(0.16, 0.2, 0.16), 'LeverHitBox');
    hit.position.y = 0.1;
    lever.add(plate, pivot, hit);
    lever.position.set(...C.lever.position);
    const le = this.world.createTransformEntity(lever);
    le.addComponent(DoorLever, {});
    le.addComponent(PokeInteractable);
    le.addComponent(RayInteractable);
  }
}
