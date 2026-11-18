import type { Entity } from '@iwsdk/core';
import { Game } from './game-components.js';

let entity: Entity | undefined;

/** Called once by BatterySystem after it creates the singleton Game entity. */
export function bindGame(e: Entity): void {
  entity = e;
}

const num = (k: 'battery' | 'doorCooldown' | 'advanceRequests') => ({
  get: () => (entity ? (entity.getValue(Game, k) as number) : 0),
  set: (v: number) => entity?.setValue(Game, k, v),
});
const bool = (k: 'doorClosed' | 'crankHeld' | 'crankOverSpeed') => ({
  get: () => (entity ? (entity.getValue(Game, k) as boolean) : false),
  set: (v: boolean) => entity?.setValue(Game, k, v),
});
const b = num('battery');
const dc = num('doorCooldown');
const ar = num('advanceRequests');
const door = bool('doorClosed');
const held = bool('crankHeld');
const over = bool('crankOverSpeed');

/** Typed view over the Game singleton (no allocation per access). */
export const G = {
  get battery() { return b.get(); },
  set battery(v: number) { b.set(v); },
  get doorCooldown() { return dc.get(); },
  set doorCooldown(v: number) { dc.set(v); },
  get advanceRequests() { return ar.get(); },
  set advanceRequests(v: number) { ar.set(v); },
  get doorClosed() { return door.get(); },
  set doorClosed(v: boolean) { door.set(v); },
  get crankHeld() { return held.get(); },
  set crankHeld(v: boolean) { held.set(v); },
  get crankOverSpeed() { return over.get(); },
  set crankOverSpeed(v: boolean) { over.set(v); },
};

/** Short LCD messages ("MAX FEEDS", "LOOK DOWN"...) that override the status readout. */
export const lcdFlash = {
  lines: ['', '', ''] as [string, string, string],
  tone: 'ok' as 'ok' | 'warn',
  left: 0,
  show(l1: string, l2 = '', l3 = '', tone: 'ok' | 'warn' = 'warn', seconds = 1.6): void {
    this.lines[0] = l1;
    this.lines[1] = l2;
    this.lines[2] = l3;
    this.tone = tone;
    this.left = seconds;
  },
};
