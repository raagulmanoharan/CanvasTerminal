import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createDeliveryServer } from '../../scripts/serve-delivery.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
let activeServer;

(async () => {
  const outputDirectory = await mkdtemp(join(process.env.DELIVERY_EVIDENCE_PARENT || tmpdir(), 'canvas-delivery-browser-'));
  const boardPath = process.env.DELIVERY_BOARD_FILE || resolve(root, 'delivery/board.json');
  const snapshotPath = join(outputDirectory, 'canonical-board-snapshot.json');
  await writeFile(snapshotPath, await readFile(boardPath));
  const server = createDeliveryServer({ boardPath: snapshotPath });
  activeServer = server;
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const source = await (await fetch(base + '/api/board')).text();
  const data = JSON.parse(source);
  const report = { sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(), sourceUncommitted: Boolean(execFileSync('git', ['status', '--porcelain', '--', 'apps/delivery', 'scripts/serve-delivery.mjs'], { cwd: root, encoding: 'utf8' }).trim()), boundary: 'Delivery dashboard only; real local HTTP + Chromium, canonical board snapshot. Includes actual insecure HTTP origin tracker.test mapped to loopback; explicit mock cases for outages, empty/populated bug registers, sprint value reviews and untrusted text. No TLS, remote hosting or IDE/runtime/provider gates evaluated.', boardSha256: createHash('sha256').update(source).digest('hex'), checks: [], pageErrors: [] };
  const browser = await chromium.launch({ executablePath: process.env.DELIVERY_BROWSER_EXECUTABLE || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-proxy-server', '--host-resolver-rules=MAP tracker.test 127.0.0.1'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('pageerror', error => report.pageErrors.push(error.message));
  const check = name => { report.checks.push({ name, result: 'passed' }); console.log('PASS ' + name); };
  try {
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.locator('#loaded-content').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.delivery-card').count(), data.cards.length);
    assert.equal(await page.locator('#metric-builds').textContent(), String(data.metadata.verifiedProductBuilds));
    assert.equal(await page.locator('#metric-completed').textContent(), `${data.cards.filter(card => card.status === 'done').length} completed`);
    check('Canonical counts and verified-build distinction');
    await page.screenshot({ path: join(outputDirectory, 'desktop.png'), fullPage: true });

    const sprint = data.cards[0].sprint;
    await page.selectOption('#sprint-filter', sprint);
    assert.equal(await page.locator('.delivery-card').count(), data.cards.filter(card => card.sprint === sprint).length);
    const owner = data.cards.find(card => card.sprint === sprint).owner;
    await page.selectOption('#owner-filter', owner);
    assert.equal(await page.locator('.delivery-card').count(), data.cards.filter(card => card.sprint === sprint && card.owner === owner).length);
    await page.click('#reset-filters');
    const type = data.cards[0].type;
    await page.selectOption('#type-filter', type);
    assert.equal(await page.locator('.delivery-card').count(), data.cards.filter(card => card.type === type).length);
    await page.click('#reset-filters');
    await page.check('#blocked-filter');
    assert.equal(await page.locator('.delivery-card').count(), data.cards.filter(card => card.blocked).length);
    await page.click('#reset-filters');
    check('Sprint, owner, type, blocked and reset filters');

    const wipFixture = structuredClone(data);
    wipFixture.cards.forEach(card => { card.status = 'backlog'; });
    for (const card of wipFixture.cards.slice(0, 5)) { card.status = 'building'; card.blocked = null; }
    wipFixture.cards[4].blocked = { reason:'Explicit browser fixture', owner:'F', nextAction:'Fixture only', since:'2026-11-27' };
    wipFixture.columns.find(column => column.id === 'building').wipLimit = 4;
    await page.route('**/api/board', route => route.fulfill({ status:200, contentType:'application/json', body:JSON.stringify(wipFixture) }));
    await page.click('#refresh');
    const buildingColumn = page.locator('[aria-labelledby="column-building"]');
    await page.waitForFunction(() => document.querySelector('[aria-labelledby="column-building"] .column-count')?.textContent === '5');
    assert.equal(await buildingColumn.locator('.wip').textContent(), 'WIP 4/4');
    assert.equal(await buildingColumn.locator('.over-limit').count(), 0);
    await page.unroute('**/api/board'); await page.click('#refresh');
    await page.waitForFunction(count => document.querySelectorAll('.delivery-card').length === count, data.cards.length);
    check('WIP excludes blocked cards while preserving total stage count');

    await page.keyboard.press('/');
    assert.equal(await page.locator('#search').evaluate(element => element === document.activeElement), true);
    await page.fill('#search', 'this-string-is-not-a-delivery-card-938481');
    await page.locator('#no-results').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.delivery-card').count(), 0);
    await page.click('#clear-empty-filters');
    assert.equal(await page.locator('.delivery-card').count(), data.cards.length);
    check('Search shortcut, empty state and clear filters');

    const first = page.locator('.delivery-card').first();
    const firstId = await first.getAttribute('data-card-id');
    await first.focus();
    await page.keyboard.press('Enter');
    await page.locator('#detail-dialog').waitFor({ state: 'visible' });
    const firstData = data.cards.find(card => card.id === firstId);
    assert.equal(await page.locator('#detail-title').textContent(), firstData.title);
    const detailText = await page.locator('#detail-content').innerText();
    for (const criterion of firstData.acceptanceCriteria) assert.ok(detailText.includes(criterion));
    for (const dep of firstData.dependsOn) assert.ok(detailText.includes(dep));
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.getElementById('detail-dialog').contains(document.activeElement)), true);
    }
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Shift+Tab');
      assert.equal(await page.evaluate(() => document.getElementById('detail-dialog').contains(document.activeElement)), true);
    }
    await page.keyboard.press('Escape');
    await page.locator('#detail-dialog').waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => document.activeElement.dataset.cardId), firstId);
    check('Card details, keyboard open, dialog focus trap and focus restoration');

    await page.click('[data-view="gates"]');
    assert.equal(await page.locator('.gate-card').count(), data.gates.length);
    await page.locator('.gate-card').first().click();
    await page.getByRole('button', { name: 'Show this sprint’s work' }).click();
    assert.equal(await page.locator('[data-view="board"]').getAttribute('aria-current'), 'page');
    assert.ok(await page.locator('#sprint-filter').inputValue());
    assert.equal(await page.locator('#search').evaluate(element => element === document.activeElement), true);
    check('Gate details and sprint-to-board navigation');

    const valueReviewFixture = structuredClone(data);
    valueReviewFixture.gates[0].valueReview = {
      decision: 'stop', actor: 'V', commit: 'a'.repeat(40),
      answers: {
        collaboration: { verdict: 'unproven', reason: 'Explicit fixture: collaboration needs user evidence.', evidenceIds: [] },
        ux: { verdict: 'not_convincing', reason: 'Explicit fixture: workflow is too difficult.', evidenceIds: [] },
        multiplayer: { verdict: 'convincing', reason: 'Explicit display fixture only, not a real review.', evidenceIds: [] },
      },
    };
    await page.route('**/api/board', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(valueReviewFixture) }));
    await page.click('#refresh');
    await page.locator('#refresh:not([disabled])').waitFor();
    await page.click('[data-view="gates"]');
    await page.locator('.gate-card').first().click();
    for (const question of ['Is this going to be a truly helpful tool for collaboration?', 'Is UX easy enough for people to use over Cursor or VSCode?', 'Is it truly enabling multiplayer development?']) await page.getByRole('heading', { name: question, exact: true }).waitFor({ state: 'visible' });
    const valueText = await page.locator('#detail-content').innerText();
    for (const content of ['Stop', 'Verdict: Unproven', 'Verdict: Not Convincing', 'Verdict: Convincing', 'Explicit fixture: workflow is too difficult.', 'a'.repeat(40)]) assert.ok(valueText.includes(content), content);
    await page.keyboard.press('Escape');
    await page.unroute('**/api/board');
    await page.click('#refresh');
    await page.locator('#refresh:not([disabled])').waitFor();
    await page.locator('.gate-card').first().click();
    if (!data.gates[0].valueReview) await page.getByText('Not reviewed; technical checks alone do not qualify this sprint.', { exact: true }).waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    check('Read-only sprint value review shows all questions, verdicts, reasons and pending state');

    await page.click('[data-view="register"]');
    if (!data.bugs.length) await page.getByText('No observed bugs logged', { exact: true }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('#risk-list .register-card').count(), data.risks.length);
    if (data.bugs.length) {
      await page.locator('#bug-list .register-card').first().click();
      const bugText = await page.locator('#detail-content').innerText();
      for (const step of data.bugs[0].reproductionSteps || []) assert.ok(bugText.includes(step));
      for (const artifact of data.bugs[0].failureArtifacts || []) assert.ok(bugText.includes(artifact));
      await page.keyboard.press('Escape');
    }
    if (data.risks.length) {
      await page.locator('#risk-list .register-card').first().click();
      await page.getByRole('heading', { name: 'Required proof', exact: true }).waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
    }
    const emptyRegister = structuredClone(data);
    emptyRegister.bugs = [];
    await page.route('**/api/board', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(emptyRegister) }));
    await page.click('#refresh');
    await page.getByText('No observed bugs logged', { exact: true }).waitFor({ state: 'visible' });
    assert.ok((await page.locator('#bug-list').innerText()).includes('not a product-quality verdict'));
    await page.unroute('**/api/board');
    check('Separate bug and risk registers with honest empty bug state');

    const injected = structuredClone(data);
    injected.cards[0].title = '<img src=x onerror="window.__deliveryXss=1"> Literal board text';
    injected.bugs = [{ id: 'BUG-FIXTURE', title: 'Browser fixture only', severity: 'S2', status: 'open', owner: 'Q', description: 'Synthetic bug detail verification', affectedCommit: 'fixture-commit', environment: 'mock browser fixture', reproductionSteps: ['Open fixture', 'Inspect literal values'], expected: 'Expected fixture content', observed: 'Observed fixture content', reproductionRate: '1/1 fixture', evidence: [], blocks: [data.cards[0].id], regressionScenario: 'Synthetic presentation case', fixCommit: null, verification: null }];
    await page.route('**/api/board', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(injected) }));
    await page.click('#refresh');
    await page.getByText('Browser fixture only', { exact: true }).waitFor({ state: 'visible' });
    await page.getByText('Browser fixture only', { exact: true }).click();
    assert.ok((await page.locator('#detail-content').innerText()).includes('Expected fixture content'));
    assert.ok((await page.locator('#detail-content').innerText()).includes('Observed fixture content'));
    await page.keyboard.press('Escape');
    await page.click('[data-view="board"]');
    await page.click('#reset-filters');
    await page.locator(`[data-card-id="${data.cards[0].id}"]`).click();
    assert.equal(await page.locator('#detail-title').textContent(), injected.cards[0].title);
    assert.equal(await page.locator('#detail-content img').count(), 0);
    assert.equal(await page.evaluate(() => window.__deliveryXss), undefined);
    await page.keyboard.press('Escape');
    check('Synthetic populated bug detail and untrusted text remain inert');

    await page.unroute('**/api/board');
    await page.route('**/api/board', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"fixture outage"}' }));
    await page.click('#refresh');
    await page.locator('#load-error').waitFor({ state: 'visible' });
    assert.ok((await page.locator('#load-error').textContent()).includes('last loaded record remains visible'));
    assert.equal(await page.locator('#loaded-content').isVisible(), true);
    check('Failed refresh preserves last loaded record and reports failure');
    await page.unroute('**/api/board');

    const unavailable = await context.newPage();
    await unavailable.route('**/api/board', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
    await unavailable.goto(base, { waitUntil: 'networkidle' });
    await unavailable.locator('#load-error').waitFor({ state: 'visible' });
    assert.equal(await unavailable.locator('#loaded-content').isVisible(), false);
    assert.ok((await unavailable.locator('#load-error').textContent()).includes('No progress has been inferred'));
    await unavailable.close();
    check('Unavailable initial board never renders inferred progress');

    const mobile = await browser.newContext({ viewport: { width: 320, height: 780 }, reducedMotion: 'reduce' });
    const mobilePage = await mobile.newPage();
    mobilePage.on('pageerror', error => report.pageErrors.push(error.message));
    await mobilePage.goto(base, { waitUntil: 'networkidle' });
    await mobilePage.locator('#loaded-content').waitFor({ state: 'visible' });
    const size = await mobilePage.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth, board: document.getElementById('board-scroll').scrollWidth, boardView: document.getElementById('board-scroll').clientWidth }));
    assert.ok(size.document <= size.viewport, JSON.stringify(size));
    assert.ok(size.board > size.boardView);
    await mobilePage.screenshot({ path: join(outputDirectory, 'mobile-320.png'), fullPage: true });
    await mobilePage.locator('.delivery-card').first().click();
    const dialogBox = await mobilePage.locator('#detail-dialog').boundingBox();
    assert.ok(dialogBox.width <= 320);
    assert.equal(dialogBox.y, 0);
    await mobilePage.screenshot({ path: join(outputDirectory, 'mobile-detail.png') });
    await mobilePage.keyboard.press('Escape');
    check('320px viewport has no page overflow; kanban scroll and details remain available');
    await mobile.close();

    const insecureContext = await browser.newContext();
    const insecurePage = await insecureContext.newPage();
    insecurePage.on('pageerror', error => report.pageErrors.push(error.message));
    await insecurePage.goto(base.replace('127.0.0.1', 'tracker.test'), { waitUntil: 'networkidle' });
    await insecurePage.locator('#loaded-content').waitFor({ state: 'visible' });
    const insecureEnvironment = await insecurePage.evaluate(() => ({ secureContext: isSecureContext, subtleAvailable: typeof globalThis.crypto?.subtle?.digest === 'function' }));
    assert.deepEqual(insecureEnvironment, { secureContext: false, subtleAvailable: false });
    assert.equal(await insecurePage.locator('.delivery-card').count(), data.cards.length);
    assert.ok((await insecurePage.locator('#snapshot-attribution').innerText()).includes('SHA-256 unavailable in this browser context'));
    assert.ok((await insecurePage.locator('#snapshot-attribution').innerText()).includes('local canonical file'));
    assert.equal(await insecurePage.locator('#snapshot-attribution a').count(), 0);
    await insecurePage.evaluate(() => { window.__originalLocalCard = document.querySelector('.delivery-card'); });
    await insecurePage.click('#refresh');
    await insecurePage.locator('#refresh:not([disabled])').waitFor();
    assert.equal(await insecurePage.evaluate(() => window.__originalLocalCard === document.querySelector('.delivery-card')), true);
    await insecurePage.route('**/api/board', route => route.fulfill({ status: 503, body: 'Explicit insecure-origin outage fixture' }));
    await insecurePage.click('#refresh');
    await insecurePage.locator('#load-error').waitFor({ state: 'visible' });
    assert.ok((await insecurePage.locator('#load-error').innerText()).includes('last loaded record remains visible'));
    assert.equal(await insecurePage.locator('.delivery-card').count(), data.cards.length);
    await insecurePage.unroute('**/api/board');
    await insecurePage.click('#refresh');
    await insecurePage.locator('#refresh:not([disabled])').waitFor();
    assert.equal(await insecurePage.locator('#load-error').isVisible(), false);
    report.insecureHttp = { ...insecureEnvironment, transport: 'tracker.test HTTP mapped to loopback; real insecure browser context' };
    await insecureContext.close();
    check('BUG-063 actual non-localhost HTTP loads without SubtleCrypto and preserves refresh/error semantics');

    assert.equal(report.pageErrors.length, 0, report.pageErrors.join('\n'));
    check('No uncaught browser application errors');
    report.result = 'passed';
  } catch (error) {
    report.result = 'failed';
    report.failure = error.stack;
    console.error(error);
    process.exitCode = 1;
  } finally {
    await writeFile(join(outputDirectory, 'report.json'), JSON.stringify(report, null, 2));
    await browser.close();
    await new Promise(resolve => server.close(resolve));
    console.log(`Evidence directory: ${outputDirectory}`);
  }
})().catch(error => {
  console.error(error);
  activeServer?.close();
  process.exitCode = 1;
});
