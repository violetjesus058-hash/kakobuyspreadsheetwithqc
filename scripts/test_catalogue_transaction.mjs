import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, mkdtemp, rm, cp, symlink, link, unlink, access, chmod } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createInitialState, prepareBatch, buildSnapshot } from '../.vitepress/theme/release-logic.mjs';
import { AUTOMATION_CONFIG, cataloguePaths, runTransaction, canonicalRenderState, validateProductionReceipt, finalizeProduction, routeManifest } from './catalogue-transaction.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const FIRST = '2026-12-01T00:17:00.000Z', DONE = '2026-12-01T00:19:00.000Z', SECOND = '2026-12-02T00:17:00.000Z';
const SHA = 'a'.repeat(40);
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
const json = async file => JSON.parse(await readFile(file, 'utf8'));
const absent = async file => { try { await access(file); return false; } catch (error) { if (error.code !== 'ENOENT') throw error; return true; } };
const receipt = (completedAt = DONE, sha = SHA) => ({ sha, project: AUTOMATION_CONFIG.project, completedAt, deploymentUrl: `https://deadbeef.${AUTOMATION_CONFIG.project}.pages.dev/` });
const fullReceipt = () => {
  const deploymentId = 'deadbeef-1234-5678-9012-0123456789ab', accountId = '7e0202fd21814b148c7e7c575b3f2c11';
  return { ...receipt(), version: 1, repository: 'violetjesus058-hash/kakobuyspreadsheetwithqc', accountId, checkRunId: 123, deploymentId,
    detailsUrl: `https://dash.cloudflare.com/?to=${encodeURIComponent(`/${accountId}/pages/view/${AUTOMATION_CONFIG.project}/${deploymentId}`)}` };
};
function fixtureDataset() {
  const products = [], cards = [];
  for (let group = 0; group < 12; group++) for (let number = 0; number < 5; number++) {
    const weidianId = String(8000000000 + group * 100 + number), productId = `wd_${weidianId}`;
    products.push({ productId, weidianId, name: `Group ${group} parent ${number}`, category: { l2: `category-${group}` }, primaryUrl: `https://kakobuy.com/item?url=${weidianId}`, sourceUrl: `https://weidian.com/item.html?itemID=${weidianId}`, originalPrimaryUrl: `https://original.invalid/${weidianId}` });
    for (let sibling = 0; sibling < 3; sibling++) cards.push({ cardId: `${productId}__${sibling}`, sourceCardId: `source_${productId}__${sibling}`, productId, image: null, gallery: [], title: `Style ${sibling}` });
  }
  return { meta: { siteId: AUTOMATION_CONFIG.siteId, unsafeFuture: products.at(-1).productId }, siteConfig: {}, products, cards };
}
async function fixture(fn) {
  const root = await mkdtemp('/tmp/kako-transaction-');
  const files = cataloguePaths(root), dataset = fixtureDataset();
  const state = { ...createInitialState(dataset), mode: 'active', approvals: { publication: true, imageRights: true } };
  await mkdir(files.data, { recursive: true }); await mkdir(path.dirname(files.routes), { recursive: true });
  await save(files.source, dataset); await save(files.qc, { records: [] }); await save(files.state, state); await save(files.config, AUTOMATION_CONFIG);
  const receiptPath = path.join(root, 'receipt.json'); await save(receiptPath, receipt());
  const stage = (options = {}) => runTransaction('stage', { root, now: FIRST, ...options });
  const finalize = (options = {}) => runTransaction('finalize', { root, receiptPath, sourceSha: SHA, ...options });
  try { return await fn({ root, files, dataset, state, receiptPath, stage, finalize }); }
  finally { await rm(root, { recursive: true, force: true }); }
}
function noFuture(snapshot, dataset, state, candidate) {
  const text = JSON.stringify(snapshot), visible = new Set([...state.published.map(p => p.productId), ...candidate.productIds]);
  for (const parent of dataset.products.filter(p => !visible.has(p.productId))) {
    for (const value of [parent.productId, parent.weidianId, parent.primaryUrl]) assert.ok(!text.includes(value), `future leak: ${value}`);
  }
  assert.ok(!text.includes('unsafeFuture')); assert.ok(!text.includes('sourceCardId'));
}

