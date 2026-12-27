import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const photo = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320"><rect width="480" height="320" fill="white"/><rect x="75" y="70" width="330" height="180" fill="#277757"/><rect x="100" y="104" width="80" height="66" fill="#252525"/><circle cx="300" cy="155" r="50" fill="#888888"/></svg>');
async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}
async function startServer(t, mockProvider) {
  const port = await availablePort();
  const base = 'http://127.0.0.1:' + port;
  const args = mockProvider
    ? ['--import', './tests/fixtures/mock-anthropic.js', 'server/index.js']
    : ['server/index.js'];
  const child = spawn(process.execPath, args, {
    env: { ...process.env, PORT: String(port), OPENAI_API_KEY: '', ANTHROPIC_API_KEY: mockProvider ? 'test-placeholder' : '' },
    stdio: 'ignore',
  });
  t.after(() => { child.kill(); });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(base + '/api/status')).ok) return base; }
    catch { /* Server is still starting. */ }
    if (child.exitCode !== null) throw new Error('Server exited before startup');
    await delay(100);
  }
  throw new Error('Server did not start');
}

test('camera, outline, manual planning, voice revisions, and Claude project workflow', { timeout: 240000 }, async t => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--in-process-gpu',
    ],
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, permissions: ['camera'] });
  // Simulate the browser's speech recognition result; no microphone or speech service is contacted.
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        setTimeout(() => {
          this.onresult?.({ results: [{ 0: { transcript: 'move motor right' }, isFinal: true }] });
          this.onend?.();
        }, 30);
      }
      stop() { this.onend?.(); }
      abort() {}
    };
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const upload = async () => {
    await page.locator('input[type=file]').setInputFiles({ name: 'test-part.svg', mimeType: 'image/svg+xml', buffer: photo });
    await page.locator('img').evaluate(img => img.decode());
  };
  const reconstruct = async () => {
    const response = page.waitForResponse(resp => resp.url().endsWith('/api/reconstruct'));
    await page.getByRole('button', { name: 'Design project', exact: true }).click();
    return response;
  };

  const unconfigured = await startServer(t, false);
  await page.goto(unconfigured);
  assert.equal(await page.title(), 'Hardware Project Builder');
  assert.ok(await page.getByRole('button', { name: 'Design project', exact: true }).isDisabled());
  await upload();
  assert.equal((await reconstruct()).status(), 503);
  await page.locator('[role=alert]').waitFor();
  assert.match(await page.locator('[role=alert]').innerText(), /ANTHROPIC_API_KEY/);

  await page.getByRole('button', { name: 'Estimate outline' }).click();
  await page.getByRole('heading', { name: /Local outline/ }).waitFor();
  await page.locator('.canvas canvas').waitFor();
  assert.equal(await page.locator('[role=alert]').count(), 0);
  await page.getByRole('button', { name: 'Manual workspace' }).click();
  await page.getByRole('button', { name: 'Load example hardware' }).click();
  await page.getByRole('button', { name: 'Add part', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Test washer');
  await page.locator('form.desk-part-form').getByRole('button', { name: 'Add part' }).click();
  await page.getByRole('heading', { name: 'Test washer' }).waitFor();
  await page.getByRole('button', { name: 'Edit Test washer' }).click();
  await page.getByLabel('Quantity', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('heading', { name: 'Test washer' }).waitFor();
  await page.getByRole('button', { name: 'Remove Test washer' }).click();
  await page.getByRole('button', { name: 'Add part', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Arduino UNO R3');
  await page.locator('form.desk-part-form').getByRole('button', { name: 'Add part' }).click();
  await page.getByRole('heading', { name: 'Arduino UNO R3' }).waitFor();
  await page.getByRole('button', { name: 'Add part', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('DIP-8 IC');
  await page.getByRole('button', {name:'Find 3D model'}).click();
  await page.getByLabel('Search component catalog').fill('DIP-8_W7.62mm');
  await page.locator('.catalog-results button').filter({has:page.locator('strong',{hasText:/^DIP-8_W7.62mm$/})}).click();
  await page.getByText('Geometry only — verify electrical identity and pinout.').waitFor();
  await page.locator('form.desk-part-form').getByRole('button', { name: 'Add part' }).click();
  await page.getByRole('heading',{name:'DIP-8 IC'}).waitFor();
  await page.getByRole('button', { name: 'Generate ideas' }).click();
  await page.locator('.idea-card.active').waitFor();
  await page.locator('.hw-model__canvas canvas').waitFor();
  await page.locator('.hw-model__canvas[data-detailed-models="3"]').waitFor({ timeout: 45000 });
  assert.equal(await page.getByRole('button', {name:'Path trace'}).getAttribute('aria-pressed'), 'false');
  await page.getByRole('button', { name: 'Complete & next' }).click();
  assert.equal(await page.getByRole('progressbar', { name: 'Assembly progress' }).getAttribute('aria-valuenow'), '1');
  await page.getByPlaceholder('Ask or change something…').fill('make base wider');
  const revision = page.waitForResponse(resp => resp.url().endsWith('/api/revise'));
  await page.getByRole('button', { name: 'Send command' }).click();
  assert.equal((await revision).status(), 200);
  await page.getByText('Revised layout: make base wider.', { exact: false }).waitFor();
  const voiceRevision = page.waitForResponse(resp => resp.url().endsWith('/api/revise'));
  await page.getByRole('button', { name: 'Speak a command' }).click();
  assert.equal((await voiceRevision).status(), 200);
  await page.getByText('Revised layout: move motor right.', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Camera design' }).click();
  await page.getByRole('button', { name: 'Manual workspace' }).click();
  await page.getByText('Revised layout: move motor right.', { exact: false }).waitFor();

  const configured = await startServer(t, true);
  await page.goto(configured);
  await upload();
  assert.equal((await reconstruct()).status(), 200);
  await page.getByRole('button', {name:'Details', exact:true}).click();
  const connections = page.getByLabel('Proposed pin connections');
  await connections.waitFor();
  assert.match(await connections.innerText(), /Verify module pinout/);
  await page.getByRole('button', {name:'Close',exact:true}).click();
  const canvas = page.locator('.canvas canvas');
  await canvas.waitFor();
  await page.locator('.canvas[data-detailed-models="2"]').waitFor({ timeout: 45000 });
  assert.equal(await page.getByRole('button', {name:'Path trace'}).getAttribute('aria-pressed'), 'false');
  await page.waitForFunction(() => document.querySelector('.canvas canvas')?.width > 100);
  const before = await canvas.screenshot();
  if (process.env.RENDER_SCREENSHOT) await canvas.screenshot({ path: process.env.RENDER_SCREENSHOT });
  const box = await canvas.boundingBox();
  assert.ok(box && box.width > 100 && box.height > 100);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2 + 20, { steps: 10 });
  await page.mouse.up();
  const after = await canvas.screenshot();
  assert.notDeepEqual(after, before, 'Orbit controls should change the rendered view');

  await page.getByRole('button', { name: 'Start camera' }).click();
  await page.getByRole('button', { name: 'Stop camera' }).waitFor();
  await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0);
  assert.equal((await reconstruct()).status(), 200);
  await page.getByRole('button', { name: 'Approve Design', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Stop camera' }).click();
  assert.ok(await page.getByRole('button', { name: 'Start camera' }).isVisible());
  await page.getByRole('button', {name:'Edit design'}).click();
  await page.getByLabel('Design change').fill('Widen the mounting plate');
  const updated = page.waitForResponse(r=>r.url().endsWith('/api/reconstruct'));
  await page.getByRole('button',{name:'Apply change'}).click();
  assert.equal((await updated).status(),200);
  await page.getByRole('heading',{name:/Wide controller mount/}).waitFor();
  await page.getByRole('button',{name:'Approve Design'}).click();
  await page.getByRole('heading',{name:'Seat the controller on its base'}).waitFor();
  await page.getByText('Step 1 of 2',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Replay action'}).click();
  await page.getByRole('button',{name:'Next step'}).click();
  await page.getByRole('heading',{name:'Connect jumper 1'}).waitFor();
  await page.getByRole('button',{name:'Finish build'}).click();
  await page.getByRole('heading',{name:'Assembly complete'}).waitFor();
  await page.getByRole('button',{name:'Return to design'}).click();
  await page.getByRole('button',{name:'Details',exact:true}).click();
  await page.getByRole('button', { name: 'Plan this inventory' }).click();
  await page.getByRole('heading', { name: 'Kit' }).waitFor();
  await page.getByRole('button', { name: 'Generate ideas' }).click();
  await page.locator('.idea-card.active').waitFor();
  await page.locator('.hw-model__canvas canvas').waitFor();
  assert.deepEqual(errors, []);
});
