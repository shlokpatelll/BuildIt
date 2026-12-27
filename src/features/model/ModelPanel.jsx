import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createStudio } from '../../studioRenderer.js';
import RenderModeControl, { initialPathTracing } from '../../RenderModeControl.jsx';
import { loadCatalogModel, disposeRenderObject } from '../../bobLibrary.js';
import { renderSpec } from '../../../shared/catalog.js';
import './model.css';

const palette = ['#789ba9', '#caa67a', '#8fb5af', '#b59dad', '#b6bdc3', '#aab78d'];
const viewDirections = {
  iso: [1, 0.75, 1],
  front: [0, 0.1, 1],
  top: [0, 1, 0.001],
};

function vector(values, fallback) {
  return fallback.map((value, index) =>
    Number.isFinite(values?.[index]) ? values[index] : value
  );
}

function componentColor(component, index) {
  if (typeof component.color === 'string' && component.color.trim()) {
    return component.color;
  }

  return palette[index % palette.length];
}

function componentGeometry(component) {
  const [x, y, z] = vector(component.size, [20, 20, 20])
    .map(value => Math.max(0.1, Math.abs(value)));

  switch (component.shape) {
    case 'cylinder': {
      const geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 36);
      geometry.scale(x, y, z);
      return geometry;
    }
    case 'sphere': {
      const geometry = new THREE.SphereGeometry(0.5, 30, 20);
      geometry.scale(x, y, z);
      return geometry;
    }
    default:
      return new THREE.BoxGeometry(x, y, z);
  }
}

function makeMesh(component, index) {
  const root = new THREE.Group();
  root.position.set(...vector(component.position, [0, 0, 0]));
  root.rotation.set(...vector(component.rotation, [0, 0, 0]));
  root.userData.componentId = component.id;
  const mesh = new THREE.Mesh(
    componentGeometry(component),
    new THREE.MeshPhysicalMaterial({
      color: componentColor(component, index), roughness: 0.6, metalness: 0.16,
      clearcoat: .1, clearcoatRoughness: .45,
    })
  );
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.add(new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry, 35),
    new THREE.LineBasicMaterial({ color: '#182d37', transparent: true, opacity: 0.35 }),
  ));
  root.add(mesh);
  return root;
}

function fitView(viewer, mode = 'iso') {
  const direction = new THREE.Vector3(...viewDirections[mode]).normalize();
  const { radius, center } = viewer.bounds;
  const verticalFov = THREE.MathUtils.degToRad(viewer.camera.fov);
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * viewer.camera.aspect);
  const distance = radius / Math.sin(Math.min(verticalFov, horizontalFov) / 2) * 1.18;

  viewer.camera.position.copy(center).addScaledVector(direction, distance);
  viewer.camera.near = Math.max(0.01, distance / 1000);
  viewer.camera.far = Math.max(1000, distance * 25);
  viewer.camera.updateProjectionMatrix();
  viewer.controls.target.copy(center);
  viewer.controls.minDistance = radius * 0.35;
  viewer.controls.maxDistance = distance * 5;
  viewer.controls.update();
}

function setHighlights(viewer, componentIds) {
  viewer.activeIds = new Set(componentIds);
  viewer.assembly.children.forEach(root => {
    const selected = viewer.activeIds.has(root.userData.componentId);
    root.traverse(mesh => {
      for (const material of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) {
        if (material.emissive) {
          material.userData.originalEmissive ??= material.emissive.clone();
          material.userData.originalEmissiveIntensity ??= material.emissiveIntensity;
          material.emissive.copy(selected ? new THREE.Color('#2bbba4') : material.userData.originalEmissive);
          material.emissiveIntensity = selected ? .4 : material.userData.originalEmissiveIntensity;
        }
        if (mesh.isLineSegments && material.isLineBasicMaterial) {
          material.color.set(selected ? '#6ef5cf' : '#182d37');
          material.opacity = selected ? 1 : .35;
        }
      }
    });
  });
  viewer.studio.render();
}

function Dimensions({ component }) {
  const dimensions = vector(component.size, [20, 20, 20]);
  const formatted = dimensions.map(value => Math.round(value * 10) / 10).join(' × ');
  return <span>{formatted} mm</span>;
}

