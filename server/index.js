import { reconstructFrame } from './reconstruction.js';
import express from 'express';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { localIdeas, localRevision } from './local.js';
import { registerCatalogRoutes, enrichInventory } from './catalog.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const app = express();
app.use(express.json({ limit: '15mb' }));
app.post('/api/reconstruct', reconstructFrame);
registerCatalogRoutes(app);
const key = process.env.OPENAI_API_KEY;
const model = process.env.OPENAI_MODEL || 'gpt-4.1-mini';

const ideaSchema = `Each idea has id, title, description, partIds (existing inventory IDs), missingParts (strings), components (array of component objects: id, partId, name, shape box/cylinder/sphere, size [x,y,z] mm, position [x,y,z] mm, optional rotation radians [x,y,z], optional hex color), and steps (array of title, instructions, partIds, componentIds). Y is up. Place components logically, avoid collisions, use positive sizes, preserve known dimensions, respect quantities, and flag unknown measurements, physical fit and unsupported connections. Steps must refer to component IDs in this design. Use existing inventory IDs; list unavailable parts separately. Never invent measured specifications.`;

async function aiJSON(system, content) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content }],
    }),
    signal: AbortSignal.timeout(90000),
  });
  if (!response.ok) {
    console.error('AI request failed with status', response.status);
    throw new Error(`AI request failed (${response.status}). Verify your API key, model, and access.`);
  }
  const data = await response.json();
  return JSON.parse(data.choices[0].message.content);
}

const validVector = vector => Array.isArray(vector) && vector.length === 3 && vector.every(Number.isFinite);

function validateIdea(idea, parts) {
  const ids = new Set(parts.map(part => part.id));
  const byId=new Map(parts.map(p=>[p.id,p]));
  if (!idea || typeof idea.title !== 'string' || !Array.isArray(idea.components) || !Array.isArray(idea.steps)) {
    throw new Error('The generated design was incomplete. Try again.');
  }
  const componentIds = new Set();
  for (const item of idea.components) {
    if (!item.id || componentIds.has(item.id) || !ids.has(item.partId) ||
        !['box', 'cylinder', 'sphere'].includes(item.shape) ||
        !validVector(item.size) || !item.size.every(value => value > 0) || !validVector(item.position)) {
      throw new Error('The generated model contains an invalid component. Try again.');
    }
    const inventory=byId.get(item.partId);
    delete item.modelId;
    if(inventory?.catalog){item.modelId=inventory.catalogId;item.size=[...inventory.catalog.size];}
    componentIds.add(item.id);
  }
  for (const step of idea.steps) {
    if (typeof step.title !== 'string' || typeof step.instructions !== 'string' ||
        !Array.isArray(step.componentIds) || !step.componentIds.every(id => componentIds.has(id)) ||
        !Array.isArray(step.partIds) || !step.partIds.every(id => ids.has(id))) {
      throw new Error('The generated assembly steps are inconsistent with the model. Try again.');
    }
  }
  return {
    ...idea,
    id: idea.id || crypto.randomUUID(),
    partIds: [...new Set(idea.components.map(component => component.partId))],
    missingParts: Array.isArray(idea.missingParts) ? idea.missingParts : [],
  };
}

app.get('/api/status', (_, res) => res.json({ ai: Boolean(key), model: key ? model : null }));
app.post('/api/identify', async (req, res) => {
  if (!key) return res.status(503).json({ error: 'Vision recognition requires an OpenAI API key. Add parts manually or configure OPENAI_API_KEY in .env.' });
  const { image, parts = [] } = req.body;
  if (typeof image !== 'string' || !image.startsWith('data:image/')) return res.status(400).json({ error: 'Provide an image from the desk.' });
  try {
    const result = await aiJSON(
      'You identify hardware visible in a desk image. Return JSON {parts:[{id,name,quantity,type,confidence,details,dimensions?}]}. Match previously observed objects to existing IDs when appropriate, preserve user-confirmed entries (confidence null), and update the quantities of visible recognized parts. Use confidence from 0 to 1 for inferred identifications. Explain the evidence and uncertainties in details. Return exact visible packageId (kicad:Family:Model) only when verified from the observation. Use dimensions {x,y,z} in millimeters only if confidently known. Never guess exact measurements. New IDs must be unique strings.',
      [{ type: 'text', text: JSON.stringify({ previousInventory: parts }) }, { type: 'image_url', image_url: { url: image } }],
    );
    if (!Array.isArray(result.parts)) throw new Error('Recognition returned an incomplete inventory.');
    res.json({parts:await enrichInventory(result.parts,{detected:true})});
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.post('/api/ideas', async (req, res) => {
  const { parts = [], goal = '' } = req.body;
  if (!Array.isArray(parts) || !parts.length) return res.status(400).json({ error: 'Add some hardware to your inventory first.' });
  try {
    const inventory=await enrichInventory(parts);
    const ideas = key
      ? (await aiJSON(`You help builders propose feasible hardware projects. Return JSON {ideas:[idea]} with 2–3 distinct options. ${ideaSchema}`, JSON.stringify({ parts:inventory, goal }))).ideas
      : localIdeas(inventory, goal);
    if (!Array.isArray(ideas)) throw new Error('No project ideas were generated.');
    res.json({ ideas: ideas.map(idea => validateIdea(idea, inventory)) });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.post('/api/revise', async (req, res) => {
  const { parts = [], idea, command = '' } = req.body;
  if (!idea || !command.trim()) return res.status(400).json({ error: 'Choose a design and enter a revision request.' });
  try {
    const inventory=await enrichInventory(parts);
    const revised = key
      ? (await aiJSON(`Revise an existing conceptual hardware assembly following the builder request. Return JSON {idea}. Preserve component IDs wherever possible. Update both geometry and assembly steps to match. ${ideaSchema}`, JSON.stringify({ parts:inventory, idea, command }))).idea
      : localRevision(idea, command);
    res.json({ idea: validateIdea(revised, inventory) });
  } catch (error) {
    res.status(422).json({ error: error.message });
  }
});

app.use(express.static(resolve('dist')));
app.get(/.*/, (_, res) => res.sendFile(resolve('dist/index.html')));
app.use((error, req, res, next) => {
  res.status(error.status || 500).json({ error: 'Unable to process the request.' });
});
app.listen(Number(process.env.PORT || 3001), '127.0.0.1', () => {
  console.log(`Hardware Project Builder available at http://localhost:${process.env.PORT || 3001}`);
  console.log(key ? 'AI mode enabled.' : 'Local layout mode enabled. Configure .env for vision and AI design.');
});
