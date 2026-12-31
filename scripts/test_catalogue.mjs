import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm, symlink, link } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createInitialState, buildSnapshot, prepareBatch, finalizeBatch, normalizeTimestamp, localDay, validateCandidate } from '../.vitepress/theme/release-logic.mjs';
import { CATEGORY_DEFINITIONS, BUDGET_DEFINITIONS, filterCards, detailUrl, safeReturn, productFor, qcImages, qcSummary, applyQcReferences, isSafeQcImage, availableCategories, availableBrands, priceFrom } from '../.vitepress/theme/catalogue-logic.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const data = path.join(root, '.vitepress/theme/data');
const sourceFile = path.join(data, 'catalogue-source.json');
const stateFile = path.join(data, 'catalogue-release-state.json');
const snapshotFile = path.join(data, 'catalogue-snapshot.json');
const manifestFile = path.join(data, 'catalogue-route-manifest.json');
const originalFile = '/home/ubuntu/upload/pasted_file_2tFX6O_style_cards.json';
const workbookFile = '/home/ubuntu/upload/pasted_file_20wQe2_qc_products.xlsx';
const sourceBytes = await readFile(sourceFile, 'utf8');
const stateBytes = await readFile(stateFile, 'utf8');
const snapshotBytes = await readFile(snapshotFile, 'utf8');
const manifestBytes = await readFile(manifestFile, 'utf8');
const originalBytes = await readFile(originalFile, 'utf8');
const workbookBytes = await readFile(workbookFile);
const dataset = JSON.parse(sourceBytes);
const original = JSON.parse(originalBytes);
const qcSource = JSON.parse(await readFile(path.join(data, 'qc-source.json'), 'utf8'));
const snapshot = JSON.parse(snapshotBytes);
const initial = () => createInitialState(dataset);
const active = () => ({ ...initial(), mode: 'active', approvals: { publication: true, imageRights: true } });
const copy = value => structuredClone(value);
const visibleCard = card => { const { sourceCardId, ...fields } = card; return fields; };
const FIRST = '2026-12-01T00:17:00.000Z', SECOND = '2026-12-02T00:17:00.000Z', THIRD = '2026-12-03T00:17:00.000Z';
const receipt = now => ({ deployedAt: now, deploymentUrl: 'https://catalogue-fixture.pages.dev/' });
const commit = (state, now) => finalizeBatch(state, prepareBatch(dataset, state, { now }), receipt(now));
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
async function temp(fn) {
  const directory = await mkdtemp(path.join(tmpdir(), 'kako-catalogue-test-'));
  try { return await fn(directory); } finally { await rm(directory, { recursive: true, force: true }); }
}
function cli(args, env = {}) {
  return spawnSync(process.execPath, ['scripts/catalogue-release.mjs', ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, CATALOGUE_RELEASE_STATE: '', CATALOGUE_RELEASE_CANDIDATE: '', CATALOGUE_SNAPSHOT_OUTPUT: '', CATALOGUE_MANIFEST_OUTPUT: '', ...env } });
}
function assertNoFuture(projected, state) {
  const text = JSON.stringify(projected);
  const pending = new Set(state.pendingProductIds);
  for (const parent of dataset.products.filter(p => pending.has(p.productId))) {
    for (const forbidden of [parent.productId, parent.weidianId, parent.primaryUrl, parent.originalPrimaryUrl, parent.sourceUrl]) assert.ok(!text.includes(forbidden), forbidden);
  }
  for (const card of dataset.cards.filter(c => pending.has(c.productId))) assert.ok(!text.includes(card.cardId));
}
function freeze(value) {
  if (value && typeof value === 'object') { Object.freeze(value); for (const child of Object.values(value)) if (child && typeof child === 'object' && !Object.isFrozen(child)) freeze(child); }
  return value;
}

const categoryParents = { sneakers: 39, hoodies: 26, tees: 47, jackets: 13, pants: 20, bags: 18, accessories: 41, watches: 8, sets: 27, knitwear: 8, basics: 11, electronics: 9 };
const categoryStyles = { sneakers: 838, hoodies: 767, tees: 1538, jackets: 199, pants: 596, bags: 446, accessories: 964, watches: 171, sets: 751, knitwear: 173, basics: 195, electronics: 160 };
const countBy = (values, field) => values.reduce((counts, value) => { const key = field(value); counts[key] = (counts[key] ?? 0) + 1; return counts; }, {});