async function copyGenerators(root) {
  await mkdir(path.join(root, 'scripts'), { recursive: true });
  await mkdir(path.join(root, '.vitepress/theme'), { recursive: true });
  for (const name of ['catalogue-transaction.mjs', 'catalogue-release.mjs', 'render-catalogue.mjs', 'sync-preview-manifest.mjs', 'cache_listing_images.py']) await cp(path.join(ROOT, 'scripts', name), path.join(root, 'scripts', name));
  for (const name of ['release-logic.mjs', 'catalogue-logic.mjs']) await cp(path.join(ROOT, '.vitepress/theme', name), path.join(root, '.vitepress/theme', name));
}
function cli(root, script, args = [], overrides = {}) {
  const env = { ...process.env, CATALOGUE_RELEASE_STATE: '', CATALOGUE_RELEASE_CANDIDATE: '', CATALOGUE_SNAPSHOT_OUTPUT: '', CATALOGUE_MANIFEST_OUTPUT: '', CATALOGUE_ROUTES_OUTPUT: '', ...overrides };
  return spawnSync(process.execPath, [path.join(root, 'scripts', script), ...args], { cwd: root, env, encoding: 'utf8' });
}

// No uploads, original workbook, network, credentials, Git commits or canonical writes are needed.
test('stage persists the exact initial24 candidate and all sibling styles without ledger/queue advancement', async () => fixture(async ({ files, dataset, state, stage }) => {
  const before = await readFile(files.state, 'utf8'); const report = await stage();
  assert.deepEqual(report, { changed: true, reason: 'initial-seed-batch', productIds: state.seedProductIds, baseRevision: 0 });
  assert.equal(report.productIds.length, 24);
  const pending = await json(files.pending); assert.deepEqual(pending, prepareBatch(dataset, state, { now: FIRST }));
  assert.equal(await readFile(files.state, 'utf8'), before); assert.equal((await json(files.state)).pendingProductIds.length, 36);
  const snapshot = await json(files.snapshot); assert.equal(snapshot.products.length, 24); assert.equal(snapshot.cards.length, 72);
  noFuture(snapshot, dataset, state, pending); assert.deepEqual(await json(files.routes), routeManifest(snapshot)); assert.deepEqual(await json(files.manifest), await json(files.routes));
}));

test('stage resumes the same candidate across days, never prepares a different batch', async () => fixture(async ({ files, stage }) => {
  await stage(); const pending = await readFile(files.pending, 'utf8'), state = await readFile(files.state, 'utf8');
  const report = await stage({ now: '2027-06-01T00:17:00.000Z' });
  assert.equal(report.changed, true); assert.equal(report.baseRevision, 0); assert.equal(await readFile(files.pending, 'utf8'), pending); assert.equal(await readFile(files.state, 'utf8'), state);
}));

test('valid finalize uses actual completion for all new dates, retains exact receipt metadata and deletes pending only after routes', async () => fixture(async ({ files, receiptPath, stage, finalize }) => {
  await stage(); await save(receiptPath, fullReceipt()); const beforeRoutes = await json(files.routes);
  const report = await finalize(); assert.equal(report.reason, 'finalized'); assert.equal(report.productIds.length, 24); assert.equal(report.baseRevision, 0);
  const state = await json(files.state); assert.equal(state.revision, 1); assert.equal(state.pendingProductIds.length, 36); assert.equal(state.published.length, 24);
  for (const record of state.published) assert.equal(record.firstPublishedAt, DONE), assert.equal(record.updatedAt, DONE);
  const event = state.events.at(-1); assert.equal(event.publishedAt, DONE); assert.equal(event.deployedAt, DONE); assert.equal(event.sourceSha, SHA); assert.deepEqual(event.deploymentReceipt, fullReceipt());
  assert.equal(await absent(files.pending), true); assert.equal(await absent(files.recovery), true); assert.deepEqual(await json(files.routes), beforeRoutes);
  const snapshot = await json(files.snapshot); assert.equal(snapshot.release.latestPublishedAt, DONE); assert.equal(snapshot.products[0].firstPublishedAt, DONE);
  assert.ok(!JSON.stringify(snapshot).includes('checkRunId'));
}));

