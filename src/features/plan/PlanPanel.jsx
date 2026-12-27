import React, { useEffect, useRef, useState } from 'react';
import './plan.css';

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m4 10 4 4 8-8" />
    </svg>
  );
}

function getPartName(partId, parts, components) {
  const part = parts.find((part) => part.id === partId);
  if (part) return part.name;
  const component = components.find((item) => item.partId === partId);
  return component?.name || partId;
}

function EmptyPlan() {
  return (
    <div className="hb-plan-empty">
      <span className="hb-plan-empty-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <path d="M9 4V3h6v1M9 10l1 1 2-2m2 1h2m-7 6 1 1 2-2m2 1h2" />
        </svg>
      </span>
      <p>Choose a project to see its assembly steps.</p>
      <small>The build plan will update as you revise the design.</small>
    </div>
  );
}

function AssemblyPlan({ idea, parts, onHighlight }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [completed, setCompleted] = useState(() => new Set());
  const highlightRef = useRef(onHighlight);
  highlightRef.current = onHighlight;

  const steps = idea.steps || [];
  const components = idea.components || [];
  const active = steps[activeIndex];
  const highlightIds = active?.componentIds || [];
  const highlightKey = JSON.stringify(highlightIds);
  const progress = steps.length ? Math.round((completed.size / steps.length) * 100) : 0;

  useEffect(() => {
    highlightRef.current?.(JSON.parse(highlightKey));
  }, [highlightKey]);

  function toggleComplete() {
    if (completed.has(activeIndex)) {
      setCompleted((previous) => {
        const next = new Set(previous);
        next.delete(activeIndex);
        return next;
      });
      return;
    }
    setCompleted((previous) => new Set([...previous, activeIndex]));
    if (activeIndex < steps.length - 1) setActiveIndex(activeIndex + 1);
  }

  return (
    <>
      <div className="hb-plan-progress">
        <div>
          <span>{completed.size} of {steps.length} steps completed</span>
          <strong>{progress}%</strong>
        </div>
        <div
          className="hb-plan-progress-track"
          role="progressbar"
          aria-label="Assembly progress"
          aria-valuenow={completed.size}
          aria-valuemin={0}
          aria-valuemax={steps.length}
        >
          <div style={{ width: `${progress}%` }} />
        </div>
      </div>
      {!!idea.missingParts?.length && (
        <div className="hb-plan-missing">
          <strong>Additional parts to source</strong>
          <ul>{idea.missingParts.map((part, index) => <li key={index}>{part}</li>)}</ul>
        </div>
      )}
      {progress === 100 && (
        <div className="hb-plan-finished" role="status"><CheckIcon /> All assembly steps completed</div>
      )}
      {active && (
        <article className="hb-plan-current" aria-live="polite">
          <div className="hb-plan-current-label">
            <span>Step {activeIndex + 1} of {steps.length}</span>
            {completed.has(activeIndex) ? (
              <span className="hb-plan-current-status"><CheckIcon /> Completed</span>
            ) : highlightIds.length > 0 && (
              <span className="hb-plan-model-label"><span /> Highlighted in model</span>
            )}
          </div>
          <h3>{active.title}</h3>
          <p className="hb-plan-instructions">{active.instructions}</p>
          {!!active.partIds?.length && (
            <div className="hb-plan-parts" aria-label="Parts for this step">
              <span>Parts used</span>
              <div>{[...new Set(active.partIds)].map((id) => (
                <span key={id}>{getPartName(id, parts, components)}</span>
              ))}</div>
            </div>
          )}
          <div className="hb-plan-actions">
            <button type="button" className="hb-plan-secondary" onClick={() => setActiveIndex(activeIndex - 1)} disabled={activeIndex === 0}>
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M16 10H4m5-5-5 5 5 5" />
              </svg>
              Previous
            </button>
            <button type="button" className="hb-plan-primary" onClick={toggleComplete}>
              {completed.has(activeIndex) ? 'Reopen step' : activeIndex === steps.length - 1 ? 'Complete step' : 'Complete & next'}
              {!completed.has(activeIndex) && <CheckIcon />}
            </button>
          </div>
        </article>
      )}
      <ol className="hb-plan-steps">
        {steps.map((step, index) => (
          <li key={index}>
            <button
              type="button"
              className={`hb-plan-step-button ${index === activeIndex ? 'hb-plan-step-active' : ''}`}
              aria-current={index === activeIndex ? 'step' : undefined}
              onClick={() => setActiveIndex(index)}
            >
              <span className={`hb-plan-step-number ${completed.has(index) ? 'hb-plan-step-done' : ''}`}>
                {completed.has(index) ? <CheckIcon /> : index + 1}
              </span>
              <span className="hb-plan-step-title">{step.title}</span>
              <span className="hb-plan-step-status" aria-label={completed.has(index) ? 'Completed' : 'Pending'}>
                {completed.has(index) ? 'Done' : index === activeIndex ? 'Current' : ''}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

export default function PlanPanel({ idea, parts = [], onHighlight }) {
  const hasSteps = !!idea?.steps?.length;
  const highlightRef = useRef(onHighlight);
  highlightRef.current = onHighlight;

  useEffect(() => {
    if (!hasSteps) highlightRef.current?.([]);
  }, [hasSteps]);

  // A revision can retain the same idea ID. Reset progress only when the design or steps change.
  const planKey = hasSteps ? JSON.stringify([idea.id, idea.components, idea.steps]) : '';

  return (
    <section className="hb-plan" aria-labelledby="hb-plan-title">
      <div className="hb-plan-heading">
        <div>
          <h2 id="hb-plan-title">Build plan</h2>
          <p>{hasSteps ? idea.title : 'Step-by-step assembly'}</p>
        </div>
        {hasSteps && <span className="hb-plan-step-count">{idea.steps.length} steps</span>}
      </div>
      {hasSteps ? (
        <AssemblyPlan key={planKey} idea={idea} parts={parts} onHighlight={onHighlight} />
      ) : (
        <EmptyPlan />
      )}
    </section>
  );
}
