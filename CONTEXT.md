# CONTEXT.md — DON'T LOOK DOWN (Master Project Context)

**Status:** Final spec. All design questions are closed. Build phase.
**Event:** Meta VR Start Developer Competition 2026, **Gaming track, New Experience division**
**Hard deadline:** Nov 19, 2026 01:30 AM IST (= Nov 18, 2026 12:00 PM PST). No edits after this.
**Status (updated Nov 19, 2026):** P0 is built and deployed (Vercel), plus the distraction console, facility map HUD and laptop mode. Remaining: Levels 2 and 3 (waiting on the 2- and 3-zombie clips), the custom jump-scare clip, the Level 3 keyboard puzzle, audio tuning and Quest performance checks. See section 18 for what exists in code.
**Dev environment:** Windows PowerShell (use `;` as the command separator, not `&&`). Built with Claude Code in VS Code.
**Project root:** `D:\Coding\dont-look-down` (the folder containing `package.json`). Repo: github.com/Xhaann/dont-look-down. Hosted on Vercel (static, base `./`).

## 0. How agents must use this file

1. This file is the source of truth. Do not change anything marked FINAL. If something is unspecified, take the simplest option and record it in `DECISIONS.md`.
2. Items tagged **[DEFAULT]** are chosen values the user can change. Put every tunable number in one file, `src/config/gameConfig.ts`, never as magic numbers in systems.
3. Read order before coding: `CONTEXT.md`, then `ARCHITECTURE.md`, then `IMPLEMENTATION_PLAN.md`.
4. Build order is by priority (section 14). The game must be shippable at every stage. Never leave `main` broken.
5. Performance and reliability beat features. A smaller game that runs at 60+ fps without crashing wins over a bigger one that doesn't.

---

## 1. Competition constraints (design rules)

- **Hands only.** Zero controllers. The whole game must be completable with tracked hands. Poke for buttons, monitors and keys; pinch/grab for the crank.
- **Seated, arm's reach.** Everything the player touches is within about 2 ft (60 cm) of the seat. No locomotion.
- **Session length.** Each shift is exactly 5 minutes (300 s), well under the 10-minute guideline.
- **Performance floor:** 60 fps on Quest. Target the headset's native refresh (72/90 Hz).
- **Reliability.** The build must run consistently for judges on a fresh load. No required accounts, no network calls at runtime except loading the game's own assets.
- **Originality / IP.** Nothing may infringe third-party rights. No third-party logos, music or brand assets. Verify that Higgsfield/Seedance outputs may be used in a competition entry.
- **Judging weights (25% each):** Innovation & Creativity, Experience Design, Technical Implementation, Polish & Presentation.
- **Submission:** hosted HTTPS link, demo video under 3 minutes (real gameplay footage, not AI-generated video), Devpost form with the right track and division, honest content rating.

## 2. Game identity (FINAL)

- **Title:** Don't Look Down
- **Setting:** You are the night-shift security guard locked in the security booth of **Afton's Multispeciality Hospital** (name is FINAL, an intentional easter egg). No staff are left, only you and the "patients", who turn out to be aggressive zombies.
- **Shift:** every round lasts 300 s in all three modes.
- **Win:** survive until the shift clock reaches 6:00 AM (300 s).
- **Lose:** **any single zombie enters the Security Room.** Jump-scare, then game over with a quick restart.
- **Presentation:** diegetic only. A desk clock shows 12:00 AM to 6:00 AM across the 300 s. A desk LCD shows battery percentage. No floating HUD.

## 3. Locked tech stack and asset pipeline (FINAL)

| Area | Choice |
|---|---|
| VR framework | Meta Immersive Web SDK (`@iwsdk/core`) + Three.js |
| Language / runtime | TypeScript, Node.js (v20.19+ / v22+; dev machine runs v24.11.0), Vite |
| Scaffold options used | VR starter, TypeScript, Grabbing on, Locomotion off, Physics off (no Havok) |
| Input | WebXR hand tracking via IWSDK input; no controllers |
| Scene data | `public/scenes/main.iwsdk.scene.json` (editable in the IWSDK Scene Editor); declarative settings in `iwsdk.config.json`; systems and logic in `src/` |
| Dev loop | `npm run dev` starts Vite on `https://localhost:8081/` plus the managed Chrome for Testing window with the IWER Quest emulator and Scene Editor. Do not kill it during first-run downloads. For Quest testing, open the printed network URL on the same Wi-Fi and accept the certificate warning. |
| Hosting | Static HTTPS (GitHub Pages / Netlify / Vercel) |

