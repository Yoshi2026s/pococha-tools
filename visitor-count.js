// Loaded only after the public launcher or gateway has checked the tool.
// GoatCounter's /count pixel accepts a fixed path and an event. Never derive
// these from a user's URL, title, search, referrer or stored application data.
(() => {
  const hub = 'https://yoshi2026s.github.io/pococha-tools/';
  const gateway = 'https://yoshi1012-play.freefreelife2000.chatgpt.site/';
  const pages = {
    coin: hub+'run/coin/', railway: hub+'run/railway/', wars: hub+'run/wars/',
    tagmaker: hub+'tag-maker/', quest: gateway+'quest/', town: gateway+'town/',
    profile: gateway+'profile/', log: gateway+'log/'
  };
  const page = location.origin + location.pathname;
  const id = Object.keys(pages).find(key => page === pages[key] || page === pages[key]+'index.html');
  if (!id || window.self !== window.top || navigator.webdriver ||
      /bot|spider|crawl|headless|phantom|selenium|playwright|lighthouse|preview/i.test(navigator.userAgent)) return;
  const site = 'yoshi1012-'+id+'.goatcounter.com';
  const key = 'goatcounter-daily-visit-v1:'+site;
  const dayMs = 86400000, jst = 9 * 3600000;
  const day = () => new Date(Date.now()+jst).toISOString().slice(0,10);
  const allowed = () => document.visibilityState === 'visible' && !document.prerendering &&
    navigator.onLine !== false && !navigator.globalPrivacyControl &&
    ![navigator.doNotTrack, navigator.msDoNotTrack, window.doNotTrack].some(v => /^(1|yes)$/i.test(v)) &&
    location.hash !== '#toggle-goatcounter' && localStorage.getItem('skipgc') !== 't';
  const options = {cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer', redirect:'error'};
  function count(daily) {
    const url = new URL('https://'+site+'/count');
    url.searchParams.set('p', daily ? 'site-visitor-daily' : new URL(pages[id]).pathname);
    if (daily) {
      url.searchParams.set('e','true');
      url.searchParams.set('ns','true');
    }
    return fetch(url.href, {...options, mode:'no-cors', redirect:'follow', keepalive:true});
  }
  let pageSent = false, busy = false, timer;
  async function visit() {
    if (busy) return;
    busy = true;
    try {
      if (!allowed()) return;
      clearTimeout(timer);
      timer = setTimeout(visit, dayMs - (Date.now()+jst) % dayMs + 100);
      if (pageSent && localStorage.getItem(key) >= day()) return;
      // A tab can outlive a change to the publication setting.
      const r = await fetch(gateway+'status', {...options, signal:AbortSignal.timeout(5000)});
      if (!r.ok) return;
      const {visible} = await r.json();
      if (!Array.isArray(visible) || !visible.includes(id) || !allowed()) return;
      if (!pageSent) {
        pageSent = true;
        count(false).catch(() => {});
      }
      if (navigator.locks) await navigator.locks.request(key, {ifAvailable:true}, lock => {
        if (!lock || !allowed()) return;
        const today = day();
        if (localStorage.getItem(key) >= today) return;
        localStorage.setItem(key,today);
        count(true).catch(() => {});
      });
    } catch { /* Tracking must not interrupt the tool or bypass a failed visibility check. */ }
    finally { busy = false; }
  }
  document.addEventListener('visibilitychange', visit);
  window.addEventListener('pageshow', visit);
  window.addEventListener('online', visit);
  window.addEventListener('pagehide', () => clearTimeout(timer));
  visit();
})();
