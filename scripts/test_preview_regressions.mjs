import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
const data=path.join(root,'.vitepress/theme/data');
const canonicalSnapshot=path.join(data,'catalogue-snapshot.json');
const canonicalManifest=path.join(data,'catalogue-route-manifest.json');

test('isolated snapshot render rejects directory alias to canonical output',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'kako-alias-test-'));
 const before=readFileSync(canonicalSnapshot);
 try {
  symlinkSync(data,path.join(dir,'alias'),'dir');
  const state=path.join(dir,'state.json');writeFileSync(state,readFileSync(path.join(data,'catalogue-release-state.json')));
  const result=spawnSync(process.execPath,['scripts/catalogue-release.mjs','render','--state',state,'--output',path.join(dir,'alias','catalogue-snapshot.json')],{cwd:root,encoding:'utf8'});
  assert.notEqual(result.status,0);assert.match(result.stderr,/canonical preview cannot be overwritten/);assert.deepEqual(readFileSync(canonicalSnapshot),before);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('isolated manifest render rejects directory alias to canonical output',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'kako-manifest-alias-'));
 const before=readFileSync(canonicalManifest);
 try {
  symlinkSync(data,path.join(dir,'alias'),'dir');
  const result=spawnSync(process.execPath,['scripts/render-catalogue.mjs'],{cwd:root,encoding:'utf8',env:{...process.env,CATALOGUE_RELEASE_STATE:path.join(dir,'state.json'),CATALOGUE_SNAPSHOT_OUTPUT:path.join(dir,'snapshot.json'),CATALOGUE_MANIFEST_OUTPUT:path.join(dir,'alias','catalogue-route-manifest.json')}});
  assert.notEqual(result.status,0);assert.match(result.stderr,/canonical preview cannot be overwritten/);assert.deepEqual(readFileSync(canonicalManifest),before);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('canonical ledger directory alias cannot be finalized',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'kako-state-alias-'));
 const ledger=path.join(data,'catalogue-release-state.json');const before=readFileSync(ledger);
 try {
  symlinkSync(data,path.join(dir,'alias'),'dir');
  const result=spawnSync(process.execPath,['scripts/catalogue-release.mjs','finalize','--state',path.join(dir,'alias','catalogue-release-state.json')],{cwd:root,encoding:'utf8'});
  assert.notEqual(result.status,0);assert.match(result.stderr,/Canonical (?:preview|state) cannot be finalized/);assert.deepEqual(readFileSync(ledger),before);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
