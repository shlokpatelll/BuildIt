import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export default function OutlinePreview({ pixels, onError }) {
  const host = useRef(null);
  useEffect(() => {
    if (!pixels) return;
    const element = host.current;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch { onError('3D rendering requires WebGL in this browser.'); return; }
    element.appendChild(renderer.domElement);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new THREE.Scene();
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    const mesh = new THREE.InstancedMesh(geometry, material, pixels.length);
    const bounds = new THREE.Box3();
    pixels.forEach(({ x, y }) => bounds.expandByPoint(new THREE.Vector3(x, y, 0)));
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const thickness = Math.max(1, Math.min(size.x, size.y) * 0.14);
    const transform = new THREE.Matrix4();
    pixels.forEach(({ x, y, rgb }, i) => {
      transform.makeScale(1, 1, thickness).setPosition(x - center.x, y - center.y, 0);
      mesh.setMatrixAt(i, transform);
      mesh.setColorAt(i, new THREE.Color().setRGB(...rgb.map(v => v / 255), THREE.SRGBColorSpace));
    });
    scene.add(mesh, new THREE.HemisphereLight(0xffffff, 0x9da9b6, 2));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(3, 5, 6); scene.add(light);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 4000);
    camera.position.set(0.38, 0.18, 1).normalize().multiplyScalar(Math.max(size.x, size.y, 4) * 2);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.update();
    const render = () => renderer.render(scene, camera);
    controls.addEventListener('change', render);
    const resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = element;
      renderer.setSize(w, h); camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix(); render();
    });
    resize.observe(element);
    return () => {
      resize.disconnect(); controls.dispose(); mesh.dispose(); geometry.dispose(); material.dispose();
      renderer.dispose(); renderer.domElement.remove();
    };
  }, [pixels, onError]);
  return <div className="canvas" ref={host} aria-label="Interactive reconstructed model" />;
}
