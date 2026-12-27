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

test('photo, camera, reconstruction, and WebGL orbit workflow', { timeout: 60000 }, async t => {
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

  const configured = await startServer(t, true);
  await page.goto(configured);
  await upload();
  assert.equal((await reconstruct()).status(), 200);
  const canvas = page.locator('.canvas canvas');
  await canvas.waitFor();
  await page.waitForFunction(() => document.querySelector('.canvas canvas')?.width > 100);
  const before = await canvas.screenshot();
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
  await page.getByRole('button', { name: 'Design project', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Stop camera' }).click();
  assert.ok(await page.getByRole('button', { name: 'Start camera' }).isVisible());
  assert.deepEqual(errors, []);
});
