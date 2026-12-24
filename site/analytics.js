/* Optional, dedicated Contexo GA4 measurement. No gameplay data leaves this adapter. */
(function () {
  'use strict';
  const ID = 'G-7WC47VRD9W';
  const KEY = 'contexo:analytics-consent:v1';
  const PAGE = 'https://dejoski.github.io/contexo/';
  const EVENTS = new Set(['game_start', 'guess_completed', 'puzzle_solved']);
  const toggle = document.getElementById('analytics-opt-in');
  let allowed = false, configured = false, viewed = false, tagAdded = false;
  const valid = /^G-[A-Z0-9]{5,20}$/.test(ID);
  function send() {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(arguments);
  }
  function setConsent(on) {
    allowed = Boolean(on) && valid;
    try { localStorage.setItem(KEY, allowed ? 'yes' : 'no'); } catch (_) {}
    if (toggle) toggle.checked = allowed;
    if (!valid) return;
    window['ga-disable-' + ID] = !allowed;
    if (!allowed) {
      if (configured) send('consent', 'update', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      return;
    }
    if (!configured) {
      send('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      send('consent', 'update', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      send('js', new Date());
      send('config', ID, { send_page_view: false, cookie_prefix: 'contexo', cookie_path: '/contexo/', cookie_flags: 'SameSite=Lax;Secure', allow_google_signals: false, allow_ad_personalization_signals: false, page_location: PAGE, page_referrer: '', page_title: 'Contexo' });
      configured = true;
      window.gtag = send;
    } else {
      send('consent', 'update', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    }
    if (!viewed) {
      viewed = true;
      send('event', 'page_view', { send_to: ID, page_location: PAGE, page_referrer: '', page_title: 'Contexo' });
    }
    if (!tagAdded) {
      const script = document.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ID);
      tagAdded = true;
      document.head.appendChild(script);
    }
  }
  window.contexoMetrics = {
    track(event) {
      if (!allowed || !EVENTS.has(event)) return;
      send('event', event, { send_to: ID, page_location: PAGE, page_referrer: '', page_title: 'Contexo' });
    }
  };
  if (toggle) {
    toggle.disabled = !valid;
    toggle.addEventListener('change', () => setConsent(toggle.checked));
  }
  let saved = false;
  try { saved = localStorage.getItem(KEY) === 'yes'; } catch (_) {}
  if (saved && valid) setConsent(true);
})();