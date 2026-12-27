import { catalogContacts, catalogEntry } from './catalog.js';
// The component's long direction is Z. Row 1 is at negative Z.
export function contacts(part) {
  if(part.shape==='catalog')return catalogContacts(part);
  const [w,h,d] = part.size;
  const pins = new Map();
  const n = part.rows;
  for (let i = 0; i < n; i++) {
    const z = ((i + 0.5) / n - 0.5) * d * 0.9;
    if (part.shape === 'headerBoard') {
      for (const [side,sign] of [['L',-1],['R',1]]) pins.set(side + (i+1), [sign*w*0.44,h/2,z]);
    } else {
      for (let j=0; j<10; j++) {
        const x = (j < 5 ? j-5.5 : j-3.5) * w * (part.rails ? 0.052 : 0.079);
        pins.set('ABCDEFGHIJ'[j]+(i+1), [x,h/2,z]);
      }
      if (part.rails) for (const [name,x] of [['L+',-.455],['L-',-.39],['R+',.39],['R-',.455]]) pins.set(name+(i+1),[x*w,h/2,z]);
    }
  }
  return pins;
}

export function validDetail(p) {
  if(p.shape==='catalog')return typeof p.id==='string'&&/^[\w-]{1,32}$/.test(p.id)&&Boolean(catalogEntry(p.modelId));
  if (p.shape === 'profile') return Array.isArray(p.outline) && p.outline.length >= 3 && p.outline.length <= 48 &&
    p.outline.every(point => Array.isArray(point) && point.length === 2 && point.every(n => Number.isFinite(n) && Math.abs(n) <= .5));
  if (p.shape === 'breadboard' || p.shape === 'headerBoard') {
    if (typeof p.id !== 'string' || !/^[\w-]{1,32}$/.test(p.id) ||
        !Number.isInteger(p.rows) || p.rows < 2 || p.rows > 64) return false;
    if (p.pinLabels === undefined) return true;
    if (!p.pinLabels || typeof p.pinLabels !== 'object') return false;
    const available = contacts(p);
    return Object.entries(p.pinLabels).every(([k,v]) => available.has(k) && typeof v === 'string' && v.length <= 16);
  }
  return true;
}
