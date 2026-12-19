const { request: httpsRequest } = require('node:https');
const { setTimeout: delay } = require('node:timers/promises');

const pagesName = 'pages build and deployment';
const markerName = 'wiki-deployment';

function createCloudflareConfig(inputs, env = process.env) {
  const enabled = String(inputs.enabled || '').trim().toLowerCase();
  if (!enabled || enabled === 'false') return null;
  if (enabled !== 'true') throw Error('cloudflarePurge must be true or false');
  const zoneId = String(inputs.zoneId || '').trim();
  const apiToken = String(inputs.apiToken || '').trim();
  const githubToken = String(inputs.githubToken || '').trim();
  if (!/^[a-f\d]{32}$/i.test(zoneId) || !apiToken || /[\r\n]/.test(apiToken)) throw Error('cloudflarePurge requires cloudflareZoneId and cloudflareApiToken');
  if (!githubToken || /[\r\n]/.test(githubToken)) throw Error('cloudflarePurge requires github_token with actions:read and contents:read');
  const repository = env.GITHUB_REPOSITORY;
  if ((env.GITHUB_SERVER_URL && env.GITHUB_SERVER_URL !== 'https://github.com')
    || !/^[\w.-]+\/[\w.-]+$/.test(repository || '')
    || !/^[a-f\d]{40}$/i.test(env.GITHUB_SHA || '')
    || !/^\d+$/.test(env.GITHUB_RUN_ID || '') || !/^\d+$/.test(env.GITHUB_RUN_ATTEMPT || '')) throw Error('cloudflarePurge requires a GitHub.com Actions build context');
  const cname = String(inputs.cname || '').trim();
  let site;
  try { site = new URL(`https://${cname}${inputs.basename || ''}/`); } catch {}
  if (!site || !cname || site.hostname !== cname.toLowerCase() || site.port || site.username || site.password || site.search || site.hash) throw Error('cloudflarePurge requires cname as a hostname without scheme, path or port');
  return {
    repository, siteUrl: site.href, zoneId, apiToken, githubToken,
    marker: `${repository}:${env.GITHUB_SHA}:${env.GITHUB_RUN_ID}:${env.GITHUB_RUN_ATTEMPT}`,
  };
}

function withDeploymentMarker(headHtml, config) {
  if (!config) return headHtml;
  // Replace a previous manually configured marker when migrating from the
  // standalone workflow; preserve verification tags and other trusted HTML.
  const cleaned = headHtml.replace(/<meta\b[^>]*>/gi, tag => {
    const name = tag.match(/\bname\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    return (name?.[1] ?? name?.[2] ?? name?.[3])?.toLowerCase() === markerName ? '' : tag;
  }).trim();
  return `${cleaned}${cleaned ? '\n' : ''}<meta name="${markerName}" content="${config.marker}">`;
}

function deploymentMarker(html) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  const matches = tags.flatMap(tag => {
    const attributes = Object.fromEntries([...tag.matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g)].map(match => [match[1].toLowerCase(), match[2] ?? match[3] ?? match[4]]));
    return attributes.name === markerName ? [attributes.content] : [];
  });
  if (matches.length !== 1 || !/^[\w.-]+\/[\w.-]+:[a-f\d]{40}:\d+:\d+$/i.test(matches[0])) return null;
  return matches[0];
}

async function requestText(url, init = {}) {
  const response = await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(15000) });
  return { status: response.status, text: await response.text(), headers: Object.fromEntries(response.headers) };
}

// Use GitHub's HTTPS hostname/certificate, with the custom domain's HTTP Host
// for Pages routing. This bypasses Cloudflare even when the custom domain only
// has an edge certificate. TLS verification stays enabled; never follow redirects.
function requestOrigin(url, siteHost) {
  const target = new URL(url);
  return new Promise((resolve, reject) => {
    const request = httpsRequest(target, {
      servername: target.hostname,
      headers: { Host: siteHost, Accept: 'text/html', 'Cache-Control': 'no-cache' },
    }, response => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', chunk => {
        text += chunk;
        if (text.length > 8 * 1024 * 1024) request.destroy(new Error('Origin response too large'));
      });
      response.on('end', () => resolve({ status: response.statusCode, text, headers: response.headers }));
      response.on('error', reject);
    });
    const timeout = setTimeout(() => request.destroy(new Error('Origin request timed out')), 15000);
    request.on('close', () => clearTimeout(timeout));
    request.on('error', reject);
    request.end();
  });
}

