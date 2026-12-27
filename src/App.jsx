import { useEffect, useRef, useState } from 'react';
import Preview from './Preview.jsx';
import { reconstruct } from './reconstruct.js';

export default function App() {
  const video = useRef(null);
  const photo = useRef(null);
  const stream = useRef(null);
  const file = useRef(null);
  const [live, setLive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [image, setImage] = useState('');
  const [pixels, setPixels] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => () => stream.current?.getTracks().forEach(track => track.stop()), []);
  useEffect(() => () => { if (image) URL.revokeObjectURL(image); }, [image]);
  function stop() {
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null; setLive(false);
  }
  async function camera() {
    if (live) { stop(); return; }
    setStarting(true); setError('');
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.current.srcObject = stream.current;
      await video.current.play();
      setImage(''); setLive(true);
    } catch { stop(); setError('Camera unavailable. Allow camera access or open a photo.'); }
    finally { setStarting(false); }
  }
  function capture() {
    try {
      const source = live ? video.current : photo.current;
      const w = source.videoWidth || source.naturalWidth;
      const h = source.videoHeight || source.naturalHeight;
      if (!w || !h) throw new Error('Wait for the image to load.');
      const canvas = document.createElement('canvas');
      const scale = 144 / Math.max(w, h);
      canvas.width = Math.max(1, Math.round(w * scale)); canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      setPixels(reconstruct(ctx.getImageData(0, 0, canvas.width, canvas.height))); setError('');
    } catch (e) { setError(e.message); }
  }
  return <main>
    <header><strong>Hardware Project Builder</strong><span>Reconstruction</span></header>
    <section className="panes">
      <article><h2>Camera feed <small>{live ? 'Live' : image ? 'Photo' : 'Offline'}</small></h2>
        <div className="stage input"><video hidden={!live} ref={video} muted playsInline />
          {image && <img src={image} ref={photo} alt="Source for reconstruction" onError={() => setError('Choose a readable image file.')} />}
          {!image && !live && <div className="placeholder"><b>Frame your part</b><p>Use a plain, contrasting background.</p></div>}
        </div>
        <footer><button onClick={camera} disabled={starting}>{starting ? 'Starting…' : live ? 'Stop camera' : 'Start camera'}</button>
          <button disabled={starting} onClick={() => file.current.click()}>Open photo</button>
          <input hidden type="file" accept="image/*" ref={file} onChange={e => { const f = e.target.files[0]; if (f) { stop(); setImage(URL.createObjectURL(f)); setPixels(null); setError(''); } e.target.value = ''; }} /></footer>
      </article>
      <article><h2>3D model <small>Estimated depth</small></h2><div className="stage output">
        <Preview pixels={pixels} onError={setError} />
        {!pixels && <div className="placeholder"><b>Model preview</b><p>Reconstruct a frame to inspect its shape.</p></div>}
      </div><footer><button className="primary" disabled={!live && !image} onClick={capture}>Reconstruct</button>{pixels && <small>Drag to rotate</small>}</footer></article>
    </section>{error && <div role="alert">{error}</div>}
  </main>;
}
