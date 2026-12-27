import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

test('Bob workbench path tracer samples a real KiCad model and switches back to raster', {timeout: 180000}, async t => {
  const socket = createServer();
  await new Promise((resolve,reject)=>{socket.once('error',reject);socket.listen(0,'127.0.0.1',resolve);});
  const {port}=socket.address();
  await new Promise(resolve=>socket.close(resolve));
  const base='http://127.0.0.1:'+port;
  const server=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:String(port),OPENAI_API_KEY:'',ANTHROPIC_API_KEY:''},stdio:'ignore'});
  t.after(()=>server.kill());
  let listening=false;
  for(let i=0;i<50;i++){try{listening=(await fetch(base+'/api/status')).ok;if(listening)break;}catch{} await delay(100);}
  assert.ok(listening,'Server started');
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--in-process-gpu']});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:900,height:650},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning') console.log(m.text().slice(0,600));});
  await page.goto(base);
  await page.getByRole('button',{name:'Manual workspace'}).click();
  await page.getByRole('button',{name:'Add part',exact:true}).click();
  await page.getByLabel('Name',{exact:true}).fill('DIP-8_W7.62mm');
  await page.locator('form.desk-part-form').getByRole('button',{name:'Add part'}).click();
  await page.getByRole('button',{name:'Generate ideas'}).click();
  const host=page.locator('.hw-model__canvas[data-detailed-models="1"]');
  await host.waitFor({timeout:45000});
  await page.getByRole('button',{name:'Path trace'}).click();
  await page.waitForFunction(()=>Number(document.querySelector('.hw-model__canvas')?.dataset.pathSamples)>=1 || document.querySelector('.hw-model__canvas')?.dataset.renderMode==='unavailable',{},{timeout:100000});
  assert.notEqual(await host.getAttribute('data-render-mode'),'unavailable','GPU path tracing should start in the test environment');
  assert.ok(Number(await host.getAttribute('data-path-samples'))>=1);
  // Explicit DOM activation avoids Playwright's stability wait on a software GPU
  // while tiles are still being traced. The actual UI button handler is exercised.
  await page.getByRole('button',{name:'Path trace'}).evaluate(button=>button.click());
  await page.locator('.hw-model__canvas[data-render-mode="raster"]').waitFor();
  assert.deepEqual(errors,[]);
});
