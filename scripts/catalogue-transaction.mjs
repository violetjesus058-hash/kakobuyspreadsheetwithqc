#!/usr/bin/env node
import { readFile, mkdir, rename, unlink, realpath, lstat, open } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { execFileSync } from 'node:child_process';
import { buildSnapshot, prepareBatch, validateCandidate, finalizeBatch, normalizeTimestamp } from '../.vitepress/theme/release-logic.mjs';
import { applyQcReferences } from '../.vitepress/theme/catalogue-logic.mjs';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const PROJECT = 'kakobuyspreadsheetwithqc';
export const AUTOMATION_CONFIG = Object.freeze({ version: 1, enabled: true, siteId: PROJECT, project: PROJECT, timezone: 'Asia/Shanghai', dailyLimit: 2 });
const equal = isDeepStrictEqual;
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
const optionalJson = async file => { try { return await readJson(file); } catch (error) { if (error.code !== 'ENOENT') throw error; return null; } };

export function cataloguePaths(root = ROOT) {
  const data = path.join(root, '.vitepress/theme/data');
  return {
    root, data, source: path.join(data, 'catalogue-source.json'), qc: path.join(data, 'qc-source.json'),
    state: path.join(data, 'catalogue-release-state.json'), pending: path.join(data, 'catalogue-pending-release.json'),
    config: path.join(data, 'catalogue-automation.json'), recovery: path.join(data, 'catalogue-finalization-recovery.json'),
    snapshot: path.join(data, 'catalogue-snapshot.json'), manifest: path.join(data, 'catalogue-route-manifest.json'),
    routes: path.join(root, 'public/manus-routes.json'),
  };
}

/** Resolve absent leaves through the nearest existing ancestor (including symlinks). */
export async function fileIdentity(file) {
  try { return await realpath(file); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const parent = path.dirname(file);
    if (parent === file) throw error;
    return path.join(await fileIdentity(parent), path.basename(file));
  }
}

/** Canonical or /tmp fixture only; reject leaf/ancestor symlinks and all hardlinks. */
export async function guardCatalogueFiles(paths) {
  const root = path.resolve(paths.root);
  assert(root === path.resolve(ROOT) || root.startsWith('/tmp/'), 'Transaction fixtures must be isolated under /tmp');
  assert(await fileIdentity(root) === root, 'Transaction root cannot alias another directory');
  for (const [key, file] of Object.entries(paths)) {
    if (['root', 'data'].includes(key)) continue;
    assert(file.endsWith('.json') && await fileIdentity(file) === file, `Unsafe ${key} path identity or symlink`);
    const info = await lstat(file).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
    assert(!info || (info.isFile() && !info.isSymbolicLink() && info.nlink === 1), `Unsafe ${key}: symlink, hardlink or non-file`);
  }
}

