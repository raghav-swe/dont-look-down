import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { EntityAISystem } from './ai.js';
import { AudioSystem } from './audio.js';
import { BatterySystem } from './battery.js';
import { CameraSystem } from './cameras.js';
import { CrankSystem } from './crank.js';
import { DistractionSystem } from './distraction.js';
import { DoorSystem } from './door.js';
import { GameFlowSystem } from './game.js';
import { MapHudSystem } from './mapHud.js';
import { MonitorSystem } from './monitors.js';
import { RoomSystem } from './room.js';
import { UISystem } from './ui.js';
import { chooseMode, enableLaptopMode, isHeadsetBrowser, type PlayMode } from './laptopMode.js';

async function boot(): Promise<void> {
  // Headsets go straight to native VR; the dev server already injects the
  // emulator, so only the deployed build asks "laptop or headset?".
  let mode: PlayMode = 'vr';
  if (!import.meta.env.DEV && !isHeadsetBrowser()) mode = await chooseMode();
  if (mode === 'laptop') await enableLaptopMode();

  const world = await World.create(
    document.getElementById('scene-container') as HTMLDivElement,
    projectOptions,
  );
  world.registerSystem(RoomSystem);
  world.registerSystem(BatterySystem);
  world.registerSystem(GameFlowSystem);
  world.registerSystem(EntityAISystem);
  world.registerSystem(MonitorSystem);
  world.registerSystem(CameraSystem);
  world.registerSystem(CrankSystem);
  world.registerSystem(DoorSystem);
  world.registerSystem(DistractionSystem);
  world.registerSystem(MapHudSystem);
  world.registerSystem(UISystem);
  world.registerSystem(AudioSystem);

  // Laptop mode: enter the emulated session right away.
  if (mode === 'laptop') {
    try {
      await world.launchXR();
    } catch {
      /* the "Enter XR" button is still available */
    }
  }
}

void boot();
