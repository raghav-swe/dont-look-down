import {
  createSystem,
  SRGBColorSpace,
  VideoTexture,
  type Entity,
  type Mesh,
  type ShaderMaterial,
} from '@iwsdk/core';
import { EntityAISystem } from './ai.js';
import { GameConfig as C } from './config/gameConfig.js';
import { Monitor } from './game-components.js';
import { bus, G, Phase } from './gameState.js';

const CLIP_FILES = [
  'cam01_patient_ward_z1.mp4',
  'cam02_janitor_z1.mp4',
  'cam03_reception_z1.mp4',
  'cam04_parking_z1.mp4',
  'cam05_visitor_lounge_z1.mp4',
  'cam06_canteen_z1.mp4',
] as const;

/**
 * Zombie CCTV timeline (CONTEXT.md section 6) + muted hardware-decoded <video>
 * clips as VideoTextures. The game-side timer (`Monitor.seq`) is authoritative;
 * the clip is nudged back if it drifts by more than 0.25 s.
 *
 *  0-2 s unagitated | 2 s alert | 3 s haywire (point of no return) | 5 s the
 *  camera is destroyed for good and every zombie in that room advances.
 *  Switching the monitor off before 3 s cancels; the clip restarts whenever a
 *  zombie enters/leaves the room while the feed is on.
 */
export class CameraSystem extends createSystem({
  monitors: { required: [Monitor] },
}) {
  private videos: HTMLVideoElement[] = [];
  private textures: VideoTexture[] = [];
  private prevOn: boolean[] = [false, false, false, false, false, false];
  private prevHas: boolean[] = [false, false, false, false, false, false];
  // Has the player already watched the zombie in this room during its current visit?
  private seen: boolean[] = [false, false, false, false, false, false];
  private mats = new Map<number, ShaderMaterial>();
  private ai?: EntityAISystem;

  init(): void {
    // Create the elements up front (before VR) so the decoder is ready.
    for (const file of CLIP_FILES) {
      const v = document.createElement('video');
      v.src = `${import.meta.env.BASE_URL}assets/cctv/${file}`;
      v.muted = true;
      v.defaultMuted = true;
      v.playsInline = true;
      v.preload = 'auto';
      v.loop = false;
      v.crossOrigin = 'anonymous';
      v.setAttribute('muted', '');
      v.setAttribute('playsinline', '');
      v.load();
      const t = new VideoTexture(v);
      t.colorSpace = SRGBColorSpace;
      t.generateMipmaps = false;
      this.videos.push(v);
      this.textures.push(t);
    }
    this.cleanupFuncs.push(bus.on('start', () => this.onStart()));
  }

  getVideo(i: number): HTMLVideoElement | undefined {
    return this.videos[i];
  }
  getTexture(i: number): VideoTexture | undefined {
    return this.textures[i];
  }

  /** Called from the Start Shift press (a user gesture): prime every decoder. */
  private onStart(): void {
    for (let i = 0; i < 6; i++) {
      this.prevOn[i] = false;
      this.prevHas[i] = false;
      this.seen[i] = false;
      const v = this.videos[i];
      v.currentTime = 0;
      void v.play().then(() => v.pause()).catch(() => undefined);
    }
  }

  private mat(e: Entity): ShaderMaterial | undefined {
    let m = this.mats.get(e.index);
    if (!m) {
      const screen = e.object3D?.getObjectByName('Screen') as Mesh | undefined;
      m = screen?.material as ShaderMaterial | undefined;
      if (m) {
        const cam = e.getValue(Monitor, 'camIndex') as number;
        m.uniforms.uVid.value = this.textures[cam - 1];
        this.mats.set(e.index, m);
      }
    }
    return m;
  }

  update(delta: number): void {
    const ai = (this.ai ??= this.world.getSystem(EntityAISystem) as EntityAISystem | undefined);
    const playing = G.phase === Phase.Playing;
    const T = C.timeline;

    for (const e of this.queries.monitors.entities) {
      const m = this.mat(e);
      if (!m) continue;
      const u = m.uniforms;
      const i = (e.getValue(Monitor, 'camIndex') as number) - 1;
      const v = this.videos[i];

      if (!playing || !ai) {
        u.uUseVid.value = 0;
        u.uHaywire.value = 0;
        u.uAlert.value = 0;
        if (e.getValue(Monitor, 'seq') !== -1) e.setValue(Monitor, 'seq', -1);
        if (G.phase !== Phase.Lost && !v.paused) v.pause();
        continue;
      }
      if (e.getValue(Monitor, 'dead')) {
        u.uUseVid.value = 0;
        u.uHaywire.value = 0;
        if (!v.paused) v.pause();
        continue;
      }

      const on = e.getValue(Monitor, 'on') as boolean;
      const has = ai.count(i) > 0;
      let seq = e.getValue(Monitor, 'seq') as number;
      let restarted = false;
      // First sighting of a visit plays the clip from 0:00; every later
      // switch-on during the same visit joins it 1 s in (0:01).
      const startAt = this.seen[i] ? T.revisitStart : 0;

      if (has && !this.prevHas[i]) {
        if (on) {
          seq = 0; // a zombie walked in while we watch: clip restarts from the top
          this.seen[i] = true;
          restarted = true;
        }
      } else if (!has && this.prevHas[i]) {
        this.seen[i] = false; // the visit is over: next one starts fresh
        if (seq < T.haywire) seq = -1; // it left before the point of no return
        else if (on) restarted = true;
      }
      if (on && !this.prevOn[i] && has && seq < 0) {
        seq = startAt;
        this.seen[i] = true;
        restarted = true;
      }
      if (!on && this.prevOn[i] && seq >= 0 && seq < T.haywire) seq = -1; // switched off in time
      if (on && has && seq < 0) {
        seq = startAt;
        this.seen[i] = true;
        restarted = true;
      }
      this.prevOn[i] = on;
      this.prevHas[i] = has;

      if (seq >= 0) {
        const before = seq;
        seq += delta;
        if (on) {
          if (before < T.alert && seq >= T.alert) bus.emit('alert', i);
          if (before < T.haywire && seq >= T.haywire) bus.emit('haywire', i);
        }
        if (seq >= T.destroy) {
          // Camera destroyed for the rest of the round; zombies there move on.
          e.setValue(Monitor, 'dead', true);
          e.setValue(Monitor, 'on', false);
          e.setValue(Monitor, 'seq', -1);
          u.uUseVid.value = 0;
          u.uHaywire.value = 0;
          if (!v.paused) v.pause();
          bus.emit('camDestroyed', i);
          ai.advanceZombiesIn(i);
          continue;
        }
      }
      e.setValue(Monitor, 'seq', seq);

      // Video: the timer drives, the clip follows.
      const showVid = on && has && seq >= 0;
      u.uUseVid.value = showVid ? 1 : 0;
      if (showVid) {
        if (restarted) v.currentTime = Math.min(seq, 4.95);
        if (v.paused) void v.play().catch(() => undefined);
        else if (Math.abs(v.currentTime - seq) > 0.25) v.currentTime = Math.min(seq, 4.95);
      } else if (!v.paused) {
        v.pause();
      }
      const haywire = on && seq >= T.haywire;
      u.uHaywire.value = haywire ? 1 : 0;
      u.uAlert.value = on && seq >= T.alert && seq < T.alert + 0.3 ? 1 : 0;
    }
  }
}
