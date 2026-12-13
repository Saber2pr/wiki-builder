# Giscus comments

Set `giscusConfig` to a JSON object to enable article-only comments:

```yml
giscusConfig: |
  {
    "repo": "owner/repo",
    "repoId": "R_xxx",
    "category": "Announcements",
    "categoryId": "DIC_xxx",
    "mapping": "pathname",
    "strict": "0",
    "reactionsEnabled": "1",
    "emitMetadata": "0",
    "inputPosition": "bottom",
    "theme": "preferred_color_scheme",
    "lang": "zh-CN",
    "loading": "lazy"
  }
```

`repo`, `repoId`, `category` and `categoryId` are required. Other fields use
the client's camelCase configuration names and default to the values above.

Configuration is supplied per Action invocation. Every documentation site can
use a different repository, category, language and theme, or omit
`giscusConfig` to disable comments completely. The builder and shared wiki
runtime contain no site-specific repository ID.

The builder emits an empty comments slot after the article body and dates.
The React wiki renderer mounts Giscus into that slot and loads the official
`https://giscus.app/client.js` client. Home and 404 pages do not receive the
slot. Giscus uses the site's light/dark selection when available and otherwise
uses the configured `theme`.

The official client is a third-party script. It executes only on article pages
with a valid configuration and is not bundled into the wiki artifacts.
