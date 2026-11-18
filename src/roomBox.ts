import {
  BackSide,
  BoxGeometry,
  LinearFilter,
  Mesh,
  RepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from '@iwsdk/core';
import { GameConfig } from './config/gameConfig.js';

const P = GameConfig.panorama;
const S = P.scale;

/** Metric extents of the room box (capture point = origin x/z, camera height up). */
export const RoomBounds = {
  minX: -P.leftDist * S,
  maxX: P.rightDist * S,
  minZ: -P.frontDist * S, // front wall (monitors)
  maxZ: P.backDist * S,
  height: P.height * S,
  camY: P.camHeight * S,
} as const;

/**
 * Doorway rectangle on the left wall, derived from the photo's pixel bounds by
 * casting rays from the capture point onto the wall plane, so a slab sized to
 * it fits the photographed opening exactly.
 */
export function doorwayRect(): {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
} {
  const wallX = RoomBounds.minX;
  const hit = (u: number, v: number) => {
    const psi = (u - P.uFront) * Math.PI * 2;
    const s = wallX / Math.sin(psi); // horizontal distance to the wall plane
    const z = -s * Math.cos(psi);
    const y = RoomBounds.camY + s * Math.tan((0.5 - v) * Math.PI);
    return { z, y };
  };
  const a = hit(P.door.u[0], P.door.v[0]); // top, back edge
  const b = hit(P.door.u[1], P.door.v[1]); // bottom, front edge
  const zMin = Math.min(a.z, b.z);
  const zMax = Math.max(a.z, b.z);
  const yTop = Math.max(a.y, b.y);
  const yBot = Math.min(a.y, b.y);
  return {
    x: wallX,
    y: (yTop + yBot) / 2,
    z: (zMin + zMax) / 2,
    width: zMax - zMin,
    height: yTop - yBot,
  };
}

const VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

// Box projection: each wall point looks up the panorama texel seen from the
// capture point through that point, so walls come out flat and straight.
const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uCapture;
uniform float uFront;
uniform float uBrightness;
varying vec3 vWorld;
void main() {
  vec3 d = normalize(vWorld - uCapture);
  float psi = atan(d.x, -d.z);
  float u = uFront + psi / 6.2831853;
  float v = 0.5 + asin(clamp(d.y, -1.0, 1.0)) / 3.14159265;
  vec3 col = texture2D(uMap, vec2(u, v)).rgb * uBrightness;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export function createPanoramaBox(map: Texture): Mesh {
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.generateMipmaps = false; // avoids a mip seam where u wraps behind the player
  map.minFilter = LinearFilter;
  map.magFilter = LinearFilter;
  map.needsUpdate = true;

  const B = RoomBounds;
  const geometry = new BoxGeometry(B.maxX - B.minX, B.height, B.maxZ - B.minZ);
  const material = new ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uCapture: { value: new Vector3(0, B.camY, 0) },
      uFront: { value: P.uFront },
      uBrightness: { value: 1 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: BackSide,
    depthWrite: false,
    toneMapped: false,
  });
  const box = new Mesh(geometry, material);
  box.name = 'PanoramaRoom';
  box.renderOrder = -1;
  box.frustumCulled = false;
  box.position.set((B.minX + B.maxX) / 2, B.height / 2, (B.minZ + B.maxZ) / 2);
  return box;
}