/** Atomic, flushed replacement; the pending is removed only after all writes succeed. */
export async function writeJsonDurable(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp-${process.pid}-${randomUUID()}`;
  let handle;
  try {
    handle = await open(temporary, 'wx', 0o644);
    await handle.writeFile(JSON.stringify(value, null, 2) + '\n');
    await handle.sync();
    await handle.close(); handle = null;
    await rename(temporary, file);
    const directory = await open(path.dirname(file), 'r');
    try { await directory.sync(); } finally { await directory.close(); }
  } finally {
    if (handle) await handle.close();
    await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}
async function removeDurable(file) {
  await unlink(file).catch(error => { if (error.code !== 'ENOENT') throw error; });
  const directory = await open(path.dirname(file), 'r');
  try { await directory.sync(); } finally { await directory.close(); }
}

export function validateAutomationConfig(config) {
  assert(config && typeof config.enabled === 'boolean' && equal(config, { ...AUTOMATION_CONFIG, enabled: config.enabled }), 'Invalid exact catalogue automation config');
  return config;
}
function activeGateReason(state, config) {
  if (!config.enabled) return 'automation-disabled';
  if (state.mode !== 'active') return 'preview-mode';
  if (state.paused) return 'paused';
  if (state.approvals?.publication !== true) return 'publication-not-approved';
  if (state.approvals?.imageRights !== true) return 'image-rights-not-approved';
  return null;
}
function requireActive(state, config) {
  const reason = activeGateReason(state, config);
  assert(!reason, `Production transaction blocked: ${reason}`);
}
export function requireCanonicalPreview(state) {
  assert(state.mode === 'preview' && state.revision === 0 && state.approvals?.publication === false && state.approvals?.imageRights === false && state.published.length === 0 && state.events.length === 0, 'Canonical ledger must remain an unapproved revision-0 preview or explicitly approved active production');
}

/** The parent verifies Cloudflare app/check/SHA; this boundary validates its receipt shape. */
export function validateProductionReceipt(receipt) {
  const basicKeys = ['sha', 'project', 'completedAt', 'deploymentUrl'];
  const fullKeys = [...basicKeys, 'version', 'repository', 'accountId', 'checkRunId', 'deploymentId', 'detailsUrl'];
  assert(receipt && (equal(Object.keys(receipt).sort(), basicKeys.sort()) || equal(Object.keys(receipt).sort(), fullKeys.sort())), 'Receipt requires the exact basic or verified Cloudflare receipt schema');
  assert(typeof receipt.sha === 'string' && /^[0-9a-f]{40}$/.test(receipt.sha), 'Receipt sha must be an exact 40-character lowercase source SHA');
  assert(receipt.project === PROJECT, 'Receipt project does not match the exact production project');
  const completedAt = normalizeTimestamp(receipt.completedAt, 'receipt completedAt');
  assert(typeof receipt.deploymentUrl === 'string' && new RegExp(`^https://[0-9a-f]{8}\\.${PROJECT}\\.pages\\.dev/?$`).test(receipt.deploymentUrl), 'Receipt deployment URL must be the exact immutable production project HTTPS URL');
  const url = new URL(receipt.deploymentUrl);
  assert(!url.username && !url.password && !url.port && !url.search && !url.hash && url.pathname === '/', 'Invalid immutable deployment URL');
  if (Object.hasOwn(receipt, 'version')) {
    assert(receipt.version === 1 && receipt.repository === 'violetjesus058-hash/kakobuyspreadsheetwithqc' && receipt.accountId === '7e0202fd21814b148c7e7c575b3f2c11', 'Receipt version, repository or Cloudflare account mismatch');
    assert(Number.isSafeInteger(receipt.checkRunId) && receipt.checkRunId > 0, 'Invalid receipt checkRunId');
    assert(typeof receipt.deploymentId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(receipt.deploymentId), 'Invalid receipt deployment UUID');
    assert(url.hostname === `${receipt.deploymentId.slice(0, 8)}.${PROJECT}.pages.dev`, 'Receipt deployment UUID does not match immutable host');
    assert(typeof receipt.detailsUrl === 'string' && !/[\s\x00-\x1f\x7f\\]/.test(receipt.detailsUrl), 'Invalid receipt details URL');
    const details = new URL(receipt.detailsUrl);
    assert(details.origin === 'https://dash.cloudflare.com' && !details.username && !details.password && !details.port && !details.hash && details.searchParams.getAll('to').length === 1 && details.searchParams.get('to') === `/${receipt.accountId}/pages/view/${PROJECT}/${receipt.deploymentId}`, 'Receipt details URL has the wrong project/account/deployment UUID');
  }
  return { ...receipt, completedAt, deploymentUrl: url.href };
}