test('immutable source totals, independent normalized identities and exact twelve-group counts', () => {
  assert.equal(dataset.products.length, 267); assert.equal(dataset.cards.length, 6798);
  assert.equal(dataset.meta.siteId, 'kakobuyspreadsheetwithqc');
  assert.equal(dataset.meta.sourceSha256, createHash('sha256').update(originalBytes).digest('hex'));
  assert.equal(new Set(dataset.products.map(p => p.productId)).size, 267);
  assert.equal(new Set(dataset.cards.map(c => c.cardId)).size, 6798);
  assert.deepEqual(countBy(dataset.products, p => p.category.l2), categoryParents);
  assert.deepEqual(countBy(dataset.cards, c => c.category.l2), categoryStyles);
  assert.deepEqual(CATEGORY_DEFINITIONS.map(x => x.id), Object.keys(categoryParents));
  for (const category of CATEGORY_DEFINITIONS) for (const key of ['id', 'label', 'icon', 'note']) assert.equal(typeof category[key], 'string');
});

test('all 267 destinations equal exact original KakoBuy URLs, nested source and affcode', () => {
  for (const parent of dataset.products) {
    const raw = original.products.find(p => p.weidianId === parent.weidianId);
    assert.equal(parent.id, `wd_${raw.weidianId}`); assert.equal(parent.productId, parent.id);
    assert.equal(parent.primaryPlatform, 'Kakobuy');
    assert.equal(parent.primaryUrl, raw.links.find(link => link.platform === 'Kakobuy').url);
    assert.equal(parent.originalPrimaryUrl, raw.primaryUrl); assert.equal(parent.sourceUrl, raw.sourceUrl);
    const url = new URL(parent.primaryUrl);
    assert.equal(url.host, 'kakobuy.com'); assert.equal(url.searchParams.get('url'), raw.sourceUrl); assert.equal(url.searchParams.get('affcode'), 'vxxss');
    assert.equal(new URL(url.searchParams.get('url')).searchParams.get('itemID'), parent.weidianId);
    assert.ok(!Object.hasOwn(parent, 'links'));
    assert.deepEqual(parent.sourceCategory, raw.category);
    assert.deepEqual(parent.referencePriceUsd, raw.referencePriceUsd); assert.deepEqual(parent.weidianPriceCny, raw.weidianPriceCny);
  }
});

test('all 6798 styles retain exact original names, sizes, price, image and gallery', () => {
  const originals = new Map(original.cards.map(card => [card.cardId, card]));
  const parents = new Map(dataset.products.map(parent => [parent.productId, parent]));
  for (const card of dataset.cards) {
    const raw = originals.get(card.sourceCardId), parent = parents.get(card.productId);
    for (const key of ['title', 'styleNo', 'styleName', 'sizes', 'price', 'image', 'gallery', 'stock', 'brand']) assert.deepEqual(card[key], raw[key]);
    assert.match(card.cardId, new RegExp(`^${parent.productId}__style_[a-f0-9]{20}$`));
    assert.equal(card.targetUrl, parent.primaryUrl); assert.equal(card.qc, null);
  }
  for (const parent of dataset.products) assert.equal(dataset.cards.filter(c => c.productId === parent.productId).length, parent.styleCount);
});

test('seed ledger covers two parents per group and every source parent exactly once', () => {
  const state = initial();
  assert.deepEqual(JSON.parse(stateBytes), state);
  assert.equal(state.revision, 0); assert.equal(state.mode, 'preview');
  assert.deepEqual(state.approvals, { publication: false, imageRights: false });
  assert.deepEqual(state.published, []); assert.deepEqual(state.events, []);
  assert.equal(state.seedProductIds.length, 24); assert.equal(state.pendingProductIds.length, 243);
  assert.equal(new Set([...state.seedProductIds, ...state.pendingProductIds]).size, 267);
  for (const group of Object.keys(categoryParents)) {
    const ids = dataset.products.filter(p => p.category.l2 === group).map(p => p.productId);
    assert.deepEqual(state.seedProductIds.filter(id => ids.includes(id)), ids.slice(0, 2));
  }
  const groups = [...new Set(dataset.products.map(p => p.category.l2))];
  assert.deepEqual(state.pendingProductIds.slice(0, 12), groups.map(group => dataset.products.filter(p => p.category.l2 === group)[2].productId));
});

test('limited fixture groups seed at most two with stable round-robin remaining queue', () => {
  const fixture = { products: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, i) => ({ productId: id, category: { l2: i < 4 ? 'tees' : i < 6 ? 'bags' : 'basics' } })), cards: [] };
  const state = createInitialState(fixture);
  assert.deepEqual(state.seedProductIds, ['a', 'b', 'e', 'f', 'g']); assert.deepEqual(state.pendingProductIds, ['c', 'd']);
});

