import { createSystem } from '@iwsdk/core';
import { GameConfig as C } from './config/gameConfig.js';
import { Monitor } from './game-components.js';
import { bus, G, Phase } from './gameState.js';

/**
 * Game flow: menu -> playing (300 s shift) -> won (6:00 AM) / lost (a zombie
 * entered the Security Room). `startShift()` fully resets the world, so one
 * poke on PLAY AGAIN restarts instantly.
 */
export class GameFlowSystem extends createSystem({
  monitors: { required: [Monitor] },
}) {
  startShift(): void {
    G.battery = C.battery.start;
    G.doorClosed = false;
    G.doorCooldown = 0;
    G.advanceRequests = 0;
    G.crankOverSpeed = false;
    G.loseRoom = -1;
    G.shiftTime = 0;
    for (const e of this.queries.monitors.entities) {
      e.setValue(Monitor, 'on', false);
      e.setValue(Monitor, 'onTime', 0);
      e.setValue(Monitor, 'dead', false);
      e.setValue(Monitor, 'seq', -1);
    }
    G.phase = Phase.Playing;
    bus.emit('start');
  }

  toMenu(): void {
    G.phase = Phase.Menu;
    G.shiftTime = 0;
    G.battery = C.battery.start;
    G.doorClosed = false;
    for (const e of this.queries.monitors.entities) {
      e.setValue(Monitor, 'on', false);
      e.setValue(Monitor, 'dead', false);
      e.setValue(Monitor, 'seq', -1);
    }
  }

  update(delta: number): void {
    if (G.phase !== Phase.Playing) return;
    const t = G.shiftTime + delta;
    G.shiftTime = t;
    if (t >= C.shiftSeconds) {
      G.shiftTime = C.shiftSeconds;
      G.phase = Phase.Won;
      bus.emit('win');
    }
  }
}
