import type { Entity } from '@iwsdk/core';
import { Game } from './game-components.js';

let entity: Entity | undefined;

/** Called once by BatterySystem after it creates the singleton Game entity. */
export function bindGame(e: Entity): void {
  entity = e;
}

export const Phase = { Menu: 0, Playing: 1, Won: 2, Lost: 3 } as const;

type NumKey = 'battery' | 'doorCooldown' | 'advanceRequests' | 'phase' | 'shiftTime' | 'level' | 'loseRoom' | 'distractCooldown';
type BoolKey = 'doorClosed' | 'crankHeld' | 'crankOverSpeed';
const getN = (k: NumKey) => (entity ? (entity.getValue(Game, k) as number) : 0);
const setN = (k: NumKey, v: number) => entity?.setValue(Game, k, v);
const getB = (k: BoolKey) => (entity ? (entity.getValue(Game, k) as boolean) : false);
const setB = (k: BoolKey, v: boolean) => entity?.setValue(Game, k, v);

/** Typed view over the Game singleton (no allocation per access). */
export const G = {
  get battery() { return getN('battery'); },
  set battery(v: number) { setN('battery', v); },
  get doorCooldown() { return getN('doorCooldown'); },
  set doorCooldown(v: number) { setN('doorCooldown', v); },
  get advanceRequests() { return getN('advanceRequests'); },
  set advanceRequests(v: number) { setN('advanceRequests', v); },
  get phase() { return getN('phase'); },
  set phase(v: number) { setN('phase', v); },
  get shiftTime() { return getN('shiftTime'); },
  set shiftTime(v: number) { setN('shiftTime', v); },
  get level() { return getN('level'); },
  set level(v: number) { setN('level', v); },
  get distractCooldown() { return getN('distractCooldown'); },
  set distractCooldown(v: number) { setN('distractCooldown', v); },
  get loseRoom() { return getN('loseRoom'); },
  set loseRoom(v: number) { setN('loseRoom', v); },
  get doorClosed() { return getB('doorClosed'); },
  set doorClosed(v: boolean) { setB('doorClosed', v); },
  get crankHeld() { return getB('crankHeld'); },
  set crankHeld(v: boolean) { setB('crankHeld', v); },
  get crankOverSpeed() { return getB('crankOverSpeed'); },
  set crankOverSpeed(v: boolean) { setB('crankOverSpeed', v); },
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

/** Tiny typed event bus so systems stay decoupled. */
type Events = {
  start: [];
  win: [];
  lose: [fromRoom: number];
  knock: [];
  alert: [cam: number]; // zombie noticed the camera (2 s)
  haywire: [cam: number]; // eyes turn red (3 s)
  camDestroyed: [cam: number];
  door: [closed: boolean];
  distract: [room: number];
  ui: [];
};
type Handler<K extends keyof Events> = (...args: Events[K]) => void;
const handlers: { [K in keyof Events]?: Handler<K>[] } = {};
export const bus = {
  on<K extends keyof Events>(name: K, fn: Handler<K>): () => void {
    const list = (handlers[name] ??= []) as Handler<K>[];
    list.push(fn);
    return () => {
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    };
  },
  emit<K extends keyof Events>(name: K, ...args: Events[K]): void {
    const list = handlers[name] as Handler<K>[] | undefined;
    if (list) for (const fn of [...list]) fn(...args);
  },
};
