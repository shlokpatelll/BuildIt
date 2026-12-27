import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { surface, marking } from './surfaces.js';
import { boardDetails } from './boardDetails.js';
import { contacts } from '../shared/boards.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export default function Preview({ parts, wires, onError }) {
  const host = useRef(null);
  useEffect(() => {
    if (!parts) return;
    const element = host.current;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch { onError('3D rendering requires WebGL in this browser.'); return; }
    element.appendChild(renderer.domElement);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    const group = new THREE.Group();
    const terminals = new Map();
    for (const part of parts) {
      let geometry;
      switch (part.shape) {
        case 'profile': {
          const outline = new THREE.Shape(part.outline.map(([x,z]) => new THREE.Vector2(x,-z)));
          geometry = new THREE.ExtrudeGeometry(outline,{depth:1,bevelEnabled:true,bevelSize:.008,bevelThickness:.015,bevelSegments:3});
          geometry.translate(0,0,-.5); geometry.rotateX(-Math.PI/2); break;
        }
        case 'roundedBox': case 'headerBoard': case 'breadboard':
          geometry = new RoundedBoxGeometry(...part.size, 3, Math.min(...part.size)*.14);
          geometry.scale(...part.size.map(n => 1/n)); break;
        case 'sphere': geometry = new THREE.SphereGeometry(0.5, 64, 48); break;
        case 'cylinder': geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 96); break;
        case 'ring':
          geometry = new THREE.TorusGeometry(0.4, 0.1, 32, 96);
          geometry.rotateX(Math.PI / 2); geometry.scale(1, 5, 1); break;
        default: geometry = new THREE.BoxGeometry();
      }
      const mesh = new THREE.Mesh(geometry, surface(part));
      mesh.scale.set(...part.size);
      mesh.castShadow = mesh.receiveShadow = true;
      const component = new THREE.Group();
      component.position.set(...part.position); component.rotation.set(...part.rotation);
      component.add(mesh);
      const decal = marking(part);
      if (decal) component.add(decal);
      if (part.shape === 'breadboard' || part.shape === 'headerBoard') {
        boardDetails(part, component);
        component.updateMatrixWorld();
        for (const [key, pos] of contacts(part)) {
          terminals.set(part.id + ':' + key, component.localToWorld(new THREE.Vector3(...pos)));
        }
      }
      group.add(component);
    }
    for (const wire of wires || []) {
      const start = terminals.get(wire.from), end = terminals.get(wire.to);
      const distance = start.distanceTo(end);
      if (distance < .001) continue;
      const rise = Math.max(1, distance*.3);
      const via = wire.via?.length ? wire.via.map(v => new THREE.Vector3(...v)) :
        [.2,.8].map(t => start.clone().lerp(end,t).add(new THREE.Vector3(0,rise,0)));
      const path = new THREE.CatmullRomCurve3([start,...via,end]);
      const lead = new THREE.Mesh(new THREE.TubeGeometry(path,64,Math.min(.45, distance*.03),12,false),
        new THREE.MeshStandardMaterial({color:wire.color,roughness:.54}));
      lead.castShadow = true; group.add(lead);
    }
    const bounds = new THREE.Box3().setFromObject(group);
    group.position.sub(bounds.getCenter(new THREE.Vector3()));
    const size = bounds.getSize(new THREE.Vector3());
    scene.add(group, new THREE.HemisphereLight(0xffffff, 0x9da9b6, 2));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    const span = Math.max(size.length(), 2);
    light.position.set(span, span * 1.6, span);
    light.castShadow = true;
    Object.assign(light.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: span * 5 });
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.normalBias = span * 0.0004;
    scene.add(light);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(span * 5, span * 5), new THREE.ShadowMaterial({ opacity: 0.24 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -size.y / 2 - 0.02;
    floor.receiveShadow = true; scene.add(floor);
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
      resize.disconnect(); controls.dispose(); scene.traverse(mesh => {
        if (mesh.isMesh) { mesh.material.map?.dispose(); mesh.material.dispose(); mesh.geometry.dispose(); }
      });
      light.shadow.dispose();
      renderer.dispose(); renderer.domElement.remove();
    };
  }, [parts, wires, onError]);
  return <div className="canvas" ref={host} aria-label="Interactive reconstructed model" />;
}
