import {
  createSystem,
  Hovered,
  Pressed,
  type Entity,
  type ShaderMaterial,
  type Mesh,
} from '@iwsdk/core';
import { GameConfig as C } from './config/gameConfig.js';
import { Monitor } from './game-components.js';
import { G, lcdFlash, Phase } from './gameState.js';

/**
 * Step 2: poke (or ray-point) a monitor to switch its feed on/off, with a CRT
 * power-on/off animation, the active-monitor limit and a "MAX FEEDS" message
 * on the desk LCD. Dead (destroyed) cameras can never be switched on.
 */
export class MonitorSystem extends createSystem({
  monitors: { required: [Monitor] },
  pressed: { required: [Monitor, Pressed] },
}) {
  private mats = new Map<number, ShaderMaterial>();

  init(): void {
    this.cleanupFuncs.push(
      this.queries.pressed.subscribe('qualify', (entity) => this.toggle(entity)),
    );
  }

  /** Number of monitors currently switched on. */
  activeCount(): number {
    let n = 0;
    for (const e of this.queries.monitors.entities) {
      if (e.getValue(Monitor, 'on')) n++;
    }
    return n;
  }

  private toggle(entity: Entity): void {
    if (G.phase !== Phase.Playing) return;
    if (entity.getValue(Monitor, 'dead')) return;
    if (entity.getValue(Monitor, 'on')) {
      entity.setValue(Monitor, 'on', false);
      entity.setValue(Monitor, 'onTime', 0);
      return;
    }
    if (G.battery <= 0) {
      lcdFlash.show('NO POWER', 'CRANK TO RESTORE', '', 'warn');
      return;
    }
    if (this.activeCount() >= C.monitors.maxActive) {
      lcdFlash.show('MAX FEEDS', `LIMIT ${C.monitors.maxActive}`, '', 'warn');
      return;
    }
    entity.setValue(Monitor, 'on', true);
    entity.setValue(Monitor, 'onTime', 0);
  }

  private materialFor(entity: Entity): ShaderMaterial | undefined {
    let m = this.mats.get(entity.index);
    if (!m) {
      const screen = entity.object3D?.getObjectByName('Screen') as Mesh | undefined;
      m = screen?.material as ShaderMaterial | undefined;
      if (m) this.mats.set(entity.index, m);
    }
    return m;
  }

  update(delta: number, time: number): void {
    const step = delta / C.shader.powerSeconds;
    for (const e of this.queries.monitors.entities) {
      const m = this.materialFor(e);
      if (!m) continue;
      const u = m.uniforms;
      const on = e.getValue(Monitor, 'on') as boolean;
      const dead = e.getValue(Monitor, 'dead') as boolean;
      if (on) e.setValue(Monitor, 'onTime', (e.getValue(Monitor, 'onTime') as number) + delta);
      const target = on ? 1 : 0;
      let p = u.uPower.value as number;
      p = p < target ? Math.min(target, p + step) : Math.max(target, p - step * 1.6);
      u.uPower.value = p;
      u.uTime.value = time;
      u.uStatic.value = dead ? 1 : 0;
      // A dead camera shows static even though it can't be switched on.
      if (dead && p < 1) u.uPower.value = Math.min(1, p + step);
      u.uHover.value = e.hasComponent(Hovered) ? 1 : 0;
    }
  }
}
