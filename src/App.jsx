import { useEffect, useState } from 'react';
import DeskPanel from './features/desk/DeskPanel.jsx';
import ModelPanel from './features/model/ModelPanel.jsx';
import VoicePanel from './features/voice/VoicePanel.jsx';
import PlanPanel from './features/plan/PlanPanel.jsx';

const sampleParts = [
  { id: 'base', name: 'Aluminum base plate', quantity: 1, type: 'Structural', confidence: null, details: 'Demo component', dimensions: { x: 120, y: 5, z: 100 } },
  { id: 'motor', name: 'DC motor', quantity: 1, type: 'Actuator', confidence: null, details: 'Demo component', dimensions: { x: 28, y: 34, z: 28 } },
  { id: 'bracket', name: 'Mounting bracket', quantity: 2, type: 'Structural', confidence: null, details: 'Demo component', dimensions: { x: 24, y: 26, z: 8 } },
  { id: 'screw', name: 'M4 screw', quantity: 4, type: 'Fastener', confidence: null, details: 'Demo component', dimensions: { x: 4, y: 12, z: 4 } },
];

async function request(path, body) {
  const response = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Request failed.');
  return result;
}

function workspaceIcon() {
  return <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M14 2.5 25 8.7v10.6L14 25.5 3 19.3V8.7L14 2.5Z" stroke="currentColor" strokeWidth="1.7"/><path d="m3.5 9 10.5 6 10.5-6M14 15v10M8 5.9l11 6.2" stroke="currentColor" strokeWidth="1.7"/></svg>;
}

export default function App() {
  const [parts, setParts] = useState([]);
  const [goal, setGoal] = useState('');
  const [ideas, setIdeas] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [highlighted, setHighlighted] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(null);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    fetch('/api/status').then(response => response.json()).then(setStatus)
      .catch(() => setStatus({ offline: true }));
  }, []);

  const selectedIdea = ideas.find(idea => idea.id === selectedId) || null;
  const total = parts.reduce((sum, part) => sum + Number(part.quantity || 0), 0);

  function onPartsChange(next) {
    setParts(next);
    if (ideas.length) setStale(true);
  }

  async function generate(projectGoal = goal, inventory = parts) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await request('ideas', { parts: inventory, goal: projectGoal });
      setIdeas(result.ideas);
      setSelectedId(result.ideas[0]?.id || null);
      setHighlighted([]);
      setStale(false);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function onCommand(command) {
    if (!selectedIdea) {
      setGoal(command);
      await generate(command);
      return;
    }
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { idea } = await request('revise', { parts, idea: selectedIdea, command });
      setIdeas(previous => previous.map(item => item.id === selectedIdea.id ? idea : item));
      setSelectedId(idea.id);
      setHighlighted([]);
      setStale(false);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function loadDemo() {
    onPartsChange(sampleParts.map(part => ({ ...part, dimensions: { ...part.dimensions } })));
    setGoal('Build a compact motor mounting prototype');
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand"><div className="brand-icon">{workspaceIcon()}</div><div><p>Hardware Project Builder</p><span>Workspace</span></div></div>
        <div className="header-info">
          <span className="part-count">{total} parts available</span>
          <span className={`connection ${status?.ai ? 'online' : ''}`}><i />{!status ? 'Connecting' : status.offline ? 'Server offline' : status.ai ? 'AI connected' : 'Local prototype'}</span>
        </div>
      </header>

      <main className="workspace">
        <aside className="desk-column">
          <DeskPanel parts={parts} onPartsChange={onPartsChange} />
          {!parts.length && <button className="demo-button" onClick={loadDemo}>Load example hardware</button>}
        </aside>

        <section className="design-column">
          <div className="project-controls">
            <div className="title-row">
              <div><h1>Design workspace</h1><p>Start with your desk. Make it real.</p></div>
              <span className="workspace-state">{selectedIdea ? 'Design in progress' : 'New project'}</span>
            </div>
            <form className="goal-form" onSubmit={event => { event.preventDefault(); generate(); }}>
              <label htmlFor="goal">What would you like to build?</label>
              <div className="goal-input"><input id="goal" value={goal} onChange={event => setGoal(event.target.value)} placeholder="Describe an idea, or leave blank for suggestions" /><button disabled={busy || !parts.length}>{busy ? 'Working…' : 'Generate ideas'}</button></div>
            </form>
            {status && !status.ai && !status.offline && <p className="mode-note">Local layouts use estimated geometry. Connect an OpenAI API key for camera recognition and open-ended AI design.</p>}
            {status?.offline && <p className="mode-note">Start the application server to enable design generation.</p>}
            {error && <div className="error-banner" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}
            {stale && <p className="mode-note">Inventory has changed. Generate updated ideas to reflect the available parts.</p>}
            {ideas.length > 0 && <div className="idea-list" aria-label="Project ideas">
              {ideas.map(idea => <button className={`idea-card ${idea.id === selectedId ? 'active' : ''}`} key={idea.id} onClick={() => { setSelectedId(idea.id); setHighlighted([]); }}><span>{idea.title}</span><small>{idea.components.length} components</small></button>)}
            </div>}
          </div>
          <div className="model-area">
            <ModelPanel idea={selectedIdea} highlightedComponentIds={highlighted} parts={parts} />
          </div>
          {selectedIdea && <div className="design-details">
            <h2>{selectedIdea.title}</h2><p>{selectedIdea.description}</p>
            {selectedIdea.missingParts?.length > 0 && <p className="missing"><strong>Additional hardware</strong> {selectedIdea.missingParts.join(', ')}</p>}
          </div>}
          <VoicePanel onCommand={onCommand} busy={busy} />
        </section>

        <aside className="plan-column">
          <PlanPanel idea={selectedIdea} parts={parts} onHighlight={setHighlighted} />
        </aside>
      </main>
    </div>
  );
}
