import { defineComponents } from '@iwsdk/core';
import {
  Crank,
  CrankHandle,
  DistractButton,
  DoorLever,
  Game,
  Monitor,
  SecurityDoor,
  UiButton,
  Zombie,
} from './game-components.js';

export default defineComponents([
  Monitor,
  Crank,
  CrankHandle,
  SecurityDoor,
  DoorLever,
  Game,
  Zombie,
  UiButton,
  DistractButton,
]);
