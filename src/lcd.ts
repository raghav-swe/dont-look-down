import {
  BoxGeometry,
  CanvasTexture,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type World,
} from '@iwsdk/core';
import { GameConfig as C } from './config/gameConfig.js';

/** Small green desk LCD on a stand. Diegetic status display (no floating HUD). */
export class Lcd {
  private ctx: CanvasRenderingContext2D;
  private tex: CanvasTexture;
  private last = '';

  constructor(world: World) {
    const L = C.lcd;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 197;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable for LCD');
    this.ctx = ctx;
    this.tex = new CanvasTexture(canvas);
    this.tex.colorSpace = SRGBColorSpace;

    const g = new Group();
    g.name = 'DeskLcd';
    const housing = new Mesh(
      new BoxGeometry(L.size[0] + 0.03, L.size[1] + 0.03, 0.03),
      new MeshStandardMaterial({ color: C.colors.monitorFrame, roughness: 0.5, metalness: 0.3 }),
    );
    const screen = new Mesh(
      new PlaneGeometry(L.size[0], L.size[1]),
      new MeshBasicMaterial({ map: this.tex, toneMapped: false }),
    );
    screen.position.z = 0.0165;
    const panel = new Group();
    panel.add(housing, screen);
    panel.position.y = L.size[1] / 2 + 0.02;
    panel.rotation.x = -MathUtils.degToRad(L.tiltDeg);
    const base = new Mesh(
      new BoxGeometry(0.1, 0.03, 0.08),
      new MeshStandardMaterial({ color: C.colors.metal, roughness: 0.6, metalness: 0.5 }),
    );
    base.position.y = 0.015;
    g.add(base, panel);
    g.position.set(...L.position);
    world.createTransformEntity(g);
    this.show(['BOOTING', '', ''], 'ok');
  }

  /** Three lines of text; `tone` picks the colour. Redraws only on change. */
  show(lines: readonly [string, string, string], tone: 'ok' | 'warn' = 'ok'): void {
    const key = `${lines[0]}|${lines[1]}|${lines[2]}|${tone}`;
    if (key === this.last) return;
    this.last = key;
    const { ctx } = this;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.fillStyle = '#031403';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = tone === 'warn' ? '#ffb020' : '#44ff66';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 44px monospace';
    ctx.fillText(lines[0], 20, h * 0.22);
    ctx.font = 'bold 36px monospace';
    ctx.fillText(lines[1], 20, h * 0.54);
    ctx.fillText(lines[2], 20, h * 0.82);
    // faint scanlines
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    this.tex.needsUpdate = true;
  }
}
