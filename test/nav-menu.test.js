const assert = require("node:assert/strict");
const { test } = require("node:test");
const { renderWikiMenu } = require("../renderWikiMenu");

test("nav tabs omit their named outer folder and retain nested directories", () => {
  const wiki = `首页:0
我的随笔
  第一篇:11:essays
  子目录
    第二篇:22:essays
    更深目录
      第三篇:33:essays
      其他分组:44:life
生活娱乐
  骑行:55:life`;
  const { menu, expandDirs } = renderWikiMenu(
    "/zh", wiki, "22", "/blog/我的随笔/子目录/第二篇", "essays", "我的随笔",
  );
  assert.doesNotMatch(menu, /ssr-div-name[^>]*>\s*我的随笔/);
  assert.match(menu, /ssr-div-name[^>]*>\s*子目录/);
  assert.match(menu, /ssr-div-name[^>]*>\s*更深目录/);
  for (const id of ["11", "22", "33"]) assert.ok(menu.includes(`href="/zh/essays/${id}/"`));
  assert.doesNotMatch(menu, /其他分组|生活娱乐|骑行/);
  assert.match(menu, /href="\/zh\/essays\/22\/" class="ssr-a ssr-a-active"/);
  assert.ok(expandDirs.includes("/blog/我的随笔/子目录"));
});

test("meaningful top-level folders and posts directories remain visible", () => {
  const wiki = `专题
  文章:11:essays
  技术:22`;
  const essays = renderWikiMenu("", wiki, "11", "/blog/专题/文章", "essays", "我的随笔").menu;
  assert.match(essays, /ssr-div-name[^>]*>\s*专题/);
  const posts = renderWikiMenu("", wiki, "22", "/blog/专题/技术", "posts", "专题").menu;
  assert.match(posts, /ssr-div-name[^>]*>\s*专题/);
});

test('static folders use native collapsed state matching the React expansion payload', () => {
  const wiki='首页:0\n技术\n  子目录\n    文章:11\n技术相似\n  其他:22';
  const home=renderWikiMenu('/zh',wiki,'0','/','posts','posts','0');
  assert.equal((home.menu.match(/<details\b/g)||[]).length,3);
  assert.doesNotMatch(home.menu,/<details[^>]+ open/);
  assert.deepEqual(home.expandDirs,[]);
  const article=renderWikiMenu('/zh',wiki,'11','/blog/技术/子目录/文章.md','posts','posts','0');
  assert.deepEqual(new Set(article.expandDirs),new Set(['/blog/技术','/blog/技术/子目录']));
  assert.doesNotMatch(article.menu,/<details[^>]+data-wiki-path="\/blog\/技术相似"[^>]* open/);
  const all=renderWikiMenu('/zh',wiki,'0','/','posts','posts','0',true);
  assert.equal((all.menu.match(/<details[^>]+ open/g)||[]).length,3);
  assert.equal(all.expandDirs.length,3);
  assert.ok(home.menu.includes('/zh/posts/11/'));
});
