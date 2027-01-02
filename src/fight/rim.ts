import * as T from 'three';

/** A warm edge of light round a fighter, so he stands out from the trees. */
export function rimLit(root: T.Object3D, strength = 0.5) {
  root.traverse((o) => {
    const mesh = o as T.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material as T.MeshStandardMaterial;
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (shader, renderer) => {
      before.call(m, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `
        #include <emissivemap_fragment>
        {
          float edge = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 2.6);
          float up = .45 + .55 * clamp((vec4(normal, 0.) * viewMatrix).y, 0., 1.);
          totalEmissiveRadiance += vec3(1., .82, .58) * edge * up * ${strength.toFixed(2)};
        }`);
    };
    m.customProgramCacheKey = () => `rim ${strength}`;
    m.needsUpdate = true;
  });
}

const v = new T.Vector3();

/** Every so many vertices of a posed body, in world space. */
export function outline(root: T.Object3D, out: T.Vector3[]) {
  root.updateWorldMatrix(true, false);
  root.updateMatrixWorld(true); // not updateWorldMatrix: a skin needs its own
  root.traverse((o) => {
    const mesh = o as T.SkinnedMesh;
    if (!mesh.isMesh) return;
    if (mesh.isSkinnedMesh) mesh.skeleton.update();
    const n = mesh.geometry.getAttribute('position').count, step = Math.max(1, Math.floor(n / 260));
    for (let i = 0; i < n; i += step) out.push(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).clone());
  });
}
