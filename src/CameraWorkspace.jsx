import { Card } from './ui/neobrutalism/card';
import { Button } from './ui/neobrutalism/button';
import { Badge } from './ui/neobrutalism/badge';
import WorkspaceHeader from './WorkspaceHeader.jsx';
import { useEffect, useRef, useState } from 'react';
import Preview from './Preview.jsx';
import OutlinePreview from './OutlinePreview.jsx';
import { reconstruct } from './reconstruct.js';


export default function CameraWorkspace({ onManual, onImportInventory }) {
  const video = useRef(null);
  const photo = useRef(null);
  const stream = useRef(null);
  const file = useRef(null);
  const [live, setLive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [image, setImage] = useState('');
  const [project, setProject] = useState(null);
  const [outline, setOutline] = useState(null);
  const cameraRequest = useRef(0);
  const [error, setError] = useState('');
  useEffect(() => () => { cameraRequest.current += 1; stream.current?.getTracks().forEach(track => track.stop()); }, []);
  useEffect(() => () => { if (image) URL.revokeObjectURL(image); }, [image]);
  function stop() {
    cameraRequest.current += 1;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null; setLive(false);
  }
  async function camera() {
    if (live) { stop(); return; }
    setStarting(true); setError('');
    const request = ++cameraRequest.current;
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (request !== cameraRequest.current || !video.current) { nextStream.getTracks().forEach(track => track.stop()); return; }
      stream.current = nextStream;
      video.current.srcObject = stream.current;
      await video.current.play();
      if (request !== cameraRequest.current) return;
      setImage(''); setProject(null); setOutline(null); setLive(true);
    } catch { if (request === cameraRequest.current) { stop(); setError('Camera unavailable. Allow camera access or open a photo.'); } }
    finally { setStarting(false); }
  }
  const [busy, setBusy] = useState(false);
  function frame(maxSize) {
    const source = live ? video.current : photo.current;
    const w = source?.videoWidth || source?.naturalWidth;
    const h = source?.videoHeight || source?.naturalHeight;
    if (!w || !h) throw new Error('Wait for the image to load.');
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, maxSize / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * scale)); canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
  function estimateOutline() {
    try {
      const canvas = frame(144);
      setOutline(reconstruct(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)));
      setError('');
    } catch (failure) { setError(failure.message); }
  }
  async function capture() {
    setBusy(true); setError('');
    try {
      const canvas = frame(2048);
      const response = await fetch('/api/reconstruct', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: canvas.toDataURL('image/jpeg', 0.94) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setProject(result); setOutline(null);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  function describeContact(endpoint) {
    const [id, key] = endpoint.split(':');
    const board = project.parts.find(p => p.id === id);
    const marking = board?.pinLabels?.[key];
    return [board?.source || id, key, marking].filter(Boolean).join(' ');
  }
  return <main className="camera-workspace">
    <WorkspaceHeader onSwitch={onManual} disabled={busy || starting} />
    <section className="panes">
      <Card><h2>Camera feed <Badge>{live ? 'Live' : image ? 'Photo' : 'Offline'}</Badge></h2>
        <div className="stage input"><video hidden={!live} ref={video} muted playsInline />
          {image && <img src={image} ref={photo} alt="Source for reconstruction" onError={() => setError('Choose a readable image file.')} />}
          {!image && !live && <div className="placeholder"><b>Add your hardware</b><p>Start the camera or open a photo of your parts.</p></div>}
        </div>
        <footer><Button variant="neutral" onClick={camera} disabled={starting || busy}>{starting ? 'Starting…' : live ? 'Stop camera' : 'Start camera'}</Button>
          <Button variant="neutral" disabled={starting || busy} onClick={() => file.current.click()}>Open photo</Button>
          <input hidden type="file" accept="image/*" ref={file} onChange={e => { const f = e.target.files[0]; if (f) { stop(); setImage(URL.createObjectURL(f)); setProject(null); setOutline(null); setError(''); } e.target.value = ''; }} /></footer>
      </Card>
      <Card className="design"><h2>{outline ? 'Local outline' : project?.title || 'Assembled project'} <Badge>{outline ? 'Estimated depth' : 'Claude Opus 5.6'}</Badge></h2><div className="stage output">
        {outline ? <OutlinePreview pixels={outline} onError={setError} /> : <Preview parts={project?.parts} wires={project?.wires} onError={setError} />}
        {!project && !outline && <div className="placeholder"><b>{busy ? 'Building your model…' : 'Model preview'}</b><p>{busy ? 'Identifying parts and arranging the assembly.' : 'Your assembled design will appear here.'}</p></div>}
      </div>{project && !outline && <div className="brief"><p>{project.summary}</p><Button variant="neutral" popoverTarget="inventory-list">Inventory ({project.inventory.length})</Button><div popover="auto" id="inventory-list"><h3>Parts inventory</h3><ul>{project.inventory.map(i => <li key={i.name}><span>{i.name}</span><strong>× {i.quantity}</strong></li>)}</ul><Button variant="neutral" popoverTarget="inventory-list" popoverTargetAction="hide">Close</Button></div>{project.wires?.length > 0 && <select aria-label="Proposed pin connections" defaultValue=""><option value="">Inspect pin connections ({project.wires.length})</option>{project.wires.map((w,i) => <option key={i} value={i}>{describeContact(w.from)} → {describeContact(w.to)} · {w.note}</option>)}</select>}<Button variant="neutral" onClick={() => onImportInventory(project.inventory, project.title)} disabled={busy || starting}>Plan this inventory</Button></div>}{outline && <div className="brief"><p>Local silhouette estimate only. Depth and part identity are not measured.</p>{project && <Button variant="neutral" onClick={() => setOutline(null)}>Show finished project</Button>}</div>}<footer><Button variant="default" disabled={busy || starting || (!live && !image)} onClick={capture}>{busy ? 'Modeling…' : 'Design project'}</Button><Button variant="neutral" disabled={busy || starting || (!live && !image)} onClick={estimateOutline}>Estimate outline</Button>{(project || outline) && <small>Drag to rotate</small>}</footer></Card>
    </section>{error && <div role="alert">{error}</div>}
  </main>;
}