### 3.1 Security Room rendering — Option C (FINAL)

- **Panorama shell:** one AI-generated equirectangular (2:1) image, target 4096×2048, fallback 2048×1024. Set as the scene background (equirectangular mapping, sRGB color space). Rotate it so the empty doorway sits to the player's side.
- **The panorama contains only the static empty room.** No desk, furniture, monitors, door or shutter. The doorway is an empty opening onto a dark hallway.
- **Real 3D objects (simple boxes with dark metal/grain materials):** desk, 6 monitor frames (3×2 grid, tap targets), console with LCD, 3D keyboard (Level 3), hand-crank, the **security door** (a slab or rolling shutter that fully covers the doorway when closed), a door lever/button on the desk, and a dark floor disc under the desk. Add a dim light matching the panorama's tint. Flicker is done by modulating the background intensity and the 3D lights together.

### 3.2 CCTV feeds (FINAL)

- **Empty room (no zombie):** `room_X_empty.webp`, one per camera, shown with the monitor shader.
- **Zombie present:** pre-generated 5-second clips (Higgsfield / Seedance 2.5), **one clip per room per zombie count: 1, 2, 3** (6 rooms × 3 = 18 clips).
- **Playback approach (FINAL): muted hardware-decoded HTML `<video>` elements used as `THREE.VideoTexture`.**
  - Encode H.264 MP4, about 640×360, audio stripped, `faststart`, short GOP for fast seeking.
  - Attributes: `muted`, `playsinline`, `preload="auto"`. Create the elements before entering VR. Prime them inside the user gesture that starts the session (call `play()` then `pause()`).
  - A clip only plays while its monitor is on AND a zombie is in that room, so at most one clip per zombie is decoding (3 in Level 1). The old "max active monitors" limit is gone (section 5).
  - Test three simultaneous clips on a real Quest early.
- **Fallback only if video proves unreliable on Quest:** reduced sprite sheets (about 320×180 at 12 fps, about 14 MB per clip), loading only active clips.
- **Clip selection:** by the zombie count in that room (1, 2 or 3). If the exact clip is missing, use the nearest lower count. The true count is always tracked in game logic. **Right now only the 1-zombie clip exists for each room** (6 clips); the 2- and 3-zombie clips are being made so Levels 2 and 3 can ship. Naming for the new ones: `camNN_<room>_z2.mp4`, `camNN_<room>_z3.mp4` in `public/assets/cctv/`.
- **Clip timing rule:** the game-side timer is authoritative. Start it with the clip. If `video.currentTime` drifts more than 0.25 s from the timer, nudge it.
- **Restart rule (FINAL, revised):** the clip restarts at 0:00 when a zombie *enters* the room while the monitor is on, and the first time you switch the monitor on during a visit. **Switching the monitor off and on again during the same visit joins the clip at 0:01** (the zombie is "already inside"), not 0:00. The visit resets when the zombie leaves the room; the next visit starts at 0:00 again. When the room becomes empty, switch the feed to the empty image. After the 3.0 s point of no return the timeline keeps running even if you switch the feed off.
- **Monitor shader (FINAL):** a GLSL fragment shader on the monitor material provides grain, scanlines, vignette, slight chroma shift, flicker, and brightness/contrast modulation (used by distractions). **No per-monitor HTML canvas.** Dead cameras show a static-noise state.

### 3.3 Asset manifest

| Asset | Count | Status |
|---|---|---|
| Empty-room images (`webp`) | 6 | Done |
| Security Room panorama | 1 | Done |
| Level 3 clue images (plate, vending machine, ward wall) | 3 | Done (see section 9) |
| Zombie clips, 1 zombie per room (`camNN_<room>_z1.mp4`) | 6 | Done (encoded: 1280x720 H.264, no audio, faststart, GOP 12) |
| Zombie clips, 2 and 3 zombies per room | 12 | Pending (being made; unlocks Levels 2 and 3) |
| Jump-scare clip: zombie leaps over the player (`public/assets/scare/zombie_jump.mp4`) | 1 | Pending (being made; the game uses it automatically if the file exists) |
| Audio (see section 11) | several | Done, synthesised in code (no files) |

**Clip generation priority:** (1) the 1-zombie clip for all 6 rooms (done), (2) the jump-scare clip, (3) the 2- and 3-zombie clips for Patient Ward, Reception and Parking, then the rest. Anything missing falls back as described in 3.2.

