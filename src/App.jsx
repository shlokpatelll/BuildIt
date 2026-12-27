import { useState } from 'react';
import CameraWorkspace from './CameraWorkspace.jsx';
import ManualWorkspace from './ManualWorkspace.jsx';
import './workspace.css';

export default function App() {
  const [view, setView] = useState('camera');
  const [manual, setManual] = useState({ parts: [], goal: '', ideas: [], selectedId: null, stale: false });
  function importInventory(inventory, title) {
    if (manual.parts.length && !window.confirm('Replace the current manual inventory and design with this camera inventory?')) return;
    setManual({
      parts: inventory.map((part, index) => ({
        id: 'observed-' + index, name: part.name, quantity: part.quantity,
        type: part.catalog?.kind || 'Unclassified', confidence: part.confidence ?? null,
        catalog:part.catalog,catalogId:part.catalogId,catalogStatus:part.catalogStatus,packageId:part.packageId,evidence:part.evidence,dimensions:part.dimensions,
        details: 'Imported from camera project. Confirm identification, quantity and dimensions before building.',
      })),
      goal: title, ideas: [], selectedId: null, stale: false,
    });
    setView('manual');
  }
  return view === 'camera'
    ? <CameraWorkspace onManual={() => setView('manual')} onImportInventory={importInventory} />
    : <ManualWorkspace state={manual} setState={setManual} onCamera={() => setView('camera')} />;
}