test('failed/no receipt never advances the ledger or consumes pending', async () => fixture(async ({ files, receiptPath, stage, finalize }) => {
  await stage(); const before = await readFile(files.state, 'utf8'), pending = await readFile(files.pending, 'utf8');
  await assert.rejects(finalize({ receiptPath: undefined }), /requires --receipt/);
  await unlink(receiptPath); await assert.rejects(finalize(), /ENOENT/);
  await save(receiptPath, { ...receipt(), deploymentUrl: 'https://failure.invalid/' }); await assert.rejects(finalize(), /deployment URL/);
  assert.equal(await readFile(files.state, 'utf8'), before); assert.equal(await readFile(files.pending, 'utf8'), pending); assert.equal(await absent(files.recovery), true);
}));

test('actual completion day prevents a second batch that day; later release adds exactly2 and all siblings', async () => fixture(async ({ files, receiptPath, stage, finalize }) => {
  await stage(); await save(receiptPath, receipt('2026-12-02T00:19:00.000Z')); await finalize();
  const report = await stage({ now: '2026-12-02T01:00:00.000Z' }); assert.deepEqual(report, { changed: false, reason: 'already-published-today', productIds: [], baseRevision: 1 }); assert.equal(await absent(files.pending), true);
  const later = await stage({ now: '2026-12-20T00:17:00.000Z' }); assert.equal(later.productIds.length, 2); assert.equal((await json(files.state)).published.length, 24);
  await save(receiptPath, receipt('2026-12-20T00:19:00.000Z')); await finalize();
  assert.equal((await json(files.state)).published.length, 26); assert.equal((await json(files.snapshot)).cards.length, 78); assert.equal((await json(files.state)).pendingProductIds.length, 34);
}));

for (const [name, mutate] of [
  ['IDs', c => c.productIds.reverse()], ['revision', c => c.baseRevision++], ['queue', c => c.nextState.pendingProductIds.reverse()],
  ['dates', c => c.nextState.published[0].firstPublishedAt = DONE], ['extra metadata', c => c.untrusted = true],
]) test(`stale/tampered pending ${name} is rejected by stage, render and finalize without writes`, async () => fixture(async ({ root, files, dataset, stage, finalize }) => {
  await stage(); const candidate = await json(files.pending); mutate(candidate); await save(files.pending, candidate);
  const before = await readFile(files.state, 'utf8');
  await assert.rejects(stage(), /Candidate|candidate/); await assert.rejects(canonicalRenderState(dataset, await json(files.state), { root }), /Candidate|candidate/); await assert.rejects(finalize(), /Candidate|candidate/);
  assert.equal(await readFile(files.state, 'utf8'), before); assert.equal(await absent(files.recovery), true);
}));

test('stale valid candidate cannot be replayed against a newer ledger without its matching recovery receipt', async () => fixture(async ({ files, stage, finalize }) => {
  await stage(); const candidate = await json(files.pending); await finalize(); await save(files.pending, candidate);
  const before = await readFile(files.state, 'utf8'); await assert.rejects(stage({ now: SECOND }), /baseRevision/); await assert.rejects(finalize(), /baseRevision/); assert.equal(await readFile(files.state, 'utf8'), before);
}));

for (const [name, mutate] of [
  ['project', r => r.project = 'oopbuyspreadsheet-shoes'], ['host', r => r.deploymentUrl = 'https://deadbeef.other.pages.dev/'],
  ['project alias', r => r.deploymentUrl = `https://${AUTOMATION_CONFIG.project}.pages.dev/`],
  ['evil suffix', r => r.deploymentUrl = `https://deadbeef.${AUTOMATION_CONFIG.project}.pages.dev.evil.example/`],
  ['port', r => r.deploymentUrl = `https://deadbeef.${AUTOMATION_CONFIG.project}.pages.dev:443/`],
  ['credentials', r => r.deploymentUrl = `https://a:b@deadbeef.${AUTOMATION_CONFIG.project}.pages.dev/`],
  ['path', r => r.deploymentUrl += 'wrong'], ['SHA', r => r.sha = 'b'.repeat(40)], ['missing SHA', r => delete r.sha],
  ['earlier completion', r => r.completedAt = '2026-12-01T00:16:00.000Z'], ['extra field', r => r.success = true],
]) test(`wrong receipt ${name} cannot advance state`, async () => fixture(async ({ files, receiptPath, stage, finalize }) => {
  await stage(); const before = await readFile(files.state, 'utf8'); const value = receipt(); mutate(value); await save(receiptPath, value);
  await assert.rejects(finalize()); assert.equal(await readFile(files.state, 'utf8'), before); assert.equal(await absent(files.recovery), true);
}));

