# Don't Look Down

A hands-only, seated VR horror game for Meta Quest, built with the
[Meta Immersive Web SDK](https://developers.meta.com/horizon/develop/web/immersive-web-sdk/) (IWSDK) and Three.js.

You are the night-shift security guard at **Afton's Multispeciality Hospital**,
locked in the security booth. The "patients" are not patients any more. You have
five minutes (a 300 second shift, 12:00 AM to 6:00 AM) to keep every one of them
out of your room.

> Submission for the Meta VR Start Developer Competition 2026, Gaming track,
> New Experience division.

## How to play

You never leave your seat. Everything you touch is on the desk or the wall in
front of you, and the whole game is played with tracked hands (no controllers).

| Goal | Rule |
|---|---|
| **Win** | Survive until the desk clock reads 6:00 AM (300 s). |
| **Lose** | Any single zombie enters the Security Room. |

**Watch the cameras.** Six CCTV monitors cover the hospital: Patient Ward,
Janitor's Closet, Reception, Parking, Visitor Lounge and Canteen. Poke (or point
at and pinch) a monitor to switch its feed on or off. There is no limit on live
feeds, but each one drains the battery.

**Don't stare too long.** A live camera makes noise. If a zombie is in a room
you are watching, it notices the camera after 2 seconds, goes into a frenzy at
3 seconds (the point of no return) and wrecks the camera at 5 seconds. A
destroyed camera shows static for the rest of the shift, and every zombie that
was in that room moves one room closer to you. Switch the feed off before the
3 second mark and nothing happens.

**Keep the power up.** Every feed, the door and the idle booth drain the
battery shown on the desk LCD. At 0% the cameras die and the door opens.

- **Hand crank** (desk, front edge): look down so the crank is in view, grab it
  and turn. Faster turning charges faster, up to a safe speed. Crank too hard and
  it grinds loudly, and the noise pulls every zombie in the building closer.
- **Distraction console** (desk, behind the lever): one button per room. It rings
  that room's intercom, phone or gong clock, makes its camera flicker, freezes any
  zombie already there for 15 seconds and draws neighbouring zombies in. Each use
  costs a little battery, and the whole console then waits **one minute** before
  any room's button works again.
- **Facility map** (a board on a pole at the desk's front-left corner): shows the
  floor plan, which cameras are live, off or destroyed, and the state of the
  security door. It does not show the zombies.
- **Door lever** (desk, left): rolls the security shutter down or up. A closed
  shutter stops zombies at the door (you will hear them knock) but drains
  battery for as long as it stays shut, and each operation costs a little too.
  There is no cooldown: keep it closed if you dare, and watch the battery.

**Zombies** wander the hospital along its real floor plan. Each one gets a move
every 8 seconds: half the time a random neighbouring room, half the time one
step towards you. Reception is the last room before the Security Room, so that
is where the shutter matters most. The canteen connects to both the visitor
lounge and the patient ward.

### Play on a laptop

Open the site on a computer and pick **LAPTOP / MOUSE** on the first screen.
The game loads IWSDK's Quest emulator (IWER): a virtual Quest 3 with its headset
and both controllers drawn on screen, which you drive with the mouse. Use the
controller panels (or drag the controller gizmos) and press the trigger to poke
and select; tilt the virtual head down to reach the crank. On a Quest, or in any
headset browser, the game skips this screen and starts native VR.

### Controls

| Action | Gesture |
|---|---|
| Switch a monitor on/off, press the door lever, distraction buttons, menu buttons | Poke with the index finger, or point and pinch |
| Operate the crank | Pinch the handle (head pitched down) and turn |
| Start / restart | Poke **START SHIFT** / **PLAY AGAIN** on the terminal above the desk |

### Levels

| Level | Status |
|---|---|
| **Uneasy** (3 zombies) | Playable |
| Paranoid | Coming soon (needs the 2-zombie and 3-zombie room clips) |
| Psychotic | Coming soon |

## Run it

Requires Node 20.19+ or 22.12+.

```sh
npm install
npm run dev        # dev server + managed browser with the IWER Quest emulator
npm run typecheck
npm run build      # static site in dist/
npm run preview
```

The dev server runs on `https://localhost:8081/` (accept the local certificate
warning) and already includes the emulator, so the laptop/headset chooser is
only shown in the deployed build. To try it on a headset, open the network URL printed by
`npm run dev` on a Quest on the same Wi-Fi.

## Deploy

The build is a static site (`dist/`) and works on any static host over HTTPS.
`vite.config.ts` uses a relative base (`./`), so it works at a domain root
(for example Vercel) and from a subpath.

On Vercel: import the repository, framework preset **Vite**, build command
`npm run build`, output directory `dist`.

## Tech

- IWSDK (`@iwsdk/core`) with Three.js, TypeScript and Vite
- ECS systems: zombie AI, camera timeline, battery, crank, door, UI, audio
- The Security Room is an AI-generated 360 panorama projected onto a real box
  room (custom GLSL box projection), with real 3D desk, monitor wall, crank, lever
  and security shutter in front of it
- CCTV monitors use a custom GLSL shader: grain, scanlines, vignette, chroma
  shift, flicker, CRT power-on, haywire tint and dead-camera static
- Zombie feeds are muted, hardware-decoded H.264 `<video>` elements used as
  `VideoTexture`s; the game timer drives them
- All audio is synthesised at runtime with WebAudio (no audio files)
- No network calls at runtime except loading the game's own assets

## Project layout

```
iwsdk.config.json        project config (scene, XR features, emulator)
src/config/gameConfig.ts every tunable number: timings, battery, crank, layout
src/data/rooms.json      hospital floor plan the zombies walk
src/ai.ts                EntityAISystem (zombie movement)
src/cameras.ts           5 s zombie timeline + video clips
src/monitors.ts          monitor toggle, power-on, flicker
src/cctvShader.ts        monitor GLSL
src/battery.ts           battery, desk LCD
src/crank.ts, door.ts    crank and shutter
src/distraction.ts       per-room distraction console
src/mapHud.ts            facility map board
src/game.ts, ui.ts       game flow, terminal, clock, jump scare
src/audio.ts             synthesised sound
src/room.ts, roomBox.ts  room, desk, monitor wall, panorama box projection
public/assets/           panorama, CCTV stills, zombie clips
                         (optional: scare/zombie_jump.mp4 plays on a loss)
assets/                  original source images and clips
CONTEXT.md               design spec
```

Tuning the game (zombie speed, battery drain, crank speed, number of zombies,
room size) is done in `src/config/gameConfig.ts`.

## Assets and credits

- The panorama, the six CCTV room images and the six zombie clips are
  AI-generated for this project.
- Music and sound effects are generated in code. There are no third-party logos,
  music or brand assets. "Afton's" is an intentional easter egg.

## Known limitations

- Levels 2 and 3 are not built yet; their buttons say "Coming soon".
- The monitors are about 2.2 m away, so most are out of arm's reach from a
  seated position. The intended way to reach them is the hand ray: point at a
  monitor and pinch.
- Performance and comfort have been checked in the IWER emulator only. The
  CCTV stills are 2560x1440 and the zombie feeds are 720p, which may need
  trimming on Quest hardware.

## Content

Horror theme: zombies, blood in the environment art, and a jump scare when a
shift is lost.
