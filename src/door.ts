import { createSystem, MathUtils, Pressed, type Entity } from '@iwsdk/core';
import { GameConfig as C } from './config/gameConfig.js';
import { DoorLever, SecurityDoor } from './game-components.js';
import { bus, G, lcdFlash, Phase } from './gameState.js';

/**
 * Security door: a lever on the desk rolls the shutter down/up. Its own 30 s
 * cooldown, costs battery per operation, and it fails open at 0 battery.
 */
export class DoorSystem extends createSystem({
  doors: { required: [SecurityDoor] },
  levers: { required: [DoorLever] },
  pressed: { required: [DoorLever, Pressed] },
}) {
  private open = 1; // 0 closed .. 1 open (animated)

  init(): void {
    this.cleanupFuncs.push(
      this.queries.pressed.subscribe('qualify', () => this.operate()),
    );
  }

  private operate(): void {
    if (G.phase !== Phase.Playing) return;
    if (G.battery <= 0) {
      lcdFlash.show('NO POWER', 'DOOR DEAD', '', 'warn');
      return;
    }
    if (G.doorCooldown > 0) {
      lcdFlash.show('DOOR BUSY', `${Math.ceil(G.doorCooldown)}s`, '', 'warn');
      return;
    }
    G.doorClosed = !G.doorClosed;
    bus.emit('door', G.doorClosed);
    G.doorCooldown = C.doorRules.cooldownSec;
    G.battery = Math.max(0, G.battery - C.battery.doorOperationCost);
  }

  update(delta: number): void {
    const R = C.doorRules;
    if (G.doorCooldown > 0) G.doorCooldown = Math.max(0, G.doorCooldown - delta);

    const target = G.doorClosed ? 0 : 1;
    const step = delta / R.animSec;
    this.open = this.open < target ? Math.min(target, this.open + step) : Math.max(target, this.open - step);
    const scaleY = MathUtils.lerp(1, R.openScaleY, this.open);

    for (const door of this.queries.doors.entities) {
      door.setValue(SecurityDoor, 'closed', G.doorClosed);
      door.setValue(SecurityDoor, 'openAmount', this.open);
      if (door.object3D) door.object3D.scale.y = scaleY;
    }
    for (const lever of this.queries.levers.entities) {
      const stick = (lever as Entity).object3D?.getObjectByName('LeverStick');
      if (stick) {
        stick.rotation.z = MathUtils.lerp(
          MathUtils.degToRad(-20),
          MathUtils.degToRad(20),
          this.open,
        );
      }
    }
  }
}