**Target asset layout (rename or map files to this):**
```
public/assets/panorama/security_room_360.jpg
public/assets/cctv/cam01_patient_ward_empty.webp   (cam02 janitor, cam03 reception,
public/assets/cctv/cam01_patient_ward_z1.mp4        cam04 parking, cam05 visitor_lounge,
public/assets/cctv/cam01_patient_ward_z2.mp4        cam06 canteen follow the same pattern)
public/assets/cctv/cam01_patient_ward_z3.mp4
public/assets/audio/...
```

## 4. Facility map and topology (FINAL, map v3)

The visual map is `assets/game-map.png` (version 3, "corrected architecture"). **Only the Security Room's metal door stops zombies. All other doors are open pathways.**

```json
{
  "rooms": {
    "patient_ward":   { "cam": 1, "neighbors": ["reception", "janitor", "canteen"], "distToSecurity": 2, "spawn": 1 },
    "janitor":        { "cam": 2, "neighbors": ["patient_ward"], "distToSecurity": 3 },
    "reception":      { "cam": 3, "neighbors": ["parking", "visitor_lounge", "patient_ward", "security"], "distToSecurity": 1 },
    "parking":        { "cam": 4, "neighbors": ["reception"], "distToSecurity": 2, "spawn": 2 },
    "visitor_lounge": { "cam": 5, "neighbors": ["reception", "canteen"], "distToSecurity": 2 },
    "canteen":        { "cam": 6, "neighbors": ["visitor_lounge", "patient_ward"], "distToSecurity": 3 },
    "security":       { "cam": null, "neighbors": ["reception"], "distToSecurity": 0 }
  }
}
```

- Store this as `src/data/rooms.json`. The AI reads the graph. Never hard-code room links.
- **Map v3 (supersedes v2):** Canteen connects to **both** Visitor Lounge and Patient Ward (a door between Canteen and Patient Ward). Patient Ward connects to Reception, Janitor and Canteen. Janitor is a dead end. (v2 had removed the Canteen-Ward link; that was a mistake.)
- **Spawn #1:** Patient Ward (all levels). **Spawn #2:** Parking (Levels 2 and 3).
- **Room contents:** Parking has two cars (one with a readable number plate). Reception has seats and a reception desk. Canteen has a vending machine (7 items). Patient Ward has 8 beds and a name written in blood on the wall. Security Room has 6 monitors, a desk with console, and the crank.
- **Capacity rule (FINAL, revised):** a room holds at most `game.roomCapacity` zombies; a move into a full room is blocked and the zombie stays. **Level 1 uses capacity 1** (the clips show a single zombie). Levels 2 and 3 will use capacity 3 once the 2- and 3-zombie clips exist.

## 5. The three modes (FINAL)

| | Level 1: Uneasy | Level 2: Paranoid | Level 3: Psychotic |
|---|---|---|---|
| Round time | 300 s | 300 s | 300 s |
| Zombies | 3 | 6 | 9 |
| Spawn points | #1 only | #1 and #2 | #1 and #2 |
| Max active monitors | **no limit** | **no limit** | **no limit** |
| Battery drain | 1.0x | 1.0x | **2.0x** |
| Distraction console | Unlocked | Unlocked | **Locked until the 3-question puzzle is solved** |

**Spawn schedule [DEFAULT]:** Level 1 (room capacity 1): zombies are released into Patient Ward at t=0, 20 s and 40 s, each as soon as the spawn room is free (config `game.spawnTimes`). Level 2: 3 at Patient Ward and 3 at Parking at t=0. Level 3: 3 + 3 at t=0, then the remaining 3 are released one at a time at t=20 s, 40 s and 60 s into whichever spawn room has free capacity (this is needed because two spawn rooms hold only 6 zombies under the cap).

## 6. Monitors and the 5-second timeline (FINAL)

- **Toggling:** poke a monitor in 3D space (or point at it with the hand ray and pinch) to turn its feed on or off. **There is no limit on live feeds in any level** (changed from 3/3/1); the battery drain per live monitor is the only cost.
- **Hum and hiss:** every turned-on monitor plays a spatial camera hum/hiss. With 0 monitors on, the camera bank is silent.
- **Audio consequence:** the active camera's hum is what alerts and agitates a zombie in that room.

**Timeline when a monitor is on and the room has zombie(s) (clip time = timer):**

