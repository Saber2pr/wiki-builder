# wiki-builder

powered by saber2pr.github.io

```yml
name: Wiki Builder

on:
  workflow_dispatch:
  push:
    branches:
      - master

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4.1.1
        with:
          fetch-depth: 0 # fetch full history for docs update time show.
      - uses: Saber2pr/wiki-builder@v0.0.99
```

1. live demo: [Saber2pr's Blog](https://saber2pr.top/)
2. live demo source: [saber2pr.github.io](https://github.com/Saber2pr/saber2pr.github.io)

## How to use

In the git repo, just write markdown files, and support tree directory level generation of side menu bars.

When CI is built, it will be compiled into HTML static files, which is SEO friendly.

### Navigation metadata

Add front matter at the start of a Markdown file:

```md
---
nav: tutorials
navTitle: 教程
---
```

`nav` identifies the navigation group and URL path (for example, `/tutorials/.../`).
`navTitle` sets its menu label; when omitted or empty, the label falls back to `nav`.
Files with the same `nav` share one menu item. The first nonempty `navTitle` found
for that group is used across the site, so keep titles consistent within a group.
Without `nav`, files keep the default `posts` behavior.

Custom nav tabs omit a top-level directory whose name matches that tab's `nav`
or `navTitle`. For example, the `我的随笔` directory is omitted in a tab with
`nav: essays` and `navTitle: 我的随笔`, while its articles and nested subdirectories
are preserved. Other directory names and the default `posts` tree stay visible.
Subdirectories can be nested at multiple levels; each Markdown file must still
declare its own `nav`, since navigation metadata is not inherited from folders.

Custom labels require the wiki frontend template with `__navTitles` support.

### HTML language and article dates

Generated HTML separates the main content (`main` and `article`) from the header
navigation (`header`/`nav`) and article directory (`aside`/`nav`). Existing CSS
classes and article URLs are preserved. These changes apply to the static HTML;
the wiki frontend's own React markup is managed by its separate repository.

Set `lang` in Markdown front matter to override the language for a page:

```md
---
lang: zh-CN
---
```

For the site default, set the Action's `lang` input (for example, `zh-CN` or `en`).
Without that input, the home Markdown's `lang` is used. Otherwise a `/zh` or `/en`
basename (including locale variants such as `/zh-Hant`) determines the language;
other paths default to `en`.

Article publication dates come from the first Git commit affecting the file,
following renames; modification dates come from the latest commit. The builder
outputs visible `time` elements, article date meta tags and `BlogPosting` JSON-LD.
Git dates are a fallback for publication history, not a record of when the page
first went live. Use `fetch-depth: 0` to supply full history. Shallow checkouts
omit the publication date, and files without history omit dates entirely.
The home page and 404 page do not receive article date metadata.

## More config

```yml
- uses: actions/checkout@v4.1.1
  with:
    fetch-depth: 0
- uses: Saber2pr/wiki-builder@v0.0.90
  with:
    lang: zh-CN # optional, default HTML language; Markdown lang overrides this
    cname: saber2pr.top # optional, your website cname
    gaId: G-XXX # optional, your google analytics gid 
    gaAdId: ca-pub-XXX # optional, your google adsense id
    gaAdsTxt: google.com, pub-xxx, DIRECT, xxx # optional, your google adsense txt
    gaAdsSlotHtml: <ins class="adsbygoogle"></ins><script>(adsbygoogle = window.adsbygoogle || []).push({});</script> # optional, your google adsense html
    iconUrl: //saber2pr.top/MyWeb/resource/image/saber2pr-top.ico # optional, your website icon
    i18nConfig: '[{"name":"English","key":"/"},{"name":"Chinese","key":"/zh"}]' # optional, your website i18n support
    title: MyBlog
    keywords: blog,js,html,css
    description: this is my blog
```
