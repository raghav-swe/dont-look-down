import {
  BoxGeometry,
  CanvasTexture,
  createSystem,
  Group,
  Hovered,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PokeInteractable,
  Pressed,
  RayInteractable,
  SRGBColorSpace,
  type Entity,
} from '@iwsdk/core';
import { EntityAISystem } from './ai.js';
import { GameConfig as C } from './config/gameConfig.js';
import { DistractButton, Monitor } from './game-components.js';
import { bus, G, lcdFlash, Phase } from './gameState.js';

const ROOM_LABELS = ['WARD', 'JANITOR', 'RECEPT', 'PARKING', 'LOUNGE', 'CANTEEN'] as const;
const ROOM_TITLES = ['PATIENT WARD', 'JANITOR', 'RECEPTION', 'PARKING', 'VISITOR LOUNGE', 'CANTEEN'] as const;

function canvas(w: number, h: number): [CanvasRenderingContext2D, CanvasTexture] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return [ctx, t];
}

type Btn = {
  front: MeshBasicMaterial;
  ctx: CanvasRenderingContext2D;
  tex: CanvasTexture;
  ready: boolean | null;
};

/**
 * Room distractions (CONTEXT.md 8.4). One button per room on a desk console.
 * Pressing one rings that room's soundmakers (intercom / phone / gong clock),
 * makes its feed flicker, freezes zombies already there and pulls neighbouring
 * zombies in. The whole console then cools down for a minute, and each use
 * costs a little battery.
 */
