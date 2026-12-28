/* Popup names for Admin > Name Overrides.
   Collects the station and service names the map popups show, from the same railroad feeds the map reads
   through the proxy. User train reports, report logs and trip-reporting lists are never read here.
   Admin calls rrPopupNames.merge(rows) once per tab open. If a feed fails, the static catalog rows stay. */
(function (root) {
  'use strict';
  var API = 'https://railroadradar-proxy.railroadradar.workers.dev';

  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function norm(s) { return clean(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, ''); }

  // Same cleanup the map applies to station dot / station popup names (rrCleanStationName in app-main.js).
  function cleanStationName(agency, name) {
    var n = clean(name);
    if (agency === 'marc') n = n.replace(/\s+marc$/i, '').replace(/\s+(WV|MD)$/, '');
    if (agency === 'amtrak') {
      n = n.replace(/\s+amtrak station$/i, '');
      if (/ (Union|Penn|South|North)$/.test(n)) n += ' Station';
    }
    n = n.replace(/\b[A-Z]{3,}\b/g, function (w) {
      return /^(BWI|MARC|RTC|NJT|LIRR|MBTA)$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase();
    });
    return n || clean(name);
  }

  // NJ Transit popup line names, keyed by the feed's line code (NJT_LINES in app-main.js).
  var NJT_LINES = {
    AC: 'Atlantic City Line', BC: 'Bergen County Line', SL: 'BetMGM Meadowlands', GS: 'Gladstone Branch',
    ME: 'Morris & Essex Line', ML: 'Main Line', MC: 'Montclair-Boonton Line', NC: 'North Jersey Coast Line',
    NE: 'Northeast Corridor Line', PV: 'Pascack Valley Line', PR: 'Princeton Branch', RV: 'Raritan Valley Line'
  };

  function getJson(path) {
    return fetch(API + path, { credentials: 'omit' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function pool(items, limit, fn) {
    var i = 0, out = [];
    function next() {
      if (i >= items.length) return Promise.resolve();
      var idx = i++;
      return Promise.resolve().then(function () { return fn(items[idx]); }).then(function (v) { out[idx] = v; }, function () { out[idx] = null; }).then(next);
    }
    var workers = [];
    for (var w = 0; w < Math.min(limit, items.length); w++) workers.push(next());
    return Promise.all(workers).then(function () { return out; });
  }

  function loadFeeds() {
    var feeds = { ok: {} };
    var jobs = [
      getJson('/api/amtrak/trains').then(function (j) { feeds.amtrak = j; feeds.ok.amtrak = true; }, function () {}),
      getJson('/api/mbta/routes?filter[type]=2').then(function (j) { feeds.mbtaRoutes = j; feeds.ok.mbtaRoutes = true; }, function () {}),
      getJson('/api/mbta/stops?filter[route_type]=2&include=route').then(function (j) { feeds.mbtaStops = j; feeds.ok.mbtaStops = true; }, function () {}),
      getJson('/api/njt/vehicles').then(function (list) {
        feeds.ok.njt = true;
        list = Array.isArray(list) ? list : [];
        feeds.njtVehicles = list;
        var ids = [], seen = {};
        list.forEach(function (v) { var id = clean(v && (v.ID || v.id)); if (id && !seen[id]) { seen[id] = 1; ids.push(id); } });
        return pool(ids, 8, function (id) { return getJson('/api/njt/stops?train=' + encodeURIComponent(id)); }).then(function (lists) {
          feeds.njtStops = lists.filter(Boolean);
        });
      }, function () {})
    ];
    return Promise.all(jobs).then(function () { return feeds; });
  }

  function keysOf(row) { return Array.isArray(row.ks) && row.ks.length ? row.ks : [row.k]; }
  function idOf(key) { return String(key).split(':').slice(2).join(':'); }

  function addAlt(row, name) {
    name = clean(name);
    if (!name || name === row.n) return;
    row.alts = row.alts || [];
    if (row.alts.indexOf(name) === -1) row.alts.push(name);
  }

  function merge(rows, feeds) {
    rows = rows.map(function (r) { var c = Object.assign({}, r); c.ks = keysOf(r).slice(); if (r.alts) c.alts = r.alts.slice(); return c; });
    var live = 0, added = 0;

    function index(rr, type) {
      var byId = {}, byName = {};
      rows.forEach(function (row) {
        if (row.r !== rr || row.t !== type || row._drop) return;
        keysOf(row).forEach(function (k) { byId[idOf(k)] = row; });
        var nk = norm(row.n);
        (byName[nk] = byName[nk] || []).push(row);
      });
      return { byId: byId, byName: byName };
    }
    function addRow(rr, type, id, name) {
      var key = type + ':' + rr + ':' + id;
      var row = { k: key, r: rr, t: type, n: name, ks: [key], live: true };
      rows.push(row); added++; live++;
      return row;
    }

    // ---------- Amtrak feed: Amtrak, VIA Rail and Brightline ----------
    if (feeds.ok.amtrak && feeds.amtrak) {
      var trains = [];
      Object.keys(feeds.amtrak).forEach(function (k) { var v = feeds.amtrak[k]; if (Array.isArray(v)) trains = trains.concat(v); else if (v && typeof v === 'object') trains.push(v); });
      var svc = {}, stn = {};
      trains.forEach(function (t) {
        if (!t) return;
        var prov = String(t.provider || '').toLowerCase();
        var rr = prov === 'via' ? 'via' : (prov === 'brightline' ? 'brightline' : 'amtrak');
        var rn = clean(t.routeName);
        if (rn) (svc[rr] = svc[rr] || {})[rn] = 1;
        (t.stations || []).forEach(function (s) {
          if (!s || s.bus || !s.code) return;
          var nm = clean(s.name);
          if (!nm) return;
          var m = stn[rr] = stn[rr] || {};
          (m[s.code] = m[s.code] || []).indexOf(nm) === -1 && m[s.code].push(nm);
        });
      });

      ['amtrak', 'via', 'brightline'].forEach(function (rr) {
        if (!svc[rr]) return;
        var ix = index(rr, 'service');
        var matched = {};
        Object.keys(svc[rr]).forEach(function (name) {
          var row = (ix.byName[norm(name)] || [])[0];
          if (!row) {
            // Site lists sometimes add "Service" or "Amtrak" ("Hiawatha Service" vs popup "Hiawatha").
            row = rows.filter(function (x) {
              if (x.r !== rr || x.t !== 'service' || x._drop || x._live) return false;
              var a = norm(x.n), b = norm(name);
              return a === b + 'service' || a === 'amtrak' + b || a === b + 'service' + '' || ('amtrak' + b + 'service') === a;
            })[0];
          }
          if (row) {
            row.n = name; row.live = true; row._live = true; matched[row.k] = 1; live++;
          } else {
            addRow(rr, 'service', 'name:' + name, name);
          }
        });
        // VIA line pages use corridor names ("Montréal - Toronto"); VIA popups show the feed route name ("Corridor").
        if (rr === 'via') rows.forEach(function (x) { if (x.r === 'via' && x.t === 'service' && !x.live) x._drop = true; });
      });

      ['amtrak', 'via', 'brightline'].forEach(function (rr) {
        if (!stn[rr]) return;
        var ix = index('amtrak', 'station');
        Object.keys(stn[rr]).forEach(function (code) {
          var names = stn[rr][code];
          var feedName = names[0];
          var row = rr === 'amtrak' || ix.byId[code] ? ix.byId[code] : null;
          if (!row && rr !== 'amtrak') row = index(rr, 'station').byId[code];
          if (row) {
            // Station popup title comes from the station directory (cleaned); the train popup stop list shows the feed name.
            var popupTitle = row.r === 'amtrak' ? cleanStationName('amtrak', row.n) : clean(row.d || row.n);
            var oldD = row.d;
            row.n = feedName;
            names.slice(1).forEach(function (n) { addAlt(row, n); });
            if (row.r === 'amtrak') {
              if (popupTitle !== feedName) row.d = popupTitle; else delete row.d;
              if (oldD && oldD !== popupTitle) addAlt(row, oldD);
            }
            row.live = true; live++;
          } else {
            var nr = addRow(rr === 'amtrak' ? 'amtrak' : rr, 'station', code, feedName);
            names.slice(1).forEach(function (n) { addAlt(nr, n); });
          }
        });
      });
    }

    // ---------- MBTA ----------
    if (feeds.ok.mbtaRoutes && feeds.mbtaRoutes && Array.isArray(feeds.mbtaRoutes.data)) {
      var rix = index('mbta', 'service');
      feeds.mbtaRoutes.data.forEach(function (r) {
        var name = clean(r && r.attributes && r.attributes.long_name);
        if (!name) return;
        var row = rix.byId[r.id];
        if (row) { if (row.n !== name) { if (row.d === row.n) delete row.d; row.n = name; } row.live = true; live++; }
        else addRow('mbta', 'service', r.id, name);
      });
    }
    if (feeds.ok.mbtaStops && feeds.mbtaStops && Array.isArray(feeds.mbtaStops.data)) {
      var six = index('mbta', 'station');
      var done = {};
      feeds.mbtaStops.data.forEach(function (s) {
        var name = clean(s && s.attributes && s.attributes.name);
        if (!name || done[norm(name)]) return;
        done[norm(name)] = 1;
        var row = (six.byName[norm(name)] || [])[0] || six.byId[s.id];
        if (row) { row.live = true; live++; }
        else addRow('mbta', 'station', s.id, name);
      });
    }

    // ---------- NJ Transit ----------
    if (feeds.ok.njt) {
      var lines = {};
      (feeds.njtVehicles || []).forEach(function (v) {
        var raw = clean(v && (v.LINECODE || v.lineCode || v.TRAIN_LINE || v.line || v.LINE));
        if (!raw) return;
        var code = raw.toUpperCase(), name = NJT_LINES[code];
        if (!name) {
          Object.keys(NJT_LINES).forEach(function (k) { if (raw.toLowerCase() === NJT_LINES[k].toLowerCase()) { code = k; name = NJT_LINES[k]; } });
        }
        if (!name) { name = raw; code = 'name:' + raw; }
        lines[code] = name;
      });
      // Every NJT line name the popup can show, from the map's line table.
      Object.keys(NJT_LINES).forEach(function (k) { lines[k] = NJT_LINES[k]; });
      var njSvc = index('njt', 'service');
      var njNames = {};
      Object.keys(lines).forEach(function (code) { njNames[norm(lines[code])] = code; });
      // Catalog NJT services use GTFS names ("Northeast Corridor", "Main/Bergen County Line"). Keep a row only when
      // its name is a popup line name; otherwise the popup line names are added below.
      rows.forEach(function (x) {
        if (x.r !== 'njt' || x.t !== 'service') return;
        if (njNames[norm(x.n)]) { x.live = true; x._live = true; live++; }
        else x._drop = true;
      });
      Object.keys(lines).forEach(function (code) {
        var name = lines[code];
        var has = rows.some(function (x) { return x.r === 'njt' && x.t === 'service' && !x._drop && norm(x.n) === norm(name); });
        if (!has) addRow('njt', 'service', code.indexOf('name:') === 0 ? code : 'line:' + code, name);
      });

      var stops = {};
      (feeds.njtStops || []).forEach(function (d) {
        ((d && d.STOPS) || []).forEach(function (s) {
          var code = clean(s && s.STATION_2CHAR), name = clean(s && (s.STATIONNAME || s.stationName || s.name));
          if (code && name) stops[code] = name;
        });
      });
      if (Object.keys(stops).length) {
        var cat = rows.filter(function (x) { return x.r === 'njt' && x.t === 'station' && !x._drop; });
        var used = {};
        var pending = [];
        Object.keys(stops).forEach(function (code) {
          var name = stops[code];
          var row = cat.filter(function (x) { return !used[x.k] && norm(x.n) === norm(name); })[0];
          if (row) { used[row.k] = 1; row._code = code; row.n = name; row.live = true; live++; }
          else pending.push(code);
        });
        pending.forEach(function (code) {
          var name = stops[code], nn = norm(name);
          var best = null, bestLen = 0;
          cat.forEach(function (x) {
            if (used[x.k]) return;
            var cn = norm(x.n);
            if (cn.length < 4) return;
            if (nn.indexOf(cn) === 0 || cn.indexOf(nn) === 0) { if (cn.length > bestLen) { best = x; bestLen = cn.length; } }
          });
          if (best) {
            used[best.k] = 1;
            best.n = name; best.live = true; live++;
            delete best.d;
          } else {
            addRow('njt', 'station', 'code:' + code, name);
          }
        });
        // Catalog NJT names that no popup shows (board/trip list spellings) stay out once the feed answered.
        cat.forEach(function (x) { if (!used[x.k] && !/meadowlands/i.test(x.n)) x._drop = true; });
      }
    }

    rows = rows.filter(function (x) { return !x._drop; });
    rows.forEach(function (x) { delete x._drop; delete x._live; delete x._code; if (x.d === x.n) delete x.d; });
    return { rows: rows, live: live, added: added };
  }

  root.rrPopupNames = {
    load: loadFeeds,
    merge: function (rows) {
      return loadFeeds().then(function (feeds) {
        var res = merge(rows, feeds);
        res.feeds = Object.keys(feeds.ok);
        return res;
      });
    },
    mergeWith: merge,
    cleanStationName: cleanStationName
  };
})(typeof window !== 'undefined' ? window : globalThis);
