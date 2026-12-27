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
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, bumpMap: texture, bumpScale: 0.025,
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