/** Keep pure finalizeBatch's simulation contract; production dates are actual completion. */
export function finalizeProduction(dataset, state, candidate, rawReceipt) {
  const receipt = validateProductionReceipt(rawReceipt);
  validateCandidate(state, candidate);
  const finalized = finalizeBatch(state, candidate, { deployedAt: receipt.completedAt, deploymentUrl: receipt.deploymentUrl });
  const ids = new Set(candidate.productIds);
  for (const record of finalized.published) if (ids.has(record.productId)) record.firstPublishedAt = record.updatedAt = receipt.completedAt;
  Object.assign(finalized.events.at(-1), { publishedAt: receipt.completedAt, sourceSha: receipt.sha, deploymentProject: receipt.project, candidateSha256: digest(candidate), deploymentReceipt: receipt });
  buildSnapshot(dataset, finalized); // Rechecks real-day uniqueness, queue, chronology and <=2 later parents.
  return finalized;
}

function candidateBase(candidate) {
  assert(candidate?.changed === true && candidate.nextState, 'Recovery requires a changed exact candidate');
  const base = structuredClone(candidate.nextState);
  base.revision = candidate.baseRevision;
  const event = base.events.pop();
  assert(event && equal(event.productIds, candidate.productIds), 'Recovery candidate event mismatch');
  base.published.splice(base.published.length - candidate.productIds.length);
  if (event.type !== 'initial') base.pendingProductIds.unshift(...candidate.productIds);
  validateCandidate(base, candidate);
  return base;
}
function validateRecovery(dataset, state, pending, recovery) {
  assert(recovery && equal(Object.keys(recovery).sort(), ['version', 'candidate', 'receipt'].sort()) && recovery.version === 1, 'Invalid finalization recovery journal');
  const candidate = recovery.candidate;
  assert(!pending || equal(pending, candidate), 'Pending differs from recovery exact candidate');
  const base = candidateBase(candidate);
  buildSnapshot(dataset, base);
  const finalState = finalizeProduction(dataset, base, candidate, recovery.receipt);
  assert(equal(state, base) || equal(state, finalState), 'Stale or tampered recovery ledger/candidate');
  return { base, finalState, candidate, receipt: validateProductionReceipt(recovery.receipt), persisted: equal(state, finalState) };
}

/** Used by ordinary Git pnpm build; never consumes the canonical queue. */
export async function canonicalRenderState(dataset, state, { root = ROOT } = {}) {
  const paths = cataloguePaths(root);
  await guardCatalogueFiles(paths);
  buildSnapshot(dataset, state);
  const pending = await optionalJson(paths.pending), recovery = await optionalJson(paths.recovery);
  if (state.mode === 'preview') {
    requireCanonicalPreview(state);
    assert(!pending && !recovery, 'Preview cannot render a canonical production pending candidate');
    return state;
  }
  assert(dataset.meta?.siteId === PROJECT && state.seedProductIds.length === 24, 'Canonical production requires the exact site and initial 24-parent seed batch');
  const config = validateAutomationConfig(await optionalJson(paths.config));
  assert(state.approvals?.publication === true && state.approvals?.imageRights === true, 'Canonical active rendering requires explicit approval gates');
  if (!pending && !recovery) return state; // A paused/disabled published site still builds safely.
  requireActive(state, config);
  if (recovery) {
    const recovered = validateRecovery(dataset, state, pending, recovery);
    return recovered.persisted ? state : recovered.candidate.nextState;
  }
  validateCandidate(state, pending);
  assert(pending.changed, 'Canonical pending must contain a changed exact candidate');
  buildSnapshot(dataset, pending.nextState);
  return pending.nextState;
}

