import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { parse, compileScript, compileStyle } from 'vue/compiler-sfc';
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { createMarkdownRenderer } from 'vitepress';
import { applyQcReferences } from '../.vitepress/theme/catalogue-logic.mjs';

// Finite, network-free fixtures only. Never run the project build, prepare a
// production release, write canonical data, or claim a remote deployment.
const root = fileURLToPath(new URL('../', import.meta.url));
const theme = path.join(root, '.vitepress/theme');
const load = name => JSON.parse(readFileSync(path.join(theme, 'data', name), 'utf8'));
const source = load('catalogue-source.json');
const qc = load('qc-source.json');
const domain = 'https://kakobuyspreadsheetwithqc.com';
const token = 'UB6TYAeo6hsKeLQulmCe3B8-j4nvPDBTcK0HWeY-PWA';
const id = '3SJGIsrQ8XuZ7lNu';
const editorial = ['/', '/spreadsheet-guide', '/qc-photo-guide', '/arrival-checks', '/guide', '/about', '/privacy-policy'];
const groups = new Map();
for (const product of source.products) {
  if (!groups.has(product.category.l2)) groups.set(product.category.l2, []);
  groups.get(product.category.l2).push(product.productId);
}
const seeds = [...groups.values()].flatMap(ids => ids.slice(0, 2));
const next = source.products.filter(p => !seeds.includes(p.productId)).slice(0, 2).map(p => p.productId);
const initialAt = '2026-12-01T00:30:00.000Z';
const dailyAt = '2026-12-02T00:31:00.000Z';
const initSource = readFileSync(path.join(root, '.vitepress/config.mjs'), 'utf8').match(/\["script", \{\}, '(.*?)'\]/s)?.[1];
assert.ok(initSource, 'The original analytics initializer must be present');

function snapshotFor(mode, { daily = false, pending = false, preparedDates = false } = {}) {
  const selected = new Set([...seeds, ...(daily ? next : [])]);
  const dates = new Map(mode === 'active' ? seeds.filter(() => !(pending && !daily && !preparedDates)).map(pid => [pid, initialAt]) : []);
  if (daily && (!pending || preparedDates)) for (const pid of next) dates.set(pid, dailyAt);
  const products = source.products.filter(p => selected.has(p.productId)).map(p => ({ ...structuredClone(p), firstPublishedAt: dates.get(p.productId) || null, updatedAt: dates.get(p.productId) || null }));
  const cards = source.cards.filter(c => selected.has(c.productId)).map(c => structuredClone(c));
  const events = dates.size ? [{ type: 'initial', productIds: seeds, publishedAt: initialAt, ...(!(pending && !daily) ? { deployedAt: initialAt, deploymentUrl: 'https://aaaaaaaa.kakobuyspreadsheetwithqc.pages.dev/' } : {}) }] : [];
  if (daily && (!pending || preparedDates)) events.push({ type: 'release', productIds: next, publishedAt: dailyAt, ...(!pending ? { deployedAt: dailyAt, deploymentUrl: 'https://bbbbbbbb.kakobuyspreadsheetwithqc.pages.dev/' } : {}) });
  return applyQcReferences({ meta: { sourceSha256: source.meta.sourceSha256 }, products, cards, release: { mode, timezone: 'Asia/Shanghai', dailyLimit: 2, parentCount: products.length, styleCount: cards.length, events, latestPublishedAt: events.at(-1)?.publishedAt || null } }, qc);
}

