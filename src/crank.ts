import {
  createSystem,
  GrabSystem,
  Grabbed,
  Quaternion,
  Vector3,
  type Entity,
} from '@iwsdk/core';
import { GameConfig as C } from './config/gameConfig.js';
import { Crank, CrankHandle } from './game-components.js';
import { G, lcdFlash, Phase } from './gameState.js';

const TAU = Math.PI * 2;

/**
 * Hand crank. IWSDK's grab system detects the grip (proximity + pinch/squeeze)
 * on the handle; this system then measures how the grabbing hand orbits the
 * crank axis (z) and converts that angular speed into battery charge.
 *  - Gripping needs the head pitched down (CONTEXT.md 8.2); once held you may
 *    look back up.
 *  - Charge scales with speed up to the safe speed; above it the crank grinds
 *    and asks the AI for one global zombie advance per interval.
 */
export class CrankSystem extends createSystem({
  cranks: { required: [Crank] },
  handles: { required: [CrankHandle] },
  held: { required: [CrankHandle, Grabbed] },
}) {
  private grab!: GrabSystem;
  private side: 'left' | 'right' | null = null;
  private lastHandAngle = 0;
  private speed = 0; // smoothed rev/s
  private angle = 0;
  private overTimer = 0;
  private pivot = new Vector3();
  private hand = new Vector3();
  private fwd = new Vector3();
  private headQ = new Quaternion();

  init(): void {
    this.grab = this.world.getSystem(GrabSystem) as GrabSystem;
    this.cleanupFuncs.push(
      this.queries.held.subscribe('qualify', (e) => this.onGrab(e)),
      this.queries.held.subscribe('disqualify', () => this.onRelease()),
    );
  }

  /** Head pitch in degrees (negative = looking down). */
  private headPitchDeg(): number {
    this.player.head.getWorldQuaternion(this.headQ);
    this.fwd.set(0, 0, -1).applyQuaternion(this.headQ);
    return (Math.asin(Math.max(-1, Math.min(1, this.fwd.y))) * 180) / Math.PI;
  }

  private handAngle(entity: Entity, side: 'left' | 'right'): number {
    const obj = entity.object3D;
    if (!obj) return 0;
    obj.getWorldPosition(this.pivot);
    this.player.gripSpaces[side].getWorldPosition(this.hand);
    return Math.atan2(this.hand.y - this.pivot.y, this.hand.x - this.pivot.x);
  }

  private onGrab(entity: Entity): void {
    if (this.headPitchDeg() > C.crankRules.lookDownPitchDeg) {
      this.grab.forceRelease(entity);
      lcdFlash.show('LOOK DOWN', 'TO GRIP CRANK', '', 'warn', 1.4);
      return;
    }
    const side = this.grab.getHolderHand(entity);
    if (!side) return;
    this.side = side;
    this.lastHandAngle = this.handAngle(entity, side);
    this.speed = 0;
    this.overTimer = 0;
    G.crankHeld = true;
  }

  private onRelease(): void {
    this.side = null;
    G.crankHeld = false;
  }

  update(delta: number): void {
    if (delta <= 0) return;
    const R = C.crankRules;
    let over = false;

    for (const handle of this.queries.handles.entities) {
      const obj = handle.object3D;
      if (!obj) continue;
      let angle = obj.rotation.z;

      if (this.side && handle.hasComponent(Grabbed)) {
        const a = this.handAngle(handle, this.side);
        let d = a - this.lastHandAngle;
        if (d > Math.PI) d -= TAU;
        else if (d < -Math.PI) d += TAU;
        this.lastHandAngle = a;
        angle += d; // handle follows the hand around the axis
        const inst = Math.abs(d) / delta / TAU;
        this.speed += (inst - this.speed) * R.speedSmoothing;
      } else {
        this.speed *= Math.max(0, 1 - delta * 8);
        if (this.speed < 0.01) this.speed = 0;
      }
      obj.rotation.z = angle;
      this.angle = angle;
    }
    for (const crank of this.queries.cranks.entities) {
      crank.setValue(Crank, 'angle', this.angle);
      crank.setValue(Crank, 'speed', this.speed);
    }

    const eff = this.speed < R.minRevPerSec ? 0 : this.speed;
    if (G.phase === Phase.Playing && G.crankHeld && eff > 0) {
      const charge = R.chargePerSec * Math.min(eff / R.safeRevPerSec, 1) * delta;
      G.battery = Math.min(C.battery.start, G.battery + charge);
      over = eff > R.safeRevPerSec;
    }

    if (over) {
      this.overTimer += delta;
      if (this.overTimer >= R.advanceIntervalSec) {
        this.overTimer -= R.advanceIntervalSec;
        G.advanceRequests = G.advanceRequests + 1; // AI consumes this (step 4)
      }
      lcdFlash.show('GRINDING!', 'TOO LOUD', '', 'warn', 0.3);
    } else {
      this.overTimer = Math.max(0, this.overTimer - delta); // forgive brief dips
    }
    G.crankOverSpeed = over;
  }
}
