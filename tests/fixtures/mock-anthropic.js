// Test-only provider. Never install this module in the production server.
import assert from 'node:assert/strict';

const geometry = [
  { shape: 'box', size: [100, 5, 65], position: [0, 0, 0], rotation: [0, 0, 0], color: '#277757' },
  { shape: 'cylinder', size: [28, 18, 28], position: [20, 11.5, 0], rotation: [0, 0, 0], color: '#888888' },
  { shape: 'box', size: [20, 7, 20], position: [-23, 6, 4], rotation: [0, 0, 0], color: '#252525' },
];

globalThis.fetch = async (url, options) => {
  assert.equal(String(url), 'https://api.anthropic.com/v1/messages', 'Unexpected external request in test');
  assert.equal(options.method, 'POST');
  const body = JSON.parse(options.body);
  const image = body.messages[0].content[0];
  assert.equal(body.model, 'claude-opus-5-6');
  assert.equal(image.source.media_type, 'image/jpeg');
  assert.ok(image.source.data.length > 100);
  return Response.json({ content: [{ type: 'text', text: JSON.stringify({ title: body.messages[0].content[1].text.includes('Widen the mounting plate') ? 'Wide controller mount' : 'Controller mount', actions:[{title:'Seat the controller on its base',instruction:'Align the controller and the mounting plate.',parts:[0,1,2,3]}], summary: 'A compact assembly.', inventory: [{name:'Kit', quantity:1},{name:'Arduino UNO R3',quantity:1}], parts: [...geometry.map((p,i) => ({...p, shape: ['breadboard','headerBoard','profile'][i], outline:[[-.5,-.5],[.5,-.4],[.4,.5],[-.5,.45]], id:'b'+i, rows:15, rails:true, source:'Kit', finish:'pcb', label:'', labelFace:'top'})), {shape:'box',size:[45,9,32],position:[-44,7,42],rotation:[0,0,0],color:'#137788',source:'Arduino UNO R3',finish:'pcb',label:'',labelFace:'top',modelId:'arduino-uno'}], wires:[{from:'b1:L1',to:'b0:E12',color:'#ff3010',note:'Verify module pinout'}] }) }] });
};
