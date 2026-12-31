import test from 'node:test';
import assert from 'node:assert/strict';
import { receiptFromCheck, waitForCloudflare, PROJECT, ACCOUNT_ID } from './wait-cloudflare-check.mjs';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const sha = 'c762a5649066aa8ea798b1d2f1800b39300ebfe3';
const deploymentId = '6a23ea57-fac9-4a58-8ad5-01e003b50ed9';
const check = () => ({ id: 163900489090, name: 'Cloudflare Pages', app: { slug: 'cloudflare-workers-and-pages' },
  head_sha: sha, status: 'completed', conclusion: 'success', completed_at: '2026-12-31T09:23:43Z',
  details_url: `https://dash.cloudflare.com/?to=/${ACCOUNT_ID}/pages/view/${PROJECT}/${deploymentId}`,
  output: { summary: `<a href='https://6a23ea57.${PROJECT}.pages.dev'>Preview</a>` } });
const response = checks => ({ ok: true, status: 200, json: async () => ({ check_runs: checks }) });

test('actual verified check shape yields exact immutable receipt', () => {
  const receipt = receiptFromCheck(check(), sha);
  assert.equal(receipt.sha, sha);
  assert.equal(receipt.deploymentId, deploymentId);
  assert.equal(receipt.project, PROJECT);
  assert.equal(receipt.completedAt, '2026-12-31T09:23:43.000Z');
  assert.equal(receipt.deploymentUrl, `https://6a23ea57.${PROJECT}.pages.dev/`);
});
for (const [label, mutate] of [
  ['wrong SHA', value => { value.head_sha = '0'.repeat(40); }],
  ['failed deploy', value => { value.conclusion = 'failure'; }],
  ['running deploy', value => { value.status = 'in_progress'; }],
  ['untrusted app', value => { value.app.slug = 'fake-cloudflare'; }],
  ['wrong check name', value => { value.name = 'Build validation'; }],
  ['wrong project', value => { value.details_url = value.details_url.replace(PROJECT, 'oopbuyspreadsheet-shoes'); }],
  ['wrong account', value => { value.details_url = value.details_url.replace(ACCOUNT_ID, '0'.repeat(32)); }],
  ['wrong deployment prefix', value => { value.output.summary = value.output.summary.replace('6a23ea57', 'deadbeef'); }],
  ['custom-domain substitute', value => { value.output.summary = '<a href="https://kakobuyspreadsheetwithqc.com/">Production</a>'; }],
  ['branch alias substitute', value => { value.output.summary = `<a href="https://main.${PROJECT}.pages.dev/">Production</a>`; }],
  ['bad completion date', value => { value.completed_at = '2026-02-30T09:23:43Z'; }],
  ['credentials in details', value => { value.details_url = value.details_url.replace('https://', 'https://attacker@'); }],
]) test(`rejects ${label}`, () => { const value = check(); mutate(value); assert.throws(() => receiptFromCheck(value, sha)); });

test('polls pending check and returns only exact successful deployment', async () => {
  let requests = 0, time = 0;
  const result = await waitForCloudflare({ sha, token: 'test-token', timeoutSeconds: 10, intervalSeconds: 1,
    clock: () => time, sleep: async milliseconds => { time += milliseconds; }, progress: () => {},
    request: async () => response(++requests === 1 ? [] : [check()]) });
  assert.equal(requests, 2); assert.equal(result.sha, sha);
});
test('latest failed app check fails without treating older success as current', async () => {
  const failed = { ...check(), id: 163900489091, conclusion: 'failure' };
  await assert.rejects(waitForCloudflare({ sha, token: 'test', request: async () => response([check(), failed]), progress: () => {} }), /keep the pending batch/);
});
test('permission denial is reported without token content or retries', async () => {
  let count = 0;
  await assert.rejects(waitForCloudflare({ sha, token: 'do-not-print-this', request: async () => { count += 1; return { ok: false, status: 403 }; } }), /HTTP 403/);
  assert.equal(count, 1);
});
test('bounded timeout never substitutes a check for another SHA', async () => {
  let time = 0;
  await assert.rejects(waitForCloudflare({ sha, token: 'test', timeoutSeconds: 2, intervalSeconds: 1,
    clock: () => time, sleep: async milliseconds => { time += milliseconds; }, progress: () => {},
    request: async () => response([{ ...check(), head_sha: '0'.repeat(40) }]) }), /exact pending batch/);
});

for (const [label, checks, expected] of [
  ['missing check must retrigger', [], 'missing'],
  ['unrelated app must retrigger', [{ ...check(), app: { slug: 'unrelated' } }], 'missing'],
  ['real queued check must be reused', [{ ...check(), status: 'queued', conclusion: null }], 'pending'],
  ['real in-progress check must be reused', [{ ...check(), status: 'in_progress', conclusion: null }], 'pending'],
  ['real successful check must be reused', [check()], 'success'],
  ['latest failed check must retrigger', [check(), { ...check(), id: 163900489091, conclusion: 'failure' }], 'failure'],
  ['unknown status must not wait forever', [{ ...check(), status: 'unknown' }], 'unknown'],
]) test(`actual workflow recovery query: ${label}`, () => {
  const workflow = readFileSync(new URL('../.github/workflows/catalogue-daily-release.yml', import.meta.url), 'utf8');
  const query = workflow.match(/CF_STATUS=.*--jq '([^']+)'/)[1];
  const actual = execFileSync('jq', ['-r', query], { input: JSON.stringify({ check_runs: checks }), encoding: 'utf8' }).trim();
  assert.equal(actual, expected);
});
