#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { readFile, writeFile, mkdir, rename, unlink, realpath, lstat, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { routeManifest, fileIdentity } from './catalogue-transaction.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const data = path.join(root, '.vitepress/theme/data');
const defaultSnapshot = path.join(data, 'catalogue-snapshot.json');
const defaultManifest = path.join(data, 'catalogue-route-manifest.json');
const snapshotFile = path.resolve(process.env.CATALOGUE_SNAPSHOT_OUTPUT || defaultSnapshot);
const manifestFile = path.resolve(process.env.CATALOGUE_MANIFEST_OUTPUT || defaultManifest);
const isolated = snapshotFile !== defaultSnapshot || !!process.env.CATALOGUE_RELEASE_STATE || !!process.env.CATALOGUE_RELEASE_CANDIDATE;
if (isolated && manifestFile === defaultManifest) throw new Error('Isolated CI rendering requires CATALOGUE_MANIFEST_OUTPUT under /tmp; canonical manifest cannot be overwritten');
const manifestIdentity = await fileIdentity(manifestFile);
if (isolated && (!manifestIdentity.startsWith('/tmp/') || manifestIdentity === defaultManifest)) throw new Error('Isolated manifest identity must stay under /tmp; canonical preview cannot be overwritten');
if (!manifestFile.endsWith('.json') || (manifestIdentity !== defaultManifest && !manifestIdentity.startsWith('/tmp/'))) throw new Error('Manifest must be the declared data manifest or isolated /tmp JSON');
const link = await lstat(manifestFile).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
if (link?.isSymbolicLink() || (link && (!link.isFile() || link.nlink !== 1))) throw new Error('Manifest cannot be a symlink, hardlink or non-file');
for (const input of [snapshotFile, path.join(data, 'catalogue-source.json'), path.join(data, 'qc-source.json'), path.join(data, 'catalogue-release-state.json'), process.env.CATALOGUE_RELEASE_STATE, process.env.CATALOGUE_RELEASE_CANDIDATE,
  ...['catalogue-pending-release.json', 'catalogue-automation.json', 'catalogue-finalization-recovery.json'].map(name => path.join(data, name)),
  '/home/ubuntu/upload/pasted_file_2tFX6O_style_cards.json', '/home/ubuntu/upload/pasted_file_20wQe2_qc_products.xlsx'].filter(Boolean)) {
  if (manifestIdentity === await realpath(input).catch(() => path.resolve(input))) throw new Error('Manifest would overwrite protected input');
  if (link) { const other = await stat(input).catch(() => null); if (other && link.dev === other.dev && link.ino === other.ino) throw new Error('Manifest hardlinks protected input'); }
}
const result = spawnSync(process.execPath, ['scripts/catalogue-release.mjs', 'render'], { cwd: root, env: process.env, stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status || 1);
const snapshot = JSON.parse(await readFile(snapshotFile, 'utf8'));
const manifest = routeManifest(snapshot);
await mkdir(path.dirname(manifestFile), { recursive: true });
const temporary = `${manifestFile}.tmp-${process.pid}`;
try { await writeFile(temporary, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' }); await rename(temporary, manifestFile); }
finally { await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
console.log(`KakoBuy ${snapshot.release.mode}: ${snapshot.products.length} parents, ${snapshot.cards.length} styles, ${manifest.routes.length} visible routes. No future records. Manifest: ${manifestFile}`);
