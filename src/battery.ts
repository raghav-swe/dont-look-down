import { createSystem } from '@iwsdk/core';
import { GameConfig as C } from './config/gameConfig.js';
import { Game, Monitor } from './game-components.js';
import { bindGame, G, lcdFlash, Phase } from './gameState.js';
import { Lcd } from './lcd.js';

/**
 * Owns the Game singleton and the desk LCD. Drains the battery (idle + per
 * active monitor + door closed), forces monitors off and the door open at 0,
 * and renders the status readout (or a short flash message) on the LCD.
 */
export class BatterySystem extends createSystem({
  monitors: { required: [Monitor] },
}) {
  private lcd!: Lcd;
  private lines: [string, string, string] = ['', '', ''];

  init(): void {
    const e = this.world.createEntity();
    e.addComponent(Game, { battery: C.battery.start });
    bindGame(e);
    this.lcd = new Lcd(this.world);
  }

  update(delta: number): void {
    const B = C.battery;
    let active = 0;
    for (const e of this.queries.monitors.entities) {
      if (e.getValue(Monitor, 'on')) active++;
    }

    let battery = G.battery;
    const playing = G.phase === Phase.Playing;
    if (playing && battery > 0) {
      const drain =
        (B.idlePerSec +
          B.perMonitorPerSec * active +
          (G.doorClosed ? B.doorClosedPerSec : 0)) *
        B.drainMultiplier;
      battery = Math.max(0, battery - drain * delta);
      G.battery = battery;
    }

    if (playing && battery <= 0) {
      // Power out: every feed dies and the shutter fails open.
      for (const e of this.queries.monitors.entities) {
        if (e.getValue(Monitor, 'on')) {
          e.setValue(Monitor, 'on', false);
          e.setValue(Monitor, 'onTime', 0);
        }
      }
      G.doorClosed = false;
    }

    this.renderLcd(delta, battery, active);
  }

  private renderLcd(delta: number, battery: number, active: number): void {
    if (lcdFlash.left > 0) {
      lcdFlash.left -= delta;
      this.lcd.show(lcdFlash.lines, lcdFlash.tone);
      return;
    }
    const L = this.lines;
    if (G.phase !== Phase.Playing) {
      L[0] = G.phase === Phase.Won ? 'SHIFT OVER' : G.phase === Phase.Lost ? 'BREACH' : "AFTON'S";
      L[1] = G.phase === Phase.Won ? '6:00 AM' : G.phase === Phase.Lost ? 'FACILITY LOST' : 'SECURITY';
      L[2] = G.phase === Phase.Menu ? 'PRESS START' : 'PLAY AGAIN?';
      this.lcd.show(L, G.phase === Phase.Lost ? 'warn' : 'ok');
      return;
    }
    if (battery <= 0) {
      L[0] = 'NO POWER';
      L[1] = 'CRANK TO RESTORE';
      L[2] = '';
      this.lcd.show(L, 'warn');
      return;
    }
    const pct = Math.ceil(battery);
    L[0] = `BATT ${pct}%`;
    L[1] = `FEEDS ${active}/${C.monitors.maxActive}`;
    const cd = G.doorCooldown;
    L[2] = `DOOR ${G.doorClosed ? 'CLOSED' : 'OPEN'}${cd > 0 ? ` ${Math.ceil(cd)}s` : ''}`;
    this.lcd.show(L, battery < 20 ? 'warn' : 'ok');
  }
}
