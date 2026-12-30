/* MyTrips trip logging UX: search-as-you-type pickers for long lists, and a
   "pick your train by departure time" list. Loaded after app-main.js on the MyTrips page.
   Works on the rendered form only: the original <select> elements stay in the DOM (visually
   hidden) and keep driving the existing form logic through their normal change events. */
(function () {
  'use strict';
  if (window.__rrTripLogUx) return;
  window.__rrTripLogUx = true;

  var API = String(window.RR_TRIP_API_BASE || 'https://railroadradar-proxy.railroadradar.workers.dev').replace(/\/+$/, '');
  var TT_BASE = '/assets/data/timetables/';
  var TT_VERSION = '1';
  var LONG_LIST_MIN = 9; // selects with more real options than this become search pickers
  var PICK_FIELDS = { line: 1, origin: 1, dest: 1 };
  var uid = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------- styles ---------- */
  var css = '' +
    '.rr-combo{position:relative;display:block;}' +
    '.rr-combo-native{position:absolute!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important;margin:0!important;padding:0!important;border:0!important;clip:rect(0 0 0 0)!important;overflow:hidden!important;}' +
    '.rr-combo-input{width:100%;box-sizing:border-box;font:inherit;font-size:14px;min-height:38px;padding:6px 10px;border:1px solid #b9bcd0;border-radius:4px;color:#07093e;background:#fff;padding-right:34px!important;cursor:pointer;text-overflow:ellipsis;}' +
    '.rr-combo-input.rr-combo-open{cursor:text;}' +
    '.rr-combo-caret{position:absolute;right:12px;top:50%;width:10px;height:10px;margin-top:-7px;border-right:2px solid #07093e;border-bottom:2px solid #07093e;transform:rotate(45deg);pointer-events:none;opacity:.75;}' +
    '.rr-combo-list{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:60;margin:0;padding:4px;list-style:none;max-height:260px;overflow-y:auto;-webkit-overflow-scrolling:touch;background:#fff;border:1px solid #07093e;border-radius:6px;box-shadow:0 8px 22px rgba(7,9,62,.18);}' +
    '.rr-combo-list.rr-combo-up{top:auto;bottom:calc(100% + 4px);}' +
    '.rr-combo-opt{padding:10px 10px;border-radius:4px;font-size:14px;line-height:1.3;color:#07093e;cursor:pointer;min-height:40px;box-sizing:border-box;display:flex;align-items:center;}' +
    '.rr-combo-opt[aria-selected="true"]{font-weight:700;}' +
    '.rr-combo-opt.rr-combo-active,.rr-combo-opt:hover{background:#e8fbe8;}' +
    '.rr-combo-opt.rr-combo-active{outline:2px solid #0ac700;outline-offset:-2px;}' +
    '.rr-combo-empty{padding:10px;font-size:13px;color:#5b5f7a;}' +
    '.rr-combo-input:disabled{opacity:.6;cursor:not-allowed;}' +
    '.rr-dep{margin:2px 0 12px;border:1px solid #d6d8e6;border-radius:6px;background:#f7f8fc;padding:10px;}' +
    '.rr-dep-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:0 0 6px;}' +
    '.rr-dep-title{font-size:13px;font-weight:700;color:#07093e;}' +
    '.rr-dep-date{display:flex;align-items:center;gap:6px;font-size:12px;color:#3b3f5c;}' +
    '.rr-dep-date input{font:inherit;font-size:14px;padding:6px 8px;border:1px solid #b9bcd0;border-radius:4px;color:#07093e;background:#fff;min-height:36px;}' +
    '.rr-dep-hint{font-size:12px;color:#5b5f7a;margin:0 0 6px;}' +
    '.rr-dep-list{display:flex;flex-direction:column;gap:6px;max-height:264px;overflow-y:auto;-webkit-overflow-scrolling:touch;}' +
    '.rr-dep-btn{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;text-align:left;min-height:44px;padding:8px 12px;border:1px solid #c9ccdd;border-radius:6px;background:#fff;color:#07093e;font:inherit;font-size:14px;cursor:pointer;}' +
    '.rr-dep-btn:hover{border-color:#07093e;}' +
    '.rr-dep-btn:focus-visible{outline:2px solid #0ac700;outline-offset:1px;}' +
    '.rr-dep-btn.rr-dep-sel{border-color:#0ac700;box-shadow:inset 0 0 0 1px #0ac700;background:#f1fdf1;}' +
    '.rr-dep-times{font-weight:700;white-space:nowrap;}' +
    '.rr-dep-meta{font-size:12px;color:#3b3f5c;text-align:right;}' +
    '.rr-dep-more{margin-top:6px;background:none;border:0;color:#07093e;font:inherit;font-size:13px;font-weight:600;text-decoration:underline;cursor:pointer;padding:6px 0;}' +
    '.rr-dep-next{font-size:11px;color:#5b5f7a;margin-left:4px;font-weight:400;}' +
    '@media (max-width:859px){.rr-combo-input,.rr-dep-date input{font-size:16px!important;}}' +
    'html.rr-mytrips-page.rr-theme-dark .rr-combo-input{background:#07093e;color:#fff;border-color:#3a3f8a;}' +
    'html.rr-mytrips-page.rr-theme-dark .rr-combo-list{background:#0d1050;border-color:#8f93c9;}' +
    'html.rr-mytrips-page.rr-theme-dark .rr-combo-opt{color:#fff;}' +
    'html.rr-mytrips-page.rr-theme-dark .rr-combo-opt.rr-combo-active,html.rr-mytrips-page.rr-theme-dark .rr-combo-opt:hover{background:#1b1f6b;}' +
    'html.rr-mytrips-page.rr-theme-dark .rr-combo-caret{border-color:#fff;}' +
    'html.rr-mytrips-page.rr-theme-dark .rr-dep{background:#0d1050;border-color:#3a3f8a;}' +
    'html.rr-mytrips-page.rr-theme-dark .rr-dep-title,html.rr-mytrips-page.rr-theme-dark .rr-dep-date{color:#fff;}' +
    'html.rr-mytrips-page.rr-theme-dark .rr-dep-btn{background:#07093e;color:#fff;border-color:#3a3f8a;}' +
    'html.rr-mytrips-page.rr-theme-dark .rr-dep-meta,html.rr-mytrips-page.rr-theme-dark .rr-dep-hint{color:#c9ccdd;}';
  function injectCss() {
    if (document.getElementById('rr-trip-ux-css')) return;
    var st = document.createElement('style');
    st.id = 'rr-trip-ux-css';
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ---------- search-as-you-type picker ---------- */
  var openCombo = null;

  function realOptions(sel) {
    return Array.prototype.filter.call(sel.options, function (o) { return o.value !== ''; });
  }
  function selectedLabel(sel) {
    var o = sel.options[sel.selectedIndex];
    if (!o || o.value === '') return '';
    return o.textContent;
  }
  function placeholderOf(sel) {
    var o = Array.prototype.find.call(sel.options, function (x) { return x.value === ''; });
    return o ? o.textContent : 'Type to search…';
  }

  function enhanceSelect(sel) {
    if (!sel || sel.dataset.rrCombo === '1') return;
    var field = sel.getAttribute('data-seg-field') || '';
    var isIcon = sel.id === 'trip-log-live-icon';
    if (!PICK_FIELDS[field] && !isIcon) return;
    if (realOptions(sel).length < LONG_LIST_MIN) return;
    sel.dataset.rrCombo = '1';
    var id = 'rr-combo-' + (++uid);
    var wrap = document.createElement('div');
    wrap.className = 'rr-combo';
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    sel.classList.add('rr-combo-native');
    sel.setAttribute('tabindex', '-1');
    sel.setAttribute('aria-hidden', 'true');
    var input = document.createElement('input');
    input.type = 'text';
    input.className = 'rr-combo-input';
    input.id = id + '-input';
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', id + '-list');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('spellcheck', 'false');
    input.setAttribute('enterkeyhint', 'done');
    var label = sel.parentNode.parentNode && sel.previousElementSibling;
    var lab = wrap.previousElementSibling;
    if (lab && lab.tagName === 'LABEL') {
      lab.setAttribute('for', input.id);
      if (lab.textContent) input.setAttribute('aria-label', lab.textContent.trim());
    } else if (sel.getAttribute('aria-label')) {
      input.setAttribute('aria-label', sel.getAttribute('aria-label'));
    }
    var caret = document.createElement('span');
    caret.className = 'rr-combo-caret';
    caret.setAttribute('aria-hidden', 'true');
    var list = document.createElement('ul');
    list.className = 'rr-combo-list';
    list.id = id + '-list';
    list.setAttribute('role', 'listbox');
    list.hidden = true;
    wrap.appendChild(input);
    wrap.appendChild(caret);
    wrap.appendChild(list);

    var state = { open: false, active: -1, items: [], typed: false };

    function syncFromSelect() {
      input.value = selectedLabel(sel);
      input.placeholder = placeholderOf(sel);
      input.disabled = !!sel.disabled;
    }
    syncFromSelect();

    function render(filter) {
      var q = norm(filter);
      var opts = Array.prototype.filter.call(sel.options, function (o) { return !(o.value === '' && /^(select|no |loading)/i.test(o.textContent.trim())); });
      var items = opts.filter(function (o) {
        if (!q) return true;
        return norm(o.textContent).indexOf(q) >= 0 || norm(o.value).indexOf(q) >= 0;
      });
      // Prefer names that start with the typed text, then keep the original order.
      if (q) {
        items = items.map(function (o, i) { return { o: o, i: i, s: norm(o.textContent).indexOf(q) === 0 ? 0 : 1 }; })
          .sort(function (a, b) { return a.s - b.s || (a.s === 0 ? (norm(a.o.textContent).length - norm(b.o.textContent).length) : 0) || a.i - b.i; })
          .map(function (x) { return x.o; });
      }
      state.items = items;
      if (!items.length) {
        list.innerHTML = '<li class="rr-combo-empty" role="presentation">No matches</li>';
        state.active = -1;
        return;
      }
      var cur = sel.value;
      state.active = 0;
      if (!q) {
        for (var k = 0; k < items.length; k++) if (items[k].value === cur && cur !== '') { state.active = k; break; }
      }
      list.innerHTML = items.map(function (o, i) {
        return '<li class="rr-combo-opt' + (i === state.active ? ' rr-combo-active' : '') + '" role="option" id="' + id + '-o' + i + '" data-i="' + i + '" aria-selected="' + (o.value === cur && cur !== '' ? 'true' : 'false') + '">' + esc(o.textContent) + '</li>';
      }).join('');
      scrollActive();
    }
    function scrollActive() {
      var el = list.querySelector('.rr-combo-active');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
      if (state.active >= 0) input.setAttribute('aria-activedescendant', id + '-o' + state.active);
      else input.removeAttribute('aria-activedescendant');
    }
    function setActive(i) {
      if (!state.items.length) return;
      if (i < 0) i = state.items.length - 1;
      if (i >= state.items.length) i = 0;
      state.active = i;
      Array.prototype.forEach.call(list.children, function (li, j) { li.classList.toggle('rr-combo-active', j === i); });
      scrollActive();
    }
    function open(showAll) {
      if (input.disabled) return;
      if (openCombo && openCombo !== api) openCombo.close(true);
      state.open = true;
      openCombo = api;
      list.hidden = false;
      input.classList.add('rr-combo-open');
      input.setAttribute('aria-expanded', 'true');
      render(showAll ? '' : input.value);
      // Flip upward if there is little room below and more above.
      list.classList.remove('rr-combo-up');
      try {
        var r = input.getBoundingClientRect();
        var below = window.innerHeight - r.bottom;
        if (below < 220 && r.top > below && window.innerWidth > 859) list.classList.add('rr-combo-up');
      } catch (_) {}
    }
    function close(restore) {
      if (!state.open) return;
      state.open = false;
      if (openCombo === api) openCombo = null;
      list.hidden = true;
      input.classList.remove('rr-combo-open');
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      if (restore !== false) syncFromSelect();
      state.typed = false;
    }
    function choose(i) {
      var o = state.items[i];
      if (!o) return;
      var changed = sel.value !== o.value;
      sel.value = o.value;
      close(true);
      if (changed) sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    var api = { close: close, wrap: wrap };

    input.addEventListener('focus', function () { open(true); try { input.select(); } catch (_) {} });
    input.addEventListener('click', function () { if (!state.open) open(true); });
    input.addEventListener('input', function () {
      state.typed = true;
      if (!state.open) open(false);
      else render(input.value);
    });
    input.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowDown') { e.preventDefault(); if (!state.open) open(true); else setActive(state.active + 1); }
      else if (k === 'ArrowUp') { e.preventDefault(); if (!state.open) open(true); else setActive(state.active - 1); }
      else if (k === 'Enter') {
        if (state.open) { e.preventDefault(); if (state.active >= 0) choose(state.active); }
      } else if (k === 'Escape') {
        if (state.open) { e.preventDefault(); e.stopPropagation(); close(true); }
      } else if (k === 'Tab') {
        if (state.open) {
          // Keep a typed exact/only match, otherwise restore the previous choice.
          if (state.typed && state.items.length && (state.items.length === 1 || norm(state.items[0].textContent) === norm(input.value))) choose(state.active >= 0 ? state.active : 0);
          else close(true);
        }
      } else if (k === 'Home' && state.open && !input.value) { e.preventDefault(); setActive(0); }
      else if (k === 'End' && state.open && !input.value) { e.preventDefault(); setActive(state.items.length - 1); }
    });
    input.addEventListener('blur', function () {
      setTimeout(function () {
        if (!state.open) return;
        if (wrap.contains(document.activeElement)) return;
        if (state.typed && state.items.length === 1) choose(0);
        else close(true);
      }, 120);
    });
    list.addEventListener('mousedown', function (e) { e.preventDefault(); });
    list.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') e.preventDefault(); });
    list.addEventListener('click', function (e) {
      var li = e.target.closest('.rr-combo-opt');
      if (!li) return;
      choose(Number(li.getAttribute('data-i')));
    });
  }

  document.addEventListener('click', function (e) {
    if (openCombo && !openCombo.wrap.contains(e.target)) openCombo.close(true);
  }, true);

  /* ---------- departure list ---------- */
  var mbtaCache = {};
  var ttCache = {};

  function fetchJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function addDays(ymd, n) {
    var p = ymd.split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n));
    return d.toISOString().slice(0, 10);
  }
  function ymdCompact(ymd) { return ymd.replace(/-/g, ''); }
  function fmtClock(mins) {
    var m = ((mins % 1440) + 1440) % 1440;
    var h = Math.floor(m / 60), mm = m % 60;
    var ap = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return h12 + ':' + pad(mm) + ' ' + ap;
  }
  var nyFmt = null;
  function nyParts(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    if (!nyFmt) nyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    var o = {};
    nyFmt.formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    var h = +o.hour; if (h === 24) h = 0;
    return { date: o.year + '-' + o.month + '-' + o.day, mins: h * 60 + (+o.minute) };
  }
  function daysBetween(a, b) {
    var pa = a.split('-'), pb = b.split('-');
    return Math.round((Date.UTC(+pb[0], +pb[1] - 1, +pb[2]) - Date.UTC(+pa[0], +pa[1] - 1, +pa[2])) / 86400000);
  }
  function localValue(date, mins) {
    var day = Math.floor(mins / 1440);
    var m = mins - day * 1440;
    var d = day ? addDays(date, day) : date;
    return d + 'T' + pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  }

  function mbtaCanon(sid, parent) {
    if (parent) return parent;
    sid = String(sid || '');
    if (sid.indexOf('place-') === 0) return sid;
    return sid;
  }

  function loadMbta(lineId, date) {
    var key = lineId + '|' + date;
    if (!mbtaCache[key]) {
      mbtaCache[key] = fetchJson(API + '/api/mbta/schedules?filter[date]=' + encodeURIComponent(date) + '&filter[route]=' + encodeURIComponent(lineId) + '&include=trip,stop').then(function (j) {
        var trips = {}, stops = {};
        (j.included || []).forEach(function (inc) {
          if (!inc) return;
          if (inc.type === 'trip') trips[inc.id] = inc.attributes || {};
          if (inc.type === 'stop') {
            var p = inc.relationships && inc.relationships.parent_station && inc.relationships.parent_station.data;
            stops[inc.id] = { parent: p ? p.id : null, name: (inc.attributes && inc.attributes.name) || '' };
          }
        });
        var byTrip = {};
        (j.data || []).forEach(function (row) {
          var rel = row.relationships || {};
          var tid = rel.trip && rel.trip.data && rel.trip.data.id;
          var sid = rel.stop && rel.stop.data && rel.stop.data.id;
          if (!tid || !sid) return;
          var a = row.attributes || {};
          var meta = stops[sid] || {};
          var pid = meta.parent || (sid.indexOf('place-') === 0 ? sid : null);
          if (!pid) {
            // Fall back to the page's own child-stop mapping when parent info is missing.
            pid = 'place-' + sid.replace(/-[0-9A-Z]{1,3}$/, '');
          }
          if (!byTrip[tid]) byTrip[tid] = [];
          byTrip[tid].push({ id: pid, raw: sid, arr: a.arrival_time, dep: a.departure_time, seq: +a.stop_sequence || 0, pickup: a.pickup_type, drop: a.drop_off_type });
        });
        return Object.keys(byTrip).map(function (tid) {
          var attrs = trips[tid] || {};
          var num = String(attrs.name || '').trim();
          if (!num) { var parts = tid.split('-'); num = parts.length > 2 ? parts[2] : tid; }
          var st = byTrip[tid].sort(function (x, y) { return x.seq - y.seq; }).map(function (s) {
            var dep = s.dep || s.arr, arr = s.arr || s.dep;
            var pd = dep ? nyParts(dep) : null, pa = arr ? nyParts(arr) : null;
            return {
              id: s.id,
              dep: pd ? pd.mins + 1440 * daysBetween(date, pd.date) : null,
              arr: pa ? pa.mins + 1440 * daysBetween(date, pa.date) : null,
              noPick: s.pickup === 1, noDrop: s.drop === 1
            };
          });
          return { num: num, head: String(attrs.headsign || ''), route: lineId, stops: st };
        });
      }).catch(function (e) { delete mbtaCache[key]; throw e; });
    }
    return mbtaCache[key];
  }

  function loadTt(agency) {
    if (!ttCache[agency]) {
      ttCache[agency] = fetchJson(TT_BASE + agency + '.json?v=' + TT_VERSION).catch(function (e) { delete ttCache[agency]; throw e; });
    }
    return ttCache[agency];
  }

  function gtfsTripsForDate(tt, date, prev) {
    var want = ymdCompact(prev ? addDays(date, -1) : date);
    var svcOk = {};
    (tt.svc || []).forEach(function (dates, i) { if (dates.indexOf(want) >= 0) svcOk[i] = 1; });
    var out = [];
    (tt.trips || []).forEach(function (t) {
      if (!svcOk[t[4]]) return;
      var pat = tt.pats[t[0]] || [];
      var start = t[1];
      var stops = [];
      for (var i = 0; i < pat.length; i += 4) {
        stops.push({ id: tt.stops[pat[i]], dep: start + pat[i + 1], arr: start + pat[i + 2], noPick: !!(pat[i + 3] & 1), noDrop: !!(pat[i + 3] & 2) });
      }
      out.push({ num: String(t[2]), head: String(t[3] || ''), route: String(tt.routes[t[5]]), routeName: String((tt.routeNames || {})[String(tt.routes[t[5]])] || ''), stops: stops, prevDay: !!prev });
    });
    return out;
  }

  function stationMatcher(agency, card, stationId) {
    var want = String(stationId || '');
    if (agency === 'mbta') {
      var canon = want.indexOf('place-') === 0 ? want : null;
      return function (s) { return s.id === want || (canon && s.id === canon); };
    }
    return function (s) { return String(s.id) === want; };
  }

  function findDepartures(trips, agency, lineId, originId, destId, date, prevOnly) {
    var out = [];
    var matchO = stationMatcher(agency, null, originId);
    var matchD = stationMatcher(agency, null, destId);
    trips.forEach(function (t) {
      if (lineId && lineId !== 'ALL' && agency !== 'ctrail' && agency !== 'njt' && t.route && String(t.route) !== String(lineId) && agency !== 'mbta') return;
      var oi = -1;
      for (var i = 0; i < t.stops.length; i++) { if (matchO(t.stops[i])) { oi = i; break; } }
      if (oi < 0) return;
      var di = -1;
      for (var j = oi + 1; j < t.stops.length; j++) { if (matchD(t.stops[j])) { di = j; break; } }
      if (di < 0) return;
      var o = t.stops[oi], d = t.stops[di];
      if (o.dep == null || o.noPick || d.noDrop) return;
      // Minutes are relative to the service day. Keep only departures whose clock day is the chosen date.
      var depDay = Math.floor(o.dep / 1440);
      if (t.prevDay) { if (depDay !== 1) return; }
      else if (depDay !== 0) return;
      var shift = t.prevDay ? -1440 : 0;
      var arr = d.arr != null ? d.arr : d.dep;
      var lslCombined = '';
      if (/^lake\s*shore limited$/i.test(t.routeName || '') && (t.num === '48' || t.num === '49')) {
        var lslAlb = -1;
        for (var lk = 0; lk < t.stops.length; lk++) { if (t.stops[lk].id === 'ALB') { lslAlb = lk; break; } }
        if (lslAlb >= 0 && t.num === '48' && oi <= lslAlb) lslCombined = 'Lake Shore Limited 448 to Boston South';
        if (lslAlb >= 0 && t.num === '49' && oi >= lslAlb) lslCombined = 'Lake Shore Limited 449 from Boston South';
      }
      out.push({ lslCombined: lslCombined, num: t.num, head: t.head, dep: o.dep + shift, arr: arr + shift, route: t.route });
    });
    out.sort(function (a, b) { return a.dep - b.dep || String(a.num).localeCompare(String(b.num)); });
    // Drop duplicates (same train, same time)
    var seen = {}, res = [];
    out.forEach(function (x) {
      var k = x.num + '|' + x.dep;
      if (seen[k]) return;
      seen[k] = 1;
      res.push(x);
    });
    return res;
  }

  var GTFS_AGENCIES = { amtrak: 1, mnr: 1, lirr: 1, njt: 1, ctrail: 1 };

  function getDepartures(agency, lineId, originId, destId, date) {
    if (agency === 'mbta') {
      if (!/^CR-/.test(lineId || '')) return Promise.resolve({ unsupported: true });
      return Promise.all([loadMbta(lineId, date), loadMbta(lineId, addDays(date, -1)).catch(function () { return []; })]).then(function (r) {
        var today = r[0].map(function (t) { t.prevDay = false; return t; });
        var prev = r[1].map(function (t) { return { num: t.num, head: t.head, route: t.route, stops: t.stops, prevDay: true }; });
        return { list: findDepartures(today.concat(prev), agency, lineId, originId, destId, date) };
      });
    }
    if (GTFS_AGENCIES[agency]) {
      return loadTt(agency).then(function (tt) {
        var c = ymdCompact(date);
        var inRange = (!tt.from || c >= tt.from) && (!tt.to || c <= tt.to);
        var trips = gtfsTripsForDate(tt, date, false).concat(gtfsTripsForDate(tt, date, true));
        var list = findDepartures(trips, agency, lineId, originId, destId, date);
        return { list: list, outOfRange: !inRange && !list.length, from: tt.from, to: tt.to };
      });
    }
    return Promise.resolve({ unsupported: true });
  }

  function cardField(card, f) { return card.querySelector('[data-seg-field="' + f + '"]'); }
  function cardState(card) {
    var dep = cardField(card, 'depart');
    var depVal = dep ? String(dep.value || '') : '';
    return {
      agency: String((cardField(card, 'railroad') || {}).value || '').toLowerCase(),
      lineId: String((cardField(card, 'line') || {}).value || ''),
      originId: String((cardField(card, 'origin') || {}).value || ''),
      destId: String((cardField(card, 'dest') || {}).value || ''),
      date: /^\d{4}-\d{2}-\d{2}/.test(depVal) ? depVal.slice(0, 10) : '',
      train: String((cardField(card, 'train') || {}).value || '').trim()
    };
  }

  var depTokens = {};
  var depMemo = {}; // card index -> {key, html-ish state}

  function ensurePanel(card) {
    var panel = card.querySelector('.rr-dep');
    if (panel) return panel;
    panel = document.createElement('div');
    panel.className = 'rr-dep';
    panel.setAttribute('data-rr-dep', '1');
    var times = card.querySelector('.trip-train-text') || card.querySelector('.trip-segment-times');
    if (times) times.parentNode.insertBefore(panel, times);
    else card.appendChild(panel);
    panel.innerHTML =
      '<div class="rr-dep-head"><span class="rr-dep-title">Pick Your Train By Departure Time</span>' +
      '<label class="rr-dep-date">Date <input type="date" class="rr-dep-date-input" aria-label="Trip Date"></label></div>' +
      '<p class="rr-dep-hint"></p><div class="rr-dep-list" role="list"></div>';
    var dateInput = panel.querySelector('.rr-dep-date-input');
    dateInput.addEventListener('change', function () {
      var v = dateInput.value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
      var dep = cardField(card, 'depart');
      if (!dep) return;
      var old = String(dep.value || '');
      var time = /T\d{2}:\d{2}/.test(old) ? old.slice(10) : 'T12:00';
      dep.value = v + time;
      dep.dispatchEvent(new Event('change', { bubbles: true }));
      panel.dataset.key = '';
      refreshPanel(card);
    });
    panel.addEventListener('click', function (e) {
      var more = e.target.closest('.rr-dep-more');
      if (more) { panel.dataset.showAll = panel.dataset.showAll === '1' ? '' : '1'; renderList(card, panel._list || [], panel._date); return; }
      var btn = e.target.closest('.rr-dep-btn');
      if (!btn) return;
      pickDeparture(card, panel, Number(btn.getAttribute('data-i')));
    });
    return panel;
  }

  function pickDeparture(card, panel, i) {
    var item = (panel._list || [])[i];
    if (!item) return;
    var date = panel._date;
    var train = cardField(card, 'train');
    var dep = cardField(card, 'depart');
    var arr = cardField(card, 'arrive');
    if (train) {
      train.value = item.num;
      train.dispatchEvent(new Event('input', { bubbles: true }));
      train.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (dep) {
      dep.value = localValue(date, item.dep);
      dep.dispatchEvent(new Event('input', { bubbles: true }));
      dep.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (arr && item.arr != null) {
      arr.value = localValue(date, item.arr);
      arr.dispatchEvent(new Event('input', { bubbles: true }));
      arr.dispatchEvent(new Event('change', { bubbles: true }));
    }
    panel.dataset.picked = item.num + '|' + item.dep;
    Array.prototype.forEach.call(panel.querySelectorAll('.rr-dep-btn'), function (b) {
      b.classList.toggle('rr-dep-sel', b === panel.querySelector('[data-i="' + i + '"]'));
      b.setAttribute('aria-pressed', b.classList.contains('rr-dep-sel') ? 'true' : 'false');
    });
    var hint = panel.querySelector('.rr-dep-hint');
    if (hint) hint.textContent = 'Filled in Train ' + item.num + '. You can still edit the train number or times.';
  }

  function renderList(card, list, date) {
    var panel = card.querySelector('.rr-dep');
    if (!panel) return;
    panel._list = list;
    panel._date = date;
    var box = panel.querySelector('.rr-dep-list');
    var old = panel.querySelector('.rr-dep-more');
    if (old) old.remove();
    var st = cardState(card);
    var showAll = panel.dataset.showAll === '1';
    var startIdx = 0;
    var todayNy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    if (!showAll && list.length > 8 && date === todayNy) {
      var now = nyParts(new Date().toISOString());
      var nowM = now ? now.mins - 60 : 0;
      for (var i = 0; i < list.length; i++) { if (list[i].dep >= nowM) { startIdx = Math.max(0, i - 1); break; } }
      if (startIdx > 0 && list.length - startIdx < 6) startIdx = Math.max(0, list.length - 6);
    }
    var shown = showAll ? list.map(function (x, i) { return i; }) : list.map(function (x, i) { return i; }).slice(startIdx);
    var depVal = String((cardField(card, 'depart') || {}).value || '');
    box.innerHTML = shown.map(function (i) {
      var x = list[i];
      var sel = st.train && st.train === String(x.num) && depVal === localValue(date, x.dep);
      var meta = 'Train ' + esc(x.num);
      return '<button type="button" class="rr-dep-btn' + (sel ? ' rr-dep-sel' : '') + '" data-i="' + i + '" aria-pressed="' + (sel ? 'true' : 'false') + '">' +
        '<span class="rr-dep-times">' + fmtClock(x.dep) + ' Departure</span>' +
        (x.lslCombined && st.railroad === 'amtrak'
          ? '<span class="rr-dep-meta">' + meta + '<span style="display:block;margin-top:2px;font-weight:600;">' + esc(x.lslCombined) + '</span></span>'
          : '<span class="rr-dep-meta">' + meta + '</span>') + '</button>';
    }).join('');
    if (startIdx > 0 || (showAll && list.length > 8 && date === todayNy)) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'rr-dep-more';
      b.textContent = showAll ? 'Show Later Trains Only' : 'Show All ' + list.length + ' Trains';
      panel.appendChild(b);
    }
  }

  function setHint(panel, text) {
    var h = panel.querySelector('.rr-dep-hint');
    if (h) h.textContent = text || '';
  }

  function refreshPanel(card) {
    var special = card.classList.contains('trip-seg-special-mode');
    var st = cardState(card);
    var panel = card.querySelector('.rr-dep');
    var supportedAgency = st.agency === 'mbta' || GTFS_AGENCIES[st.agency];
    if (special || !supportedAgency) {
      if (panel) panel.hidden = true;
      return;
    }
    panel = ensurePanel(card);
    panel.hidden = false;
    // Old train-number dropdown is replaced by this list.
    var pickRow = card.querySelector('.trip-seg-train-pick-row');
    if (pickRow) pickRow.hidden = true;
    var oldHint = card.querySelector('.trip-seg-train-hint');
    if (oldHint) oldHint.hidden = true;
    var trainText = card.querySelector('.trip-train-text');
    if (trainText && trainText.hidden) trainText.hidden = false;
    var dateInput = panel.querySelector('.rr-dep-date-input');
    if (st.date && dateInput.value !== st.date && document.activeElement !== dateInput) dateInput.value = st.date;
    var box = panel.querySelector('.rr-dep-list');
    var idx = card.getAttribute('data-seg-index');
    if (!st.lineId || !st.originId || !st.destId || !st.date || st.originId === '__other__' || st.destId === '__other__') {
      panel.dataset.key = '';
      box.innerHTML = '';
      var more = panel.querySelector('.rr-dep-more'); if (more) more.remove();
      setHint(panel, 'Choose the line, From, and To to see departure times. You can also type the train number below.');
      return;
    }
    var key = [st.agency, st.lineId, st.originId, st.destId, st.date].join('|');
    if (panel.dataset.key === key) {
      // Same query: just refresh the selected highlight.
      if (panel._list) renderList(card, panel._list, st.date);
      return;
    }
    panel.dataset.key = key;
    panel.dataset.showAll = '';
    var tok = (depTokens[idx] = (depTokens[idx] || 0) + 1);
    box.innerHTML = '';
    setHint(panel, 'Loading departure times…');
    getDepartures(st.agency, st.lineId, st.originId, st.destId, st.date).then(function (res) {
      if (depTokens[idx] !== tok || !card.isConnected) return;
      if (res.unsupported) {
        setHint(panel, 'No departure times for this line. Type the train number below.');
        return;
      }
      var list = res.list || [];
      if (!list.length) {
        panel._list = [];
        if (res.outOfRange) setHint(panel, 'No saved timetable for this date. Type the train number and times below.');
        else setHint(panel, 'No scheduled trains found from here to there on this date. Type the train number and times below.');
        return;
      }
      setHint(panel, 'Tap the train you rode to fill in its number and times, or type the train number below.');
      renderList(card, list, st.date);
    }).catch(function () {
      if (depTokens[idx] !== tok) return;
      panel.dataset.key = '';
      setHint(panel, 'Could not load departure times. Type the train number and times below.');
    });
  }

  /* ---------- apply to the form ---------- */
  var scheduled = false;
  function enhanceAll() {
    scheduled = false;
    var root = document.getElementById('trip-log-segments');
    if (!root) return;
    injectCss();
    Array.prototype.forEach.call(root.querySelectorAll('select[data-seg-field]'), enhanceSelect);
    var icon = document.getElementById('trip-log-live-icon');
    if (icon) enhanceSelect(icon);
    Array.prototype.forEach.call(root.querySelectorAll('.trip-segment'), function (card) {
      try { refreshPanel(card); } catch (e) { console.warn('[trip-log-ux]', e); }
    });
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(enhanceAll, 0);
  }

  function start() {
    var root = document.getElementById('trip-log-segments');
    if (!root) return;
    injectCss();
    var mo = new MutationObserver(function () { schedule(); });
    mo.observe(root, { childList: true, subtree: true });
    root.addEventListener('change', function (e) {
      var f = e.target && e.target.getAttribute && e.target.getAttribute('data-seg-field');
      if (f === 'depart' || f === 'train' || f === 'arrive') {
        var card = e.target.closest('.trip-segment');
        if (card) setTimeout(function () { try { refreshPanel(card); } catch (_) {} }, 0);
      }
    });
    // Labels clicked for hidden native selects should focus the search input instead.
    document.addEventListener('click', function (e) {
      var lab = e.target.closest && e.target.closest('label[for^="rr-combo-"]');
      if (lab) { var inp = document.getElementById(lab.getAttribute('for')); if (inp) inp.focus(); }
    });
    schedule();
    // The form can be rendered before this script runs.
    setTimeout(enhanceAll, 500);
    setTimeout(enhanceAll, 2000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