for (const [name, mutate] of [
  ['repository', r => r.repository = 'someone/else'], ['account', r => r.accountId = 'a'.repeat(32)], ['check', r => r.checkRunId = 0],
  ['UUID/host', r => r.deploymentId = r.deploymentId.replace('deadbeef', 'aaaaaaaa')], ['details project', r => r.detailsUrl = r.detailsUrl.replace('kakobuyspreadsheetwithqc', 'other')],
  ['details authority', r => r.detailsUrl = r.detailsUrl.replace('dash.cloudflare.com', 'evil.example')],
]) test(`full Cloudflare receipt ${name} is rejected`, () => { const value = fullReceipt(); mutate(value); assert.throws(() => validateProductionReceipt(value)); });

test('config must exactly bind version/site/project/timezone/dailyLimit and approval gates remain explicit', async () => fixture(async ({ root, files, dataset, state, stage }) => {
  for (const value of [{ ...AUTOMATION_CONFIG, dailyLimit: 3 }, { ...AUTOMATION_CONFIG, project: 'other' }, { ...AUTOMATION_CONFIG, extra: true }, { ...AUTOMATION_CONFIG, enabled: 'true' }]) {
    await save(files.config, value); await assert.rejects(stage(), /automation config/); assert.equal(await absent(files.pending), true);
  }
  await save(files.config, { ...AUTOMATION_CONFIG, enabled: false }); assert.equal((await stage()).reason, 'automation-disabled');
  await save(files.config, AUTOMATION_CONFIG);
  for (const [value, reason] of [[{ ...state, paused: true }, 'paused'], [{ ...state, mode: 'preview', approvals: { publication: false, imageRights: false } }, 'preview-mode'], [{ ...state, approvals: { publication: true, imageRights: false } }, 'image-rights-not-approved']]) {
    await save(files.state, value); assert.equal((await stage()).reason, reason); assert.equal(await absent(files.pending), true);
  }
  await save(files.state, state); await stage(); await save(files.config, { ...AUTOMATION_CONFIG, enabled: false });
  await assert.rejects(stage(), /pending retained/); await assert.rejects(canonicalRenderState(dataset, state, { root }), /automation-disabled/);
}));

test('paused active site without pending still renders its already published products', async () => fixture(async ({ root, files, dataset, stage, finalize }) => {
  await stage(); await finalize(); const state = { ...await json(files.state), paused: true }; await save(files.state, state); await save(files.config, { ...AUTOMATION_CONFIG, enabled: false });
  assert.deepEqual(await canonicalRenderState(dataset, state, { root }), state); assert.equal(buildSnapshot(dataset, state).products.length, 24);
}));

for (const point of ['pending', 'snapshot', 'manifest', 'routes']) test(`interrupted stage after ${point} retains exact pending and unadvanced ledger, and resumes`, async () => fixture(async ({ files, stage }) => {
  const before = await readFile(files.state, 'utf8'); await assert.rejects(stage({ afterWrite: async key => { if (key === point) throw new Error('fixture interruption'); } }), /fixture interruption/);
  const pending = await readFile(files.pending, 'utf8'); assert.equal(await readFile(files.state, 'utf8'), before);
  await stage({ now: SECOND }); assert.equal(await readFile(files.pending, 'utf8'), pending); assert.equal(await readFile(files.state, 'utf8'), before);
}));

for (const point of ['recovery', 'state', 'snapshot', 'manifest', 'routes', 'pending-removed']) test(`finalize interruption after ${point} keeps confirmation and recovers idempotently`, async () => fixture(async ({ root, files, dataset, stage, finalize }) => {
  await stage(); const prepared = await json(files.pending);
  await assert.rejects(finalize({ afterWrite: async key => { if (key === point) throw new Error('fixture interruption'); } }), /fixture interruption/);
  assert.equal(await absent(files.recovery), false); assert.deepEqual((await json(files.recovery)).candidate, prepared); assert.deepEqual((await json(files.recovery)).receipt, receipt());
  const state = await json(files.state); assert.equal(state.revision, point === 'recovery' ? 0 : 1); assert.equal(state.pendingProductIds.length, 36);
  const projection = await canonicalRenderState(dataset, state, { root }); assert.equal(buildSnapshot(dataset, projection).products.length, 24);
  await assert.rejects(stage({ now: SECOND }), /Finalization recovery/);
  await finalize(); assert.equal((await json(files.state)).revision, 1); assert.equal((await json(files.state)).published.length, 24);
  assert.equal(await absent(files.pending), true); assert.equal(await absent(files.recovery), true);
  const unchanged = await finalize(); assert.equal(unchanged.changed, false); assert.equal(unchanged.reason, 'already-finalized'); assert.equal((await json(files.state)).revision, 1);
}));

