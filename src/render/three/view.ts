import type * as T from 'three';

/** A metre of height is drawn this many metres of ground further north. */
export const SLOPE = 1.03;

// Compensate the tilted view's foreshortening on Z. The ground maps to
// exactly the same pixels as core input, follow markers and Canvas roads.
export function aim(camera: T.OrthographicCamera, x: number, z: number, width: number, height: number) {
  const pitch = Math.atan(SLOPE);
  camera.left = -width / 2;
  camera.right = width / 2;
  camera.top = (height * Math.cos(pitch)) / 2;
  camera.bottom = -camera.top;
  camera.position.set(x, 300, z + 300 * SLOPE);
  camera.lookAt(x, 0, z);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
