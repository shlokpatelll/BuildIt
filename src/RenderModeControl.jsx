import './renderMode.css';

export const initialPathTracing = () => new URLSearchParams(window.location.search).get('pt') === '1' && !matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function RenderModeControl({enabled, onChange, status}) {
  const text=status?.state==='unavailable'?'GPU unavailable — interactive view':
    enabled && status?.state==='complete'?'32 samples · complete':
    enabled && status?.state==='rendering'?status.samples+' / 32 samples':
    enabled?'Settling…':null;
  return <div className="bob-render-mode">
    <button type="button" aria-pressed={enabled} onClick={()=>onChange(!enabled)}>Path trace</button>
    {text && <span role="status">{text}</span>}
  </div>;
}