async function purgeCloudflareAfterPages(config, sha, {
  http = requestText, origin = requestOrigin, sleep = delay, log = console.log,
  attempts = 36, interval = 5000, buffer = 15000, pagesAttempts = 60, pagesInterval = 10000,
} = {}) {
  if (!config) return { skipped: true, disabled: true };
  if (!/^[a-f\d]{40}$/i.test(sha || '')) throw Error('Invalid deployed gh-pages SHA');
  const { repository, githubToken, apiToken: token, zoneId: zone } = config;
  const site = new URL(config.siteUrl);
  const github = async path => {
    const response = await http(`https://api.github.com/repos/${repository}/${path}`, {
      headers: { Authorization: `Bearer ${githubToken}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    });
    if (response.status !== 200) throw Error(`GitHub API failed: HTTP ${response.status}`);
    return JSON.parse(response.text);
  };
  const latest = async () => (await github('git/ref/heads/gh-pages')).object.sha === sha;
  const skip = () => {
    log('SKIP: a newer gh-pages commit exists; no further purge or validation for this deployment.');
    return { skipped: true, sha };
  };
  if (!await latest()) return skip();
  const raw = await http(`https://raw.githubusercontent.com/${repository}/${sha}/index.html`);
  const expected = raw.status === 200 ? deploymentMarker(raw.text) : null;
  if (expected !== config.marker) throw Error('Deployed HTML does not match this build marker; refusing to purge');
  let deployed = false;
  for (let attempt = 0; attempt < pagesAttempts; attempt++) {
    if (!await latest()) return skip();
    const result = await github(`actions/runs?branch=gh-pages&head_sha=${sha}&per_page=100`);
    const run = result.workflow_runs.find(run => run.name === pagesName && run.head_sha === sha);
    if (run?.status === 'completed') {
      if (run.conclusion !== 'success') throw Error(`Actual Pages deployment failed: ${run.conclusion}`);
      if (run.head_branch !== 'gh-pages' || run.head_repository?.full_name?.toLowerCase() !== repository.toLowerCase()) throw Error('Unexpected Pages deployment repository or branch');
      deployed = true;
      log(`Actual Pages deployment succeeded: run ${run.id}, SHA ${sha}.`);
      break;
    }
    log(`Waiting for actual Pages deployment (${attempt + 1}/${pagesAttempts}). No purge requested.`);
    if (attempt + 1 < pagesAttempts) await sleep(pagesInterval);
  }
  if (!deployed) throw Error('Timed out waiting for actual Pages deployment; no purge requested');
  log(`Pages deployment completed: ${sha}; expected build: ${expected}`);

  const originURL = new URL(site.pathname, `https://${repository.split('/')[0].toLowerCase()}.github.io`);
  originURL.searchParams.set('wiki_verify', sha);
  await sleep(buffer);
  const waitForBuild = async (label, read) => {
    let matches = 0;
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (!await latest()) return false;
      try {
        const response = await read();
        if (response.status === 200 && deploymentMarker(response.text) === expected) {
          if (label === 'edge') log(`Edge version verified; CF-Cache-Status=${response.headers['cf-cache-status'] || 'absent'}, Age=${response.headers.age || 'absent'}, CF-Ray=${response.headers['cf-ray'] || 'absent'}`);
          if (++matches === 2) return true;
        } else matches = 0;
      } catch { matches = 0; }
      log(`Waiting for ${label} to serve the deployed build (${attempt + 1}/${attempts}).`);
      if (attempt + 1 < attempts) await sleep(interval);
    }
    throw Error(`${label} did not serve the deployed build; refusing to report success`);
  };
  if (!await waitForBuild('origin', () => origin(originURL.href, site.host))) return skip();
  log('GitHub Pages origin returned the new build twice; starting Cloudflare purge.');
  let accepted = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (!await latest()) return skip();
    let response;
    try {
      response = await http(`https://api.cloudflare.com/client/v4/zones/${zone}/purge_cache`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ purge_everything: true }),
      });
    } catch {
      if (attempt === 2) throw Error('Cloudflare purge network request failed');
    }
    if (response && response.status >= 200 && response.status < 300) {
      let result;
      try { result = JSON.parse(response.text); } catch { throw Error('Invalid Cloudflare purge response'); }
      if (result.success !== true) throw Error('Cloudflare did not accept the purge (success is not true); check token scope and zone');
      accepted = true;
      log('Cloudflare purge accepted: success=true.');
      break;
    }
    if (response && response.status !== 429 && response.status < 500) throw Error(`Cloudflare purge failed: HTTP ${response.status}; check token scope and zone`);
    if (attempt === 2) throw Error(`Cloudflare purge failed: HTTP ${response?.status || 'network error'}`);
    const retryAfter = Number(response?.headers?.['retry-after']);
    const backoff = Number.isFinite(retryAfter) && retryAfter > 0
      ? Math.min(retryAfter * 1000, 60000) : 2000 * 2 ** attempt;
    await sleep(backoff);
  }
  if (!accepted) throw Error('Cloudflare purge was not accepted');
  // Deliberately use the canonical public URL, with normal cache semantics.
  // Cache-busting/no-cache here would hide an old Cloudflare cache entry.
  if (!await waitForBuild('edge', () => http(site.href))) return { ...skip(), purged: true };
  log('SUCCESS: deployed version verified at origin and public edge after purge.');
  return { skipped: false, purged: true, sha, build: expected };
}

module.exports = { createCloudflareConfig, withDeploymentMarker, deploymentMarker, requestText, requestOrigin, purgeCloudflareAfterPages };

