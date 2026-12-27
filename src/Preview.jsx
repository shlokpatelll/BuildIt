import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export default function Preview({ parts, onError }) {
  const host = useRef(null);
  useEffect(() => {
    if (!parts) return;
    const element = host.current;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch { onError('3D rendering requires WebGL in this browser.'); return; }
    element.appendChild(renderer.domElement);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new THREE.Scene();
    const group = new THREE.Group();
    for (const part of parts) {
      let geometry;
      switch (part.shape) {
        case 'sphere': geometry = new THREE.SphereGeometry(0.5, 32, 24); break;
        case 'cylinder': geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 48); break;
        case 'ring':
          geometry = new THREE.TorusGeometry(0.4, 0.1, 16, 48);
          geometry.rotateX(Math.PI / 2); geometry.scale(1, 5, 1); break;
        default: geometry = new THREE.BoxGeometry();
      }
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: part.color }));
      mesh.position.set(...part.position); mesh.scale.set(...part.size); mesh.rotation.set(...part.rotation);
      group.add(mesh);
    }
    const bounds = new THREE.Box3().setFromObject(group);
    group.position.sub(bounds.getCenter(new THREE.Vector3()));
    const size = bounds.getSize(new THREE.Vector3());
    scene.add(group, new THREE.HemisphereLight(0xffffff, 0x9da9b6, 2));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(3, 5, 6); scene.add(light);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 4000);
    camera.position.set(0.38, 0.18, 1).normalize().multiplyScalar(Math.max(size.x, size.y, size.z, 4) * 2);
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
      resize.disconnect(); controls.dispose(); group.children.forEach(mesh => { mesh.geometry.dispose(); mesh.material.dispose(); });
      renderer.dispose(); renderer.domElement.remove();
    };
  }, [parts, onError]);
  return <div className="canvas" ref={host} aria-label="Interactive reconstructed model" />;
}
