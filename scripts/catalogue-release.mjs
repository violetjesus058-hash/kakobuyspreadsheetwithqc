#!/usr/bin/env node
import { readFile, writeFile, rename, unlink, mkdir, realpath, lstat, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInitialState, buildSnapshot, prepareBatch, finalizeBatch, normalizeTimestamp, validateCandidate } from '../.vitepress/theme/release-logic.mjs';
import { applyQcReferences } from '../.vitepress/theme/catalogue-logic.mjs';
import { canonicalRenderState, fileIdentity } from './catalogue-transaction.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dataDirectory = path.join(root, '.vitepress/theme/data');
const sourcePath = path.join(dataDirectory, 'catalogue-source.json');
const qcSourcePath = path.join(dataDirectory, 'qc-source.json');
const defaultState = path.join(dataDirectory, 'catalogue-release-state.json');
const defaultSnapshot = path.join(dataDirectory, 'catalogue-snapshot.json');
const manifestPath = path.join(dataDirectory, 'catalogue-route-manifest.json');
const originals = ['/home/ubuntu/upload/pasted_file_2tFX6O_style_cards.json', '/home/ubuntu/upload/pasted_file_20wQe2_qc_products.xlsx'];
const help = `Usage: node scripts/catalogue-release.mjs <command> [options]
  init      [--state PATH]                   Initialize absent preview ledger
  status    [--state PATH]                   Read counts and approval gates
  prepare   [--state PATH] --output PATH [--at ISO]
  render    [--state PATH] [--candidate PATH] [--output PATH]
  finalize  --state /tmp/PATH --candidate PATH --deployment-url HTTPS_URL [--at ISO]

Canonical preview or explicitly activated production may be rendered.
Canonical finalization requires catalogue-transaction.mjs finalize --receipt.
Alternative states/candidates/outputs must be isolated JSON files under /tmp.
CATALOGUE_RELEASE_STATE, CATALOGUE_RELEASE_CANDIDATE and
CATALOGUE_SNAPSHOT_OUTPUT may provide explicit isolated CI inputs/outputs.
Preparing never advances the ledger. Finalization records a caller-supplied
successful *.pages.dev receipt only; it does not deploy or verify remote success.
Production rendering preserves the validated exact canonical pending batch.
`;
const allowed = { init: ['state'], status: ['state'], prepare: ['state', 'output', 'at'], render: ['state', 'candidate', 'output'], finalize: ['state', 'candidate', 'deployment-url', 'at'] };
function parseArgs(argv) {
  if (argv.length === 1 && ['--help', '-h'].includes(argv[0])) return { command: 'help', options: {} };
  const [command, ...rest] = argv;
  if (!Object.hasOwn(allowed, command ?? '')) throw new Error('Expected init, status, prepare, render or finalize (use --help)');
  const options = {};
  for (let index = 0; index < rest.length; index += 2) {
    const flag = rest[index];
    if (!flag.startsWith('--') || !allowed[command].includes(flag.slice(2))) throw new Error(`Unknown option for ${command}: ${flag}`);
    const key = flag.slice(2), value = rest[index + 1];
    if (Object.hasOwn(options, key)) throw new Error(`Duplicate option: ${flag}`);
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}`);
    options[key] = value;
  }
  return { command, options };
}
const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
const identity = fileIdentity;
const inTmp = file => file.startsWith('/tmp/') && file !== '/tmp/';
async function guardOutput(file, protectedPaths = [], canonical = null) {
  const target = await identity(file);
  if (!file.endsWith('.json')) throw new Error('Output must be JSON');
  if (canonical ? target !== await identity(canonical) && !inTmp(target) : !inTmp(target)) throw new Error('Output must be the declared canonical file or an isolated /tmp JSON file');
  const link = await lstat(file).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
  if (link?.isSymbolicLink() || (link && (!link.isFile() || link.nlink !== 1))) throw new Error('Output cannot be a symlink, hardlink or non-file');
  for (const input of [...originals, sourcePath, qcSourcePath, manifestPath, ...['catalogue-pending-release.json', 'catalogue-automation.json', 'catalogue-finalization-recovery.json'].map(name => path.join(dataDirectory, name)), ...protectedPaths]) {
    if (target === await identity(input)) throw new Error(`Refusing protected output: ${input}`);
    if (link) {
      const other = await stat(input).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
      if (other && link.dev === other.dev && link.ino === other.ino) throw new Error('Output hardlinks protected input');
    }
  }
}
async function writeJson(file, value, exclusive = false) {
  await mkdir(path.dirname(file), { recursive: true });
  const content = JSON.stringify(value, null, 2) + '\n';
  if (exclusive) return writeFile(file, content, { flag: 'wx' });
  const temporary = `${file}.tmp-${process.pid}`;
  try { await writeFile(temporary, content, { flag: 'wx' }); await rename(temporary, file); }
  finally { await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
}
async function main() {
  const { command, options } = parseArgs(process.argv.slice(2));
  if (command === 'help') { process.stdout.write(help); return; }
  const statePath = path.resolve(options.state || process.env.CATALOGUE_RELEASE_STATE || defaultState);
  await guardOutput(statePath, [defaultSnapshot], defaultState);
  const canonicalState = await identity(statePath) === await identity(defaultState);
  const dataset = await readJson(sourcePath);
  if (command === 'init') {
    try { await writeJson(statePath, createInitialState(dataset), true); console.log(JSON.stringify({ changed: true, reason: 'initialized-preview', state: statePath })); }
    catch (error) { if (error.code !== 'EEXIST') throw error; const existing = await readJson(statePath); buildSnapshot(dataset, existing); if (canonicalState) await canonicalRenderState(dataset, existing); console.log(JSON.stringify({ changed: false, reason: 'state-exists', state: statePath })); }
    return;
  }
  const state = await readJson(statePath);
  const snapshot = buildSnapshot(dataset, state);
  const canonicalProjection = canonicalState ? await canonicalRenderState(dataset, state) : null;
  if (command === 'status') {
    const withQc = applyQcReferences(snapshot, await readJson(qcSourcePath));
    const qcCounts = {};
    for (const parent of withQc.products) qcCounts[parent.qc.status] = (qcCounts[parent.qc.status] ?? 0) + 1;
    console.log(JSON.stringify({ mode: state.mode, paused: state.paused, revision: state.revision, timezone: state.timezone, dailyLimit: state.dailyLimit, approvals: state.approvals,
      seedProductCount: state.seedProductIds.length, publishedProductCount: state.published.length, pendingProductCount: state.pendingProductIds.length,
      visibleParentCount: snapshot.products.length, visibleStyleCount: snapshot.cards.length, eventCount: state.events.length, latestPublishedAt: snapshot.release.latestPublishedAt, qcCounts }));
    return;
  }
  if (command === 'prepare') {
    if (!options.output) throw new Error('prepare requires --output PATH');
    const output = path.resolve(options.output);
    await guardOutput(output, [statePath, defaultState, defaultSnapshot]);
    const candidate = prepareBatch(dataset, state, { now: options.at ?? new Date() });
    await writeJson(output, candidate);
    console.log(JSON.stringify({ changed: candidate.changed, reason: candidate.reason, output, baseRevision: candidate.baseRevision, preparedAt: candidate.preparedAt, parentCount: candidate.productIds.length }));
    return;
  }
  const candidateFile = options.candidate || process.env.CATALOGUE_RELEASE_CANDIDATE;
  const candidatePath = candidateFile ? path.resolve(candidateFile) : null;
  if (candidatePath && !inTmp(await identity(candidatePath))) throw new Error('Candidate must be an isolated /tmp input');
  if (command === 'render') {
    const output = path.resolve(options.output || process.env.CATALOGUE_SNAPSHOT_OUTPUT || defaultSnapshot);
    const outputIdentity = await identity(output);
    if ((candidatePath || !canonicalState) && (!inTmp(outputIdentity) || outputIdentity === await identity(defaultSnapshot))) throw new Error('Isolated state/candidate rendering requires explicit /tmp output; canonical preview cannot be overwritten');
    await guardOutput(output, [statePath, defaultState, ...(candidatePath ? [candidatePath] : [])], defaultSnapshot);
    let renderState = canonicalProjection ?? state;
    if (candidatePath) { const candidate = await readJson(candidatePath); validateCandidate(state, candidate); renderState = candidate.nextState; }
    const rendered = applyQcReferences(buildSnapshot(dataset, renderState), await readJson(qcSourcePath));
    await writeJson(output, rendered);
    console.log(JSON.stringify({ changed: true, reason: 'snapshot-rendered', output, mode: rendered.release.mode, parentCount: rendered.products.length, styleCount: rendered.cards.length }));
    return;
  }
  if (canonicalState) throw new Error('Canonical state cannot be finalized here; use catalogue-transaction.mjs finalize --receipt PATH or an isolated /tmp simulation ledger');
  if (!candidatePath) throw new Error('finalize requires --candidate PATH or CATALOGUE_RELEASE_CANDIDATE');
  if (!options['deployment-url']) throw new Error('finalize requires --deployment-url HTTPS_URL');
  await guardOutput(statePath, [candidatePath, defaultState, defaultSnapshot]);
  const candidate = await readJson(candidatePath), current = await readJson(statePath);
  buildSnapshot(dataset, current);
  const finalized = finalizeBatch(current, candidate, { deployedAt: normalizeTimestamp(options.at ?? new Date(), 'deployedAt'), deploymentUrl: options['deployment-url'] });
  await writeJson(statePath, finalized);
  console.log(JSON.stringify({ changed: true, reason: 'finalized', state: statePath, revision: finalized.revision, parentCount: candidate.productIds.length, deploymentUrl: finalized.events.at(-1).deploymentUrl, deployedAt: finalized.events.at(-1).deployedAt }));
}
main().catch(error => { console.error(JSON.stringify({ error: error.message })); process.exitCode = 1; });