function escape(value) { return String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'); }
function shell(route, body, snapshot) {
  const title = 'Acceptance fixture ' + route;
  const previewRoute = route === '/catalogue' || route === '/new-arrivals' || route.startsWith('/items/');
  return `<!doctype html><html><head><title>${escape(title)}</title><meta name="description" content="Network-free test fixture"><link rel="canonical" href="${domain + route}"><meta property="og:url" content="${domain + route}"><meta property="og:title" content="${escape(title)}"><meta name="twitter:title" content="${escape(title)}">${route === '/' ? `<meta name="google-site-verification" content="${token}"><script type="application/ld+json">{"@type":"FAQPage"}</script>` : ''}${snapshot.release.mode === 'preview' && previewRoute ? '<meta name="robots" content="noindex, nofollow">' : ''}<script id="LA_COLLECT" charset="UTF-8" src="//sdk.51.la/js-sdk-pro.min.js"></script><script>${initSource}</script></head><body>${body}</body></html>`;
}

async function compileComponents(dir, snapshot) {
  const compiled = new Map();
  const destination = name => path.join(dir, `${name}.mjs`);
  async function compile(name, sfc) {
    if (compiled.has(name)) return compiled.get(name);
    const target = destination(name);
    compiled.set(name, target);
    const filename = path.join(theme, `${name}.vue`);
    const { descriptor, errors } = parse(sfc ?? readFileSync(filename, 'utf8'), { filename });
    assert.deepEqual(errors, []);
    for (const style of descriptor.styles) {
      const result = compileStyle({ source: style.content, filename, id: name, scoped: style.scoped });
      assert.deepEqual(result.errors, [], `${name} styles compile`);
    }
    let code = compileScript(descriptor, { id: name, inlineTemplate: true, templateOptions: { ssr: true } }).content;
    code = code.replace(/import snapshot from ['"][^'"]*catalogue-snapshot\.json['"];?/g, `const snapshot = ${JSON.stringify(snapshot)};`);
    const imports = [...code.matchAll(/from\s+['"]([^'"]+)['"]/g)];
    for (const match of imports) {
      const specifier = match[1];
      let replacement;
      if (specifier.endsWith('.vue')) replacement = pathToFileURL(await compile(path.basename(specifier, '.vue'))).href;
      else if (specifier.endsWith('listing-images.js')) {
        const local = destination('listing-images');
        writeFileSync(local, "export function listingImage(value) { return typeof value === 'string' ? value : ''; }\n");
        replacement = pathToFileURL(local).href;
      } else replacement = specifier.startsWith('.') ? pathToFileURL(path.resolve(theme, specifier)).href : import.meta.resolve(specifier);
      code = code.replaceAll(`from '${specifier}'`, `from '${replacement}'`).replaceAll(`from "${specifier}"`, `from "${replacement}"`);
    }
    writeFileSync(target, code + '\n');
    return target;
  }
  for (const name of ['HomePage', 'ProductCatalogue', 'ProductDetail', 'CatalogueUpdates']) await compile(name);
  const about = readFileSync(path.join(root, 'about.md'), 'utf8').replace(/^---[\s\S]*?---\s*/, '');
  const setup = about.match(/<script setup>([\s\S]*?)<\/script>/)[1];
  const markdown = await createMarkdownRenderer(root);
  const html = markdown.render(about.replace(/<script setup>[\s\S]*?<\/script>/, ''), { cleanUrls: true, relativePath: 'about.md', path: path.join(root, 'about.md') });
  await compile('About', `<script setup>${setup}</script><template><main>${html}</main></template>`);
  const result = {};
  for (const name of ['HomePage', 'ProductCatalogue', 'ProductDetail', 'CatalogueUpdates', 'About']) result[name] = (await import(pathToFileURL(destination(name)))).default;
  return result;
}

async function fixture(snapshot) {
  const dir = mkdtempSync(path.join(tmpdir(), 'kako-active-ui-'));
  try {
    const data = path.join(dir, '.vitepress/theme/data');
    const dist = path.join(dir, '.vitepress/dist');
    const compiledDir = path.join(dir, 'compiled');
    for (const folder of [data, dist, compiledDir, path.join(dir, 'public'), path.join(dist, 'items'), path.join(dist, 'images')]) mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(data, 'catalogue-snapshot.json'), JSON.stringify(snapshot));
    writeFileSync(path.join(data, 'catalogue-source.json'), JSON.stringify(source));
    writeFileSync(path.join(data, 'qc-source.json'), JSON.stringify(qc));
    writeFileSync(path.join(data, 'listing-image-cache.json'), '{"images":{}}\n');
    copyFileSync(path.join(root, 'public/images/catalog-sneaker.webp'), path.join(dist, 'images/catalog-sneaker.webp'));
    const components = await compileComponents(compiledDir, snapshot);
    const routes = [...editorial, '/catalogue', '/new-arrivals', ...snapshot.products.map(p => `/items/${p.weidianId}`)];
    const render = (name, props = {}) => renderToString(createSSRApp({ render: () => h(components[name], props) }));
    for (const route of routes) {
      let body;
      if (route === '/') body = await render('HomePage');
      else if (route === '/catalogue') body = await render('ProductCatalogue');
      else if (route === '/new-arrivals') body = await render('CatalogueUpdates');
      else if (route === '/about') body = await render('About');
      else if (route.startsWith('/items/')) body = await render('ProductDetail', { item: route.split('/').at(-1) });
      else body = `<main><h1>${escape(route)}</h1><a href="/catalogue">Find product files</a>${route === '/privacy-policy' ? '<p>51.LA third-party analytics can be blocked; product and QC features remain usable.</p>' : ''}</main>`;
      writeFileSync(path.join(dist, route === '/' ? 'index.html' : `${route.slice(1)}.html`), shell(route, body, snapshot));
    }
    writeFileSync(path.join(dir, 'public/manus-routes.json'), JSON.stringify({ routes: routes.map(path => ({ path })) }));
    const indexed = snapshot.release.mode === 'preview' ? editorial : routes;
    writeFileSync(path.join(dist, 'sitemap.xml'), `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${indexed.map(route => `<url><loc>${domain + route}</loc></url>`).join('')}</urlset>`);
    return { dir, dist, snapshot, components };
  } catch (error) { rmSync(dir, { recursive: true, force: true }); throw error; }
}

