import { VRMLLoader } from 'three/addons/loaders/VRMLLoader.js';
import * as THREE from 'three';
import { catalogEntry, matchCatalog, searchCatalog, KICAD_LICENSE } from '../shared/catalog.js';
import { KICAD_REF } from '../shared/kicadIndex.js';

const online = new Map();
const pending = new Map();
const MAX_BYTES=1_500_000, MAX_CACHED=32;
const rawBase='https://raw.githubusercontent.com/KiCad/kicad-packages3D/'+KICAD_REF+'/';
const safeVRML = text => /^#VRML V2\.0 utf8(?:\r?\n|\s)/i.test(text) &&
  !/\b(?:Inline|ImageTexture|MovieTexture|AudioClip|Script)\s*\{|\bEXTERNPROTO\b/i.test(text);
export function measureVRML(text) {
  if(!safeVRML(text))throw Error('Unsupported KiCad model format');
  const model=new VRMLLoader().parse(text,'');
  const group=new THREE.Group();group.add(model);model.rotation.x=-Math.PI/2;group.updateMatrixWorld(true);
  try{
    // KiCad's WRL units are 0.1 inch; the rotation converts Z-up into Y-up.
    const size=new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3()).multiplyScalar(2.54).toArray().map(v=>Math.round(v*1000)/1000);
    if(!size.every(v=>Number.isFinite(v)&&v>0&&v<=1000))throw Error('Invalid KiCad model bounds');
    return size;
  }finally{group.traverse(o=>{o.geometry?.dispose();for(const m of [].concat(o.material||[]))m.dispose();});}
}
async function fetchOnline(entry) {
  const existing=online.get(entry.id);
  if(existing){online.delete(entry.id);online.set(entry.id,existing);return existing;}
  if(pending.has(entry.id))return pending.get(entry.id);
  if(pending.size>=4)throw Error('Catalog is busy; retry in a moment.');
  const task=(async()=>{
    const res=await fetch(rawBase+entry.rawPath,{signal:AbortSignal.timeout(12000),redirect:'error'});
    if(!res.ok)throw Error('KiCad model unavailable ('+res.status+').');
    if(Number(res.headers.get('content-length'))>MAX_BYTES)throw Error('Model exceeds catalog size limit.');
    const reader=res.body?.getReader();if(!reader)throw Error('No model response');
    let total=0;const chunks=[];
    try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BYTES){await reader.cancel();throw Error('Model exceeds catalog size limit.');}chunks.push(value);}}
    finally{reader.releaseLock();}
    const text=Buffer.concat(chunks,total).toString('utf8'),size=measureVRML(text);
    const record={text,size};online.set(entry.id,record);
    if(online.size>MAX_CACHED)online.delete(online.keys().next().value);
    return record;
  })();
  pending.set(entry.id,task);
  try{return await task;}finally{pending.delete(entry.id);}
}
export async function resolveCatalogEntry(id) {
  const entry=catalogEntry(id);
  if(!entry)return null;
  if(entry.cached)return entry;
  try{const {size}=await fetchOnline(entry);return {...entry,size,asset:'/api/catalog/model?id='+encodeURIComponent(entry.id)};}
  catch{return null;}
}
// No arbitrary URLs, IDs or AI dimensions are trusted. Uncertain detected
// variants remain unmatched; a builder can explicitly select a catalog entry.
export async function enrichPart(part,{detected=false}={}) {
  if(!part||typeof part.name!=='string')return part;
  const {catalog:discarded,catalogId:claimed,catalogStatus:prior,...clean}=part;
  const confidence=part.confidence;
  const uncertain=(detected || (typeof confidence==='number'&&!claimed))&&(typeof confidence!=='number'||confidence<.75||!String(part.evidence||part.details||'').trim());
  let match=uncertain?null:matchCatalog(part.name,part.packageId);
  // A human selection (or an already-resolved saved inventory) is explicit.
  if(!detected&&claimed)match=catalogEntry(claimed)||match;
  const resolved=match?await resolveCatalogEntry(match.id):null;
  if(!resolved)return {...clean,catalogStatus:uncertain?'uncertain':match?'unavailable':'unmatched',...(match&&{candidateId:match.id})};
  const catalog={id:resolved.id,name:resolved.name,kind:resolved.kind,size:resolved.size,sourceUrl:resolved.sourceUrl,
    catalogSource:resolved.catalogSource,license:resolved.license,format:resolved.format,cached:resolved.cached};
  return {...clean,catalogId:resolved.id,catalogStatus:'matched',catalog,dimensions:{x:resolved.size[0],y:resolved.size[1],z:resolved.size[2]}};
}
export async function enrichInventory(parts,options) {
  const resolved=[];
  for(let i=0;i<parts.length;i+=4)resolved.push(...await Promise.all(parts.slice(i,i+4).map(p=>enrichPart(p,options))));
  return resolved;
}
export function registerCatalogRoutes(app) {
  app.get('/api/catalog/search',(req,res)=>res.json({results:searchCatalog(String(req.query.q||''),16)}));
  app.get('/api/catalog/resolve',async(req,res)=>{
    const e=await resolveCatalogEntry(String(req.query.id||''));
    if(!e)return res.status(404).json({error:'No accessible 3D model for this catalog ID.'});
    res.json({model:e});
  });
  app.get('/api/catalog/model',async(req,res)=>{
    const entry=catalogEntry(String(req.query.id||''));
    if(!entry||entry.format!=='wrl'||entry.cached)return res.status(404).json({error:'Unknown online catalog model.'});
    try{const record=await fetchOnline(entry);res.type('text/plain').set('Cache-Control','public, max-age=86400').send(record.text);}
    catch{return res.status(503).json({error:'KiCad model unavailable. Use a cached model or verify the connection.'});}
  });
}
