import { defineComponents } from '@iwsdk/core';
import { Crank, CrankHandle, DoorLever, Game, Monitor, SecurityDoor } from './game-components.js';

export default defineComponents([
  Monitor,
  Crank,
  CrankHandle,
  SecurityDoor,
  DoorLever,
  Game,
]);