| Time | Event |
|---|---|
| 0.0–2.0 s | Unagitated. Zombie(s) present. |
| 2.0 s | Alerted: head snaps toward the camera lens. |
| 3.0 s | Haywire trigger: eyes turn red. **Point of no return [DEFAULT].** |
| 3.0–5.0 s | Panic/frenzy for 2 seconds. |
| 5.0 s | Zombie lunges and **destroys the camera for the rest of the round**. Permanent dead static. |

- Turning the monitor off **before 3.0 s** cancels the sequence and resets the timer to 0. After 3.0 s the destruction at 5.0 s happens regardless.
- **Agitation burst (FINAL):** when a camera is destroyed, **every zombie in that room advances one room closer to the Security Room** (shortest path, respecting the capacity cap).
- A destroyed camera does not stop zombies from moving through that room. They are simply no longer visible.
- Each room runs its own independent timer.

## 7. Zombie AI (FINAL) — `EntityAISystem.ts`

No pathfinding library and no ML. A timer loop over the graph in `rooms.json`.

- **Movement tick (FINAL):** every zombie takes a movement opportunity **every 8 seconds**. Each zombie has its own 8 s timer with a random initial offset of 0–8 s **[DEFAULT]**.
- **Move roll (FINAL):** 50% move to a random connected room, 50% take one step along the shortest path toward Security. A move into a full room (3 zombies) is blocked.
- **Reception note:** because Security is a neighbor of Reception, a zombie in Reception has about a 62% chance per tick of trying to enter. The security door is the only defense (below).
- **Loud crank (FINAL):** sustained over-speed cranking makes **every zombie in the facility advance one room closer**. Limit this to at most one global advance per 3 s of continuous over-speed cranking **[DEFAULT]**, so it is not triggered every frame.
- **Camera-destroyed burst:** see section 6.
- **Room distraction (FINAL):** zombies already in that room are **frozen there for 15 s** (they skip movement ticks but still agitate cameras normally). Zombies in adjacent connected rooms move into that room on their next movement tick, subject to the cap **[DEFAULT: next tick]**.
- **Entering Security:** when a zombie's move would enter the Security Room: if the security door is **closed**, the move is blocked and a knock sound plays at the door; if **open**, the zombie enters and the player loses.
- **Randomness:** `Math.random` with an optional seed in config for debugging **[DEFAULT]**.

## 8. Battery, crank, door and distraction

### 8.1 Battery **[DEFAULT, tunable in gameConfig.ts]**

- Starts at 100. Continuous drain per second: idle 0.10, plus 0.08 per active monitor, plus 0.12 while the security door is closed. Level 3 multiplies all continuous drain by 2.0.
- One-time costs: using a distraction costs 4, operating the security door costs 2.
- **At 0:** all monitors are forced off and cannot be turned on, the distraction console stops working, and the security door fails open. The player can recover by cranking.

### 8.2 Hand-crank with look-down requirement (FINAL)

- The player **cannot grab the crank while looking up at the monitors.** They must tilt their head down so the crank is within view (head pitch below a threshold, about -35° **[DEFAULT]**) to grip it.
- Once held, the player may look back up and keep rotating their hand to recharge.
- Detect rotation as the hand's angular velocity around the crank axis. Charge rate scales with speed up to the safe speed (about 1.2 rev/s **[DEFAULT]**). Above the safe speed, the crank makes loud grinding noise and triggers the global advance in section 7.
- **Fallback if rotation tracking is unreliable:** accept pinch and circular drag with generous tolerance.

### 8.3 Security door (FINAL: only door that matters)

- Operated by a lever or button on the desk. Closed means it fully covers the doorway and blocks entry. Open means the hallway is visible.
- **No cooldown** (changed from 30 s). You may operate it freely; each operation costs battery (8.1) and a closed door drains battery for as long as it stays shut, so holding it closed all shift will exhaust the battery. It rolls up/down in 0.6 s (rolling-shutter animation).

### 8.4 Room distractions

- **Per-room buttons:** a desk console has one button per room (1 WARD, 2 JANITOR, 3 RECEPT, 4 PARKING, 5 LOUNGE, 6 CANTEEN). Pressing one plays that room's diegetic soundmaker (intercom: Ward and Parking; gong clock: Janitor and Lounge; ringing phone: Reception and Canteen), spatialised at that monitor.
- The room's feed rapidly modulates contrast and brightness (with the CCTV grain) for 6 s, faking flickering overhead lights without extra renders (visible when that monitor is on).
- Zombies already in that room freeze there for 15 s; zombies in connected rooms are drawn into it on their next movement tick (subject to capacity).
- **Cooldown: 60 seconds on the whole console.** After using any room's button, no room's button works for 1 minute (the console shows WAIT n s and dims). Plus the 4 battery cost in 8.1. Independent from the door. Unlocked in Levels 1 and 2; locked in Level 3 until the puzzle (section 9).