export function routeManifest(snapshot) {
  const staticRoutes = [
    ['/', 'Kakobuy Spreadsheet With QC'], ['/spreadsheet-guide', 'Spreadsheet guide'],
    ['/qc-photo-guide', 'Read QC photos'], ['/arrival-checks', 'Size & defect checks'],
    ['/guide', 'First-order guide'], ['/about', 'About & contact'], ['/privacy-policy', 'Privacy policy'],
    ['/catalogue', 'Product catalogue'], ['/new-arrivals', 'Catalogue updates'],
  ];
  return { routes: [...staticRoutes.map(([path, title]) => ({ path, title })), ...snapshot.products.map(product => {
    assert(typeof product.weidianId === 'string' && /^[1-9][0-9]*$/.test(product.weidianId), 'Unsafe visible product route identity');
    return { path: `/items/${product.weidianId}`, title: product.name };
  })] };
}
async function renderVisible(paths, dataset, state, afterWrite) {
  const snapshot = applyQcReferences(buildSnapshot(dataset, state), await readJson(paths.qc));
  const manifest = routeManifest(snapshot);
  for (const [key, value] of [['snapshot', snapshot], ['manifest', manifest], ['routes', manifest]]) {
    await guardCatalogueFiles(paths);
    await writeJsonDurable(paths[key], value);
    await afterWrite(key);
  }
}
const result = (changed, reason, candidate, revision) => ({ changed, reason, productIds: candidate?.productIds ?? [], baseRevision: candidate?.baseRevision ?? revision });

/** root/now/sourceSha/afterWrite are test seams; the CLI always verifies Git HEAD. */
export async function runTransaction(command, { root = ROOT, now = new Date(), receiptPath, sourceSha, committedCandidate, afterWrite = async () => {} } = {}) {
  assert(['stage', 'finalize'].includes(command), 'Expected stage or finalize');
  const paths = cataloguePaths(path.resolve(root));
  await guardCatalogueFiles(paths);
  const dataset = await readJson(paths.source), state = await readJson(paths.state);
  buildSnapshot(dataset, state);
  assert(dataset.meta?.siteId === PROJECT && state.seedProductIds.length === 24, 'Production transaction requires the exact site and initial 24-parent seed batch');
  const config = validateAutomationConfig(await optionalJson(paths.config));
  let pending = await optionalJson(paths.pending);
  const recovery = await optionalJson(paths.recovery);
  if (command === 'stage') {
    const gateReason = activeGateReason(state, config);
    if (gateReason) {
      assert(!pending && !recovery, `Production pending retained; staging blocked: ${gateReason}`);
      return result(false, gateReason, null, state.revision);
    }
    if (recovery) throw new Error('Finalization recovery exists; run finalize --receipt PATH with the original verified receipt');
    if (pending) {
      validateCandidate(state, pending);
      assert(pending.changed, 'Canonical pending must contain a changed exact candidate');
    } else {
      pending = prepareBatch(dataset, state, { now });
      if (!pending.changed) return result(false, pending.reason, null, state.revision);
      // Validate all projections before persisting the exact unmodified candidate.
      routeManifest(applyQcReferences(buildSnapshot(dataset, pending.nextState), await readJson(paths.qc)));
      await writeJsonDurable(paths.pending, pending);
      await afterWrite('pending');
    }
    await renderVisible(paths, dataset, pending.nextState, afterWrite);
    return result(true, (await readJson(paths.pending)).reason, pending, state.revision);
  }
  requireActive(state, config);
  assert(receiptPath, 'finalize requires --receipt PATH');
  const receiptFile = path.resolve(receiptPath);
  assert(receiptFile.endsWith('.json') && await fileIdentity(receiptFile) === receiptFile, 'Receipt must be a non-aliased JSON file');
  const receiptInfo = await lstat(receiptFile);
  assert(receiptInfo.isFile() && !receiptInfo.isSymbolicLink() && receiptInfo.nlink === 1, 'Receipt cannot be a symlink, hardlink or non-file');
  assert(!Object.values(paths).includes(receiptFile), 'Receipt cannot alias catalogue state or outputs');
  const receipt = validateProductionReceipt(await readJson(receiptFile));
  const expectedSha = sourceSha ?? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: paths.root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  assert(receipt.sha === expectedSha, 'Receipt sha does not match the exact current source SHA');
  if (committedCandidate !== undefined) {
    const exact = pending ?? recovery?.candidate;
    assert(exact ? equal(committedCandidate, exact) : state.events.at(-1)?.candidateSha256 === digest(committedCandidate), 'Pending candidate does not match the exact deployed Git source candidate');
  }
  let finalized, persisted = false;
  if (recovery) {
    const recovered = validateRecovery(dataset, state, pending, recovery);
    assert(equal(receipt, recovered.receipt), 'Receipt differs from retained successful recovery receipt');
    ({ finalState: finalized, persisted, candidate: pending } = recovered);
  } else if (pending) {
    finalized = finalizeProduction(dataset, state, pending, receipt);
    // Persist confirmation before any ledger mutation; keep this on all partial failures.
    await writeJsonDurable(paths.recovery, { version: 1, candidate: pending, receipt });
    await afterWrite('recovery');
  } else {
    const event = state.events.at(-1);
    assert(event && event.sourceSha === receipt.sha && event.deploymentProject === receipt.project && event.deployedAt === receipt.completedAt && event.deploymentUrl === receipt.deploymentUrl && equal(event.deploymentReceipt, receipt), 'No pending candidate or matching finalized receipt');
    await renderVisible(paths, dataset, state, afterWrite);
    return result(false, 'already-finalized', null, state.revision);
  }
  if (!persisted) {
    await guardCatalogueFiles(paths);
    await writeJsonDurable(paths.state, finalized);
    await afterWrite('state');
  }
  await renderVisible(paths, dataset, finalized, afterWrite);
  // Verify durable ledger and exact public projections before removing recovery inputs.
  assert(equal(await readJson(paths.state), finalized), 'Finalized ledger persistence mismatch');
  const expected = applyQcReferences(buildSnapshot(dataset, finalized), await readJson(paths.qc));
  assert(equal(await readJson(paths.snapshot), expected) && equal(await readJson(paths.manifest), routeManifest(expected)) && equal(await readJson(paths.routes), routeManifest(expected)), 'Finalized snapshot/route persistence mismatch');
  await removeDurable(paths.pending);
  await afterWrite('pending-removed');
  await removeDurable(paths.recovery);
  return result(true, persisted ? 'finalized-recovery' : 'finalized', pending, state.revision);
}

