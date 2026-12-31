#!/usr/bin/env node
import { readFile, lstat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { fileIdentity, cataloguePaths, writeJsonDurable } from './catalogue-transaction.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const files = cataloguePaths(root);
const manifestFile = path.resolve(process.env.CATALOGUE_MANIFEST_OUTPUT || files.manifest);
const outputFile = path.resolve(process.env.CATALOGUE_ROUTES_OUTPUT || files.routes);
const isolated = manifestFile !== files.manifest || !!process.env.CATALOGUE_RELEASE_STATE || !!process.env.CATALOGUE_RELEASE_CANDIDATE || !!process.env.CATALOGUE_SNAPSHOT_OUTPUT;
if (isolated && (outputFile === files.routes || !outputFile.startsWith('/tmp/'))) throw new Error('Isolated route synchronization requires CATALOGUE_ROUTES_OUTPUT under /tmp; canonical routes cannot be overwritten');
if (!outputFile.endsWith('.json') || (outputFile !== files.routes && !outputFile.startsWith('/tmp/'))) throw new Error('Routes must be the declared public manifest or isolated /tmp JSON');
for (const [label, file] of [['manifest', manifestFile], ['routes', outputFile]]) {
  if (await fileIdentity(file) !== file) throw new Error(`${label} cannot use symlink or ancestor aliases`);
  const info = await lstat(file).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
  if (info && (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1)) throw new Error(`${label} cannot use symlink, hardlink or non-file`);
}
for (const input of [files.source, files.qc, files.state, files.pending, files.config, files.recovery, files.snapshot, manifestFile,
  process.env.CATALOGUE_RELEASE_STATE, process.env.CATALOGUE_RELEASE_CANDIDATE, process.env.CATALOGUE_SNAPSHOT_OUTPUT,
  '/home/ubuntu/upload/pasted_file_2tFX6O_style_cards.json', '/home/ubuntu/upload/pasted_file_20wQe2_qc_products.xlsx'].filter(Boolean)) {
  if (await fileIdentity(outputFile) === await fileIdentity(path.resolve(input))) throw new Error('Routes would overwrite a protected input');
}
const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
if (!Array.isArray(manifest.routes) || manifest.routes.some(route => typeof route.path !== 'string' || !/^\/(?!\/)[a-z0-9/-]*$/.test(route.path) || typeof route.title !== 'string') || new Set(manifest.routes.map(route => route.path)).size !== manifest.routes.length) throw new Error('Invalid visible-route manifest');
await writeJsonDurable(outputFile, manifest);
console.log(`Synced ${manifest.routes.length} visible KakoBuy routes: ${outputFile}`);
