import { useMemo, useState } from 'react';
import { CATALOG_COUNT, searchCatalog } from '../shared/catalog.js';
import './catalog.css';

export function CatalogBadge({part}) {
  const model=part.catalog;
  if(!model)return <small className="catalog-unmatched">{part.catalogStatus==='unavailable'?'Catalog model unavailable':part.catalogStatus==='uncertain'?'Identification uncertain':'Estimated geometry'}</small>;
  return <div className="catalog-attribution">
    <small>{model.kind==='variant'?'Catalog variant':model.kind==='module'?'Catalog module':'Catalog package'} · {model.name}</small>
    <small>{model.size?.map(n=>Number(n.toFixed(2))).join(' × ')} mm · <a href={model.sourceUrl} target="_blank" rel="noreferrer">{model.catalogSource?.includes('KiCad')?'KiCad source':'Bob source'}</a></small>
    {model.kind==='package'&&<small>Geometry only — verify electrical identity and pinout.</small>}
  </div>;
}
export default function CatalogPicker({name, selected, onSelect}) {
  const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[busy,setBusy]=useState(''),[error,setError]=useState('');
  const text=query||name;
  const results=useMemo(()=>open?searchCatalog(text,10):[],[open,text]);
  async function choose(entry){
    setBusy(entry.id);setError('');
    try{
      const response=await fetch('/api/catalog/resolve?id='+encodeURIComponent(entry.id));
      const result=await response.json();
      if(!response.ok)throw Error(result.error||'Model lookup failed');
      onSelect(result.model);setOpen(false);setQuery('');
    }catch(e){setError(e.message);}finally{setBusy('');}
  }
  return <div className="catalog-picker desk-form-wide">
    <div className="catalog-picker-action">
      <button type="button" className="desk-button desk-button-muted" onClick={()=>setOpen(v=>!v)}>{open?'Close catalog':'Find 3D model'}</button>
      {selected&&<button type="button" className="desk-button desk-button-muted" onClick={()=>onSelect(null)}>Clear selection</button>}
    </div>
    {selected&&<CatalogBadge part={{catalog:selected}}/>}
    {open&&<div className="catalog-search">
      <label>Search component catalog
        <input aria-label="Search component catalog" value={query} placeholder={name||'e.g. DIP-8, ESP32, 0805'} onChange={e=>setQuery(e.target.value)} />
      </label>
      <small>{CATALOG_COUNT.toLocaleString()} indexed models · cached and online</small>
      {results.length===0&&<small>No exact results. Try a manufacturer model or the footprint name.</small>}
      <div className="catalog-results" aria-label="Catalog results">
        {results.map(p=><button key={p.id} type="button" disabled={Boolean(busy)} onClick={()=>choose(p)}>
          <strong>{p.name}</strong><small>{p.kind==='variant'?'Detailed variant':p.kind==='module'?'Module geometry':'Package geometry'} · {p.cached?'Cached':'Online lookup'}{busy===p.id?' · Loading…':''}</small>
        </button>)}
      </div>
      {error&&<small role="alert">{error}</small>}
    </div>}
  </div>;
}
