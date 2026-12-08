const parseWikiLeaf = (value = "") => {
  const match = value.match(/^(.*):(\d+(?:\/\d+)*)(?::([^:]+))?$/);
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
    parent.children.push({ name: `${name}:${getPathMd5Id(`/blog/${file.relPath}`)}${file.nav !== "posts" ? `:${file.nav}` : ""}` });
  }
  const render = (node, depth) => `${"  ".repeat(depth)}${node.name}${node.children ? `\n${node.children.map((child) => render(child, depth + 1)).join("\n")}` : ""}`;
  return root.children.map((node) => render(node, 0)).join("\n");
};

const normalizeBasename = (value = "") => {
  const trimmed = value.trim().replace(/^\/+|\/+$/g, "");
  return trimmed ? `/${trimmed}` : "";
};

const isContentMarkdown = (value) => /\.md$/.test(value) && !/(^|\/)(AGENTS|CLAUDE)\.md$/i.test(value);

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

module.exports = { parseWikiLeaf, scriptJSON, buildWikiMenu, normalizeBasename, plainDescription, isContentMarkdown, selectHomeFile };
