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
const identified = [{name:'Bracket',quantity:1,confidence:.9,evidence:'Visible metal bracket'}];
const asResponse = data => Response.json({content:[{type:'text',text:JSON.stringify(data)}]});
function provider(t, result, inventory=identified) {
  useKey(t, 'test-placeholder');
  return t.mock.method(globalThis, 'fetch', async (_, options) => JSON.parse(options.body).max_tokens===4096 ? asResponse({inventory}) : result);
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
  assert.deepEqual(result, { status: 200, body: { ...project, inventory: identified.map(p=>({...p,catalogStatus:'unmatched'})), parts: [part], wires: [] } });
  assert.equal(mock.mock.callCount(),2);
  const [url, options] = mock.mock.calls[1].arguments;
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
    if(request.max_tokens===4096)return asResponse({inventory:identified});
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
  const mock = t.mock.method(globalThis, 'fetch', async (_, options) => JSON.parse(options.body).max_tokens===4096 ? asResponse({inventory:identified}) : Response.json({stop_reason:'max_tokens', content:[]}));
  assert.match((await call({image})).body.error, /both design attempts/);
  assert.equal(mock.mock.callCount(), 3);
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

test('catalog indexes real KiCad footprints and distinguishes variants', async () => {
  const { CATALOG_COUNT, catalogEntry, matchCatalog, searchCatalog }=await import('../shared/catalog.js');
  assert.equal(CATALOG_COUNT,2724);
  assert.equal(matchCatalog('Arduino UNO R3').id,'arduino-uno');
  assert.equal(matchCatalog('Arduino UNO R4 WiFi'),null);
  assert.equal(matchCatalog('ESP32 DevKit'),null);
  assert.equal(matchCatalog('DIP-8'),null);
  const id='kicad:Package_DIP:DIP-8_W7.62mm';
  const e=catalogEntry(id);
  assert.equal(e.cached,true);
  assert.equal(e.kind,'package');
  assert.ok(e.size.every(n=>n>0));
  assert.ok(searchCatalog('DIP-8').some(p=>p.id===id));
  assert.equal(catalogEntry('https://example.com/model.wrl'),null);
});

test('camera resolves inventory first, overrides invented geometry and uses catalog contacts', async t => {
  const { catalogEntry }=await import('../shared/catalog.js');
  const packageId='kicad:Package_DIP:DIP-8_W7.62mm';
  const inventory=[
    {name:'Arduino UNO R3',quantity:1,confidence:.99,evidence:'UNO R3 marking'},
    {name:'NE555P DIP-8',quantity:1,confidence:.96,evidence:'Eight pins 7.62mm pitch',packageId},
    {name:'Arduino UNO R4 WiFi',quantity:1,confidence:.3,evidence:'Unclear marking'},
  ];
  const records=inventory.map((i,index)=>({...part,source:i.name,shape:'box',modelId:'sg90',id:'p'+index,position:[index*50,0,0]}));
  const mock=provider(t,asResponse({...project,parts:records}),inventory);
  const result=await call({image});
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.deepEqual(result.body.parts.map(p=>p.modelId),['arduino-uno',packageId,undefined]);
  assert.deepEqual(result.body.parts[1].size,catalogEntry(packageId).size);
  assert.equal(result.body.parts[0].shape,'catalog');
  assert.equal(result.body.inventory[2].catalogStatus,'uncertain');
  const planning=JSON.parse(mock.mock.calls[1].arguments[1].body);
  assert.match(planning.messages[0].content[1].text,/5V/);
});

test('on-demand catalog downloads are restricted to a pinned KiCad source', async t => {
  const {catalogEntry}=await import('../shared/catalog.js');
  const {resolveCatalogEntry,measureVRML}=await import('../server/catalog.js');
  const {readFile}=await import('node:fs/promises');
  const {KICAD_REF}=await import('../shared/kicadIndex.js');
  const id='kicad:Package_DIP:DIP-10_W7.62mm';
  const entry=catalogEntry(id);
  assert.ok(entry && !entry.cached);
  const local=catalogEntry('kicad:Package_DIP:DIP-8_W7.62mm');
  const fixture=await readFile('public/'+local.asset.replace(/^\//,''),'utf8');
  const mock=t.mock.method(globalThis,'fetch',async(url,opts)=>{
    assert.equal(url,'https://raw.githubusercontent.com/KiCad/kicad-packages3D/'+KICAD_REF+'/'+entry.rawPath);
    assert.equal(opts.redirect,'error');
    return new Response(fixture);
  });
  const model=await resolveCatalogEntry(id);
  assert.deepEqual(model.size,measureVRML(fixture));
  assert.match(model.asset,/^\/api\/catalog\/model/);
  assert.ok(await resolveCatalogEntry(id));
  assert.equal(await resolveCatalogEntry('https://example.com/model.wrl'),null);
  assert.throws(()=>measureVRML('<html>not a model</html>'));
  assert.equal(mock.mock.callCount(),1);
});

test('jumpers use exposed, unique sockets and enter along the rotated board normal', async () => {
  const {routeWires} = await import('../shared/wireRouting.js');
  const {contacts} = await import('../shared/boards.js');
  const {Vector3, Euler} = await import('three');
  const board = {shape:'catalog',modelId:'breadboard',id:'bb',size:[84,9.3,55],position:[8,5,3],rotation:[0,0,.2]};
  const header = {shape:'headerBoard',id:'mcu',size:[15,2,34],rows:12,position:[90,5,3],rotation:[0,0,0]};
  const wire = {from:'mcu:R2',to:'bb:a1',via:[[0,-100,0]]};
  const [route] = routeWires([board,header], [wire]);
  const hole = new Vector3(...contacts(board).get('a1')).applyEuler(new Euler(...board.rotation)).add(new Vector3(...board.position));
  const normal = new Vector3(0,1,0).applyEuler(new Euler(...board.rotation));
  const inserted = route.points.at(-1).clone().sub(hole);
  assert.ok(inserted.dot(normal)<0);
  assert.ok(inserted.clone().cross(normal).length()<1e-8);
  assert.ok(route.points.at(-2).clone().sub(hole).normalize().dot(normal)>.99999);
  assert.throws(()=>routeWires([board,header],[wire,{from:'mcu:L4',to:'bb:a1'}]),/occupy bb:a1/);
  assert.throws(()=>routeWires([board,header],[{from:'mcu:R1',to:'mcu:R2'}]),/breadboard hole/);
  const obstruction = {...part,size:[4,4,4],position:hole.toArray()};
  assert.throws(()=>routeWires([board,header,obstruction],[wire]),/No clear cable path/);
});

test('a blocked breadboard design gets one layout correction before display', async t => {
  useKey(t, 'test-placeholder');
  const board = {...part, shape:'breadboard', size:[40,4,60], rows:20, id:'bb'};
  const header = {...part, shape:'headerBoard', position:[50,0,0], rows:8, id:'mcu'};
  const cover = {...part, position:[0,5,0], size:[40,5,60]};
  const wire = {from:'mcu:R1',to:'bb:A1',note:'Signal',color:'#224466'};
  let designs = 0;
  t.mock.method(globalThis,'fetch', async (_, options) => {
    const request = JSON.parse(options.body);
    if (request.max_tokens === 4096) return asResponse({inventory:identified});
    if (++designs === 2) assert.match(request.messages[0].content[1].text,/No clear cable path/);
    return asResponse({...project,parts:designs===1?[board,header,cover]:[board,header],wires:[wire]});
  });
  const result = await call({image});
  assert.equal(result.status,200);
  assert.equal(designs,2);
  assert.deepEqual(result.body.wires,[wire]);
});

test('build instructions reach design planning and stay out of parts identification', async t => {
  const mock = provider(t, asResponse({...project, parts:[part]}));
  const instruction = 'Build a stand for a humidity sensor.';
  assert.equal((await call({image, instruction})).status, 200);
  const prompts = mock.mock.calls.map(c => JSON.parse(c.arguments[1].body).messages[0].content);
  assert.ok(!JSON.stringify(prompts[0]).includes(instruction));
  assert.ok(prompts[1].some(block => block.text?.includes(instruction)));
  assert.equal((await call({image, instruction:{}})).status, 400);
  assert.equal(mock.mock.callCount(), 2);
});
