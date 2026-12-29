/* RailroadRadar Tracked. Stats come from the signed-in user's own trip log.
   Any signed-in user gets the entry and the viewer; signed-out visitors get the sign-in prompt. */
(function (root) {
  'use strict';

  var DISPLAY = '"Segoe UI", Tahoma, Geneva, Verdana, sans-serif';
  var TITLE_DISPLAY = DISPLAY;
  var STAGE = '#07093e';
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
  var BRAND = tone(false, ['#07093e', '#07093e', '#0b1458'], '#ffffff', '#0ac700', ['#0ac700', '#0ac700', '#0ac700']);
  var TONES = {
    cover: BRAND, trips: BRAND, miles: BRAND, rail: BRAND, line: BRAND,
    places: BRAND, longest: BRAND, lookingAhead: BRAND, month: BRAND, time: BRAND, streak: BRAND, carbon: BRAND, empty: BRAND
  };

  function tone(light, bg, ink, kicker, blob) {
    return {
      light: light,
      bg: bg,
      ink: ink,
      kicker: kicker,
      blob: blob,
      spark: ['#0ac700', '#ffffff', '#0ac700'],
      bar: 'rgba(255,255,255,.28)',
      barOn: '#0ac700'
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
      if (n >= 27) return 'Your logged trips total more than a marathon in distance.';
      if (n >= 10) return 'Your logged trips total at least 10 miles.';
      return 'Your logged trips cover a short distance.';
    }
    if (best.times === 1) return 'Approximately ' + best.hop.one + '.';
    return 'Approximately ' + best.times + ' ' + best.hop.many + '.';
  }
  function withYear(year, sentence) {
    if (!year || !sentence) return sentence;
    return 'In ' + year + ', ' + sentence.charAt(0).toLowerCase() + sentence.slice(1);
  }
  function riderType(summary) {
    var miles = summary.miles || 0;
    var longest = summary.longest && summary.longest.miles > 0 ? summary.longest.miles : 0;
    if (miles >= 24901) return { name: 'High-mileage traveler' };
    if (miles >= 2800) return { name: 'Long-distance traveler' };
    if (longest >= 500) return { name: 'Long-distance rider' };
    if (summary.railroadCount >= 4) return { name: 'Multi-railroad traveler' };
    if (summary.placeCount >= 12) return { name: 'Frequent station visitor' };
    if (summary.trips >= 40) return { name: 'Frequent rider' };
    if (summary.trips >= 12) return { name: 'Regular rider' };
    if (miles >= 400) return { name: 'Distance traveled' };
    if (summary.trips >= 3) return { name: 'Returning rider' };
    if (summary.trips === 2) return { name: 'Two trips logged' };
    return { name: 'New rider' };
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

  var KICKER = 'RAILROADRADAR TRACKED 2026';

  function milesBetween(lat1, lon1, lat2, lon2) {
    var R = 3958.8;
    var p1 = lat1 * Math.PI / 180, p2 = lat2 * Math.PI / 180;
    var dp = (lat2 - lat1) * Math.PI / 180, dl = (lon2 - lon1) * Math.PI / 180;
    var h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function finiteLL(st) {
    return !!(st && isFinite(+st.lat) && isFinite(+st.lon));
  }
  function slicePolyline(poly, alongA, alongB) {
    if (!poly || poly.length < 2) return [];
    var lo = Math.min(alongA, alongB), hi = Math.max(alongA, alongB);
    if (!(hi > lo)) return [];
    var out = [], cum = 0;
    function push(lat, lon) {
      var last = out[out.length - 1];
      if (last && Math.abs(last[0] - lat) < 1e-7 && Math.abs(last[1] - lon) < 1e-7) return;
      out.push([lat, lon]);
    }
    function at(a, b, cumBefore, len, dist) {
      var t = len ? (dist - cumBefore) / len : 0;
      t = Math.max(0, Math.min(1, t));
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    for (var i = 0; i < poly.length - 1; i++) {
      var a = poly[i], b = poly[i + 1];
      var len = milesBetween(a[0], a[1], b[0], b[1]);
      var next = cum + len;
      if (next < lo) { cum = next; continue; }
      if (cum > hi) break;
      if (cum < lo) { var start = at(a, b, cum, len, lo); push(start[0], start[1]); }
      else push(a[0], a[1]);
      if (next > hi) { var end = at(a, b, cum, len, hi); push(end[0], end[1]); break; }
      push(b[0], b[1]);
      cum = next;
    }
    return out;
  }
  function segmentRoute(rr, lineId, oId, dId, oName, dName) {
    if (typeof root.rrFindTripStation !== 'function') return null;
    var o = root.rrFindTripStation(rr, oId);
    var d = root.rrFindTripStation(rr, dId);
    if (!finiteLL(o) || !finiteLL(d)) return null;
    if (milesBetween(+o.lat, +o.lon, +d.lat, +d.lon) < 0.05) return null;
    var line = [], mids = [], best = null;
    var polys = typeof root.rrTripPolylines === 'function' ? root.rrTripPolylines(rr, lineId) : null;
    var snap = root.rrSnapTripPolyline;
    if (polys && typeof snap === 'function') {
      polys.forEach(function (pl) {
        if (!pl || pl.length < 2) return;
        var a = snap(+o.lat, +o.lon, pl);
        var b = snap(+d.lat, +d.lon, pl);
        if (!(a.dist <= 3 && b.dist <= 3)) return;
        var len = Math.abs(a.along - b.along);
        if (len > 0 && (!best || len < best.len)) best = { pl: pl, a: a, b: b, len: len };
      });
    }
    if (best) {
      line = slicePolyline(best.pl, best.a.along, best.b.along);
      var list = typeof root.rrTripStationsForLine === 'function' ? (root.rrTripStationsForLine(rr, lineId) || []) : [];
      var lo = Math.min(best.a.along, best.b.along), hi = Math.max(best.a.along, best.b.along);
      list.forEach(function (st) {
        if (!finiteLL(st) || String(st.id) === String(o.id) || String(st.id) === String(d.id)) return;
        var p = snap(+st.lat, +st.lon, best.pl);
        if (p.dist <= 1.5 && p.along > lo && p.along < hi) mids.push({ lat: +st.lat, lon: +st.lon, along: p.along });
      });
      mids.sort(function (x, y) { return x.along - y.along; });
    }
    if (line.length < 2) line = [[+o.lat, +o.lon], [+d.lat, +d.lon]];
    return {
      line: line,
      origin: { lat: +o.lat, lon: +o.lon, name: showPlace(oName || o.name) || 'Start' },
      dest: { lat: +d.lat, lon: +d.lon, name: showPlace(dName || d.name) || 'End' },
      stops: mids
    };
  }
  function tripRouteMap(trip) {
    if (!trip) return null;
    var segs = Array.isArray(trip.segments) && trip.segments.length ? trip.segments : [trip];
    var line = [], stops = [], origin = null, dest = null;
    segs.forEach(function (seg) {
      var rr = String((seg && seg.railroad) || trip.railroad || '').toLowerCase();
      var piece = segmentRoute(rr, String((seg && seg.lineId) || trip.lineId || ''), seg && seg.originStationId, seg && seg.destStationId, seg && seg.originName, seg && seg.destName);
      if (!piece) return;
      if (!origin) origin = piece.origin;
      dest = piece.dest;
      piece.line.forEach(function (pt) {
        var last = line[line.length - 1];
        if (last && last[0] === pt[0] && last[1] === pt[1]) return;
        line.push(pt);
      });
      piece.stops.forEach(function (st) { stops.push(st); });
    });
    if (!origin || !dest || line.length < 2) return null;
    return { line: line, origin: origin, dest: dest, stops: stops };
  }
  function topCount(map) {
    var best = '', n = 0;
    Object.keys(map || {}).forEach(function (k) {
      if (map[k] > n) { n = map[k]; best = k; }
    });
    return { key: best, count: n };
  }
  function kgText(n) {
    if (!(n > 0)) return '';
    if (n < 1) return 'less than 1 kg';
    return Math.round(n).toLocaleString() + ' kg';
  }
  function stationCard(stats) {
    var counts = {}, names = {};
    Object.keys(stats.endpoints || {}).forEach(function (k) {
      var place = stats.placeOf && stats.placeOf[k] ? stats.placeOf[k] : k;
      counts[place] = (counts[place] || 0) + (stats.endpoints[k] || 0);
      if (names[place]) return;
      var i = place.indexOf(':');
      var st = typeof root.rrFindTripStation === 'function' ? root.rrFindTripStation(place.slice(0, i), place.slice(i + 1)) : null;
      var name = showPlace(st && st.name);
      if (name) names[place] = name;
    });
    var top = topCount(counts);
    if (!top.key || !names[top.key] || !(stats.stations > 0)) return null;
    return {
      id: 'places', tone: 'places', kicker: KICKER, title: 'Stations Visited',
      big: String(stats.stations), countUp: stats.stations,
      lines: [names[top.key] + ' is the station you use most, ' + top.count + (top.count === 1 ? ' time.' : ' times.')]
    };
  }

  // A percentile is shown only from a stored bucket count (window.rrTrackedRanks).
  // Nothing here reads another rider's trips, and nothing is fetched until that aggregate exists.
  function rankNote(key, value, phrase) {
    var pack = root.rrTrackedRanks;
    if (!pack || typeof pack !== 'object' || Array.isArray(pack)) return '';
    var bucket = pack[key];
    if (!bucket || !Array.isArray(bucket.edges) || !Array.isArray(bucket.counts)) return '';
    if (bucket.counts.length !== bucket.edges.length + 1) return '';
    if (!(Number(value) > 0)) return '';
    var known = 0, above = 0, mine = 0, placed = false;
    for (var i = 0; i < bucket.counts.length; i++) {
      var n = Number(bucket.counts[i]);
      if (!(n >= 0) || !isFinite(n)) return '';
      known += n;
      var lo = i === 0 ? -Infinity : Number(bucket.edges[i - 1]);
      var hi = i === bucket.counts.length - 1 ? Infinity : Number(bucket.edges[i]);
      if (i > 0 && !isFinite(lo)) return '';
      if (i < bucket.counts.length - 1 && !isFinite(hi)) return '';
      if (hi <= value) continue;
      if (lo > value) above += n;
      else { mine = n; placed = true; }
    }
    if (!placed || known < 20) return '';
    var share = (above + mine) / known;
    if (!(share > 0) || share > 0.10) return '';
    var pct = Math.max(1, Math.ceil(share * 100));
    return 'Top ' + pct + '% of riders for ' + phrase + '.';
  }


  // Returns { ms, dateOnly } for the trip's departure. A date-only value
  // ("YYYY-MM-DD") is read as a local calendar day, not UTC midnight, so a trip
  // dated today is not treated as already past.
  function tripTimeInfo(t) {
    if (!t) return { ms: 0, dateOnly: false };
    var first = Array.isArray(t.segments) && t.segments.length ? t.segments[0] : {};
    var candidates = [first.departTime, first.startTime, first.startTimeMs, t.startTime, t.startTimeMs, t.departTime, first.date, t.date];
    for (var i = 0; i < candidates.length; i++) {
      var v = candidates[i];
      if (v == null || v === '') continue;
      try {
        if (typeof v.toDate === 'function') {
          var d = v.toDate();
          if (d && !isNaN(d.getTime())) return { ms: d.getTime(), dateOnly: false };
          continue;
        }
        if (typeof v === 'object' && v.seconds != null) {
          var td = Number(v.seconds) * 1000 + Math.floor(Number(v.nanoseconds || 0) / 1e6);
          if (td) return { ms: td, dateOnly: false };
          continue;
        }
        var dm = typeof v === 'string' ? v.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
        if (dm) {
          var local = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), 12, 0, 0, 0);
          if (!isNaN(local.getTime())) return { ms: local.getTime(), dateOnly: true };
          continue;
        }
        var n = new Date(v).getTime();
        if (n) return { ms: n, dateOnly: false };
      } catch (_) {}
    }
    return { ms: 0, dateOnly: false };
  }
  function tripTimeMs(t) {
    if (!t) return 0;
    var first = Array.isArray(t.segments) && t.segments.length ? t.segments[0] : {};
    var candidates = [first.departTime, first.startTime, first.startTimeMs, t.startTime, t.startTimeMs, t.departTime];
    for (var i = 0; i < candidates.length; i++) {
      var v = candidates[i];
      if (v == null || v === '') continue;
      try {
        if (typeof v.toDate === 'function') {
          var d = v.toDate();
          if (d && !isNaN(d.getTime())) return d.getTime();
          continue;
        }
        if (typeof v === 'object' && v.seconds != null) {
          var td = Number(v.seconds) * 1000 + Math.floor(Number(v.nanoseconds || 0) / 1e6);
          if (td) return td;
          continue;
        }
        var n = new Date(v).getTime();
        if (n) return n;
      } catch (_) {}
    }
    return 0;
  }
  function tripIsUpcoming(t, now) {
    if (!t || t.cancelled) return false;
    var info = tripTimeInfo(t);
    if (!info.ms) return false;
    if (info.dateOnly) {
      var day = new Date(info.ms); day.setHours(0, 0, 0, 0);
      var today = new Date(now); today.setHours(0, 0, 0, 0);
      return day.getTime() >= today.getTime();
    }
    return info.ms > now;
  }
  function nextScheduledTrip(trips, stats) {
    var now = Date.now();
    var list = Array.isArray(trips) ? trips : [];
    var upcoming = list.filter(function (t) { return tripIsUpcoming(t, now); })
      .sort(function (a, b) { return tripTimeMs(a) - tripTimeMs(b); });
    if (upcoming.length) return upcoming[0];
    // Fall back to the stats result only if it is still upcoming and wasn't loaded in trips.
    if (stats && stats.nextTrip && (tripIsUpcoming(stats.nextTrip, now) || (!tripTimeMs(stats.nextTrip) && !stats.nextTrip.cancelled))) return stats.nextTrip;
    return null;
  }
  function riddenTrips(trips) {
    var now = Date.now();
    return (Array.isArray(trips) ? trips : []).filter(function (t) {
      var start = tripTimeMs(t);
      return start && start <= now && !t.cancelled;
    });
  }
  function trainNumbersOf(t) {
    var segs = Array.isArray(t.segments) && t.segments.length ? t.segments : [t];
    var out = [];
    segs.forEach(function (seg) {
      var raw = seg && (seg.trainNumber || seg.trainNo || seg.number);
      if (!raw && seg === t) raw = t.trainNumber;
      var line = String((seg && (seg.lineName || seg.line || seg.routeName || seg.route)) ||
        t.lineName || t.line || t.routeName || t.route || '').trim();
      String(raw || '').split(/\s*\/\s*|\s*,\s*/).forEach(function (part) {
        var n = String(part || '').trim();
        if (!n || /^extra$/i.test(n) || n === '-' || n === '—') return;
        var rr = String((seg && seg.railroad) || t.railroad || '').toLowerCase();
        out.push({ n: n, rr: rr, line: line });
      });
    });
    if (!out.length && t.trainNumber) {
      String(t.trainNumber).split(/\s*\/\s*/).forEach(function (part) {
        var n = String(part || '').trim();
        if (n && !/^extra$/i.test(n)) out.push({
          n: n, rr: String(t.railroad || '').toLowerCase(),
          line: String(t.lineName || t.line || t.routeName || t.route || '').trim()
        });
      });
    }
    return out;
  }
  function mostRiddenTrain(trips, railOf) {
    var counts = {};
    riddenTrips(trips).forEach(function (t) {
      if (t.specialMove === true || t.specialMove === 'true') return;
      var seen = {};
      trainNumbersOf(t).forEach(function (item) {
        var key = item.n.toUpperCase();
        if (seen[key]) return;
        seen[key] = 1;
        var row = counts[key] || (counts[key] = { n: item.n, count: 0, rails: {}, lines: {} });
        row.count++;
        if (item.rr) row.rails[item.rr] = (row.rails[item.rr] || 0) + 1;
        if (item.line) row.lines[item.line] = (row.lines[item.line] || 0) + 1;
      });
    });
    var best = null;
    Object.keys(counts).forEach(function (k) {
      var row = counts[k];
      if (!best || row.count > best.count || (row.count === best.count && row.n < best.n)) best = row;
    });
    if (!best || best.count < 2) return null;
    var railKey = topKey(best.rails).key;
    var rail = railKey ? (publicName(railOf(railKey)) || publicName(railKey)) : '';
    var lineKey = topKey(best.lines).key;
    return { number: best.n, count: best.count, rail: rail, line: lineKey };
  }
  function travelerType(trips, stats) {
    var ridden = riddenTrips(trips);
    if (!ridden.length || !stats || !(stats.trips > 0)) return null;
    var n = ridden.length;
    var dow = stats.dow || [0, 0, 0, 0, 0, 0, 0];
    var weekend = (dow[0] || 0) + (dow[6] || 0);
    var tod = stats.tod || {};
    var morning = tod.Morning || 0;
    var evening = (tod.Evening || 0) + (tod.Night || 0);
    var bestRide = null;
    Object.keys(stats.lineRide || {}).forEach(function (k) {
      var ride = stats.lineRide[k];
      if (!ride || !(ride.trips > 0)) return;
      if (!bestRide || ride.trips > bestRide.trips) bestRide = ride;
    });
    var routeTrips = bestRide ? bestRide.trips : 0;
    var routeName = bestRide ? (showPlace(bestRide.name) || publicName(bestRide.name)) : '';
    var avgMiles = n ? (Number(stats.miles) || 0) / n : 0;
    var stations = Number(stats.stations) || 0;
    var rails = Number(stats.railroadCount) || Object.keys(stats.railCounts || {}).length;
    function pct(part) { return Math.round((part / n) * 100); }
    if (routeTrips >= 3 && routeTrips / n >= 0.5) {
      return { name: 'Daily Commuter', reason: 'You rode ' + (routeName || 'the same route') + ' ' + routeTrips + ' times, ' + pct(routeTrips) + '% of your trips.' };
    }
    if (avgMiles >= 100 && n >= 1 && (Number(stats.miles) || 0) > 0) {
      return { name: 'Long Hauler', reason: 'Your trips averaged ' + formatNum(avgMiles) + ' miles.' };
    }
    if (stations >= 8 || rails >= 3) {
      var bits = [];
      if (stations >= 8) bits.push(stations + ' stations');
      if (rails >= 3) bits.push(rails + ' railroads');
      return { name: 'Explorer', reason: 'You visited ' + bits.join(' across ') + '.' };
    }
    if (weekend / n >= 0.5 && weekend >= 2) {
      return { name: 'Weekend Wanderer', reason: weekend + ' of your ' + n + ' trips were on a Saturday or Sunday.' };
    }
    if (morning / n >= 0.5 && morning >= 1) {
      return { name: 'Early Bird', reason: morning + ' of your ' + n + ' trips started in the morning.' };
    }
    if (evening / n >= 0.5 && evening >= 1) {
      return { name: 'Night Owl', reason: evening + ' of your ' + n + ' trips started in the evening or at night.' };
    }
    return { name: 'Rail Regular', reason: 'You logged ' + n + (n === 1 ? ' trip' : ' trips') + ' across your railroads.' };
  }

  // Looking Ahead always appears (right after Miles Traveled). With no upcoming
  // trip it shows a friendly empty state instead of being left out.
  function lookingAheadCard(next, detailed) {
    if (!next) {
      return {
        id: 'looking-ahead', tone: 'lookingAhead', kicker: KICKER, title: 'Looking Ahead',
        big: 'No Upcoming Trips Yet',
        lines: ["Log your next ride in MyTrips and it'll show up here."]
      };
    }
    var segs = Array.isArray(next.segments) && next.segments.length ? next.segments : [next];
    var first = segs[0] || {};
    var last = segs[segs.length - 1] || {};
    var from = showPlace(first.originName || next.originName);
    var to = showPlace(last.destName || next.destName);
    var ms = tripTimeInfo(next).ms || tripTimeMs(next);
    var date = ms ? new Date(ms) : new Date(NaN);
    if (!detailed) {
      return {
        id: 'looking-ahead', tone: 'lookingAhead', kicker: KICKER, title: 'Looking Ahead',
        big: from && to ? from + ' to ' + to : 'Your scheduled trip',
        lines: ['Your next scheduled trip' + (!isNaN(date.getTime()) ? ' · ' + date.toLocaleDateString() : '') + '.']
      };
    }
    var route = from && to ? (from + ' to ' + to) : (publicName(next.lineName || next.routeName) || 'Your scheduled trip');
    var dateLabel = !isNaN(date.getTime()) ? date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : '';
    var train = next.trainNumber || next.trainNo || next.number || first.trainNumber || '';
    var details = [];
    if (dateLabel) details.push(dateLabel);
    if (train) details.push('Train ' + String(train));
    return {
      id: 'looking-ahead', tone: 'lookingAhead', kicker: KICKER, title: 'Looking Ahead',
      big: route,
      lines: ['Your next scheduled trip' + (details.length ? ' · ' + details.join(' · ') : '') + '.']
    };
  }

  function buildWrapped(trips, api, stats, reportStats) {
    trips = Array.isArray(trips) ? trips.filter(function (t) {
      if (!t) return false;
      var start = tripTimeMs(t);
      return (start && new Date(start).getFullYear() === 2026) || tripIsUpcoming(t, Date.now());
    }) : [];
    api = api || {};
    var railOf = api.rail || function (id) { return String(id || ''); };
    var cards = [{ id: 'welcome', tone: 'cover', welcome: true, title: 'Welcome to RailroadRadar Tracked', lines: ["Let’s take a look back at your year on the rails…"] }, { id: 'share-stats', tone: 'cover', title: 'Share your stats!', lines: ['Download any of the following slides using the download button at the bottom of each slide.'], shareCard: true, shareGraphic: 'https://i.postimg.cc/7hDSB0V7/Follow-our-Facebook-Page.png' }];
    var hasTrips = !!(stats && stats.trips > 0);
    if (!hasTrips) {
      cards.push({ id: 'empty', tone: 'empty', kicker: KICKER, title: 'No Trips Yet', big: '0', lines: ['Log a ride in MyTrips to start filling in your stats.'] });
      [
        ['cover', 'cover', 'Trips Tracked', '0', 'Your completed trip count will appear here.'],
        ['miles', 'miles', 'Miles Traveled', '0', 'Your logged rail miles will appear here.'],
        ['rail', 'rail', 'Top Railroad', 'No data yet', 'Your most-used railroad will appear here.'],
        ['places', 'places', 'Stations Visited', '0', 'Your visited stations will appear here.'],
        ['longest', 'longest', 'Longest Trip', 'No data yet', 'Your longest trip will appear here.'],
        ['line', 'line', 'Top Route', 'No data yet', 'Your most-used route will appear here.'],
        ['month', 'month', 'Busiest Month', 'No data yet', 'Your busiest month will appear here.'],
        ['time', 'time', 'Favorite Time of Day', 'No data yet', 'Your most common departure time will appear here.'],
        ['streak', 'streak', 'Longest Streak', '0', 'Your consecutive riding days will appear here.'],
        ['carbon', 'carbon', 'CO2 Saved', 'No data yet', 'Your estimated CO2 savings will appear here.']
      ].forEach(function (item) {
        cards.push({ id: item[0], tone: item[1], kicker: KICKER, title: item[2], big: item[3], lines: [item[4]] });
      });
      var emptyNextTrip = nextScheduledTrip(trips, stats);
      if (emptyNextTrip) cards.push(lookingAheadCard(emptyNextTrip, true));
      return { cards: cards, summary: stats };
    }
    function add(card) { if (card && card.title) cards.push(card); }
    var n = stats.trips;
    add({
      id: 'cover', tone: 'cover', kicker: KICKER, title: 'Trips Tracked',
      big: String(n), countUp: n,
      lines: [n === 1 ? 'You rode 1 train.' : ('You rode ' + n + ' trains.'), rankNote('trips', n, 'trips')]
    });
    if (stats.miles > 0) {
      add({
        id: 'miles', tone: 'miles', kicker: KICKER, title: 'Miles Traveled',
        big: formatNum(stats.miles), countUp: Math.round(stats.miles),
        lines: ['That is ' + formatNum(stats.miles) + ' miles on the rails.', rankNote('miles', stats.miles, 'miles')]
      });
    }
    var topRail = topCount(stats.railCounts);
    var railLabel = topRail.key ? (publicName(railOf(topRail.key)) || publicName(topRail.key)) : '';
    if (railLabel && topRail.count > 0) {
      add({
        id: 'rail', tone: 'rail', kicker: KICKER, title: 'Top Railroad', big: railLabel,
        lines: [railLabel + ' is on ' + topRail.count + (topRail.count === 1 ? ' of your trips.' : ' of your trips.')]
      });
    }
    var place = stationCard(stats);
    if (place) add(place);
    if (stats.longDist && stats.longDist.v > 0 && stats.longDist.t) {
      var ends = tripRouteMap(stats.longDist.t);
      var milesLabel = formatNum(stats.longDist.v) + ' miles';
      var fromTo = ends ? (milesLabel + ', from ' + ends.origin.name + ' to ' + ends.dest.name + '.') : (milesLabel + ' on your longest ride.');
      add({
        id: 'longest', tone: 'longest', kicker: KICKER, title: 'Longest Trip',
        big: formatNum(stats.longDist.v), countUp: Math.round(stats.longDist.v),
        map: ends, lines: [fromTo]
      });
    }
    var bestRide = null;
    Object.keys(stats.lineRide || {}).forEach(function (k) {
      var ride = stats.lineRide[k];
      if (!ride || !showPlace(ride.name) || !(ride.trips > 0)) return;
      if (!bestRide || ride.trips > bestRide.trips) bestRide = ride;
    });
    if (bestRide) {
      var sample = bestRide.sample;
      var routeMap = sample ? segmentRoute(sample.rr, sample.lid, sample.o, sample.d, sample.oName, sample.dName) : null;
      add({
        id: 'line', tone: 'line', kicker: KICKER, title: 'Top Route',
        big: bestRide.name, map: routeMap,
        lines: ['You rode ' + bestRide.name + ' ' + bestRide.trips + (bestRide.trips === 1 ? ' time.' : ' times.')]
      });
    }
    var maxMonth = null;
    (stats.months || []).forEach(function (m) { if (m && m.n > 0 && (!maxMonth || m.n > maxMonth.n)) maxMonth = m; });
    if (maxMonth) {
      add({
        id: 'month', tone: 'month', kicker: KICKER, title: 'Busiest Month', big: maxMonth.label,
        lines: ['You took ' + maxMonth.n + (maxMonth.n === 1 ? ' trip' : ' trips') + ' in ' + maxMonth.label + ' ' + maxMonth.year + '.']
      });
    }
    var todOrder = ['Morning', 'Midday', 'Evening', 'Night'];
    var bestTod = '', bestTodN = 0;
    todOrder.forEach(function (name) {
      var c = stats.tod && stats.tod[name] || 0;
      if (c > bestTodN) { bestTodN = c; bestTod = name; }
    });
    if (bestTod && bestTodN > 0) {
      add({
        id: 'time', tone: 'time', kicker: KICKER, title: 'Favorite Time of Day', big: bestTod,
        lines: ['You started ' + bestTodN + (bestTodN === 1 ? ' trip' : ' trips') + ' in the ' + bestTod.toLowerCase() + '.']
      });
    }
    if (stats.longestStreak >= 2) {
      add({
        id: 'streak', tone: 'streak', kicker: KICKER, title: 'Longest Streak',
        big: String(stats.longestStreak), countUp: stats.longestStreak,
        lines: ['You rode ' + stats.longestStreak + ' days in a row.']
      });
    }
    if (stats.carbonMiles > 0 && stats.co2Car > stats.co2Rail) {
      var saved = stats.co2Car - stats.co2Rail;
      add({
        id: 'carbon', tone: 'carbon', kicker: KICKER, title: 'CO2 Saved',
        big: saved < 1 ? 'Under 1 kg' : (Math.round(saved).toLocaleString() + ' kg'),
        lines: ['About ' + kgText(saved) + ' less than driving those same miles alone.'], source: 'Source: U.S. EPA, GHG Emission Factors Hub (January 2025), Table 10.'
      });
    }
    var topTrain = mostRiddenTrain(trips, railOf);
    if (topTrain) {
      add({
        id: 'most-train', tone: 'rail', kicker: KICKER, title: 'Most Ridden Train',
        big: 'Train ' + topTrain.number,
        lines: ['You rode Train ' + topTrain.number + ' ' + topTrain.count + ' times' + (topTrain.rail ? ' on ' + topTrain.rail : '') + '.'].concat(topTrain.line ? ['Train ' + topTrain.number + ' is a ' + topTrain.line + ' service.'] : [])
      });
    }
    var persona = travelerType(trips, stats);
    if (persona) {
      add({
        id: 'traveler', tone: 'cover', kicker: KICKER, title: 'Type of Traveler',
        big: persona.name,
        lines: [persona.reason]
      });
    }
    var cardDefaults = [
      ['cover', 'cover', 'Trips Tracked', '0', 'Your completed trip count will appear here.'],
      ['miles', 'miles', 'Miles Traveled', '0', 'Your logged rail miles will appear here.'],
      ['rail', 'rail', 'Top Railroad', 'No data yet', 'Your most-used railroad will appear here.'],
      ['places', 'places', 'Stations Visited', '0', 'Your visited stations will appear here.'],
      ['longest', 'longest', 'Longest Trip', 'No data yet', 'Your longest trip will appear here.'],
      ['line', 'line', 'Top Route', 'No data yet', 'Your most-used route will appear here.'],
      ['month', 'month', 'Busiest Month', 'No data yet', 'Your busiest month will appear here.'],
      ['time', 'time', 'Favorite Time of Day', 'No data yet', 'Your most common departure time will appear here.'],
      ['streak', 'streak', 'Longest Streak', '0', 'Your consecutive riding days will appear here.'],
      ['carbon', 'carbon', 'CO2 Saved', 'No data yet', 'Your estimated CO2 savings will appear here.']
    ];
    cardDefaults.forEach(function (item) {
      if (cards.some(function (card) { return card.id === item[0]; })) return;
      cards.push({ id: item[0], tone: item[1], kicker: KICKER, title: item[2], big: item[3], lines: [item[4]] });
    });
    var upcomingTrip = nextScheduledTrip(trips, stats);
    if (upcomingTrip) add(lookingAheadCard(upcomingTrip, true));
    var cardOrder = ['welcome', 'share-stats', 'cover', 'miles', 'rail', 'most-train', 'places', 'longest', 'line', 'month', 'time', 'streak', 'traveler', 'carbon', 'equipment-reports', 'looking-ahead', 'share-stats'];
    cards.sort(function (a, b) {
      var ai = cardOrder.indexOf(a.id), bi = cardOrder.indexOf(b.id);
      return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
    });
    cards.forEach(function (card) {
      card.lines = (card.lines || []).filter(Boolean);
      if (card.countUp == null || !isFinite(Number(card.countUp))) delete card.countUp;
    });
    return { cards: cards, summary: stats };
  }

  root.rrWrappedBuild = buildWrapped;

  if (!root.document) return;

  var index = 0;
  var pack = null;

  // Opt-in diagnostics: visit /MyTrips/Tracked/?rrdebug=tracked, then inspect
  // window.rrTrackedDiagnostics() and the [RR Tracked] console entries.
  var TRACKED_DEBUG = false;
  try { TRACKED_DEBUG = new URLSearchParams(root.location.search).get('rrdebug') === 'tracked'; } catch (_) {}
  var trackedDebugEvents = [];
  function trackedDebug(event, details) {
    if (!TRACKED_DEBUG) return;
    var record = { event: event, at: new Date().toISOString(), path: root.location && root.location.pathname, details: details || {} };
    trackedDebugEvents.push(record);
    if (trackedDebugEvents.length > 100) trackedDebugEvents.shift();
    try { root.console.info('[RR Tracked]', record); } catch (_) {}
  }
  function trackedElementState(id) {
    var el = document.getElementById(id);
    return el ? { exists: true, hidden: !!el.hidden, className: String(el.className || ''), ariaHidden: el.getAttribute('aria-hidden'), wired: el.getAttribute('data-wired') } : { exists: false };
  }
  function trackedSnapshot() {
    var adminButton = document.getElementById('btn-admin-header');
    var badge = document.getElementById('header-admin-badge');
    var globalBadge = document.querySelector('.rr-global-verified-badge');
    return {
      readyState: document.readyState,
      path: root.location && root.location.pathname,
      adminButton: adminButton ? { exists: true, className: adminButton.className, hidden: !!adminButton.hidden } : { exists: false },
      headerAdminBadge: badge ? { exists: true, className: badge.className, hidden: !!badge.hidden } : { exists: false },
      globalVerifiedBadge: globalBadge ? { exists: true, className: globalBadge.className, title: globalBadge.title } : { exists: false },
      adminPredicateExists: typeof root.rrWrappedIsAdmin === 'function',
      loadTripsExists: typeof root.rrWrappedLoadTrips === 'function',
      openButton: trackedElementState('rr-wrapped-open'),
      trackedBanner: trackedElementState('rr-tracked-banner'),
      viewer: trackedElementState('rr-wrapped')
    };
  }
  root.rrTrackedDiagnostics = function () {
    var snapshot = trackedSnapshot();
    try { root.console.info('[RR Tracked] Current diagnostics', snapshot, trackedDebugEvents.slice()); } catch (_) {}
    return { snapshot: snapshot, events: trackedDebugEvents.slice() };
  };
  trackedDebug('script-evaluated', { script: (document.currentScript && document.currentScript.src) || 'currentScript unavailable' });

  function currentUser() {
    try {
      var fb = root.firebase;
      return (fb && fb.auth && fb.apps && fb.apps.length && fb.auth().currentUser) || null;
    } catch (_) { return null; }
  }
  // Tracked is open to every signed-in user. Each viewer only ever loads their own trips.
  function signedInNow() {
    var user = currentUser();
    var ok = !!(user && user.uid);
    trackedDebug('signed-in-check', { result: ok });
    return ok;
  }
  // Signed-out visitors to /MyTrips/Tracked/ get the normal MyTrips sign-in prompt.
  var trackedGuestTimer = 0;
  var trackedGuestTries = 0;
  function setTrackedGuest(show) {
    var guest = document.getElementById('mytrips-guest');
    if (!guest) return;
    var html = document.documentElement;
    if (show) {
      if (!html.classList.contains('rr-mytrips-page')) html.classList.add('rr-mytrips-page');
      if (guest.hidden) guest.hidden = false;
      if (!html.classList.contains('rr-mytrips-guest')) html.classList.add('rr-mytrips-guest');
    } else {
      if (!guest.hidden) guest.hidden = true;
      html.classList.remove('rr-mytrips-guest');
    }
    trackedDebug('tracked-guest', { show: !!show });
  }
  function syncTrackedGuest() {
    if (!isTrackedRoute()) return;
    if (signedInNow()) { setTrackedGuest(false); return; }
    var auth = null;
    try {
      var fb = root.firebase;
      auth = fb && fb.auth && fb.apps && fb.apps.length ? fb.auth() : null;
    } catch (_) { auth = null; }
    if (!auth) {
        // Firebase has not loaded yet. Check again shortly.
        if (!trackedGuestTimer && trackedGuestTries < 80) {
          trackedGuestTries++;
          trackedGuestTimer = root.setTimeout(function () { trackedGuestTimer = 0; syncTrackedGuest(); }, 250);
        }
        return;
    }
    if (typeof auth.authStateReady === 'function') {
      if (syncTrackedGuest._waiting) return;
      syncTrackedGuest._waiting = true;
      auth.authStateReady().then(function () {
        syncTrackedGuest._waiting = false;
        setTrackedGuest(!signedInNow());
      }).catch(function () {
        syncTrackedGuest._waiting = false;
        setTrackedGuest(!signedInNow());
      });
      return;
    }
    // Older SDK without authStateReady: the auth listener re-checks on sign-in changes.
    setTrackedGuest(!signedInNow());
  }
  function watchTrackedAuth() {
    try {
      var fb = root.firebase;
      if (!fb || !fb.auth || !fb.apps || !fb.apps.length) return false;
      if (root.__rrTrackedAuthWatch) return true;
      root.__rrTrackedAuthWatch = true;
      fb.auth().onAuthStateChanged(function (user) { setEntry(!!(user && user.uid)); });
      return true;
    } catch (_) { return false; }
  }
  function setOne(btn, show) {
    if (!btn) return;
    // Only touch attributes/classes when the value actually changes. Chrome
    // queues a class mutation record even for a no-op classList.remove/add,
    // which would re-trigger the admin MutationObserver forever and freeze the page.
    if (show) {
      if (btn.hidden) btn.hidden = false;
      if (!btn.classList.contains('is-visible')) btn.classList.add('is-visible');
      if (btn.getAttribute('aria-hidden') !== 'false') btn.setAttribute('aria-hidden', 'false');
    } else {
      if (!btn.hidden) btn.hidden = true;
      if (btn.classList.contains('is-visible')) btn.classList.remove('is-visible');
      if (btn.getAttribute('aria-hidden') !== 'true') btn.setAttribute('aria-hidden', 'true');
    }
  }
  function setEntry(on) {
    var signedIn = signedInNow();
    var show = !!(on && signedIn);
    trackedDebug('set-entry', { requested: !!on, signedIn: signedIn, show: show, state: trackedSnapshot() });
    setOne(document.getElementById('rr-wrapped-open'), show);
    setOne(document.getElementById('rr-tracked-banner'), show);
    syncTrackedGuest();
    if (!show) {
      closeViewer();
    } else if (isTrackedRoute() && !trackedDirectAutoOpened) {
      // A direct visit has no click or popstate event to open the viewer.
      // Wait until sign-in has resolved, then open once.
      trackedDirectAutoOpened = true;
      openViewer();
    }
  }
  root.rrWrappedOnAdmin = setEntry;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }
  function mapSvg(map) {
    if (!map || !map.line || map.line.length < 2 || !map.origin || !map.dest) return '';
    var pts = map.line.slice();
    pts.push([map.origin.lat, map.origin.lon], [map.dest.lat, map.dest.lon]);
    (map.stops || []).forEach(function (s) { pts.push([s.lat, s.lon]); });
    var minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
    pts.forEach(function (p) {
      if (p[0] < minLat) minLat = p[0];
      if (p[0] > maxLat) maxLat = p[0];
      if (p[1] < minLon) minLon = p[1];
      if (p[1] > maxLon) maxLon = p[1];
    });
    var latPad = Math.max(0.012, (maxLat - minLat) * 0.12);
    var lonPad = Math.max(0.012, (maxLon - minLon) * 0.12);
    minLat -= latPad; maxLat += latPad; minLon -= lonPad; maxLon += lonPad;
    function X(lon) { return ((lon - minLon) / (maxLon - minLon)) * 100; }
    function Y(lat) { return ((maxLat - lat) / (maxLat - minLat)) * 100; }
    var d = map.line.map(function (p, i) {
      return (i ? 'L' : 'M') + X(p[1]).toFixed(2) + ' ' + Y(p[0]).toFixed(2);
    }).join(' ');
    var dots = (map.stops || []).map(function (s) {
      return '<circle cx="' + X(s.lon).toFixed(2) + '" cy="' + Y(s.lat).toFixed(2) + '" r="2.2" fill="#ffffff" stroke="#0ac700" stroke-width="0.7"/>';
    }).join('');
    function label(pt) {
      return '<text x="' + X(pt.lon).toFixed(2) + '" y="' + Math.max(5, Y(pt.lat) - 2.6).toFixed(2) + '" text-anchor="middle" fill="#ffffff" font-size="3.2" font-weight="700" stroke="#07093e" stroke-width="0.5" paint-order="stroke">' + esc(pt.name) + '</text>';
    }
    return '<svg class="rr-tracked-map" viewBox="0 0 100 100" role="img" aria-label="Route from ' + esc(map.origin.name) + ' to ' + esc(map.dest.name) + '">' +
      '<path d="' + d + '" fill="none" stroke="#0ac700" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>' +
      dots +
      '<circle cx="' + X(map.origin.lon).toFixed(2) + '" cy="' + Y(map.origin.lat).toFixed(2) + '" r="1.9" fill="#ffffff" stroke="#0ac700" stroke-width="0.55"/>' +
      '<circle cx="' + X(map.dest.lon).toFixed(2) + '" cy="' + Y(map.dest.lat).toFixed(2) + '" r="1.9" fill="#0ac700" stroke="#ffffff" stroke-width="0.45"/>' +
      label(map.origin) + label(map.dest) +
      '</svg>';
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
    var lines = (card.lines || []).map(function (line) { return '<p>' + esc(line) + '</p>'; }).join('');
    var route = mapSvg(card.map);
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
    if (card.shareCard) {
      return '<article class="' + klass + ' is-share-card" data-card="share-stats" data-tone="' + esc(toneId) + '" style="' + vars + '">' +
        '<div class="rr-wrapped-story" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;text-align:center;padding:9% 7%;gap:4%;">' +
        '<h2 style="margin:4% 0 0;">Share your stats!</h2>' +
        '<div class="rr-wrapped-lines"><p>Download any of the following slides using the download button at the bottom of each slide.</p></div>' +
        '<img src="' + esc(card.shareGraphic) + '" alt="Follow our Facebook Page" style="display:block;width:92%;max-height:48%;height:auto;object-fit:contain;margin-top:2%;" />' +
        '</div></article>';
    }
    if (card.welcome) {
      return '<article class="' + klass + ' is-welcome" data-card="welcome" data-tone="' + esc(toneId) + '" style="' + vars + '">' +
        '<div class="rr-wrapped-story" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:8%;gap:5%;">' +
        '<img src="/assets/logo.png" alt="RailroadRadar" style="display:block;width:68%;max-width:68%;height:auto;object-fit:contain;" />' +
        '<h2 style="margin:0;">' + esc(card.title) + '</h2>' +
        '<div class="rr-wrapped-lines"><p>Let’s take a look back at your year on the rails…</p></div>' +
        '</div></article>';
    }
    return '<article class="' + klass + '" data-card="' + esc(card.id) + '" data-tone="' + esc(toneId) + '" style="' + vars + '">' +
      '<div class="rr-wrapped-ribbon rr-wrapped-ribbon-top" aria-hidden="true"><div class="rr-wrapped-ribbon-track"><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""></div></div>' +
      '<div class="rr-wrapped-progress" aria-hidden="true">' + prog + '</div>' +
      notches +
      '<div class="rr-wrapped-story">' +
        (card.kicker ? '<p class="rr-wrapped-kicker">' + esc(card.kicker) + '</p>' : '') +
        '<h2>' + esc(card.title || '') + '</h2>' +
        big +
        (lines ? ('<div class="rr-wrapped-lines">' + lines + '</div>') : '') +
        route +
      '</div>' +
      '<div class="rr-wrapped-ribbon rr-wrapped-ribbon-bottom" aria-hidden="true"><div class="rr-wrapped-ribbon-track"><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""><img src="/assets/logo.png" alt=""></div></div>' +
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
    var saveButton = document.getElementById('rr-wrapped-save');
    if (saveButton) saveButton.hidden = !!(card.welcome || card.shareCard);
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

  function isTrackedRoute() {
    return (root.location && String(root.location.pathname || '').replace(/\/+$/, '').toLowerCase() === '/mytrips/tracked');
  }

  var trackedPushed = false;
  var trackedReturn = '';
  var trackedDirectAutoOpened = false;
  function trackedHref() {
    var search = (root.location && root.location.search) || '';
    var hash = (root.location && root.location.hash) || '';
    return '/MyTrips/Tracked/' + search + hash;
  }
  function enterTrackedUrl() {
    if (!root.history || !root.location || isTrackedRoute()) return;
    try {
      trackedReturn = root.location.pathname + root.location.search + root.location.hash;
      root.history.pushState({ rrTracked: 1 }, '', trackedHref());
      trackedPushed = true;
    } catch (_) {}
  }
  function leaveTrackedUrl() {
    if (!trackedPushed || !root.history) return;
    trackedPushed = false;
    try {
      if (root.history.state && root.history.state.rrTracked) root.history.back();
      else root.history.replaceState(null, '', trackedReturn || '/mytrips/');
    } catch (_) {}
  }
  function closeViewer() {
    var el = document.getElementById('rr-wrapped');
    if (el) {
      el.hidden = true;
      el.setAttribute('aria-hidden', 'true');
    }
    leaveTrackedUrl();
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
      '<div class="rr-wrapped-top"><h2 id="rr-wrapped-title">RailroadRadar Tracked 2026</h2><span id="rr-wrapped-count"></span>' +
      '<button type="button" class="rr-wrapped-close" id="rr-wrapped-close">Close</button></div>' +
      '<div id="rr-wrapped-stage"></div>' +
      '<p class="rr-wrapped-note" id="rr-wrapped-note"></p>' +
      '<div class="rr-wrapped-actions">' +
      '<button type="button" id="rr-wrapped-prev">Back</button>' +
      '<button type="button" id="rr-wrapped-next">Next</button>' +
      '<button type="button" id="rr-wrapped-save">Download Story</button>' +
      '</div></div>';
    document.body.appendChild(el);
    el.querySelector('#rr-wrapped-close').addEventListener('click', closeViewer);
    el.querySelector('#rr-wrapped-prev').addEventListener('click', function () { step(-1); });
    el.querySelector('#rr-wrapped-next').addEventListener('click', function () { step(1); });
    el.querySelector('#rr-wrapped-save').addEventListener('click', function () { saveCard(false); });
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
      img.crossOrigin = 'anonymous';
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
  function fontPx(size, family) {
    return '700 ' + Math.max(8, Math.round(size)) + 'px ' + (family || DISPLAY);
  }
  function titleFontPx(size) { return fontPx(size, TITLE_DISPLAY); }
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
    var lockup = null;
    var mark = await loadImage('/assets/logo.png');
    var shareGraphic = card.shareGraphic ? await loadImage(card.shareGraphic) : null;
    paintCanvas(ctx, card, look, w, h, !!square, at, total, lockup, mark, shareGraphic);
    return await new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) { blob ? resolve(blob) : reject(new Error('Could not create PNG')); }, 'image/png');
    });
  }
  function paintCanvas(ctx, card, look, w, h, square, at, total, lockup, mark, shareGraphic) {
    var g = ctx.createLinearGradient(w * 0.12, 0, w * 0.88, h);
    g.addColorStop(0, look.bg[0]);
    g.addColorStop(0.46, look.bg[1]);
    g.addColorStop(1, look.bg[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    var pad = w * (square ? 0.06 : 0.07);
    var contentW = w - pad * 2;
    if (card.shareCard) {
      ctx.save();
      ctx.fillStyle = look.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = titleFontPx(w * (square ? 0.078 : 0.09));
      ctx.fillText('Share your stats!', w / 2, h * 0.20, contentW);
      ctx.font = fontPx(w * (square ? 0.036 : 0.042));
      var shareLines = wrapLines(ctx, 'Download any of the following slides using the download button at the bottom of each slide.', contentW * 0.88);
      shareLines.forEach(function (line, i) { ctx.fillText(line, w / 2, h * 0.30 + i * w * 0.055, contentW * 0.9); });
      if (shareGraphic) {
        var maxW = contentW * 0.92, maxH = h * 0.42;
        var ratio = Math.min(maxW / shareGraphic.naturalWidth, maxH / shareGraphic.naturalHeight);
        var iw = shareGraphic.naturalWidth * ratio, ih = shareGraphic.naturalHeight * ratio;
        ctx.drawImage(shareGraphic, (w - iw) / 2, h * 0.48, iw, ih);
      }
      ctx.restore();
      return;
    }
    if (card.welcome) {
      if (mark) {
        var welcomeLogoW = contentW * (square ? 0.42 : 0.5);
        var welcomeLogoH = welcomeLogoW * (mark.naturalHeight / mark.naturalWidth);
        var centerY = h / 2;
        ctx.drawImage(mark, (w - welcomeLogoW) / 2, centerY - welcomeLogoH * 1.4, welcomeLogoW, welcomeLogoH);
        ctx.save();
        ctx.fillStyle = look.ink;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = titleFontPx(w * (square ? 0.058 : 0.065));
        ctx.fillText('Welcome to RailroadRadar Tracked', w / 2, centerY + welcomeLogoH * 0.05, contentW);
        ctx.font = fontPx(w * (square ? 0.034 : 0.038));
        ctx.fillText('Let’s take a look back at your year on the rails…', w / 2, centerY + welcomeLogoH * 0.85, contentW * 0.92);
        ctx.restore();
      }
      return;
    }
    var ribbonH = h * (square ? 0.12 : 0.105);
    var top = ribbonH + h * 0.025;
    var bottom = h - ribbonH - h * 0.035;
    var numeric = card.countUp != null && isFinite(Number(card.countUp));
    var kind = bigKind(card.big, numeric);
    var mapScale = card.map ? 0.9 : 1;
    var base = {
      kicker: w * (square ? 0.036 : 0.04),
      title: w * (square ? 0.072 : 0.09) * mapScale,
      big: w * (kind === 'num' ? (square ? 0.18 : 0.225) : kind === 'short' ? (square ? 0.10 : 0.118) : kind === 'mid' ? (square ? 0.072 : 0.084) : (square ? 0.058 : 0.068)) * mapScale,
      line: w * (square ? 0.04 : 0.047)
    };
    var measured = null;
    var scale = 1;
    for (var attempt = 0; attempt < 6; attempt++) {
      measured = measureStory(ctx, card, contentW, base, scale, !!card.ticket);
      var room = bottom - top - h * 0.025;
      if (measured.h <= room || attempt === 5) break;
      scale *= 0.88;
    }
    var mapH = card.map ? h * (square ? 0.34 : 0.32) : 0;
    var roomBottom = bottom - mapH - h * 0.015;
    var yText = top + Math.max(0, (roomBottom - top - measured.h) * 0.32);
    drawStory(ctx, card, look, pad, yText, contentW, base, scale, measured);
    if (card.source) {
      ctx.save();
      ctx.fillStyle = look.ink || '#ffffff';
      ctx.globalAlpha = 0.72;
      ctx.font = '400 ' + Math.max(9, Math.round(w * 0.014)) + 'px ' + DISPLAY;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(card.source, w / 2, bottom - h * 0.006, contentW * 0.96);
      ctx.restore();
    }
    if (card.map && mapH) drawRouteMap(ctx, card.map, pad, roomBottom, contentW, mapH - h * 0.01);
    if (mark) {
      drawLogoRibbon(ctx, mark, 0, ribbonH, w, square);
      drawLogoRibbon(ctx, mark, h - ribbonH, ribbonH, w, square);
    }
    ctx.save();
    ctx.fillStyle = '#0ac700';
    var footerFontSize = Math.round(w * 0.022);
    ctx.font = '700 ' + footerFontSize + 'px ' + DISPLAY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('railroadradar.com/MyTrips', w / 2, h - 8, w * 0.7);
    ctx.restore();
    if (card.ticket) {
      ctx.fillStyle = STAGE;
      var nr = w * 0.034;
      ctx.beginPath();
      ctx.arc(0, h * 0.58, nr, 0, Math.PI * 2);
      ctx.arc(w, h * 0.58, nr, 0, Math.PI * 2);
      ctx.fill();
    }
    /* Downloaded cards are standalone images, so omit the in-viewer progress bars. */
  }
  function measureStory(ctx, card, contentW, base, scale, ticket) {
    var kickerSize = base.kicker * scale;
    var titleSize = base.title * scale;
    var bigSize = base.big * scale;
    var lineSize = base.line * scale;
    var gap = Math.max(8, kickerSize * 0.55);
    var hgt = 0;
    ctx.font = fontPx(kickerSize);
    var kicker = wrapLines(ctx, card.kicker || '', contentW).slice(0, 1);
    hgt += kicker.length * kickerSize * 1.25 + gap * 0.45;
    ctx.font = titleFontPx(titleSize);
    var title = wrapLines(ctx, card.title || '', contentW).slice(0, 3);
    hgt += title.length * titleSize * 1.02 + gap * 0.35;
    var big = [];
    if (card.big) {
      ctx.font = fontPx(bigSize);
      big = wrapLines(ctx, card.big, contentW).slice(0, 3);
      hgt += big.length * bigSize * (card.countUp != null ? 1.04 : 1.08) + Math.max(gap * 1.15, bigSize * 0.22);
    }
    if (ticket) hgt += gap * 0.9;
    var paragraphs = [];
    (card.lines || []).forEach(function (line) {
      ctx.font = fontPx(lineSize);
      var parts = wrapLines(ctx, line, contentW).slice(0, 4);
      paragraphs.push(parts);
      hgt += parts.length * lineSize * 1.3 + gap * 0.42;
    });
    return {
      h: hgt, kickerSize: kickerSize, titleSize: titleSize, bigSize: bigSize, lineSize: lineSize,
      gap: gap, kicker: kicker, title: title, big: big, paragraphs: paragraphs
    };
  }
  function drawRouteMap(ctx, map, x, y, w, hgt) {
    if (!map || !map.line || map.line.length < 2) return;
    var pts = map.line.slice();
    pts.push([map.origin.lat, map.origin.lon], [map.dest.lat, map.dest.lon]);
    (map.stops || []).forEach(function (s) { pts.push([s.lat, s.lon]); });
    var minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
    pts.forEach(function (p) {
      if (p[0] < minLat) minLat = p[0];
      if (p[0] > maxLat) maxLat = p[0];
      if (p[1] < minLon) minLon = p[1];
      if (p[1] > maxLon) maxLon = p[1];
    });
    var latPad = Math.max(0.012, (maxLat - minLat) * 0.12);
    var lonPad = Math.max(0.012, (maxLon - minLon) * 0.12);
    minLat -= latPad; maxLat += latPad; minLon -= lonPad; maxLon += lonPad;
    function X(lon) { return x + ((lon - minLon) / (maxLon - minLon)) * w; }
    function Y(lat) { return y + ((maxLat - lat) / (maxLat - minLat)) * hgt; }
    ctx.save();
    ctx.beginPath();
    map.line.forEach(function (p, i) {
      var px = X(p[1]), py = Y(p[0]);
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    });
    ctx.strokeStyle = '#0ac700';
    ctx.lineWidth = Math.max(3, w * 0.012);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    (map.stops || []).forEach(function (s) {
      ctx.beginPath();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0ac700';
      ctx.lineWidth = Math.max(2, w * 0.006);
      ctx.arc(X(s.lon), Y(s.lat), Math.max(5, w * 0.014), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    function endpoint(pt, fill) {
      ctx.beginPath();
      ctx.fillStyle = fill;
      ctx.arc(X(pt.lon), Y(pt.lat), Math.max(5, w * 0.012), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 ' + Math.round(w * 0.042) + 'px ' + DISPLAY;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#07093e';
      var lx = Math.max(x + 8, Math.min(x + w - 8, X(pt.lon)));
      var ly = Math.max(y + Math.round(w * 0.05), Y(pt.lat) - 6);
      ctx.strokeText(pt.name, lx, ly);
      ctx.fillText(pt.name, lx, ly);
    }
    endpoint(map.origin, '#ffffff');
    endpoint(map.dest, '#0ac700');
    ctx.restore();
  }
  function drawStory(ctx, card, look, x, y, contentW, base, scale, measured) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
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
    ctx.font = titleFontPx(measured.titleSize);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '-0.03em';
    measured.title.forEach(function (line) {
      ctx.fillText(line, x, y);
      y += measured.titleSize * 1.02;
    });
    y += Math.max(measured.gap * 0.75, measured.titleSize * 0.22);
    if (measured.big.length) {
      ctx.font = fontPx(measured.bigSize);
      if ('letterSpacing' in ctx) ctx.letterSpacing = card.countUp != null ? '-0.045em' : '-0.03em';
      var lh = measured.bigSize * (card.countUp != null ? 1.04 : 1.08);
      measured.big.forEach(function (line) {
        ctx.fillText(line, x, y);
        y += lh;
      });
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      y += Math.max(measured.gap * 1.15, measured.bigSize * 0.22);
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
        y += measured.lineSize * 1.3;
      });
      y += measured.gap * 0.42;
    });
  }
  function drawLogoRibbon(ctx, img, y, bandH, canvasW, square) {
    var tileW = canvasW * (square ? 0.333 : 0.387);
    var logoH = tileW * (img.naturalHeight / img.naturalWidth);
    var gap = canvasW * 0.035;
    var count = Math.max(1, Math.ceil((canvasW + gap) / (tileW + gap)));
    var totalW = count * tileW + (count - 1) * gap;
    var x = (canvasW - totalW) / 2;
    var logoY = y + (bandH - logoH) / 2;
    for (var i = 0; i < count; i++) drawLogo(ctx, img, x + i * (tileW + gap), logoY, tileW);
  }
  function drawLogo(ctx, img, x, y, w) {
    var h = w * (img.naturalHeight / img.naturalWidth);
    ctx.drawImage(img, x, y, w, h);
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

  async function recordTrackedDownload(card, square) {
    try {
      var fb = root.firebase;
      var user = fb && fb.auth && fb.auth().currentUser;
      var db = fb && fb.firestore && fb.firestore();
      if (!user || !user.uid || !db) return;
      var detail = 'Downloaded Tracked card: ' + String(card && card.title || card && card.id || 'Story') +
        (square ? ' (square image)' : ' (story image)');
      await db.collection('actionLog').add({
        action: 'download_tracked_story',
        detail: detail.slice(0, 400),
        uid: user.uid,
        email: user.email ? String(user.email).trim().toLowerCase() : null,
        label: user.displayName ? String(user.displayName).trim().slice(0, 200) : null,
        at: fb.firestore.FieldValue.serverTimestamp(),
        expireAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      });
    } catch (err) {
      try { root.console.warn('[RR Tracked] download audit log write failed', err); } catch (_) {}
    }
  }

  async function saveCard(square) {
    if (!signedInNow() || !pack) return;
    var note = document.getElementById('rr-wrapped-note');
    var card = pack.cards[index];
    try {
      var blob = await drawCard(card, square, { index: index, total: pack.cards.length });
      var name = 'railroadradar-tracked-' + (card.id || 'card') + (square ? '-square' : '') + '.png';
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
      await recordTrackedDownload(card, square);
      if (note) note.textContent = square ? 'Square image saved.' : 'Story image saved.';
    } catch (err) {
      if (note) note.textContent = 'Could not create the image.';
    }
  }
  var trackedReportStatsCache = { uid: '', at: 0, value: null };
  function reportDate(value) {
    try {
      if (value && typeof value.toDate === 'function') return value.toDate();
      if (value && value.seconds != null) return new Date(Number(value.seconds) * 1000);
      var d = value ? new Date(value) : null;
      return d && !isNaN(d.getTime()) ? d : null;
    } catch (_) { return null; }
  }
  async function loadTrackedReportStats() {
    try {
      var user = root.firebase && root.firebase.auth && root.firebase.auth().currentUser;
      var db = root.firebase && root.firebase.firestore && root.firebase.firestore();
      if (!user || !user.uid || !db) return null;
      if (trackedReportStatsCache.uid === user.uid && Date.now() - trackedReportStatsCache.at < 300000) return trackedReportStatsCache.value;
      // These are indexed, user-scoped queries: never scan the public trainReports collection.
      var results = await Promise.all([
        db.collection('trainReports').where('reportedByUid', '==', user.uid).get().catch(function () { return null; }),
        db.collection('reportAudit').where('reportedByUid', '==', user.uid).get().catch(function () { return null; })
      ]);
      var rows = Object.create(null);
      results.forEach(function (snap, index) {
        if (!snap) return;
        snap.forEach(function (doc) {
          var data = doc.data() || {};
          var existing = rows[doc.id];
          // Prefer the live report's richer equipment fields over its audit snapshot.
          if (!existing || index === 0) rows[doc.id] = { data: data, live: index === 0 };
        });
      });
      var units = Object.create(null), agencies = Object.create(null), types = Object.create(null), months = Object.create(null);
      var total = 0;
      Object.keys(rows).forEach(function (id) {
        var d = rows[id].data || {};
        total++;
        var agency = String(d.agency || '').trim();
        if (agency) {
          var agencyKey = agency.toLowerCase();
          if (!agencies[agencyKey]) agencies[agencyKey] = { name: ({ amtrak: 'Amtrak', mbta: 'MBTA', mnr: 'Metro-North', njt: 'NJ Transit', lirr: 'Long Island Rail Road', ctrail: 'CTrail', marc: 'MARC' })[agencyKey] || agency, count: 0 };
          agencies[agencyKey].count++;
        }
        var locos = Array.isArray(d.locomotives) ? d.locomotives.slice() : [];
        if (!locos.length) {
          [0, 1].forEach(function (i) {
            var idValue = i === 0 ? (d.vehicleId || d.locomotiveId) : d.locomotiveId2;
            var nameValue = i === 0 ? (d.unitName || d.vehicleName) : d.unitName2;
            var typeValue = i === 0 ? d.locoType : d.locoType2;
            if (idValue || nameValue) locos.push({ locomotiveId: idValue || nameValue, unitName: nameValue || idValue, locoType: typeValue || '' });
          });
        }
        var seenUnits = Object.create(null);
        locos.forEach(function (unit) {
          if (typeof unit === 'string') unit = { locomotiveId: unit, unitName: unit };
          if (!unit) return;
          var unitId = String(unit.locomotiveId || unit.id || unit.unitName || '').trim();
          if (!unitId || seenUnits[unitId.toLowerCase()]) return;
          seenUnits[unitId.toLowerCase()] = true;
          var unitName = String(unit.unitName || unit.name || unitId).trim();
          if (!units[unitId.toLowerCase()]) units[unitId.toLowerCase()] = { name: unitName, count: 0 };
          units[unitId.toLowerCase()].count++;
          var type = String(unit.locoType || unit.type || '').trim();
          if (type) {
            var typeKey = type.toLowerCase();
            if (!types[typeKey]) types[typeKey] = { name: type, count: 0 };
            types[typeKey].count++;
          }
        });
        var created = reportDate(d.createdAt) || reportDate(d.updatedAt);
        if (created) {
          var monthKey = created.getFullYear() + '-' + String(created.getMonth() + 1).padStart(2, '0');
          if (!months[monthKey]) months[monthKey] = { name: created.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), count: 0 };
          months[monthKey].count++;
        }
      });
      function best(map) {
        var winner = null;
        Object.keys(map).forEach(function (key) {
          var item = map[key];
          if (!winner || item.count > winner.count) winner = item;
        });
        return winner;
      }
      var value = { total: total, reportingPoints: total * 5, topUnit: best(units), topAgency: best(agencies), topType: best(types) };
      trackedReportStatsCache = { uid: user.uid, at: Date.now(), value: value };
      return value;
    } catch (err) {
      trackedDebug('report-stats-load-failed', { message: String(err && err.message || err) });
      return null;
    }
  }

  async function openViewer() {
    trackedDebug('open-requested', { state: trackedSnapshot() });
    if (!signedInNow()) { trackedDebug('open-blocked-signed-out', { state: trackedSnapshot() }); syncTrackedGuest(); return; }
    enterTrackedUrl();
    ensureViewer();
    var el = document.getElementById('rr-wrapped');
    var note = document.getElementById('rr-wrapped-note');
    el.hidden = false;
    el.setAttribute('aria-hidden', 'false');
    if (note) note.textContent = 'Gathering your trips…';
    var reportStatsPromise = loadTrackedReportStats();
    var loaded = null;
    if (typeof root.rrWrappedLoadTrips !== 'function') trackedDebug('trip-loader-missing', { state: trackedSnapshot() });
    try { loaded = await root.rrWrappedLoadTrips(); trackedDebug('trip-load-resolved', { valid: !!loaded, tripsIsArray: !!(loaded && Array.isArray(loaded.trips)), tripCount: loaded && Array.isArray(loaded.trips) ? loaded.trips.length : null, complete: loaded && loaded.complete, milesExact: loaded && loaded.milesExact }); }
    catch (err) { trackedDebug('trip-load-rejected', { name: err && err.name, message: String(err && err.message || err), stack: String(err && err.stack || '').slice(0, 1600) }); loaded = null; }
    if (!signedInNow()) { closeViewer(); syncTrackedGuest(); return; }
    var reportStats = await reportStatsPromise;
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (_) {}
    if (!loaded || !Array.isArray(loaded.trips)) {
      trackedDebug('trip-load-invalid-result', { loadedType: typeof loaded, keys: loaded && typeof loaded === 'object' ? Object.keys(loaded) : [] });
      if (note) note.textContent = 'We could not load your trips just now. Please try again in a moment.';
      pack = buildWrapped([], {}, null, reportStats);
      index = 0;
      paint();
      return;
    }
    var stats = null;
    if (root.rrMoreStatsForTracked) {
      try { stats = await root.rrMoreStatsForTracked(loaded.trips); } catch (_) { stats = null; }
    }
    if (!signedInNow()) { closeViewer(); syncTrackedGuest(); return; }
    pack = buildWrapped(loaded.trips, {
      approximate: loaded.milesExact === false || loaded.complete === false,
      miles: root.rrWrappedMiles,
      when: root.rrWrappedWhen,
      rail: root.rrWrappedRailLabel,
      line: root.rrWrappedLineName,
      place: root.rrWrappedPlace
    }, stats, reportStats);
    index = 0;
    if (note) note.textContent = '';
    trackedDebug('story-built', { cardCount: pack && pack.cards ? pack.cards.length : 0, statsAvailable: !!stats, state: trackedSnapshot() });
    paint();
    trackedDebug('story-painted', { state: trackedSnapshot() });
  }

  // "RailroadRadar Tracked Is Here" announcement for every signed-in user.
  // Uses the trip list MyTrips already loads (no extra reads or writes). Dismissal is per browser.
  var TRACKED_NOTICE_KEY = 'rr_tracked_here_dismissed';
  function trackedNoticeDismissed() {
    try { return root.localStorage.getItem(TRACKED_NOTICE_KEY) === '1'; } catch (_) { return false; }
  }
  function hideTrackedNotice() {
    var el = document.getElementById('rr-tracked-notice');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }
  function showTrackedNotice(hasTrips) {
    var box = document.getElementById('rr-tracked-notice');
    if (!box) {
      var anchor = document.getElementById('rr-tracked-banner');
      if (!anchor || !anchor.parentNode) return;
      box = document.createElement('div');
      box.id = 'rr-tracked-notice';
      box.className = 'rr-tracked-notice';
      box.setAttribute('role', 'status');
      var copy = document.createElement('div');
      copy.className = 'rr-tracked-notice-copy';
      var title = document.createElement('strong');
      title.className = 'rr-tracked-notice-title';
      title.textContent = 'MyTrips Tracked 2026 Is Now Available';
      var body = document.createElement('span');
      body.className = 'rr-tracked-notice-body';
      body.textContent = 'Log your trips in MyTrips and see your year on the rails in Tracked.';
      copy.appendChild(title);
      copy.appendChild(body);
      box.appendChild(copy);
      var close = document.createElement('button');
      close.type = 'button';
      close.className = 'rr-tracked-notice-close';
      close.setAttribute('aria-label', 'Dismiss');
      close.textContent = '\u00d7';
      close.addEventListener('click', function () {
        try { root.localStorage.setItem(TRACKED_NOTICE_KEY, '1'); } catch (_) {}
        hideTrackedNotice();
      });
      box.appendChild(close);
      anchor.parentNode.insertBefore(box, anchor);
      trackedDebug('tracked-notice-shown', {});
    }
    var want = hasTrips ? 'trips' : 'no-trips';
    if (box.getAttribute('data-mode') === want) return;
    box.setAttribute('data-mode', want);
    Array.prototype.forEach.call(box.querySelectorAll('.rr-tracked-notice-open, .rr-tracked-notice-log'), function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    var closeBtn = box.querySelector('.rr-tracked-notice-close');
    if (!hasTrips) {
      // Users with no trips also get a shortcut to the MyTrips log form.
      var log = document.createElement('button');
      log.type = 'button';
      log.className = 'rr-tracked-notice-open rr-tracked-notice-log';
      log.textContent = 'Log A Trip';
      log.addEventListener('click', function () {
        var tab = document.getElementById('trip-tab-log');
        if (tab) tab.click();
        try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (_) { try { window.scrollTo(0, 0); } catch (__) {} }
      });
      box.insertBefore(log, closeBtn);
    }
    var open = document.createElement('a');
    open.className = 'rr-tracked-notice-open' + (hasTrips ? '' : ' rr-tracked-notice-secondary');
    open.href = '/MyTrips/Tracked/';
    open.textContent = 'Open Tracked';
    box.insertBefore(open, closeBtn);
  }
  root.rrTrackedNoticeFromTrips = function (uid, hasTrips) {
    try {
      var user = currentUser();
      if (!uid || !user || user.uid !== uid || trackedNoticeDismissed() || isTrackedRoute()) {
        hideTrackedNotice();
        return;
      }
      showTrackedNotice(!!hasTrips);
    } catch (_) {}
  };

  function wire() {
    trackedDebug('wire-start', { state: trackedSnapshot() });
    ['rr-wrapped-open', 'rr-tracked-banner'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el || el.getAttribute('data-wired') === '1') { trackedDebug('wire-skip-element', { id: id, exists: !!el, alreadyWired: !!(el && el.getAttribute('data-wired') === '1') }); return; }
      el.setAttribute('data-wired', '1');
      el.addEventListener('click', function () { trackedDebug('entry-click', { id: id }); openViewer(); });
      trackedDebug('entry-wired', { id: id });
    });
    setEntry(signedInNow());
    // Header chrome updates asynchronously after sign-in resolves. Re-check then.
    if (root.MutationObserver && !root.__rrTrackedAdminObserver) {
      var observer = new root.MutationObserver(function (mutations) { trackedDebug('admin-dom-mutation', { count: mutations.length, state: trackedSnapshot() }); setEntry(signedInNow()); });
      var header = document.querySelector('header') || document.body;
      if (header) observer.observe(header, { subtree: true, attributes: true, attributeFilter: ['class'] });
      root.__rrTrackedAdminObserver = observer;
      trackedDebug('admin-observer-started', { target: header && header.tagName });
    }
    if (!watchTrackedAuth()) {
      var authTries = 0;
      var authTimer = root.setInterval(function () {
        authTries++;
        if (watchTrackedAuth() || authTries > 80) root.clearInterval(authTimer);
      }, 250);
    }
    syncTrackedGuest();
    trackedDebug('wire-complete', { state: trackedSnapshot() });
  }
  root.addEventListener('popstate', function () {
    if (!isTrackedRoute()) {
      trackedPushed = false;
      var el = document.getElementById('rr-wrapped');
      if (el) { el.hidden = true; el.setAttribute('aria-hidden', 'true'); }
    } else if (signedInNow()) openViewer();
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})(typeof window !== 'undefined' ? window : globalThis);
