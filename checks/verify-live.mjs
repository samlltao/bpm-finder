import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, webkit } from 'playwright';

const origin = new URL(process.env.SHIPSITE_URL).origin;
const engine = process.env.SHIPSITE_BROWSER;
const report = { controls: [], realInput: [], overflow: [], consoleErrors: [], failedRequests: [] };
const manifest = JSON.parse(await readFile(process.env.SHIPSITE_FIXTURES || '.cache/fixtures/manifest.json', 'utf8'));
const assignment = manifest.assignments.find(item => item.tool === 'local-track-reading' && item.input === 'audio-file');
const fixture = manifest.fixtures[assignment.fixture];
const file = path.resolve(manifest.dir, fixture.file);
const browser = await (engine === 'webkit' ? webkit : chromium).launch();
const local = url => url.startsWith(`${origin}/`);
const brief = error => String(error.message || error).replace(/\s+/g, ' ').slice(0, 360);
async function check(name, run) {
  try { report.controls.push({ name, ok: true, detail: await run() }); }
  catch (error) { report.controls.push({ name, ok: false, detail: brief(error) }); }
}
async function open(context, route) {
  const page = await context.newPage();
  page.on('console', message => {
    if (message.type() === 'error' && !/\[Report Only\]|delivered in report-only mode/i.test(message.text())) report.consoleErrors.push(message.text());
  });
  page.on('pageerror', error => report.consoleErrors.push(brief(error)));
  page.on('requestfailed', request => { if (local(request.url())) report.failedRequests.push(`${request.method()} ${request.url()} ${request.failure()?.errorText}`); });
  page.on('response', response => { if (local(response.url()) && response.status() >= 400) report.failedRequests.push(`${response.status()} ${response.url()}`); });
  await page.goto(`${origin}${route}`);
  await page.locator('main h1').waitFor();
  const sizes = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  if (sizes[0] > sizes[1]) report.overflow.push({ route, width: sizes[1], scrollWidth: sizes[0] });
  return page;
}
const result = '[data-tool-result]';
const input = '[data-tool-input="audio-file"]';
const submit = '[data-tool-primary]';
async function analyze(page, { pick = false, timeout = 120000 } = {}) {
  if (pick) await page.locator(input).setInputFiles(file);
  assert.equal(await page.locator(submit).getAttribute('aria-disabled'), 'false');
  await page.locator(submit).press('Enter');
  await page.locator(`${result}, [data-tool-error]`).first().waitFor({ timeout });
  assert.equal(await page.locator('[data-tool-error]').count(), 0, await page.locator('[data-tool-error]').allTextContents());
  const output = await page.locator(result).innerText();
  const bpm = Number(output.match(/(\d+) BPM/)?.[1]);
  assert.ok([fixture.truth.bpm, ...(fixture.truth.bpmAlso || [])].some(value => Math.abs(bpm - value) <= 2), `Unexpected tempo: ${output}`);
  assert.match(output, /(?:major|minor|uncertain)/i);
  assert.ok(await page.locator(`${result} svg rect`).count() > 0);
  return { bpm, output };
}

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await open(context, '/');
  assert.equal(await page.locator(result).count(), 0);
  assert.equal(await page.locator(submit).getAttribute('aria-disabled'), 'true');
  let baseline;
  if (engine === 'chromium') {
    const started = Date.now();
    const entry = { tool: assignment.tool, fixtures: [assignment.fixture], ok: false, finished: false };
    try {
      baseline = await analyze(page, { pick: true, timeout: 480000 });
      Object.assign(entry, { ok: true, finished: true, detail: `${baseline.bpm} BPM on complete song` });
    } catch (error) { entry.detail = brief(error); }
    entry.seconds = (Date.now() - started) / 1000;
    report.realInput.push(entry);
  } else {
    await check('complete song', async () => { baseline = await analyze(page, { pick: true }); return `${baseline.bpm} BPM`; });
  }
  if (baseline) {
    await check('desktop tool loop', async () => {
      await page.evaluate(() => scrollTo(0, 0));
      for (const selector of [input, submit, result, `${result} .track-adjust`]) {
        const box = await page.locator(selector).boundingBox();
        assert.ok(box && box.y >= 0 && box.y + box.height <= 900, `${selector} outside 1440×900 (${JSON.stringify(box)})`);
      }
      return 'Inputs, action, result and adjustments fit 1440×900';
    });
    await check('passage playback', async () => {
      const audio = page.locator(`${result} audio`);
      await page.getByRole('button', { name: 'Play passage', exact: true }).click();
      await page.waitForFunction(() => { const audio = document.querySelector('#tool audio'); return audio && !audio.paused && audio.currentTime > .1; });
      await page.getByRole('button', { name: 'Pause passage', exact: true }).press('Space');
      await page.getByRole('button', { name: 'Play passage', exact: true }).waitFor();
      assert.equal(await audio.evaluate(media => media.paused), true);
      assert.ok(Math.abs((await audio.evaluate(media => media.duration)) - 30) < 1);
      return 'Play advances time, Pause stops, and the clip duration matches the 30-second analyzed range';
    });
    await check('tempo and copy', async () => {
      const mode = page.locator('[data-tool-input="tempo-mode"]');
      for (const [value, expected] of [['half', Math.round(baseline.bpm / 2)], ['double', baseline.bpm * 2], ['original', baseline.bpm]]) {
        await mode.selectOption(value);
        assert.equal(await page.locator(`${result} .result-numbers strong`).innerText(), `${expected} BPM`);
      }
      await page.getByRole('button', { name: 'Confirm and copy reading', exact: true }).click();
      const confirmed = await page.locator('.confirmed-reading').innerText();
      assert.match(confirmed, new RegExp(`${baseline.bpm} BPM`));
      assert.match(confirmed, /0:00–0:30/);
      return 'All tempo modes update the readout; confirmation includes its analyzed range';
    });
    await check('passage offset', async () => {
      const offset = page.locator('[data-tool-input="start-seconds"]');
      await offset.fill('60');
      const passage = await analyze(page);
      assert.match(passage.output, /1:00–1:30/);
      await page.getByRole('button', { name: 'Play passage', exact: true }).click();
      const audio = page.locator(`${result} audio`);
      await page.waitForFunction(() => { const audio = document.querySelector('#tool audio'); return audio && !audio.paused && audio.currentTime > .1 && audio.currentTime < 5; });
      const seek = async (target, min, max) => {
        await audio.evaluate((media, time) => { media.currentTime = time; }, target);
        await page.waitForFunction(([low, high]) => {
          const media = document.querySelector('#tool audio');
          return media && !media.seeking && !media.paused && media.currentTime >= low && media.currentTime < high;
        }, [min, max]);
      };
      assert.ok(Math.abs((await audio.evaluate(media => media.duration)) - 30) < .05);
      await seek(10, 10, 13);
      await seek(2, 2, 5);
      await seek(15, 15, 18);
      await page.getByRole('button', { name: 'Pause passage', exact: true }).click();
      await page.getByRole('button', { name: 'Play passage', exact: true }).waitFor();
      assert.ok(await audio.evaluate(media => media.paused));
      await page.getByRole('button', { name: 'Play passage', exact: true }).click();
      await page.getByRole('button', { name: 'Pause passage', exact: true }).waitFor();
      await seek(29.6, 29.6, 30.01);
      await page.getByRole('button', { name: 'Play passage', exact: true }).waitFor();
      assert.ok(await audio.evaluate(media => media.paused && media.ended && media.currentTime >= 29.95));
      await page.getByRole('button', { name: 'Play passage', exact: true }).click();
      await page.waitForFunction(() => { const audio = document.querySelector('#tool audio'); return audio && !audio.paused && audio.currentTime > .1 && audio.currentTime < 5; });
      await page.getByRole('button', { name: 'Pause passage', exact: true }).click();
      assert.ok(await audio.evaluate(media => media.paused));
      return 'Later passage reports 1:00–1:30, seeks within a 30-second clip, stops at its end, and replays from the start';
    });
  }
  await check('licensed example', async () => {
    const examplePage = await open(context, '/');
    const credit = examplePage.locator('[data-shipsite-example-credit]');
    assert.match(await credit.innerText(), /Monkeys Spinning Monkeys.*Kevin MacLeod/i);
    assert.equal(await credit.getByRole('link', { name: /CC BY/i }).getAttribute('href'), 'https://creativecommons.org/licenses/by/4.0/');
    const audio = examplePage.waitForResponse(item => item.url() === `${origin}/runtime/track-example/monkeys-spinning-monkeys.mp3`);
    await examplePage.locator('[data-shipsite-example]').press('Enter');
    assert.ok((await audio).ok(), 'Example audio was not served');
    await examplePage.waitForFunction(selector => document.querySelector(selector)?.getAttribute('aria-disabled') === 'false', submit);
    assert.equal(await examplePage.locator(input).evaluate(el => el.files?.[0]?.size), 5005207);
    await examplePage.locator(submit).press('Enter');
    await examplePage.locator(result).waitFor({ timeout: 30000 });
    assert.match(await examplePage.locator(result).innerText(), /\b(?:80|81|82|83|84|85|86|87|88|89|90|91|92|93|94|95|96|97|98|99|1\d\d|2\d\d) BPM\b/);
    assert.ok(await examplePage.locator(`${result} svg rect`).count() > 0);
    await examplePage.waitForLoadState('networkidle');
    await examplePage.close();
    return 'Credited example loads into the picker and produces a tempo and waveform';
  });
  await check('contact form', async () => {
    const contact = await open(context, '/contact/');
    const form = contact.locator('[data-shipsite-contact]');
    await form.locator('[name="name"]').fill('BPM Finder QA');
    await form.locator('[name="email"]').fill('qa@example.com');
    await form.locator('[name="subject"]').fill('Automated contact verification');
    await form.locator('[name="message"]').fill('This automated preview test verifies that the contact form accepts and stores a message.');
    const endpoint = `${origin}/api/_site/contact`;
    const visit = randomUUID();
    // Match the documented preview visitor isolation without changing any other request.
    await contact.route(endpoint, route => route.continue({ headers: { ...route.request().headers(), 'x-shipsite-qa-visit': visit } }));
    const submitted = contact.waitForResponse(item => item.url() === endpoint && item.request().method() === 'POST');
    await form.getByRole('button', { name: /send/i }).click();
    const response = await submitted;
    assert.equal(response.status(), 200, 'Contact submission HTTP status');
    assert.equal((await response.json()).ok, true);
    await form.getByRole('status').filter({ hasText: 'Message sent.' }).waitFor();
    assert.equal(await form.locator('[name="message"]').inputValue(), '');
    return 'Worker accepted the message, form cleared and status announced success';
  });
  for (const route of ['/pricing/', '/privacy/', '/terms/']) await (await open(context, route)).close();
  if (engine === 'chromium') {
    await check('phone tool loop without WebGPU', async () => {
      const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      await mobile.addInitScript(() => { delete Navigator.prototype.gpu; });
      const phone = await open(mobile, '/');
      for (const selector of [input, submit]) {
        const box = await phone.locator(selector).boundingBox();
        assert.ok(box && box.y >= 0 && box.y + box.height <= 844, `${selector} outside the first phone screen`);
      }
      const { bpm } = await analyze(phone, { pick: true });
      assert.ok(await phone.locator(result).evaluate(el => el.getBoundingClientRect().top < innerHeight));
      for (const route of ['/pricing/', '/contact/', '/privacy/', '/terms/']) await (await open(mobile, route)).close();
      await mobile.close();
      return `${bpm} BPM at 390×844 without WebGPU`;
    });
  }
} catch (error) {
  report.controls.push({ name: 'browser flow', ok: false, detail: brief(error) });
} finally { await browser.close(); }
console.log(`VERIFY_LIVE ${JSON.stringify(report)}`);
if (report.controls.some(item => !item.ok) || report.realInput.some(item => !item.ok) || report.overflow.length || report.consoleErrors.length || report.failedRequests.length) process.exitCode = 1;
