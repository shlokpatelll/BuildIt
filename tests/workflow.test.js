import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contacts, validDetail } from '../shared/boards.js';
import { buildSteps } from '../shared/buildSteps.js';
import { localIdeas, localRevision } from '../server/local.js';
import { videoConstraints, captureCanvas, captureJpeg } from '../src/cameraInput.js';
import { routeWires } from '../shared/wireRouting.js';

const inventory = [
  {id:'base',name:'Base plate',quantity:1,dimensions:{x:100,y:5,z:70}},
  {id:'motor',name:'Motor',quantity:2},
  {id:'screw',name:'Screw',quantity:3},
];

test('empty manual inventory produces no designs', () => assert.deepEqual(localIdeas([]), []));
test('manual layouts honor available quantities and dimensions and stable IDs', () => {
  const [full, simple] = localIdeas(inventory, 'Make a rover');
  assert.match(full.description,/Make a rover/);
  assert.deepEqual(full.components[0].size,[100,5,70]);
  assert.equal(full.components.length,6);
  assert.equal(simple.components.length,3);
  assert.equal(new Set(full.components.map(c=>c.id)).size,6);
  assert.deepEqual(full.steps.flatMap(s=>s.componentIds),full.components.map(c=>c.id));
});
test('manual revisions preserve original design and update assembly steps', () => {
  const [idea] = localIdeas(inventory);
  const resized = localRevision(idea,'make base wider');
  assert.equal(resized.components[0].size[0],125);
  assert.equal(idea.components[0].size[0],100);
  const moved = localRevision(idea,'move Motor 1 right');
  assert.equal(moved.components[1].position[0],idea.components[1].position[0]+15);
  const removed = localRevision(idea,'remove Motor 1');
  assert.equal(removed.components.length,5);
  assert.ok(removed.steps.every(s=>!s.componentIds.includes('motor-1')));
  assert.throws(()=>localRevision(idea,'paint red'),/supports resizing/);
});
test('known catalog models retain physical dimensions', () => {
  const [idea] = localIdeas([{id:'uno',name:'Arduino UNO R3',quantity:1,catalogId:'arduino-uno'}]);
  assert.throws(()=>localRevision(idea,'make Arduino UNO R3 wider'),/fixed physical dimensions/);
});
test('assembly plan deduplicates actions and fills missing parts before wiring', () => {
  const parts=[{id:'bb',source:'Breadboard'},{source:'Sensor'},{source:'Sensor'}];
  const actions=[{title:'Seat board',instruction:'Align',parts:[0,0,9,-1]},{title:'Add sensor',instruction:'Fit',parts:[0,1]}];
  const wires=[{from:'bb:A1',to:'sensor:L1',note:'Signal'}];
  const steps=buildSteps({parts,actions,wires});
  assert.deepEqual(steps.flatMap(s=>s.parts),[0,1,2]);
  assert.deepEqual(steps.at(-1).wires,[0]);
  assert.match(steps.at(-1).instruction,/Breadboard.*A1/);
});
test('breadboard contacts match every row, with optional rails', () => {
  const board={id:'bb',shape:'breadboard',size:[55,9,84],rows:30,rails:true};
  assert.equal(contacts(board).size,420);
  assert.equal(contacts({...board,rails:false}).size,300);
  assert.ok(contacts(board).get('A1')[2]<contacts(board).get('A30')[2]);
  assert.ok(!validDetail({...board,rows:65}));
  assert.ok(!validDetail({...board,pinLabels:{A31:'GND'}}));
  assert.ok(validDetail({...board,pinLabels:{A1:'GND'}}));
});
test('catalog breadboard has 400 physical contacts', () => {
  const board={shape:'catalog',modelId:'breadboard',id:'bb',size:[84,9.3,55]};
  assert.equal(contacts(board).size,400);
  assert.ok(contacts(board).has('a1'));
});
test('camera prefers 4K, but selected devices use their exact ID', () => {
  assert.deepEqual(videoConstraints().width,{ideal:3840});
  assert.deepEqual(videoConstraints('phone').deviceId,{exact:'phone'});
  assert.equal(videoConstraints('phone').facingMode,undefined);
});
test('capture preserves aspect ratio and does not upscale small images', t => {
  const original=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({drawImage(){}})})};
  t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original});
  assert.deepEqual([captureCanvas({videoWidth:3840,videoHeight:2160}).width,captureCanvas({videoWidth:3840,videoHeight:2160}).height],[3840,2160]);
  const portrait=captureCanvas({naturalWidth:4000,naturalHeight:6000});
  assert.deepEqual([portrait.width,portrait.height],[2560,3840]);
  const small=captureCanvas({naturalWidth:80,naturalHeight:60});
  assert.deepEqual([small.width,small.height],[80,60]);
  assert.throws(()=>captureCanvas({}),/load/);
});
test('capture encodes JPEG and shrinks only if compression cannot meet the size limit', t => {
  const original=globalThis.document;
  const sizes=[];
  globalThis.document={createElement:()=>({getContext:()=>({drawImage(){}}),toDataURL(type,quality){
    sizes.push([this.width,quality]);
    return 'data:image/jpeg;base64,'+'A'.repeat(this.width>3000?6000000:10);
  }})};
  t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original});
  assert.match(captureJpeg({videoWidth:3840,videoHeight:2160}),/^data:image\/jpeg;base64,/);
  assert.deepEqual(sizes,[[3840,.95],[3840,.88],[3840,.8],[2880,.95]]);
});
test('wire routing rejects an unknown socket even with an explicit waypoint', () => {
  const board={id:'bb',shape:'breadboard',size:[55,9,84],rows:30,position:[0,0,0],rotation:[0,0,0]};
  assert.throws(()=>routeWires([board],[{from:'bb:A1',to:'bb:A31',via:[[1,2,3]]}]),/no physical contact/);
});
