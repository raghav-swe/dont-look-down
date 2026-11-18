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
  VideoTexture,
  type Entity,
} from '@iwsdk/core';
import { CameraSystem } from './cameras.js';
import { GameConfig as C } from './config/gameConfig.js';
import { GameFlowSystem } from './game.js';
import { UiButton } from './game-components.js';
import { bus, G, Phase } from './gameState.js';

const A = { Level1: 1, Level2: 2, Level3: 3, Main: 4, Menu: 5 } as const;

const FONT = 'bold {S}px monospace';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D, CanvasTexture] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return [c, ctx, t];
}

type Btn = {
  entity: Entity;
  group: Group;
  front: MeshBasicMaterial;
  ctx: CanvasRenderingContext2D;
  tex: CanvasTexture;
  w: number;
  h: number;
  label: string;
  state: 'normal' | 'selected' | 'locked';
};

/**
 * Diegetic UI: a level-select / result terminal that floats above the desk
 * between shifts (poke or ray-point to press), the desk clock (12:00 AM ->
 * 6:00 AM across the 300 s shift) and the jump-scare overlay. Nothing is
 * shown while a shift is running except the clock.
 */
export class UISystem extends createSystem({
  buttons: { required: [UiButton] },
  pressed: { required: [UiButton, Pressed] },
}) {
  private panel!: Group;
  private panelCtx!: CanvasRenderingContext2D;
  private panelTex!: CanvasTexture;
  private clockCtx!: CanvasRenderingContext2D;
  private clockTex!: CanvasTexture;
  private btns = new Map<number, Btn>();
  private byEntity = new Map<number, Btn>();
  private lastKey = '';
  private lastClock = '';
  private note = '';
  private noteLeft = 0;
  private lostTimer = 0;
  private scareLeft = 0;
  private flash!: Mesh;
  private scareQuad!: Mesh;
  private scareMat!: MeshBasicMaterial;
  private scareVideo?: HTMLVideoElement;
  private customVideo?: HTMLVideoElement;
  private customTex?: VideoTexture;
  private customReady = false;
  private scareLen: number = C.scare.seconds;
  private panelDelay: number = C.scare.panelDelay;
  private flow?: GameFlowSystem;
  private cams?: CameraSystem;

  init(): void {
    this.buildPanel();
    this.buildClock();
    this.buildScare();
    this.cleanupFuncs.push(
      this.queries.pressed.subscribe('qualify', (e) => this.onPress(e)),
      bus.on('lose', (room) => this.startScare(room)),
      bus.on('start', () => this.endScare()),
    );
    this.render(true);
  }

  // ---------- construction ----------

  private buildPanel(): void {
    const P = C.ui.panel;
    const [, ctx, tex] = makeCanvas(1024, 532);
    this.panelCtx = ctx;
    this.panelTex = tex;
    const g = new Group();
    g.name = 'TerminalPanel';
    g.add(
      new Mesh(
        new PlaneGeometry(P.size[0], P.size[1]),
        new MeshBasicMaterial({ map: tex, toneMapped: false }),
      ),
    );
    g.position.set(...P.position);
    g.rotation.x = -MathUtils.degToRad(P.tiltDeg);
    this.panel = g;
    const panelEntity = this.world.createTransformEntity(g);

    const mk = (action: number, w: number, h: number) => this.makeButton(panelEntity, action, w, h);
    mk(A.Level1, 0.3, 0.1);
    mk(A.Level2, 0.3, 0.1);
    mk(A.Level3, 0.3, 0.1);
    mk(A.Main, 0.5, 0.11);
    mk(A.Menu, 0.34, 0.11);
  }

  private makeButton(parent: Entity, action: number, w: number, h: number): void {
    const [, ctx, tex] = makeCanvas(Math.round(w * 1400), Math.round(h * 1400));
    const front = new MeshBasicMaterial({ map: tex, toneMapped: false });
    const dark = new MeshStandardMaterial({ color: 0x15171a, roughness: 0.6, metalness: 0.4 });
    const mesh = new Mesh(new BoxGeometry(w, h, 0.02), [dark, dark, dark, dark, front, dark]);
    const g = new Group();
    g.name = `UiButton_${action}`;
    g.add(mesh);
    const entity = this.world.createTransformEntity(g, { parent });
    entity.addComponent(UiButton, { action });
    entity.addComponent(PokeInteractable);
    entity.addComponent(RayInteractable);
    const b: Btn = { entity, group: g, front, ctx, tex, w, h, label: '', state: 'normal' };
    this.btns.set(action, b);
    this.byEntity.set(entity.index, b);
  }

  private buildClock(): void {
    const [, ctx, tex] = makeCanvas(320, 120);
    this.clockCtx = ctx;
    this.clockTex = tex;
    const L = C.ui.clock;
    const g = new Group();
    g.name = 'DeskClock';
    const body = new Mesh(
      new BoxGeometry(L.size[0] + 0.02, L.size[1] + 0.02, 0.03),
      new MeshStandardMaterial({ color: C.colors.monitorFrame, roughness: 0.5, metalness: 0.3 }),
    );
    const face = new Mesh(
      new PlaneGeometry(L.size[0], L.size[1]),
      new MeshBasicMaterial({ map: tex, toneMapped: false }),
    );
    face.position.z = 0.0165;
    const panel = new Group();
    panel.add(body, face);
    panel.position.y = L.size[1] / 2 + 0.015;
    panel.rotation.x = -MathUtils.degToRad(L.tiltDeg);
    g.add(panel);
    g.position.set(...L.position);
    this.world.createTransformEntity(g);
    this.drawClock('12:00 AM');
  }

  private buildScare(): void {
    this.flash = new Mesh(
      new PlaneGeometry(3, 3),
      new MeshBasicMaterial({
        color: 0x9a0000,
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.flash.position.z = -0.3;
    this.flash.renderOrder = 1000;
    this.flash.visible = false;
    this.flash.frustumCulled = false;
    this.scareMat = new MeshBasicMaterial({
      color: 0xffffff,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.scareQuad = new Mesh(new PlaneGeometry(1.6, 0.9), this.scareMat);
    this.scareQuad.position.z = -0.85;
    this.scareQuad.renderOrder = 1001;
    this.scareQuad.visible = false;
    this.scareQuad.frustumCulled = false;
    this.player.head.add(this.flash, this.scareQuad);

    // Optional custom jump-scare clip: used if the file exists, ignored if not.
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.loop = false;
    v.crossOrigin = 'anonymous';
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.addEventListener('loadeddata', () => {
      this.customReady = v.videoWidth > 0;
    });
    v.addEventListener('error', () => {
      this.customReady = false;
    });
    v.src = `${import.meta.env.BASE_URL}${C.scare.clip}`;
    v.load();
    this.customVideo = v;
  }

  // ---------- drawing ----------

  private drawPanel(phase: number): void {
    const ctx = this.panelCtx;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.fillStyle = '#050a07';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = phase === Phase.Lost ? '#b02020' : '#2c8a4a';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = phase === Phase.Lost ? '#ff5a4a' : '#44ff66';
    ctx.font = FONT.replace('{S}', '52');
    ctx.fillText("AFTON'S MULTISPECIALITY", w / 2, 78);
    ctx.fillText('HOSPITAL', w / 2, 140);
    ctx.font = FONT.replace('{S}', '34');
    ctx.fillStyle = '#9fe8b4';
    ctx.fillText('NIGHT SECURITY TERMINAL', w / 2, 198);
    ctx.font = FONT.replace('{S}', '42');
    let body = 'SELECT SHIFT';
    ctx.fillStyle = '#ffffff';
    if (phase === Phase.Won) {
      body = '6:00 AM  YOU SURVIVED THE NIGHT';
      ctx.fillStyle = '#ffe27a';
    } else if (phase === Phase.Lost) {
      body = 'A PATIENT GOT IN.';
      ctx.fillStyle = '#ff7060';
    }
    if (this.noteLeft > 0 && phase === Phase.Menu) body = this.note;
    ctx.fillText(body, w / 2, 244);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    this.panelTex.needsUpdate = true;
  }

  private drawButton(b: Btn, label: string, state: Btn['state']): void {
    if (b.label === label && b.state === state) return;
    b.label = label;
    b.state = state;
    const { ctx } = b;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const locked = state === 'locked';
    ctx.fillStyle = locked ? '#101612' : state === 'selected' ? '#11331c' : '#0b1f12';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = locked ? '#2a3a30' : state === 'selected' ? '#7dffa0' : '#2c8a4a';
    ctx.lineWidth = state === 'selected' ? 10 : 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = locked ? '#4a5f52' : '#d8ffe4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const size = Math.min(h * 0.42, (w * 0.9) / Math.max(6, label.length) / 0.62);
    ctx.font = FONT.replace('{S}', String(Math.round(size)));
    ctx.fillText(label, w / 2, h / 2);
    b.tex.needsUpdate = true;
  }

  private drawClock(text: string): void {
    if (text === this.lastClock) return;
    this.lastClock = text;
    const ctx = this.clockCtx;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.fillStyle = '#120404';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ff3b2a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = FONT.replace('{S}', '72');
    ctx.fillText(text, w / 2, h / 2 + 4);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    this.clockTex.needsUpdate = true;
  }

  // ---------- layout / state ----------

  private place(action: number, x: number, y: number, visible: boolean): void {
    const b = this.btns.get(action);
    if (!b) return;
    b.group.position.set(x, y, 0.014);
    b.group.visible = visible;
  }

  private render(force = false): void {
    const phase = G.phase;
    const panelVisible = phase === Phase.Menu || phase === Phase.Won || (phase === Phase.Lost && this.lostTimer >= this.panelDelay);
    const key = `${phase}|${panelVisible}|${this.noteLeft > 0 ? this.note : ''}`;
    if (!force && key === this.lastKey) return;
    this.lastKey = key;

    this.panel.visible = panelVisible;
    if (!panelVisible) return;
    this.drawPanel(phase);
    const menu = phase === Phase.Menu;
    this.place(A.Level1, -0.32, -0.085, menu);
    this.place(A.Level2, 0, -0.085, menu);
    this.place(A.Level3, 0.32, -0.085, menu);
    this.place(A.Main, menu ? 0 : -0.2, -0.2, true);
    this.place(A.Menu, 0.2, -0.2, !menu);
    this.drawButton(this.btns.get(A.Level1)!, 'UNEASY', 'selected');
    this.drawButton(this.btns.get(A.Level2)!, 'PARANOID  SOON', 'locked');
    this.drawButton(this.btns.get(A.Level3)!, 'PSYCHOTIC SOON', 'locked');
    this.drawButton(this.btns.get(A.Main)!, menu ? 'START SHIFT' : 'PLAY AGAIN', 'normal');
    this.drawButton(this.btns.get(A.Menu)!, 'MAIN MENU', 'normal');
  }

  // ---------- interaction ----------

  private onPress(e: Entity): void {
    if (!this.panel.visible) return; // hidden buttons never act
    const action = e.getValue(UiButton, 'action') as number;
    this.flow ??= this.world.getSystem(GameFlowSystem) as GameFlowSystem | undefined;
    bus.emit('ui');
    if (action === A.Level2 || action === A.Level3) {
      this.note = 'COMING SOON';
      this.noteLeft = 1.6;
      return;
    }
    if (action === A.Main) this.flow?.startShift();
    else if (action === A.Menu) this.flow?.toMenu();
  }

  // ---------- jump scare ----------

  private startScare(room: number): void {
    this.cams ??= this.world.getSystem(CameraSystem) as CameraSystem | undefined;
    this.lostTimer = 0;
    let v = this.cams?.getVideo(room);
    let t = this.cams?.getTexture(room);
    this.scareLen = C.scare.seconds;
    this.panelDelay = C.scare.panelDelay;
    let from: number = C.scare.clipStart;
    if (this.customReady && this.customVideo) {
      // Real jump-scare clip: play it whole (capped), then show the panel.
      this.customTex ??= new VideoTexture(this.customVideo);
      this.customTex.colorSpace = SRGBColorSpace;
      v = this.customVideo;
      t = this.customTex;
      from = 0;
      const dur = Number.isFinite(v.duration) ? v.duration : C.scare.seconds;
      this.scareLen = Math.min(C.scare.maxSeconds, Math.max(C.scare.seconds, dur));
      this.panelDelay = this.scareLen + 0.6;
    }
    this.scareLeft = this.scareLen;
    if (v && t) {
      this.scareVideo = v;
      this.scareMat.map = t;
      this.scareMat.needsUpdate = true;
      v.currentTime = from;
      void v.play().catch(() => undefined);
      this.scareQuad.visible = true;
    }
    this.flash.visible = true;
  }

  private endScare(): void {
    this.scareLeft = 0;
    this.flash.visible = false;
    this.scareQuad.visible = false;
    this.scareVideo?.pause();
    this.scareVideo = undefined;
    this.customVideo?.pause();
  }

  update(delta: number): void {
    if (this.noteLeft > 0) this.noteLeft = Math.max(0, this.noteLeft - delta);
    const phase = G.phase;

    if (phase === Phase.Lost) {
      this.lostTimer += delta;
      if (this.scareLeft > 0) {
        this.scareLeft -= delta;
        const k = Math.max(0, this.scareLeft / this.scareLen);
        (this.flash.material as MeshBasicMaterial).opacity = 0.18 + 0.4 * k;
        if (this.scareLeft <= 0) {
          this.scareQuad.visible = false;
          this.scareVideo?.pause();
        }
      } else if (this.lostTimer > this.panelDelay + 0.4) {
        this.flash.visible = false;
      }
    }

    // Desk clock: 12:00 AM -> 6:00 AM over the shift.
    const mins = Math.floor((G.shiftTime / C.shiftSeconds) * 360);
    const h24 = Math.min(6, Math.floor(mins / 60));
    const mm = mins - h24 * 60;
    this.drawClock(`${h24 === 0 ? 12 : h24}:${String(h24 === 6 ? 0 : mm).padStart(2, '0')} AM`);

    this.render();

    // Hover lift on live buttons.
    if (this.panel.visible) {
      for (const e of this.queries.buttons.entities) {
        const b = this.byEntity.get(e.index);
        if (!b) continue;
        const locked = b.state === 'locked';
        b.front.color.setScalar(e.hasComponent(Hovered) && !locked ? 1.45 : 1);
      }
    }
  }
}