## 9. Level 3 exclusive: clues and control console (FINAL)

- The Distraction console is **locked** at the start of a Level 3 shift.
- **Clues** are visible only by inspecting the CCTV feeds (one monitor at a time, 2x drain). They are embedded in the room images:

| # | Room | Question | Answer |
|---|---|---|---|
| 1 | Canteen | How many snacks are in the canteen vending machine? | `7` |
| 2 | Parking | What is the number plate of the car in the parking lot? | **TODO (user): copy the exact plate text from the parking image into `gameConfig.ts`** |
| 3 | Patient Ward | What is the patient's name written in blood on the ward wall? | `bonnie` |

- **Clue legibility rule:** the clue must be readable in the empty-room feed. If it is not visible in the zombie clips, it is acceptable that it can only be read while the room is empty.
- **Console:** a 3D keyboard with a small green LCD on the desk. The player pokes large keys (A–Z, 0–9, Backspace, Enter) with a 150 ms debounce **[DEFAULT]**. Answers are case-insensitive and ignore spaces and hyphens. The LCD shows the current question and the typed input.
- A wrong answer shows "INCORRECT" with a 3 s input lockout and no other penalty **[DEFAULT]**. Solving all 3 unlocks the Distraction console for the rest of the shift.

## 10. Hand interaction summary

| Interaction | Gesture |
|---|---|
| Toggle monitor, press buttons/lever, type keys | Poke (index fingertip) |
| Operate crank | Pinch/grab handle, rotate |
| Start game, select level | Poke on a desk-mounted level-select panel |

## 11. Audio **[DEFAULT]**

WebAudio, spatialized, all original or properly licensed. No copyrighted music. Required cues: ambient room tone, camera hum/hiss, crank grinding, door/shutter slam, knock on the door, distraction soundmakers (intercom, phone, gong clock), zombie alert and haywire sounds, jump-scare sting, win chime at 6:00 AM.

## 12. First five minutes and UX **[DEFAULT]**

- Start in a dim booth with a desk-mounted **level-select panel** (Uneasy / Paranoid / Psychotic) and a Start Shift button.
- Teach by doing: during the first 20 seconds the desk shows short diegetic prompts (poke a monitor, look down to the crank, pull the door lever). No walls of text.
- Quick restart after losing, in one poke (PLAY AGAIN). A MAIN MENU button returns to level select.
- **Facility map HUD:** a map board on a pole at the desk's front-left corner. It shows the floor plan, each camera's state (live / off / destroyed) and the Security Room door. It never shows zombie positions.
- **Laptop mode:** the deployed site opens on a chooser (Meta Quest / VR headset vs Laptop / mouse). Laptop loads IWSDK's IWER emulator and its on-screen controllers so the game can be played with a mouse. Headset browsers skip the chooser.
- Add comfort vignette on jump-scares only. Keep the jump-scare moderate and avoid gore (honest content rating). On a loss the game plays `public/assets/scare/zombie_jump.mp4` (zombie leaping over the player) head-locked with a red flash and sting; if that file is missing it falls back to a clip of the room the zombie came from.

## 13. Performance budget

- Minimum 60 fps on Quest. No physics engine. No real-time shadows. Keep dynamic lights to 2 or fewer. Few draw calls: simple boxes and shared materials.
- Panorama is the biggest static texture. If memory becomes a problem, drop it to 2048×1024.
- Dispose textures and video elements that are not in use.
- Profile on a real Quest as early as possible, not only in IWER.

## 14. Build priority and scope guard

| Priority | Scope |
|---|---|
| **P0 (must ship) DONE** | Level 1 full loop: panorama room, 3D desk and 6 monitors with shader, monitor toggle, battery, crank, security door, zombie AI, 5-second timeline with at least the 1-zombie clips, win/lose, restart, level select, core audio |
| **P1** | Distraction console (DONE). Level 2 (6 zombies, second spawn, capacity 3): waiting on the 2- and 3-zombie clips |
| **P2** | Level 3: 2x drain, keyboard/LCD clue puzzle, locked distraction console (the 1-monitor limit was dropped) |
| **P3** | 2- and 3-zombie clip variants, custom jump-scare clip, polish, audio tuning, demo prep (README done) |

**Scope guard:** if Level 3 is not stable by the feature freeze, ship it hidden or marked "coming soon" in the level select. Never let an unfinished mode break P0.

