import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createStudio } from './studioRenderer.js';
import RenderModeControl, { initialPathTracing } from './RenderModeControl.jsx';
import { renderSpec } from '../shared/catalog.js';
import { loadCatalogModel, disposeRenderObject } from './bobLibrary.js';
import { surface, marking } from './surfaces.js';
import { boardDetails } from './boardDetails.js';
import { routeWires } from '../shared/wireRouting.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export default function Preview({ parts, wires, onError, steps, stepIndex, replay }) {
  const host = useRef(null);
  const animate = useRef(null);
  const studioRef = useRef(null);
  const [pathEnabled, setPathEnabled] = useState(initialPathTracing);
  const [pathStatus, setPathStatus] = useState({state:'raster',samples:0});
  const [catalogStatus,setCatalogStatus]=useState({pending:0,failed:0});
  useEffect(() => {
    if (!parts) return;
    const element = host.current;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch { onError('3D rendering requires WebGL in this browser.'); return; }
    element.appendChild(renderer.domElement);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    const group = new THREE.Group();

    const candidates = [];
    const sourceCounts = new Map();
    for (const p of parts) sourceCounts.set(p.source, (sourceCounts.get(p.source) || 0) + 1);
    const wired = new Set((wires || []).flatMap(w => [w.from.split(':')[0], w.to.split(':')[0]]));
    const materials = new Map();
    const actors = [];
    const leads = [];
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
      const finishKey = part.finish + part.color;
      if (!materials.has(finishKey)) materials.set(finishKey, surface(part));
      const mesh = new THREE.Mesh(geometry, materials.get(finishKey));
      mesh.scale.set(...part.size);
      mesh.castShadow = mesh.receiveShadow = true;
      const component = new THREE.Group();
      component.position.set(...part.position); component.rotation.set(...part.rotation);
      component.add(mesh);
      const decal = marking(part);
      if (decal) component.add(decal);
      if (part.shape === 'breadboard' || part.shape === 'headerBoard' || part.shape === 'catalog') {
        if(part.shape!=='catalog')boardDetails(part, component);

      }
      actors.push({ object: component, y:component.position.y });
      group.add(component);
      const spec = renderSpec(part.modelId,part.size);
      const isBoard = part.shape === 'breadboard' || part.shape === 'headerBoard';
      if (spec && (part.modelId === spec.id || sourceCounts.get(part.source) === 1) &&
          part.shape !== 'breadboard' && !(isBoard && wired.has(part.id))) candidates.push({ part, spec, component });
    }
    const routes = routeWires(parts, wires || []);
    for (const [i, { points, radius }] of routes.entries()) {
      const segments = [];
      for (let j = 1; j < points.length; j++) {
        const start = points[j-1], end = points[j];
        if (start.distanceToSquared(end) < 1e-12) continue;
        const metal = j === 1 || j === points.length-1;
        const r = metal ? radius*.66 : radius;
        const tube = new THREE.TubeGeometry(new THREE.LineCurve3(start,end), 8, r, 12, false);
        segments.push(tube);
        if (j < points.length-1) segments.push(new THREE.SphereGeometry(radius,12,8).translate(end.x,end.y,end.z));
      }
      const geometry = mergeGeometries(segments,true);
      const insulation = new THREE.MeshStandardMaterial({color:wires[i].color,roughness:.54});
      const pin = new THREE.MeshStandardMaterial({color:'#c6c9ca',metalness:.72,roughness:.3});
      geometry.groups.forEach((g,k) => { g.materialIndex = k === 0 || k === segments.length-1 ? 1 : 0; });
      segments.forEach(segment => segment.dispose());
      const lead = new THREE.Mesh(geometry,[insulation,pin]);
      leads.push(lead); lead.castShadow = true; group.add(lead);
    }
    const bounds = new THREE.Box3().setFromObject(group);
    group.position.sub(bounds.getCenter(new THREE.Vector3()));
    const size = bounds.getSize(new THREE.Vector3());
    scene.add(group);
    const span = Math.max(size.length(), 4);
    const camera = new THREE.PerspectiveCamera(28, 1, span * .015, span * 20);
    camera.position.set(1, .8, 1.2).normalize().multiplyScalar(span * 1.95);
    const controls = new OrbitControls(camera, renderer.domElement);
    const studio = createStudio(renderer, scene, camera, () => studio.render(), {onPathStatus: status => {
      element.dataset.renderMode = status.state; element.dataset.pathSamples=String(status.samples);
      setPathStatus(status);
    }});
    studioRef.current = studio;
    studio.fit(new THREE.Box3().setFromObject(group));
    controls.minDistance = span * .2;
    controls.maxDistance = span * 6;
    controls.update();
    const render = () => studio.render();
    controls.addEventListener('change', render);
    let frame;
    animate.current = (sequence, index) => {
      cancelAnimationFrame(frame);
      const current = sequence?.[index];
      const previous = current ? sequence.slice(0,index) : [];
      const placed = new Set(previous.flatMap(s => s.parts));
      const connected = new Set(previous.flatMap(s => s.wires));
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const startTime = performance.now();
      function update(now) {
        const t = current && !reduced ? Math.min(1, (now-startTime)/800) : 1;
        const ease = 1 - (1-t)**3;
        actors.forEach(({object,y},i) => {
          const incoming = current?.parts.includes(i);
          object.visible = !current || placed.has(i) || incoming;
          object.position.y = y + (incoming ? (1-ease)*span*.16 : 0);
        });
        leads.forEach((lead,i) => {
          if (!lead) return;
          const incoming = current?.wires.includes(i);
          lead.visible = !current || connected.has(i) || incoming;
          const count = lead.geometry.index.count;
          lead.geometry.setDrawRange(0, incoming ? Math.floor(count*ease/3)*3 : count);
        });
        renderer.shadowMap.needsUpdate = true;
        render();
        if(t < 1) frame=requestAnimationFrame(update);
      }
      update(startTime);
    };
    const resize = new ResizeObserver(() => {
      studio.resize(element.clientWidth, element.clientHeight);
      render();
    });
    resize.observe(element);
    let cancelled = false, detailed = 0;
    element.dataset.detailedModels = '0';
    element.dataset.catalogModels = '0';
    setCatalogStatus({pending:candidates.length,failed:0});
    for (const { part, spec, component } of candidates) {
      const yaw = (part.shape === 'breadboard' || part.shape === 'headerBoard') &&
        spec.size[0] > spec.size[2] && part.size[2] > part.size[0] ? Math.PI / 2 : 0;
      loadCatalogModel(spec, part.size, { yaw }).then(model => {
        if (cancelled) { disposeRenderObject(model); return; }
        // The finish may be shared with other visible components.
        component.traverse(child => {
          if (child.material && [...materials.values()].includes(child.material)) child.material = null;
        });
        disposeRenderObject(component); component.clear(); component.add(model);
        element.dataset.detailedModels = String(++detailed);
        element.dataset.catalogModels = String(detailed);
        setCatalogStatus(s=>({...s,pending:s.pending-1}));
        studio.fit(new THREE.Box3().setFromObject(group)); render();
      }).catch(() => {if(!cancelled)setCatalogStatus(s=>({pending:s.pending-1,failed:s.failed+1}));}); // Keep estimated geometry if a model cannot load.
    }
    studio.resize(element.clientWidth, element.clientHeight); render();
    studio.setPathTracing(pathEnabled);
    return () => {
      cancelAnimationFrame(frame); animate.current=null; studioRef.current=null;
      cancelled = true;
      resize.disconnect(); controls.dispose(); disposeRenderObject(group);
      for (const material of materials.values()) { material.map?.dispose(); material.dispose(); }
      studio.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
  }, [parts, wires, onError]);
  useEffect(() => { animate.current?.(steps, stepIndex); }, [steps, stepIndex, replay, parts, wires]);
  useEffect(()=>{ studioRef.current?.setPathTracing(pathEnabled); },[pathEnabled]);
  return <div className="canvas" ref={host} aria-label="Interactive reconstructed model">
    {parts && (catalogStatus.failed>0||catalogStatus.pending>0) && <span className="catalog-load-note" role="status">{catalogStatus.failed?catalogStatus.failed+' catalog model(s) unavailable; showing estimates':'Loading catalog models…'}</span>}
    {parts && <RenderModeControl enabled={pathEnabled} onChange={setPathEnabled} status={pathStatus} />}
  </div>;
}
