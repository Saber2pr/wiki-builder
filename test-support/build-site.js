const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");

module.exports = (t, files, inputs = {}, { cloudflare = false } = {}) => {
  const root = process.env.WIKI_REVIEW_SITE || fs.mkdtempSync(path.join(os.tmpdir(), "posts-wiki-review-"));
  fs.mkdirSync(root, { recursive: true });
  if (!process.env.WIKI_REVIEW_SITE) t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  const result = spawnSync(process.execPath, ["-e", `
    const fs = require('node:fs');
    const cp = require('node:child_process');
    const exec = cp.execSync;
    cp.execSync = (command, options) => {
      if (command.startsWith('git ')) return Buffer.from('');
      if (command.startsWith('curl ')) {
        if (process.env.WIKI_TEMPLATE_TAR) fs.copyFileSync(process.env.WIKI_TEMPLATE_TAR, 'wiki-release.tar.gz');
        else {
          fs.mkdirSync('release');
          fs.writeFileSync('release/index.html', '<html lang="de"><head><title>Template title</title><meta content="placeholder" name="description"></head><body><div id="root"></div></body></html>');
        }
        return Buffer.from('');
      }
      if (command.startsWith('tar ') && !process.env.WIKI_TEMPLATE_TAR) return Buffer.from('');
      return exec(command, options);
    };
    if (${JSON.stringify(cloudflare)}) require(${JSON.stringify(path.resolve(__dirname, 'mock-cloudflare.js'))})(${JSON.stringify(root)});
    if (process.env.WIKI_BUNDLE_ROOT) {
      const Module = require('node:module');
      const path = require('node:path');
      const resolve = Module._resolveFilename;
      Module._resolveFilename = function(request, ...args) {
        if (Module.isBuiltin(request)) return resolve.call(this, request, ...args);
        const resolved = resolve.call(this, request, ...args);
        const relative = path.relative(fs.realpathSync(process.env.WIKI_BUNDLE_ROOT), resolved);
        if (relative.startsWith('..') || path.isAbsolute(relative)) {
          throw new Error('Action bundle requires an external file: ' + request);
        }
        return resolved;
      };
    }
    require(${JSON.stringify(process.env.WIKI_BUILDER_ENTRY || path.resolve(__dirname, "../index.js"))});
  `], {
    cwd: root, encoding: "utf8",
    env: { ...process.env, ...Object.fromEntries(Object.entries(inputs).map(([name, value]) => [`INPUT_${name.toUpperCase()}`, value])) },
  });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  return root;
};
