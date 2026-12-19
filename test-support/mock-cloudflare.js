const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');

// Child-process-only fixture for exercising the real Action entry and bundle.
// All deployment commands, delays and network calls stay offline.
module.exports = root => {
  Object.assign(process.env, {
    GITHUB_REPOSITORY: 'example/blog', GITHUB_SHA: 'c'.repeat(40),
    GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1', GITHUB_SERVER_URL: 'https://github.com',
    GITHUB_STEP_SUMMARY: path.join(root, 'action-summary.txt'),
  });
  fs.writeFileSync(process.env.GITHUB_STEP_SUMMARY, '');
  const sha = 'a'.repeat(40);
  const events = [];
  const record = event => {
    events.push(event);
    fs.writeFileSync(path.join(root, 'cloudflare-events.json'), JSON.stringify(events));
  };
  const cp = require('node:child_process');
  const exec = cp.execSync;
  cp.execSync = (command, options) => {
    if (command === 'git rev-parse HEAD') return sha;
    if (command.startsWith('git push ')) record('push');
    return exec(command, options);
  };
  require('node:timers/promises').setTimeout = async () => {};
  global.fetch = async (url, init = {}) => {
    let body;
    if (url.endsWith('/git/ref/heads/gh-pages')) body = JSON.stringify({ object: { sha } });
    else if (url.includes('/actions/runs?')) {
      record('pages-success');
      body = JSON.stringify({ workflow_runs: [{ id: 789, name: 'pages build and deployment', status: 'completed', conclusion: 'success', head_sha: sha, head_branch: 'gh-pages', head_repository: { full_name: 'example/blog' } }] });
    } else if (url.startsWith('https://raw.githubusercontent.com/example/blog/')) body = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    else if (url.startsWith('https://api.cloudflare.com/')) {
      if (init.method !== 'POST' || JSON.parse(init.body).purge_everything !== true) throw Error('Invalid mocked purge request');
      record('purge'); body = '{"success":true}';
    } else if (url === 'https://example.com/zh/') {
      record('edge'); body = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    } else throw Error(`Unexpected network request in fixture: ${url}`);
    return { status: 200, text: async () => body, headers: new Map([['cf-cache-status', 'DYNAMIC']]) };
  };
  require('node:https').request = (url, options, callback) => {
    if (url.hostname !== 'example.github.io' || options.servername !== 'example.github.io' || options.headers.Host !== 'example.com') throw Error('Origin request must verify GitHub TLS and route the custom domain');
    const request = new EventEmitter();
    request.destroy = error => { request.emit('error', error); request.emit('close'); };
    request.end = () => queueMicrotask(() => {
      record('origin');
      const response = new EventEmitter();
      response.setEncoding = () => {};
      response.statusCode = 200; response.headers = {};
      callback(response);
      response.emit('data', fs.readFileSync(path.join(root, 'index.html'), 'utf8'));
      response.emit('end'); request.emit('close');
    });
    return request;
  };
};
