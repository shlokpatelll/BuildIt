import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const baseURL = import.meta.env.BASE_URL;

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
export async function loadCatalogModel(spec, size, { yaw = 0 } = {}) {
  const root = new THREE.Group();
  const model = new THREE.Group();
  if(spec.format==='wrl'){
    const { VRMLLoader } = await import('three/addons/loaders/VRMLLoader.js');
    const url=spec.cached?baseURL+spec.asset:baseURL+'api/catalog/model?id='+encodeURIComponent(spec.id);
    const vrml=await new VRMLLoader().loadAsync(url);
    // KiCad is Z-up. Rotate it into the builder's Y-up assembly coordinates.
    vrml.rotation.x=-Math.PI/2;
    const converted=new Map();
    vrml.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const convert=mat=>{
        if(mat.isMeshStandardMaterial)return mat;
        if(!converted.has(mat))converted.set(mat,new THREE.MeshPhysicalMaterial({
          color:mat.color,roughness:Math.max(.18,Math.min(.9,1-Math.sqrt((mat.shininess||0)/150))),
          metalness:0.12,opacity:mat.opacity,transparent:mat.transparent,side:mat.side,
        }));
        return converted.get(mat);
      };
      mesh.material=Array.isArray(mesh.material)?mesh.material.map(convert):convert(mesh.material);
    });
    for(const mat of converted.keys())mat.dispose();
    model.add(vrml);
  }else{
    const gltf=await loader.loadAsync(baseURL+(spec.asset||'bob-library/parts/'+spec.id+'.glb'));
    model.add(gltf.scene);
  }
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
    root.userData.catalogId = spec.id;
    return root;
  } catch (error) {
    disposeRenderObject(root);
    throw error;
  }
}
export const loadBobModel=loadCatalogModel;
