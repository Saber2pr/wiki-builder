const fs = require("fs/promises");
const path = require("path");

const parseWikiLeaf = (value = "") => {
  const match = value.match(/^(.*):(\d+(?:\/\d+)*):@([^:]+)$/)
    || value.match(/^(.*):(\d+(?:\/\d+)*)(?::([^:]+))?$/);
  return match
    ? { name: match[1], href: match[2], nav: match[3] || "posts" }
    : { name: value, href: "", nav: "posts" };
};

const scriptJSON = (value) => JSON.stringify(value)
  .replace(/</g, "\\u003c")
  .replace(/\u2028/g, "\\u2028")
  .replace(/\u2029/g, "\\u2029");

// Match articles by their complete source path, never by a basename shared by
// different directories or by a directory with the same name as an article.
const buildWikiMenu = (files, getPathMd5Id) => {
  const root = { children: [] };
  for (const file of files) {
    const segments = file.relPath.split("/");
    let parent = root;
    for (const name of segments.slice(0, -1)) {
      let directory = parent.children.find((node) => node.children && node.name === name);
      if (!directory) {
        directory = { name, children: [] };
        parent.children.push(directory);
      }
      parent = directory;
    }
    const name = segments.at(-1).replace(/\.md$/, "");
    parent.children.push({ name: `${name}:${getPathMd5Id(`/blog/${file.relPath}`)}:@${file.nav}` });
  }
  const render = (node, depth) => `${"  ".repeat(depth)}${node.name}${node.children ? `\n${node.children.map((child) => render(child, depth + 1)).join("\n")}` : ""}`;
  return root.children.map((node) => render(node, 0)).join("\n");
};

const normalizeBasename = (value = "") => {
  const trimmed = value.trim().replace(/^\/+|\/+$/g, "");
  return trimmed ? `/${trimmed}` : "";
};

const isContentMarkdown = (value) => /\.md$/.test(value) && !/(^|\/)(AGENTS|CLAUDE)\.md$/i.test(value);

const collectMarkdownFiles = async (root, assetPaths = new Set()) => {
  const files = [];
  const walk = async (relative = "") => {
    const entries = (await fs.readdir(path.join(root, relative), { withFileTypes: true }))
      .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const entry of entries) {
      const relPath = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isFile() && isContentMarkdown(relPath)) {
        const source = path.join(root, relPath);
        files.push({ path: source, relPath, name: entry.name, content: await fs.readFile(source, "utf8") });
      } else if (entry.isFile() && !/\.md$/i.test(relPath)) {
        assetPaths.add(relPath);
      }
    }
    for (const entry of entries) {
      if (entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules") {
        await walk(relative ? `${relative}/${entry.name}` : entry.name);
      }
    }
  };
  await walk();
  return files;
};

const selectHomeFile = (files, configured = "") => {
  const candidates = files.filter(isContentMarkdown);
  const selected = configured || candidates.find((file) => /^readme\.md$/i.test(file)) || candidates[0];
  if (!selected || !candidates.includes(selected)) throw new Error("home must name an existing root Markdown file (excluding AGENTS.md and CLAUDE.md)");
  return selected;
};

const plainDescription = (markdown, converter) => {
  const html = converter.makeHtml(markdown);
  const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  const plain = html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (all, entity) => {
      if (entity[0] !== "#") return entities[entity.toLowerCase()] || all;
      const number = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : " ";
    })
    .replace(/\s+/g, " ").trim();
  return plain.length > 160 ? `${plain.slice(0, 160)}…` : plain;
};

const renderMarkdown = (markdown, converter) => {
  const rendered = converter.makeHtml(markdown);
  const ignored = /<!--[^]*?-->|<(script|style)\b[^>]*>[^]*?<\/\1>/gi;
  const used = new Set(Array.from(rendered.replace(ignored, "").matchAll(/\sid="([^"]+)"/g), match => match[1])
    .filter(id => !/^-\d+$|-NaN$/.test(id)));
  const headingIds = [];
  const html = rendered.replace(/<!--[^]*?-->|<(script|style)\b[^>]*>[^]*?<\/\1>|<h([1-6])\b([^>]*)>([^]*?)<\/h\2>/gi,
    (all, ignoredTag, level, attributes, body) => {
      if (!level) return all;
      const match = attributes.match(/\sid="([^"]*)"/);
      if (!match) {
        headingIds.push({ tagName: `h${level}`, id: null });
        return all;
      }
      let id = match[1];
      if (!id || /^-\d+$|-NaN$/.test(id)) {
        const base = plainDescription(body, { makeHtml: value => value }).toLowerCase()
          .replace(/\s+/g, "-").replace(/[^\p{L}\p{N}_-]/gu, "") || "section";
        id = base;
        let suffix = 1;
        while (used.has(id)) id = `${base}-${suffix++}`;
        used.add(id);
      }
      headingIds.push({ tagName: `h${level}`, id });
      return `<h${level}${attributes.replace(match[0], ` id="${id}"`)}>${body}</h${level}>`;
    });
  return { html, headingIds };
};

module.exports = { parseWikiLeaf, scriptJSON, buildWikiMenu, normalizeBasename, plainDescription, isContentMarkdown, selectHomeFile, collectMarkdownFiles, renderMarkdown };
