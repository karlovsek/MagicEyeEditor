import { Matrix4, OrthographicCamera, PerspectiveCamera, type Camera, Euler, Quaternion, Vector3 } from 'three';
import type { CameraKind } from './objStore';

/** Camera matching the viewport's initial placement, for baking before the viewport has mounted. */
export function defaultCamera(kind: CameraKind): Camera {
  const cam =
    kind === 'perspective'
      ? new PerspectiveCamera(40, 1, 0.1, 50)
      : new OrthographicCamera(-0.75, 0.75, 0.75, -0.75, 0.1, 50);
  cam.position.set(0, 0.6, kind === 'perspective' ? 2.4 : 3);
  cam.lookAt(new Vector3(0, 0, 0));
  cam.updateMatrixWorld();
  return cam;
}

/**
 * Builds the projection × view × model matrix for baking at the output aspect ratio, starting
 * from the live viewport camera (whose aspect follows the viewport, not the output image).
 */
export function bakeMatrix(camera: Camera, rotation: [number, number, number], outWidth: number, outHeight: number): {
  viewProj: Float32Array;
  perspective: { near: number; far: number } | null;
} {
  const aspect = outWidth / Math.max(1, outHeight);
  let proj: Matrix4;
  let perspective: { near: number; far: number } | null = null;

  if (camera instanceof PerspectiveCamera) {
    const c = camera.clone();
    c.aspect = aspect;
    c.updateProjectionMatrix();
    proj = c.projectionMatrix;
    perspective = { near: c.near, far: c.far };
  } else if (camera instanceof OrthographicCamera) {
    const c = camera.clone();
    const halfH = (c.top - c.bottom) / 2;
    c.left = -halfH * aspect;
    c.right = halfH * aspect;
    c.updateProjectionMatrix();
    proj = c.projectionMatrix;
  } else {
    proj = camera.projectionMatrix;
  }

  camera.updateMatrixWorld();
  const model = new Matrix4().makeRotationFromQuaternion(
    new Quaternion().setFromEuler(new Euler((rotation[0] * Math.PI) / 2, (rotation[1] * Math.PI) / 2, (rotation[2] * Math.PI) / 2, 'XYZ')),
  );
  const vp = new Matrix4().multiplyMatrices(proj, camera.matrixWorldInverse).multiply(model);
  return { viewProj: new Float32Array(vp.elements), perspective };
}
