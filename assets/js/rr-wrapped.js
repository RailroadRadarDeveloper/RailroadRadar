/* Admin-only MyTrips Wrapped. Stats come from the signed-in admin's trip log.
   No track art. Non-admins never get a button or an open viewer. */
(function (root) {
  'use strict';

  var DISPLAY = '"RR Wrapped", "Arial Rounded MT Bold", "Trebuchet MS", sans-serif';
  var EMOJI = '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  var STAGE = '#14082a';
  /* Approximate statute miles. A line is shown only when the logged total reaches it, and multiples round down. */
  var MILE_HOPS = [
    { miles: 215, one: 'the ride from Boston to New York', many: 'rides from Boston to New York' },
    { miles: 440, one: 'the ride from Boston to Washington', many: 'rides from Boston to Washington' },
    { miles: 790, one: 'the ride from New York to Chicago', many: 'rides from New York to Chicago' },
    { miles: 2800, one: 'a coast-to-coast trip', many: 'coast-to-coast trips' },
    { miles: 24901, one: 'a lap around the Earth', many: 'laps around the Earth' }
  ];
  var BLOB_POS = [
    { x: 0.96, y: 0.04, s: 0.54 },
    { x: -0.06, y: 0.84, s: 0.58 },
    { x: 0.9, y: 1.02, s: 0.38 }
  ];
  var TONES = {
    cover: tone(false, ['#6D28D9', '#07093e', '#3B0764'], '#ffffff', '#FFE14A', ['#FF4D00', '#0ac700', '#FFE14A']),
    trips: tone(true, ['#B6FF4A', '#0ac700', '#E4FF6A'], '#07093e', '#07093e', ['#ffffff', '#FF4D00', '#FFE14A']),
    miles: tone(true, ['#FF4D00', '#FF8A00', '#FFE14A'], '#07093e', '#07093e', ['#ffffff', '#0ac700', '#7C3AED']),
    rail: tone(false, ['#2E1065', '#5B21B6', '#07093e'], '#ffffff', '#FFE14A', ['#0ac700', '#38BDF8', '#FF4D00']),
    line: tone(false, ['#0369A1', '#07093e', '#0C4A6E'], '#ffffff', '#FFE14A', ['#38BDF8', '#0ac700', '#FF4D00']),
    places: tone(true, ['#FFE14A', '#FFB703', '#FF7A00'], '#07093e', '#07093e', ['#ffffff', '#0ac700', '#7C3AED']),
    longest: tone(false, ['#07093e', '#065F46', '#022C22'], '#ffffff', '#FFE14A', ['#0ac700', '#FFE14A', '#38BDF8']),
    ticket: tone(true, ['#FFF6CC', '#FFE14A', '#FFC107'], '#07093e', '#07093e', ['#0ac700', '#7C3AED', '#FF4D00']),
    empty: tone(false, ['#07093e', '#4C1D95', '#064E3B'], '#ffffff', '#FFE14A', ['#0ac700', '#FFE14A', '#FF4D00'])
  };

  function tone(light, bg, ink, kicker, blob) {
    return {
      light: light,
      bg: bg,
      ink: ink,
      kicker: kicker,
      blob: blob,
      spark: light ? ['#07093e', '#ffffff', '#FF4D00', '#7C3AED', '#0ac700'] : ['#FFE14A', '#ffffff', '#0ac700', '#FF4D00', '#38BDF8'],
      bar: light ? 'rgba(7,9,62,.28)' : 'rgba(255,255,255,.38)',
      barOn: light ? '#07093e' : '#ffffff'
    };
  }
  function showPlace(name) {
    var s = String(name || '').trim();
    if (!s || s === '?' || s.indexOf('@') >= 0) return '';
    if (/^place[-_]/i.test(s)) return '';
    if (/^[A-Z0-9]{2,5}$/.test(s)) return '';
    if (/^[A-Za-z0-9:_-]{1,24}$/.test(s) && /[0-9_\-]/.test(s)) return '';
    if (/^[A-Za-z0-9]{20,}$/.test(s)) return '';
    return s;
  }
  function publicName(name) {
    var s = String(name || '').trim();
    if (!s || s.indexOf('@') >= 0) return '';
    if (/^[A-Za-z0-9]{20,}$/.test(s)) return '';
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
  function formatNum(n) {
    return Math.round(Number(n) || 0).toLocaleString();
  }
  function mileQuip(miles) {
    var n = Math.round(Number(miles) || 0);
    if (!(n > 0)) return '';
    var best = null;
    var bestCover = 0;
    MILE_HOPS.forEach(function (hop) {
      var times = Math.floor(n / hop.miles);
      if (times < 1) return;
      var cover = times * hop.miles;
      if (!best || cover > bestCover) {
        best = { hop: hop, times: times };
        bestCover = cover;
      }
    });
    if (!best) {
      if (n >= 27) return 'Longer than a marathon, and you got a seat.';
      if (n >= 10) return 'A cozy mileage total with a view.';
      return 'A short hop with a great view.';
    }
    if (best.times === 1) return 'That is about ' + best.hop.one + '.';
    return 'That is about ' + best.times + ' ' + best.hop.many + '.';
  }
  function withYear(year, sentence) {
    if (!year || !sentence) return sentence;
    return 'In ' + year + ', ' + sentence.charAt(0).toLowerCase() + sentence.slice(1);
  }
  function riderType(summary) {
    var miles = summary.miles || 0;
    var longest = summary.longest && summary.longest.miles > 0 ? summary.longest.miles : 0;
    if (miles >= 24901) return { name: 'Earth Lapper', emoji: '🌍' };
    if (miles >= 2800) return { name: 'Coast to Coast Rider', emoji: '🌅' };
    if (longest >= 500) return { name: 'Long Haul Legend', emoji: '🥇' };
    if (summary.railroadCount >= 4) return { name: 'Railroad Hopper', emoji: '🎟️' };
    if (summary.placeCount >= 12) return { name: 'Station Collector', emoji: '📍' };
    if (summary.trips >= 40) return { name: "Conductor's Favorite", emoji: '🚆' };
    if (summary.trips >= 12) return { name: 'Window Seat Regular', emoji: '🪟' };
    if (miles >= 400) return { name: 'Mileage Collector', emoji: '✨' };
    if (summary.trips >= 3) return { name: 'Getting the Hang of It', emoji: '😎' };
    if (summary.trips === 2) return { name: 'Back for Seconds', emoji: '✌️' };
    return { name: 'First Timer', emoji: '🌟' };
  }
  function hashId(id) {
    var s = String(id || 'x'), h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function deco(id) {
    var rand = mulberry32(hashId(id));
    var bits = [];
    var guards = 0;
    while (bits.length < 14 && guards < 180) {
      guards++;
      var x = rand();
      var y = rand();
      var inText = x > 0.04 && x < 0.86 && y > 0.2 && y < 0.8;
      var onLogo = y < 0.22 && x > 0.04 && x < 0.84;
      var onMark = y > 0.82 && x > 0.48;
      var onProgress = y > 0.012 && y < 0.075 && x > 0.03 && x < 0.97;
      if (inText || onLogo || onMark || onProgress) continue;
      var kindRoll = rand();
      bits.push({
        x: Math.round(x * 1000) / 1000,
        y: Math.round(y * 1000) / 1000,
        s: Math.round((0.014 + rand() * 0.02) * 1000) / 1000,
        rot: Math.floor(rand() * 180),
        kind: kindRoll > 0.72 ? 'sq' : (kindRoll > 0.45 ? 'pill' : 'dot'),
        ci: Math.floor(rand() * 5)
      });
    }
    return bits;
  }
  function bigKind(text, numeric) {
    if (numeric) return 'num';
    var n = String(text || '').length;
    if (n > 18) return 'long';
    if (n > 12) return 'mid';
    return 'short';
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
          tone: 'empty',
          emoji: '✨',
          kicker: 'MyTrips Wrapped',
          title: 'Your Story Starts Here',
          big: '',
          lines: ['Log a trip in MyTrips and we will roll out the good stuff.']
        }]
      };
    }
    var railroadTrips = {}, lineTrips = {}, places = {};
    var totalMiles = 0, milesKnown = 0, longest = null;
    chosen.forEach(function (trip) {
      var miles = Number(milesOf(trip)) || 0;
      if (miles > 0) { totalMiles += miles; milesKnown++; }
      var origin = showPlace(placeOf(trip, 'origin'));
      var dest = showPlace(placeOf(trip, 'dest'));
      if (!longest || miles > longest.miles) longest = { miles: miles, origin: origin, dest: dest };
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
        addCount(places, origin);
        addCount(places, dest);
      }
    });
    var topRail = topKey(railroadTrips);
    var topLine = topKey(lineTrips);
    var topPlace = topKey(places);
    var railIds = Object.keys(railroadTrips);
    var railLabel = topRail.key ? (publicName(railOf(topRail.key)) || publicName(topRail.key)) : '';
    var summary = {
      trips: chosen.length,
      miles: totalMiles,
      milesKnown: milesKnown,
      topRailroadId: topRail.key,
      topRailroad: railLabel,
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
    var n = chosen.length;
    var when = year ? ' this year' : '';
    var coverLine = n === 1
      ? ('You rode 1 trip' + when + '. A classic opening act.')
      : ('You rode ' + n + ' trips' + when + '. Someone call the conductor 🚆');
    var rhythm = rhythmCard(n, year);
    var mileLines = [];
    if (!(totalMiles > 0)) {
      mileLines.push(year ? ('No miles written down for ' + year + ' yet. The ride still counts.') : 'No miles written down yet. The ride still counts.');
    } else {
      mileLines.push(withYear(year, mileQuip(totalMiles)));
      if (milesKnown < n) mileLines.push('Some rides never wrote their miles down.');
      else if (api.approximate) mileLines.push('Give or take a station or two.');
    }
    var railLines = [];
    if (!railLabel) railLines.push('The railroad never made the log. It can come to the next party.');
    else if (topRail.count === n && n > 1) railLines.push(railLabel + ' got every trip. Loyal, and it noticed.');
    else if (topRail.count === 1) railLines.push(railLabel + ' showed up on your ride. A promising start.');
    else railLines.push(railLabel + ' showed up on ' + topRail.count + ' trips. It basically knows your coffee order.');
    if (railLabel && railIds.length > 1) {
      var others = railIds.length - 1;
      railLines.push('You also hopped ' + others + ' other ' + (others === 1 ? 'railroad' : 'railroads') + '.');
    }
    var lineCard = {
      id: 'line',
      tone: 'line',
      emoji: '🔁',
      kicker: 'MyTrips Wrapped',
      title: 'The Route You Repeat',
      big: summary.topLine || '',
      lines: [summary.topLine
        ? ('You came back ' + summary.topLineTrips + (summary.topLineTrips === 1 ? ' time' : ' times') + '. It missed you too.')
        : 'No favorite route yet. Every line is still a maybe.']
    };
    var placeLines;
    var placeBig = '';
    var placeCountUp = null;
    if (!summary.placeCount) placeLines = ['The stations are still a secret. Add a stop next time.'];
    else if (summary.placeCount === 1) {
      placeBig = '1';
      placeCountUp = 1;
      placeLines = [summary.topPlace ? (summary.topPlace + ' is your one and only so far.') : 'One place so far. A perfect start.'];
    } else {
      placeBig = String(summary.placeCount);
      placeCountUp = summary.placeCount;
      placeLines = [summary.topPlace ? (summary.topPlace + ' saw you the most.') : 'Look at you, getting around.'];
    }
    var longLines;
    var longBig = '';
    var longCount = null;
    if (longest && longest.miles > 0) {
      longBig = formatNum(longest.miles);
      longCount = Math.round(longest.miles);
      longLines = [(longest.origin && longest.dest)
        ? (longest.origin + ' to ' + longest.dest + '. Stretch day, and worth it.')
        : 'The endpoints stayed home, but the miles did not.'];
    } else if (longest && longest.origin && longest.dest) {
      longLines = [longest.origin + ' to ' + longest.dest + '. The miles never got written down.'];
    } else {
      longLines = ['Your longest ride is still a mystery. Next time, write it down.'];
    }
    var rider = riderType(summary);
    var mileText = totalMiles > 0 ? (formatNum(totalMiles) + ' miles of good windows') : 'Miles still catching up';
    var cards = [
      {
        id: 'cover',
        tone: 'cover',
        emoji: '🚆',
        kicker: 'MyTrips Wrapped',
        title: year ? ('Your ' + year) : 'Your Trips',
        big: String(n),
        countUp: n,
        lines: [coverLine]
      },
      {
        id: 'trips',
        tone: 'trips',
        emoji: '🎉',
        kicker: 'MyTrips Wrapped',
        title: rhythm.title,
        big: rhythm.big,
        countUp: rhythm.countUp,
        lines: rhythm.lines
      },
      {
        id: 'miles',
        tone: 'miles',
        emoji: '🌤️',
        kicker: 'MyTrips Wrapped',
        title: 'Window Seat Miles',
        big: totalMiles > 0 ? formatNum(totalMiles) : '',
        countUp: totalMiles > 0 ? Math.round(totalMiles) : null,
        lines: mileLines
      },
      {
        id: 'rail',
        tone: 'rail',
        emoji: '💚',
        kicker: 'MyTrips Wrapped',
        title: 'Your Usual Railroad',
        big: railLabel,
        lines: railLines
      },
      lineCard,
      {
        id: 'places',
        tone: 'places',
        emoji: '📍',
        kicker: 'MyTrips Wrapped',
        title: 'Where You Popped Up',
        big: placeBig,
        countUp: placeCountUp,
        lines: placeLines
      },
      {
        id: 'longest',
        tone: 'longest',
        emoji: '🌅',
        kicker: 'MyTrips Wrapped',
        title: 'Your Longest Sit',
        big: longBig,
        countUp: longCount,
        lines: longLines
      },
      {
        id: 'ticket',
        tone: 'ticket',
        ticket: true,
        emoji: rider.emoji,
        kicker: 'MyTrips Wrapped',
        title: 'Admit One',
        big: rider.name,
        lines: [
          (year ? year + ' Rider' : 'All Time Rider'),
          n + (n === 1 ? ' trip in the books' : ' trips in the books'),
          mileText,
          railLabel ? (railLabel + ' was the usual') : 'The usual railroad is still a surprise'
        ]
      }
    ];
    cards.forEach(function (card) {
      card.lines = (card.lines || []).filter(Boolean);
      if (card.countUp == null || !isFinite(Number(card.countUp))) delete card.countUp;
    });
    return { yearLabel: yearLabel, cards: cards, summary: summary };
  }

  function rhythmCard(n, year) {
    if (year && n > 1 && n < 365) {
      var every = Math.max(1, Math.round(365 / n));
      if (every === 1) return { title: 'A Ride a Day', big: String(n), countUp: n, lines: ['You basically live on board.'] };
      return { title: 'Days Between Rides', big: String(every), countUp: every, lines: ['Your calendar is jealous.'] };
    }
    if (year && n >= 365) return { title: 'A Ride a Day', big: String(n), countUp: n, lines: ['More than a trip a day. The conductor should name a seat after you.'] };
    if (n === 1) return { title: 'Opening Act', big: '1', countUp: 1, lines: ['Every regular started right here.'] };
    return { title: 'In the Books', big: String(n), countUp: n, lines: ['That is a hobby with a timetable.'] };
  }

  root.rrWrappedBuild = buildWrapped;

  if (!root.document) return;

  var index = 0;
  var pack = null;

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
  function cardHtml(card, opts) {
    opts = opts || {};
    var toneId = TONES[card.tone] ? card.tone : 'cover';
    var look = TONES[toneId];
    var total = Math.max(1, opts.total || 1);
    var at = Math.max(0, Math.min(total - 1, opts.index || 0));
    var still = !!opts.still;
    var square = !!opts.square;
    var numeric = card.countUp != null && isFinite(Number(card.countUp));
    var kind = bigKind(card.big, numeric);
    var vars = '--rrw-a:' + look.bg[0] + ';--rrw-b:' + look.bg[1] + ';--rrw-c:' + look.bg[2] +
      ';--rrw-ink:' + look.ink + ';--rrw-kicker:' + look.kicker +
      ';--rrw-bar:' + look.bar + ';--rrw-bar-on:' + look.barOn + ';';
    var prog = '';
    for (var i = 0; i < total; i++) {
      var state = i < at ? 'is-done' : (i === at ? 'is-now' : '');
      prog += '<i class="' + state + '"><b></b></i>';
    }
    var blobs = BLOB_POS.map(function (blob, bi) {
      var color = look.blob[bi % look.blob.length];
      return '<span class="rr-wrapped-blob" style="left:' + (blob.x * 100) + '%;top:' + (blob.y * 100) + '%;width:' + (blob.s * 100) + '%;background:' + color + '"></span>';
    }).join('');
    var bits = deco(card.id).map(function (bit) {
      var color = look.spark[bit.ci % look.spark.length];
      return '<span class="rr-wrapped-bit is-' + bit.kind + '" style="left:' + (bit.x * 100) + '%;top:' + (bit.y * 100) + '%;--s:' + (bit.s * 100) + '%;--rot:' + bit.rot + 'deg;background:' + color + '"></span>';
    }).join('');
    var lines = (card.lines || []).map(function (line) { return '<p>' + esc(line) + '</p>'; }).join('');
    var big = card.big
      ? ('<div class="rr-wrapped-big is-' + kind + '"' + (numeric ? (' data-count="' + Number(card.countUp) + '"') : '') + '>' + esc(card.big) + '</div>')
      : '';
    var notches = card.ticket
      ? '<span class="rr-wrapped-notch is-left" aria-hidden="true"></span><span class="rr-wrapped-notch is-right" aria-hidden="true"></span>'
      : '';
    var hits = (opts.hits !== false && !opts.export)
      ? '<button type="button" class="rr-wrapped-hit is-prev" tabindex="-1" aria-label="Previous story"></button><button type="button" class="rr-wrapped-hit is-next" tabindex="-1" aria-label="Next story"></button>'
      : '';
    var klass = 'rr-wrapped-card' +
      (still ? ' is-still' : '') +
      (square ? ' is-square' : '') +
      (card.ticket ? ' is-ticket' : '') +
      (look.light ? ' is-light' : ' is-dark');
    return '<article class="' + klass + '" data-card="' + esc(card.id) + '" data-tone="' + esc(toneId) + '" style="' + vars + '">' +
      '<div class="rr-wrapped-progress" aria-hidden="true">' + prog + '</div>' +
      '<div class="rr-wrapped-shapes" aria-hidden="true">' + blobs + bits + '</div>' +
      notches +
      '<div class="rr-wrapped-plate"><img class="rr-wrapped-lockup" src="/assets/brand/mytrips-logo-wide.png" alt="MyTrips by RailroadRadar"></div>' +
      '<div class="rr-wrapped-story">' +
        '<div class="rr-wrapped-emoji" aria-hidden="true">' + (card.emoji || '') + '</div>' +
        '<p class="rr-wrapped-kicker">' + esc(card.kicker || 'MyTrips Wrapped') + '</p>' +
        '<h2>' + esc(card.title || '') + '</h2>' +
        big +
        (lines ? ('<div class="rr-wrapped-lines">' + lines + '</div>') : '') +
      '</div>' +
      '<div class="rr-wrapped-plate is-mark"><img class="rr-wrapped-mark" src="/assets/logo.png" alt="RailroadRadar"></div>' +
      hits +
      '</article>';
  }
  root.rrWrappedCardHtml = cardHtml;

  function paint() {
    var host = document.getElementById('rr-wrapped-stage');
    var status = document.getElementById('rr-wrapped-count');
    if (!host || !pack) return;
    var card = pack.cards[index] || pack.cards[0];
    host.innerHTML = cardHtml(card, { index: index, total: pack.cards.length });
    if (status) status.textContent = (index + 1) + ' of ' + pack.cards.length;
    countUp(host);
  }
  function countUp(host) {
    var el = host.querySelector('.rr-wrapped-big[data-count]');
    if (!el) return;
    var target = Number(el.getAttribute('data-count'));
    if (!isFinite(target)) return;
    var reduce = false;
    try { reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) {}
    if (reduce || el.closest('.is-still')) {
      el.textContent = formatNum(target);
      return;
    }
    var t0 = null;
    var dur = 900;
    el.textContent = formatNum(0);
    function frame(now) {
      if (!el.isConnected) return;
      if (t0 == null) t0 = now;
      var p = Math.min(1, (now - t0) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = formatNum(target * eased);
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = formatNum(target);
    }
    requestAnimationFrame(frame);
  }
  function closeViewer() {
    var el = document.getElementById('rr-wrapped');
    if (!el) return;
    el.hidden = true;
    el.setAttribute('aria-hidden', 'true');
  }
  function step(delta) {
    if (!pack || !pack.cards.length) return;
    index = (index + delta + pack.cards.length) % pack.cards.length;
    paint();
  }
  function ensureViewer() {
    if (document.getElementById('rr-wrapped')) return;
    var el = document.createElement('div');
    el.id = 'rr-wrapped';
    el.hidden = true;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="rr-wrapped-shell" role="dialog" aria-modal="true" aria-labelledby="rr-wrapped-title">' +
      '<div class="rr-wrapped-top"><h2 id="rr-wrapped-title">MyTrips Wrapped</h2><span id="rr-wrapped-count"></span>' +
      '<button type="button" class="rr-wrapped-close" id="rr-wrapped-close">Close</button></div>' +
      '<div id="rr-wrapped-stage"></div>' +
      '<p class="rr-wrapped-note" id="rr-wrapped-note"></p>' +
      '<div class="rr-wrapped-actions">' +
      '<button type="button" id="rr-wrapped-prev">Back</button>' +
      '<button type="button" id="rr-wrapped-next">Next</button>' +
      '<button type="button" id="rr-wrapped-save">Save Image (9:16)</button>' +
      '<button type="button" id="rr-wrapped-square">Save Square (1:1)</button>' +
      '</div></div>';
    document.body.appendChild(el);
    el.querySelector('#rr-wrapped-close').addEventListener('click', closeViewer);
    el.querySelector('#rr-wrapped-prev').addEventListener('click', function () { step(-1); });
    el.querySelector('#rr-wrapped-next').addEventListener('click', function () { step(1); });
    el.querySelector('#rr-wrapped-save').addEventListener('click', function () { saveCard(false); });
    el.querySelector('#rr-wrapped-square').addEventListener('click', function () { saveCard(true); });
    el.querySelector('#rr-wrapped-stage').addEventListener('click', function (e) {
      var hit = e.target && e.target.closest ? e.target.closest('.rr-wrapped-hit') : null;
      if (!hit) return;
      step(hit.classList.contains('is-prev') ? -1 : 1);
    });
    document.addEventListener('keydown', function (e) {
      var box = document.getElementById('rr-wrapped');
      if (!box || box.hidden) return;
      if (e.key === 'Escape') closeViewer();
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
    });
  }
  var imageCache = {};
  function loadImage(src) {
    if (imageCache[src]) return imageCache[src];
    imageCache[src] = new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
    return imageCache[src];
  }
  function wrapLines(ctx, text, max) {
    var words = String(text || '').split(/\s+/).filter(Boolean);
    var lines = [];
    var cur = '';
    function take(word) {
      if (!word) return;
      var next = cur ? (cur + ' ' + word) : word;
      if (cur && ctx.measureText(next).width > max) {
        lines.push(cur);
        cur = '';
        take(word);
        return;
      }
      if (!cur && ctx.measureText(word).width > max && word.length > 1) {
        var cut = word.length - 1;
        while (cut > 1 && ctx.measureText(word.slice(0, cut)).width > max) cut--;
        lines.push(word.slice(0, cut));
        take(word.slice(cut));
        return;
      }
      cur = next;
    }
    words.forEach(take);
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }
  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
  function fontPx(size) {
    return '700 ' + Math.max(8, Math.round(size)) + 'px ' + DISPLAY;
  }
  async function drawCard(card, square, opts) {
    opts = opts || {};
    var w = 1080;
    var h = square ? 1080 : 1920;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    var look = TONES[card.tone] || TONES.cover;
    var at = opts.index != null ? opts.index : index;
    var total = opts.total != null ? opts.total : (pack && pack.cards ? pack.cards.length : 1);
    try {
      if (document.fonts && document.fonts.load) {
        await document.fonts.load(fontPx(w * 0.2));
        await document.fonts.ready;
      }
    } catch (_) {}
    var lockup = await loadImage('/assets/brand/mytrips-logo-wide.png');
    var mark = await loadImage('/assets/logo.png');
    paintCanvas(ctx, card, look, w, h, !!square, at, total, lockup, mark);
    return await new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) { blob ? resolve(blob) : reject(new Error('Could not create PNG')); }, 'image/png');
    });
  }
  function paintCanvas(ctx, card, look, w, h, square, at, total, lockup, mark) {
    var g = ctx.createLinearGradient(w * 0.12, 0, w * 0.88, h);
    g.addColorStop(0, look.bg[0]);
    g.addColorStop(0.46, look.bg[1]);
    g.addColorStop(1, look.bg[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    BLOB_POS.forEach(function (blob, bi) {
      ctx.save();
      ctx.filter = 'blur(' + Math.round(w * 0.028) + 'px)';
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = look.blob[bi % look.blob.length];
      ctx.beginPath();
      ctx.arc(blob.x * w, blob.y * h, (blob.s * w) / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    deco(card.id).forEach(function (bit) {
      var bw = bit.s * w;
      var bh = bit.kind === 'pill' ? bw * 0.42 : bw;
      ctx.save();
      ctx.translate(bit.x * w, bit.y * h);
      ctx.rotate(bit.rot * Math.PI / 180);
      ctx.fillStyle = look.spark[bit.ci % look.spark.length];
      if (bit.kind === 'dot') {
        ctx.beginPath();
        ctx.arc(0, 0, bw / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        roundRect(ctx, -bw / 2, -bh / 2, bw, bh, bit.kind === 'pill' ? bh / 2 : bw * 0.22);
        ctx.fill();
      }
      ctx.restore();
    });

    var pad = w * (square ? 0.06 : 0.07);
    var contentW = w - pad * 2;
    var platePad = w * 0.018;
    var lockW = contentW * (square ? 0.7 : 0.78);
    var lockInner = lockW - platePad * 2;
    var lockH = lockup ? lockInner * (lockup.naturalHeight / lockup.naturalWidth) : 0;
    var lockBlock = lockup ? (lockH + platePad * 2) : 0;
    var markW = contentW * (square ? 0.4 : 0.46);
    var markInner = markW - platePad * 2;
    var markH = mark ? markInner * (mark.naturalHeight / mark.naturalWidth) : 0;
    var markBlock = mark ? (markH + platePad * 2) : 0;
    var top = h * (square ? 0.09 : 0.085);
    var bottom = h - h * (square ? 0.045 : 0.04);
    var numeric = card.countUp != null && isFinite(Number(card.countUp));
    var kind = bigKind(card.big, numeric);
    var base = {
      emoji: w * (square ? 0.13 : 0.16),
      kicker: w * (square ? 0.03 : 0.034),
      title: w * (square ? 0.062 : 0.078),
      big: w * (kind === 'num' ? (square ? 0.18 : 0.24) : kind === 'short' ? (square ? 0.09 : 0.11) : kind === 'mid' ? (square ? 0.064 : 0.078) : (square ? 0.05 : 0.062)),
      line: w * (square ? 0.036 : 0.044)
    };
    var measured = null;
    var scale = 1;
    for (var attempt = 0; attempt < 5; attempt++) {
      measured = measureStory(ctx, card, contentW, base, scale, !!card.ticket);
      var room = bottom - top - lockBlock - markBlock - h * 0.03;
      if (measured.h <= room || attempt === 4) break;
      scale *= 0.86;
    }
    var y = top;
    if (lockup) {
      drawPlate(ctx, lockup, pad, y, lockW, platePad);
      y += lockBlock + h * 0.02;
    }
    var roomTop = y;
    var roomBottom = bottom - markBlock - h * 0.015;
    var yText = roomTop + Math.max(0, (roomBottom - roomTop - measured.h) / 2);
    drawStory(ctx, card, look, pad, yText, contentW, base, scale, measured);
    if (mark) drawPlate(ctx, mark, w - pad - markW, bottom - markBlock, markW, platePad);
    if (card.ticket) {
      ctx.fillStyle = STAGE;
      var nr = w * 0.034;
      ctx.beginPath();
      ctx.arc(0, h * 0.58, nr, 0, Math.PI * 2);
      ctx.arc(w, h * 0.58, nr, 0, Math.PI * 2);
      ctx.fill();
    }
    drawProgress(ctx, look, w, h, at, total);
  }
  function measureStory(ctx, card, contentW, base, scale, ticket) {
    var emoji = base.emoji * scale;
    var kickerSize = base.kicker * scale;
    var titleSize = base.title * scale;
    var bigSize = base.big * scale;
    var lineSize = base.line * scale;
    var gap = Math.max(8, emoji * 0.16);
    var hgt = emoji + gap;
    ctx.font = fontPx(kickerSize);
    var kicker = wrapLines(ctx, card.kicker || '', contentW).slice(0, 1);
    hgt += kicker.length * kickerSize * 1.25 + gap * 0.45;
    ctx.font = fontPx(titleSize);
    var title = wrapLines(ctx, card.title || '', contentW).slice(0, 3);
    hgt += title.length * titleSize * 1.02 + gap * 0.35;
    var big = [];
    if (card.big) {
      ctx.font = fontPx(bigSize);
      big = wrapLines(ctx, card.big, contentW).slice(0, 3);
      hgt += big.length * bigSize * (card.countUp != null ? 0.92 : 1.02) + gap * 0.4;
    }
    if (ticket) hgt += gap * 0.9;
    var paragraphs = [];
    (card.lines || []).forEach(function (line) {
      ctx.font = fontPx(lineSize);
      var parts = wrapLines(ctx, line, contentW).slice(0, 4);
      paragraphs.push(parts);
      hgt += parts.length * lineSize * 1.22 + gap * 0.28;
    });
    return {
      h: hgt, emoji: emoji, kickerSize: kickerSize, titleSize: titleSize, bigSize: bigSize, lineSize: lineSize,
      gap: gap, kicker: kicker, title: title, big: big, paragraphs: paragraphs
    };
  }
  function drawStory(ctx, card, look, x, y, contentW, base, scale, measured) {
    var box = measured.emoji;
    ctx.fillStyle = look.light ? 'rgba(255,255,255,.5)' : 'rgba(255,255,255,.22)';
    roundRect(ctx, x, y, box, box, box * 0.28);
    ctx.fill();
    ctx.lineWidth = Math.max(2, box * 0.045);
    ctx.strokeStyle = look.light ? 'rgba(7,9,62,.16)' : 'rgba(255,255,255,.3)';
    ctx.stroke();
    ctx.font = Math.round(box * 0.58) + 'px ' + EMOJI;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#111';
    ctx.fillText(card.emoji || '', x + box / 2, y + box / 2 + box * 0.04);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    y += box + measured.gap;
    ctx.fillStyle = look.kicker;
    ctx.font = fontPx(measured.kickerSize);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0.04em';
    measured.kicker.forEach(function (line) {
      ctx.fillText(line, x, y);
      y += measured.kickerSize * 1.25;
    });
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    y += measured.gap * 0.35;
    ctx.fillStyle = look.ink;
    ctx.font = fontPx(measured.titleSize);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '-0.03em';
    measured.title.forEach(function (line) {
      ctx.fillText(line, x, y);
      y += measured.titleSize * 1.02;
    });
    y += measured.gap * 0.3;
    if (measured.big.length) {
      ctx.font = fontPx(measured.bigSize);
      if ('letterSpacing' in ctx) ctx.letterSpacing = card.countUp != null ? '-0.045em' : '-0.03em';
      var lh = measured.bigSize * (card.countUp != null ? 0.92 : 1.02);
      measured.big.forEach(function (line) {
        ctx.fillText(line, x, y);
        y += lh;
      });
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      y += measured.gap * 0.35;
    }
    if (card.ticket) {
      ctx.save();
      ctx.strokeStyle = look.ink;
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = Math.max(3, contentW * 0.006);
      ctx.setLineDash([contentW * 0.028, contentW * 0.018]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + contentW, y);
      ctx.stroke();
      ctx.restore();
      y += measured.gap * 0.7;
    }
    ctx.fillStyle = look.ink;
    ctx.font = fontPx(measured.lineSize);
    measured.paragraphs.forEach(function (parts) {
      parts.forEach(function (line) {
        ctx.fillText(line, x, y);
        y += measured.lineSize * 1.22;
      });
      y += measured.gap * 0.2;
    });
  }
  function drawPlate(ctx, img, x, y, plateW, pad) {
    var innerW = plateW - pad * 2;
    var innerH = innerW * (img.naturalHeight / img.naturalWidth);
    var plateH = innerH + pad * 2;
    ctx.save();
    ctx.fillStyle = '#07093e';
    ctx.shadowColor = 'rgba(0,0,0,.25)';
    ctx.shadowBlur = pad;
    roundRect(ctx, x, y, plateW, plateH, plateH * 0.22);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(3, plateW * 0.012);
    ctx.strokeStyle = '#0ac700';
    ctx.stroke();
    ctx.drawImage(img, x + pad, y + pad, innerW, innerH);
    ctx.restore();
  }
  function drawProgress(ctx, look, w, h, at, total) {
    var count = Math.max(1, total);
    var pad = w * 0.05;
    var gap = Math.max(4, w * 0.01);
    var bw = (w - pad * 2 - gap * (count - 1)) / count;
    var bh = Math.max(6, h * 0.0055);
    var by = h * 0.032;
    ctx.fillStyle = look.bar;
    for (var i = 0; i < count; i++) {
      var x = pad + i * (bw + gap);
      roundRect(ctx, x, by, bw, bh, bh);
      ctx.fill();
      if (i <= at) {
        ctx.fillStyle = look.barOn;
        roundRect(ctx, x, by, bw, bh, bh);
        ctx.fill();
        ctx.fillStyle = look.bar;
      }
    }
  }
  root.rrWrappedDrawCard = drawCard;

  async function saveCard(square) {
    if (!adminNow() || !pack) return;
    var note = document.getElementById('rr-wrapped-note');
    var card = pack.cards[index];
    try {
      var blob = await drawCard(card, square, { index: index, total: pack.cards.length });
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
    if (note) note.textContent = 'Gathering your rides…';
    var loaded = null;
    try { loaded = await root.rrWrappedLoadTrips(); } catch (err) { loaded = null; }
    if (!adminNow()) { closeViewer(); return; }
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (_) {}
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
    setEntry(adminNow());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})(typeof window !== 'undefined' ? window : globalThis);
