import { BOB_CATALOG, KICAD_CACHE } from './catalogData.js';
import { KICAD_INDEX, KICAD_REF } from './kicadIndex.js';
import { findBobModel } from './bobModels.js';

const bob = new Map(BOB_CATALOG.map(p=>[p.id,p]));
const cache = new Map(KICAD_CACHE.map(p=>[p.id,p.size]));
const packages = new Map();
for (const [family,names] of Object.entries(KICAD_INDEX)) for (const name of names) {
  const id='kicad:'+family+':'+name;
  packages.set(id.toLowerCase(),{id,family,name});
}
export const CATALOG_COUNT = bob.size+packages.size;
export const CACHED_COUNT = bob.size+cache.size;
export const KICAD_LICENSE='CC BY-SA 4.0 with KiCad exception; original notices retained';
const base='https://github.com/KiCad/kicad-packages3D/blob/'+KICAD_REF+'/';
const compact = v => String(v??'').toLowerCase().replace(/[^a-z0-9]+/g,'');
export const catalogId = id => typeof id==='string'?(bob.has(id)?id:packages.get(id.toLowerCase())?.id):undefined;

export function catalogEntry(id) {
  const canonical=catalogId(id);
  if(!canonical)return null;
  if(bob.has(canonical)){
    const entry=bob.get(canonical);
    return {...entry,kind:'variant',format:'glb',cached:true,asset:'bob-library/parts/'+canonical+'.glb',
      catalogSource:'Bob hardware models',sourceUrl:'bob-library/manifest.json'};
  }
  const p=packages.get(canonical.toLowerCase()),size=cache.get(canonical);
  const rawPath=p.family+'.3dshapes/'+p.name+'.wrl';
  const module=/^(RF_Module|Display|Module|Sensor(?:_.*)?)$/.test(p.family);
  return {id:canonical,name:p.name,category:p.family,kind:module?'module':'package',format:'wrl',cached:Boolean(size),
    ...(size&&{size:[...size]}),asset:size?'kicad-library/'+p.family+'/'+p.name+'.wrl':null,
    sourceUrl:base+rawPath,source:base+rawPath,catalogSource:'KiCad 3D Model Library (archived snapshot)',license:KICAD_LICENSE,rawPath};
}

// Explicit package/variant identifiers are authoritative, not fuzzy matches or AI URLs.
// Similar-looking packages do not establish an electrical part number.
export function matchCatalog(name, packageId) {
  const label=String(name??'').trim();
  const direct=catalogEntry(label);
  if(direct)return direct;
  // Do not let an explicit unrelated Bob ID override the observed variant.
  const b=findBobModel(label);
  const candidate=b&&catalogEntry(b.id);
  const unsupportedVariant=/\b(?:r4|rev\s*4|every|nano\s*(?:33|esp32|rp2040)|compute module|\bwroom\b)/i.test(label);
  const ambiguousUno=b?.id==='arduino-uno'&&!/\b(?:r3|rev\s*3)\b/i.test(label);
  const ambiguousNano=b?.id==='arduino-nano'&&!/\b(?:v3|328p|ch340g)\b/i.test(label);
  const bareChip=['pca9685','l298n','relay-module'].includes(b?.id)&&!/\b(?:module|board|driver board|breakout|channel)\b/i.test(label);
  if(candidate&&!unsupportedVariant&&!ambiguousUno&&!ambiguousNano&&!bareChip)return candidate;
  const explicit=catalogEntry(packageId);
  if(explicit?.format==='wrl'&&!unsupportedVariant&&!ambiguousUno&&!ambiguousNano&&!/\b(?:arduino|raspberry pi|devkit|dev board)\b/i.test(label))return explicit;
  // Only unambiguous full KiCad model names or exact module identifiers.
  const q=compact(label);
  if(q.length>=4){
    const exact=[...packages.values()].filter(p=>compact(p.name)===q);
    if(exact.length===1)return catalogEntry(exact[0].id);
  }
  return null;
}

function terms(q) {return String(q).toLowerCase().match(/[a-z0-9.]+/g)||[];}
export function searchCatalog(query,limit=12) {
  const value=String(query??'').trim().slice(0,160), tokens=terms(value), q=compact(value);
  const direct=matchCatalog(value);
  const candidates=[...Array.from(bob.values(),p=>p.id),...Array.from(packages.values(),p=>p.id)];
  if(!value)return [...bob.keys(),...cache.keys()].slice(0,limit).map(catalogEntry);
  const ranked=[];
  for(const id of candidates){
    const p=bob.get(id)||packages.get(id.toLowerCase());
    const raw=(p.name+' '+(p.category||p.family||'')+' '+id).toLowerCase(), normalized=compact(raw);
    const exact=compact(p.name)===q||compact(id)===q;
    const all=tokens.length&&tokens.every(t=>raw.includes(t)||normalized.includes(compact(t)));
    if(!exact&&!all&&direct?.id!==id)continue;
    const score=(direct?.id===id?1000:0)+(exact?100:0)+(raw.startsWith(value.toLowerCase())?30:0)+(bob.has(id)?10:0)+(cache.has(id)?5:0);
    ranked.push({id,score});
  }
  return ranked.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,limit).map(x=>catalogEntry(x.id));
}
export function renderSpec(id,size) {
  const entry=catalogEntry(id);
  if(!entry)return null;
  const dims=entry.size||size;
  if(!Array.isArray(dims)||dims.length!==3||!dims.every(n=>Number.isFinite(n)&&n>0&&n<=1000))return null;
  return {...entry,size:[...dims]};
}
export function catalogSummary() {
  return [...BOB_CATALOG.map(p=>catalogEntry(p.id)),...KICAD_CACHE.map(p=>catalogEntry(p.id))];
}
export function catalogContactKeys(id) {
  return Object.keys(bob.get(id)?.anchors||{});
}
export function catalogContacts(part) {
  const anchors=bob.get(part.modelId)?.anchors||{};
  return new Map(Object.entries(anchors).map(([name,p])=>[name,p.map((v,i)=>v*part.size[i])]));
}