function acceptance(item) {
  const result = spawnSync('python3', [path.join(root, 'scripts/check_site.py'), '--root', item.dir], { cwd: root, encoding: 'utf8', timeout: 120_000 });
  assert.equal(result.error, undefined, result.error?.message);
  return result;
}
function accepted(item) {
  const result = acceptance(item);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}
function rejects(item, relative, mutate, pattern) {
  const filename = path.join(item.dir, relative);
  const before = readFileSync(filename, 'utf8');
  try {
    const changed = mutate(before);
    assert.notEqual(changed, before, 'Regression mutation must alter its isolated fixture');
    writeFileSync(filename, changed);
    const result = acceptance(item);
    assert.notEqual(result.status, 0, 'Invalid fixture must fail acceptance');
    assert.match(result.stderr, pattern);
  } finally { writeFileSync(filename, before); }
}

for (const scenario of [
  { name: 'preview', mode: 'preview' },
  { name: 'confirmed initial active release', mode: 'active' },
  { name: 'confirmed daily active release with all sibling styles', mode: 'active', daily: true },
  { name: 'projected initial candidate has no confirmed dates', mode: 'active', pending: true },
  { name: 'projected daily candidate retains prior confirmed dates', mode: 'active', daily: true, pending: true },
  { name: 'prepared initial nextState is active but never claims a deployment date', mode: 'active', pending: true, preparedDates: true },
  { name: 'prepared daily nextState shows only earlier confirmed dates', mode: 'active', daily: true, pending: true, preparedDates: true },
]) {
  test(`SSR acceptance: ${scenario.name}`, async () => {
    const item = await fixture(snapshotFor(scenario.mode, scenario));
    try {
      const result = accepted(item);
      assert.equal(result.mode, scenario.mode);
      assert.equal(result.parents, scenario.daily ? 26 : 24);
      assert.equal(result.datedParents, scenario.mode === 'preview' || (scenario.pending && !scenario.daily) ? 0 : scenario.daily && !scenario.pending ? 26 : 24);
      assert.equal(result.projectedParents, scenario.preparedDates ? scenario.daily ? 2 : 24 : 0);
      const home = readFileSync(path.join(item.dist, 'index.html'), 'utf8');
      const firstHeroImage = home.match(/<figure class="feature-product">[\s\S]*?<img[^>]*src="([^"]+)"/)[1];
      assert.ok(item.snapshot.products.some(p => p.qc.images.includes(firstHeroImage)), 'First hero image remains an exact supplied parent QC reference');
      if (scenario.mode === 'preview') assert.match(home, /preview selection/);
      else assert.ok(!home.includes('Browse the full preview catalogue'));
      if (scenario.pending) assert.match(readFileSync(path.join(item.dist, 'new-arrivals.html'), 'utf8'), /Awaiting publication confirmation/);
    } finally { rmSync(item.dir, { recursive: true, force: true }); }
  });
}

