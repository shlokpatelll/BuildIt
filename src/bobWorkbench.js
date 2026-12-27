import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Bob's original charcoal cutting mat, wear map and oak workbench. The camera
// renderer uses unnumbered guides because its photograph-derived units are
// estimates, not calibrated measurements.
function matTexture(metric) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = Math.round(2048 * 320 / 460);
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height, px = w / 460;
  ctx.fillStyle = '#4d5154'; ctx.fillRect(0, 0, w, h);
  let seed = 73;
  const random = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  const img = ctx.getImageData(0, 0, w, h);
  for (let i=0; i<img.data.length; i+=4) {
    const noise = (random() - .5) * 7;
    for (let j=0;j<3;j++) img.data[i+j] += noise;
  }
  ctx.putImageData(img, 0, 0);
  for (let mm=0;mm<=460;mm+=5) {
    ctx.fillStyle = mm%10 ? 'rgba(30,32,34,.35)' : mm%50 ? 'rgba(150,154,156,.30)' : 'rgba(176,179,181,.48)';
    ctx.fillRect(Math.round(mm*px), 0, mm%10?.8:mm%50?1.2:2, h);
  }
  for (let mm=0;mm<=320;mm+=5) {
    ctx.fillStyle = mm%10 ? 'rgba(30,32,34,.35)' : mm%50 ? 'rgba(150,154,156,.30)' : 'rgba(176,179,181,.48)';
    ctx.fillRect(0, Math.round(mm*px), w, mm%10?.8:mm%50?1.2:2);
  }
  ctx.fillStyle = 'rgba(196,199,200,.62)'; ctx.font = '500 14px Helvetica, Arial, sans-serif'; ctx.textBaseline='middle';
  if (metric) {
    ctx.textAlign='center';
    for (let cm=1;cm<46;cm++) ctx.fillText(String(cm), cm * 10 * px, 4.5 * px);
    ctx.textAlign='left';
    for (let cm=1;cm<32;cm++) ctx.fillText(String(cm), 2 * px, cm * 10 * px);
  }
  ctx.strokeStyle='rgba(190,194,196,.42)'; ctx.lineWidth=1.4;
  const ox=30*px, oy=h-25*px;
  for (const angle of [30,45,60]) {
    const length=(angle===45?170:120)*px, a=angle*Math.PI/180;
    ctx.setLineDash([5*px,3*px]); ctx.beginPath(); ctx.moveTo(ox,oy); ctx.lineTo(ox+Math.cos(a)*length,oy-Math.sin(a)*length);ctx.stroke();
    ctx.setLineDash([]);ctx.fillText(angle+'°',ox+Math.cos(a)*(length+6*px),oy-Math.sin(a)*(length+6*px));
  }
  ctx.globalAlpha=.07;ctx.strokeStyle='#000';
  for(let i=0;i<260;i++) {
    const x=random()*w,y=random()*h,a=random()*Math.PI*2,l=20+random()*140;
    ctx.lineWidth=random()*1.4+.3;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
  return tex;
}
function matWearTexture() {
  const c = document.createElement('canvas');c.width=512;c.height=356;
  const x=c.getContext('2d'); x.fillStyle='#e6e6e6';x.fillRect(0,0,512,356);
  const g=x.createRadialGradient(256,190,20,256,190,240);
  g.addColorStop(0,'#b2b2b2');g.addColorStop(1,'rgba(230,230,230,0)');x.fillStyle=g;x.fillRect(0,0,512,356);
  return new THREE.CanvasTexture(c);
}
export function createWorkbench(scene, {metric=false, onReady=()=>{}}={}) {
  const group = new THREE.Group();
  group.name='Bob oak workbench';
  scene.add(group);
  // Labeling is only valid if the desk uses the real 1000 units per metre.
  const matMap=matTexture(false), metricMap=metric?matTexture(true):null, wear=matWearTexture();
  const matMaterial=new THREE.MeshPhysicalMaterial({map:matMap,roughness:1,roughnessMap:wear,sheen:.15,sheenRoughness:.8});
  const deskMaterial=new THREE.MeshPhysicalMaterial({color:0xb49068,roughness:.7,normalScale:new THREE.Vector2(.6,.6)});
  const mat=new THREE.Mesh(new THREE.BoxGeometry(.46,.002,.32),matMaterial);
  const desk=new THREE.Mesh(new RoundedBoxGeometry(2.4,.038,1.2,4,.003),deskMaterial);
  mat.position.y=-.001; desk.position.set(.02,-.0021-.019,.12);
  mat.receiveShadow=desk.receiveShadow=true;
  group.add(desk,mat);
  let disposed=false;
  const textures=[];
  const loader=new THREE.TextureLoader();
  const base=import.meta.env.BASE_URL+'bob-library/workbench/';
  Promise.all([['oak-diffuse.webp',true],['oak-rough.webp',false],['oak-nor_gl.webp',false]].map(async ([file,srgb])=>{
    try {
      const t=await loader.loadAsync(base+file);
      if(disposed){t.dispose();return null;}
      t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;
      t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(7.5,3.75);t.anisotropy=8;
      textures.push(t);return t;
    } catch {return null;}
  })).then(([color,roughness,normal])=>{
    if(disposed)return;
    if(color){deskMaterial.color.set(0xffffff);deskMaterial.map=color;}
    deskMaterial.roughnessMap=roughness;deskMaterial.normalMap=normal;deskMaterial.needsUpdate=true;
    onReady();
  });
  function fit(bounds) {
    const center=bounds.getCenter(new THREE.Vector3()), size=bounds.getSize(new THREE.Vector3());
    const scale=Math.max(metric?1000:0.01,size.x/.31,size.z/.22,size.y/.19);
    group.position.set(center.x,bounds.min.y-Math.max(.00005*scale,1e-5),center.z);
    group.scale.setScalar(scale);
    matMaterial.map=metricMap&&scale===1000?metricMap:matMap;
    return {scale,center:new THREE.Vector3(center.x,bounds.min.y,center.z)};
  }
  function dispose(){
    disposed=true;scene.remove(group);
    mat.geometry.dispose();desk.geometry.dispose();matMaterial.dispose();deskMaterial.dispose();
    matMap.dispose();metricMap?.dispose();wear.dispose();textures.forEach(t=>t.dispose());
  }
  return {fit,dispose};
}
