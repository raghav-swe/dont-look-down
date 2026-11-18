import {
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3,
  type Texture,
} from '@iwsdk/core';

/**
 * Ground-projected panorama dome (same maths as three's GroundedSkybox, which
 * we cannot import from three/addons). Sphere centred on the player's eye
 * height; the lower half is flattened onto a floor at y = 0.
 */
export function createGroundedDome(
  map: Texture,
  height: number,
  radius: number,
  resolution = 64,
): Mesh {
  const geometry = new SphereGeometry(radius, 2 * resolution, resolution);
  geometry.scale(1, 1, -1);

  const pos = geometry.getAttribute('position');
  const tmp = new Vector3();
  const y1 = (-height * 3) / 2;
  for (let i = 0; i < pos.count; i++) {
    tmp.fromBufferAttribute(pos, i);
    if (tmp.y < 0) {
      const f =
        tmp.y < y1 ? -height / tmp.y : 1 - (tmp.y * tmp.y) / (3 * y1 * y1);
      tmp.multiplyScalar(f);
      tmp.toArray(pos.array as Float32Array, 3 * i);
    }
  }
  pos.needsUpdate = true;

  const dome = new Mesh(
    geometry,
    new MeshBasicMaterial({ map, depthWrite: false, toneMapped: false }),
  );
  dome.name = 'PanoramaDome';
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  dome.position.y = height;
  return dome;
}
