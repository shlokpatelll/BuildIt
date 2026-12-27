import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const libraryURL = import.meta.env.BASE_URL + 'bob-library/';

export function disposeRenderObject(object) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  object.traverse(child => {
    if (child.geometry) geometries.add(child.geometry);
    for (const material of Array.isArray(child.material) ? child.material : child.material ? [child.material] : []) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  textures.forEach(t => t.dispose()); materials.forEach(m => m.dispose()); geometries.forEach(g => g.dispose());
}

// Every loaded model is independently owned and is fitted into the requested display envelope.
// The original GLB has metres and detailed materials; the project's assembly uses arbitrary units or mm.
export async function loadBobModel(spec, size, { yaw = 0 } = {}) {
  const gltf = await loader.loadAsync(libraryURL + 'parts/' + spec.id + '.glb');
  const root = new THREE.Group();
  const model = new THREE.Group();
  model.add(gltf.scene);
  model.rotation.y = yaw;
  root.add(model);
  try {
    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const extent = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
    if (bounds.isEmpty() || ![extent.x, extent.y, extent.z].every(n => Number.isFinite(n) && n > 0)) throw new Error('Invalid model bounds');
    model.position.sub(center);
    root.scale.set(size[0] / extent.x, size[1] / extent.y, size[2] / extent.z);
    root.traverse(mesh => { if (mesh.isMesh) { mesh.castShadow = true; mesh.receiveShadow = true; } });
    root.userData.bobModelId = spec.id;
    return root;
  } catch (error) {
    disposeRenderObject(root);
    throw error;
  }
}