test('canonical preview has 24 parents, all 556 sibling styles, null dates and no public history', () => {
  const expected = applyQcReferences(buildSnapshot(dataset, initial()), qcSource);
  assert.deepEqual(snapshot, expected); assert.equal(snapshot.products.length, 24); assert.equal(snapshot.cards.length, 556);
  assert.equal(snapshot.release.pendingCount, 243); assert.equal(snapshot.release.latestPublishedAt, null); assert.deepEqual(snapshot.release.events, []);
  assert.ok(snapshot.products.every(p => p.firstPublishedAt === null && p.updatedAt === null));
  for (const parent of snapshot.products) assert.deepEqual(snapshot.cards.filter(c => c.productId === parent.productId), dataset.cards.filter(c => c.productId === parent.productId).map(visibleCard));
  assert.equal(availableCategories(snapshot).length, 12); assert.ok(availableBrands(snapshot).length > 5);
});

test('future IDs, detail/buy URLs, all-source QC paths and unsafe metadata never enter snapshot or manifest', () => {
  const altered = copy(dataset); altered.meta.issues = initial().pendingProductIds; altered.meta.future = dataset.cards;
  assertNoFuture(snapshot, initial()); assertNoFuture(buildSnapshot(altered, initial()), initial());
  assert.ok(!snapshotBytes.includes('qc-source.json')); assert.ok(!snapshotBytes.includes('catalogue-source.json')); assert.ok(!snapshotBytes.includes('/home/ubuntu/'));
  for (const forbidden of ['originalPrimaryUrl', 'legacyProductId', 'sourceCardId', 'oopbuy.com']) assert.ok(!snapshotBytes.includes(forbidden), forbidden);
  const visibleQcImages = new Set(snapshot.products.flatMap(parent => parent.qc.images));
  for (const record of qcSource.records.filter(record => initial().pendingProductIds.includes(record.productId))) {
    for (const image of record.images) if (!visibleQcImages.has(image)) assert.ok(!snapshotBytes.includes(image), image);
  }
  const manifest = JSON.parse(manifestBytes);
  assert.equal(manifest.routes.length, 33); assert.equal(manifest.routes.filter(r => r.path.startsWith('/items/')).length, 24);
  assert.deepEqual(manifest.routes.slice(0, 9).map(r => r.path), ['/', '/spreadsheet-guide', '/qc-photo-guide', '/arrival-checks', '/guide', '/about', '/privacy-policy', '/catalogue', '/new-arrivals']);
  assertNoFuture(manifest, initial());
});

test('QC workbook has 249 exact joins, 18 missing parents, honest audit labels and original references', () => {
  assert.equal(qcSource.records.length, 249); assert.equal(qcSource.counts.missingParents, 18); assert.equal(qcSource.counts.originalReferences, 752);
  assert.deepEqual(qcSource.counts.auditCounts, { 'not-checked': 219, MISMATCH: 7, MATCH: 16, DEAD: 2, LIKELY: 5 });
  for (const record of qcSource.records) {
    const parent = dataset.products.find(p => p.productId === record.productId);
    assert.equal(record.weidianId, parent.weidianId); assert.equal(record.sourceUrl, parent.sourceUrl); assert.equal(record.originalPrimaryUrl, parent.originalPrimaryUrl);
    assert.ok(Number.isSafeInteger(record.sourceRow)); assert.ok(record.images.every(isSafeQcImage));
  }
});

test('MISMATCH/DEAD hide galleries and every flagged URL globally, including shared references', () => {
  const flagged = qcSource.records.filter(r => ['MISMATCH', 'DEAD'].includes(r.sourceAudit));
  for (const record of flagged) for (const image of record.images) assert.ok(!snapshotBytes.includes(image), image);
  for (const parent of snapshot.products) {
    assert.equal(parent.qc.scope, 'parent');
    if (parent.qc.status.startsWith('withheld')) { assert.deepEqual(parent.qc.images, []); assert.deepEqual(qcImages(parent.qc), []); assert.match(qcSummary(parent.qc), /withheld/); }
  }
  assert.deepEqual(countBy(snapshot.products, p => p.qc.status), { supplied: 19, missing: 3, 'withheld-mismatch': 1, 'withheld-dead': 1 });
});

test('QC projection never name-matches, never changes styles/prices/destinations and rejects wrong original identity', () => {
  const projected = applyQcReferences(buildSnapshot(dataset, initial()), { records: [] });
  assert.ok(projected.products.every(p => p.qc.status === 'missing'));
  assert.deepEqual(projected.cards, snapshot.cards);
  const source = copy(qcSource), parent = snapshot.products.find(p => p.qc.status === 'supplied');
  source.records.find(r => r.productId === parent.productId).originalPrimaryUrl += '&changed=yes';
  assert.throws(() => applyQcReferences(buildSnapshot(dataset, initial()), source), /exactly match/);
  for (const parent of snapshot.products) { const raw = dataset.products.find(p => p.productId === parent.productId); assert.equal(parent.primaryUrl, raw.primaryUrl); }
});

