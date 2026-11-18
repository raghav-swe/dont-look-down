import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { EntityAISystem } from './ai.js';
import { AudioSystem } from './audio.js';
import { BatterySystem } from './battery.js';
import { CameraSystem } from './cameras.js';
import { CrankSystem } from './crank.js';
import { DoorSystem } from './door.js';
import { GameFlowSystem } from './game.js';
import { MonitorSystem } from './monitors.js';
import { RoomSystem } from './room.js';
import { UISystem } from './ui.js';

World.create(
  document.getElementById('scene-container') as HTMLDivElement,
  projectOptions,
).then((world) => {
  world.registerSystem(RoomSystem);
  world.registerSystem(BatterySystem);
  world.registerSystem(GameFlowSystem);
  world.registerSystem(EntityAISystem);
  world.registerSystem(MonitorSystem);
  world.registerSystem(CameraSystem);
  world.registerSystem(CrankSystem);
  world.registerSystem(DoorSystem);
  world.registerSystem(UISystem);
  world.registerSystem(AudioSystem);
});
