(() => {
  'use strict';

  if (location.origin !== 'https://raah.appd.ai') return;
  if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;

  if (navigator.webdriver || /bot\b|bot[-_\/0-9]|crawler|spider|headless|google-safety|googleother|google-inspectiontool|google-read-aloud|googleweblight|google-site-verification|googleimageproxy|facebookexternalhit|facebot|meta-external|meta-webindexer|preview|unfurl|^whatsapp\b|python-|python\/|curl\/|wget\/|go-http-client|lighthouse|pagespeed|phantomjs|selenium|playwright|puppeteer|scrapy|monitoring|uptimerobot|linkchecker|urlscan|httpclient|node-fetch|^node$|^axios/i.test(navigator.userAgent)) return;

  const params = new URLSearchParams(location.search);
  const campaigns = [
    { name: 'short', source: 'youtube', medium: 'video', content: 'vaibhav_sisinity_short' },
    { name: 'linkedin', source: 'linkedin', medium: 'social', content: 'linkedin_post' },
    { name: 'facebook', source: 'facebook', medium: 'social', content: 'facebook_post' },
    { name: 'instagram', source: 'instagram', medium: 'social', content: 'instagram_post' },
    { name: 'whatsapp', source: 'whatsapp', medium: 'social', content: 'whatsapp_post' }
  ];
  const campaign = params.get('utm_campaign') === 'raah_launch' && campaigns.find(item =>
    params.get('utm_source') === item.source
    && params.get('utm_medium') === item.medium
    && params.get('utm_content') === item.content
  );

  function count(event) {
    fetch('./analytics.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, v: 2, trusted: true }),
      credentials: 'omit',
      keepalive: true,
      cache: 'no-store',
      referrerPolicy: 'no-referrer'
    }).catch(() => {});
  }

  // Keep the same channel on internal tool changes without counting a second arrival.
  if (campaign) {
    const tags = new URLSearchParams();
    for (const k of ['utm_source','utm_medium','utm_campaign','utm_content']) tags.set(k, params.get(k));
    for (const id of ['classic','studio','backStudio']) {
      const link = document.getElementById(id);
      if (link) link.search = tags.toString();
    }
  }
  const from = document.referrer ? new URL(document.referrer) : null;
  const internal = from?.origin === location.origin && from.pathname !== location.pathname &&
    [from.pathname, location.pathname].includes('/classic.html');
  // One engaged arrival per page load. Passive views and prerenders do not count.
  let pending = Boolean(campaign && !internal);
  const inputs = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'click'];
  function engage(event) {
    if (!pending || !event.isTrusted || document.visibilityState !== 'visible' || document.prerendering) return;
    pending = false;
    for (const type of inputs) document.removeEventListener(type, engage, true);
    count(campaign.name + '_visit');
  }
  if (pending) {
    for (const type of inputs) document.addEventListener(type, engage, { capture: true, passive: true });
  }

  function countRepoClick(event) {
    if (!event.isTrusted || document.prerendering) return;
    if (event.type === 'auxclick' && event.button !== 1) return;
    engage(event);
    count((campaign?.name ?? 'other') + '_github_click');
  }
  const repoLink = document.getElementById('repoLink');
  repoLink?.addEventListener('click', countRepoClick);
  repoLink?.addEventListener('auxclick', countRepoClick);
})();