test('QC labels do not claim verification, style/batch specificity or future-order evidence', () => {
  assert.match(qcSummary({ status: 'missing', images: [] }), /No usable QC/);
  for (const audit of ['not-checked', 'MATCH', 'LIKELY']) {
    const qc = { status: 'supplied', sourceAudit: audit, images: [qcSource.records[0].images[0]] };
    assert.match(qcSummary(qc), /supplied parent-level/); assert.match(qcSummary(qc), /Not verification/);
  }
  assert.deepEqual(qcImages({ status: 'supplied', sourceAudit: 'MISMATCH', images: qcSource.records[0].images }), []);
});

for (const image of ['http://pub-6f79687d857b4bdabb0365db0b4dcddf.r2.dev/qc_image/a.jpg', 'https://evil.example/qc_image/a.jpg', `https://${'pub-6f79687d857b4bdabb0365db0b4dcddf.r2.dev'}:443/qc_image/a.jpg`, `https://pub-6f79687d857b4bdabb0365db0b4dcddf.r2.dev/qc_image/../a.jpg`, `https://pub-6f79687d857b4bdabb0365db0b4dcddf.r2.dev/qc_image/a/../b.jpg`, `https://pub-6f79687d857b4bdabb0365db0b4dcddf.r2.dev/qc_image/a%0a.jpg`, `https://pub-6f79687d857b4bdabb0365db0b4dcddf.r2.dev/qc_image/a.jpg?url=https%3A%2F%2Fevil.example`, `https://pub-6f79687d857b4bdabb0365db0b4dcddf.r2.dev/qc_image/a%.jpg`]) {
  test(`unsafe QC image rejected: ${image}`, () => { assert.equal(isSafeQcImage(image), false); assert.deepEqual(qcImages({ status: 'supplied', images: [image] }), []); });
}

test('filterCards returns every match, combines keyword/category/brand/budget and sorts without mutation', () => {
  const before = JSON.stringify(snapshot);
  assert.equal(filterCards(snapshot, {}).length, 556);
  for (const category of CATEGORY_DEFINITIONS) assert.deepEqual(filterCards(snapshot, { category: category.id }), snapshot.cards.filter(c => c.category.l2 === category.id));
  const selected = snapshot.cards[0];
  const result = filterCards(snapshot, { q: selected.brand, category: selected.category.l2, brand: selected.brand, budget: 'under-20', sort: 'price-asc' });
  assert.ok(result.every(c => c.brand === selected.brand && c.category.l2 === selected.category.l2 && priceFrom(c) < 20));
  assert.deepEqual(filterCards(snapshot, { q: 'no-such-exact-style-xyz' }), []);
  for (const sort of ['price-asc', 'price-desc']) {
    const values = filterCards(snapshot, { sort }).map(priceFrom).filter(v => v !== null);
    assert.ok(values.every((v, i) => i === 0 || (sort === 'price-asc' ? v >= values[i - 1] : v <= values[i - 1])));
  }
  assert.equal(JSON.stringify(snapshot), before);
});

test('budget boundaries are precise approximate item references, with no caller pagination', () => {
  const fixture = { cards: [9.99, 10, 19.99, 20, 29.99, 30, 50, 50.01, null].map((value, i) => ({ cardId: String(i), price: { usdApprox: { from: value } } })) };
  assert.equal(filterCards(fixture, { budget: 'under-10' }).length, 1); assert.equal(filterCards(fixture, { budget: 'under-20' }).length, 3);
  assert.equal(filterCards(fixture, { budget: '20-30' }).length, 2); assert.equal(filterCards(fixture, { budget: '30-50' }).length, 2);
  assert.equal(filterCards(fixture, { page: 2 }).length, 9); assert.equal(BUDGET_DEFINITIONS.length, 4);
});

test('productFor accepts numeric Weidian or normalized parent ID, never an unreleased parent', () => {
  const parent = snapshot.products[0]; assert.equal(productFor(snapshot, parent.weidianId), parent); assert.equal(productFor(snapshot, parent.productId), parent);
  assert.equal(productFor(snapshot, Number(parent.weidianId)), parent); assert.equal(productFor(snapshot, initial().pendingProductIds[0]), null);
});

test('detail URL preserves parent-specific stable style and safe catalogue query return', () => {
  const parent = snapshot.products[0], card = snapshot.cards.find(c => c.productId === parent.productId);
  const from = '/catalogue?q=LV&category=knitwear&budget=under-20&brand=LV&sort=price-asc&page=2';
  const url = new URL(detailUrl(parent, card.cardId, from), 'https://local.invalid');
  assert.equal(url.pathname, `/items/${parent.weidianId}`); assert.equal(url.searchParams.get('style'), card.cardId); assert.equal(url.searchParams.get('from'), from);
  assert.equal(detailUrl(parent.weidianId), `/items/${parent.weidianId}`);
  assert.equal(detailUrl('evil/path'), '/catalogue');
  assert.equal(new URL(detailUrl(parent, 'bad-style', 'https://evil.example'), 'https://local.invalid').searchParams.get('from'), '/catalogue');
  assert.ok(!detailUrl(parent, snapshot.cards.find(c => c.productId !== parent.productId).cardId).includes('style='));
});