test('a retained success receipt cannot be swapped during recovery', async () => fixture(async ({ files, receiptPath, stage, finalize }) => {
  await stage(); await assert.rejects(finalize({ afterWrite: async key => { if (key === 'recovery') throw new Error('stop'); } }), /stop/);
  await save(receiptPath, receipt('2026-12-01T00:20:00.000Z')); await assert.rejects(finalize(), /differs from retained/); assert.equal((await json(files.state)).revision, 0); assert.equal(await absent(files.pending), false);
}));

test('normal Git build generators preserve exact pending snapshot/routes and never advance state', async () => fixture(async ({ root, files, stage }) => {
  await copyGenerators(root); await stage(); const snapshot = await readFile(files.snapshot, 'utf8'), routes = await readFile(files.routes, 'utf8'), state = await readFile(files.state, 'utf8');
  for (const script of ['render-catalogue.mjs', 'sync-preview-manifest.mjs']) {
    const result = cli(root, script); assert.equal(result.status, 0, result.stderr);
  }
  assert.equal(await readFile(files.snapshot, 'utf8'), snapshot); assert.equal(await readFile(files.routes, 'utf8'), routes); assert.equal(await readFile(files.state, 'utf8'), state);
  const result = cli(root, 'catalogue-release.mjs', ['finalize', '--candidate', files.pending, '--deployment-url', receipt().deploymentUrl]); assert.equal(result.status, 1); assert.match(result.stderr, /Canonical state cannot be finalized/);
}));

test('production CLI stage emits only its four-field JSON schema, and rejects isolated environment overrides', async () => fixture(async ({ root, files }) => {
  await copyGenerators(root); const result = cli(root, 'catalogue-transaction.mjs', ['stage']); assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout); assert.deepEqual(Object.keys(report), ['changed', 'reason', 'productIds', 'baseRevision']); assert.equal(report.productIds.length, 24);
  for (const name of ['CATALOGUE_RELEASE_STATE', 'CATALOGUE_RELEASE_CANDIDATE', 'CATALOGUE_SNAPSHOT_OUTPUT', 'CATALOGUE_MANIFEST_OUTPUT', 'CATALOGUE_ROUTES_OUTPUT']) {
    const blocked = cli(root, 'catalogue-transaction.mjs', ['stage'], { [name]: files.state }); assert.equal(blocked.status, 1); assert.match(blocked.stderr, /isolated catalogue environment/);
  }
}));

test('production CLI enforces actual git HEAD and the exact committed candidate (read-only Git stub, no commits)', async () => fixture(async ({ root, files, receiptPath }) => {
  await copyGenerators(root); let result = cli(root, 'catalogue-transaction.mjs', ['stage']); assert.equal(result.status, 0, result.stderr);
  const candidate = await json(files.pending); const committed = path.join(root, 'committed.json'); await save(committed, candidate);
  await save(receiptPath, receipt(candidate.preparedAt));
  const bin = path.join(root, 'bin'); await mkdir(bin); const git = path.join(bin, 'git');
  await writeFile(git, `#!/bin/sh\nif [ "$1" = "rev-parse" ]; then printf '%s\\n' '${SHA}'; elif [ "$1" = "show" ]; then cat '${committed}'; elif [ "$1" = "diff" ]; then exit 0; else exit 1; fi\n`); await chmod(git, 0o755);
  const env = { PATH: `${bin}:${process.env.PATH}` };
  await save(receiptPath, receipt(candidate.preparedAt, 'b'.repeat(40))); result = cli(root, 'catalogue-transaction.mjs', ['finalize', '--receipt', receiptPath], env); assert.equal(result.status, 1); assert.match(result.stderr, /exact current source SHA/); assert.equal((await json(files.state)).revision, 0);
  await save(receiptPath, receipt(candidate.preparedAt)); await save(committed, { ...candidate, preparedAt: FIRST });
  result = cli(root, 'catalogue-transaction.mjs', ['finalize', '--receipt', receiptPath], env); assert.equal(result.status, 1); assert.match(result.stderr, /deployed Git source candidate/);
  await save(committed, candidate); result = cli(root, 'catalogue-transaction.mjs', ['finalize', '--receipt', receiptPath], env); assert.equal(result.status, 0, result.stderr); assert.equal((await json(files.state)).revision, 1);
  result = cli(root, 'catalogue-transaction.mjs', ['finalize', '--receipt', receiptPath], env); assert.equal(result.status, 0, result.stderr); assert.equal(JSON.parse(result.stdout).reason, 'already-finalized'); assert.equal((await json(files.state)).revision, 1);
}));

