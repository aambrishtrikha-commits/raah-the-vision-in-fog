(() => {
  'use strict';

  if (location.origin !== 'https://raah.appd.ai') return;
  if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;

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
      body: JSON.stringify({ event }),
      credentials: 'omit',
      keepalive: true,
      cache: 'no-store',
      referrerPolicy: 'no-referrer'
    }).catch(() => {});
  }

  if (campaign) count(campaign.name + '_visit');

  const repoLink = document.getElementById('repoLink');
  const countRepoClick = () => count((campaign?.name ?? 'other') + '_github_click');
  repoLink.addEventListener('click', countRepoClick);
  repoLink.addEventListener('auxclick', event => {
    if (event.button === 1) countRepoClick();
  });
})();