test('known homepage anchors, guides and whitelisted query restoration stay internal', () => {
  for (const value of ['/', '/#product-finds', '/#latest-files', '/#categories', '/#budget', '/#qc-workflow', '/#buying-guides', '/#qc-checklist', '/catalogue', '/new-arrivals', '/spreadsheet-guide', '/qc-photo-guide', '/arrival-checks', '/guide']) assert.equal(safeReturn(value), value);
  for (const value of ['/#products', '/#latest', '/#finder']) assert.equal(safeReturn(value), '/catalogue');
  assert.equal(safeReturn('/catalogue?page=2&q=white+shirt&category=tees'), '/catalogue?q=white+shirt&category=tees&page=2');
});
for (const value of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '/items/7874002343', '/unknown', '/catalogue?from=https%3A%2F%2Fevil.example', '/catalogue?next=%2Fitems%2F123', '/catalogue?q=a&q=b', '/catalogue?category=unknown', '/catalogue?budget=free', '/catalogue?page=0', '/catalogue?page=-1', '/catalogue#evil', '/#unknown', '/guide?from=https://evil.example', '/%2f%2fevil.example', '/catalogue?q=%0a', '/catalogue/../guide', undefined]) {
  test(`unsafe/unknown return rejected: ${String(value)}`, () => assert.equal(safeReturn(value), '/catalogue'));
}

test('frozen inputs remain unchanged and outputs have no shared mutable references', () => {
  const source = freeze(copy(dataset)), state = freeze(initial());
  const output = applyQcReferences(buildSnapshot(source, state), freeze(copy(qcSource)));
  output.cards[0].price.usdApprox.from = -1; output.products[0].category.l2 = 'changed';
  assert.notEqual(source.cards[0].price.usdApprox.from, -1); assert.notEqual(source.products[0].category.l2, 'changed');
  assert.equal(filterCards(freeze(copy(snapshot)), { sort: 'price-asc' }).length, 556);
});

for (const [name, mutate, reason] of [
  ['preview', s => { s.mode = 'preview'; }, 'preview-mode'], ['pause', s => { s.paused = true; }, 'paused'],
  ['publication', s => { s.approvals.publication = false; }, 'publication-not-approved'], ['image rights', s => { s.approvals.imageRights = false; }, 'image-rights-not-approved'],
  ['missing approval', s => { delete s.approvals; }, 'publication-not-approved'], ['truthy approval', s => { s.approvals.publication = 'true'; }, 'publication-not-approved'],
]) test(`${name} blocks release without changing state`, () => { const state = active(); mutate(state); const before = copy(state); const candidate = prepareBatch(dataset, state, { now: FIRST }); assert.equal(candidate.changed, false); assert.equal(candidate.reason, reason); assert.deepEqual(candidate.nextState, before); assert.equal(validateCandidate(state, candidate), true); });

test('two later Shanghai days add two parents each, all siblings, no future IDs and no canonical writes', () => {
  let state = commit(active(), FIRST);
  assert.equal(state.published.length, 24);
  for (const now of [SECOND, THIRD]) {
    const pending = state.pendingProductIds.slice(0, 2), previousStyles = buildSnapshot(dataset, state).cards.length;
    state = commit(state, now);
    assert.deepEqual(state.events.at(-1).productIds, pending);
    const projected = applyQcReferences(buildSnapshot(dataset, state), qcSource);
    const additionalStyles = dataset.cards.filter(c => pending.includes(c.productId)).length;
    assert.equal(projected.cards.length, previousStyles + additionalStyles);
    for (const id of pending) assert.deepEqual(projected.cards.filter(c => c.productId === id), dataset.cards.filter(c => c.productId === id).map(visibleCard));
    assertNoFuture(projected, state);
  }
  assert.equal(state.published.length, 28); assert.equal(state.revision, 3); assert.equal(state.pendingProductIds.length, 239);
  assert.equal(JSON.parse(stateBytes).revision, 0);
});

test('Shanghai same-day idempotency, exact midnight boundary and no catch-up flood', () => {
  const state = commit(active(), FIRST);
  for (const now of [FIRST, '2026-12-01T15:59:59.999Z']) { const candidate = prepareBatch(dataset, state, { now }); assert.equal(candidate.reason, 'already-published-today'); assert.deepEqual(candidate.nextState, state); }
  assert.equal(localDay('2026-12-01T15:59:59.999Z'), '2026-12-01'); assert.equal(localDay('2026-12-01T16:00:00.000Z'), '2026-12-02');
  assert.equal(prepareBatch(dataset, state, { now: '2026-12-01T16:00:00.000Z' }).productIds.length, 2);
  assert.equal(prepareBatch(dataset, state, { now: '2027-06-01T00:00:00Z' }).productIds.length, 2);
  const paused = { ...state, paused: true }; assert.deepEqual(prepareBatch(dataset, paused, { now: SECOND }).nextState, paused);
});