export default function ModelPanel({
  idea,
  highlightedComponentIds = [],
  parts = [],
}) {
  const containerRef = useRef(null);
  const viewerRef = useRef(null);
  const [webglError, setWebglError] = useState(false);
  const [gridVisible, setGridVisible] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [view, setView] = useState('iso');
  const [pathEnabled, setPathEnabled] = useState(initialPathTracing);
  const [pathStatus, setPathStatus] = useState({state:'raster',samples:0});
  const [catalogFailures,setCatalogFailures]=useState(0);
  const components = idea?.components ?? [];
  const componentAvailable = components.length > 0;
  const partsById = new Map(parts.map(part => [part.id, part]));
  const selectedComponent = components.find(component => component.id === selectedId);
  const activeIds = new Set([
    ...highlightedComponentIds,
    ...(selectedComponent ? [selectedComponent.id] : []),
  ]);

  useEffect(() => {
    if (!componentAvailable || !containerRef.current) return;

    const container = containerRef.current;
    let renderer;

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglError(true);
      return;
    }

    setWebglError(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D assembly');
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 5000);
    const controls = new OrbitControls(camera, renderer.domElement);
    const studio = createStudio(renderer, scene, camera, () => studio.render(), {metric:true,onPathStatus: status=>{
      container.dataset.renderMode=status.state; container.dataset.pathSamples=String(status.samples);
      setPathStatus(status);
    }});
    const render = () => studio.render();
    controls.addEventListener('change', render);

    const assembly = new THREE.Group();
    scene.add(assembly);

    const viewer = {
      scene,
      camera,
      controls,
      studio,
      activeIds: new Set(),
      assembly,
      grid: null,
      bounds: { center: new THREE.Vector3(), radius: 25 },
    };
    viewerRef.current = viewer;

    function resize() {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return;
      studio.resize(width, height);
      render();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    fitView(viewer);
    studio.setPathTracing(pathEnabled);

    const raycaster = new THREE.Raycaster();
    let pointerStart;

    function onPointerDown(event) {
      pointerStart = [event.clientX, event.clientY];
    }

    function onPointerUp(event) {
      if (event.button !== 0 || !pointerStart) return;
      const moved = Math.hypot(
        event.clientX - pointerStart[0],
        event.clientY - pointerStart[1],
      );
      pointerStart = null;
      if (moved > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const point = new THREE.Vector2(
        2 * (event.clientX - rect.left) / rect.width - 1,
        -2 * (event.clientY - rect.top) / rect.height + 1,
      );
      raycaster.setFromCamera(point, camera);
      const hit = raycaster.intersectObjects(assembly.children, true)[0];
      let node = hit?.object;
      while (node && !node.userData.componentId) node = node.parent;
      setSelectedId(previous => {
        const id = node?.userData.componentId ?? null;
        return previous === id ? null : id;
      });
    }

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    return () => {
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      disposeRenderObject(assembly);
      if (viewer.grid) disposeRenderObject(viewer.grid);
      studio.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      viewerRef.current = null;
    };
  }, [componentAvailable]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !componentAvailable) return;

    disposeRenderObject(viewer.assembly);
    viewer.assembly.clear();
    let cancelled = false, detailed = 0;
    const container = containerRef.current;
    container.dataset.detailedModels = '0';
    setCatalogFailures(0);
    components.forEach((component, index) => {
      const root = makeMesh(component, index);
      viewer.assembly.add(root);
      const spec = renderSpec(component.modelId || partsById.get(component.partId)?.catalogId, component.size);
      if (!spec) return;
      const size = vector(component.size, spec.size).map(v => Math.max(.1, Math.abs(v)));
      loadCatalogModel(spec, size).then(model => {
        if (cancelled || viewerRef.current !== viewer) { disposeRenderObject(model); return; }
        disposeRenderObject(root); root.clear(); root.add(model);
        container.dataset.detailedModels = String(++detailed);
        viewer.studio.markShadows();
        setHighlights(viewer, viewer.activeIds);
      }).catch(() => {if(!cancelled)setCatalogFailures(n=>n+1);});
    });

    const bounds = new THREE.Box3().setFromObject(viewer.assembly);
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    viewer.bounds = { center: sphere.center, radius: Math.max(sphere.radius, 1) };

    if (viewer.grid) {
      viewer.scene.remove(viewer.grid);
      disposeRenderObject(viewer.grid);
    }
    const gridSize = Math.max(sphere.radius * 3.6, 20);
    const grid = new THREE.GridHelper(gridSize, 20, '#526e79', '#314751');
    grid.position.set(sphere.center.x, bounds.min.y + 0.005, sphere.center.z);
    grid.visible = gridVisible;
    viewer.grid = grid;
    viewer.scene.add(grid);

    viewer.studio.fit(bounds);
    setHighlights(viewer, activeIds);
    fitView(viewer, view);
    viewer.studio.render();
    return () => { cancelled = true; };
  }, [idea, componentAvailable]);

  useEffect(() => {
    if (viewerRef.current) {
      setHighlights(viewerRef.current, activeIds);
    }
  }, [selectedId, highlightedComponentIds, idea]);

  useEffect(() => {
    if (viewerRef.current?.grid) {
      viewerRef.current.grid.visible = gridVisible;
      viewerRef.current.studio.render();
    }
  }, [gridVisible]);

  useEffect(()=>{viewerRef.current?.studio.setPathTracing(pathEnabled);},[pathEnabled]);

  function changeView(nextView) {
    setView(nextView);
    if (viewerRef.current) { fitView(viewerRef.current, nextView); viewerRef.current.studio.render(); }
  }

  return (
    <section className="hw-model" aria-label="3D assembly">
      <header className="hw-model__header">
        <div>
          <p className="hw-model__eyebrow">3D MODEL</p>
          <h2>{idea?.title || 'Assembly preview'}</h2>
        </div>
        <span className="hw-model__count">{components.length} {components.length === 1 ? 'component' : 'components'}</span>
      </header>
      <div className="hw-model__stage">
        {componentAvailable ? (
          <>
            <div ref={containerRef} className="hw-model__canvas" />
            {webglError ? (
              <div className="hw-model__empty-message">
                <p>3D rendering is unavailable in this browser.</p>
                <span>You can review each component and its dimensions below.</span>
              </div>
            ) : (
              <>
                <div className="hw-model__toolbar" aria-label="Camera and display controls">
                  <button type="button" onClick={() => changeView('iso')} aria-pressed={view === 'iso'}>3D</button>
                  <button type="button" onClick={() => changeView('front')} aria-pressed={view === 'front'}>Front</button>
                  <button type="button" onClick={() => changeView('top')} aria-pressed={view === 'top'}>Top</button>
                  <span className="hw-model__divider" />
                  <button type="button" onClick={() => setGridVisible(visible => !visible)} aria-pressed={gridVisible}>Grid</button>
                  <button type="button" onClick={() => changeView(view)}>Reset</button>
                </div>
                {catalogFailures>0&&<span className="catalog-load-note" role="status">{catalogFailures} catalog model(s) unavailable; showing estimates</span>}
                <RenderModeControl enabled={pathEnabled} onChange={setPathEnabled} status={pathStatus} />
                <span className="hw-model__axis">X / Y / Z · mm</span>
                <span className="hw-model__hint">Drag to rotate · Scroll to zoom · Right-drag to pan</span>
              </>
            )}
          </>
        ) : (
          <div className="hw-model__empty-message">
            <svg aria-hidden="true" viewBox="0 0 64 64" fill="none">
              <path d="M32 7 54 20 32 33 10 20 32 7Zm22 13v25L32 58 10 45V20m22 13v25" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
              <path d="m21 14 22 13v24M10 32l22 13 22-13" stroke="currentColor" strokeWidth="0.8" opacity=".48" strokeLinejoin="round" />
            </svg>
            <p>Your assembly will appear here</p>
            <span>Choose a project idea to explore the parts and their 3D arrangement.</span>
          </div>
        )}
      </div>
      {componentAvailable && (
        <div className="hw-model__components">
          <p className="hw-model__list-title">Assembly components <span>approximate dimensions</span></p>
          <div className="hw-model__list">
            {components.map((component, index) => {
              const part = partsById.get(component.partId);
              const active = activeIds.has(component.id);
              return (
                <button
                  className="hw-model__component"
                  key={component.id}
                  type="button"
                  aria-pressed={selectedId === component.id}
                  data-highlighted={active}
                  onClick={() => setSelectedId(previous => previous === component.id ? null : component.id)}
                >
                  <span className="hw-model__swatch" style={{ backgroundColor: componentColor(component, index) }} />
                  <span className="hw-model__component-name">
                    <strong>{component.name}</strong>
                    <small>{part?.name || 'Unmatched inventory part'}{component.modelId?' · Catalog geometry':' · Estimate'}</small>
                  </span>
                  <Dimensions component={component} />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
