import { renderSpec } from '../shared/catalog.js';
const palette = ['#7890a8', '#cfb17b', '#a0aeb7', '#72aaa1', '#b58181'];

function dimensions(part) {
  const model=renderSpec(part.catalogId,part.catalog?.size);
  if(model)return model.size;
  if (part.dimensions && ['x', 'y', 'z'].every(axis => Number(part.dimensions[axis]) > 0)) {
    return ['x', 'y', 'z'].map(axis => Number(part.dimensions[axis]));
  }
  const label = part.name.toLowerCase();
  if (/plate|board|base|panel|sheet/.test(label)) return [100, 5, 70];
  if (/screw|bolt|pin/.test(label)) return [5, 14, 5];
  if (/wheel/.test(label)) return [35, 12, 35];
  if (/motor/.test(label)) return [32, 28, 32];
  if (/bracket/.test(label)) return [24, 24, 8];
  if (/battery/.test(label)) return [44, 16, 25];
  return [22, 20, 22];
}

function shape(part) {
  return /wheel|motor|screw|bolt|pin|bearing|rod|cylinder/.test(part.name.toLowerCase()) ? 'cylinder' : 'box';
}

function sequence(components) {
  return components.map((item, index) => ({
    title: index === 0 ? `Position ${item.name}` : `Place ${item.name}`,
    instructions: index === 0
      ? 'Place this component on the work surface in the orientation shown. Confirm its dimensions.'
      : 'Position this component against the assembly as shown. Check the actual fit and choose a suitable attachment before securing it.',
    partIds: [item.partId],
    componentIds: [item.id],
  }));
}

export function localIdeas(parts, goal = '') {
  if (!parts.length) return [];
  const base = parts.find(part => /plate|board|base|panel|sheet/.test(part.name.toLowerCase())) || parts[0];
  const ordered = [base, ...parts.filter(part => part.id !== base.id)];
  const baseSize = dimensions(base);
  const components = [];
  let xPosition = -baseSize[0] / 3;
  let zPosition = -baseSize[2] / 3;
  let rowDepth = 0;
  for (const part of ordered) {
    const size = dimensions(part);
    const count = Math.min(12, Math.max(1, Math.floor(Number(part.quantity) || 1)));
    for (let index = 0; index < count; index++) {
      const first = components.length === 0;
      if (!first && xPosition + size[0] > baseSize[0] / 2) {
        xPosition = -baseSize[0] / 3;
        zPosition += rowDepth + 6;
        rowDepth = 0;
      }
      const position = first
        ? [0, size[1] / 2, 0]
        : [xPosition + size[0] / 2, baseSize[1] + size[1] / 2, zPosition + size[2] / 2];
      components.push({
        id: `${part.id}-${index + 1}`, partId: part.id,
        name: count > 1 ? `${part.name} ${index + 1}` : part.name,
        shape: shape(part), size, position, ...(part.catalogId&&{modelId:part.catalogId}), color: palette[components.length % palette.length],
      });
      if (!first) {
        xPosition += size[0] + 6;
        rowDepth = Math.max(rowDepth, size[2]);
      }
    }
  }

  const motor = parts.some(part => /motor/.test(part.name.toLowerCase()));
  const title = motor ? 'Motor mounting prototype' : 'Hardware assembly layout';
  const alternative = components.filter((item, index) => index === 0 || !/screw|bolt/.test(item.name.toLowerCase()));
  const description = goal.trim()
    ? `A preliminary arrangement for your goal: ${goal.trim()}. Confirm measurements and attachment points before building.`
    : 'Explore a preliminary physical arrangement of the available parts. Confirm dimensions and connections before assembly.';
  return [{
    id: 'layout', title, description, partIds: ordered.map(part => part.id),
    missingParts: [], components, steps: sequence(components),
  }, {
    id: 'simplified-layout', title: 'Simplified component layout',
    description: 'Start with the main components and establish their relative positions. Add fasteners after checking the fit.',
    partIds: [...new Set(alternative.map(component => component.partId))],
    missingParts: [], components: alternative, steps: sequence(alternative),
  }];
}

export function localRevision(idea, command) {
  const lower = command.toLowerCase();
  const components = idea.components.map(component => ({ ...component, size: [...component.size], position: [...component.position] }));
  if (!components.length) throw new Error('Select an idea with components first.');
  const base = components[0];
  const matching = components.find(component => lower.includes(component.name.toLowerCase())) ||
    components.find(component => lower.split(/\W+/).some(word => word.length > 3 && component.name.toLowerCase().includes(word)));
  const target = /base|plate|board/.test(lower) ? base : matching || base;
  const scale = /smaller|narrower|shorter/.test(lower) ? 0.8 : 1.25;
  if (/wider|narrower|larger|bigger|smaller|taller|shorter|deeper/.test(lower)) {
    if(target.modelId)throw new Error('Catalog components have fixed physical dimensions. Move the part or choose a different catalog variant.');
    const axis = /taller|shorter/.test(lower) ? 1 : /deeper/.test(lower) ? 2 : 0;
    target.size[axis] *= scale;
    if (axis === 1) target.position[1] = target.size[1] / 2 + (target === base ? 0 : base.size[1]);
  } else if (/move|shift/.test(lower) && /left|right|forward|back|up|down/.test(lower)) {
    const axis = /left|right/.test(lower) ? 0 : /up|down/.test(lower) ? 1 : 2;
    target.position[axis] += /left|down|back/.test(lower) ? -15 : 15;
  } else if (/remove|delete/.test(lower) && matching) {
    components.splice(components.indexOf(matching), 1);
  } else {
    throw new Error('Local design editing supports resizing, moving, and removing named components. Configure the AI connection for open-ended requests.');
  }
  return {
    ...idea,
    description: `Revised layout: ${command}. Verify that the physical parts fit the new arrangement.`,
    partIds: [...new Set(components.map(component => component.partId))],
    components,
    steps: sequence(components),
  };
}