test('complete isolated queue exhaustion preserves all 267 parents and 6798 styles', () => {
  let state = commit(active(), FIRST), day = 1;
  const sizes = [];
  while (state.pendingProductIds.length) { const now = new Date(Date.parse(FIRST) + day++ * 86400000).toISOString(); const candidate = prepareBatch(dataset, state, { now }); sizes.push(candidate.productIds.length); state = finalizeBatch(state, candidate, receipt(now)); }
  assert.equal(sizes.length, 122); assert.equal(sizes.at(-1), 1); assert.ok(sizes.every(size => size <= 2));
  const projected = buildSnapshot(dataset, state); assert.equal(projected.products.length, 267); assert.equal(projected.cards.length, 6798);
  assert.equal(prepareBatch(dataset, state, { now: '2028-01-01T00:00:00Z' }).reason, 'exhausted');
});

for (const value of [undefined, null, 123, '', 'tomorrow', '2026-12-01', '2026-12-01T00:00:00', '2026-02-30T00:00:00Z', '2026-12-01T24:00:00Z', '2026-12-01T00:60:00Z', '2026-12-01T00:00:00+24:00']) test(`invalid actual timestamp rejected: ${String(value)}`, () => assert.throws(() => prepareBatch(dataset, active(), { now: value }), /Invalid now/));

test('timestamps normalize offsets and valid leap days, but reject backdating', () => {
  assert.equal(normalizeTimestamp('2026-12-01T08:17:00+08:00'), FIRST); assert.equal(normalizeTimestamp(new Date(FIRST)), FIRST);
  assert.equal(normalizeTimestamp('2024-02-29T00:00:00Z'), '2024-02-29T00:00:00.000Z');
  assert.throws(() => prepareBatch(dataset, commit(active(), FIRST), { now: '2026-11-30T00:00:00Z' }), /cannot precede/);
});

for (const deploymentUrl of [undefined, '', 'http://catalogue.pages.dev', 'https://pages.dev', 'https://catalogue.pages.dev.evil.example', 'https://example.com', 'https://u:p@catalogue.pages.dev', 'https://catalogue.pages.dev:443/', 'https://catalogue.pages.dev:8443', ' https://catalogue.pages.dev/', 'not-a-url']) test(`invalid deployment receipt rejected: ${String(deploymentUrl)}`, () => { const state = active(), before = copy(state); assert.throws(() => finalizeBatch(state, prepareBatch(dataset, state, { now: FIRST }), { deployedAt: FIRST, deploymentUrl }), /deployment URL|Deployment URL/); assert.deepEqual(state, before); });

test('missing or earlier receipts and stale candidates never advance state', () => {
  const state = active(), candidate = prepareBatch(dataset, state, { now: FIRST });
  for (const deployedAt of [undefined, 'bad', '2026-12-01T00:16:59.999Z']) assert.throws(() => finalizeBatch(state, candidate, { ...receipt(FIRST), deployedAt }));
  assert.equal(state.revision, 0);
  const committed = finalizeBatch(state, candidate, receipt(FIRST)); assert.throws(() => finalizeBatch(committed, candidate, receipt(FIRST)), /baseRevision/);
});

for (const [name, mutate] of [
  ['batch IDs', c => { c.productIds[0] = c.nextState.pendingProductIds[0]; }], ['published ID', c => { c.nextState.published[0].productId = 'future'; }],
  ['missing parent', c => { c.nextState.published.pop(); }], ['queue', c => { c.nextState.pendingProductIds.reverse(); }], ['public date', c => { c.nextState.published[0].firstPublishedAt = SECOND; }],
  ['event', c => { c.nextState.events.push(copy(c.nextState.events[0])); }], ['revision', c => { c.nextState.revision = 99; }], ['gates', c => { c.nextState.approvals.imageRights = false; }],
  ['mode', c => { c.nextState.mode = 'preview'; }], ['pause', c => { c.nextState.paused = true; }], ['reason', c => { c.reason = 'invented'; }], ['preparation time', c => { c.preparedAt = SECOND; }], ['extra payload', c => { c.untrusted = true; }],
]) test(`candidate tamper rejected: ${name}`, () => { const state = active(), candidate = prepareBatch(dataset, state, { now: FIRST }); mutate(candidate); assert.throws(() => finalizeBatch(state, candidate, receipt(FIRST)), /Candidate|candidate/); assert.equal(state.revision, 0); });

