import * as THREE from 'three';

export function surface(part) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = part.color;
  ctx.fillRect(0, 0, 256, 256);
  let seed = 73;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const grain = ['metal', 'wood'].includes(part.finish);
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.085)' : 'rgba(0,0,0,.09)';
    ctx.fillRect(noise() * 256, noise() * 256, grain ? 8 + noise() * 80 : 2, 1);
  }
  if (part.finish === 'wood') {
    ctx.strokeStyle = 'rgba(77,38,12,.16)';
    for (let y=0; y<256; y+=4) {
      ctx.beginPath(); ctx.moveTo(0,y);
      ctx.bezierCurveTo(90,y+14*Math.sin(y*.04),150,y-12,256,y+3);
      ctx.stroke();
    }
  } else if (part.finish === 'rubber' || part.finish === 'plastic') {
    // Fine molded stipple; rubber scatters more light than a plastic shell.
    for (let i=0;i<4500;i++) {
      ctx.fillStyle = 'rgba(0,0,0,' + (part.finish === 'rubber' ? '.12' : '.045') + ')';
      ctx.fillRect(noise()*256,noise()*256,1,2);
    }
  } else if (part.finish === 'pcb') {
    // Subtle woven laminate beneath the solder mask.
    ctx.fillStyle='rgba(214,223,171,.045)';
    for(let i=0;i<256;i+=5) { ctx.fillRect(i,0,1,256); ctx.fillRect(0,i,256,1); }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshPhysicalMaterial({ map: texture, bumpMap: texture, bumpScale: 0.025, clearcoat: part.finish === "pcb" ? 0.42 : part.finish === "plastic" ? 0.2 : 0, clearcoatRoughness: 0.32,
    metalness: part.finish === 'metal' ? 0.65 : 0.06,
    roughness: part.finish === 'rubber' ? 0.95 : part.finish === 'metal' ? 0.38 : 0.65 });
}

export function marking(part) {
  const text = part.label.trim().slice(0, 32);
  if (!text) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#eeeede'; ctx.fillRect(0, 0, 1024, 160);
  ctx.fillStyle = '#202620'; ctx.font = 'bold 108px monospace'; ctx.textAlign = 'center';
  ctx.fillText(text, 512, 118, 950);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const top = part.labelFace === 'top';
  const width = Math.min(part.size[0] * 0.76, part.size[top ? 2 : 1] * 3);
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 6.4), new THREE.MeshStandardMaterial({map}));
  if (top) { decal.rotation.x = -Math.PI / 2; decal.position.y = part.size[1] / 2 + 0.012; }
  else decal.position.z = part.size[2] / 2 + 0.012;
  return decal;
}
