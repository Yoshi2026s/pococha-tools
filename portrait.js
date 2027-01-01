// Shared by the catalog and verified launchers. document.open() replaces the
// document's nodes and listeners, so the launcher calls this again after writing.
(() => {
  function install() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', install, {once:true});
      return;
    }
    if (document.getElementById('yoshi-portrait')) return;
    const style = document.createElement('style');
    style.id = 'yoshi-portrait';
    style.textContent = `
      @media screen and (min-width:431px) {
        html:root { max-width:430px!important; margin-inline:auto!important }
        html body { max-width:100%!important; box-sizing:border-box }
        html body dialog { max-inline-size:430px!important; margin-inline:auto!important; box-sizing:border-box }
        html body #title-screen .title-word { font-size:41px }
        html body :is(.terms-card,.share-card,.save-card) { max-width:406px }
        html body :is(.orders-actions,#bar.bar) {
          box-sizing:border-box; max-width:430px; margin-inline:auto;
          padding-inline:12px;
        }
      }
      html.yoshi-turned, html.yoshi-turned body { overflow:hidden!important; overscroll-behavior:none }
      #yoshi-turn[open] {
        position:fixed; inset:0; margin:auto; display:grid; place-items:center; gap:10px;
        width:min(360px,88vw); height:fit-content; max-height:90dvh; box-sizing:border-box;
        padding:clamp(12px,6vh,28px) 12px; overflow:auto; text-align:center;
        border:0; border-radius:20px; background:#fff; color:#24253e;
        font:500 15px/1.55 system-ui,sans-serif; box-shadow:0 10px 48px #0002;
        writing-mode:horizontal-tb; transform:none;
      }
      #yoshi-turn::backdrop { background:#202039 }
      #yoshi-turn strong { color:inherit; font:bold 19px/1.5 system-ui,sans-serif }
      #yoshi-turn::before {
        content:""; width:24px; height:40px; border:3px solid #6553bb;
        border-radius:7px; background:linear-gradient(#6553bb,#6553bb) center bottom 4px/10px 3px no-repeat;
      }
      @media (max-height:210px) { #yoshi-turn::before { display:none } }
    `;
    document.head.append(style);

    // Existing breakpoints use viewport width. On a wide screen, keep the
    // same rules as at 430px, without changing height, print or user preferences.
    // WebKit updates MediaQueryList.matches after the resize event.
    const wide = () => innerWidth >= 431;
    const original = new Map();
    function layout() {
      if (!wide()) {
        for (const [media, query] of original) media.mediaText = query;
        original.clear();
        return;
      }
      for (const sheet of document.styleSheets) {
        if (sheet.ownerNode === style) continue;
        let rules;
        try { rules = sheet.cssRules; } catch { continue; } // External, non-CORS CSS
        for (const rule of rules) {
          if (!(rule instanceof CSSMediaRule) || original.has(rule.media)) continue;
          const query = rule.media.mediaText;
          if (/\bprint\b/.test(query)) continue;
          const narrow = query.replace(/\((min|max)-width:\s*([\d.]+)px\)/g,
            (_, bound, px) => (bound === 'min' ? px <= 430 : px >= 430) ? '(min-width:0px)' : '(max-width:0px)')
            .replace(/\(orientation:\s*landscape\)/g, '(max-width:0px)')
            .replace(/\(orientation:\s*portrait\)/g, '(min-width:0px)');
          if (narrow !== query) {
            original.set(rule.media, query);
            rule.media.mediaText = narrow;
          }
        }
      }
    }
    layout();
    // document.open() clears window listeners, but a MediaQueryList can
    // outlive the launch page and must not edit the replacement's styles.
    let wasWide = wide();
    window.addEventListener('resize', () => {
      if (wasWide === wide()) return;
      wasWide = wide();
      layout();
    });
    window.addEventListener('load', layout, {once:true});
    document.addEventListener('DOMContentLoaded', layout, {once:true});

    const phone = navigator.userAgentData?.mobile || /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent);
    const touch = matchMedia('(hover:none) and (pointer:coarse)');
    let uprightWidth = innerWidth <= innerHeight ? innerWidth : 0;
    let notice;
    function sync() {
      if (innerWidth <= innerHeight) uprightWidth = innerWidth;
      // When a keyboard opens only the height changes. Do not blur the field.
      const turned = innerWidth > innerHeight && innerWidth !== uprightWidth &&
        (phone || (touch.matches && innerHeight <= 600));
      // These games pause their own input, music and timers.
      if (document.getElementById('portrait-notice') || document.getElementById('turn-device')) return;
      if (turned && !notice) {
        notice = document.createElement('dialog');
        notice.id = 'yoshi-turn';
        notice.setAttribute('aria-label', 'スマホを縦向きにしてください');
        const title = document.createElement('strong');
        title.textContent = 'スマホを縦向きにしてください';
        notice.append(title, '縦に戻すと、この画面を操作できます。');
        notice.addEventListener('cancel', event => event.preventDefault());
        notice.addEventListener('close', sync);
        document.body.append(notice);
      }
      document.documentElement.classList.toggle('yoshi-turned', turned);
      if (turned && !notice.open) notice.showModal();
      if (!turned && notice?.open) notice.close();
    }
    window.addEventListener('resize', sync);
    window.addEventListener('pageshow', sync);
    sync();
  }
  window.yoshiPortrait = install;
  install();
})();
