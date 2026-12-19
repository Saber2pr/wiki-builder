const { test } = require('node:test');
const assert = require('node:assert/strict');
const { deploymentMarker, createCloudflareConfig, withDeploymentMarker, purgeCloudflareAfterPages } = require('../cloudflare-cache');

const sha = 'a'.repeat(40), newer = 'b'.repeat(40);
const repository = 'Saber2pr/zh';
const build = `${repository}:${'c'.repeat(40)}:123:1`;
const html = value => `<html><head><meta name="wiki-deployment" content="${value}"></head><body>page</body></html>`;
const response = (text, status = 200, headers = {}) => ({ text, status, headers });
const context = { GITHUB_REPOSITORY: repository, GITHUB_SHA: 'c'.repeat(40), GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1' };
const inputs = { enabled: 'true', cname: 'example.com', basename: '/zh', zoneId: 'd'.repeat(32), apiToken: 'cloudflare-secret', githubToken: 'github-secret' };

test('Cloudflare is disabled by default and never requests secrets or network', async () => {
  assert.equal(createCloudflareConfig({}, {}), null);
  assert.equal(createCloudflareConfig({ enabled: 'false', zoneId: 'invalid' }, {}), null);
  assert.equal(withDeploymentMarker('<meta name="custom" content="keep">', null), '<meta name="custom" content="keep">');
  assert.deepEqual(await purgeCloudflareAfterPages(null, '', { http: () => assert.fail('network must not run') }), { skipped: true, disabled: true });
});
test('enabled config requires valid secrets, GitHub context and custom domain', () => {
  const config = createCloudflareConfig(inputs, context);
  assert.equal(config.siteUrl, 'https://example.com/zh/');
  assert.equal(config.marker, build);
  assert.equal(createCloudflareConfig({ ...inputs, basename: '' }, context).siteUrl, 'https://example.com/');
  for (const invalid of [{ enabled: 'yes' }, { zoneId: '' }, { apiToken: '' }, { apiToken: 'bad\nsecret' }, { githubToken: '' }, { cname: '' }, { cname: 'https://example.com' }, { cname: 'example.com/path' }, { cname: 'example.com:443' }]) {
    assert.throws(() => createCloudflareConfig({ ...inputs, ...invalid }, context));
  }
  for (const invalid of [{ GITHUB_RUN_ID: '' }, { GITHUB_SHA: '<bad>' }, { GITHUB_REPOSITORY: 'owner/<repo>' }, { GITHUB_SERVER_URL: 'https://enterprise.example.com' }]) {
    assert.throws(() => createCloudflareConfig(inputs, { ...context, ...invalid }));
  }
});
test('automatic build marker replaces previous markers and keeps other head HTML', () => {
  const config = createCloudflareConfig(inputs, context);
  const output = withDeploymentMarker(`<meta name="verify" content="keep"><meta name='wiki-deployment' content='old'><link rel="preconnect" href="https://example.com"><meta name=wiki-deployment content=old>`, config);
  assert.equal(deploymentMarker(output), build);
  assert.match(output, /name="verify" content="keep"/);
  assert.match(output, /rel="preconnect"/);
  assert.equal((output.match(/name="wiki-deployment"/g) || []).length, 1);
});

function fixture(options = {}) {
  const events = [], logs = [];
  let originReads = 0, edgeReads = 0, posts = 0, headReads = 0, pagesReads = 0;
  const env = {
    SITE_URL: 'https://saber2pr.top/zh/', GH_TOKEN: 'test-github-secret',
    CF_ZONE_ID: 'd'.repeat(32), CF_API_TOKEN: 'test-cloudflare-secret',
    ...options.env,
  };
  const config = { repository, siteUrl: env.SITE_URL, githubToken: env.GH_TOKEN, apiToken: env.CF_API_TOKEN, zoneId: env.CF_ZONE_ID, marker: build };
  const http = async (url, init = {}) => {
    
    if (url.includes('/actions/runs?')) return response(JSON.stringify({ workflow_runs: options.runs?.(++pagesReads) ?? [{ id: 789,
      name: 'pages build and deployment', status: 'completed', conclusion: 'success',
      head_branch: 'gh-pages', head_sha: sha, head_repository: { full_name: repository }, ...options.run,
    }] }));
    if (url.endsWith('/git/ref/heads/gh-pages')) {
      headReads++;
      return response(JSON.stringify({ object: { sha: options.head?.({ headReads, originReads, posts }) || sha } }));
    }
    if (url.startsWith('https://raw.githubusercontent.com/')) {
      assert.ok(url.includes(`/${sha}/index.html`));
      return response(options.sourceHTML ?? html(build));
    }
    if (url.startsWith('https://api.cloudflare.com/')) {
      posts++; events.push('purge');
      assert.equal(init.method, 'POST');
      assert.equal(init.headers.Authorization, `Bearer ${env.CF_API_TOKEN}`);
      assert.deepEqual(JSON.parse(init.body), { purge_everything: true });
      return options.purge?.(posts) || response('{"success":true}');
    }
    if (url === env.SITE_URL) {
      edgeReads++; events.push('edge');
      assert.equal(init.headers, undefined, 'public validation must not bypass cache');
      return response(html(options.edge?.(edgeReads) ?? build), 200, { 'cf-cache-status': 'DYNAMIC' });
    }
    throw Error('Unexpected URL in test');
  };
  const origin = async (url, host) => {
    assert.equal(new URL(url).hostname, 'saber2pr.github.io');
    assert.equal(new URL(url).pathname, new URL(env.SITE_URL).pathname);
    assert.equal(host, 'saber2pr.top');
    originReads++; events.push('origin');
    return response(html(options.origin?.(originReads) ?? build));
  };
  return {
    events, logs, counts: () => ({ originReads, edgeReads, posts }),
    run: () => purgeCloudflareAfterPages(config, sha, {
      http, origin, log: text => logs.push(text), sleep: async () => {}, attempts: 5, pagesAttempts: 5, interval: 0, buffer: 0 }),
  };
}

test('only purge after two consecutive matching origin pages, then verify canonical edge content', async () => {
  const f = fixture({ origin: n => n === 1 ? 'old' : build, edge: n => n === 1 ? 'old' : build });
  assert.equal((await f.run()).purged, true);
  assert.deepEqual(f.events, ['origin', 'origin', 'origin', 'purge', 'edge', 'edge', 'edge']);
  assert.ok(f.logs.some(text => text.includes('DYNAMIC')));
  assert.ok(!f.logs.join('').includes('test-cloudflare-secret'));
});
test('origin never updated: fail without calling Cloudflare', async () => {
  const f = fixture({ origin: () => 'old' });
  await assert.rejects(f.run, /origin did not serve/);
  assert.equal(f.counts().posts, 0);
});
test('reject unsuccessful, wrong-workflow, wrong-branch and foreign-repository runs', async () => {
  for (const run of [{ conclusion: 'failure' }, { name: 'Wiki Builder' }, { head_branch: 'master' }, { head_repository: { full_name: 'attacker/repo' } }]) {
    const f = fixture({ run });
    await assert.rejects(f.run, /Pages deployment|Timed out/);
    assert.deepEqual(f.counts(), { originReads: 0, edgeReads: 0, posts: 0 });
  }
});
test('superseded deployment skips without any purge', async () => {
  const f = fixture({ head: () => newer });
  assert.equal((await f.run()).skipped, true);
  assert.equal(f.counts().posts, 0);
});
test('newer commit arriving after origin verification still prevents purge', async () => {
  const f = fixture({ head: ({ originReads }) => originReads >= 2 ? newer : sha });
  assert.equal((await f.run()).skipped, true);
  assert.equal(f.counts().posts, 0);
});
test('HTTP 200 with success=false or invalid JSON must fail', async () => {
  for (const body of ['{"success":false}', '{"success":"true"}', 'bad JSON']) {
    const f = fixture({ purge: () => response(body) });
    await assert.rejects(f.run, /Cloudflare/);
    assert.equal(f.counts().edgeReads, 0);
  }
});
test('authentication failure is not retried', async () => {
  const f = fixture({ purge: () => response('denied', 403) });
  await assert.rejects(f.run, /HTTP 403/);
  assert.equal(f.counts().posts, 1);
});
test('rate limits and server errors have bounded retries', async () => {
  const f = fixture({ purge: n => n < 3 ? response('retry', n === 1 ? 429 : 503) : response('{"success":true}') });
  assert.equal((await f.run()).purged, true);
  assert.equal(f.counts().posts, 3);
});
test('old public content after accepted purge fails instead of reporting success', async () => {
  const f = fixture({ edge: () => 'old' });
  await assert.rejects(f.run, /edge did not serve/);
  assert.equal(f.counts().posts, 1);
});
test('missing or mismatching deployed marker fails before purge', async () => {
  for (const options of [{ sourceHTML: '<html>legacy</html>' }, { sourceHTML: html(`${repository}:${newer}:456:2`) }]) {
    const f = fixture(options);
    await assert.rejects(f.run);
    assert.equal(f.counts().posts, 0);
  }
});
test('deployment marker handles minified/quoted attributes but rejects duplicate or malformed markers', () => {
  assert.equal(deploymentMarker(`<meta content='${build}' name='wiki-deployment'>`), build);
  assert.equal(deploymentMarker(`<meta name=wiki-deployment content=${build}>`), build);
  assert.equal(deploymentMarker(html(build) + html(build)), null);
  assert.equal(deploymentMarker(html('untrusted')), null);
});

test('superseded while warming edge stops validation without a second purge', async () => {
  const f = fixture({ head: ({ posts }) => posts ? newer : sha });
  const result = await f.run();
  assert.equal(result.skipped, true);
  assert.equal(result.purged, true);
  assert.equal(f.counts().posts, 1);
});
test('network errors and persistent server failures exhaust bounded retries', async () => {
  for (const purge of [() => { throw Error('network offline'); }, () => response('unavailable', 503)]) {
    const f = fixture({ purge });
    await assert.rejects(f.run, /Cloudflare purge/);
    assert.equal(f.counts().posts, 3);
    assert.equal(f.counts().edgeReads, 0);
  }
});

test('root homepage uses the owner Pages origin without the project path', async () => {
  const f = fixture({ env: { SITE_URL: 'https://saber2pr.top/' } });
  assert.equal((await f.run()).purged, true);
});

test('build completion waits until the matching Pages deployment actually succeeds', async () => {
  const run = { id: 789, name: 'pages build and deployment', status: 'completed', conclusion: 'success', head_sha: sha, head_branch: 'gh-pages', head_repository: { full_name: repository } };
  const f = fixture({ runs: n => n === 1 ? [{ ...run, head_sha: newer }] : n === 2 ? [{ ...run, status: 'in_progress' }] : [run] });
  assert.equal((await f.run()).purged, true);
  assert.equal(f.logs.filter(line => line.includes('Waiting for actual')).length, 2);
});
test('missing Pages deployment times out without origin access or purge', async () => {
  const f = fixture({ runs: () => [] });
  await assert.rejects(f.run, /Timed out waiting/);
  assert.deepEqual(f.counts(), { originReads: 0, edgeReads: 0, posts: 0 });
});
test('superseded while awaiting Pages skips without purge', async () => {
  const f = fixture({ runs: () => [], head: ({ headReads }) => headReads > 2 ? newer : sha });
  assert.equal((await f.run()).skipped, true);
  assert.deepEqual(f.counts(), { originReads: 0, edgeReads: 0, posts: 0 });
});
