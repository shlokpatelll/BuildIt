import React, { useCallback, useEffect, useRef, useState } from 'react';
import { captureJpeg, videoConstraints } from '../../cameraInput.js';
import './desk.css';
import CatalogPicker, { CatalogBadge } from '../../CatalogPicker.jsx';
import { matchCatalog } from '../../../shared/catalog.js';

const SCAN_INTERVAL = 15000;

const emptyForm = {
  name: '',
  type: '',
  quantity: '1',
  details: '',
  x: '',
  y: '',
  z: '',
};

function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `part-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function normalizedName(name) {
  return name.trim().toLowerCase();
}

function validDimensions(dimensions) {
  if (!dimensions) return undefined;
  const values = [Number(dimensions.x), Number(dimensions.y), Number(dimensions.z)];
  if (!values.every((value) => Number.isFinite(value) && value > 0)) return undefined;
  return { x: values[0], y: values[1], z: values[2] };
}

function reconcileParts(detected, existing) {
  const usedIds = new Set();
  const reservedIds = new Set(existing.map((part) => part.id));
  const inventory = [];

  for (const detectedPart of detected) {
    if (typeof detectedPart?.name !== 'string' || !detectedPart.name.trim()) continue;

    const match = existing.find((part) => (
      part.id === detectedPart.id && !usedIds.has(part.id)
    )) ?? existing.find((part) => (
      normalizedName(part.name) === normalizedName(detectedPart.name)
      && !usedIds.has(part.id)
    ));

    const suggestedId = typeof detectedPart.id === 'string' ? detectedPart.id.trim() : '';
    const id = match?.id ?? (
      suggestedId && !usedIds.has(suggestedId) && !reservedIds.has(suggestedId)
        ? suggestedId
        : newId()
    );

    const quantity = Math.floor(Number(detectedPart.quantity));
    const confidence = detectedPart.confidence;
    const part = {
      id,
      name: detectedPart.name.trim(),
      type: typeof detectedPart.type === 'string' ? detectedPart.type.trim() : 'Unknown',
      quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
      details: typeof detectedPart.details === 'string' ? detectedPart.details : '',
      confidence: typeof confidence === 'number' && Number.isFinite(confidence)
        ? Math.min(1, Math.max(0, confidence))
        : null,
    };

    const dimensions = validDimensions(detectedPart.dimensions);
    if (dimensions) part.dimensions = dimensions;
    if(detectedPart.catalog){part.catalog=detectedPart.catalog;part.catalogId=detectedPart.catalogId;}
    part.catalogStatus=detectedPart.catalogStatus;
    if(detectedPart.packageId)part.packageId=detectedPart.packageId;
    if(detectedPart.evidence)part.evidence=detectedPart.evidence;
    usedIds.add(id);
    inventory.push(part);
  }
  return inventory;
}

async function readPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return captureJpeg(image);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function CameraIcon({ className }) {
  return (
    <svg className={className} width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 6.5h3l2-2h6l2 2h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="12" cy="13.5" r="4" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function ScanIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M4 12h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m15.5 5.5 3 3M4 20l4.5-1 12-12a2.12 2.12 0 0 0-3-3l-12 12L4 20Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function RemoveIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 7h14M10 7V4h4v3m3 0-.7 13H7.7L7 7m3 4v5m4-5v5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ConfidenceBadge({ confidence }) {
  if (confidence === null || confidence === undefined) {
    return <span className="desk-confidence desk-confirmed">Builder entered</span>;
  }
  const percentage = Math.round(confidence * 100);
  const uncertain = percentage < 75;
  return (
    <span className={`desk-confidence ${uncertain ? 'desk-uncertain' : 'desk-confident'}`}>
      {uncertain ? 'Verify · ' : ''}{percentage}% confidence
    </span>
  );
}

function PartForm({ initialPart, onSave, onCancel }) {
  const [form, setForm] = useState(() => initialPart ? {
    name: initialPart.name,
    type: initialPart.type ?? '',
    quantity: String(initialPart.quantity),
    details: initialPart.details ?? '',
    x: String(initialPart.dimensions?.x ?? ''),
    y: String(initialPart.dimensions?.y ?? ''),
    z: String(initialPart.dimensions?.z ?? ''),
  } : emptyForm);
  const [error, setError] = useState('');
  const [selectedCatalog,setSelectedCatalog]=useState(initialPart?.catalog||null);
  function selectCatalog(entry){
    setSelectedCatalog(entry);
    if(entry)setForm(v=>({...v,name:v.name.trim()||entry.name,x:String(entry.size[0]),y:String(entry.size[1]),z:String(entry.size[2])}));
  }

  function change(event) {
    if(event.target.name==='name'){setSelectedCatalog(null);}
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError('');
  }

  function submit(event) {
    event.preventDefault();
    const quantity = Number(form.quantity);
    if (!form.name.trim()) {
      setError('Enter a part name.');
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      setError('Enter a whole-number quantity greater than zero.');
      return;
    }
    const hasDimensions = [form.x, form.y, form.z].some((value) => value.trim());
    const dimensions = validDimensions(form);
    if (hasDimensions && !dimensions) {
      setError('Enter all three dimensions as positive measurements in millimeters.');
      return;
    }
    const part = {
      id: initialPart?.id ?? newId(),
      name: form.name.trim(),
      type: form.type.trim() || 'Other',
      quantity,
      details: form.details.trim(),
      confidence: null,
    };
    const known=selectedCatalog||matchCatalog(form.name);
    if(known?.size){part.catalogId=known.id;part.catalog=known;part.catalogStatus='matched';
      part.dimensions={x:known.size[0],y:known.size[1],z:known.size[2]};
    }else if (dimensions) part.dimensions = dimensions;
    onSave(part);
  }

  return (
    <form className="desk-part-form" onSubmit={submit}>
      <h4>{initialPart ? 'Edit component' : 'Add component'}</h4>
      <div className="desk-form-grid">
        <label className="desk-form-wide">
          Name
          <input name="name" value={form.name} onChange={change} placeholder="e.g. DC motor" autoFocus required />
        </label>
        <CatalogPicker name={form.name} selected={selectedCatalog} onSelect={selectCatalog}/>
        <label>
          Type
          <input name="type" value={form.type} onChange={change} placeholder="e.g. Motor" />
        </label>
        <label>
          Quantity
          <input name="quantity" type="number" min="1" step="1" value={form.quantity} onChange={change} required />
        </label>
        <label className="desk-form-wide">
          Details
          <textarea name="details" value={form.details} onChange={change} placeholder="Connection points, rating, material…" rows="2" />
        </label>
        <fieldset className="desk-form-wide desk-dimensions">
          <legend>Dimensions (mm, optional)</legend>
          {['x', 'y', 'z'].map((axis) => (
            <label key={axis}>
              {axis.toUpperCase()}
              <input name={axis} type="number" min="0.01" step="any" value={form[axis]} readOnly={Boolean(selectedCatalog)} onChange={change} />
            </label>
          ))}
        </fieldset>
      </div>
      {error && <p role="alert" className="desk-form-error">{error}</p>}
      <div className="desk-form-actions">
        <button type="button" className="desk-button desk-button-muted" onClick={onCancel}>Cancel</button>
        <button type="submit" className="desk-button desk-button-primary">{initialPart ? 'Save changes' : 'Add part'}</button>
      </div>
    </form>
  );
}

export default function DeskPanel({ parts = [], onPartsChange }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const requestRef = useRef(null);
  const cameraRequestRef = useRef(0);
  const photoInputRef = useRef(null);
  const partsRef = useRef(parts);
  const changeRef = useRef(onPartsChange);

  const [cameraState, setCameraState] = useState('idle');
  const [cameraError, setCameraError] = useState('');
  const [scanError, setScanError] = useState('');
  const [scanning, setScanning] = useState(false);
  const [autoScan, setAutoScan] = useState(false);
  const [lastScan, setLastScan] = useState(null);
  const [editing, setEditing] = useState(null);
  const [photo, setPhoto] = useState('');

  partsRef.current = parts;
  changeRef.current = onPartsChange;

  const updateParts = (nextParts) => {
    partsRef.current = nextParts;
    changeRef.current(nextParts);
  };

  const releaseCamera = useCallback(() => {
    cameraRequestRef.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  useEffect(() => () => {
    releaseCamera();
    requestRef.current?.abort();
  }, [releaseCamera]);

  async function startCamera() {
    if (streamRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access requires HTTPS or localhost. You can upload a desk photo instead.');
      return;
    }
    const cameraRequest = ++cameraRequestRef.current;
    setCameraState('requesting');
    setCameraError('');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints(),
        audio: false,
      });
      if (cameraRequest !== cameraRequestRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      if (cameraRequest !== cameraRequestRef.current) return;
      setCameraState('live');
      setPhoto('');
      for (const track of stream.getVideoTracks()) {
        track.addEventListener('ended', () => {
          if (streamRef.current !== stream) return;
          releaseCamera();
          setCameraState('idle');
          setAutoScan(false);
          setCameraError('The camera disconnected. Reconnect it or upload a desk photo.');
        }, { once: true });
      }
    } catch (error) {
      if (cameraRequest !== cameraRequestRef.current) return;
      releaseCamera();
      setCameraState('idle');
      setCameraError(error.name === 'NotAllowedError'
        ? 'Camera permission was denied. Allow camera access in your browser or upload a photo.'
        : 'Could not access the camera. Check that it is connected and available, or upload a photo.');
    }
  }

  function stopCamera() {
    releaseCamera();
    setCameraState('idle');
    setAutoScan(false);
  }

  const analyzeImage = useCallback(async (image) => {
    if (requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setScanning(true);
    setScanError('');
    try {
      const response = await fetch('/api/identify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image, parts: partsRef.current }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || data?.message || 'Could not analyze this image. Check that the identification service is running.');
      }
      if (!Array.isArray(data?.parts)) {
        throw new Error('The identification service returned an invalid inventory. Try scanning again.');
      }

      const inventory = reconcileParts(data.parts, partsRef.current);
      if (!controller.signal.aborted) {
        partsRef.current = inventory;
        changeRef.current(inventory);
        setLastScan(new Date());
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setAutoScan(false);
        setScanError(error.message || 'Could not identify the components. Try again or add them manually.');
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setScanning(false);
      }
    }
  }, []);

  const scanCamera = useCallback(() => {
    if (requestRef.current) return;
    const video = videoRef.current;
    if (!video) return;
    try {
      const image = captureJpeg(video);
      analyzeImage(image);
    } catch (error) {
      setScanError(error.message);
    }
  }, [analyzeImage]);

  useEffect(() => {
    if (!autoScan || cameraState !== 'live' || editing) return undefined;
    const interval = setInterval(scanCamera, SCAN_INTERVAL);
    return () => clearInterval(interval);
  }, [autoScan, cameraState, editing, scanCamera]);

  async function handlePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || requestRef.current) return;
    try {
      setCameraError('');
      const image = await readPhoto(file);
      if (requestRef.current) return;
      stopCamera();
      setPhoto(image);
      await analyzeImage(image);
    } catch {
      setScanError('Could not read that image. Choose a JPG, PNG, or another supported photo.');
    }
  }

  function beginEditing(part) {
    requestRef.current?.abort();
    setEditing(part);
  }

  function savePart(part) {
    requestRef.current?.abort();
    const exists = partsRef.current.some((item) => item.id === part.id);
    updateParts(exists
      ? partsRef.current.map((item) => item.id === part.id ? part : item)
      : [...partsRef.current, part]);
    setEditing(null);
  }

  function removePart(id) {
    requestRef.current?.abort();
    updateParts(partsRef.current.filter((part) => part.id !== id));
    if (editing?.id === id) setEditing(null);
  }

  const total = parts.reduce((count, part) => count + part.quantity, 0);
  const isLive = cameraState === 'live';
  const showPreview = isLive || photo;
  const status = scanning ? 'Identifying parts' : isLive ? 'Live camera' : photo ? 'Uploaded photo' : 'Camera offline';

  return (
    <section className="desk-panel" aria-label="Desk feed and component inventory">
      <div className="desk-panel-section">
        <header className="desk-section-header">
          <div>
            <h2>Desk feed</h2>
            <p>Capture the parts on your workspace.</p>
          </div>
          <span className={`desk-feed-status ${isLive || scanning ? 'desk-status-active' : ''}`}>
            <span className="desk-status-dot" />
            {status}
          </span>
        </header>

        <div className={`desk-preview ${showPreview ? 'desk-has-preview' : ''} ${scanning ? 'desk-is-scanning' : ''}`}>
          <video ref={videoRef} autoPlay playsInline muted hidden={!isLive} aria-label="Live workspace feed" />
          {!isLive && photo && <img src={photo} alt="Captured workspace" />}
          {!showPreview && (
            <div className="desk-preview-empty">
              <div className="desk-preview-icon"><CameraIcon /></div>
              <p>See what’s on your desk</p>
              <span>Start your camera or upload a photo</span>
            </div>
          )}
          <div className="desk-preview-corners" aria-hidden="true" />
          {scanning && <div className="desk-scan-line" aria-hidden="true" />}
        </div>

        <div className="desk-camera-actions">
          <button
            className={`desk-button ${isLive ? 'desk-button-muted' : 'desk-button-primary'}`}
            type="button"
            onClick={isLive || cameraState === 'requesting' ? stopCamera : startCamera}
          >
            <CameraIcon />
            {isLive ? 'Stop camera' : cameraState === 'requesting' ? 'Cancel' : 'Start camera'}
          </button>
          {showPreview && (
            <button
              className={`desk-button ${isLive ? 'desk-button-primary' : 'desk-button-muted'}`}
              type="button"
              disabled={scanning || Boolean(editing)}
              onClick={isLive ? scanCamera : () => analyzeImage(photo)}
            >
              <ScanIcon />
              {scanning ? 'Scanning…' : 'Scan parts'}
            </button>
          )}
          <button className="desk-button desk-button-muted desk-upload-button" type="button" onClick={() => photoInputRef.current?.click()} disabled={scanning || Boolean(editing)}>
            Upload photo
          </button>
          <input ref={photoInputRef} type="file" accept="image/*" onChange={handlePhoto} hidden />
        </div>

        {isLive && (
          <label className="desk-auto-scan">
            <input type="checkbox" checked={autoScan} onChange={(event) => setAutoScan(event.target.checked)} />
            Auto-scan every 15 seconds
          </label>
        )}
        {(cameraError || scanError) && <p className="desk-alert" role="alert">{scanError || cameraError}</p>}
        {lastScan && !scanError && (
          <p className="desk-last-scan" aria-live="polite">
            Last scan {lastScan.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · {parts.length} component {parts.length === 1 ? 'type' : 'types'}
          </p>
        )}
      </div>

      <div className="desk-panel-section desk-inventory">
        <header className="desk-section-header">
          <div>
            <h2>Component inventory <span className="desk-count">{total}</span></h2>
            <p>{parts.length ? `${parts.length} component ${parts.length === 1 ? 'type' : 'types'} available for your build` : 'The hardware available for your build.'}</p>
          </div>
          <button className="desk-button desk-button-muted desk-add-button" type="button" onClick={() => beginEditing({ id: 'new' })}>
            <span aria-hidden="true">+</span> Add part
          </button>
        </header>

        {editing?.id === 'new' && <PartForm key="new" onSave={savePart} onCancel={() => setEditing(null)} />}

        {parts.length === 0 && !editing && (
          <div className="desk-inventory-empty">
            <ScanIcon />
            <p>No components yet</p>
            <span>Scan your workspace or add your first part manually.</span>
          </div>
        )}

        <ul className="desk-parts">
          {parts.map((part) => (
            <li key={part.id} className="desk-part">
              {editing?.id === part.id ? (
                <PartForm key={part.id} initialPart={part} onSave={savePart} onCancel={() => setEditing(null)} />
              ) : (
                <>
                  <div className="desk-part-main">
                    <span className="desk-part-quantity" title="Quantity">{part.quantity}×</span>
                    <div className="desk-part-info">
                      <h3>{part.name}</h3>
                      <span className="desk-part-type">{part.type || 'Unknown'}</span>
                      <CatalogBadge part={part}/>
                    </div>
                    <button className="desk-icon-button" type="button" title={`Edit ${part.name}`} aria-label={`Edit ${part.name}`} onClick={() => beginEditing(part)}><PencilIcon /></button>
                    <button className="desk-icon-button desk-remove-button" type="button" title={`Remove ${part.name}`} aria-label={`Remove ${part.name}`} onClick={() => removePart(part.id)}><RemoveIcon /></button>
                  </div>
                  <div className="desk-part-meta">
                    <ConfidenceBadge confidence={part.confidence} />
                    {part.dimensions && (
                      <span className="desk-dimension-summary">{[part.dimensions.x, part.dimensions.y, part.dimensions.z].join(' × ')} mm</span>
                    )}
                  </div>
                  {part.details && <p className="desk-part-details">{part.details}</p>}
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
