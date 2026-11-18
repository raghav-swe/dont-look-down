import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { BatterySystem } from './battery.js';
import { CrankSystem } from './crank.js';
import { DoorSystem } from './door.js';
import { MonitorSystem } from './monitors.js';
import { RoomSystem } from './room.js';

World.create(
  document.getElementById('scene-container') as HTMLDivElement,
  projectOptions,
).then((world) => {
  world.registerSystem(RoomSystem);
  world.registerSystem(BatterySystem);
  world.registerSystem(MonitorSystem);
  world.registerSystem(CrankSystem);
  world.registerSystem(DoorSystem);
});
