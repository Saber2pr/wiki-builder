const { parse } = require("@saber2pr/tree-lang");
const crc = require("crc");
const path = require("path");
const { escapeHtml } = require("./parseMdMeta");
const { parseWikiLeaf } = require("./wiki-data");

const md5 = (str) => crc.crc32(str);

const parseTree = (menu, base = "blog") => {
  const tree = parse(menu, (n) => {
    n.title = n.name;
    const parts = [];
    for (let node = n; node.parent; node = node.parent) parts.unshift(node.name);
    n.path = `/${base}/` + parts.join("/");
    return n;
  });
  tree.title = base;
  tree.path = `/${base}`;
  return tree;
};

function addSpaceBeforeUpperCaseWords(str) {
  // 将第一个字母大写，后面的字母小写
  let result = str.replace(/([a-z])([A-Z])/g, "$1 $2"); // 在大写字母前加空格
  result = result.charAt(0).toUpperCase() + result.slice(1).toLowerCase(); // 第一个字母大写，其他字母小写
  return result;
}

const parseTitle = (title) => {
  if (/^[a-zA-Z]+$/.test(title)) {
    try {
      return addSpaceBeforeUpperCaseWords(title);
    } catch (error) {
      return title;
    }
  }
  return title;
};

const getArray = (arr) => (Array.isArray(arr) ? arr : []);

const renderMenu = (
  basename,
  root,
  md5Id,
  fPath,
  isTreeRoot = false,
  expandAll = false,
) => {
  let isLeaf = !root.children;

  const { name: nodeName, href: nodeMd5Id, nav: nodeNav } = parseWikiLeaf(root.name);

  if (isLeaf) {
    if (!nodeMd5Id) return "";
    return `<a href="${basename}/${nodeNav}/${nodeMd5Id}/" class="ssr-a ${
      md5Id === nodeMd5Id ? "ssr-a-active" : ""
    }"${parseTitle(nodeName) !== nodeName ? ` data-wiki-name="${escapeHtml(nodeName)}"` : ""}>${escapeHtml(parseTitle(nodeName))}</a>`;
  }

  if (isTreeRoot) {
    const rootInner = getArray(root.children)
      .map((item) => {
        const rendered = renderMenu(
          basename,
          item,
          md5Id,
          fPath,
          false,
          expandAll,
        );
        if (!rendered) {
          return "";
        }
        const parent = item.path.slice(0, -(item.name.length + 1));
        return `<li class="ssr-li"${!item.children && parent !== '/blog' ? ` data-wiki-parent="${escapeHtml(parent)}"` : ""}>${rendered}</li>`;
      })
      .filter(Boolean)
      .join("\n");
    return `<ul class="ssr-ul ssr-tree-root" data-wiki-tree="1">${rootInner}</ul>`;
  }

  const inner = getArray(root.children)
    .map((item) => {
      const rendered = renderMenu(
        basename,
        item,
        md5Id,
        fPath,
        false,
        expandAll,
      );
      if (!rendered) {
        return "";
      }
      return `<li class="ssr-li">${rendered}</li>`;
    })
    .filter(Boolean)
    .join("\n");

  if (!inner) {
    return "";
  }

  const isExpand = expandAll || fPath === root.path || fPath.startsWith(`${root.path}/`);
  if (isExpand) {
    expandDirs.push(root.path);
  }
  return `<details class="ssr-dir-node" data-wiki-path="${escapeHtml(root.path)}"${isExpand ? " open" : ""}><summary class="ssr-dir ${isExpand ? "ssr-dir-active" : ""}">
  <span class="ssr-dir-btn"><svg class="TreeBtn" aria-hidden="true" focusable="false" viewBox="0 0 926.23699 573.74994" version="1.1" x="0px" y="0px" width="10" height="10"><g transform="translate(904.92214,-879.1482)"><path d=" m -673.67664,1221.6502 -231.2455,-231.24803 55.6165, -55.627 c 30.5891,-30.59485 56.1806,-55.627 56.8701,-55.627 0.6894, 0 79.8637,78.60862 175.9427,174.68583 l 174.6892,174.6858 174.6892, -174.6858 c 96.079,-96.07721 175.253196,-174.68583 175.942696, -174.68583 0.6895,0 26.281,25.03215 56.8701, 55.627 l 55.6165,55.627 -231.245496,231.24803 c -127.185,127.1864 -231.5279,231.248 -231.873,231.248 -0.3451,0 -104.688, -104.0616 -231.873,-231.248 z
" fill="currentColor"></path></g></svg></span>
  <span class="ssr-div-name">${
    escapeHtml(parseTitle(root.name))
  }</span></summary><ul class="ssr-ul">${inner}</ul></details>`;
};

let expandDirs = [];

