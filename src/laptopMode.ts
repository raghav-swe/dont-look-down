/**
 * Laptop mode: no headset needed. Loads IWER (the same WebXR emulator IWSDK uses
 * in development) plus its on-screen UI, so a mouse can drive a virtual Quest 3,
 * its headset and its two controllers. Loaded on demand so headset players never
 * download it.
 */
export async function enableLaptopMode(): Promise<void> {
  const [{ XRDevice, metaQuest3 }, { DevUI }] = await Promise.all([
    import('iwer'),
    import('@iwer/devui'),
  ]);
  const device = new XRDevice(metaQuest3);
  device.installRuntime({ forceInstall: true });
  device.installDevUI(DevUI);
}

const QUEST_UA = /OculusBrowser|Quest/i;

/** True when the page is already running inside a headset browser. */
export function isHeadsetBrowser(): boolean {
  return QUEST_UA.test(navigator.userAgent);
}

export type PlayMode = 'vr' | 'laptop';

/** Full-screen "how are you playing?" chooser shown before the game boots. */
export function chooseMode(): Promise<PlayMode> {
  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.id = 'mode-chooser';
    root.innerHTML = `
      <style>
        #mode-chooser{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;
          background:radial-gradient(ellipse at center,#0b1a10 0%,#030705 70%);color:#9fe8b4;font-family:ui-monospace,Consolas,monospace;padding:24px;box-sizing:border-box}
        #mode-chooser .box{max-width:760px;width:100%;text-align:center}
        #mode-chooser h1{margin:0 0 6px;font-size:clamp(28px,6vw,54px);letter-spacing:.08em;color:#44ff66;text-shadow:0 0 18px #1f9a3d}
        #mode-chooser .sub{margin:0 0 4px;opacity:.85;font-size:clamp(13px,2.4vw,17px)}
        #mode-chooser .tag{margin:0 0 28px;opacity:.6;font-size:13px}
        #mode-chooser .row{display:flex;gap:16px;flex-wrap:wrap;justify-content:center}
        #mode-chooser button{flex:1 1 280px;cursor:pointer;background:#0b1f12;color:#d8ffe4;border:2px solid #2c8a4a;border-radius:6px;
          padding:22px 16px;font:inherit;font-weight:700;font-size:clamp(16px,3vw,22px);text-align:center}
        #mode-chooser button:hover,#mode-chooser button:focus-visible{border-color:#7dffa0;background:#11331c;outline:none}
        #mode-chooser button small{display:block;margin-top:8px;font-weight:400;font-size:13px;opacity:.75;line-height:1.4}
        #mode-chooser .help{margin-top:22px;font-size:12.5px;opacity:.6;line-height:1.5}
      </style>
      <div class="box">
        <h1>DON'T LOOK DOWN</h1>
        <p class="sub">AFTON'S MULTISPECIALITY HOSPITAL &mdash; NIGHT SHIFT</p>
        <p class="tag">How are you playing?</p>
        <div class="row">
          <button id="mode-vr">META QUEST / VR HEADSET
            <small>Native WebXR, hands only. Open this page in the Quest Browser.</small></button>
          <button id="mode-laptop">LAPTOP / MOUSE
            <small>No headset. A virtual Quest and its controllers are shown on screen and you drive them with the mouse.</small></button>
        </div>
        <p class="help">Laptop tip: use the on-screen controller panels or drag the controller gizmos, then press
          the trigger to poke / select. Tilt the virtual head down to reach the crank.</p>
      </div>`;
    document.body.appendChild(root);
    const done = (m: PlayMode) => {
      root.remove();
      resolve(m);
    };
    root.querySelector('#mode-vr')?.addEventListener('click', () => done('vr'));
    root.querySelector('#mode-laptop')?.addEventListener('click', () => done('laptop'));
  });
}
