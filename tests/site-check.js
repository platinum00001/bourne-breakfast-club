// Usage: NODE_PATH=/path/to/node_modules node tests/site-check.js <baseUrl> [outDir]
const { chromium } = require('playwright-core');
const BASE = (process.argv[2] || 'http://localhost:8765').replace(/\/$/, '');
const OUT = process.argv[3] || '.';
const fs = require('fs'); fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errors = [];
  for (const vp of [{ n: 'desktop', w: 1440, h: 900, m: false }, { n: 'mobile', w: 390, h: 844, m: true }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.m ? 2 : 1, isMobile: vp.m, hasTouch: vp.m, timezoneId: 'America/New_York' });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(vp.n + ' pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|maps|favicon|ERR_/.test(m.text())) errors.push(vp.n + ' console: ' + m.text()); });
    const r = await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    ok(r.status() === 200, vp.n + ' home 200');
    await page.waitForSelector('.msec', { timeout: 8000 });
    ok((await page.locator('.card').count()) > 15, vp.n + ' menu cards rendered');
    ok((await page.locator('#hoursTable tr').count()) === 7, vp.n + ' 7 hour rows');
    ok(await page.locator('#openPill').isVisible(), vp.n + ' open pill');
    ok((await page.locator('#ddBtn').getAttribute('href')).includes('doordash.com'), vp.n + ' doordash link');
    ok((await page.locator('#sqPickup').getAttribute('aria-disabled')) === 'true', vp.n + ' square buttons disabled by default');
    ok((await page.locator('iframe.map').count()) === 1, vp.n + ' map iframe');
    ok(!/\$\d/.test(await page.locator('#menu').innerText()), vp.n + ' no prices in menu');
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)), vp.n + ' no horizontal overflow');
    await page.waitForTimeout(3300);
    await page.screenshot({ path: `${OUT}/screenshot${vp.m ? '-mobile' : ''}.png` });
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } window.scrollTo(0, 0); });
    await page.waitForTimeout(500);
    if (!vp.m) await page.screenshot({ path: `${OUT}/screenshot-full.png`, fullPage: true });
    else await page.screenshot({ path: `${OUT}/screenshot-mobile-full.png`, fullPage: true });
    // floating Ask Us
    await page.click('.ask-fab'); await page.waitForSelector('.ask-panel.open .msg.bot');
    await page.fill('.ask-panel input[name=q]', 'do you have gluten free pancakes'); await page.press('.ask-panel input[name=q]', 'Enter');
    await page.waitForTimeout(200);
    ok(/gluten/i.test(await page.locator('.ask-panel .msg.bot').last().innerText()), vp.n + ' fab widget answers');
    await page.screenshot({ path: `${OUT}/screenshot-ask-widget${vp.m ? '-mobile' : ''}.png` });
    // ask page
    await page.goto(BASE + '/ask.html', { waitUntil: 'networkidle' }); await page.waitForSelector('.msg.bot');
    const qs = { 'What are your hours?': /Closed|open|Tuesday/i, 'Tell me about the rewards club': /11th|eleventh|stamp/i, 'veterans discount': /10%/, 'where are you located': /254 Shore/, 'order online': /DoorDash/, 'any specials?': /special/i, 'do you have meatloaf': /meatloaf/i, 'portugese hash': /linguica/i, 'florentine benedict': /Florentine/i, 'blorp zzz': /not sure|call/i, 'how much is the tuna blt': /Tuna|price|store/i };
    for (const [q, re] of Object.entries(qs)) {
      await page.fill('input[name=q]', q); await page.press('input[name=q]', 'Enter'); await page.waitForTimeout(120);
      const t = await page.locator('.msg.bot').last().innerText(); ok(re.test(t), vp.n + ` ask "${q}" -> ${t.replace(/\s+/g, ' ').slice(0, 70)}`);
    }
    ok(await page.locator('[data-mic]').count() === 1, vp.n + ' mic button present');
    await page.screenshot({ path: `${OUT}/screenshot-ask${vp.m ? '-mobile' : ''}.png` });
    for (const p of ['/privacy.html', '/404.html', '/robots.txt', '/sitemap.xml', '/admin/', '/admin/config.yml', '/content/menu.json', '/img/og.jpg']) { const rr = await page.request.get(BASE + p); ok(rr.status() === 200, vp.n + ' ' + p + ' 200'); }
    await ctx.close();
  }
  // no-SpeechRecognition fallback (headless chrome has webkitSpeechRecognition; simulate removal)
  const ctx2 = await browser.newContext(); await ctx2.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
  const p2 = await ctx2.newPage(); await p2.goto(BASE + '/ask.html', { waitUntil: 'networkidle' }); await p2.waitForSelector('.msg.bot');
  ok(await p2.locator('[data-mic]').isDisabled(), 'mic disabled gracefully without SpeechRecognition'); ok(/isn't available/.test(await p2.locator('.ask-hint').innerText()), 'fallback hint shown');
  await ctx2.close();
  console.log('JS errors:', errors.length); errors.forEach(e => console.log('  ' + e));
  await browser.close(); process.exit(fails || errors.length ? 1 : 0);
})();