test('isolated preview renders remain available, but cannot overwrite canonical snapshot, manifest or routes', async () => fixture(async ({ root, files, state, dataset }) => {
  await copyGenerators(root); const isolated = path.join(root, 'isolated'); await mkdir(isolated);
  const stateFile = path.join(isolated, 'state.json'), candidateFile = path.join(isolated, 'candidate.json'), snapshotFile = path.join(isolated, 'snapshot.json'), manifestFile = path.join(isolated, 'manifest.json'), routesFile = path.join(isolated, 'routes.json');
  await save(stateFile, state); await save(candidateFile, prepareBatch(dataset, state, { now: FIRST }));
  const env = { CATALOGUE_RELEASE_STATE: stateFile, CATALOGUE_RELEASE_CANDIDATE: candidateFile, CATALOGUE_SNAPSHOT_OUTPUT: snapshotFile, CATALOGUE_MANIFEST_OUTPUT: manifestFile, CATALOGUE_ROUTES_OUTPUT: routesFile };
  let result = cli(root, 'render-catalogue.mjs', [], env); assert.equal(result.status, 0, result.stderr); result = cli(root, 'sync-preview-manifest.mjs', [], env); assert.equal(result.status, 0, result.stderr); assert.equal((await json(routesFile)).routes.length, 33);
  for (const [script, override] of [['catalogue-release.mjs', { CATALOGUE_SNAPSHOT_OUTPUT: files.snapshot }], ['render-catalogue.mjs', { CATALOGUE_MANIFEST_OUTPUT: files.manifest }], ['sync-preview-manifest.mjs', { CATALOGUE_ROUTES_OUTPUT: files.routes }]]) {
    result = cli(root, script, script === 'catalogue-release.mjs' ? ['render'] : [], { ...env, ...override }); assert.equal(result.status, 1);
  }
}));

for (const alias of ['symlink', 'hardlink', 'ancestor']) test(`canonical ${alias} alias is rejected before any state mutation`, async () => fixture(async ({ root, files, stage }) => {
  const before = await readFile(files.state, 'utf8');
  if (alias === 'ancestor') {
    const actual = path.join(root, 'real-public'); await mkdir(actual); await rm(path.join(root, 'public'), { recursive: true }); await symlink(actual, path.join(root, 'public'));
  } else {
    const source = path.join(root, 'protected.json'); await writeFile(source, '{}\n'); await (alias === 'symlink' ? symlink(source, files.snapshot) : link(source, files.snapshot));
  }
  await assert.rejects(stage(), /Unsafe/); assert.equal(await readFile(files.state, 'utf8'), before); assert.equal(await absent(files.pending), true);
}));

test('receipt aliases are rejected, including hardlinks and symlinks', async () => fixture(async ({ root, files, receiptPath, stage, finalize }) => {
  await stage();
  for (const kind of ['symlink', 'hardlink']) {
    const alias = path.join(root, `${kind}.json`); await (kind === 'symlink' ? symlink(receiptPath, alias) : link(receiptPath, alias));
    await assert.rejects(finalize({ receiptPath: alias }), /Receipt/); await unlink(alias);
  }
  assert.equal((await json(files.state)).revision, 0);
}));

test('preview canonical build works without production config and rejects a production pending in preview', async () => fixture(async ({ root, files, dataset }) => {
  await copyGenerators(root); const state = createInitialState(dataset); await save(files.state, state); await unlink(files.config);
  assert.deepEqual(await canonicalRenderState(dataset, state, { root }), state);
  const result = cli(root, 'render-catalogue.mjs'); assert.equal(result.status, 0, result.stderr);
  await save(files.pending, prepareBatch(dataset, state, { now: FIRST })); await assert.rejects(canonicalRenderState(dataset, state, { root }), /Preview cannot render/);
}));

