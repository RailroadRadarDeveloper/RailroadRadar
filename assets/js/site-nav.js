/* Seasonal brand mark: show the supplied holiday logo during the winter holiday window. */
(function () {
  var now = new Date(), month = now.getMonth(), day = now.getDate();
  /* Keep the admin dashboard on the standard brand mark, even during holiday season. */
  if ((location.pathname || '').replace(/\/+$/, '') === '/admin.html') return;
  var holiday = (month === 10 && day >= 20) || (month === 11 && day <= 25);
  if (!holiday) return;
  var src = 'https://i.postimg.cc/Zn0pW0CS/Railroad-Radar-Holiday-Logo.png';
  function apply() {
    document.querySelectorAll('.header-logo, .header-logo-link img, .header-brand img, header img[src="/assets/logo.png"]').forEach(function (img) {
      if (img.dataset.rrHolidayLogo === '1') return;
      img.dataset.rrHolidayLogo = '1';
      img.classList.add('rr-holiday-logo');
      img.src = src;
      img.alt = 'RailroadRadar Holiday Logo';
    });
    if (!document.getElementById('rr-holiday-logo-size')) {
      var sizeStyle = document.createElement('style');
      sizeStyle.id = 'rr-holiday-logo-size';
      sizeStyle.textContent = '.header-logo.rr-holiday-logo{height:36px;max-width:min(240px,48vw)}@media(max-width:560px){.header-logo.rr-holiday-logo{height:29px;max-width:min(220px,48vw)}}';
      document.head.appendChild(sizeStyle);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply, { once: true });
  else apply();
})();
(function () {
  var links = [
    { id: 'map', href: '/map/', label: 'Live Map' },
    { id: 'timetables', href: '/timetables/', label: 'Timetables' },
    { id: 'mytrips', href: '/mytrips/', label: 'MyTrips' },
    { id: 'roster', href: '/roster/', label: 'Roster' },
    { id: 'reports', href: '/reports/', label: 'Reports' },
    { id: 'press', href: '/press/', label: 'Press' },
    { id: 'survey', href: '/survey/', label: 'Survey' }
  ];
  function current() {
    var path = location.pathname.replace(/\/index\.html$/, '/');
    if (path.indexOf('/notifications') === 0) return 'notifications';
    if (path.indexOf('/mytrips') === 0 || document.documentElement.classList.contains('rr-mytrips-page')) return 'mytrips';
    if (path.indexOf('/favorites') === 0) return 'favorites';
    if (path.indexOf('/roster') === 0) return 'roster';
    if (path.indexOf('/reports') === 0) return 'reports';
    if (path.indexOf('/press') === 0) return 'press';
    if (path.indexOf('/survey') === 0) return 'survey';
    if (path.indexOf('/timetables') === 0) return 'timetables';
    if (path.indexOf('/map/') === 0 || path === '/map') return 'map';
    return '';
  }
  /* Display theme: 'device' (default, follows prefers-color-scheme), 'light' or 'dark'.
     Stored in localStorage as rr_theme (no value = device); only MyTrips has a dark style so far. */
  var THEME_KEY = 'rr_theme';
  var darkMq = null;
  try { darkMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null; } catch (_) {}
  function getTheme() {
    try {
      var v = localStorage.getItem(THEME_KEY);
      return v === 'dark' || v === 'light' ? v : 'device';
    } catch (_) { return 'device'; }
  }
  function isDark(theme) {
    if (theme === 'dark') return true;
    if (theme === 'light') return false;
    return !!(darkMq && darkMq.matches);
  }
  function applyTheme(theme) {
    document.documentElement.classList.toggle('rr-theme-dark', isDark(theme));
    document.querySelectorAll('.rr-theme-pick [data-rr-theme]').forEach(function (b) {
      var on = b.getAttribute('data-rr-theme') === theme;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.classList.toggle('is-active', on);
    });
  }
  function setTheme(theme) {
    theme = theme === 'dark' || theme === 'light' ? theme : 'device';
    try {
      if (theme === 'device') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, theme);
    } catch (_) {}
    applyTheme(theme);
    try { window.dispatchEvent(new CustomEvent('rr-theme-change', { detail: { theme: theme } })); } catch (_) {}
  }
  window.rrSetTheme = setTheme;
  window.rrGetTheme = getTheme;
  function themePicker() {
    var wrap = document.createElement('div');
    wrap.className = 'rr-theme-pick';
    wrap.innerHTML = '<span class="rr-theme-pick-label" id="rr-theme-label-' + Math.random().toString(36).slice(2, 7) + '">Theme</span>' +
      '<div class="rr-theme-pick-opts" role="radiogroup">' +
      '<button type="button" role="radio" data-rr-theme="device">Device</button>' +
      '<button type="button" role="radio" data-rr-theme="light">Light</button>' +
      '<button type="button" role="radio" data-rr-theme="dark">Dark</button></div>';
    wrap.querySelector('.rr-theme-pick-opts').setAttribute('aria-labelledby', wrap.firstChild.id);
    wrap.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var b = ev.target.closest('[data-rr-theme]');
      if (b) setTheme(b.getAttribute('data-rr-theme'));
    });
    return wrap;
  }
  function addThemePicker(panel) {
    if (!panel || panel.querySelector('.rr-theme-pick')) return;
    panel.appendChild(themePicker());
    applyTheme(getTheme());
  }
  window.addEventListener('storage', function (ev) { if (ev.key === THEME_KEY) applyTheme(getTheme()); });
  // Device mode follows the OS setting live.
  if (darkMq) {
    var onOsTheme = function () { if (getTheme() === 'device') applyTheme('device'); };
    if (darkMq.addEventListener) darkMq.addEventListener('change', onOsTheme);
    else if (darkMq.addListener) darkMq.addListener(onOsTheme);
  }
  function ensureStyle() {
    if (!document.getElementById('rr-report-mobile-css')) {
      var link = document.createElement('link');
      link.id = 'rr-report-mobile-css';
      link.rel = 'stylesheet';
      link.href = '/assets/css/report-mobile.css?v=cb17bf015d';
      document.head.appendChild(link);
    }
    if (!document.getElementById('rr-greeting-font')) {
      var gs = document.createElement('style');
      gs.id = 'rr-greeting-font';
      gs.textContent = '.banner h1.is-greeting{font-family:"Google Sans",Roboto,Arial,sans-serif!important;font-weight:700!important;letter-spacing:normal!important}';
      document.head.appendChild(gs);
    }
    if (document.getElementById('rr-site-nav-style')) return;
    var style = document.createElement('style');
    style.id = 'rr-site-nav-style';
    style.textContent = [
      '.rr-site-nav{display:flex;align-items:center;gap:4px;margin-left:12px;min-width:0}',
      '.rr-site-nav a{color:#fff;text-decoration:none;font:700 13px/1 Arial,sans-serif;padding:8px 8px;border-radius:6px;white-space:nowrap}',
      '.rr-site-nav a:hover,.rr-site-nav a[aria-current="page"]{background:rgba(255,255,255,.14)}', '@media (max-width:980px){.rr-site-nav{display:none !important}.rr-page-menu{display:block}.rr-page-menu-btn{background:#fff;color:#07093e;border:0;padding:6px 10px;font:700 12px/1 Arial,sans-serif;cursor:pointer}.rr-page-menu-panel{position:absolute;top:calc(100% + 8px);right:0;min-width:180px;background:#07093e;border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:6px;display:flex;flex-direction:column;gap:4px;z-index:10020}.rr-page-menu-panel[hidden]{display:none}.rr-page-menu-panel a{color:#fff;text-decoration:none;font:700 13px/1 Arial,sans-serif;padding:8px 10px;border-radius:6px}.rr-page-menu-panel a:hover,.rr-page-menu-panel a[aria-current="page"]{background:rgba(255,255,255,.14)}} @media (min-width:981px){.rr-page-menu{display:none}}',
      '.header-logo{height:43px!important;max-width:min(270px,56vw)!important;width:auto;display:block}',
      '.header .wordmark{height:36px}',
      '@media(max-width:560px){.header-logo{height:36px!important;max-width:min(216px,54vw)!important}}',
      '.header-tools{position:relative}',
      '.rr-notifications-btn{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:46px;height:38px;margin:0 5px 0 0;padding:0;border:0;border-radius:8px;background:transparent;cursor:pointer;line-height:0}',
      '.rr-notifications-overlay{position:fixed;inset:0;z-index:20000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(4,8,30,.62);backdrop-filter:blur(3px)}',
      '.rr-notifications-overlay[hidden]{display:none}',
      '.rr-notifications-dialog{position:relative;width:min(560px,calc(100vw - 24px));height:min(680px,calc(100dvh - 40px));overflow:hidden;border:1px solid rgba(255,255,255,.3);border-radius:16px;background:#f3f5fa;box-shadow:0 24px 70px rgba(0,0,0,.38)}',
      '.rr-notifications-dialog iframe{display:block;width:100%;height:100%;border:0;background:#f3f5fa}',
      '.rr-notifications-dialog.is-empty{height:min(340px,calc(100dvh - 32px))}',
      '.rr-notifications-close{position:absolute;top:10px;right:10px;z-index:2;width:34px;height:34px;border:0;border-radius:50%;background:#07093e;color:#fff;font:700 22px/1 Arial,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.2)}',
      '@media(max-width:560px){.rr-notifications-overlay{padding:8px}.rr-notifications-dialog{width:100%;height:calc(100dvh - 16px);border-radius:13px}}',
      '@media(max-width:560px){.rr-notifications-dialog.is-empty{height:min(340px,calc(100dvh - 16px))}}',
      '.rr-notifications-btn img{display:block;width:100%;height:100%;max-width:46px;max-height:38px;object-fit:contain}',
      '.rr-notifications-btn[hidden]{display:none!important}',
      '@media(max-width:560px){.rr-notifications-btn{width:39px;height:34px;margin-right:3px}.rr-notifications-btn img{max-width:39px;max-height:34px}}',
      '#btn-admin-header{display:none;align-items:center;justify-content:center;flex:none;margin-left:6px;padding:5px;border:0;border-radius:8px;background:transparent;color:#fff;text-decoration:none;cursor:pointer}',
      '#btn-admin-header.is-visible{display:inline-flex!important}',
      '#btn-admin-header img{display:block;max-width:28px;max-height:31px}',
      '.rr-admin-button-label{display:none}',
      '@media(max-width:980px){.header-account-menu #btn-admin-header.is-visible{display:flex!important;align-items:center;justify-content:flex-start;gap:10px;width:100%;box-sizing:border-box;min-height:40px;margin:4px 0 0;padding:10px 12px;border:0;border-top:1px solid rgba(255,255,255,.16);border-radius:8px;background:transparent;color:#fff;text-decoration:none;font:600 13px/1.25 "Google Sans",Roboto,Arial,sans-serif}.header-account-menu #btn-admin-header img{width:20px;height:22px;object-fit:contain}.header-account-menu #btn-admin-header .rr-admin-button-label{display:inline}.header-admin-btn.is-visible{display:inline-flex!important}}',
      '@media(max-width:980px){#header-admin-badge,.admin-badge-icon,.rr-global-verified-badge{display:none!important}}',
      '.header-tools-panel{position:absolute;top:calc(100% + 8px);right:0;min-width:210px;background:#07093e;border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:6px;z-index:10020;display:flex;flex-direction:column;gap:4px}',
      '.header-tools-panel[hidden]{display:none}',
      '.header-tools-panel .header-auth-btn{width:100%;box-sizing:border-box;margin:0;justify-content:flex-start;text-align:left}',
      'html.rr-mytrips-page #btn-report-train-menu{display:none !important}',
      '.rr-theme-pick{display:flex;flex-direction:column;gap:6px;padding:8px 6px 4px;margin-top:2px;border-top:1px solid rgba(255,255,255,.14)}',
      '.rr-theme-pick:first-child{border-top:0;margin-top:0}',
      '.rr-theme-pick-label{color:rgba(255,255,255,.72);font:500 12px/1 "Google Sans",Roboto,Arial,sans-serif}',
      '.rr-theme-pick-opts{display:flex;border:1px solid rgba(255,255,255,.7);border-radius:4px;overflow:hidden}',
      '.rr-theme-pick-opts button{flex:1;height:32px;margin:0;border:0;border-radius:0;background:transparent;color:#fff;font:600 13px/1 "Google Sans",Roboto,Arial,sans-serif;cursor:pointer;padding:0 10px;white-space:nowrap}',
      '.rr-theme-pick-opts button+button{border-left:1px solid rgba(255,255,255,.7)}',
      '.rr-theme-pick-opts button:hover{background:rgba(255,255,255,.1)}',
      '.rr-theme-pick-opts button.is-active{background:#fff;color:#07093e}',
      '.rr-theme-pick-opts button:focus-visible{outline:2px solid #8fd3ff;outline-offset:-2px}',
      /* Navigation refresh: preserve the RailroadRadar navy/white palette while giving links and menus clearer hierarchy. */
      '.rr-site-nav{gap:6px;margin-left:16px}',
      '.rr-site-nav a{padding:10px 11px;border-radius:8px;font:600 13px/1 "Google Sans",Roboto,Arial,sans-serif;transition:background .16s ease,color .16s ease}',
      '.rr-site-nav a:hover{background:rgba(255,255,255,.12)}',
      '.rr-site-nav a[aria-current="page"]{background:rgba(255,255,255,.2);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}',
      '.header-tools-panel,.rr-page-menu-panel{min-width:250px;max-width:min(340px,calc(100vw - 16px));max-height:calc(100vh - 76px);max-height:calc(100dvh - 76px);overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:9px;background:#090d48;border:1px solid rgba(255,255,255,.2);border-radius:12px;box-shadow:0 14px 36px rgba(0,0,0,.3);gap:5px}',
      '.header-tools-panel .header-auth-btn,.rr-page-menu-panel a{display:flex;align-items:center;min-height:40px;box-sizing:border-box;padding:10px 12px;border:0;border-radius:8px;background:transparent;color:#fff!important;text-decoration:none;text-align:left;font:600 13px/1.25 "Google Sans",Roboto,Arial,sans-serif;transition:background .15s ease}',
      '.header-tools-panel .header-auth-btn *,.rr-page-menu-panel a *{color:inherit!important}',
      '.header-tools-panel .header-auth-btn:not(#btn-report-train-menu):not(:hover),.header-tools-panel .header-auth-btn:not(#btn-report-train-menu):not(:hover) *{color:#fff!important}',
      '.header-tools-panel .header-auth-btn:hover,.rr-page-menu-panel a:hover,.rr-page-menu-panel a[aria-current="page"]{background:rgba(255,255,255,.12)}',
      '.header-tools-panel .rr-mobile-nav{gap:3px;padding-bottom:7px;margin-bottom:3px;border-bottom:1px solid rgba(255,255,255,.16)}',
      '.header-tools-panel .rr-menu-legal{gap:3px;padding-top:8px;margin-top:4px;border-top:1px solid rgba(255,255,255,.16)}',
      '.header-tools-panel #btn-report-train-menu{background:#fff;color:#07093e;justify-content:center;font-weight:700}',
      '.header-tools-panel #btn-report-train-menu:hover{background:#e8eaf0}',
      '.header-tools-panel #btn-specials-header{color:#fff!important}',
      '.rr-page-menu-btn,.header-tools #btn-header-tools{min-height:36px;padding:8px 13px;border:1px solid rgba(255,255,255,.38);border-radius:8px;background:rgba(255,255,255,.1);color:#fff;font:650 12px/1 "Google Sans",Roboto,Arial,sans-serif;transition:background .15s ease}',
      '.rr-page-menu-btn:hover,.header-tools #btn-header-tools:hover{background:rgba(255,255,255,.2)}',
      '.rr-page-menu-btn{display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:0 11px;border:0;border-radius:8px;background:#fff;color:#07093e;font:700 11px/1 "Google Sans",Roboto,Arial,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.16);transition:background .15s ease}',
      '.rr-page-menu-btn:hover{background:#e8eaf0}',
      '@media(max-width:980px){.header-tools-panel{right:0;top:calc(100% + 9px)}}',
      '@media(max-width:420px){.header-tools-panel{min-width:230px}}',
      '@media (max-width:760px){.rr-site-nav{gap:0;margin-left:6px}.rr-site-nav a{font-size:12px;padding:7px 6px}}'
    ].join('');
    document.head.appendChild(style);
  }
  function navHtml() {
    var here = current();
    return '<nav class="rr-site-nav" aria-label="RailroadRadar">' + links.map(function (link) {
      return '<a href="' + link.href + '"' + (link.id === here ? ' aria-current="page"' : '') + '>' + link.label + '</a>';
    }).join('') + '</nav>';
  }

  function ensureNotificationsButton() {
    var header = document.querySelector('.header') || document.querySelector('header');
    if (!header) return;
    var right = header.querySelector('.header-right') || header;
    var b = document.getElementById('rr-notifications-button');
    if (!b) {
      b = document.createElement('button');
      b.id = 'rr-notifications-button';
      b.className = 'rr-notifications-btn';
      b.type = 'button';
      b.hidden = true;
      b.title = 'Notifications';
      b.setAttribute('aria-label', 'Notifications');
      b.innerHTML = '<img src="https://i.postimg.cc/zGVrx96c/My-Trips.png" alt="" width="46" height="38">';
    }
    if (b.parentNode !== right) right.insertBefore(b, right.firstChild);
    if (!document.getElementById('rr-notifications-overlay')) {
      var overlay = document.createElement('div');
      overlay.id = 'rr-notifications-overlay';
      overlay.className = 'rr-notifications-overlay';
      overlay.hidden = true;
      overlay.innerHTML = '<section class="rr-notifications-dialog" role="dialog" aria-modal="true" aria-label="Notifications"><button type="button" class="rr-notifications-close" aria-label="Close notifications">×</button><iframe title="Notifications inbox" loading="lazy"></iframe></section>';
      document.body.appendChild(overlay);
      var frame = overlay.querySelector('iframe');
      window.addEventListener('message', function (ev) { if (ev.source !== frame.contentWindow || !ev.data || ev.data.type !== 'rr-notifications-size') return; overlay.querySelector('.rr-notifications-dialog').classList.toggle('is-empty', !!ev.data.empty); });
      var close = function () { overlay.hidden = true; document.body.style.overflow = ''; b.setAttribute('aria-expanded', 'false'); };
      b.addEventListener('click', function () {
        overlay.hidden = false;
        document.body.style.overflow = 'hidden';
        b.setAttribute('aria-expanded', 'true');
        if (!frame.dataset.loaded) { frame.src = '/notifications/?popup=1'; frame.dataset.loaded = '1'; }
        overlay.querySelector('.rr-notifications-close').focus();
      });
      overlay.querySelector('.rr-notifications-close').addEventListener('click', close);
      overlay.addEventListener('click', function (ev) { if (ev.target === overlay) close(); });
      document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !overlay.hidden) close(); });
    }
  }

  // Shared account-status controls: keep admin access and verified status consistent on every page
  // that loads the global site navigation.
  function ensureGlobalAccountActions() {
    var BOOTSTRAP_ADMINS = ['turokerr@gmail.com', 'railroadradar@gmail.com'];
    var cfg = {
      apiKey: 'AIzaSyBCXgIwkKHBrNfs4-0T0L9LQNb6GP-37Qs',
      authDomain: 'railroadradar-accounts.firebaseapp.com',
      projectId: 'railroadradar-accounts',
      storageBucket: 'railroadradar-accounts.firebasestorage.app',
      messagingSenderId: '896370923309',
      appId: '1:896370923309:web:594b0a20d3b1c6822e65a4'
    };
    function norm(v) { return String(v || '').trim().toLowerCase(); }
    function loadScript(src) {
      return new Promise(function(resolve, reject) {
        var s = document.createElement('script');
        s.src = src; s.async = true;
        s.onload = resolve; s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    function loadFirebase() {
      var base = 'https://www.gstatic.com/firebasejs/10.14.0/';
      var p = Promise.resolve();
      if (typeof firebase === 'undefined') p = p.then(function() { return loadScript(base + 'firebase-app-compat.js'); });
      p = p.then(function() {
        if (!firebase.auth) return loadScript(base + 'firebase-auth-compat.js');
      }).then(function() {
        if (!firebase.firestore) return loadScript(base + 'firebase-firestore-compat.js');
      }).then(function() {
        if (!firebase.apps.length) firebase.initializeApp(cfg);
        return firebase;
      });
      return p;
    }
    // One admins/verifiedReporters doc per tab session, shared with rr-fs-cache.js when that file is loaded.
    function sessionDoc(key, run) {
      if (window.rrFsCache && window.rrFsCache.doc) return window.rrFsCache.doc(key, 0, run, { session: true });
      var storageKey = 'rrFsSess:' + key;
      try {
        var raw = sessionStorage.getItem(storageKey);
        if (raw) {
          var hit = JSON.parse(raw);
          if (hit && hit.doc) {
            var data = hit.doc.data || {};
            return Promise.resolve({ id: hit.doc.id || '', exists: !!hit.doc.exists, data: function () { return data; } });
          }
        }
      } catch (_) {}
      return Promise.resolve().then(run).then(function (snap) {
        var row = { id: snap && snap.id, exists: !!(snap && snap.exists), data: (snap && snap.exists && snap.data) ? (snap.data() || {}) : {} };
        try { sessionStorage.setItem(storageKey, JSON.stringify({ at: Date.now(), doc: row })); } catch (_) {}
        return snap;
      });
    }
    function addVerifiedMark() {
      var targets = [
        document.getElementById('header-account-name-text')
      ].filter(Boolean);
      targets.forEach(function(target) {
        var host = target.parentNode || target;
        // Keep the badge immediately after the account name, never at the end
        // of the header where points, controls, or other elements can separate it.
        var mark = document.getElementById('header-admin-badge') || host.querySelector('.rr-global-verified-badge');
        if (!mark) {
          mark = document.createElement('img');
          mark.className = 'rr-global-verified-badge';
          mark.src = '/assets/admin-badge.png';
          mark.width = 13; mark.height = 13;
          mark.style.cssText = 'display:none;vertical-align:middle;margin-left:0;width:13px;height:13px;';
          host.appendChild(mark);
        }
        mark.alt = 'Verified reporter';
        mark.title = 'Verified reporter';
        mark.classList.add('verified-badge-icon', 'is-visible');
        mark.style.cssText = 'display:inline-block;vertical-align:middle;margin-left:0;width:13px;height:13px;flex:none;';
        if (target.nextElementSibling !== mark) target.insertAdjacentElement('afterend', mark);
      });
      var homeMark = document.querySelector('.home-user-badge');
      if (homeMark) homeMark.hidden = true;
    }
    function clearVerifiedMark() {
      document.querySelectorAll('.rr-global-verified-badge').forEach(function(mark) { mark.style.display = 'none'; });
      var homeMark = document.querySelector('.home-user-badge');
      if (homeMark) homeMark.hidden = true;
    }
    var adminButtonHome = null;
    var adminButtonHomeNext = null;
    function syncAdminButtonPlacement() {
      var b = document.getElementById('btn-admin-header');
      var menu = document.getElementById('header-account-menu');
      if (!b || !adminButtonHome) return;
      var mobile = window.matchMedia && window.matchMedia('(max-width:980px)').matches;
      if (mobile && menu && b.parentNode !== menu) menu.appendChild(b);
      else if (!mobile && b.parentNode !== adminButtonHome) {
        if (adminButtonHomeNext && adminButtonHomeNext.parentNode === adminButtonHome) adminButtonHome.insertBefore(b, adminButtonHomeNext);
        else adminButtonHome.appendChild(b);
      }
    }
    function ensureAdminButton() {
      var header = document.querySelector('.header') || document.querySelector('header');
      if (!header) return;
      var b = document.getElementById('btn-admin-header');
      if (!b) {
        var right = header.querySelector('.header-right') || header;
        b = document.createElement('a');
        b.id = 'btn-admin-header';
        b.className = 'header-admin-btn';
        b.href = '/admin.html';
        b.title = 'Admin dashboard';
        b.setAttribute('aria-label', 'Admin dashboard');
        b.style.display = 'none';
        b.innerHTML = '<img src="/assets/icons/admin-dashboard.png" alt="" width="28" height="31"><span class="rr-admin-button-label">Admin Dashboard</span>';
        right.appendChild(b);
      } else if (!b.querySelector('.rr-admin-button-label')) {
        b.insertAdjacentHTML('beforeend', '<span class="rr-admin-button-label">Admin Dashboard</span>');
      }
      if (!adminButtonHome) {
        adminButtonHome = b.parentNode;
        adminButtonHomeNext = b.nextSibling;
      }
      syncAdminButtonPlacement();
      if (!window.rrAdminButtonPlacementBound) {
        window.rrAdminButtonPlacementBound = true;
        window.addEventListener('resize', syncAdminButtonPlacement, { passive: true });
      }
    }
    ensureAdminButton();
    loadFirebase().then(function() {
      var auth = firebase.auth();
      var db = firebase.firestore();
      // Deliberately do not query Firestore for unread status on every page load.
      // The inbox fetches notifications only when the rider opens it.
      function rrWatchUnreadNotifications(uid) {
        var button = document.getElementById('rr-notifications-button');
        if (!button) return;
        button.hidden = !uid;
        var img = button.querySelector('img');
        var cachedUnread = false;
        try { cachedUnread = !!(uid && localStorage.getItem('rr_notifications_unread_' + String(uid)) === '1'); } catch (_) {}
        if (img) img.src = cachedUnread ? 'https://i.postimg.cc/90C21zHb/My-Trips.png' : 'https://i.postimg.cc/zGVrx96c/My-Trips.png';
        button.title = cachedUnread ? 'Notifications — unread' : 'Notifications';
        button.setAttribute('aria-label', cachedUnread ? 'Notifications, unread' : 'Notifications');
        button.setAttribute('data-unread', cachedUnread ? 'true' : 'false');
      }
      auth.onAuthStateChanged(async function(user) {
        var adminButton = document.getElementById('btn-admin-header');
        clearVerifiedMark();
        if (!user) {
          rrWatchUnreadNotifications(null);
          if (adminButton) adminButton.classList.remove('is-visible');
          return;
        }
        rrWatchUnreadNotifications(user.uid);
        var email = norm(user.email);
        var isAdmin = BOOTSTRAP_ADMINS.indexOf(email) !== -1;
        if (!isAdmin && email) {
          try {
            var adminDoc = await sessionDoc('admins:' + email, function () { return db.collection('admins').doc(email).get(); });
            var perms = adminDoc.exists ? ((adminDoc.data() || {}).perms || {}) : {};
            isAdmin = !!(perms.viewReports || perms.banUsers || perms.manageAdmins || perms.deleteReports);
          } catch (_) {}
        }
        if (adminButton) {
          if (isAdmin) adminButton.classList.add('is-visible');
          else adminButton.classList.remove('is-visible');
        }
        if (isAdmin) {
          syncAdminButtonPlacement();
          var homeBadge = document.querySelector('.home-user-badge');
          if (homeBadge) homeBadge.hidden = true;
          return;
        }
        try {
          var verified = await sessionDoc('verifiedReporters:' + String(user.uid), function () { return db.collection('verifiedReporters').doc(String(user.uid)).get(); });
          if (verified.exists) addVerifiedMark();
        } catch (_) {}
      });
    }).catch(function(err) {
      console.warn('[site-nav] shared account controls unavailable', err);
    });
  }

  function mount() {
    ensureStyle();
    var footer = document.querySelector('.footer-inner') || document.querySelector('.footer');
    if (footer && !footer.querySelector('a[href^="/report-issue/"]')) { var issue = document.createElement('a'); issue.href = '/report-issue/'; issue.textContent = 'Report an Issue'; footer.appendChild(issue); }
    // Data Sources link on every footer, including the rr-foot and map footer layouts.
    var dsFooter = footer || document.querySelector('.rr-foot') || document.querySelector('footer');
    if (dsFooter && dsFooter.classList.contains('footer') && dsFooter.querySelector('.footer-left')) dsFooter = dsFooter.querySelector('.footer-left');
    if (dsFooter && !dsFooter.querySelector('a[href^="/data-sources"]')) {
      var ds = document.createElement('a');
      ds.href = '/data-sources/';
      ds.textContent = 'Data Sources';
      var cookies = dsFooter.querySelector('#footer-cookie-settings');
      if (cookies) dsFooter.insertBefore(ds, cookies); else dsFooter.appendChild(ds);
    }
    ensureNotificationsButton();
    ensureGlobalAccountActions();
    applyTheme(getTheme());
    // Temporarily hide Trackside Favorites from every header navigation variant.
    document.querySelectorAll('header a[href="/favorites/"], .header a[href="/favorites/"]').forEach(function (a) { a.remove(); });
    var existing = document.querySelector('.rr-site-nav');
    if (existing) {
      var here = current();
      existing.querySelectorAll('a').forEach(function (a) {
        if (a.getAttribute('data-nav') === here) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
    }
    if (!existing) {
      var header = document.querySelector('.header') || document.querySelector('header');
      if (header) {
        var wrap = document.createElement('div');
        wrap.innerHTML = navHtml();
        var nav = wrap.firstChild;
        var right = header.querySelector('.header-right');
        if (right) header.insertBefore(nav, right);
        else header.appendChild(nav);
      }
    }
    if (!document.getElementById('btn-header-tools') && !document.querySelector('.rr-page-menu')) {
      var header = document.querySelector('.header') || document.querySelector('header');
      if (header) {
        var menu = document.createElement('div');
        menu.className = 'rr-page-menu';
        menu.style.position = 'relative';
        menu.innerHTML = '<button type="button" class="rr-page-menu-btn" aria-expanded="false">Menu</button><div class="rr-page-menu-panel" hidden>' + links.map(function (link) {
          return '<a href="' + link.href + '"' + (link.id === current() ? ' aria-current="page"' : '') + '>' + link.label + '</a>';
        }).join('') + '</div>';
        var right = header.querySelector('.header-right') || header;
        right.insertBefore(menu, right.firstChild);
        var pageBtn = menu.querySelector('button');
        var pagePanel = menu.querySelector('.rr-page-menu-panel');
        addThemePicker(pagePanel);
        pageBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          pagePanel.hidden = !pagePanel.hidden;
          pageBtn.setAttribute('aria-expanded', pagePanel.hidden ? 'false' : 'true');
        });
        document.addEventListener('click', function (ev) {
          if (!pagePanel.hidden && !menu.contains(ev.target)) {
            pagePanel.hidden = true;
            pageBtn.setAttribute('aria-expanded', 'false');
          }
        });
      }
    }
    var button = document.getElementById('btn-header-tools');
    var panel = document.getElementById('header-tools-panel');
    addThemePicker(panel);
    if (button && panel && !button.dataset.bound) {
      button.dataset.bound = '1';
      button.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var open = panel.hidden;
        panel.hidden = !open;
        button.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      document.addEventListener('click', function (ev) {
        if (!panel.hidden && !panel.contains(ev.target) && ev.target !== button) {
          panel.hidden = true;
          button.setAttribute('aria-expanded', 'false');
        }
      });
      panel.addEventListener('click', function (ev) {
        if (ev.target.closest('button')) {
          panel.hidden = true;
          button.setAttribute('aria-expanded', 'false');
        }
      });
      // When the header is too full, move the page links into Menu.
      var nav = document.querySelector('.rr-site-nav');
      var root = document.documentElement;
      var crowded = function () {
        if (nav.scrollWidth > nav.clientWidth) return true;
        // Map page: the centered search box also needs room between the logo/links and the buttons
        try { if (typeof window.rrSearchTooTight === 'function' && window.rrSearchTooTight()) return true; } catch (_) {}
        return false;
      };
      var fit = new ResizeObserver(function () {
        root.classList.remove('rr-nav-in-menu');
        if (crowded()) root.classList.add('rr-nav-in-menu');
        try { if (typeof window.rrLayoutHeaderSearch === 'function') window.rrLayoutHeaderSearch(); } catch (_) {}
      });
      fit.observe(document.querySelector('.header'));
      fit.observe(document.getElementById('header-auth'));
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
