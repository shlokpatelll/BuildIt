import { captureCanvas, captureJpeg, videoConstraints } from './cameraInput.js';
import BuildControls from './BuildControls.jsx';
import { buildSteps } from '../shared/buildSteps.js';
import { Card } from './ui/neobrutalism/card';
import { Button } from './ui/neobrutalism/button';
import { Badge } from './ui/neobrutalism/badge';
import WorkspaceHeader from './WorkspaceHeader.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import Preview from './Preview.jsx';
import { CatalogBadge } from './CatalogPicker.jsx';
import OutlinePreview from './OutlinePreview.jsx';
import { reconstruct } from './reconstruct.js';


function cameraErrorMessage(error) {
  switch (error.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera access was blocked. In Safari, allow localhost under Settings → Websites → Camera. Also check System Settings → Privacy & Security → Camera for your browser.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'The selected camera is unavailable. Lock the nearby iPhone, then select it again or try Default camera.';
    case 'NotReadableError':
    case 'AbortError':
      return 'The camera could not start. Close other apps using the camera, lock your iPhone, and try again.';
    default:
      return `Camera could not start (${error.name || 'unknown error'}). Try opening this page in Safari.`;
  }
}

export default function CameraWorkspace({ onManual, onImportInventory }) {
  const video = useRef(null);
  const photo = useRef(null);
  const stream = useRef(null);
  const file = useRef(null);
  const [live, setLive] = useState(false);
  const [resolution, setResolution] = useState('');
  const [starting, setStarting] = useState(false);
  const [image, setImage] = useState('');
  const [project, setProject] = useState(null);
  const [outline, setOutline] = useState(null);
  const [buildGoal, setBuildGoal] = useState('');
  const submittedGoal = useRef('');
  const [editing, setEditing] = useState(false);
  const [command, setCommand] = useState('');
  const [stepIndex, setStepIndex] = useState(null);
  const [replay, setReplay] = useState(0);
  const approved = stepIndex !== null;
  const steps = useMemo(() => project ? buildSteps(project) : [], [project]);
  const workspace = useRef(null);
  const sourceFrame = useRef('');
  function approve() {
    setEditing(false); setStepIndex(0); setError('');
    workspace.current?.requestFullscreen?.().catch(() => {});
  }
  function exitBuild() {
    setStepIndex(null);
    if (document.fullscreenElement === workspace.current) document.exitFullscreen().catch(() => {});
  }
  useEffect(() => {
    if (!approved) return;
    function key(e) { if (e.key === 'Escape') exitBuild(); }
    function changed() { if (!document.fullscreenElement) setStepIndex(null); }
    document.addEventListener('fullscreenchange',changed);
    window.addEventListener('keydown',key);
    return () => { document.removeEventListener('fullscreenchange',changed); window.removeEventListener('keydown',key); };
  },[approved]);
  const [cameras, setCameras] = useState([]);
  const [cameraId, setCameraId] = useState('');
  const cameraRequest = useRef(0);
  useEffect(() => {
    const media = navigator.mediaDevices;
    let mounted = true;
    async function refresh() {
      const devices = await media?.enumerateDevices().catch(() => []);
      if (mounted) setCameras((devices || []).filter(d => d.kind === 'videoinput' && d.deviceId && d.label));
    }
    refresh();
    media?.addEventListener('devicechange', refresh);
    return () => { mounted = false; media?.removeEventListener('devicechange', refresh); };
  }, [live]);
  const [error, setError] = useState('');
  useEffect(() => () => { cameraRequest.current += 1; stream.current?.getTracks().forEach(track => track.stop()); }, []);
  useEffect(() => () => { if (image) URL.revokeObjectURL(image); }, [image]);
  function stop() {
    cameraRequest.current += 1;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null; setLive(false);
  }
  async function camera(selected = cameraId, switching = false) {
    if (live && !switching) { stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('This browser cannot access a camera here. Open the local project builder in Safari on your Mac.');
      return;
    }
    setStarting(true); setError('');
    const request = ++cameraRequest.current;
    let replacedStream = false;
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(selected), audio: false });
      if (request !== cameraRequest.current || !video.current) { nextStream.getTracks().forEach(track => track.stop()); return; }
      stream.current?.getTracks().forEach(track => track.stop());
      stream.current = nextStream;
      replacedStream = true;
      setCameraId(nextStream.getVideoTracks()[0]?.getSettings().deviceId || selected);
      video.current.srcObject = stream.current;
      await video.current.play();
      if (request !== cameraRequest.current) return;
      setEditing(false); setCommand(''); setImage(''); setProject(null); setOutline(null); setLive(true);
    } catch (error) {
      if (request === cameraRequest.current) {
        if (!switching || replacedStream) stop();
        setError(cameraErrorMessage(error));
      }
    }
    finally { setStarting(false); }
  }
  const [busy, setBusy] = useState(false);
  function estimateOutline() {
    try {
      const canvas = captureCanvas(live ? video.current : photo.current, 144);
      setOutline(reconstruct(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)));
      setError('');
    } catch (failure) { setError(failure.message); }
  }
  async function capture(revise = false) {
    setBusy(true); setError('');
    try {
      const jpeg = revise ? sourceFrame.current : captureJpeg(live ? video.current : photo.current);
      const instruction = revise ? submittedGoal.current : buildGoal.trim();
      const response = await fetch('/api/reconstruct', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: jpeg, ...(instruction && { instruction }), ...(revise && { revision: { command, project } }) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      submittedGoal.current = instruction;
      sourceFrame.current = jpeg; setProject(result); setOutline(null); setEditing(false); setCommand('');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  function describeContact(endpoint) {
    const [id, key] = endpoint.split(':');
    const board = project.parts.find(p => p.id === id);
    const marking = board?.pinLabels?.[key];
    return [board?.source || id, key, marking].filter(Boolean).join(' ');
  }
  return <main ref={workspace} className={"camera-workspace" + (approved ? " approved" : "")}>
    <WorkspaceHeader onSwitch={onManual} disabled={busy || starting} />
    <section className="panes">
      <Card><h2>Camera feed <Badge>{live ? ['Live', resolution].filter(Boolean).join(' · ') : image ? 'Photo' : 'Offline'}</Badge></h2>
        <div className="stage input"><video hidden={!live && !starting} ref={video} onResize={({ currentTarget: v }) => setResolution(v.videoWidth ? v.videoWidth + ' × ' + v.videoHeight : '')} muted playsInline />
          {image && <img src={image} ref={photo} alt="Source for reconstruction" onError={() => setError('Choose a readable image file.')} />}
          {!image && !live && <div className="placeholder"><b>Add your hardware</b><p>Start the camera or open a photo of your parts.</p></div>}
        </div>
        <label className="build-goal">
          <span>What do you want to build? <small>(optional)</small></span>
          <input value={buildGoal} onChange={e => setBuildGoal(e.target.value)} maxLength={2000}
            disabled={busy} placeholder="E.g. a distance meter with a push button" />
        </label>
        <footer>{cameras.length > 0 && <select aria-label="Camera source" value={cameraId} disabled={starting || busy} onChange={e=>{
          const id=e.target.value;
          if(live) camera(id,true); else setCameraId(id);
        }}><option value="">Default camera</option>{cameras.map(d=><option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}</select>}<Button variant="neutral" onClick={()=>camera()} disabled={starting || busy}>{starting ? 'Starting…' : live ? 'Stop camera' : 'Start camera'}</Button>
          <Button variant="neutral" disabled={starting || busy} onClick={() => file.current.click()}>Open photo</Button>
          <input hidden type="file" accept="image/*" ref={file} onChange={e => { const f = e.target.files[0]; if (f) { stop(); setEditing(false); setCommand(''); setImage(URL.createObjectURL(f)); setProject(null); setOutline(null); setError(''); } e.target.value = ''; }} /></footer>
      </Card>
      <Card className="design"><h2>{outline ? 'Local outline' : project?.title || 'Assembled project'} {approved ? <Button variant="neutral" size="sm" onClick={exitBuild}>Exit build</Button> : <Badge>{outline ? 'Estimated depth' : 'Catalog-based design'}</Badge>}</h2><div className="stage output">
        {outline ? <OutlinePreview pixels={outline} onError={setError} /> : <Preview parts={project?.parts} wires={project?.wires} steps={approved ? steps : null} stepIndex={stepIndex} replay={replay} onError={setError} />}
        {!project && !outline && <div className="placeholder"><b>{busy ? 'Building your model…' : 'Model preview'}</b><p>{busy ? 'Identifying parts, searching the component catalog, then arranging the assembly.' : 'Your assembled design will appear here.'}</p></div>}
      </div>
      {approved && <BuildControls steps={steps} index={stepIndex} setIndex={setStepIndex} onReplay={() => setReplay(v=>v+1)} onExit={exitBuild} />}
      {project && !outline && !approved && <>
        <div popover="auto" id="inventory-list"><h3>{project.title}</h3><p>{project.summary}</p>
          <p>{project.inventory.filter(i=>i.catalog).reduce((n,i)=>n+i.quantity,0)} catalog-matched parts · verify uncertain identifications before building.</p>
          <ul>{project.inventory.map(i => <li className="catalog-inventory-row" key={i.name}><span>{i.name}</span><strong>× {i.quantity}</strong><CatalogBadge part={i}/></li>)}</ul>
          {!!project.wires?.length && <select aria-label="Proposed pin connections" defaultValue=""><option value="">Inspect pin connections</option>{project.wires.map((w,i)=><option key={i} value={i}>{describeContact(w.from)} → {describeContact(w.to)} · {w.note}</option>)}</select>}
          <Button variant="neutral" disabled={busy || (!live && !image)} popoverTarget="inventory-list" popoverTargetAction="hide" onClick={()=>capture(false)}>Generate another design</Button>
          <Button variant="neutral" disabled={busy || (!live && !image)} popoverTarget="inventory-list" popoverTargetAction="hide" onClick={estimateOutline}>Estimate outline</Button>
          <Button variant="neutral" disabled={busy} onClick={() => onImportInventory(project.inventory,project.title)}>Plan this inventory</Button>
          <Button variant="neutral" popoverTarget="inventory-list" popoverTargetAction="hide">Close</Button>
        </div>
        {editing && <form className="revision" onSubmit={e=>{e.preventDefault();capture(true);}}>
          <input autoFocus aria-label="Design change" maxLength={2000} placeholder="What would you like to change?" value={command} onChange={e=>setCommand(e.target.value)} />
          <Button type="submit" disabled={busy || !command.trim()}>{busy?'Updating…':'Apply change'}</Button>
        </form>}
        <footer><Button disabled={busy} onClick={approve}>Approve Design</Button>
          <Button variant="neutral" disabled={busy} onClick={()=>setEditing(v=>!v)}>{editing?'Cancel edit':'Edit design'}</Button>
          <Button variant="neutral" popoverTarget="inventory-list">Details</Button>
        </footer>
      </>}
      {outline && <div className="brief"><p>Local silhouette estimate only. Depth and part identity are not measured.</p>{project && <Button variant="neutral" onClick={() => setOutline(null)}>Show finished project</Button>}</div>}{(!project || outline) && <footer><Button variant="default" disabled={busy || starting || (!live && !image)} onClick={()=>capture(false)}>{busy ? 'Modeling…' : 'Design project'}</Button><Button variant="neutral" disabled={busy || starting || (!live && !image)} onClick={estimateOutline}>Estimate outline</Button>{(project || outline) && <small>Drag to rotate</small>}</footer>}</Card>
    </section>{error && <div role="alert">{error}</div>}
  </main>;
}
