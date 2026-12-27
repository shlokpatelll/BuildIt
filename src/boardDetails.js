import * as T from 'three';
import { contacts } from '../shared/boards.js';

// A perforated molded lip with inward-sloping walls and a dark recessed floor.
function socketGeometry() {
  const shape = new T.Shape();
  shape.moveTo(-.5,-.5); shape.lineTo(.5,-.5); shape.lineTo(.5,.5); shape.lineTo(-.5,.5); shape.closePath();
  const hole = new T.Path();
  hole.moveTo(-.28,-.28); hole.lineTo(-.28,.28); hole.lineTo(.28,.28); hole.lineTo(.28,-.28); hole.closePath();
  shape.holes.push(hole);
  const g = new T.ExtrudeGeometry(shape,{depth:.18,bevelEnabled:true,bevelSize:.045,bevelThickness:.035,bevelSegments:2});
  return g.rotateX(-Math.PI/2);
}

export function boardDetails(part, group) {
  const [w,h,d] = part.size;
  const bread = part.shape === 'breadboard';
  const points = [...contacts(part)];
  const pitch = Math.min(d*.9/part.rows,w*(bread ? (part.rails ? .052 : .079) : .075));
  const y = h/2;
  function batch(geometry,color,metalness,scale,height) {
    const mesh = new T.InstancedMesh(geometry,new T.MeshStandardMaterial({color,metalness,roughness:.42}),points.length);
    points.forEach(([,p],i) => mesh.setMatrixAt(i,new T.Matrix4().makeScale(...scale).setPosition(p[0],height,p[2])));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  if (bread) {
    batch(socketGeometry(),part.color,0,[pitch,pitch,pitch],y+.12*pitch);
    batch(new T.BoxGeometry(), '#302e2a',.28,[pitch*.66,pitch*.045,pitch*.66],y+.07*pitch);
  } else {
    batch(new T.CylinderGeometry(.5,.5,1,16),'#d1a25d',.58,[pitch*.82,h*.12,pitch*.82],y+h*.05);
    batch(new T.BoxGeometry(),'#252729',0,[pitch*.82,pitch*.55,pitch*.82],-y-pitch*.275);
    batch(new T.BoxGeometry(),'#b9b7a5',.65,[pitch*.27,h+pitch*1.9,pitch*.27],-pitch*.48);
  }
  const canvas = document.createElement('canvas');
  canvas.height=2048; canvas.width=Math.max(256,Math.min(2048,Math.round(2048*w/d)));
  const ctx=canvas.getContext('2d'), W=canvas.width, H=canvas.height;
  const ink=bread?'#384344':'#eff2d4';
  const px=x=>(x/w+.5)*W, py=z=>(z/d+.5)*H;
  ctx.font='bold '+Math.max(8,Math.floor(H*.65/part.rows))+'px monospace';
  ctx.fillStyle=ink; ctx.textBaseline='middle';
  for(const [name,[x,,z]] of points) {
    if(bread && /^[A-J]1$/.test(name)) {ctx.textAlign='center';ctx.fillText(name[0],px(x),H*.027,W*.047);}
    if(bread && name[0]==='A' && (+name.slice(1)===1 || +name.slice(1)%5===0)) {
      ctx.textAlign='right';ctx.fillText(name.slice(1),px(x-pitch*.6),py(z),W*.05);
    }
    if(!bread && part.pinLabels?.[name]) {
      const left=x<0;ctx.textAlign=left?'left':'right';
      ctx.fillText(part.pinLabels[name],px(x+(left?1:-1)*pitch*.5),py(z),W*.19);
    }
  }
  if(bread) {
    ctx.fillStyle='#717773';ctx.fillRect(W*.48,H*.045,W*.04,H*.91);
    if(part.rails) for(const [x,c] of [[.022,'#bf514a'],[.135,'#437bb5'],[.865,'#bf514a'],[.978,'#437bb5']]) {
      ctx.fillStyle=c;ctx.fillRect(W*x,H*.05,W*.004,H*.9);
    }
  }
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  const silk=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({map:tex,transparent:true,alphaTest:0.45,depthWrite:false}));
  silk.rotation.x=-Math.PI/2; silk.position.y=y+.03*pitch;group.add(silk);
}
