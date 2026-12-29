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

  // Only allow the campaign parameters defined above into Google reports.
  const measurement = 'G-RZ8ZPMCN0P';
  const preference = 'raah-ga4-choice';
  let started = false;
  function tag() { window.dataLayer.push(arguments); }
  function startGoogle() {
    if (started || document.visibilityState !== 'visible' || document.prerendering) return;
    started = true;
    const page = new URL(location.pathname, location.origin);
    if (campaign) {
      for (const key of ['utm_source','utm_medium','utm_campaign','utm_content'])
        page.searchParams.set(key,params.get(key));
    }
    window.dataLayer = window.dataLayer || [];
    tag('consent','default',{ad_storage:'denied',analytics_storage:'granted',ad_user_data:'denied',ad_personalization:'denied'});
    tag('js',new Date());
    tag('config',measurement,{
      page_location:page.href, page_title:'Raah Vision Studio'+(location.pathname==='/classic.html'?' · Classic':''),
      page_referrer:from?.origin || '', cookie_domain:'raah.appd.ai',
      allow_google_signals:false, allow_ad_personalization_signals:false
    });
    const script=document.createElement('script');
    script.async=true;
    script.referrerPolicy='origin';
    script.src='https://www.googletagmanager.com/gtag/js?id='+measurement;
    document.head.append(script);
  }
  function googleChoice() {
    let choice;
    try { choice=localStorage.getItem(preference); } catch { return; }
    if (choice==='no') return;
    if (choice==='yes') {
      document.addEventListener('visibilitychange',startGoogle);
      startGoogle();
      return;
    }
    const box=document.createElement('aside');
    box.setAttribute('aria-label','Optional analytics');
    box.style.cssText='position:fixed;inset:auto 12px max(12px,env(safe-area-inset-bottom)) auto;z-index:2147483647;width:min(390px,calc(100vw - 24px));background:#fffef9;color:#103e37;border:1px solid #ccd9d5;box-shadow:0 6px 32px #103e3733;border-radius:14px;padding:16px;box-sizing:border-box;font:14px/1.5 system-ui;text-align:left';
    box.append('Allow Google Analytics cookies to measure visits and GitHub clicks? Your footage stays on this device. ');
    const link=document.createElement('a');
    link.href='./use.html#analytics';link.textContent='Privacy settings';link.style.color='inherit';
    box.append(link,document.createElement('br'));
    for (const [value,label] of [['no','Decline'],['yes','Allow analytics']]) {
      const b=document.createElement('button');
      b.type='button';b.textContent=label;
      b.style.cssText='display:inline-flex;align-items:center;justify-content:center;background:#13473e;color:white;width:auto;min-height:44px;border:0;border-radius:8px;padding:8px 12px;margin:12px 6px 0 0;font:600 14px system-ui;cursor:pointer';
      b.onclick=()=>{
        try {localStorage.setItem(preference,value);} catch {}
        box.remove();
        if (value==='yes') startGoogle();
      };
      box.append(b);
    }
    document.body.append(box);
  }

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
    if (started) tag('event','github_click',{send_to:measurement,channel:campaign?.name ?? 'other'});
    count((campaign?.name ?? 'other') + '_github_click');
  }
  const repoLink = document.getElementById('repoLink');
  repoLink?.addEventListener('click', countRepoClick);
  repoLink?.addEventListener('auxclick', countRepoClick);
  if (document.body) googleChoice();
})();
