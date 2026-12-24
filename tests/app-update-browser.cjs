// A real service worker upgrade against a two-version static test server.
// No production database, account, payment or user records are accessed.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
let release = 'test-v1';
const server = http.createServer((req, res) => {
    const request = new URL(req.url, 'http://localhost');
    const file = path.resolve(root, '.' + (request.pathname === '/' ? '/index.html' : request.pathname));
    if (!file.startsWith(root + '/')) return res.writeHead(403).end();
    if (request.pathname === '/app-release.js') {
        return res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' })
            .end('self.OK_MART_RELEASE = ' + JSON.stringify(release) + ';');
    }
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
        '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
    fs.readFile(file, (error, bytes) => {
        if (error) return res.writeHead(404).end();
        if (request.pathname === '/login.html') {
            bytes = bytes.toString().replace('<body', '<body data-test-release="' + release + '"');
        }
        res.writeHead(200, {
            'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
            'Cache-Control': 'no-store'
        }).end(bytes);
    });
});

(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch({ args: ['--no-sandbox'] });
    try {
        const context = await browser.newContext({ viewport: { width: 320, height: 700 } });
        // Block all external data/SDK calls so login cannot touch the live backend.
        await context.route('**/*', route => route.request().url().startsWith(base)
            ? route.continue() : route.abort());
        const page = await context.newPage();
        await page.goto(base + '/login.html?keep=1');
        await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
        assert.equal(await page.locator('#appUpdateBanner').count(), 0, 'first install is silent');
        assert.equal(await page.locator('body').getAttribute('data-test-release'), 'test-v1');
        await page.locator('#email').fill('draft@example.invalid');

        release = 'test-v2';
        // The online event is a real application check trigger; no manual reload.
        await page.evaluate(() => dispatchEvent(new Event('online')));
        await page.locator('#appUpdateBanner').waitFor({ timeout: 60_000 });
        assert.equal(await page.locator('#email').inputValue(), 'draft@example.invalid');
        assert.equal(await page.locator('body').getAttribute('data-test-release'), 'test-v1');
        assert.equal(await page.locator('#appApplyUpdate').isVisible(), true);
        const fits = await page.locator('#appUpdateBanner').evaluate(element => {
            const rect = element.getBoundingClientRect();
            return rect.left >= 0 && rect.right <= innerWidth;
        });
        assert.equal(fits, true);
        const cachesBefore = await page.evaluate(() => caches.keys());
        assert.ok(cachesBefore.includes('okmart-khata-test-v1'));
        assert.ok(cachesBefore.includes('okmart-khata-test-v2'));

        const dialog = page.waitForEvent('dialog');
        const click = page.locator('#appApplyUpdate').click();
        await (await dialog).dismiss();
        await click;
        assert.equal(await page.locator('#email').inputValue(), 'draft@example.invalid');
        assert.equal(await page.locator('body').getAttribute('data-test-release'), 'test-v1');
        // User then explicitly accepts the warning and the new worker.
        const warning = page.waitForEvent('dialog');
        const nav = page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame() });
        const acceptClick = page.locator('#appApplyUpdate').click();
        await (await warning).accept();
        await acceptClick;
        await nav;
        await page.locator('body[data-test-release="test-v2"]').waitFor();
        assert.equal(new URL(page.url()).search, '?keep=1');
        assert.equal(await page.locator('#appUpdateBanner').count(), 0);
        const cachesAfter = await page.evaluate(() => caches.keys());
        assert.deepEqual(cachesAfter.filter(key => key.startsWith('okmart-khata-')), ['okmart-khata-test-v2']);
        console.log('PASS: real PWA v1 → v2; auto-detected, no forced refresh, dirty form protected, one-tap full refresh and cache rotation');
        await context.close();
    } finally {
        await browser.close();
        server.close();
    }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
