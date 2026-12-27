// Bob's r187 workbench renderer: warm lamp, cool window, HDR, soft Vogel PCF,
// ACES and the supplied half-float/MSAA/vignette finishing pass.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { createWorkbench } from './bobWorkbench.js';
import { createBobPathTracing } from './bobPathTracing.js';

// Bob uses sixteen deterministic Vogel taps instead of r187's dithered five.
const pcf = /float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;\s*shadow = \([\s\S]*?\) \* 0\.2;/;
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(pcf,
  'shadow = 0.0; for ( int i = 0; i < 16; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 16, 0.0 ) * radius, shadowCoord.z ) ); shadow *= 0.0625;');

export function createStudio(renderer, scene, camera, onReady = () => {}, {metric=false,onPathStatus}={}) {
  // Retain Bob's settings on real graphics hardware. Software WebGL can
  // otherwise block input for seconds on each MSAA/PCF frame.
  const gl=renderer.getContext(), debug=gl.getExtension('WEBGL_debug_renderer_info');
  const gpu=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'';
  const software=/swiftshader|llvmpipe|software raster/i.test(String(gpu));
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,software?.85:1.5));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.shadowMap.autoUpdate=false;
  scene.background=new THREE.Color('#34302e');
  scene.environmentIntensity=.16;
  let disposed=false,hdr=null,fallback=null;
  const pmrem=new THREE.PMREMGenerator(renderer);
  const room=new RoomEnvironment();
  fallback=pmrem.fromScene(room,.04);room.dispose();scene.environment=fallback.texture;
  const base=import.meta.env.BASE_URL+'bob-library/';
  new HDRLoader().loadAsync(base+'studio-1k.hdr').catch(()=>new HDRLoader().loadAsync(base+'studio-small.hdr')).then(texture=>{
    if(disposed){texture.dispose();return;}
    hdr=texture;hdr.mapping=THREE.EquirectangularReflectionMapping;
    scene.environment=hdr;fallback.dispose();fallback=null;
    onReady();
  }).catch(()=>{});
  const lamp=new THREE.SpotLight(0xffe2c6,1.81,1.8,.4,.8,2);
  lamp.castShadow=true;lamp.shadow.mapSize.setScalar(software?1024:2048);lamp.shadow.radius=4;lamp.shadow.bias=-.0001;
  const windowLight=new THREE.DirectionalLight(0x8ea7cf,.3),bounce=new THREE.DirectionalLight(0xffb27a,.06);
  scene.add(lamp,lamp.target,windowLight,bounce);
  const bench=createWorkbench(scene,{metric,onReady});
  let composer,target,passes=[];
  if(renderer.extensions.has('EXT_color_buffer_float')) {
    try {
      target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:software?0:Math.min(4,renderer.capabilities.maxSamples)});
      composer=new EffectComposer(renderer,target);
      passes=[new RenderPass(scene,camera),new OutputPass(),new ShaderPass({
        uniforms:{tDiffuse:{value:null}},
        vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:'uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;vec2 p=(vUv-.5)*vec2(1.2,1.);c*=mix(1.,.92,smoothstep(.3,.95,length(p)));gl_FragColor=vec4(c,1.);}',
      })];
      passes.forEach(pass=>composer.addPass(pass));
    } catch {composer?.dispose();target?.dispose();composer=null;}
  }
  function fit(bounds) {
    if(bounds.isEmpty())return;
    const {scale,center}=bench.fit(bounds);
    lamp.position.copy(center).add(new THREE.Vector3(-.082,.544,-.127).multiplyScalar(scale));
    lamp.target.position.copy(center);
    lamp.intensity=1.81*scale*scale;lamp.distance=1.8*scale;
    lamp.shadow.normalBias=.0008*scale;
    Object.assign(lamp.shadow.camera,{near:scale*.2,far:scale*1.6});
    lamp.shadow.camera.updateProjectionMatrix();
    windowLight.position.copy(center).add(new THREE.Vector3(-.9,.5,-.74).multiplyScalar(scale));
    bounce.position.copy(center).add(new THREE.Vector3(.6,.3,.9).multiplyScalar(scale));
    windowLight.target.position.copy(center);bounce.target.position.copy(center);
    scene.add(windowLight.target,bounce.target);
    renderer.shadowMap.needsUpdate=true;
  }
  function resize(w,h){
    if(!w||!h)return;
    renderer.setSize(w,h);composer?.setSize(w,h);
    camera.aspect=w/h;camera.updateProjectionMatrix();
  }
  function raster(){
    if(disposed)return;
    if(composer)composer.render();else renderer.render(scene,camera);
  }
  const path=createBobPathTracing({renderer,scene,camera,raster,ready:()=>Boolean(hdr),onStatus:onPathStatus,software});
  function render(){if(disposed)return;raster();path.invalidate();}
  function markShadows(){renderer.shadowMap.needsUpdate=true;}
  function dispose(){
    disposed=true;path.dispose();bench.dispose();lamp.shadow.dispose();
    passes.forEach(p=>p.dispose?.());composer?.dispose();target?.dispose();hdr?.dispose();fallback?.dispose();pmrem.dispose();
  }
  return {fit,resize,render,markShadows,setPathTracing:path.setEnabled,dispose};
}
