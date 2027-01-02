/* Name Overrides: admins can rename stations and services in Admin > Name Overrides.
   All overrides live in ONE public doc, railroadDefaults/nameOverrides:
     overrides: { "station:<railroad>:<id>" | "service:<railroad>:<id>": "New Name" }
     originals: { same key: "Original Name" }   (plus "displays": { key: "Name As Shown On The Map" } when it differs)
   Pages read that doc once (localStorage cache, 5 minute TTL) through the Firestore REST API, so pages
   without the Firebase SDK (station and line pages) work too. With no overrides, nothing else happens.
   Reusable: add <script src="/assets/js/rr-name-overrides.js?v=..." defer></script> to any page to apply the
   overrides there. For now only the map page loads it. mytrips/index.html is a symlink to map/index.html, so the
   script also loads under /mytrips/, where it stays off unless the page sets data-rr-names-mytrips="on". */
(function (root) {
  'use strict';
  var PROJECT = 'railroadradar-accounts';
  var DOC = 'railroadDefaults/nameOverrides';
  var KEY = 'rrNameOverrides';
  var TTL = 5 * 60 * 1000;
  var isAdminPage = /(^|\/)admin\.html$/.test(location.pathname || '');
  var onMyTrips = /^\/mytrips(\/|$)/i.test(location.pathname || '');
  var selfScript = document.currentScript;
  var myTripsOn = !!(selfScript && selfScript.getAttribute('data-rr-names-mytrips') === 'on');
  var disabled = onMyTrips && !myTripsOn;

  function restBase() {
    var e = root.__RR_FS_EMULATOR;
    if (e && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return 'http://' + location.hostname + ':' + e + '/v1/projects/' + PROJECT + '/databases/(default)/documents/';
    return 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/';
  }
  function readCache() {
    try { var raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch (_) { return null; }
  }
  function writeCache(data) {
    try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), data: data })); } catch (_) {}
  }
  function strMap(field) {
    var out = {}, f = field && field.mapValue && field.mapValue.fields;
    if (!f) return out;
    Object.keys(f).forEach(function (k) { if (typeof f[k].stringValue === 'string') out[k] = f[k].stringValue; });
    return out;
  }
  function parseDoc(doc) {
    var f = (doc && doc.fields) || {};
    var alts = {}, af = f.alts && f.alts.mapValue && f.alts.mapValue.fields;
    if (af) Object.keys(af).forEach(function (k) {
      var vals = af[k].arrayValue && af[k].arrayValue.values;
      if (Array.isArray(vals)) alts[k] = vals.map(function (v) { return v && v.stringValue; }).filter(function (v) { return typeof v === 'string'; });
    });
    return { overrides: strMap(f.overrides), originals: strMap(f.originals), displays: strMap(f.displays), alts: alts };
  }
  function fetchDoc() {
    if (window.rrFsCache && window.rrFsCache.getPublicRoster) {
      return window.rrFsCache.getPublicRoster().then(function (bundle) {
        if (bundle && bundle.nameOverrides && bundle.nameOverrides.data) {
          var d = bundle.nameOverrides.data;
          return {
            overrides: d.overrides || {},
            originals: d.originals || {},
            displays: d.displays || {},
            alts: d.alts || {}
          };
        }
        return fetchDirectDoc();
      }).catch(function () { return fetchDirectDoc(); });
    }
    return fetchDirectDoc();
  }
  function fetchDirectDoc() {
    return fetch(restBase() + DOC, { credentials: 'omit' }).then(function (r) {
      if (r.status === 404) return { overrides: {}, originals: {}, displays: {} };
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json().then(parseDoc);
    });
  }

  // ---------- applying ----------
  var pairs = [];
  var froms = null;
  var re = null;
  var applied = typeof WeakMap === 'function' ? new WeakMap() : null;
  var observer = null;
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, NOSCRIPT: 1, TEMPLATE: 1 };
  var ATTRS = ['title', 'aria-label', 'alt', 'placeholder'];

  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function wordish(ch) { return !!ch && /[0-9A-Za-z\u00C0-\u024F]/.test(ch); }

  function buildPairs(data) {
    var list = [], seen = {};
    var ov = (data && data.overrides) || {}, orig = (data && data.originals) || {}, disp = (data && data.displays) || {}, alts = (data && data.alts) || {};
    // These are three different stations. The catalog used the city name "Boston" for all of them.
    var bostonNames = {
      'station:amtrak:BON': ['Boston North', 'Boston North Station'],
      'station:amtrak:BOS': ['Boston South', 'Boston South Station'],
      'station:amtrak:BBY': ['Boston Back Bay']
    };
    function add(from, to) {
      from = String(from || '').replace(/\s+/g, ' ').trim();
      to = String(to || '').replace(/\s+/g, ' ').trim();
      if (!from || !to || from === to || from.length < 2) return;
      if (seen[from] != null) { if (seen[from] !== to) seen[from] = ''; return; }
      seen[from] = to;
    }
    Object.keys(ov).forEach(function (k) {
      var to = ov[k];
      if (typeof to !== 'string' || !to.trim()) return;
      var o = orig[k];
      var boston = Object.prototype.hasOwnProperty.call(bostonNames, k) ? bostonNames[k] : null;
      var generic = function (name) { return !!boston && String(name || '').replace(/\s+/g, ' ').trim() === 'Boston'; };
      var addName = function (name) { if (!generic(name)) add(name, to); };
      if (o) addName(o);
      if (disp[k]) addName(disp[k]);
      var al = alts[k];
      if (Array.isArray(al)) al.forEach(function (a) { addName(a); });
      if (boston && (k === 'station:amtrak:BON' || generic(o) || generic(disp[k]) ||
          (Array.isArray(al) && al.some(generic)))) {
        boston.forEach(function (name) { add(name, to); });
      }
      if (!o && !disp[k]) {
        var m = /^[a-z]+:[a-z]+:name:(.+)$/.exec(k);
        if (m) add(m[1], to);
      }
    });
    Object.keys(seen).forEach(function (from) { if (seen[from]) list.push({ from: from, to: seen[from] }); });
    list.sort(function (a, b) { return b.from.length - a.from.length; });
    return list;
  }

  var toList = [];
  function replaceIn(text, lslCombined) {
    if (!text || !re) return text;
    re.lastIndex = 0;
    if (!re.test(text)) return text;
    // Ranges already holding an override are left alone, so "Hudson" -> "Hudson Line" never grows.
    var prot = [];
    for (var t = 0; t < toList.length; t++) {
      var to = toList[t], at = text.indexOf(to);
      while (at !== -1) { prot.push([at, at + to.length]); at = text.indexOf(to, at + 1); }
    }
    var out = '', i = 0, m;
    re.lastIndex = 0;
    while ((m = re.exec(text))) {
      var s = m.index, e = s + m[0].length;
      if (wordish(text.charAt(s - 1)) || wordish(text.charAt(e))) continue;
      // Boston on the Lake Shore Limited means Boston South, not Boston North.
      if (lslCombined && m[0] === 'Boston' && /^ (South|Back Bay)\b/.test(text.slice(e)) &&
          froms.get(m[0]) && /Boston North/i.test(froms.get(m[0]))) continue;
      var inside = false;
      for (var q = 0; q < prot.length; q++) { if (s >= prot[q][0] && e <= prot[q][1]) { inside = true; break; } }
      if (inside) continue;
      out += text.slice(i, s) + froms.get(m[0]);
      i = e;
    }
    return out + text.slice(i);
  }

  // Section headings are fixed labels, not station names.
  function fixedSectionLabel(el) {
    return !!(el && el.closest && el.closest('.rr-lsl-toggle'));
  }
  function fixText(node) {
    var v = node.nodeValue;
    if (!v || !v.trim()) return;
    if (applied && applied.get(node) === v) return;
    var p = node.parentNode;
    if (!p || SKIP[p.nodeName] || fixedSectionLabel(p)) return;
    var lslCombined = !!(p.closest && p.closest('.rr-lsl-combined, .rr-lsl-station'));
    var nv = replaceIn(v, lslCombined);
    if (nv !== v) node.nodeValue = nv;
    if (applied) applied.set(node, node.nodeValue);
  }
  function fixAttrs(el) {
    if (!el || el.nodeType !== 1 || !el.hasAttribute || fixedSectionLabel(el)) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i];
      if (!el.hasAttribute(a)) continue;
      var v = el.getAttribute(a), nv = replaceIn(v);
      if (nv !== v) el.setAttribute(a, nv);
    }
    if (el.nodeName === 'INPUT' && /^(button|submit|reset)$/i.test(el.type || '')) {
      var iv = el.value, inv = replaceIn(iv);
      if (inv !== iv) el.value = inv;
    }
  }
  function walk(node) {
    if (!node) return;
    if (node.nodeType === 3) { fixText(node); return; }
    if (node.nodeType !== 1 && node.nodeType !== 11) return;
    if (node.nodeType === 1) {
      if (SKIP[node.nodeName]) return;
      fixAttrs(node);
    }
    var tw = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: function (n) { return n.nodeType === 1 && SKIP[n.nodeName] ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; }
    });
    var n;
    while ((n = tw.nextNode())) { if (n.nodeType === 3) fixText(n); else fixAttrs(n); }
  }
  function fixTitle() {
    if (!document.title) return;
    var t = replaceIn(document.title);
    if (t !== document.title) document.title = t;
  }
  var pending = [], scheduled = false;
  function flush() {
    scheduled = false;
    var list = pending; pending = [];
    if (!re) return;
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'characterData') fixText(m.target);
      else if (m.type === 'attributes') fixAttrs(m.target);
      else for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
    }
  }
  function startObserver() {
    if (observer || !root.MutationObserver || !document.documentElement) return;
    observer = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) pending.push(muts[i]);
      if (!scheduled) { scheduled = true; (root.queueMicrotask || setTimeout)(flush); }
    });
    observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function apply(data) {
    pairs = buildPairs(data);
    if (!pairs.length) {
      re = null; froms = null;
      if (observer) { observer.disconnect(); observer = null; }
      return;
    }
    froms = new Map();
    toList = [];
    pairs.forEach(function (p) { froms.set(p.from, p.to); if (p.to.indexOf(p.from) !== -1 && toList.indexOf(p.to) === -1) toList.push(p.to); });
    re = new RegExp(pairs.map(function (p) { return esc(p.from); }).join('|'), 'g');
    if (isAdminPage || disabled) return; // the admin editor shows original names
    var run = function () { walk(document.body || document.documentElement); fixTitle(); startObserver(); };
    if (document.body) run();
    else document.addEventListener('DOMContentLoaded', run, { once: true });
  }

  // ---------- loading ----------
  var cached = disabled ? null : readCache();
  var current = cached && cached.data ? cached.data : null;
  if (current) apply(current);
  var fresh = cached && Date.now() - Number(cached.at || 0) < TTL;
  var ready;
  if (disabled) ready = Promise.resolve({ overrides: {}, originals: {}, displays: {} });
  else if (fresh) ready = Promise.resolve(current);
  else ready = fetchDoc().then(function (data) {
    writeCache(data);
    current = data;
    apply(data);
    return data;
  }, function () {
    // Load failed: keep the last cached overrides, or the original names.
    return current || { overrides: {}, originals: {}, displays: {} };
  });

  root.rrNameOverrides = {
    KEY: KEY,
    TTL: TTL,
    docPath: DOC,
    ready: ready,
    get: function () { return current || { overrides: {}, originals: {}, displays: {} }; },
    set: function (data) { current = data; writeCache(data); apply(data); },
    refresh: function () { return fetchDoc().then(function (d) { current = d; writeCache(d); apply(d); return d; }); },
    restBase: restBase
  };
})(window);
