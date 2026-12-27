// Resolve generated instructions against the actual rendered mesh indices.
export function buildSteps(project) {
  const steps = [];
  const assigned = new Set();
  function place(indices, title, instruction) {
    const parts = [...new Set(indices)].filter(i => Number.isInteger(i) && project.parts[i] && !assigned.has(i));
    if (!parts.length) return;
    for (const i of parts) assigned.add(i);
    steps.push({ title, instruction, parts, wires: [] });
  }
  for (const action of Array.isArray(project.actions) ? project.actions : []) {
    if (Array.isArray(action?.parts) && typeof action.title === 'string' && typeof action.instruction === 'string') {
      place(action.parts, action.title, action.instruction);
    }
  }
  for (const [index, part] of project.parts.entries()) {
    if (assigned.has(index)) continue;
    const same = project.parts.flatMap((p,i) => p.source === part.source ? [i] : []);
    place(same, 'Position ' + part.source, 'Place the ' + part.source + ' in the orientation shown and check its fit.');
  }
  function terminal(endpoint) {
    const [id, pin] = endpoint.split(':');
    const board = project.parts.find(p => p.id === id);
    return [board?.source || id, '(' + id + ')', pin, board?.pinLabels?.[pin]].filter(Boolean).join(' ');
  }
  for (const [i, wire] of (project.wires || []).entries()) {
    steps.push({ title: 'Connect jumper ' + (i+1), instruction: terminal(wire.from) + ' → ' + terminal(wire.to) + '. ' + wire.note, parts: [], wires: [i] });
  }
  return steps;
}
