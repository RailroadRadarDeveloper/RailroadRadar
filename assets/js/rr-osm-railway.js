/* Cached OSM railway geometry and maxspeed lookup for the Fitchburg Line pilot.
   The existing GTFS route shape remains the position path; OSM attributes provide an
   independent track-speed ceiling when a matching mainline railway way is nearby. */
(function (root) {
  'use strict';
  if (root.rrOsmTrackMatch) return;
  var API = 'https://railroadradar-proxy.railroadradar.workers.dev/api/osm/railways?bbox=';
  var CELL = 0.05, TTL = 12 * 60 * 60 * 1000, MAX_CACHE = 48;
  var memory = Object.create(null), pending = Object.create(null);
  var storageKey = 'rr_osm_railways_v1';

  function cellFor(lat, lng) {
    var south = Math.floor(lat / CELL) * CELL, west = Math.floor(lng / CELL) * CELL;
    return { south: south, west: west, north: south + CELL, east: west + CELL,
      key: [south, west].map(function (n) { return n.toFixed(2); }).join(':') };
  }
  function readStored(key) {
    try {
      var all = JSON.parse(root.localStorage.getItem(storageKey) || '{}');
      var row = all[key];
      if (row && Date.now() - row.savedAt < TTL && Array.isArray(row.elements)) return row.elements;
    } catch (_) {}
    return null;
  }
  function saveStored(key, elements) {
    try {
      var all = JSON.parse(root.localStorage.getItem(storageKey) || '{}');
      all[key] = { savedAt: Date.now(), elements: elements };
      var keys = Object.keys(all).sort(function (a, b) { return (all[b].savedAt || 0) - (all[a].savedAt || 0); });
      keys.slice(MAX_CACHE).forEach(function (k) { delete all[k]; });
      root.localStorage.setItem(storageKey, JSON.stringify(all));
    } catch (_) {}
  }
  function loadCell(cell) {
    if (memory[cell.key]) return Promise.resolve(memory[cell.key]);
    if (pending[cell.key]) return pending[cell.key];
    var stored = readStored(cell.key);
    if (stored) { memory[cell.key] = stored; return Promise.resolve(stored); }
    var bbox = [cell.south, cell.west, cell.north, cell.east].map(function (n) { return n.toFixed(3); }).join(',');
    pending[cell.key] = fetch(API + encodeURIComponent(bbox), { credentials: 'omit' })
      .then(function (res) { if (!res.ok) throw new Error('OSM HTTP ' + res.status); return res.json(); })
      .then(function (json) {
        var elements = Array.isArray(json && json.elements) ? json.elements : [];
        memory[cell.key] = elements; saveStored(cell.key, elements); return elements;
      }).catch(function (err) {
        console.warn('[OSM railway] track data unavailable', err && err.message ? err.message : err);
        return [];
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
  function project(p, a, b) {
    var cos = Math.cos(p.lat * Math.PI / 180), mx = 111320 * cos, my = 110540;
    var ax = a.lon * mx, ay = a.lat * my, bx = b.lon * mx, by = b.lat * my;
    var px = p.lng * mx, py = p.lat * my, dx = bx - ax, dy = by - ay;
    var l2 = dx * dx + dy * dy, t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    var x = ax + dx * t, y = ay + dy * t;
    return { t: t, distanceM: Math.hypot(px - x, py - y), lat: (ay + dy * t) / my, lng: (ax + dx * t) / mx };
  }
  function match(lat, lng, elements) {
    var best = null, p = { lat: lat, lng: lng };
    (elements || []).forEach(function (way) {
      var tags = way && way.tags || {}, geometry = way && way.geometry || [];
      if (tags.railway !== 'rail' || !Array.isArray(geometry) || geometry.length < 2) return;
      var limit = speedMph(tags.maxspeed);
      if (limit == null) return;
      for (var i = 1; i < geometry.length; i++) {
        var a = geometry[i - 1], b = geometry[i];
        if (!a || !b || !isFinite(a.lat) || !isFinite(a.lon) || !isFinite(b.lat) || !isFinite(b.lon)) continue;
        var hit = project(p, a, b);
        if (hit.distanceM <= 45 && (!best || hit.distanceM < best.distanceM)) {
          best = { distanceM: hit.distanceM, speedLimitMph: limit, lat: hit.lat, lng: hit.lng, wayId: way.id };
        }
      }
    });
    return best;
  }
  function rrOsmTrackMatch(lat, lng, agency, routeId) {
    if (String(agency || '').toLowerCase() !== 'mbta' ||
        String(routeId || '').toLowerCase().indexOf('fitchburg') === -1 ||
        !isFinite(Number(lat)) || !isFinite(Number(lng))) return null;
    var cell = cellFor(Number(lat), Number(lng));
    var elements = memory[cell.key] || readStored(cell.key);
    if (elements) { memory[cell.key] = elements; return match(Number(lat), Number(lng), elements); }
    loadCell(cell);
    return null;
  }
  root.rrOsmTrackMatch = rrOsmTrackMatch;
  root.rrOsmRailwayCacheInfo = function () {
    return { loadedCells: Object.keys(memory).length, pendingCells: Object.keys(pending).length };
  };
})(typeof window !== 'undefined' ? window : globalThis);