test('listing check-only fails clearly for missing visible originals, with no network or writes', async () => fixture(async ({ root, files }) => {
  await copyGenerators(root); await save(files.snapshot, { cards: [{ image: 'https://si.geilicdn.com/fixture-new.jpg', gallery: [] }], release: { mode: 'active' } });
  const result = spawnSync('python3', [path.join(root, 'scripts/cache_listing_images.py'), '--check-only'], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 1, result.stderr); const report = JSON.parse(result.stdout); assert.equal(report.unavailable, 1); assert.match(report.error, /do not commit or deploy/); assert.equal(await absent(path.join(files.data, 'listing-image-cache.json')), true);
}));

test('listing cache preserves old visible entries and files without network or pruning', async () => fixture(async ({ root, files }) => {
  await copyGenerators(root); const url = 'https://si.geilicdn.com/already-published.jpg', name = createHash('sha256').update(url).digest('hex').slice(0, 24) + '.webp';
  const dest = path.join(root, 'public/images/items/listing'); await mkdir(dest, { recursive: true });
  const generated = spawnSync('python3', ['-c', 'from PIL import Image; import sys; Image.new("RGB",(3,5)).save(sys.argv[1],format="WEBP")', path.join(dest, name)], { encoding: 'utf8' }); assert.equal(generated.status, 0, generated.stderr);
  const old = { path: '/images/items/listing/' + name, displayBytes: 50, sourceDimensions: [3, 5], kind: 'listing' };
  const index = path.join(files.data, 'listing-image-cache.json'); await save(index, { version: 1, images: { [url]: old } }); await save(files.snapshot, { cards: [{ image: url, gallery: [] }], release: { mode: 'active' } });
  const before = await readFile(path.join(dest, name)); const result = spawnSync('python3', [path.join(root, 'scripts/cache_listing_images.py')], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr); assert.deepEqual((await json(index)).images[url], old); assert.deepEqual(await readFile(path.join(dest, name)), before);
}));

test('production wrapper preserves pure simulated date contract and enforces chronology', () => {
  const dataset = fixtureDataset(), state = { ...createInitialState(dataset), mode: 'active', approvals: { publication: true, imageRights: true } }, candidate = prepareBatch(dataset, state, { now: FIRST });
  const before = structuredClone(candidate), finalized = finalizeProduction(dataset, state, candidate, receipt());
  assert.deepEqual(candidate, before); assert.equal(candidate.nextState.published[0].firstPublishedAt, FIRST); assert.equal(finalized.published[0].firstPublishedAt, DONE);
  assert.throws(() => finalizeProduction(dataset, state, candidate, receipt('2026-11-30T00:00:00.000Z')), /at or after/);
});

test('exhausted canonical queue is a clean no-op with no pending file or ledger advance', async () => fixture(async ({ files, dataset, state, stage }) => {
  let released = state;
  for (let day = 0; !released.published.length || released.pendingProductIds.length; day++) {
    const now = new Date(Date.parse(FIRST) + day * 86400000).toISOString();
    const candidate = prepareBatch(dataset, released, { now });
    released = finalizeProduction(dataset, released, candidate, receipt(new Date(Date.parse(now) + 120000).toISOString()));
  }
  await save(files.state, released); const before = await readFile(files.state, 'utf8');
  const report = await stage({ now: '2030-01-01T00:17:00.000Z' });
  assert.deepEqual(report, { changed: false, reason: 'exhausted', productIds: [], baseRevision: released.revision });
  assert.equal(released.published.length, dataset.products.length); assert.equal(await absent(files.pending), true); assert.equal(await readFile(files.state, 'utf8'), before);
}));

test('another source site cannot stage or render production even with matching gates', async () => fixture(async ({ root, files, dataset, state, stage }) => {
  const altered = { ...dataset, meta: { ...dataset.meta, siteId: 'another-site' } }; await save(files.source, altered);
  await assert.rejects(stage(), /exact site/); await assert.rejects(canonicalRenderState(altered, state, { root }), /exact site/);
  assert.equal(await absent(files.pending), true); assert.deepEqual(await json(files.state), state);
}));
