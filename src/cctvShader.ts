import { DataTexture, PlaneGeometry, ShaderMaterial, SRGBColorSpace, type Texture } from '@iwsdk/core';
import { GameConfig } from './config/gameConfig.js';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/**
 * CCTV monitor shader (CONTEXT.md 3.2): grain, scanlines, vignette, slight
 * chroma shift, flicker, brightness/contrast modulation, CRT power-on, and a
 * static-noise state for dead cameras. One shared geometry, one material per
 * monitor (each has its own power/time state).
 */
const FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform sampler2D uVid;
uniform float uUseVid;      // 1 = show the zombie clip instead of the empty-room still
uniform float uHaywire;     // 1 = zombie frenzy: red tint + jitter
uniform float uAlert;       // brief pulse when the zombie notices the camera
uniform float uHasTex;
uniform float uTime;
uniform float uPower;       // 0 = off, 1 = fully on (animated by MonitorSystem)
uniform float uBrightness;  // distraction modulation hooks
uniform float uContrast;
uniform float uStatic;      // 1 = dead camera static
uniform float uHover;       // pointer hover lift
uniform float uSeed;
uniform float uGrain;
uniform float uScan;
uniform float uVignette;
uniform float uChroma;
uniform float uFlicker;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  vec2 uv = vUv;

  // Haywire: horizontal tearing.
  float jit = (hash(vec2(floor(uv.y * 90.0), floor(uTime * 30.0))) - 0.5) * 0.02 * uHaywire;
  uv.x += jit;

  // Chroma shift grows toward the edges (and with haywire).
  vec2 fromC = uv - 0.5;
  float ca = (uChroma + 0.004 * uHaywire) * (0.4 + dot(fromC, fromC) * 3.0);
  vec3 col;
  if (uUseVid > 0.5) {
    col = vec3(
      texture2D(uVid, uv + vec2(ca, 0.0)).r,
      texture2D(uVid, uv).g,
      texture2D(uVid, uv - vec2(ca, 0.0)).b
    );
  } else {
    col = vec3(
      texture2D(uTex, uv + vec2(ca, 0.0)).r,
      texture2D(uTex, uv).g,
      texture2D(uTex, uv - vec2(ca, 0.0)).b
    ) * uHasTex;
  }
  // Red frenzy tint and a brief white pulse when the zombie notices us.
  col = mix(col, col * vec3(1.7, 0.45, 0.4) + vec3(0.1, 0.0, 0.0), uHaywire);
  col += uAlert * vec3(0.18, 0.2, 0.22);

  // Dead camera: chunky animated static.
  float st = hash(floor(uv * vec2(256.0, 144.0)) + floor(uTime * 24.0) * vec2(17.0, 31.0));
  vec3 staticCol = vec3(st) * 0.6;
  col = mix(col, staticCol, uStatic);

  // Brightness / contrast (distraction flicker hooks in here later).
  col = (col - 0.5) * uContrast + 0.5;
  col *= uBrightness;

  // Scanlines + fine grain + slow rolling band.
  float scan = 1.0 - uScan * (0.5 + 0.5 * sin(uv.y * 3.14159265 * 540.0));
  col *= scan;
  col += (hash(uv * vec2(1280.0, 720.0) + fract(uTime) * 91.7) - 0.5) * uGrain;
  float roll = smoothstep(0.0, 0.5, 0.5 - abs(fract(uv.y * 0.9 - uTime * 0.07) - 0.5));
  col *= 1.0 + 0.04 * roll;

  // Vignette.
  float vig = smoothstep(0.95, 0.25, length(fromC * vec2(1.0, 1.15)));
  col *= mix(1.0 - uVignette, 1.0, vig);

  // Mains flicker.
  col *= 1.0 + uFlicker * sin(uTime * 61.0 + uSeed) * sin(uTime * 7.3 + uSeed * 3.1);

  // CRT power-on: image opens vertically from a bright line.
  float open = smoothstep(0.0, 0.7, uPower);
  float mask = step(abs(uv.y - 0.5), 0.5 * open + 0.003);
  float lineGlow = (1.0 - smoothstep(0.0, 0.35, uPower)) * step(0.001, uPower);
  col = col * mask * smoothstep(0.1, 1.0, uPower) + vec3(0.8, 0.9, 1.0) * lineGlow * mask;

  // Off: near-black glass with a faint sheen.
  vec3 glass = vec3(0.012, 0.016, 0.02) + vec3(0.02) * smoothstep(0.6, 0.0, length(fromC + vec2(-0.2, 0.25)));
  col = mix(glass, col, step(0.001, uPower));

  col += uHover * vec3(0.05, 0.07, 0.09);
  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <colorspace_fragment>
}`;

export const screenGeometry = (w: number, h: number) => new PlaneGeometry(w, h);

// 1x1 placeholder bound to uVid until a camera gets its video texture.
const DUMMY = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
DUMMY.needsUpdate = true;

export function createCctvMaterial(seed: number): ShaderMaterial {
  const S = GameConfig.shader;
  return new ShaderMaterial({
    uniforms: {
      uTex: { value: null },
      uVid: { value: DUMMY },
      uUseVid: { value: 0 },
      uHaywire: { value: 0 },
      uAlert: { value: 0 },
      uHasTex: { value: 0 },
      uTime: { value: 0 },
      uPower: { value: 0 },
      uBrightness: { value: 1 },
      uContrast: { value: 1 },
      uStatic: { value: 0 },
      uHover: { value: 0 },
      uSeed: { value: seed },
      uGrain: { value: S.grain },
      uScan: { value: S.scanlines },
      uVignette: { value: S.vignette },
      uChroma: { value: S.chroma },
      uFlicker: { value: S.flicker },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    toneMapped: false,
  });
}

export function setCctvTexture(material: ShaderMaterial, tex: Texture): void {
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 16;
  tex.needsUpdate = true;
  material.uniforms.uTex.value = tex;
  material.uniforms.uHasTex.value = 1;
}
