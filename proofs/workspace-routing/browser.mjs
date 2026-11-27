import { chromium } from 'playwright';
import { existsSync } from 'node:fs';

export async function openWorkspace(state, workspace, observe = () => {}) {
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : existsSync('/usr/bin/chromium') ? { executablePath: '/usr/bin/chromium' } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--host-resolver-rules=MAP *.localhost 127.0.0.1']
  });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    page.on('pageerror', error => observe({ kind: 'pageerror', workspace, message: String(error) }));
    page.on('websocket', socket => observe({ kind: 'websocket', workspace, url: socket.url().replace(/sid=[^&]+/, 'sid=[redacted]') }));
    const principal = workspace === 'a' ? 'alice' : 'bob';
    await page.goto(`${state.origins[workspace].ide}/__proof/login`);
    await page.getByLabel('Principal').fill(principal);
    await page.getByLabel('Fixture password').fill(`local-arch01-${principal}`);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL('**/__proof/view');
    await page.evaluate(() => fetch('/__proof/focus', { method: 'POST' }));
    const frame = page.frameLocator('iframe');
    await frame.getByText('File', { exact: true }).first().waitFor({ timeout: 90000 });
    const trust = frame.getByText('Yes, I trust the authors', { exact: true });
    if (await trust.isVisible()) await trust.click();
    return { browser, context, page, frame, workspace, principal };
  } catch (error) { await browser.close(); throw error; }
}

export async function command(view, title) {
  await view.frame.locator('body').click({ position: { x: 500, y: 100 } });
  await view.page.keyboard.press('Control+Shift+p');
  const input = view.frame.locator('input[aria-label="Type to narrow down results."]');
  await input.fill(`>${title}`);
  await view.frame.getByText(title, { exact: true }).waitFor({ state: 'visible', timeout: 30000 });
  await input.press('Enter');
}

export async function scopedFetch(view, path, options = {}) {
  return view.page.evaluate(async ({ path, options }) => {
    const response = await fetch(path, options);
    const text = await response.text();
    let body;
    try { body = JSON.parse(text); } catch { body = text; }
    return { status: response.status, body };
  }, { path, options });
}
