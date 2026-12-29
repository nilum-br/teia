// Takes a picture of every prototype state from the static gallery, in both
// themes and at a desktop and a phone width, with the Chrome on this machine:
//
//   npm run build && npm run screens [-- <folder> [slug ...]]
//
// It opens each prototype by itself, without Proto's shell or an account, and
// fails on a page error or on a state the component could not reach.
import { createServer } from 'node:http';
import { mkdirSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.env.GALLERY || 'dist-proto');
const [out = 'screens', ...only] = process.argv.slice(2);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const WIDTHS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'narrow', width: 390, height: 844 }];

// A request only picks one of the gallery's own files; it never becomes a path.
const files = new Map(readdirSync(root, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
  .map(f => join(f.parentPath, f.name)).map(file => [file.slice(root.length).replaceAll('\\', '/'), file]));
const server = createServer(async (request, response) => {
  const file = files.get(new URL(request.url, 'http://localhost').pathname);
  if (!file) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(await readFile(file));
});
await new Promise(ready => server.listen(0, '127.0.0.1', ready));
const base = `http://127.0.0.1:${server.address().port}`;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--lang=en-US'] });
const { prototypes } = JSON.parse(await readFile(join(root, '__proto/registry.json'), 'utf8'));
let failures = 0;
for (const { slug, states } of prototypes) {
  if (only.length && !only.includes(slug)) continue;
  for (const { id: state } of states) for (const theme of ['light', 'dark']) for (const { name, ...viewport } of WIDTHS) {
    const page = await browser.newPage({ viewport, locale: 'en-US', reducedMotion: 'reduce', colorScheme: theme });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error' && !message.location().url.endsWith('/favicon.ico')) errors.push(message.text()); });
    await page.goto(`${base}/__proto/render/index.html?slug=${slug}&state=${state}&theme=${theme}&chrome=0`);
    // Twice: before the map is mounted there is none to wait for.
    const settled = () => page.waitForFunction(() => [...document.querySelectorAll('.teia-host')].every(host => host.dataset.ready), undefined, { timeout: 15_000 }).catch(() => errors.push('a map never settled'));
    await settled();
    await page.waitForTimeout(700); // cards fade in, and a map that was resized fits again
    await settled();
    errors.push(...await page.locator('.prototype-failure, .missing').allTextContents());
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) errors.push('the page scrolls sideways');
    await page.screenshot({ path: join(out, `${slug}--${state}--${theme}--${name}.png`), fullPage: true });
    if (errors.length) { failures++; console.error(`${slug} ${state} ${theme} ${name}: ${errors.join(' | ')}`); }
    await page.close();
  }
}
await browser.close();
server.close();
console.log(failures ? `${failures} pictures with problems` : 'every state drawn without a problem');
process.exitCode = failures ? 1 : 0;
