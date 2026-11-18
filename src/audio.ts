import { createSystem, Quaternion, Vector3 } from '@iwsdk/core';
import { GameConfig as C } from './config/gameConfig.js';
import { Monitor, SecurityDoor } from './game-components.js';
import { bus, G, Phase } from './gameState.js';

/**
 * All audio is synthesised with WebAudio (no files, no licensing risk):
 * ambient room tone, spatial camera hum/hiss per live monitor, crank whir and
 * grinding, door slam, knock, zombie alert/haywire growls, camera-destroyed
 * crash, jump-scare sting, win chime and UI ticks.
 */
export class AudioSystem extends createSystem({
  monitors: { required: [Monitor] },
  doors: { required: [SecurityDoor] },
}) {
  private ctx?: AudioContext;
  private master?: GainNode;
  private noise?: AudioBuffer;
  private humGain: GainNode[] = [];
  private humPanner: PannerNode[] = [];
  private grind?: { gain: GainNode; whir: GainNode };
  private ambientGain?: GainNode;
  private tmp = new Vector3();
  private fwd = new Vector3();
  private up = new Vector3();
  private q = new Quaternion();
  private monitorPos: Vector3[] = [];
  private doorPos = new Vector3(-2.5, 1.2, -0.3);
  private posReady = false;

  init(): void {
    const unlock = () => this.unlock();
    document.addEventListener('pointerdown', unlock, { once: false });
    this.cleanupFuncs.push(() => document.removeEventListener('pointerdown', unlock));
    this.cleanupFuncs.push(
      bus.on('start', () => this.unlock()),
      bus.on('ui', () => { this.unlock(); this.tick(); }),
      bus.on('knock', () => this.knock()),
      bus.on('alert', (cam) => this.growl(cam, false)),
      bus.on('haywire', (cam) => this.growl(cam, true)),
      bus.on('camDestroyed', (cam) => this.crash(cam)),
      bus.on('door', (closed) => this.slam(closed)),
      bus.on('distract', (room) => this.soundmaker(room)),
      bus.on('lose', () => this.sting()),
      bus.on('win', () => this.chime()),
    );
  }

  // ---------- context ----------

  /** Create/resume the AudioContext (needs a user gesture; Start Shift is one). */
  private unlock(): void {
    if (!this.ctx) {
      try {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new Ctx();
      } catch {
        return;
      }
      const ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(ctx.destination);
      const len = ctx.sampleRate * 2;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.buildLoops();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private noiseSource(loop = true): AudioBufferSourceNode {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noise!;
    s.loop = loop;
    return s;
  }

  private buildLoops(): void {
    const ctx = this.ctx!;
    const out = this.master!;
    // Ambient: low drone + muffled air.
    const amb = ctx.createGain();
    amb.gain.value = 0.0;
    this.ambientGain = amb;
    for (const f of [48, 50.4, 96.7]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = f < 60 ? 0.05 : 0.012;
      o.connect(g).connect(amb);
      o.start();
    }
    const air = this.noiseSource();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const ag = ctx.createGain();
    ag.gain.value = 0.05;
    air.connect(lp).connect(ag).connect(amb);
    air.start();
    amb.connect(out);

    // Camera hum + hiss, one panner per monitor.
    for (let i = 0; i < 6; i++) {
      const g = ctx.createGain();
      g.gain.value = 0;
      const p = ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 1.2;
      p.rolloffFactor = 0.8;
      const hum = ctx.createOscillator();
      hum.type = 'sawtooth';
      hum.frequency.value = 100 + i * 3.1;
      const hf = ctx.createBiquadFilter();
      hf.type = 'lowpass';
      hf.frequency.value = 420;
      const hg = ctx.createGain();
      hg.gain.value = 0.35;
      hum.connect(hf).connect(hg).connect(g);
      hum.start();
      const hiss = this.noiseSource();
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5200;
      const hsg = ctx.createGain();
      hsg.gain.value = 0.16;
      hiss.connect(hp).connect(hsg).connect(g);
      hiss.start();
      g.connect(p).connect(out);
      this.humGain.push(g);
      this.humPanner.push(p);
    }

    // Crank: steady whir and over-speed grinding.
    const whir = ctx.createGain();
    whir.gain.value = 0;
    const wn = this.noiseSource();
    const wf = ctx.createBiquadFilter();
    wf.type = 'bandpass';
    wf.frequency.value = 900;
    wf.Q.value = 2;
    wn.connect(wf).connect(whir).connect(out);
    wn.start();
    const gg = ctx.createGain();
    gg.gain.value = 0;
    const saw = ctx.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.value = 58;
    const gf = ctx.createBiquadFilter();
    gf.type = 'bandpass';
    gf.frequency.value = 700;
    gf.Q.value = 1.4;
    const gn = this.noiseSource();
    gn.connect(gf);
    saw.connect(gf);
    gf.connect(gg).connect(out);
    saw.start();
    gn.start();
    this.grind = { gain: gg, whir };
  }

  // ---------- one-shots ----------

  private env(g: GainNode, t0: number, peak: number, attack: number, decay: number): void {
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }

  private panner(pos: Vector3): PannerNode {
    const p = this.ctx!.createPanner();
    p.panningModel = 'HRTF';
    p.positionX.value = pos.x;
    p.positionY.value = pos.y;
    p.positionZ.value = pos.z;
    p.refDistance = 1.2;
    return p;
  }

  private thump(at: number, freq: number, peak: number, decay: number, dest: AudioNode): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.8, at);
    o.frequency.exponentialRampToValueAtTime(freq, at + 0.06);
    const g = ctx.createGain();
    this.env(g, at, peak, 0.004, decay);
    o.connect(g).connect(dest);
    o.start(at);
    o.stop(at + decay + 0.1);
  }

  private burst(at: number, dur: number, peak: number, freq: number, type: BiquadFilterType, dest: AudioNode): void {
    const ctx = this.ctx!;
    const n = this.noiseSource(false);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    this.env(g, at, peak, 0.005, dur);
    n.connect(f).connect(g).connect(dest);
    n.start(at, Math.random());
    n.stop(at + dur + 0.1);
  }

  private tick(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 1400;
    const g = this.ctx.createGain();
    this.env(g, t, 0.06, 0.002, 0.04);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + 0.08);
  }

  private knock(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const p = this.panner(this.doorPos);
    p.connect(this.master!);
    for (let i = 0; i < 3; i++) {
      this.thump(t + i * 0.26, 78, 0.9, 0.18, p);
      this.burst(t + i * 0.26, 0.07, 0.25, 900, 'lowpass', p);
    }
  }

  private slam(closed: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const p = this.panner(this.doorPos);
    p.connect(this.master!);
    // Rolling shutter rattle, then a heavy hit when closing.
    this.burst(t, 0.55, 0.22, closed ? 1400 : 1000, 'bandpass', p);
    if (closed) {
      this.thump(t + 0.5, 50, 1.0, 0.35, p);
      this.burst(t + 0.5, 0.3, 0.4, 600, 'lowpass', p);
    } else {
      this.thump(t + 0.5, 70, 0.4, 0.2, p);
    }
  }

  private growl(cam: number, frenzy: boolean): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const pos = this.monitorPos[cam] ?? this.tmp.set(0, 1.4, -2.2);
    const p = this.panner(pos);
    p.connect(this.master!);
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(frenzy ? 210 : 85, t);
    o.frequency.exponentialRampToValueAtTime(frenzy ? 70 : 55, t + (frenzy ? 1.4 : 0.8));
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = frenzy ? 900 : 380;
    f.Q.value = 3;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = frenzy ? 17 : 8;
    const lg = ctx.createGain();
    lg.gain.value = 0.5;
    const g = ctx.createGain();
    g.gain.value = 0.5;
    lfo.connect(lg).connect(g.gain);
    this.env(g, t, frenzy ? 0.5 : 0.32, 0.05, frenzy ? 1.4 : 0.8);
    o.connect(f).connect(g).connect(p);
    o.start(t);
    lfo.start(t);
    o.stop(t + 1.6);
    lfo.stop(t + 1.6);
  }

  private crash(cam: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const pos = this.monitorPos[cam] ?? this.tmp.set(0, 1.4, -2.2);
    const p = this.panner(pos);
    p.connect(this.master!);
    this.burst(t, 0.6, 0.7, 2500, 'highpass', p);
    this.thump(t, 60, 0.9, 0.3, p);
  }

  private sting(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (const f of [233, 247, 311, 466]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const g = ctx.createGain();
      this.env(g, t, 0.28, 0.01, 1.4);
      o.connect(g).connect(this.master!);
      o.start(t);
      o.stop(t + 1.6);
    }
    this.burst(t, 0.9, 0.9, 1800, 'bandpass', this.master!);
    this.thump(t, 45, 1.0, 0.9, this.master!);
  }

  /** Room soundmakers: intercom chime + announcement, ringing phone, or gong clock. */
  private soundmaker(room: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.05;
    const pos = this.monitorPos[room] ?? this.tmp.set(0, 1.4, -2.2);
    const p = this.panner(pos);
    p.connect(this.master!);
    const kind = (['intercom', 'gong', 'phone', 'intercom', 'gong', 'phone'] as const)[room] ?? 'phone';
    const tone = (f: number, at: number, dur: number, peak: number, type: OscillatorType = 'sine') => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const g = ctx.createGain();
      this.env(g, at, peak, 0.01, dur);
      o.connect(g).connect(p);
      o.start(at);
      o.stop(at + dur + 0.1);
    };
    if (kind === 'intercom') {
      tone(880, t, 0.4, 0.4);
      tone(660, t + 0.45, 0.6, 0.4);
      // Muffled "announcement": noise swept through a talking-ish band-pass.
      const n = this.noiseSource(false);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 5;
      f.frequency.setValueAtTime(500, t + 1.2);
      for (let i = 1; i < 12; i++) f.frequency.linearRampToValueAtTime(400 + Math.random() * 1400, t + 1.2 + i * 0.16);
      const g = ctx.createGain();
      this.env(g, t + 1.2, 0.5, 0.1, 1.9);
      n.connect(f).connect(g).connect(p);
      n.start(t + 1.2, Math.random());
      n.stop(t + 3.4);
    } else if (kind === 'phone') {
      for (let ring = 0; ring < 3; ring++) {
        for (let pulse = 0; pulse < 2; pulse++) {
          const at = t + ring * 2 + pulse * 0.45;
          for (const f of [440, 480]) {
            const o = ctx.createOscillator();
            o.type = 'square';
            o.frequency.value = f;
            const am = ctx.createOscillator();
            am.frequency.value = 20;
            const ag = ctx.createGain();
            ag.gain.value = 0.5;
            const g = ctx.createGain();
            g.gain.value = 0;
            am.connect(ag).connect(g.gain);
            this.env(g, at, 0.12, 0.01, 0.35);
            o.connect(g).connect(p);
            o.start(at);
            am.start(at);
            o.stop(at + 0.45);
            am.stop(at + 0.45);
          }
        }
      }
    } else {
      // Gong clock: three slow strikes with inharmonic partials.
      for (let strike = 0; strike < 3; strike++) {
        const at = t + strike * 1.5;
        [110, 164.8, 221, 331, 487].forEach((f, i) => tone(f, at, 2.6 - i * 0.3, 0.3 / (i + 1)));
        this.thump(at, 60, 0.5, 0.2, p);
      }
    }
  }

  private chime(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [880, 1318.5, 1760, 2637].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      this.env(g, t + i * 0.14, 0.22 / (i + 1) ** 0.5, 0.01, 2.2);
      o.connect(g).connect(this.master!);
      o.start(t + i * 0.14);
      o.stop(t + i * 0.14 + 2.4);
    });
  }

  // ---------- per-frame ----------

  private cachePositions(): void {
    for (const e of this.queries.monitors.entities) {
      const i = (e.getValue(Monitor, 'camIndex') as number) - 1;
      const o = e.object3D;
      if (!o) continue;
      o.getWorldPosition((this.monitorPos[i] ??= new Vector3()));
      const p = this.humPanner[i];
      if (p) {
        p.positionX.value = this.monitorPos[i].x;
        p.positionY.value = this.monitorPos[i].y;
        p.positionZ.value = this.monitorPos[i].z;
      }
    }
    for (const e of this.queries.doors.entities) e.object3D?.getWorldPosition(this.doorPos);
    this.posReady = this.monitorPos.length >= 6;
  }

  update(delta: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.posReady) this.cachePositions();
    const now = ctx.currentTime;
    const playing = G.phase === Phase.Playing;

    // Listener follows the head.
    this.player.head.getWorldPosition(this.tmp);
    this.player.head.getWorldQuaternion(this.q);
    this.fwd.set(0, 0, -1).applyQuaternion(this.q);
    this.up.set(0, 1, 0).applyQuaternion(this.q);
    const L = ctx.listener;
    L.positionX.setTargetAtTime(this.tmp.x, now, 0.02);
    L.positionY.setTargetAtTime(this.tmp.y, now, 0.02);
    L.positionZ.setTargetAtTime(this.tmp.z, now, 0.02);
    L.forwardX.value = this.fwd.x;
    L.forwardY.value = this.fwd.y;
    L.forwardZ.value = this.fwd.z;
    L.upX.value = this.up.x;
    L.upY.value = this.up.y;
    L.upZ.value = this.up.z;

    this.ambientGain?.gain.setTargetAtTime(G.phase === Phase.Lost ? 0.0 : 0.5, now, 0.4);

    // Camera hum: audible per live monitor (the hum alerts zombies, per the design).
    for (const e of this.queries.monitors.entities) {
      const i = (e.getValue(Monitor, 'camIndex') as number) - 1;
      const on = playing && (e.getValue(Monitor, 'on') as boolean) && !(e.getValue(Monitor, 'dead') as boolean);
      this.humGain[i]?.gain.setTargetAtTime(on ? 0.05 : 0, now, 0.12);
    }

    // Crank.
    if (this.grind) {
      const held = playing && G.crankHeld;
      this.grind.whir.gain.setTargetAtTime(held ? 0.05 : 0, now, 0.1);
      this.grind.gain.gain.setTargetAtTime(held && G.crankOverSpeed ? 0.2 : 0, now, 0.05);
    }
    void delta;
    void C;
  }
}
