import { parseArgs } from 'node:util';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { normalizeTimestamp } from '../.vitepress/theme/release-logic.mjs';

export const REPOSITORY = 'violetjesus058-hash/kakobuyspreadsheetwithqc';
export const PROJECT = 'kakobuyspreadsheetwithqc';
export const ACCOUNT_ID = '7e0202fd21814b148c7e7c575b3f2c11';
const assert = (ok, message) => { if (!ok) throw new Error(message); };
const shaPattern = /^[a-f0-9]{40}$/;
const uuidPattern = '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';

/** Parse untrusted check text as data; never execute embedded HTML or instructions. */
export function receiptFromCheck(check, sha) {
  assert(shaPattern.test(sha), 'Expected an exact 40-character source commit SHA');
  assert(check?.name === 'Cloudflare Pages' && check?.app?.slug === 'cloudflare-workers-and-pages', 'Not a Cloudflare Pages app check');
  assert(check.head_sha === sha, 'Cloudflare check does not match the source commit');
  assert(check.status === 'completed' && check.conclusion === 'success', 'Cloudflare deployment has not succeeded');
  assert(Number.isSafeInteger(check.id) && check.id > 0, 'Invalid check-run identity');
  let details;
  try { details = new URL(check.details_url); } catch { throw new Error('Invalid Cloudflare details URL'); }
  assert(details.origin === 'https://dash.cloudflare.com' && !details.username && !details.password, 'Wrong Cloudflare details authority');
  const route = details.searchParams.get('to');
  const match = new RegExp(`^/${ACCOUNT_ID}/pages/view/${PROJECT}/(${uuidPattern})$`, 'i').exec(route ?? '');
  assert(match, 'Cloudflare receipt belongs to another account or Pages project');
  const deploymentId = match[1].toLowerCase();
  const expected = `https://${deploymentId.slice(0, 8)}.${PROJECT}.pages.dev`;
  const links = String(check.output?.summary ?? '').match(/https:\/\/[a-zA-Z0-9.-]+\/?/g) ?? [];
  assert(links.some(link => link === expected || link === expected + '/'), 'Missing matching immutable deployment URL in successful check');
  assert(typeof check.completed_at === 'string', 'Missing actual deployment completion timestamp');
  const completedAt = normalizeTimestamp(check.completed_at, 'Cloudflare completed_at');
  return { version: 1, sha, repository: REPOSITORY, project: PROJECT, accountId: ACCOUNT_ID,
    checkRunId: check.id, completedAt, deploymentId, deploymentUrl: expected + '/', detailsUrl: details.href };
}

export async function waitForCloudflare({ sha, timeoutSeconds = 900, intervalSeconds = 15,
  token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN, request = fetch,
  sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)),
  clock = () => Date.now(), progress = message => console.error(message) } = {}) {
  assert(shaPattern.test(sha ?? ''), 'Expected an exact source commit SHA');
  assert(token, 'A repository checks:read GitHub token is required');
  assert(Number.isFinite(timeoutSeconds) && timeoutSeconds > 0 && timeoutSeconds <= 1800, 'Invalid bounded deployment timeout');
  assert(Number.isFinite(intervalSeconds) && intervalSeconds > 0, 'Invalid check interval');
  const deadline = clock() + timeoutSeconds * 1000;
  let attempt = 0;
  do {
    const response = await request(`https://api.github.com/repos/${REPOSITORY}/commits/${sha}/check-runs?per_page=100`, {
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' },
      signal: AbortSignal.timeout(30_000),
    });
    assert(response.ok, `GitHub check lookup failed: HTTP ${response.status}; no release was finalized`);
    const data = await response.json();
    assert(Array.isArray(data.check_runs), 'Unexpected GitHub check response');
    const checks = data.check_runs.filter(check => check.name === 'Cloudflare Pages' && check.app?.slug === 'cloudflare-workers-and-pages');
    const exact = checks.filter(check => check.head_sha === sha);
    const current = exact.sort((a, b) => b.id - a.id)[0];
    if (current?.status === 'completed') {
      assert(current.conclusion === 'success', `Cloudflare deployment ${current.conclusion ?? 'failed'}; keep the pending batch for recovery`);
      return receiptFromCheck(current, sha);
    }
    if (attempt % 2 === 0) progress(`Waiting for Cloudflare Pages on ${sha.slice(0, 12)} (${current?.status ?? 'check not received'}). Canonical ledger is unchanged.`);
    attempt += 1;
    await sleep(intervalSeconds * 1000);
  } while (clock() < deadline);
  throw new Error('Timed out waiting for this commit’s Cloudflare deployment; keep the exact pending batch and retry');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values } = parseArgs({ options: { sha: { type: 'string' }, output: { type: 'string' }, timeout: { type: 'string', default: '900' } } });
    const receipt = await waitForCloudflare({ sha: values.sha, timeoutSeconds: Number(values.timeout) });
    if (values.output) writeFileSync(values.output, JSON.stringify(receipt, null, 2) + '\n');
    console.log(JSON.stringify(receipt));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