const renderWikiMenu = (basename, wiki, md5Id, fPath, currentNav = "posts", navTitle = currentNav, homeId, expandAll = false) => {
  const tree = parseTree(wiki);
  const sharedHome = homeId || getArray(tree.children).find((node) => !node.children && parseWikiLeaf(node.name).nav === "posts")?.name;
  const filter = (node, isRootChild = false) => {
    if (!node.children) {
      const leaf = parseWikiLeaf(node.name);
      const isHome = isRootChild && (homeId ? leaf.href === sharedHome : node.name === sharedHome);
      return leaf.href && !isHome && leaf.nav === currentNav ? node : null;
    }
    const children = getArray(node.children).map((child) => filter(child)).filter(Boolean);
    return children.length ? { ...node, children } : null;
  };
  tree.children = getArray(tree.children).map((node) => filter(node, true)).filter(Boolean).flatMap((node) => {
    if (currentNav !== "posts" && node.children && [currentNav, navTitle].includes(node.name)) return node.children;
    return [node];
  });
  expandDirs = [];
  return {
    menu: renderMenu(basename, tree, md5Id, fPath, true, expandAll),
    expandDirs,
  };
};

const getNavForBlogPath = (navByPath, relPath = "") => {
  const normalized = relPath.replace(/^\.\//, "").replace(/\.md$/, "");
  return navByPath[normalized] || navByPath[`${normalized}.md`] || "posts";
};

const resolveMdLink = (content, basename, navByPath = {}, sourcePath = "", assetPaths = new Set()) => {
  if (typeof content !== "string") return "";
  const rewrite = (url) => {
    const [, source, suffix = ""] = url.match(/^([^?#]*)([?#][\s\S]*)?$/) || [];
    let decoded;
    try { decoded = decodeURIComponent(source); } catch { return url; }
    let relPath;
    if (decoded.startsWith("/blog/")) relPath = decoded.slice(6);
    else if (basename && decoded.startsWith(`${basename}/blog/`)) relPath = decoded.slice(basename.length + 6);
    else if (sourcePath && decoded && !decoded.startsWith("/") && !/^[a-z][a-z0-9+.-]*:/i.test(decoded)) {
      relPath = path.posix.normalize(path.posix.join(path.posix.dirname(sourcePath), decoded));
    } else return url;
    relPath = path.posix.normalize(relPath);
    if (assetPaths.has(relPath)) {
      return `${basename}/${relPath.split('/').map(encodeURIComponent).join('/')}${suffix}`;
    }
    const key = relPath.replace(/\.md$/, "");
    if (!Object.hasOwn(navByPath, relPath) && !Object.hasOwn(navByPath, key)) return url;
    const nav = getNavForBlogPath(navByPath, relPath);
    return `${basename}/${nav}/${getPathMd5Id(`/blog/${relPath}`)}/${suffix}`;
  };
  const markdownDestination = (value, angle = false) => {
    const unescaped = value.replace(/\\([^\w\s])/g, "$1");
    const mapped = rewrite(unescaped);
    return mapped === unescaped ? value : angle ? mapped : mapped.replace(/[()]/g, "\\$&");
  };
  const inlineLinks = (text) => {
    const openings = /\]\(\s*/g;
    let out = "", written = 0, match;
    while ((match = openings.exec(text))) {
      const angle = text[openings.lastIndex] === "<";
      const start = openings.lastIndex + (angle ? 1 : 0);
      let end = start, depth = 0;
      for (; end < text.length; end++) {
        const ch = text[end];
        if (ch === "\\" && end + 1 < text.length) { end++; continue; }
        if (angle) {
          if (ch === ">" || ch === "\n") break;
        } else {
          if (/\s/.test(ch) || (ch === ")" && depth === 0)) break;
          if (ch === "(") depth++;
          else if (ch === ")") depth--;
        }
      }
      if (end === text.length || depth || (angle && text[end] !== ">")) continue;
      out += text.slice(written, start) + markdownDestination(text.slice(start, end), angle);
      written = end;
      openings.lastIndex = end;
    }
    return out + text.slice(written);
  };
  // Do not rewrite code examples. Handle inline links, angle-bracket destinations,
  // reference definitions and raw HTML anchors, including links in list items.
  return content.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/g).map((part, index) => {
    if (index % 2) return part;
    return inlineLinks(part)
      .replace(/^(\s*\[[^\]]+\]:\s*)(?:<([^>]+)>|([^\s]+))/gm, (all, prefix, angle, url) => `${prefix}${angle !== undefined ? `<${markdownDestination(angle, true)}>` : markdownDestination(url)}`)
      .replace(/<(?:a|img|source|video|audio)\b[^>]*>/gi, tag => tag.replace(
        /(\s(?:href|src|poster)\s*=\s*)(["'])([^"']*)\2/gi,
        (all, prefix, quote, url) => `${prefix}${quote}${rewrite(url)}${quote}`,
      ));
  }).join("");
};

const getPathMd5Id = (path) => {
  if (path) {
    path = path.replace(/\.md$/, "");
    const tag = "/blog";
    const idx = path.indexOf(tag);
    const relPath = idx !== -1 ? path.slice(idx + tag.length) : path;
    return relPath
      .split("/")
      .filter((i) => !!i)
      .map((item) => md5(item))
      .join("/");
  }
  return "";
};

const createHtml404 = (basename) => `### Page not found

The page you visited is moved or deleted.

[Back to home page](${basename}/)`;

module.exports = {
  renderWikiMenu,
  getPathMd5Id,
  getNavForBlogPath,
  resolveMdLink,
  md5,
  createHtml404,
  parseTitle,
  parseWikiLeaf,
};
