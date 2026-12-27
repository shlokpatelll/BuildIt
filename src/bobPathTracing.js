import * as THREE from "three";

// Same optional WebGL path-tracing engine and still-frame workflow as Bob.
export function createBobPathTracing({ renderer, scene, camera, raster, ready, onStatus = () => {}, software = false }) {
  let enabled = false, disposed = false, failed = false, tracer, timer, frame, generation = 0;
  let status = '', currentGeneration = 0;
  const report = (state, samples = 0) => {
    const next = state + ':' + samples;
    if (next !== status) { status = next; onStatus({ state, samples }); }
  };
  function cancel() {
    generation++;
    clearTimeout(timer); clearTimeout(frame);
  }
  function invalidate() {
    cancel();
    if (disposed || !enabled || failed) return;
    report('settling');
    const token = generation;
    timer = setTimeout(() => start(token), 900);
  }
  async function start(token) {
    if (disposed || !enabled || token !== generation || failed || !ready()) return;
    try {
      const { WebGLPathTracer } = await import('./vendor/bob/pathtracer.js');
      if (disposed || !enabled || token !== generation) return;
      if (!tracer) {
        tracer = new WebGLPathTracer(renderer);
        Object.assign(tracer, {
          renderScale: software ? .5 : Math.min(1, 1.25 / renderer.getPixelRatio()),
          minSamples: 4, fadeDuration: 900, renderDelay: 0,
          bounces: 5, filterGlossyFactor: .4,
        });
        tracer.tiles.set(2, 2);
        if (software) tracer.textureSize?.set(512,512);
        tracer.rasterizeSceneCallback = raster;
      }
      scene.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      // Bob's WebGL scene generator expects ordinary meshes. Preserve every
      // procedural breadboard socket and pin by temporarily expanding instances.
      const batches = [];
      scene.traverseVisible(mesh => { if (mesh.isInstancedMesh) batches.push(mesh); });
      const expanded = batches.map(mesh => {
        const group = new THREE.Group();
        group.matrix.copy(mesh.matrix); group.matrixAutoUpdate = false;
        for (let i=0;i<mesh.count;i++) {
          const instance = new THREE.Mesh(mesh.geometry, mesh.material);
          mesh.getMatrixAt(i, instance.matrix); instance.matrixAutoUpdate = false;
          group.add(instance);
        }
        mesh.parent.add(group); mesh.visible=false;
        return {mesh,group};
      });
      try { tracer.setScene(scene, camera); }
      finally {
        expanded.forEach(({mesh,group})=>{group.removeFromParent();mesh.visible=true;});
      }
      currentGeneration = token;
      report('rendering');
      function sample() {
        if (disposed || !enabled || currentGeneration !== generation) return;
        try {
          tracer.renderSample();
          const samples = Math.floor(tracer.samples);
          report(samples >= 32 ? 'complete' : 'rendering', samples);
          // Yield between tiles so input and the raster fallback remain responsive.
          if (samples < 32) frame = setTimeout(sample, 35);
        } catch (error) { fail(error); }
      }
      frame = setTimeout(sample, 0);
    } catch (error) { fail(error); }
  }
  function fail(error) {
    console.warn('Bob path tracing unavailable; interactive rendering continues.', error);
    failed = true;
    cancel();
    report('unavailable');
    raster();
  }
  function setEnabled(value) {
    enabled = Boolean(value);
    cancel();
    if (!enabled) { report('raster'); raster(); return; }
    failed = false;
    if (!renderer.extensions.has('EXT_color_buffer_float')) {
      fail(new Error('Floating point rendering is unavailable')); return;
    }
    raster(); invalidate();
  }
  function dispose() {
    disposed = true;
    cancel();
    tracer?.dispose();
  }
  return { invalidate, setEnabled, dispose };
}