export class DistractionSystem extends createSystem({
  buttons: { required: [DistractButton] },
  pressed: { required: [DistractButton, Pressed] },
  monitors: { required: [Monitor] },
}) {
  private btns = new Map<number, Btn>(); // by entity index
  private plateCtx!: CanvasRenderingContext2D;
  private plateTex!: CanvasTexture;
  private lastPlate = '';
  private ai?: EntityAISystem;

  init(): void {
    const D = C.distraction.console;
    const [ctx, tex] = canvas(512, 308);
    this.plateCtx = ctx;
    this.plateTex = tex;

    // The console group is itself tilted; plate, housing and buttons sit in it.
    const g = new Group();
    g.name = 'DistractionConsole';
    const lift = D.size[1] / 2 + 0.02; // plate centre above the group origin (local y)
    const plate = new Mesh(
      new PlaneGeometry(D.size[0], D.size[1]),
      new MeshBasicMaterial({ map: tex, toneMapped: false }),
    );
    const housing = new Mesh(
      new BoxGeometry(D.size[0] + 0.03, D.size[1] + 0.03, 0.03),
      new MeshStandardMaterial({ color: C.colors.monitorFrame, roughness: 0.5, metalness: 0.3 }),
    );
    plate.position.set(0, lift, 0.0165);
    housing.position.set(0, lift, 0);
    g.add(housing, plate);
    g.position.set(...D.position);
    g.rotation.x = -MathUtils.degToRad(D.tiltDeg);
    const panelEntity = this.world.createTransformEntity(g);

    // 3 x 2 grid of room buttons on the plate.
    const bw = 0.14;
    const bh = 0.085;
    for (let room = 0; room < 6; room++) {
      const col = room % 3;
      const row = Math.floor(room / 3);
      const x = (col - 1) * 0.155;
      const y = lift - 0.025 - row * 0.105; // below the title strip
      this.makeButton(panelEntity, room, x, y, bw, bh);
    }
    this.drawPlate(true);

    this.cleanupFuncs.push(
      this.queries.pressed.subscribe('qualify', (e) => this.onPress(e)),
      bus.on('start', () => (G.distractCooldown = 0)),
    );
  }

  private makeButton(parentEntity: Entity, room: number, x: number, y: number, w: number, h: number): void {
    const [ctx, tex] = canvas(Math.round(w * 1400), Math.round(h * 1400));
    const front = new MeshBasicMaterial({ map: tex, toneMapped: false });
    const dark = new MeshStandardMaterial({ color: 0x15171a, roughness: 0.6, metalness: 0.4 });
    const mesh = new Mesh(new BoxGeometry(w, h, 0.02), [dark, dark, dark, dark, front, dark]);
    const grp = new Group();
    grp.name = `DistractBtn_${room}`;
    grp.add(mesh);
    grp.position.set(x, y, 0.03);
    const entity = this.world.createTransformEntity(grp, { parent: parentEntity });
    entity.addComponent(DistractButton, { room });
    entity.addComponent(PokeInteractable);
    entity.addComponent(RayInteractable);
    this.btns.set(entity.index, { front, ctx, tex, ready: null });
    this.drawButton(entity.index, room, true);
  }

  // ---------- drawing ----------

  private drawPlate(force = false): void {
    const cd = Math.ceil(G.distractCooldown);
    const key = `${cd}|${G.phase}`;
    if (!force && key === this.lastPlate) return;
    this.lastPlate = key;
    const ctx = this.plateCtx;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.fillStyle = '#050a07';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2c8a4a';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#44ff66';
    ctx.font = 'bold 30px monospace';
    ctx.fillText('DISTRACTIONS', 24, 38);
    ctx.textAlign = 'right';
    const cooling = cd > 0;
    ctx.fillStyle = cooling ? '#ffb020' : '#7dffa0';
    ctx.fillText(cooling ? `WAIT ${cd}s` : 'READY', w - 24, 38);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    this.plateTex.needsUpdate = true;
  }

  private drawButton(index: number, room: number, force = false): void {
    const b = this.btns.get(index);
    if (!b) return;
    const ready = G.distractCooldown <= 0 && G.phase === Phase.Playing;
    if (!force && b.ready === ready) return;
    b.ready = ready;
    const { ctx } = b;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.fillStyle = ready ? '#0b1f12' : '#101612';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ready ? '#2c8a4a' : '#2a3a30';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ready ? '#d8ffe4' : '#4a5f52';
    ctx.font = `bold ${Math.round(h * 0.3)}px monospace`;
    ctx.fillText(`${room + 1}`, w / 2, h * 0.32);
    ctx.font = `bold ${Math.round(h * 0.2)}px monospace`;
    ctx.fillText(ROOM_LABELS[room], w / 2, h * 0.72);
    b.tex.needsUpdate = true;
  }

  // ---------- interaction ----------

  private onPress(e: Entity): void {
    if (G.phase !== Phase.Playing) return;
    const room = e.getValue(DistractButton, 'room') as number;
    if (G.battery <= 0) {
      lcdFlash.show('NO POWER', 'DISTRACTION DEAD', '', 'warn');
      return;
    }
    if (G.distractCooldown > 0) {
      lcdFlash.show('DISTRACTION', `WAIT ${Math.ceil(G.distractCooldown)}s`, '', 'warn');
      return;
    }
    G.distractCooldown = C.distraction.cooldownSec;
    G.battery = Math.max(0, G.battery - C.distraction.batteryCost);
    for (const m of this.queries.monitors.entities) {
      if ((m.getValue(Monitor, 'camIndex') as number) - 1 === room) {
        m.setValue(Monitor, 'distract', C.distraction.flickerSeconds);
      }
    }
    this.ai ??= this.world.getSystem(EntityAISystem) as EntityAISystem | undefined;
    this.ai?.distract(room);
    bus.emit('distract', room);
    lcdFlash.show('DISTRACTION', ROOM_TITLES[room], 'LIGHTS FLICKER', 'ok', 1.6);
  }

  update(delta: number): void {
    if (G.phase === Phase.Playing && G.distractCooldown > 0) {
      G.distractCooldown = Math.max(0, G.distractCooldown - delta);
    }
    this.drawPlate();
    for (const e of this.queries.buttons.entities) {
      const b = this.btns.get(e.index);
      if (!b) continue;
      this.drawButton(e.index, e.getValue(DistractButton, 'room') as number);
      b.front.color.setScalar(e.hasComponent(Hovered) && b.ready ? 1.45 : 1);
    }
  }
}
