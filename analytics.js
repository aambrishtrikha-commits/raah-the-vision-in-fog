(() => {
  'use strict';

  if (location.origin !== 'https://raah.appd.ai') return;
  if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;

  const params = new URLSearchParams(location.search);
  const fromShort = params.get('utm_source') === 'youtube'
    && params.get('utm_medium') === 'video'
    && params.get('utm_campaign') === 'raah_launch'
    && params.get('utm_content') === 'vaibhav_sisinity_short';

  function count(event) {
    fetch('./analytics.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event }),
      credentials: 'omit',
      keepalive: true,
      cache: 'no-store',
      referrerPolicy: 'no-referrer'
    }).catch(() => {});
  }

  if (fromShort) count('short_visit');

  const repoLink = document.getElementById('repoLink');
  const countRepoClick = () => count(fromShort ? 'short_github_click' : 'other_github_click');
  repoLink.addEventListener('click', countRepoClick);
  repoLink.addEventListener('auxclick', event => {
    if (event.button === 1) countRepoClick();
  });
})();