## 15. Submission checklist

- [ ] Hosted HTTPS link loads cleanly from a fresh browser and a different account
- [ ] Runs at 60+ fps on a real Quest, hands-only start to finish
- [ ] Demo video under 3 minutes of real gameplay footage, strongest 15 seconds first
- [ ] Devpost form: Gaming track, New Experience division, honest description
- [ ] Higgsfield/Seedance terms checked for competition use
- [ ] No third-party logos, music or brand assets (the "Afton's" name stays by the user's decision)
- [ ] Content rating chosen honestly
- [ ] Submitted early (internal target Nov 19 00:30 IST), then updated only if safe

## 16. Out of scope

Multiplayer, locomotion, controllers, passthrough/mixed reality, physics engine, user accounts, runtime network calls, long-term save data.

## 17. Decisions log (all FINAL unless tagged DEFAULT)

| Decision | Result |
|---|---|
| Track / division | Gaming, New Experience |
| Stack | IWSDK + Three.js, TypeScript, Vite |
| Security Room | Option C: AI 360 panorama (empty room only) + real 3D desk, monitors, console, crank, door |
| Video | Muted hardware-decoded video elements; sprite sheets only as a fallback |
| CCTV effects | GLSL shader, not canvas |
| AI | 8 s movement tick, 50/50 random vs closer; camera-destroy and loud-crank advance zombies; distraction freezes 15 s and pulls neighbors |
| Doors | Only the Security Room metal door blocks zombies |
| Lose condition | Any zombie enters the Security Room |
| Level 3 clues | Kept: vending machine (7), car plate, name in blood (bonnie) |
| Hospital name | "Afton's Multispeciality Hospital", final |
| Map | v3 (Canteen connects to Visitor Lounge AND Patient Ward) |
| Monitor limits | Removed in all levels |
| Door cooldown | Removed; closing costs battery |
| Distraction | Per-room buttons, 60 s console-wide cooldown, 4 battery, 6 s flicker, 15 s freeze |
| Clips | 6 clips (1 zombie per room) now; 2/3-zombie clips and a jump-scare clip coming |
| Clip rejoin | Re-watching the same visit joins at 0:01, first sighting at 0:00 |
| Room capacity | 1 in Level 1; 3 in Levels 2 and 3 |
| Hosting | Vercel (static); laptop mode via IWER emulator chooser |

## 18. Implementation status (code map)

Everything below is in `src/` and is tuned from `src/config/gameConfig.ts`.

| Area | File | Notes |
|---|---|---|
| Room, desk, monitor wall, crank, door, lever | `room.ts`, `roomBox.ts` | Panorama projected onto a real box room (GLSL); doorway slab fitted from photo coordinates |
| Monitor toggle + CRT power-on | `monitors.ts`, `cctvShader.ts` | Poke or ray; no feed limit; distraction flicker modulates brightness/contrast |
| Zombie AI | `ai.ts`, `rooms.ts`, `data/rooms.json` | 8 s ticks, 50/50 random vs step toward Security, capacity, door blocks/knocks, open door = loss, distraction freeze/lure, crank advance |
| Camera timeline + clips | `cameras.ts` | 2 s alert, 3 s haywire (no return), 5 s destroy + burst; muted H.264 `VideoTexture`s; 0:00 first sighting, 0:01 rejoin |
| Battery + desk LCD | `battery.ts`, `lcd.ts` | Drain idle + per live monitor + door closed; 0% kills feeds and opens door |
| Crank | `crank.ts` | IWSDK grab proximity, own rotation tracking, look-down rule, over-speed grinding + global advance |
| Door | `door.ts` | Lever, rolling shutter, no cooldown, battery cost |
| Distractions | `distraction.ts` | Per-room buttons, 60 s console cooldown |
| Map HUD | `mapHud.ts` | Floor plan with camera/door state, no zombie positions |
| Game flow + UI | `game.ts`, `ui.ts` | Menu, 300 s shift, win/lose, restart, desk clock, jump scare (custom clip optional) |
| Audio | `audio.ts` | All synthesised (WebAudio) |
| Laptop mode | `laptopMode.ts`, `index.ts` | Chooser + IWER emulator loaded on demand |

**Still to do:** Level 2 and 3 configs (6 and 9 zombies, second spawn, capacity 3) as soon as the 2- and 3-zombie clips exist; Level 3 keyboard/clue puzzle and locked distraction console; drop in `zombie_jump.mp4`; Quest performance and comfort pass; audio tuning.