test('active acceptance rejects indexing, date, QC, analytics, provenance and future-data regressions', async () => {
  const item = await fixture(snapshotFor('active', { daily: true }));
  try {
    accepted(item);
    const page = '.vitepress/dist/catalogue.html';
    rejects(item, page, text => text.replace('</head>', '<meta name="robots" content="noindex,nofollow"></head>'), /must be indexable/);
    rejects(item, '.vitepress/dist/sitemap.xml', text => text.replace(`<url><loc>${domain}/catalogue</loc></url>`, ''), /Sitemap must contain exactly/);
    rejects(item, page, text => text.replace('</body>', '<p>Browse the full preview</p></body>'), /active UI still claims preview/);
    rejects(item, page, text => text.replace('content="Network-free test fixture"', 'content="Prepared for the preview"'), /active metadata still claims preview/);
    rejects(item, page, text => text.replace('ck:"' + id + '"', 'ck:"wrong-tracker"'), /analytics init/);
    rejects(item, '.vitepress/dist/index.html', text => text.replace(token, 'wrong-google-token'), /Home Google token differs/);
    const future = source.products.find(p => !item.snapshot.products.some(v => v.productId === p.productId));
    rejects(item, page, text => text.replace('</body>', `<a href="/items/${future.weidianId}">Future</a></body>`), /broken\/future internal path/);
    rejects(item, page, text => text.replace('</body>', `<script>const leak=${JSON.stringify(future.primaryUrl)}</script></body>`), /Future destination/);
    const withQc = item.snapshot.products.find(p => p.qc.images.length);
    rejects(item, `.vitepress/dist/items/${withQc.weidianId}.html`, text => text.replaceAll(escape(withQc.qc.images[0]), 'https://wrong.example/qc_image/fake.jpg'), /altered, unrelated or withheld QC image/);
    rejects(item, '.vitepress/theme/data/catalogue-snapshot.json', text => { const d = JSON.parse(text); d.products[0].firstPublishedAt = '2099-01-01T00:00:00.000Z'; d.products[0].updatedAt = d.products[0].firstPublishedAt; return JSON.stringify(d); }, /future-dated/);
    rejects(item, '.vitepress/theme/data/catalogue-snapshot.json', text => { const d = JSON.parse(text); d.release.events[0].deployedAt = '2026-12-01T00:00:00.000Z'; return JSON.stringify(d); }, /confirmed deployment completion/);
    rejects(item, '.vitepress/theme/data/catalogue-snapshot.json', text => { const d = JSON.parse(text); d.products[0].primaryUrl += '&fake=1'; return JSON.stringify(d); }, /Immutable parent/);
    rejects(item, '.vitepress/dist/new-arrivals.html', text => text.replace(/(<article\b[^>]*\bclass="update-record"[^>]*>[\s\S]*?<\/article>)/, '$1$1'), /shelf must show each latest real parent once/);
    const fakeAsset = path.join(item.dist, 'images/items/listing/aaaaaaaaaaaaaaaaaaaaaaaa.webp');
    mkdirSync(path.dirname(fakeAsset), { recursive: true });
    writeFileSync(fakeAsset, 'unreleased fixture asset');
    try { assert.match(acceptance(item).stderr, /Stale or future listing assets/); } finally { rmSync(fakeAsset); }
    const privateFile = path.join(item.dist, 'catalogue-pending-release.json');
    writeFileSync(privateFile, '{}');
    try { assert.match(acceptance(item).stderr, /Private source, pending candidate/); } finally { rmSync(privateFile); }
  } finally { rmSync(item.dir, { recursive: true, force: true }); }
});

test('preview acceptance rejects publication dates and public indexing of draft routes', async () => {
  const item = await fixture(snapshotFor('preview'));
  try {
    rejects(item, '.vitepress/dist/catalogue.html', text => text.replace('<meta name="robots" content="noindex, nofollow">', ''), /preview robots mismatch/);
    rejects(item, '.vitepress/dist/new-arrivals.html', text => text.replace('</body>', `<time datetime="${initialAt}">Dec 1, 2026</time></body>`), /invented or preview publication date/);
    rejects(item, '.vitepress/dist/sitemap.xml', text => text.replace('</urlset>', `<url><loc>${domain}/catalogue</loc></url></urlset>`), /Sitemap must contain exactly/);
  } finally { rmSync(item.dir, { recursive: true, force: true }); }
});

test('original analytics initializer remains usable when blocked, delayed, or already loaded', () => {
  const context = () => {
    let callback;
    const window = {};
    const document = { getElementById: value => { assert.equal(value, 'LA_COLLECT'); return { addEventListener: (type, fn, options) => { assert.equal(type, 'load'); assert.equal(options.once, true); callback = fn; } }; } };
    const sandbox = vm.createContext({ window, document });
    return { sandbox, window, callback: () => callback };
  };
  const blocked = context();
  assert.doesNotThrow(() => vm.runInContext(initSource, blocked.sandbox));
  assert.equal(blocked.window.__kakobuy51laInitialized, undefined);
  let visits = 0;
  blocked.sandbox.LA = { init: values => { assert.equal(values.id, id); assert.equal(values.ck, id); visits += 1; } };
  blocked.callback()(); blocked.callback()();
  assert.equal(visits, 1, 'Delayed SDK initialization is deduplicated');
  const loaded = context();
  loaded.sandbox.LA = { init: () => { visits += 1; } };
  vm.runInContext(initSource, loaded.sandbox); vm.runInContext(initSource, loaded.sandbox);
  assert.equal(visits, 2, 'Already-loaded SDK initialization is deduplicated');
});
