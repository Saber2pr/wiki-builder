const resolvePageLanguage = (pageLanguage, siteLanguage, basename = "") => {
  const prefix = basename.split("/").filter(Boolean)[0] || "";
  const pathLanguage = /^(zh|en)(-[a-z0-9]+)*$/i.test(prefix) ? prefix : "";
  for (const value of [pageLanguage, siteLanguage, pathLanguage, "en"]) {
    if (!value) continue;
    try {
      return Intl.getCanonicalLocales(String(value).trim())[0];
    } catch {
      // Invalid front matter/input must not produce a malformed lang attribute.
    }
  }
};

module.exports = { resolvePageLanguage };