test('gate changes invalidate candidates and preview no-op cannot be finalized', () => {
  const state = active(), candidate = prepareBatch(dataset, state, { now: FIRST });
  assert.throws(() => finalizeBatch({ ...state, paused: true }, candidate, receipt(FIRST)), /tampered or stale/);
  assert.throws(() => finalizeBatch(initial(), prepareBatch(dataset, initial(), { now: FIRST }), receipt(FIRST)), /unchanged/);
});

test('CLI initializes only absent state, returns truthful status and prepares a preview no-op', async () => temp(async directory => {
  const state = path.join(directory, 'state.json'), candidate = path.join(directory, 'candidate.json');
  let result = cli(['init', '--state', state]); assert.equal(result.status, 0, result.stderr);
  const before = await readFile(state, 'utf8'); result = cli(['init', '--state', state]); assert.equal(JSON.parse(result.stdout).reason, 'state-exists');
  result = cli(['status', '--state', state]); assert.equal(result.status, 0, result.stderr); assert.equal(JSON.parse(result.stdout).visibleStyleCount, 556);
  result = cli(['prepare', '--state', state, '--output', candidate, '--at', FIRST]); assert.equal(result.status, 0, result.stderr); assert.equal(JSON.parse(result.stdout).reason, 'preview-mode');
  assert.equal(await readFile(state, 'utf8'), before);
}));

test('CLI failed deployment keeps isolated ledger byte-identical; valid receipt commits once only', async () => temp(async directory => {
  const state = path.join(directory, 'state.json'), candidate = path.join(directory, 'candidate.json'); await save(state, active());
  const before = await readFile(state, 'utf8'); let result = cli(['prepare', '--state', state, '--output', candidate, '--at', FIRST]); assert.equal(result.status, 0, result.stderr);
  assert.equal(await readFile(state, 'utf8'), before); // Failed deployment makes no finalize call.
  result = cli(['finalize', '--state', state, '--candidate', candidate, '--deployment-url', 'https://wrong.example', '--at', FIRST]); assert.equal(result.status, 1); assert.equal(await readFile(state, 'utf8'), before);
  result = cli(['finalize', '--state', state, '--candidate', candidate, '--deployment-url', receipt(FIRST).deploymentUrl, '--at', FIRST]); assert.equal(result.status, 0, result.stderr);
  const committed = await readFile(state, 'utf8'); assert.equal(JSON.parse(committed).revision, 1);
  result = cli(['finalize', '--state', state, '--candidate', candidate, '--deployment-url', receipt(FIRST).deploymentUrl, '--at', FIRST]); assert.equal(result.status, 1); assert.equal(await readFile(state, 'utf8'), committed);
}));

test('render explicit candidate environment only into isolated snapshot and manifest, without finalizing', async () => temp(async directory => {
  const state = path.join(directory, 'state.json'), candidate = path.join(directory, 'candidate.json'), output = path.join(directory, 'snapshot.json'), manifest = path.join(directory, 'manifest.json');
  await save(state, active()); await save(candidate, prepareBatch(dataset, active(), { now: FIRST }));
  const env = { ...process.env, CATALOGUE_RELEASE_STATE: state, CATALOGUE_RELEASE_CANDIDATE: candidate, CATALOGUE_SNAPSHOT_OUTPUT: output, CATALOGUE_MANIFEST_OUTPUT: manifest };
  let result = spawnSync(process.execPath, ['scripts/render-catalogue.mjs'], { cwd: root, env, encoding: 'utf8' }); assert.equal(result.status, 0, result.stderr);
  const projected = JSON.parse(await readFile(output, 'utf8')); assert.equal(projected.products.length, 24); assert.equal(projected.release.mode, 'active'); assertNoFuture(projected, initial());
  assert.equal(JSON.parse(await readFile(manifest, 'utf8')).routes.length, 33); assert.equal(JSON.parse(await readFile(state, 'utf8')).revision, 0);
  result = cli(['render', '--state', state, '--candidate', candidate]); assert.equal(result.status, 1); assert.match(result.stderr, /canonical preview cannot be overwritten/);
  const tampered = JSON.parse(await readFile(candidate, 'utf8')); tampered.productIds.reverse(); await save(candidate, tampered);
  result = cli(['render', '--state', state, '--candidate', candidate, '--output', output]); assert.equal(result.status, 1); assert.match(result.stderr, /tampered or stale/);
}));

