import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reconstructFrame } from '../server/reconstruction.js';
import { reconstruct } from '../src/reconstruct.js';

const image = 'data:image/jpeg;base64,YWJj';
const project = { title: 'Fixture', summary: 'A compact mount.', inventory: [{name:'Bracket', quantity:1}] };
const part = { source:'Bracket', finish:'metal', label:'M4', labelFace:'top', shape: 'box', size: [30, 10, 20], position: [0, 0, 0], rotation: [0, 0, 0], color: '#123456' };
function response() {
  const state = { status: 200, body: null };
  return { state, res: { status(code) { state.status = code; return this; }, json(body) { state.body = body; return this; } } };
}
function useKey(t, value) {
  const previous = process.env.ANTHROPIC_API_KEY;
  if (value === undefined) delete process.env.ANTHROPIC_API_KEY;
  else process.env.ANTHROPIC_API_KEY = value;
  t.after(() => {
    if (previous === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = previous;
  });
}
async function call(body) {
  const { state, res } = response();
  await reconstructFrame({ body }, res);
  return state;
}
function provider(t, result) {
  useKey(t, 'test-placeholder');
  return t.mock.method(globalThis, 'fetch', async () => result);
}

test('no Anthropic key returns a configuration error without a request', async t => {
  useKey(t, undefined);
  const mock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected request'); });
  const result = await call({ image });
  assert.equal(result.status, 503);
  assert.match(result.body.error, /ANTHROPIC_API_KEY/);
  assert.equal(mock.mock.callCount(), 0);
});

test('invalid image is rejected before sending it to the provider', async t => {
  useKey(t, 'test-placeholder');
  const mock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected request'); });
  assert.equal((await call({ image: 'data:image/png;base64,YWJj' })).status, 400);
  assert.equal(mock.mock.callCount(), 0);
});

test('valid provider geometry is returned and request uses JPEG and configured model', async t => {
  const mock = provider(t, Response.json({ content: [{ type: 'text', text: JSON.stringify({ ...project, parts: [part] }) }] }));
  const result = await call({ image });
  assert.deepEqual(result, { status: 200, body: { ...project, parts: [part], wires: [] } });
  const [url, options] = mock.mock.calls[0].arguments;
  assert.equal(url, 'https://api.anthropic.com/v1/messages');
  const sent = JSON.parse(options.body);
  assert.equal(sent.model, 'claude-opus-5-6');
  assert.equal(sent.output_config.effort, 'low');
  assert.equal(sent.messages[0].content[0].source.media_type, 'image/jpeg');
  assert.equal(sent.messages[0].content[0].source.data, 'YWJj');
});

test('nonpositive dimensions returned by the provider are rejected', async t => {
  provider(t, Response.json({ content: [{ type: 'text', text: JSON.stringify({ ...project, parts: [{ ...part, size: [0, 10, 20] }] }) }] }));
  const result = await call({ image });
  assert.equal(result.status, 502);
  assert.match(result.body.error, /record 1: invalid dimensions/);
});

test('unexpected provider JSON is handled as a gateway failure', async t => {
  provider(t, Response.json({ content: [{ type: 'text', text: 'not valid JSON' }] }));
  assert.equal((await call({ image })).status, 502);
});

test('provider error returns a useful gateway error', async t => {
  provider(t, new Response('', { status: 429 }));
  const result = await call({ image });
  assert.equal(result.status, 502);
  assert.match(result.body.error, /HTTP 429/);
});

test('legacy local reconstruction picks out a contrasting silhouette', () => {
  const width = 40, height = 40;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const foreground = x >= 12 && x < 28 && y >= 10 && y < 30;
      data.set(foreground ? [25, 110, 160, 255] : [245, 245, 245, 255], (y * width + x) * 4);
    }
  }
  assert.equal(reconstruct({ width, height, data }).length, 320);
});


test('recovers from truncated JSON and accepts a complete design at the limit', async t => {
  useKey(t, 'test-placeholder');
  const budgets = [];
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const request = JSON.parse(options.body);
    budgets.push(request.max_tokens);
    assert.equal(request.output_config.effort, budgets.length === 1 ? 'low' : 'medium');
    const text = budgets.length === 1 ? '{"parts":' : JSON.stringify({...project, parts:[part]});
    return Response.json({stop_reason:'max_tokens', content:[{type:'text',text}]});
  });
  assert.equal((await call({image})).status, 200);
  assert.deepEqual(budgets, [16000, 32000]);
});

test('bounds retries when thinking consumes both budgets', async t => {
  useKey(t, 'test-placeholder');
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({stop_reason:'max_tokens', content:[]}));
  assert.match((await call({image})).body.error, /both design attempts/);
  assert.equal(mock.mock.callCount(), 2);
});

test('accepts fenced project output and omitted optional markings and rotation', async t => {
  const data = JSON.stringify({...project,parts:[{...part,label:undefined,rotation:undefined}]});
  provider(t, Response.json({content:[{type:'text',text:'Model follows\n```json\n'+data+'\n```'}]}));
  const result = await call({image});
  assert.equal(result.status,200);
  assert.deepEqual(result.body.parts[0].rotation,[0,0,0]);
  assert.equal(result.body.parts[0].label,'');
});

test('Bob library only identifies supported hardware variants', async () => {
  const { findBobModel, BOB_MODEL_IDS } = await import('../shared/bobModels.js');
  assert.equal(BOB_MODEL_IDS.length, 23);
  assert.equal(findBobModel('Arduino UNO R3').id, 'arduino-uno');
  assert.equal(findBobModel('SG90 servo').id, 'sg90');
  assert.equal(findBobModel('TT DC gear motor').id, 'tt-motor');
  assert.equal(findBobModel('Generic motor'), null);
  assert.equal(findBobModel('Arduino UNO R4 WiFi'), null);
  assert.equal(findBobModel('Arduino Nano ESP32'), null);
  assert.equal(findBobModel('Unknown board', '../file'), null);
});
