/* OSM railway geometry for the Fitchburg Line pilot.
   The GTFS route shape stays the path the marker follows. OSM snaps the match and
   supplies a speed ceiling (maxspeed and maxspeed:passenger). Other lines do not call this. */
(function (root) {
  'use strict';
  if (root.rrOsmTrackMatch) return;
  var OSM = root.RR_OSM_CONFIG = root.RR_OSM_CONFIG || {
    cell: 0.05,
    ttl: 12 * 60 * 60 * 1000,
    maxCache: 32,
    failBackoffMs: 10 * 60 * 1000,
    matchMeters: 45
  };
  var memory = Object.create(null), pending = Object.create(null), failedUntil = Object.create(null);
  var storageKey = 'rr_osm_railways_v1';
  /* Baked Fitchburg corridor. Same cell keys as cellFor. Overpass is only for a cell this file does not have. */
  var STATIC_URL = '/assets/data/fitchburg-osm-railways.json?v=ca14b900c1';
  var staticState = 'idle';
  function apiBase() {
    return String(root.RR_TRIP_API_BASE || OSM.apiBase || 'https://railroadradar-proxy.railroadradar.workers.dev').replace(/\/+$/, '');
  }
  function startStatic() {
    if (staticState !== 'idle' || !root.fetch) return;
    staticState = 'loading';
    root.fetch(STATIC_URL, { credentials: 'omit' }).then(function (res) {
      if (!res.ok) throw new Error('static HTTP ' + res.status);
      return res.json();
    }).then(function (json) {
      var cells = json && json.cells || {};
      Object.keys(cells).forEach(function (key) {
        if (Array.isArray(cells[key]) && cells[key].length) memory[key] = cells[key];
      });
      staticState = 'ready';
    }).catch(function (err) {
      staticState = 'failed';
      console.warn('[OSM railway] static Fitchburg geometry unavailable', err && err.message ? err.message : err);
    });
  }
  function cellFor(lat, lng) {
    var cell = OSM.cell || 0.05;
    var south = Math.floor(lat / cell) * cell, west = Math.floor(lng / cell) * cell;
    return { south: south, west: west, north: south + cell, east: west + cell,
      key: [south, west].map(function (n) { return n.toFixed(2); }).join(':') };
  }
  function readStored(key) {
    try {
      var all = JSON.parse(root.localStorage.getItem(storageKey) || '{}'), row = all[key];
      if (row && Date.now() - row.savedAt < (OSM.ttl || 0) && Array.isArray(row.elements) && row.elements.length) return row.elements;
    } catch (_) {}
    return null;
  }
  function saveStored(key, elements) {
    try {
      var all = JSON.parse(root.localStorage.getItem(storageKey) || '{}');
      var max = OSM.maxCache || 32;
      all[key] = { savedAt: Date.now(), elements: elements };
      Object.keys(all).sort(function (a, b) { return (all[b].savedAt || 0) - (all[a].savedAt || 0); })
        .slice(max).forEach(function (k) { delete all[k]; });
      root.localStorage.setItem(storageKey, JSON.stringify(all));
    } catch (_) {}
  }
  function rememberFail(key) {
    failedUntil[key] = Date.now() + (OSM.failBackoffMs || 600000);
  }
  function loadCell(cell) {
    if (memory[cell.key]) return Promise.resolve(memory[cell.key]);
    if (failedUntil[cell.key] && Date.now() < failedUntil[cell.key]) return Promise.resolve(null);
    if (pending[cell.key]) return pending[cell.key];
    var stored = readStored(cell.key);
    if (stored) { memory[cell.key] = stored; return Promise.resolve(stored); }
    var bbox = [cell.south, cell.west, cell.north, cell.east].map(function (n) { return n.toFixed(3); }).join(',');
    pending[cell.key] = fetch(apiBase() + '/api/osm/railways?bbox=' + encodeURIComponent(bbox), { credentials: 'omit' })
      .then(function (res) { if (!res.ok) throw new Error('OSM HTTP ' + res.status); return res.json(); })
      .then(function (json) {
        var elements = Array.isArray(json && json.elements) ? json.elements : [];
        if (!elements.length) { rememberFail(cell.key); return null; }
        memory[cell.key] = elements;
        saveStored(cell.key, elements);
        return elements;
      }).catch(function (err) {
        rememberFail(cell.key);
        console.warn('[OSM railway] track data unavailable', err && err.message ? err.message : err);
        return null;
      }).then(function (elements) { delete pending[cell.key]; return elements; });
    return pending[cell.key];
  }
  function speedMph(raw) {
    var s = String(raw || '').trim().toLowerCase();
    if (!s || /^(signals|variable|none|walk|national|default|unposted)/.test(s)) return null;
    var m = /^(\d+(?:\.\d+)?)\s*(mph|mi\/h|km\/h|kph)?$/.exec(s);
    if (!m) return null;
    var n = Number(m[1]);
    if (!(n > 0 && n <= 200)) return null;
    return m[2] === 'km/h' || m[2] === 'kph' ? n * 0.621371 : n;
  }
  function limitMph(tags) {
    var passenger = speedMph(tags['maxspeed:passenger']);
    var general = speedMph(tags.maxspeed);
    if (passenger && general) return Math.min(passenger, general);
    return passenger || general || null;
  }
  function project(p, a, b) {
    var cos = Math.cos(p.lat * Math.PI / 180), mx = 111320 * cos, my = 110540;
    var ax = a.lon * mx, ay = a.lat * my, bx = b.lon * mx, by = b.lat * my;
    var px = p.lng * mx, py = p.lat * my, dx = bx - ax, dy = by - ay;
    var l2 = dx * dx + dy * dy, t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return { distanceM: Math.hypot(px - (ax + dx * t), py - (ay + dy * t)),
      lat: (ay + dy * t) / my, lng: (ax + dx * t) / mx };
  }
  function match(lat, lng, elements) {
    var best = null, p = { lat: lat, lng: lng }, maxM = OSM.matchMeters || 45;
    (elements || []).forEach(function (way) {
      var tags = way && way.tags || {}, geometry = way && way.geometry || [];
      if (tags.railway !== 'rail' || !Array.isArray(geometry) || geometry.length < 2) return;
      for (var i = 1; i < geometry.length; i++) {
        var a = geometry[i - 1], b = geometry[i];
        if (!a || !b || !isFinite(a.lat) || !isFinite(a.lon) || !isFinite(b.lat) || !isFinite(b.lon)) continue;
        var hit = project(p, a, b);
        if (hit.distanceM <= maxM && (!best || hit.distanceM < best.distanceM)) {
          best = { distanceM: hit.distanceM, speedLimitMph: limitMph(tags),
            lat: hit.lat, lng: hit.lng, wayId: way.id };
        }
      }
    });
    return best;
  }
  function rrOsmTrackMatch(lat, lng, agency, routeId) {
    if (String(agency || '').toLowerCase() !== 'mbta' ||
        String(routeId || '').toLowerCase().indexOf('fitchburg') === -1 ||
        !isFinite(Number(lat)) || !isFinite(Number(lng))) return null;
    startStatic();
    var cell = cellFor(Number(lat), Number(lng));
    var elements = memory[cell.key] || readStored(cell.key);
    if (elements) { memory[cell.key] = elements; return match(Number(lat), Number(lng), elements); }
    /* Wait for the baked file before calling Overpass, so a 503 cannot blank the corridor for 10 minutes. */
    if (staticState === 'loading' || staticState === 'idle') return null;
    if (!(failedUntil[cell.key] && Date.now() < failedUntil[cell.key])) loadCell(cell);
    return null;
  }
  root.rrOsmTrackMatch = rrOsmTrackMatch;
  root.rrOsmRailwayCacheInfo = function () {
    return { loadedCells: Object.keys(memory).length, pendingCells: Object.keys(pending).length, backedOff: Object.keys(failedUntil).length, staticState: staticState, apiBase: apiBase() };
  };
})(typeof window !== 'undefined' ? window : globalThis);