test('CLI blocks canonical finalization, protected outputs, malformed arguments, symlink and hardlink aliases', async () => temp(async directory => {
  const candidate = path.join(directory, 'candidate.json'), state = path.join(directory, 'state.json'); await save(state, active());
  for (const args of [[], ['unknown'], ['status', '--unknown', 'x'], ['status', '--state'], ['status', '--state', state, '--state', state], ['prepare', '--state', state], ['prepare', '--state', state, '--output', state, '--at', FIRST], ['prepare', '--state', state, '--output', sourceFile, '--at', FIRST], ['finalize', '--candidate', candidate, '--deployment-url', receipt(FIRST).deploymentUrl], ['init', '--state', '/home/ubuntu/oopshoes/nope.json']]) assert.equal(cli(args).status, 1, args.join(' '));
  const symbolic = path.join(directory, 'symbolic.json'), hard = path.join(directory, 'hard.json'); await symlink(sourceFile, symbolic); await link(originalFile, hard);
  for (const output of [symbolic, hard]) assert.equal(cli(['prepare', '--state', state, '--output', output, '--at', FIRST]).status, 1);
}));

test('importer is deterministic under reordered source arrays and rejects affiliate/ID/QC identity tampering', async () => temp(async directory => {
  const python = String.raw`
import importlib.util,json,pathlib,sys,openpyxl
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('import_catalogue',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
tmp=pathlib.Path(sys.argv[2]); raw=json.loads(m.SOURCE.read_text()); expected=m.normalize_catalogue(m.SOURCE)
raw['products'].reverse();raw['cards'].reverse();p=tmp/'reordered.json';p.write_text(json.dumps(raw));reordered=m.normalize_catalogue(p)
assert {x['cardId'] for x in expected['cards']}=={x['cardId'] for x in reordered['cards']}
assert {x['productId'] for x in expected['products']}=={x['productId'] for x in reordered['products']}
for mutate in ('affcode','nested','style-target'):
 data=json.loads(m.SOURCE.read_text()); link=next(x for x in data['products'][0]['links'] if x['platform']=='Kakobuy')
 if mutate=='affcode':link['url']=link['url'].replace('affcode=vxxss','affcode=other')
 elif mutate=='nested':link['url']=link['url'].replace(data['products'][0]['weidianId'],'1234567890')
 else:data['cards'][0]['targetUrl']+='&changed=true'
 p=tmp/(mutate+'.json');p.write_text(json.dumps(data))
 try:m.normalize_catalogue(p);raise AssertionError('accepted tamper')
 except ValueError:pass
p=tmp/'qc-fixture.xlsx';w=openpyxl.Workbook();ws=w.active;ws.title=m.SHEET;ws.append(list(m.COLUMNS))
parent=expected['products'][0];image='https://'+m.IMAGE_HOST+'/qc_image/reference.jpg'
row=['unrelated legacy name',parent['weidianId'],parent['sourceUrl'],parent['originalPrimaryUrl'],image,None,None,None,1,'MISMATCH'];ws.append(row);w.save(p)
q=m.import_qc(p,expected);assert len(q['records'])==1 and q['counts']['missingParents']==266;assert q['records'][0]['images']==[image]
ws.cell(2,4).value=parent['originalPrimaryUrl']+'&tampered=yes';w.save(p)
try:m.import_qc(p,expected);raise AssertionError('accepted inexact Oopbuy join')
except ValueError:pass
for image in ('http://'+m.IMAGE_HOST+'/qc_image/a.jpg','https://evil.example/qc_image/a.jpg','https://'+m.IMAGE_HOST+'/qc_image/../a.jpg','https://'+m.IMAGE_HOST+'/qc_image/a.jpg?url=https%3A%2F%2Fevil.example'):
 try:m.checked_image(image);raise AssertionError('accepted unsafe image')
 except ValueError:pass
print('Python importer reorder, exact-link, missing-row and QC-security fixtures passed')
`;
  let result = spawnSync('python3', ['-c', python, path.join(root, 'scripts/import_catalogue.py'), directory], { cwd: root, encoding: 'utf8' }); assert.equal(result.status, 0, result.stderr);
  result = spawnSync('python3', ['scripts/import_catalogue.py', '--output-dir', directory], { cwd: root, encoding: 'utf8' }); assert.equal(result.status, 0, result.stderr);
  assert.equal(await readFile(path.join(directory, 'catalogue-source.json'), 'utf8'), sourceBytes);
  assert.deepEqual(JSON.parse(await readFile(path.join(directory, 'qc-source.json'), 'utf8')), qcSource);
}));

test('all tests preserve immutable uploads, normalized source, canonical ledger, snapshot and manifest byte-for-byte', async () => {
  assert.equal(await readFile(originalFile, 'utf8'), originalBytes); assert.deepEqual(await readFile(workbookFile), workbookBytes);
  assert.equal(await readFile(sourceFile, 'utf8'), sourceBytes); assert.equal(await readFile(stateFile, 'utf8'), stateBytes);
  assert.equal(await readFile(snapshotFile, 'utf8'), snapshotBytes); assert.equal(await readFile(manifestFile, 'utf8'), manifestBytes);
});