const help = `Usage: node scripts/catalogue-transaction.mjs stage\n       node scripts/catalogue-transaction.mjs finalize --receipt PATH\n\nUses canonical build-only catalogue-automation.json and exact\ncatalogue-pending-release.json. stage never advances the ledger. finalize\nrequires a parent-verified Cloudflare receipt matching git rev-parse HEAD\nand the exact pending candidate committed in that source SHA.\nSuccess prints exactly {changed,reason,productIds,baseRevision}. Errors print\n{error} on stderr and exit 1. No remote APIs, deployment or Git writes.\n`;
async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) { process.stdout.write(help); return; }
  assert(!['CATALOGUE_RELEASE_STATE', 'CATALOGUE_RELEASE_CANDIDATE', 'CATALOGUE_SNAPSHOT_OUTPUT', 'CATALOGUE_MANIFEST_OUTPUT', 'CATALOGUE_ROUTES_OUTPUT'].some(key => process.env[key]), 'Production transaction cannot use isolated catalogue environment overrides');
  const [command] = args;
  assert(command === 'stage' && args.length === 1 || command === 'finalize' && args.length === 3 && args[1] === '--receipt' && args[2] && !args[2].startsWith('--'), 'Expected stage or finalize --receipt PATH (use --help)');
  const options = { receiptPath: args[2] };
  if (command === 'finalize') {
    options.sourceSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    execFileSync('git', ['diff', '--quiet', 'HEAD', '--', '.vitepress/theme/data/catalogue-source.json', '.vitepress/theme/data/qc-source.json', '.vitepress/theme/data/catalogue-automation.json'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    options.committedCandidate = JSON.parse(execFileSync('git', ['show', 'HEAD:.vitepress/theme/data/catalogue-pending-release.json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  }
  console.log(JSON.stringify(await runTransaction(command, options)));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(JSON.stringify({ error: error.message })); process.exitCode = 1; });
