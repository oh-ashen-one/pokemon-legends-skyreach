import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from './serve.mjs';

export async function withBrowser(fn, { width = 1600, height = 900 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'poke-chrome-'));
  const { srv, url } = await serve(0);
  let ctx;
  const cleanup = async () => {
    try { await ctx?.close(); } catch {}
    srv.closeAllConnections?.(); srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  };
  const onSig = () => cleanup().then(() => process.exit(1));
  process.once('SIGINT', onSig); process.once('SIGTERM', onSig);
  try {
    ctx = await chromium.launchPersistentContext(dir, {
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
      headless: true, viewport: { width, height }, deviceScaleFactor: 1,
      args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--enable-unsafe-swiftshader'],
    });
    const page = ctx.pages()[0] || await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => { errors.push(String(e.stack || e)); if (errors.length < 6) console.log('PAGEERROR', e.stack || e); });
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { const t = m.text(); if (!t.includes('favicon') && !t.includes('404')) { errors.push(t); if (errors.length < 25) console.log('CONSOLE', m.type(), t.slice(0, 1500)); } } else if (m.type() === 'log') console.log('LOG', m.text().slice(0, 500)); });
    page.on('response', r => { if (r.status() >= 400 && !r.url().includes('favicon')) console.log('HTTP', r.status(), r.url()); });
    return await fn({ page, url, errors, ctx });
  } finally { await cleanup(); }
}
export async function waitReady(page, errors, expr = 'window.ready', timeout = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await page.evaluate(expr)) return;
    if (errors.some(e => /Error|Event|error/i.test(e) && !/warn/i.test(e)) && await page.evaluate('!window.keepWaiting')) { await page.waitForTimeout(300); if (await page.evaluate(expr)) return; throw new Error('page failed: ' + errors[0]); }
    await page.waitForTimeout(200);
  }
  throw new Error('timeout waiting for ' + expr);
}
