/* js/common.js — nucleo condiviso (header, footer, lingua, menu, CTA). */
(function (global) {
  'use strict';
  const LANGS = ['ja', 'it', 'en'];
  const state = { lang: 'ja', dict: { ja: {}, it: {}, en: {} }, cfg: {} };

  const store = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const read = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };

  /* ---------- traduzioni del layout condiviso ---------- */
  const SHARED = {
    ja: { 'nav.join_info': '入団・体験のご案内', 'nav.trial': '体験申し込み', 'nav.home': 'ホーム', 'nav.about_group': 'クラブ', 'nav.team_group': 'チーム・選手', 'nav.about': 'チーム紹介', 'nav.players': '選手紹介', 'nav.stats': '成績・スタッツ', 'nav.matches': '試合日程・結果', 'nav.gallery': 'ギャラリー', 'nav.faq': 'よくある質問', 'nav.shop': 'ショップ', 'nav.sponsors': 'パートナー', 'nav.contact': 'お問い合わせ', 'btn.back_home': 'ホームに戻る', 'cta.trial': '体験参加を申し込む', 'nav.join': '入団・体験', 'nav.cta': 'お問い合わせ', 'nav.contact_short': 'お問い合わせ', 'footer.tagline': '横浜に咲くイタリアの情熱。サッカーで心をつなぐ場所。', 'footer.privacy': 'プライバシー', 'rec.closed_title': '現在、選手の新規募集はお休みしています', 'rec.closed_text': '選手の新規募集は現在お休みしています。再開の際はこのサイトでお知らせします。スタッフ応募・練習試合・スポンサーのご相談は引き続き受け付けています。' },
    it: { 'nav.join_info': 'Unisciti a noi', 'nav.trial': 'Prenota una prova', 'nav.home': 'Home', 'nav.about_group': 'CLUB', 'nav.team_group': 'SQUADRA', 'nav.about': 'Chi Siamo', 'nav.players': 'Giocatori', 'nav.stats': 'Statistiche', 'nav.matches': 'Partite & Risultati', 'nav.gallery': 'Galleria', 'nav.faq': 'FAQ', 'nav.shop': 'Shop', 'nav.sponsors': 'Partner', 'nav.contact': 'Contatti', 'btn.back_home': 'Torna alla Home', 'cta.trial': 'Prenota una prova', 'nav.join': 'Unisciti a noi', 'nav.cta': 'Contatti', 'nav.contact_short': 'Contatti', 'footer.tagline': 'La passione italiana nel cuore di Yokohama. Il calcio che unisce le persone.', 'footer.privacy': 'Privacy', 'rec.closed_title': 'Al momento non cerchiamo nuovi giocatori', 'rec.closed_text': 'Il reclutamento di nuovi giocatori è temporaneamente chiuso. Annunceremo la riapertura su questo sito. Candidature staff, amichevoli e sponsor restano aperte.' },
    en: { 'nav.join_info': 'Join Us', 'nav.trial': 'Book a trial', 'nav.home': 'Home', 'nav.about_group': 'CLUB', 'nav.team_group': 'TEAM', 'nav.about': 'About Us', 'nav.players': 'Players', 'nav.stats': 'Stats', 'nav.matches': 'Matches & Results', 'nav.gallery': 'Gallery', 'nav.faq': 'FAQ', 'nav.shop': 'Shop', 'nav.sponsors': 'Partners', 'nav.contact': 'Contact Us', 'btn.back_home': 'Back to Home', 'cta.trial': 'Book a trial', 'nav.join': 'Join Us', 'nav.cta': 'Contact', 'nav.contact_short': 'Contact', 'footer.tagline': 'Italian football passion in Yokohama. Where football connects people.', 'footer.privacy': 'Privacy', 'rec.closed_title': 'We are not currently recruiting new players', 'rec.closed_text': 'Player recruitment is currently closed. We will announce reopening on this site. Staff applications, friendly matches and sponsorship enquiries remain open.' }
  };
  const ARIA = {
    ja: { menu: 'メニュー', close: '閉じる', top: 'ページ上部へ', prev: '前へ', next: '次へ' },
    it: { menu: 'Menu', close: 'Chiudi', top: 'Torna in cima', prev: 'Precedente', next: 'Successiva' },
    en: { menu: 'Menu', close: 'Close', top: 'Back to top', prev: 'Previous', next: 'Next' }
  };

  function initialLang() {
    const q = new URLSearchParams(location.search).get('lang');
    if (LANGS.includes(q)) { store('preferred_lang', q); return q; }
    const s = read('preferred_lang');
    return LANGS.includes(s) ? s : 'ja';
  }
  state.lang = initialLang();

  function register(d) { LANGS.forEach(l => Object.assign(state.dict[l], d[l] || {})); }
  register(SHARED);
  const lang = () => state.lang;
  const t = key => { const d = state.dict[state.lang]; return d[key] != null ? d[key] : (state.dict.ja[key] != null ? state.dict.ja[key] : key); };

  function applyI18n(root) {
    const d = state.dict[state.lang];
    (root || document).querySelectorAll('[data-i18n]').forEach(el => { const key = (!isRecruiting() && el.dataset.i18nClosed) ? el.dataset.i18nClosed : el.dataset.i18n; const v = d[key]; if (v != null) el.innerHTML = v; });
    (root || document).querySelectorAll('[data-i18n-ph]').forEach(el => { const v = d[el.dataset.i18nPh]; if (v != null) el.setAttribute('placeholder', v); });
  }
  function localizeAria() {
    const a = ARIA[state.lang];
    const set = (sel, txt) => document.querySelectorAll(sel).forEach(el => el.setAttribute('aria-label', txt));
    set('.mobile-menu-toggle', a.menu);
    set('.mobile-nav-close, #lightboxClose, #heatmapClose, #privacyModalCloseBtn', a.close);
    set('#scrollToTopBtn', a.top); set('#lightboxPrev', a.prev); set('#lightboxNext', a.next);
  }
  function setLang(l) {
    if (!LANGS.includes(l)) l = 'ja';
    state.lang = l; store('preferred_lang', l);
    document.documentElement.lang = l;
    const title = state.cfg.title && state.cfg.title[l];
    if (title) {
      document.title = title;
      ['meta[property="og:title"]', 'meta[name="twitter:title"]'].forEach(s => { const m = document.querySelector(s); if (m) m.setAttribute('content', title); });
    }
    if (!isRecruiting()) applyClosedMeta();
    document.querySelectorAll('.lang-btn').forEach(b => b.classList.toggle('active', b.dataset.lang === l));
    applyI18n(); localizeAria(); renderCta();
    document.dispatchEvent(new CustomEvent('yc:langchange', { detail: l }));
  }

  /* ---------- utilità ---------- */
  const cleanStr = s => String(s || '').toLowerCase().replace(/[\s\u3000]+/g, '').trim();
  const escapeHtml = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const todayJST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  async function fetchJson(file, fallback) {
    try {
      const r = await fetch(file + '?v=' + Math.floor(Date.now() / 300000), { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      return await r.json();
    } catch (_) { return fallback; }
  }


  /* ---------- analytics (predisposta, disattivata finché non configurata) ----------
     Attivazione: imposta provider 'plausible' + domain, oppure 'ga4' + measurementId.
     Nessun dato personale viene inviato; eventi CTA: join_click, sponsor_click, shop_click. */
  const ANALYTICS = { provider: '', domain: '', measurementId: '' };
  let analyticsReady = false;
  function track(eventName) {
    if (!analyticsReady) return;
    try {
      if (ANALYTICS.provider === 'plausible' && typeof global.plausible === 'function') global.plausible(eventName);
      if (ANALYTICS.provider === 'ga4' && typeof global.gtag === 'function') global.gtag('event', eventName);
    } catch (_) {}
  }
  function initAnalytics() {
    if (analyticsReady || !ANALYTICS.provider) return;
    if (ANALYTICS.provider === 'plausible' && ANALYTICS.domain) {
      const sc = document.createElement('script');
      sc.defer = true; sc.dataset.domain = ANALYTICS.domain;
      sc.src = 'https://plausible.io/js/script.js';
      document.head.appendChild(sc);
      global.plausible = global.plausible || function () { (global.plausible.q = global.plausible.q || []).push(arguments); };
      analyticsReady = true;
    } else if (ANALYTICS.provider === 'ga4' && /^G-[A-Z0-9]+$/i.test(ANALYTICS.measurementId)) {
      const sc = document.createElement('script');
      sc.async = true; sc.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ANALYTICS.measurementId);
      document.head.appendChild(sc);
      global.dataLayer = global.dataLayer || [];
      global.gtag = function () { global.dataLayer.push(arguments); };
      global.gtag('js', new Date());
      global.gtag('config', ANALYTICS.measurementId, { anonymize_ip: true });
      analyticsReady = true;
    }
    if (!analyticsReady) return;
    document.addEventListener('click', e => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      const href = String(a.getAttribute('href') || '').toLowerCase();
      if (href.includes('designstore.jp') || href.includes('#shop')) track('shop_click');
      else if (href.includes('sponsor') || href.includes('#sponsors')) track('sponsor_click');
      else if (href.includes('join.html') || href.includes('type=trial')) track('join_click');
    }, true);
  }


  /* ---------- reclutamento giocatori (募集 / non募集) ----------
     Fonte unica: GET https://hub.yokohamacalcio.com/api/public/recruitment
     -> { recruiting_players: boolean }. Stato iniziale: APERTO.
     Solo un false esplicito chiude il reclutamento sul sito: API assente,
     errore di rete, timeout o risposta senza il booleano lasciano tutto
     aperto come oggi (fallback aperto). Quando è chiuso, il CSS
     (site-extras.css, html[data-recruiting="closed"]) nasconde CTA join/prova,
     voci join/prova di menu e footer e i blocchi [data-recruiting-hide];
     qui sotto si mostrano gli avvisi [data-recruiting-notice], si disabilita
     l'opzione prova nel form contatti e title/description/OG perdono i
     riferimenti alla 募集 giocatori. L'HTML statico resta quello aperto
     (SEO): le modifiche sono solo dinamiche, a runtime. */
  const RECRUITMENT_URL = 'https://hub.yokohamacalcio.com/api/public/recruitment';
  const recruitingState = { open: true, resolved: false };
  const isRecruiting = () => recruitingState.open;

  /* Title/description quando il reclutamento è chiuso, per pagina e lingua.
     Senza メンバー募集: restano amichevoli, staff e sponsor. */
  const CLOSED_META = {
    'index.html': {
      title: { ja: 'Yokohama Calcio | 横浜の社会人サッカーチーム・練習試合の対戦相手募集', it: 'Yokohama Calcio | Squadra di calcio amatoriale a Yokohama', en: 'Yokohama Calcio | Amateur Football Club in Yokohama' },
      description: { ja: '横浜市で活動する社会人サッカーチーム Yokohama Calcio。イタリアンスタイルの組織的フットボールを大切に、練習試合の対戦相手を募集しています。', it: 'Yokohama Calcio, squadra di calcio amatoriale a Yokohama in stile italiano. Cerchiamo squadre per partite amichevoli.', en: 'Yokohama Calcio, an Italian-style amateur football club in Yokohama. We are looking for friendly match opponents.' }
    },
    'join.html': {
      title: { ja: '入団・体験のご案内 | Yokohama Calcio', it: 'Informazioni sul club | Yokohama Calcio', en: 'Club Information | Yokohama Calcio' },
      description: { ja: 'Yokohama Calcioのクラブ案内。現在、選手の新規募集はお休みしています。活動日・場所・費用、2027シーズンのリーグ参戦予定を掲載。', it: 'Informazioni su Yokohama Calcio. Al momento non cerchiamo nuovi giocatori. Attività, luoghi, costi e leghe 2027.', en: 'About Yokohama Calcio. We are not currently recruiting new players. Schedule, venues, costs and 2027 leagues.' }
    },
    'faq.html': {
      title: { ja: 'よくある質問 | 横浜 社会人サッカー FAQ', it: 'FAQ | Yokohama Calcio', en: 'FAQ | Yokohama Calcio' },
      description: { ja: '横浜の社会人サッカーチーム Yokohama CalcioのFAQ。費用、活動日・場所、参加頻度、マネージャー・スタッフ募集について答えます。', it: 'Domande frequenti su Yokohama Calcio: costi, giorni e luoghi di attività, frequenza, staff e manager.', en: 'Yokohama Calcio FAQ: costs, schedule and venues, attendance, managers and staff.' }
    },
    'contact.html': {
      title: { ja: 'お問い合わせ | 横浜 練習試合・スポンサー相談', it: 'Contatti | Yokohama Calcio', en: 'Contact Us | Yokohama Calcio' },
      description: { ja: 'Yokohama Calcioへのお問い合わせ。練習試合の対戦相手、スポンサー・地域パートナーのご相談はこちらから。', it: 'Contatta Yokohama Calcio per partite amichevoli, sponsor e partnership locali.', en: 'Contact Yokohama Calcio about friendly matches, sponsorship and local partnerships.' }
    }
  };

  function applyClosedMeta() {
    const page = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') + '.html';
    const meta = CLOSED_META[page];
    if (!meta) return;
    const title = meta.title[state.lang] || meta.title.ja;
    const description = meta.description[state.lang] || meta.description.ja;
    document.title = title;
    const setMeta = (sel, val) => { const m = document.querySelector(sel); if (m) m.setAttribute('content', val); };
    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', description);
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', description);
    const kw = document.querySelector('meta[name="keywords"]');
    if (kw) kw.setAttribute('content', kw.getAttribute('content').replace(/メンバー募集\s*サッカー,?\s*/g, '').replace(/メンバー募集,?\s*/g, ''));
  }

  function applyRecruitingDom() {
    document.documentElement.dataset.recruiting = recruitingState.open ? 'open' : 'closed';
    if (recruitingState.open) return;
    /* Avvisi trilingui (join / contatti / FAQ): testo da SHARED rec.closed_*. */
    document.querySelectorAll('[data-recruiting-notice]').forEach(el => { el.hidden = false; });
    /* Form contatti: opzione prova disabilitata e nascosta; se era già
       selezionata (es. ?type=trial) si torna a nessuna scelta, così le
       sezioni prova si chiudono. Staff/amichevoli/sponsor restano attivi. */
    const trialOption = document.querySelector('#category option[value="trial"]');
    if (trialOption) { trialOption.disabled = true; trialOption.hidden = true; }
    const category = document.getElementById('category');
    if (category && category.value === 'trial') {
      category.value = '';
      category.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (ctaEl) ctaEl.classList.add('is-hidden');
    applyClosedMeta();
    applyI18n();
  }

  function fetchRecruiting() {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : null;
    return fetch(RECRUITMENT_URL + '?t=' + Date.now(), {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      ...(ctrl ? { signal: ctrl.signal } : {})
    })
      .then(r => (r.ok ? r.json() : null))
      .then(data => { recruitingState.open = !(data && data.recruiting_players === false); })
      .catch(() => { recruitingState.open = true; })
      .finally(() => {
        if (timer) clearTimeout(timer);
        recruitingState.resolved = true;
        document.documentElement.dataset.recruiting = recruitingState.open ? 'open' : 'closed';
        if (document.readyState !== 'loading') applyRecruitingDom();
        else document.addEventListener('DOMContentLoaded', applyRecruitingDom);
        document.dispatchEvent(new CustomEvent('yc:recruiting', { detail: recruitingState.open }));
      });
  }
  const recruitingReady = fetchRecruiting();

  /* ---------- header + footer ---------- */
  const CONTACT = 'contact.html';
  const TRIAL = 'contact.html?type=trial';
  function headerHtml(active) {
    const on = k => (active === k ? ' active' : '');
    const grp = ks => (ks.includes(active) ? ' active' : '');
    const item = (href, key, k) => `<a href="${href}" class="${on(k)}" data-i18n="${key}"></a>`;
    return `<header class="header">
  <div class="top-bar"><div class="container top-bar-container">
    <div class="top-bar-social">
      <a href="https://x.com/yokohamacalcio" target="_blank" rel="noopener" aria-label="X"><i class="fab fa-x-twitter"></i></a>
      <a href="https://instagram.com/yokohamacalcio" target="_blank" rel="noopener" aria-label="Instagram"><i class="fab fa-instagram"></i></a>
      <a href="https://www.threads.net/@yokohamacalcio" target="_blank" rel="noopener" aria-label="Threads"><i class="fab fa-threads"></i></a>
      <a href="https://youtube.com/@yokohamacalcio?si=NBPkZ0qFxFVrOIof" target="_blank" rel="noopener" aria-label="YouTube"><i class="fab fa-youtube"></i></a>
    </div>
    <div class="lang-switcher">
      <button class="lang-btn" data-lang="ja">JP</button><span class="lang-divider">|</span>
      <button class="lang-btn" data-lang="it">IT</button><span class="lang-divider">|</span>
      <button class="lang-btn" data-lang="en">EN</button>
    </div>
  </div></div>
  <div class="main-header-bar"><div class="container header-container">
    <div class="logo-title">
      <a href="index.html"><img src="./immagini/logo.png?v=2" alt="Yokohama Calcio" class="logo"></a>
      <a href="index.html" class="brand-name"><span>YOKOHAMA</span><span class="brand-sub">CALCIO</span></a>
    </div>
    <div class="desktop-nav-wrapper"><nav class="main-nav" aria-label="Main">
      <div class="nav-item dropdown">
        <span class="dropdown-toggle${grp(['about','gallery','sponsors'])}" role="button" tabindex="0" aria-haspopup="true" aria-expanded="false"><span data-i18n="nav.about_group"></span> <i class="fas fa-chevron-down nav-arrow"></i></span>
        <div class="dropdown-menu">${item('about.html', 'nav.about', 'about')}${item('gallery.html', 'nav.gallery', 'gallery')}${item('sponsors.html', 'nav.sponsors', 'sponsors')}</div>
      </div>
      <div class="nav-item dropdown">
        <span class="dropdown-toggle${grp(['players', 'stats'])}" role="button" tabindex="0" aria-haspopup="true" aria-expanded="false"><span data-i18n="nav.team_group"></span> <i class="fas fa-chevron-down nav-arrow"></i></span>
        <div class="dropdown-menu">${item('players.html', 'nav.players', 'players')}${item('stats.html', 'nav.stats', 'stats')}</div>
      </div>
      ${item('matches.html', 'nav.matches', 'matches')}
      <div class="nav-item dropdown">
        <span class="dropdown-toggle${grp(['join', 'faq', 'contact'])}" role="button" tabindex="0" aria-haspopup="true" aria-expanded="false"><span data-i18n="nav.join"></span> <i class="fas fa-chevron-down nav-arrow"></i></span>
        <div class="dropdown-menu">${item('join.html', 'nav.join_info', 'join')}${item('faq.html', 'nav.faq', 'faq')}${item(TRIAL + '#training', 'nav.trial', 'contact')}</div>
      </div>
      <a href="index.html#shop" data-i18n="nav.shop"></a>
      <a href="${CONTACT}" class="nav-cta-btn" data-i18n="nav.cta"></a>
    </nav></div>
    <button class="mobile-menu-toggle" aria-label="Menu"><i class="fas fa-bars"></i></button>
  </div></div>
  <nav class="mobile-nav hidden"><div class="mobile-nav-content">
    <div class="mobile-nav-header">
      <div class="logo-title" style="margin:0"><span class="brand-name">YOKOHAMA <span class="brand-sub">CALCIO</span></span></div>
      <button class="mobile-nav-close" aria-label="Close"><i class="fas fa-times"></i></button>
    </div>
    <a href="index.html" class="mobile-link${on('home')}"><i class="fas fa-home menu-icon"></i> <span data-i18n="nav.home"></span></a>
    <div class="mobile-dropdown-group">
      <button class="mobile-dropdown-toggle"><div class="mobile-dropdown-toggle-left"><i class="fas fa-flag menu-icon"></i><span data-i18n="nav.about_group"></span></div><i class="fas fa-chevron-down mobile-arrow" style="color:#87ceeb"></i></button>
      <div class="mobile-submenu hidden"><a href="about.html" class="mobile-link sub${on('about')}" data-i18n="nav.about"></a><a href="gallery.html" class="mobile-link sub${on('gallery')}" data-i18n="nav.gallery"></a><a href="sponsors.html" class="mobile-link sub${on('sponsors')}" data-i18n="nav.sponsors"></a></div>
    </div>
    <div class="mobile-dropdown-group">
      <button class="mobile-dropdown-toggle"><div class="mobile-dropdown-toggle-left"><i class="fas fa-shield-alt menu-icon"></i><span data-i18n="nav.team_group"></span></div><i class="fas fa-chevron-down mobile-arrow" style="color:#87ceeb"></i></button>
      <div class="mobile-submenu hidden"><a href="players.html" class="mobile-link sub${on('players')}" data-i18n="nav.players"></a><a href="stats.html" class="mobile-link sub${on('stats')}" data-i18n="nav.stats"></a></div>
    </div>
    <a href="matches.html" class="mobile-link${on('matches')}"><i class="fas fa-calendar-alt menu-icon"></i> <span data-i18n="nav.matches"></span></a>
    <div class="mobile-dropdown-group">
      <button class="mobile-dropdown-toggle"><div class="mobile-dropdown-toggle-left"><i class="fas fa-running menu-icon"></i><span data-i18n="nav.join"></span></div><i class="fas fa-chevron-down mobile-arrow" style="color:#87ceeb"></i></button>
      <div class="mobile-submenu hidden"><a href="join.html" class="mobile-link sub${on('join')}" data-i18n="nav.join_info"></a><a href="faq.html" class="mobile-link sub${on('faq')}" data-i18n="nav.faq"></a><a href="${TRIAL}#training" class="mobile-link sub${on('contact')}" data-i18n="nav.trial"></a></div>
    </div>
    <a href="index.html#shop" class="mobile-link"><i class="fas fa-shopping-bag menu-icon"></i> <span data-i18n="nav.shop"></span></a>
    <div class="mobile-cta-wrapper"><a href="${CONTACT}" class="mobile-cta-btn"><i class="fas fa-envelope"></i> <span data-i18n="nav.cta"></span></a></div>
  </div></nav>
</header>`;
  }
  const footerHtml = () => `<button id="scrollToTopBtn" aria-label="Back to top"><i class="fas fa-chevron-up"></i></button>
<footer class="footer"><div class="container footer-grid">
  <div class="footer-brand">
    <div class="footer-logo"><img src="./immagini/logo.png?v=2" alt="Yokohama Calcio" width="44" height="44"><strong>YOKOHAMA <span>CALCIO</span></strong></div>
    <p data-i18n="footer.tagline"></p>
    <div class="footer-social">
      <a href="https://x.com/yokohamacalcio" target="_blank" rel="noopener" aria-label="X"><i class="fab fa-x-twitter"></i></a>
      <a href="https://instagram.com/yokohamacalcio" target="_blank" rel="noopener" aria-label="Instagram"><i class="fab fa-instagram"></i></a>
      <a href="https://www.threads.net/@yokohamacalcio" target="_blank" rel="noopener" aria-label="Threads"><i class="fab fa-threads"></i></a>
      <a href="https://youtube.com/@yokohamacalcio?si=NBPkZ0qFxFVrOIof" target="_blank" rel="noopener" aria-label="YouTube"><i class="fab fa-youtube"></i></a>
    </div>
  </div>
  <div class="footer-col"><h4 data-i18n="nav.about_group"></h4><a href="about.html" data-i18n="nav.about"></a><a href="gallery.html" data-i18n="nav.gallery"></a><a href="sponsors.html" data-i18n="nav.sponsors"></a><a href="index.html#shop" data-i18n="nav.shop"></a></div>
  <div class="footer-col"><h4 data-i18n="nav.team_group"></h4><a href="players.html" data-i18n="nav.players"></a><a href="stats.html" data-i18n="nav.stats"></a><a href="matches.html" data-i18n="nav.matches"></a></div>
  <div class="footer-col"><h4 data-i18n="nav.join"></h4><a href="join.html" data-i18n="nav.join_info"></a><a href="faq.html" data-i18n="nav.faq"></a><a href="${TRIAL}#training" data-i18n="nav.trial"></a><a href="privacy.html" data-i18n="footer.privacy"></a></div>
</div><p class="footer-copy">&copy; <span id="currentYear"></span> Yokohama Calcio. All Rights Reserved.</p></footer>`;

  function insert(html) {
    const s = document.currentScript;
    if (s) s.insertAdjacentHTML('beforebegin', html); else document.body.insertAdjacentHTML('afterbegin', html);
  }
  const mountHeader = active => insert(headerHtml(active));
  const mountFooter = () => insert(footerHtml());

  /* ---------- menu, scroll-top, CTA ---------- */
  function initMenus() {
    const items = Array.from(document.querySelectorAll('.main-nav .nav-item.dropdown'));
    const setOpen = (item, open) => { item.classList.toggle('open', open); const tg = item.querySelector('.dropdown-toggle'); if (tg) tg.setAttribute('aria-expanded', open ? 'true' : 'false'); };
    items.forEach(item => {
      const tg = item.querySelector('.dropdown-toggle');
      tg.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); items.forEach(d => { if (d !== item) setOpen(d, false); }); setOpen(item, !item.classList.contains('open')); });
      item.addEventListener('mouseleave', () => setOpen(item, false));
      tg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg.click(); } if (e.key === 'Escape') setOpen(item, false); });
    });
    document.addEventListener('click', e => { if (!e.target.closest('.main-nav .nav-item.dropdown')) items.forEach(d => setOpen(d, false)); });

    const btn = document.querySelector('.mobile-menu-toggle'), nav = document.querySelector('.mobile-nav');
    if (!btn || !nav) return;
    const icon = btn.querySelector('i');
    const close = () => { nav.classList.add('hidden'); icon.classList.add('fa-bars'); icon.classList.remove('fa-times'); btn.setAttribute('aria-expanded', 'false'); };
    const open = () => { nav.classList.remove('hidden'); icon.classList.remove('fa-bars'); icon.classList.add('fa-times'); btn.setAttribute('aria-expanded', 'true'); };
    btn.addEventListener('click', e => { e.stopPropagation(); nav.classList.contains('hidden') ? open() : close(); });
    nav.querySelectorAll('.mobile-dropdown-group').forEach(g => {
      const tg = g.querySelector('.mobile-dropdown-toggle'), sub = g.querySelector('.mobile-submenu');
      tg.addEventListener('click', e => { e.stopPropagation(); sub.classList.toggle('hidden'); const a = tg.querySelector('.mobile-arrow'); a.classList.toggle('fa-chevron-down'); a.classList.toggle('fa-chevron-up'); });
    });
    nav.querySelectorAll('.mobile-link, .mobile-cta-btn').forEach(l => l.addEventListener('click', close));
    nav.querySelector('.mobile-nav-close').addEventListener('click', close);
    nav.addEventListener('click', e => { if (!e.target.closest('.mobile-nav-content')) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !nav.classList.contains('hidden')) close(); });
  }
  function initScrollTop() {
    const b = document.getElementById('scrollToTopBtn'); if (!b) return;
    const check = () => b.classList.toggle('show', window.scrollY > 300);
    window.addEventListener('scroll', check, { passive: true }); check();
    b.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  let ctaEl = null;
  function renderCta() { if (ctaEl) ctaEl.querySelector('span').textContent = t('cta.trial'); }
  function initCta() {
    if (/\/contact(\.html)?\/?$/.test(location.pathname)) return;
    ctaEl = document.createElement('a');
    ctaEl.className = 'floating-cta is-hidden'; ctaEl.href = TRIAL + '#training';
    ctaEl.innerHTML = '<i class="fas fa-paper-plane" aria-hidden="true"></i><span></span>';
    document.body.appendChild(ctaEl);
    renderCta();

    let inContact = false, inFooter = false;
    const check = () => {
      const shouldHide = !isRecruiting() || (window.scrollY <= 300) || inContact || inFooter;
      ctaEl.classList.toggle('is-hidden', shouldHide);
    };

    const c = document.getElementById('contact');
    if (c && 'IntersectionObserver' in window) {
      new IntersectionObserver(es => { inContact = es[0].isIntersecting; check(); }).observe(c);
    }
    const f = document.querySelector('footer, .footer');
    if (f && 'IntersectionObserver' in window) {
      new IntersectionObserver(es => { inFooter = es[0].isIntersecting; check(); }, { rootMargin: '0px 0px 80px 0px' }).observe(f);
    }

    window.addEventListener('scroll', check, { passive: true });
    check();
  }

  function boot(cfg) {
    state.cfg = cfg || {};
    const run = () => {
      initAnalytics(); initMenus(); initScrollTop(); initCta();
      const y = document.getElementById('currentYear'); if (y) y.textContent = new Date().getFullYear();
      document.querySelectorAll('.lang-btn').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));
      setLang(state.lang);
    };
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', run) : run();
  }

  function emitLang(l) { if (!LANGS.includes(l)) return; state.lang = l; store('preferred_lang', l); document.documentElement.lang = l; localizeAria(); renderCta(); document.dispatchEvent(new CustomEvent('yc:langchange', { detail: l })); }
  function legacyInit() { initAnalytics(); initMenus(); initScrollTop(); initCta(); const y = document.getElementById('currentYear'); if (y) y.textContent = new Date().getFullYear(); }

  global.YC = { getInitialLang: () => state.lang, emitLang, setLanguage: emitLang, init: legacyInit, LANGS, lang, t, register, setLang, applyI18n, mountHeader, mountFooter, boot, track, ANALYTICS, isRecruiting, recruitingReady, cleanStr, escapeHtml, todayJST, fetchJson };
})(window);
