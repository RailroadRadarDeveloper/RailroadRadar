/* Admin-only MyTrips Wrapped. Stats come from the signed-in admin's trip log.
   No track art. Non-admins never get a button or an open viewer. */
(function (root) {
  'use strict';

  function showPlace(name) {
    var s = String(name || '').trim();
    if (!s || s === '?' || s.indexOf('@') >= 0) return '';
    if (/^place[-_]/i.test(s)) return '';
    if (/^[A-Z0-9]{2,5}$/.test(s)) return '';
    if (/^[A-Za-z0-9:_-]{1,24}$/.test(s) && /[0-9_\-]/.test(s)) return '';
    return s;
  }
  function addCount(map, key) {
    if (!key) return;
    map[key] = (map[key] || 0) + 1;
  }
  function topKey(map) {
    var best = '', n = 0;
    Object.keys(map).forEach(function (k) {
      if (map[k] > n) { n = map[k]; best = k; }
    });
    return { key: best, count: n };
  }
  function riderType(summary) {
    var top = summary.topRailroadId;
    var share = summary.trips ? summary.topRailroadTrips / summary.trips : 0;
    var commuter = { mbta: 1, mnr: 1, lirr: 1, njt: 1, ctrail: 1, marc: 1 };
    if (summary.railroadCount >= 3) return 'Explorer';
    if (top === 'amtrak' && summary.miles >= 150) return 'Long Distance';
    if (commuter[top] && share >= 0.7) return 'Commuter';
    if (summary.lineCount === 1 && summary.trips >= 2) return 'Regular';
    return 'Rider';
  }

  function buildWrapped(trips, api) {
    api = api || {};
    var milesOf = api.miles || function () { return 0; };
    var whenOf = api.when || function () { return null; };
    var railOf = api.rail || function (id) { return String(id || ''); };
    var lineOf = api.line || function () { return ''; };
    var placeOf = api.place || function () { return ''; };
    var list = Array.isArray(trips) ? trips : [];
    var years = {};
    list.forEach(function (trip) {
      var d = whenOf(trip);
      if (d && d.getFullYear) addCount(years, String(d.getFullYear()));
    });
    var yearPick = topKey(years);
    var year = yearPick.key ? Number(yearPick.key) : 0;
    var chosen = list.filter(function (trip) {
      if (!year) return true;
      var d = whenOf(trip);
      return d && d.getFullYear && d.getFullYear() === year;
    });
    if (!chosen.length) chosen = list;
    var yearLabel = year ? String(year) : 'All Logged Trips';
    if (!chosen.length) {
      return {
        yearLabel: yearLabel,
        cards: [{
          id: 'empty',
          kicker: 'MyTrips Wrapped',
          title: 'No Trips Logged Yet',
          big: '',
          lines: ['Log a trip in MyTrips and this page will use those trips.']
        }]
      };
    }
    var railroadTrips = {}, lineTrips = {}, places = {};
    var totalMiles = 0, milesKnown = 0, longest = null;
    chosen.forEach(function (trip) {
      var miles = Number(milesOf(trip)) || 0;
      if (miles > 0) { totalMiles += miles; milesKnown++; }
      if (!longest || miles > longest.miles) {
        longest = {
          miles: miles,
          origin: showPlace(placeOf(trip, 'origin')),
          dest: showPlace(placeOf(trip, 'dest'))
        };
      }
      var segs = Array.isArray(trip.segments) && trip.segments.length ? trip.segments : [trip];
      var seenRail = {};
      var namedPlace = false;
      segs.forEach(function (seg) {
        var rr = String((seg && seg.railroad) || trip.railroad || '').toLowerCase();
        if (rr && !seenRail[rr]) { seenRail[rr] = true; addCount(railroadTrips, rr); }
        var lineName = showPlace(lineOf(rr, seg && (seg.lineId || seg.line)) || '');
        if (lineName) addCount(lineTrips, lineName);
        [showPlace(seg && seg.originName), showPlace(seg && seg.destName)].forEach(function (name) {
          if (!name) return;
          namedPlace = true;
          addCount(places, name);
        });
      });
      if (!Object.keys(seenRail).length) {
        var only = String(trip.railroad || '').toLowerCase();
        if (only) addCount(railroadTrips, only);
      }
      if (!namedPlace) {
        addCount(places, showPlace(placeOf(trip, 'origin')));
        addCount(places, showPlace(placeOf(trip, 'dest')));
      }
    });
    var topRail = topKey(railroadTrips);
    var topLine = topKey(lineTrips);
    var topPlace = topKey(places);
    var railIds = Object.keys(railroadTrips);
    var summary = {
      trips: chosen.length,
      miles: totalMiles,
      milesKnown: milesKnown,
      topRailroadId: topRail.key,
      topRailroad: topRail.key ? (railOf(topRail.key) || topRail.key) : '',
      topRailroadTrips: topRail.count,
      railroadCount: railIds.length,
      lineCount: Object.keys(lineTrips).length,
      topLine: topLine.key,
      topLineTrips: topLine.count,
      placeCount: Object.keys(places).length,
      topPlace: topPlace.key,
      topPlaceTrips: topPlace.count,
      longest: longest
    };
    var mileText = milesKnown ? (Math.round(totalMiles).toLocaleString() + ' Miles') : 'Miles Not Recorded';
    var cards = [
      {
        id: 'cover',
        kicker: 'MyTrips Wrapped',
        title: year ? (yearLabel + ' In Review') : 'Your Logged Trips',
        big: String(chosen.length),
        lines: [chosen.length === 1 ? 'Trip on your log' : 'Trips on your log']
      },
      {
        id: 'trips',
        kicker: yearLabel,
        title: 'Your Trips',
        big: String(chosen.length),
        lines: ['Counted from MyTrips, not estimated.']
      },
      {
        id: 'miles',
        kicker: yearLabel,
        title: 'Miles Ridden',
        big: milesKnown ? Math.round(totalMiles).toLocaleString() : '—',
        lines: [milesKnown ? (api.approximate ? 'Approx. from your logged trips.' : 'From your logged trips.') : 'None of these trips have miles saved.']
      },
      {
        id: 'rail',
        kicker: yearLabel,
        title: 'Top Railroad',
        big: summary.topRailroad || '—',
        lines: [
          summary.topRailroad ? (summary.topRailroadTrips + (summary.topRailroadTrips === 1 ? ' trip' : ' trips')) : 'No railroad was saved on these trips.',
          railIds.length > 1 ? (railIds.length + ' railroads in total') : ''
        ]
      },
      {
        id: 'line',
        kicker: yearLabel,
        title: 'Favorite Line',
        big: summary.topLine || '—',
        lines: [summary.topLine ? (summary.topLineTrips + (summary.topLineTrips === 1 ? ' ride' : ' rides')) : 'No line name was saved on these trips.']
      },
      {
        id: 'places',
        kicker: yearLabel,
        title: 'Places You Rode',
        big: String(summary.placeCount),
        lines: [
          summary.placeCount === 1 ? 'Station on your trips' : 'Stations on your trips',
          summary.topPlace ? ('Most often: ' + summary.topPlace) : ''
        ]
      },
      {
        id: 'longest',
        kicker: yearLabel,
        title: 'Longest Trip',
        big: longest && longest.miles > 0 ? (Math.round(longest.miles).toLocaleString() + ' Miles') : '—',
        lines: [
          (longest && longest.origin && longest.dest) ? (longest.origin + ' to ' + longest.dest) : 'Origin and destination were not both saved.'
        ]
      },
      {
        id: 'ticket',
        ticket: true,
        kicker: 'MyTrips Wrapped',
        title: riderType(summary),
        big: yearLabel,
        lines: [
          chosen.length + (chosen.length === 1 ? ' Trip' : ' Trips'),
          mileText,
          summary.topRailroad || 'Railroad not saved'
        ]
      }
    ];
    cards.forEach(function (card) { card.lines = (card.lines || []).filter(Boolean); });
    return { yearLabel: yearLabel, cards: cards, summary: summary };
  }
  root.rrWrappedBuild = buildWrapped;

  if (!root.document) return;

  var index = 0;
  var pack = null;
  var openEl = null;

  function adminNow() {
    try { return !!(root.rrWrappedIsAdmin && root.rrWrappedIsAdmin()); } catch (_) { return false; }
  }
  function setOne(btn, show) {
    if (!btn) return;
    if (show) {
      btn.hidden = false;
      btn.classList.add('is-visible');
      btn.setAttribute('aria-hidden', 'false');
    } else {
      btn.hidden = true;
      btn.classList.remove('is-visible');
      btn.setAttribute('aria-hidden', 'true');
    }
  }
  function setEntry(on) {
    var show = !!(on && adminNow());
    setOne(document.getElementById('rr-wrapped-open'), show);
    setOne(document.getElementById('rr-tracked-banner'), show);
    if (!show) closeViewer();
  }
  root.rrWrappedOnAdmin = setEntry;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }
  function cardHtml(card) {
    var lines = (card.lines || []).map(function (line) { return '<p>' + esc(line) + '</p>'; }).join('');
    var big = card.big ? '<div class="rr-wrapped-big">' + esc(card.big) + '</div>' : '';
    var klass = 'rr-wrapped-card' + (card.ticket ? ' is-ticket' : '');
    return '<article class="' + klass + '" data-card="' + esc(card.id) + '">' +
      '<img class="rr-wrapped-lockup" src="/assets/brand/mytrips-logo-wide.png" alt="MyTrips by RailroadRadar">' +
      '<p class="rr-wrapped-kicker">' + esc(card.kicker) + '</p>' +
      '<h2>' + esc(card.title) + '</h2>' +
      big + lines +
      '<img class="rr-wrapped-mark" src="/assets/logo.png" alt="RailroadRadar">' +
      '</article>';
  }
  function paint() {
    var host = document.getElementById('rr-wrapped-stage');
    var status = document.getElementById('rr-wrapped-count');
    if (!host || !pack) return;
    var card = pack.cards[index] || pack.cards[0];
    host.innerHTML = cardHtml(card);
    if (status) status.textContent = (index + 1) + ' of ' + pack.cards.length;
  }
  function closeViewer() {
    var el = document.getElementById('rr-wrapped');
    if (!el) return;
    el.hidden = true;
    el.setAttribute('aria-hidden', 'true');
  }
  function ensureViewer() {
    if (document.getElementById('rr-wrapped')) return;
    var el = document.createElement('div');
    el.id = 'rr-wrapped';
    el.hidden = true;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="rr-wrapped-shell" role="dialog" aria-modal="true" aria-labelledby="rr-wrapped-title">' +
      '<div class="rr-wrapped-top"><h2 id="rr-wrapped-title">Wrapped</h2><span id="rr-wrapped-count"></span>' +
      '<button type="button" class="rr-wrapped-close" id="rr-wrapped-close">Close</button></div>' +
      '<div id="rr-wrapped-stage"></div>' +
      '<p class="rr-wrapped-note" id="rr-wrapped-note"></p>' +
      '<div class="rr-wrapped-actions">' +
      '<button type="button" id="rr-wrapped-prev">Back</button>' +
      '<button type="button" id="rr-wrapped-next">Next</button>' +
      '<button type="button" id="rr-wrapped-save">Save Image</button>' +
      '<button type="button" id="rr-wrapped-square">Save Square</button>' +
      '</div></div>';
    document.body.appendChild(el);
    el.querySelector('#rr-wrapped-close').addEventListener('click', closeViewer);
    el.querySelector('#rr-wrapped-prev').addEventListener('click', function () {
      if (!pack) return;
      index = (index - 1 + pack.cards.length) % pack.cards.length;
      paint();
    });
    el.querySelector('#rr-wrapped-next').addEventListener('click', function () {
      if (!pack) return;
      index = (index + 1) % pack.cards.length;
      paint();
    });
    el.querySelector('#rr-wrapped-save').addEventListener('click', function () { saveCard(false); });
    el.querySelector('#rr-wrapped-square').addEventListener('click', function () { saveCard(true); });
    document.addEventListener('keydown', function (e) {
      var box = document.getElementById('rr-wrapped');
      if (!box || box.hidden) return;
      if (e.key === 'Escape') closeViewer();
    });
  }
  function loadImage(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }
  function wrapLines(ctx, text, max) {
    var words = String(text || '').split(/\s+/).filter(Boolean);
    var lines = [], cur = '';
    words.forEach(function (word) {
      var next = cur ? (cur + ' ' + word) : word;
      if (cur && ctx.measureText(next).width > max) { lines.push(cur); cur = word; }
      else cur = next;
    });
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }
  async function drawCard(card, square) {
    var w = square ? 1080 : 1080;
    var h = square ? 1080 : 1920;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#07093e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0ac700';
    ctx.fillRect(0, 0, w, 18);
    var lockup = await loadImage('/assets/brand/mytrips-logo-wide.png');
    var mark = await loadImage('/assets/logo.png');
    var pad = 72;
    if (lockup) {
      var lw = Math.min(w - pad * 2, 760);
      var lh = lw * (lockup.naturalHeight / lockup.naturalWidth);
      ctx.drawImage(lockup, pad, square ? 48 : 88, lw, lh);
    }
    var y = square ? 250 : 360;
    ctx.fillStyle = '#0ac700';
    ctx.font = '600 36px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(card.kicker || '', pad, y);
    y += square ? 70 : 90;
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 64px "Segoe UI", system-ui, sans-serif';
    wrapLines(ctx, card.title || '', w - pad * 2).forEach(function (line) {
      ctx.fillText(line, pad, y);
      y += 76;
    });
    if (card.big) {
      y += square ? 20 : 40;
      ctx.font = '700 ' + (square ? 92 : 120) + 'px "Segoe UI", system-ui, sans-serif';
      wrapLines(ctx, card.big, w - pad * 2).slice(0, 3).forEach(function (line) {
        ctx.fillText(line, pad, y);
        y += square ? 100 : 128;
      });
    }
    y += 16;
    ctx.fillStyle = '#d5d8ea';
    ctx.font = '500 36px "Segoe UI", system-ui, sans-serif';
    (card.lines || []).forEach(function (line) {
      wrapLines(ctx, line, w - pad * 2).forEach(function (part) {
        ctx.fillText(part, pad, y);
        y += 48;
      });
    });
    if (mark) {
      var mw = 280;
      var mh = mw * (mark.naturalHeight / mark.naturalWidth);
      ctx.drawImage(mark, w - mw - pad, h - mh - (square ? 48 : 72), mw, mh);
    }
    return await new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) { blob ? resolve(blob) : reject(new Error('Could not create PNG')); }, 'image/png');
    });
  }
  async function saveCard(square) {
    if (!adminNow() || !pack) return;
    var note = document.getElementById('rr-wrapped-note');
    var card = pack.cards[index];
    try {
      var blob = await drawCard(card, square);
      var name = 'railroadradar-wrapped-' + (card.id || 'card') + (square ? '-square' : '') + '.png';
      if (root.rrWrappedSharePng) await root.rrWrappedSharePng(blob, name);
      else {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { try { a.remove(); } catch (_) {} }, 1000);
      }
      if (note) note.textContent = square ? 'Square image saved.' : 'Story image saved.';
    } catch (err) {
      if (note) note.textContent = 'Could not create the image.';
    }
  }
  async function openViewer() {
    if (!adminNow()) return;
    ensureViewer();
    var el = document.getElementById('rr-wrapped');
    var note = document.getElementById('rr-wrapped-note');
    el.hidden = false;
    el.setAttribute('aria-hidden', 'false');
    if (note) note.textContent = 'Loading your trips…';
    var loaded = null;
    try { loaded = await root.rrWrappedLoadTrips(); } catch (err) { loaded = null; }
    if (!adminNow()) { closeViewer(); return; }
    if (!loaded || !Array.isArray(loaded.trips)) {
      if (note) note.textContent = 'Your trips could not be loaded.';
      pack = buildWrapped([], {});
      index = 0;
      paint();
      return;
    }
    pack = buildWrapped(loaded.trips, {
      approximate: loaded.milesExact === false || loaded.complete === false,
      miles: root.rrWrappedMiles,
      when: root.rrWrappedWhen,
      rail: root.rrWrappedRailLabel,
      line: root.rrWrappedLineName,
      place: root.rrWrappedPlace
    });
    index = 0;
    if (note) note.textContent = '';
    paint();
  }

  function wire() {
    ['rr-wrapped-open', 'rr-tracked-banner'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el || el.getAttribute('data-wired') === '1') return;
      el.setAttribute('data-wired', '1');
      el.addEventListener('click', function () { openViewer(); });
    });
    openEl = document.getElementById('rr-wrapped-open');
    setEntry(adminNow());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})(typeof window !== 'undefined' ? window : globalThis);
