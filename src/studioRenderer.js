// Interactive product-shot rendering adapted from the supplied Bob workbench renderer:
// image-based lighting, warm key/cool fill, ACES, soft shadows, MSAA and a subtle lens vignette.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export function createStudio(renderer, scene, camera, onReady = () => {}) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  scene.background = new THREE.Color('#555d5a');
  scene.environmentIntensity = 0.85;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  let environment = pmrem.fromScene(room, 0.04);
  room.dispose();
  scene.environment = environment.texture;
  let disposed = false;
  new RGBELoader().loadAsync(import.meta.env.BASE_URL + 'bob-library/studio-small.hdr').then(hdr => {
    if (disposed) { hdr.dispose(); return; }
    const next = pmrem.fromEquirectangular(hdr);
    hdr.dispose();
    environment.dispose();
    environment = next;
    scene.environment = environment.texture;
    onReady();
  }).catch(() => {}); // A procedural studio remains available if an asset is missing.

  const key = new THREE.DirectionalLight(0xffe2c6, 2.1);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 4;
  key.shadow.bias = -0.00015;
  const fill = new THREE.DirectionalLight(0x9eb9e0, 0.55);
  const bounce = new THREE.HemisphereLight(0xffffff, 0x46504c, 0.55);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshPhysicalMaterial({
    color: 0x737b76, roughness: 0.94, metalness: 0, sheen: 0.08,
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(key, key.target, fill, bounce, floor);

  let composer, target, passes = [];
  if (renderer.extensions.has('EXT_color_buffer_float')) {
    try {
      target = new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType, samples: Math.min(4, renderer.capabilities.maxSamples),
      });
      composer = new EffectComposer(renderer, target);
      passes = [new RenderPass(scene, camera), new OutputPass(), new ShaderPass({
        uniforms: { tDiffuse: { value: null } },
        vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;vec2 p=(vUv-.5)*vec2(1.2,1.);c*=mix(1.,.92,smoothstep(.3,.95,length(p)));gl_FragColor=vec4(c,1.);}',
      })];
      passes.forEach(pass => composer.addPass(pass));
    } catch {
      composer?.dispose(); target?.dispose(); composer = null;
    }
  }
  function fit(bounds) {
    const center = bounds.getCenter(new THREE.Vector3());
    const radius = Math.max(bounds.getSize(new THREE.Vector3()).length() / 2, 0.01);
    floor.position.set(center.x, bounds.min.y - radius * 0.002, center.z);
    floor.scale.setScalar(radius * 60);
    key.target.position.copy(center);
    key.position.copy(center).add(new THREE.Vector3(-2.2, 4.5, 2.6).multiplyScalar(radius));
    fill.position.copy(center).add(new THREE.Vector3(3, 2.3, -2.5).multiplyScalar(radius));
    const shadow = key.shadow.camera;
    Object.assign(shadow, { left: -radius * 2, right: radius * 2, top: radius * 2, bottom: -radius * 2, near: radius * .3, far: radius * 12 });
    key.shadow.normalBias = radius * .001;
    shadow.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  }
  function resize(w, h) {
    if (!w || !h) return;
    renderer.setSize(w, h);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  function render() {
    if (disposed) return;
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }
  function markShadows() { renderer.shadowMap.needsUpdate = true; }
  function dispose() {
    disposed = true;
    floor.geometry.dispose(); floor.material.dispose();
    key.shadow.dispose();
    passes.forEach(pass => pass.dispose?.());
    composer?.dispose(); target?.dispose();
    environment.dispose(); pmrem.dispose();
  }
  return { fit, resize, render, markShadows, dispose };
}
