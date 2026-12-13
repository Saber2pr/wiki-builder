const { scriptJSON } = require('./wiki-data');

const renderThirdPartyBootstrap = (gaId, gaAdId) => {
  if (!gaId && !gaAdId) return '';
  return `<script id="wiki-third-party-bootstrap">
(() => {
  const config = ${scriptJSON({ gaId, gaAdId })};
  const afterLoad = callback => {
    if (document.readyState === 'complete') callback();
    else window.addEventListener('load', callback, { once: true });
  };
  const idle = callback => {
    if (window.requestIdleCallback) window.requestIdleCallback(callback, { timeout: 2000 });
    else setTimeout(callback, 0);
  };
  const script = (src, id, anonymous) => new Promise((resolve, reject) => {
    const node = document.createElement('script');
    node.id = id;
    node.src = src;
    node.async = true;
    node.fetchPriority = 'low';
    if (anonymous) node.crossOrigin = 'anonymous';
    node.onload = () => resolve();
    node.onerror = reject;
    document.head.appendChild(node);
  });
  if (config.gaId) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function(){ window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', config.gaId);
    afterLoad(() => idle(() => {
      script('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(config.gaId), 'wiki-analytics', false).catch(() => {});
    }));
  }
  if (config.gaAdId) {
    window.adsbygoogle = window.adsbygoogle || [];
    let pending;
    window.__loadWikiAds = () => {
      if (!pending) pending = new Promise((resolve, reject) => afterLoad(() => idle(() => {
        script('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(config.gaAdId), 'wiki-ads', true).then(resolve, reject);
      })));
      return pending;
    };
    // Preserve Auto Ads even if the explicit slot is never scrolled into view.
    afterLoad(() => setTimeout(() => { window.__loadWikiAds().catch(() => {}); }, 3000));
  }
})();
</script>`;
};
module.exports = { renderThirdPartyBootstrap };
