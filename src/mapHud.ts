import {
  BoxGeometry,
  CanvasTexture,
  createSystem,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from '@iwsdk/core';
import { GameConfig as C } from './config/gameConfig.js';
import { Monitor } from './game-components.js';
import { G, Phase } from './gameState.js';
import { NEIGHBORS, ROOM_NAMES, SECURITY } from './rooms.js';

// Top-down layout of the facility on a 700 x 560 canvas: [x, y, w, h] per room.
const BOX: Record<string, [number, number, number, number]> = {
  parking: [250, 24, 200, 104],
  visitor_lounge: [24, 196, 200, 112],
  reception: [250, 196, 200, 112],
  security: [520, 196, 156, 112],
  canteen: [24, 376, 200, 112],
  patient_ward: [250, 376, 250, 112],
  janitor: [552, 376, 124, 112],
};
const TITLES: Record<string, string> = {
  parking: 'PARKING',
  visitor_lounge: 'LOUNGE',
  reception: 'RECEPTION',
  security: 'SECURITY',
  canteen: 'CANTEEN',
  patient_ward: 'PATIENT WARD',
  janitor: 'JANITOR',
};

/**
 * Facility map board on a pole at the desk's front-left corner. It shows the
 * floor plan with each camera's state (live / off / destroyed) and the
 * Security Room door. It deliberately does NOT show where the zombies are.
 */
export class MapHudSystem extends createSystem({
  monitors: { required: [Monitor] },
}) {
  private ctx!: CanvasRenderingContext2D;
  private tex!: CanvasTexture;
  private lastKey = '';
  private camState: number[] = [0, 0, 0, 0, 0, 0]; // 0 off, 1 live, 2 dead

  init(): void {
    const M = C.map;
    const canvas = document.createElement('canvas');
    canvas.width = 700;
    canvas.height = 560;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
    this.tex = new CanvasTexture(canvas);
    this.tex.colorSpace = SRGBColorSpace;
    this.tex.anisotropy = 8;

    const g = new Group();
    g.name = 'MapBoard';
    const pole = new Mesh(
      new CylinderGeometry(0.012, 0.012, M.poleHeight, 10),
      new MeshStandardMaterial({ color: C.colors.metal, roughness: 0.5, metalness: 0.6 }),
    );
    pole.position.y = M.poleHeight / 2;
    const base = new Mesh(
      new CylinderGeometry(0.045, 0.05, 0.015, 16),
      new MeshStandardMaterial({ color: C.colors.metal, roughness: 0.5, metalness: 0.6 }),
    );
    base.position.y = 0.0075;
    const board = new Group();
    board.position.y = M.poleHeight + M.size[1] / 2 - 0.02;
    board.rotation.x = -MathUtils.degToRad(M.tiltDeg);
    const frame = new Mesh(
      new BoxGeometry(M.size[0] + 0.025, M.size[1] + 0.025, 0.02),
      new MeshStandardMaterial({ color: C.colors.monitorFrame, roughness: 0.5, metalness: 0.3 }),
    );
    const face = new Mesh(
      new PlaneGeometry(M.size[0], M.size[1]),
      new MeshBasicMaterial({ map: this.tex, toneMapped: false }),
    );
    face.position.z = 0.0105;
    board.add(frame, face);
    g.add(pole, base, board);
    g.position.set(...M.position);
    g.rotation.y = MathUtils.degToRad(M.yawDeg); // turn the board toward the player
    this.world.createTransformEntity(g);
    this.draw();
  }

  private draw(): void {
    const ctx = this.ctx;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.fillStyle = '#050a07';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2c8a4a';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#44ff66';
    ctx.font = 'bold 30px monospace';
    ctx.fillText('FACILITY MAP', 22, 28);

    // Links between rooms (every edge in rooms.json, drawn once).
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#1b3a26';
    const center = (name: string): [number, number] => {
      const [x, y, bw, bh] = BOX[name];
      return [x + bw / 2, y + bh / 2];
    };
    for (let a = 0; a < ROOM_NAMES.length; a++) {
      for (const b of NEIGHBORS[a]) {
        if (b < a) continue;
        const [ax, ay] = center(ROOM_NAMES[a]);
        const [bx, by] = center(ROOM_NAMES[b]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
    }

    // Rooms.
    for (let i = 0; i < ROOM_NAMES.length; i++) {
      const name = ROOM_NAMES[i];
      const [x, y, bw, bh] = BOX[name];
      const isSecurity = i === SECURITY;
      const state = isSecurity ? 1 : this.camState[i];
      ctx.fillStyle = '#0a140d';
      ctx.fillRect(x, y, bw, bh);
      ctx.lineWidth = 6;
      ctx.strokeStyle = isSecurity ? '#7dffa0' : state === 2 ? '#c03030' : state === 1 ? '#44ff66' : '#2c5a3a';
      ctx.strokeRect(x, y, bw, bh);
      ctx.textAlign = 'center';
      ctx.fillStyle = state === 2 ? '#ff6a5a' : '#d8ffe4';
      ctx.font = 'bold 26px monospace';
      ctx.fillText(TITLES[name], x + bw / 2, y + bh * 0.3);
      ctx.font = 'bold 22px monospace';
      if (isSecurity) {
        ctx.fillStyle = '#9fe8b4';
        ctx.fillText('YOU ARE HERE', x + bw / 2, y + bh * 0.62);
        ctx.fillStyle = G.doorClosed ? '#ff6a5a' : '#7dffa0';
        ctx.fillText(G.doorClosed ? 'DOOR CLOSED' : 'DOOR OPEN', x + bw / 2, y + bh * 0.84);
      } else {
        ctx.fillStyle = state === 2 ? '#ff6a5a' : state === 1 ? '#44ff66' : '#5f8f70';
        ctx.fillText(`CAM ${i + 1}`, x + bw / 2, y + bh * 0.62);
        ctx.fillText(state === 2 ? 'DESTROYED' : state === 1 ? 'LIVE' : 'OFF', x + bw / 2, y + bh * 0.84);
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let yy = 0; yy < h; yy += 4) ctx.fillRect(0, yy, w, 1);
    this.tex.needsUpdate = true;
  }

  update(): void {
    let changed = false;
    for (const e of this.queries.monitors.entities) {
      const i = (e.getValue(Monitor, 'camIndex') as number) - 1;
      const s = e.getValue(Monitor, 'dead') ? 2 : e.getValue(Monitor, 'on') ? 1 : 0;
      if (this.camState[i] !== s) {
        this.camState[i] = s;
        changed = true;
      }
    }
    const key = `${G.doorClosed}|${G.phase === Phase.Playing}`;
    if (changed || key !== this.lastKey) {
      this.lastKey = key;
      this.draw();
    }
  }
}
