/* MBTA commuter-rail locomotive roster and icon choice.
   The table lives in assets/data/mbta-locomotives.json. Icon files are only
   the PNGs already in /assets — this file never invents artwork.
   A number's special-paint PNG wins, then the icon for its type family, then
   the caller keeps today's default. Firestore specialUnits still override this
   in app-main.js / admin.html. */
(function (root) {
  var ROSTER_URL = '/assets/data/mbta-locomotives.json?v=8e3c05f9bf';
  // Number-specific paint that already has a file. MassDOT blue shares one PNG.
  var NUMBER_ICONS = {
    '1030': '/assets/mbta-1030.png',
    '1036': '/assets/mbta-1036.png',
    '1071': '/assets/mbta-1071.png',
    '1072': '/assets/mbta-1072.png',
    '1125': '/assets/mbta-massdot.png',
    '1129': '/assets/mbta-1129.png',
    '1130': '/assets/mbta-1130.png',
    '1136': '/assets/mbta-massdot.png',
    '1137': '/assets/mbta-massdot.png',
    '1776': '/assets/mbta-1776.png'
  };
  var byKey = Object.create(null);
  var list = [];
  var equipIndex = Object.create(null);
  var rosterRemoved = Object.create(null);

  function canonEquipId(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    if (/^\d+$/.test(s)) return String(parseInt(s, 10));
    return s;
  }

  function equipAgency(name) {
    var a = String(name || '').trim().toLowerCase();
    if (!a) return '';
    if (a === 'metro-north' || a === 'metronorth' || a.indexOf('metro-north') === 0) return 'mnr';
    if (a === 'long island' || a === 'long-island' || a.indexOf('long island') === 0) return 'lirr';
    if (a === 'nj transit' || a === 'njtransit' || a === 'nj-transit') return 'njt';
    if (a.indexOf('marc') === 0) return 'marc';
    if (a === 'ct rail' || a === 'ctrail') return 'ctrail';
    if (a.indexOf('via') === 0) return 'via';
    if (a === 'mbta' || a.indexOf('mbta') === 0) return 'mbta';
    if (a === 'amtrak') return 'amtrak';
    return a.replace(/[^a-z]/g, '').slice(0, 16);
  }

  // Old roster records and saved reports can still point at the previous P42 picture.
  // Show the new P42 icon for those, without changing anything stored.
  function rrLegacyP42Icon(url) {
    if (typeof url !== 'string' || url.indexOf('amtrak-p42-front.jpg') === -1) return url;
    return /^(?:(?:https?:)?\/\/(?:www\.)?railroadradar\.com)?\/?assets\/amtrak-p42-front\.jpg(?:[?#].*)?$/i.test(url.trim())
      ? '/assets/amtrak-p42.svg' : url;
  }
  // Special and heritage P42 units keep their current icons, so the old-path rule skips them.
  var RR_SPECIAL_P42_IDS = { '42': 1, '46': 1, '100': 1, '108': 1, '130': 1, '145': 1, '164': 1, '174': 1, '203': 1 };
  function rrLegacyP42IconForUnit(agency, number, url) {
    try {
      if (equipAgency(agency) !== 'amtrak') return rrLegacyP42Icon(url);
      if (typeof root.rrAmtrakSpecialP42 === 'function') return root.rrAmtrakSpecialP42(number) ? url : rrLegacyP42Icon(url);
      // Pages without the Amtrak roster list (admin) use the special P42 numbers from assets/data/amtrak-locomotives.json.
      if (RR_SPECIAL_P42_IDS[String(parseInt(String(number || '').trim(), 10))]) return url;
    } catch (_) {}
    return rrLegacyP42Icon(url);
  }
  function rememberEquip(agency, number, extra) {
    agency = equipAgency(agency);
    var id = canonEquipId(number);
    if (!agency || !id) return;
    if (rosterRemoved[agency + '|' + id] && !(extra && extra._override)) return;
    var prev = equipIndex[agency + '|' + id] || {};
    extra = extra || {};
    function pick(next, old) {
      next = String(next == null ? '' : next).trim();
      return next || old || '';
    }
    equipIndex[agency + '|' + id] = {
      agency: agency,
      id: id,
      number: pick(number, prev.number) || id,
      type: pick(extra.type || extra.locoType, prev.type),
      paint: pick(extra.paint, prev.paint),
      name: pick(extra.name || extra.paint, prev.name),
      iconUrl: rrLegacyP42IconForUnit(agency, number, pick(extra.iconUrl, prev.iconUrl)),
      reportingSuspended: extra.reportingSuspended != null ? extra.reportingSuspended === true : !!prev.reportingSuspended
    };
  }

  function typeIcon(type) {
    var t = String(type || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (t.indexOf('F40PH') === 0) return '/assets/f40ph.png';
    if (t.indexOf('GP40') === 0) return '/assets/gp40mc.png';
    if (t.indexOf('HSP46') === 0) return '/assets/hsp46.png';
    return '';
  }

  function keysFor(raw) {
    var s = String(raw == null ? '' : raw).trim().toUpperCase();
    if (!s) return [];
    s = s.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    var keys = [];
    function add(k) {
      if (k && keys.indexOf(k) === -1) keys.push(k);
    }
    add(s);
    var compact = s.replace(/\s+/g, '');
    add(compact);
    if (/^\d+$/.test(compact)) {
      var n = String(parseInt(compact, 10));
      add(n);
      if (n.length < 3) add(('000' + n).slice(-3));
    }
    var mark = /^([A-Z]{2,6})(\d+)$/.exec(compact);
    if (mark) {
      add(mark[1] + ' ' + mark[2]);
      add(mark[1] + mark[2]);
    }
    return keys;
  }

  function indexRoster(locomotives) {
    byKey = Object.create(null);
    list = [];
    (locomotives || []).forEach(function (row) {
      if (!row || row.number == null) return;
      var entry = {
        number: String(row.number).trim(),
        paint: String(row.paint || '').trim(),
        type: String(row.type || '').trim(),
        iconUrl: rrLegacyP42Icon(String(row.iconUrl || '').trim())
      };
      if (!entry.number) return;
      list.push(entry);
      rememberEquip('mbta', entry.number, entry);
      keysFor(entry.number).forEach(function (k) {
        if (!byKey[k]) byKey[k] = entry;
      });
    });
  }

  function byNumber(raw) {
    var keys = keysFor(raw);
    for (var i = 0; i < keys.length; i++) {
      if (byKey[keys[i]]) return byKey[keys[i]];
    }
    return null;
  }

  // Paint file for this number, otherwise the type-family file, otherwise ''.
  function iconFor(raw) {
    var row = byNumber(raw);
    if (!row) return '';
    if (row.iconUrl) return row.iconUrl;
    if (NUMBER_ICONS[row.number]) return NUMBER_ICONS[row.number];
    return typeIcon(row.type) || '';
  }

  function paintIconFor(raw) {
    var row = byNumber(raw);
    if (!row || !NUMBER_ICONS[row.number]) return '';
    return NUMBER_ICONS[row.number];
  }

  // Prefix matches first, then any number that contains the query (RSTX / PNLX included).
  function search(query, limit) {
    var q = String(query || '').trim().toUpperCase().replace(/[\s_-]+/g, '');
    if (!q || !list.length) return [];
    var cap = limit > 0 ? limit : 12;
    var scored = [];
    list.forEach(function (row) {
      var equipment = equipIndex['mbta|' + canonEquipId(row.number)];
      if (rosterRemoved['mbta|' + canonEquipId(row.number)] || (equipment && equipment.reportingSuspended)) return;
      var n = String(row.number).toUpperCase().replace(/[\s_-]+/g, '');
      var bare = /^\d+$/.test(n) ? String(parseInt(n, 10)) : '';
      var idx = n.indexOf(q);
      var bareIdx = bare ? bare.indexOf(q) : -1;
      if (idx === -1 && bareIdx === -1) return;
      var rank = 2;
      if (n === q || bare === q) rank = 0;
      else if (idx === 0 || bareIdx === 0) rank = 1;
      scored.push({ row: row, rank: rank });
    });
    scored.sort(function (a, b) {
      if (a.rank !== b.rank) return a.rank - b.rank;
      return a.row.number < b.row.number ? -1 : a.row.number > b.row.number ? 1 : 0;
    });
    return scored.slice(0, cap).map(function (s) { return s.row; });
  }

  root.rrLegacyP42IconForUnit = rrLegacyP42IconForUnit;
  root.rrRosterRemoved = function (agency, raw) {
    return !!rosterRemoved[equipAgency(agency) + '|' + canonEquipId(raw)];
  };
  root.rrEquipmentLocoLookup = function (agency, raw) {
    var a = equipAgency(agency);
    var id = canonEquipId(raw);
    if (a && id && equipIndex[a + '|' + id]) return equipIndex[a + '|' + id];
    if (a === 'mbta') {
      var row = byNumber(raw);
      if (!row) return null;
      return {
        agency: 'mbta',
        id: canonEquipId(row.number),
        number: row.number,
        type: row.type || '',
        paint: row.paint || '',
        name: row.paint || '',
        iconUrl: row.iconUrl || '',
        reportingSuspended: false
      };
    }
    return null;
  };
  root.rrMbtaLocoByNumber = byNumber;
  root.rrMbtaLocoIconFor = iconFor;
  root.rrMbtaLocoPaintIconFor = paintIconFor;
  root.rrMbtaLocoTypeIcon = typeIcon;
  root.rrMbtaLocoSearch = search;
  root.rrMbtaLocoRosterList = function () { return list.slice(); };
  root.rrMbtaLocoIndexRoster = indexRoster;
  root.rrMbtaLocoRosterIsReady = false;

  function applyFirestoreRoster() {
    if (!root.firebase) return Promise.resolve(list);
    try {
      if ((!root.firebase.apps || !root.firebase.apps.length) && String(root.location && root.location.pathname || '').indexOf('admin.html') !== -1) return Promise.resolve(list);
      if (!root.firebase.apps || !root.firebase.apps.length) {
        root.firebase.initializeApp({
          apiKey: "AIzaSyBCXgIwkKHBrNfs4-0T0L9LQNb6GP-37Qs",
          authDomain: "railroadradar-accounts.firebaseapp.com",
          projectId: "railroadradar-accounts",
          storageBucket: "railroadradar-accounts.firebasestorage.app",
          messagingSenderId: "896370923309",
          appId: "1:896370923309:web:594b0a20d3b1c6822e65a4"
        });
      }
      var firestore = root.firebase.firestore();
      // Read each source independently. The unified equipment roster is
      // authoritative; legacy collections are compatibility fallbacks only.
      function readCollection(name) {
        var run = function () { return firestore.collection(name).get(); };
        var read = (root.rrFsCache && root.rrFsCache.query)
          ? root.rrFsCache.query(name, root.rrFsCache.ROSTER_TTL, run)
          : run();
        return read.then(function (snap) {
          return snap;
        }).catch(function (err) {
          console.warn('[mbta locomotives] ' + name + ' fallback read unavailable', err);
          return null;
        });
      }
      function applyRosterOverride(d) {
        d = d || {};
        var agency = equipAgency(d.agency || d.railroad || '');
        var number = String(d.unitId || d.id || d.number || '').trim();
        var id = canonEquipId(number);
        if (!agency || !id) return;
        var key = agency + '|' + id;
        if (d.action === 'remove' || d.active === false) {
          rosterRemoved[key] = true;
          delete equipIndex[key];
          return;
        }
        delete rosterRemoved[key];
        rememberEquip(agency, number, {
          type: d.type || d.locoType,
          paint: d.paint,
          name: d.name || d.paint,
          iconUrl: d.iconUrl,
          notes: d.notes,
          reportingSuspended: d.reportingSuspended,
          _override: true
        });
      }
      var rosterPromise = (root.rrFsCache && root.rrFsCache.getPublicRoster)
        ? root.rrFsCache.getPublicRoster().then(function (bundle) {
            if (bundle && Array.isArray(bundle.equipmentRoster)) {
              return [
                root.rrFsCache.snapFromRows(bundle.locomotiveRoster || []),
                root.rrFsCache.snapFromRows(bundle.specialUnits || []),
                root.rrFsCache.snapFromRows(bundle.equipmentRoster || []),
                root.rrFsCache.snapFromRows(bundle.rosterOverrides || [])
              ];
            }
            return Promise.all([
              readCollection('locomotiveRoster'),
              readCollection('specialUnits'),
              readCollection('equipmentRoster'),
              readCollection('rosterOverrides')
            ]);
          })
        : Promise.all([
            readCollection('locomotiveRoster'),
            readCollection('specialUnits'),
            readCollection('equipmentRoster'),
            readCollection('rosterOverrides')
          ]);
      return rosterPromise.then(function (snaps) {
        var merged = Object.create(null);
        list.forEach(function (row) { merged[String(row.number).toUpperCase()] = row; });
        // Legacy master roster: fill only data not yet present in the built-in list.
        if (snaps[0]) snaps[0].forEach(function (doc) {
          var d = doc.data() || {};
          var number = String(d.number || '').trim();
          if (!number) return;
          var key = number.toUpperCase(), prior = merged[key] || {};
          if (d.active === false) { delete merged[key]; return; }
          merged[key] = Object.assign({}, prior, {
            number: number,
            type: String(prior.type || d.type || ''),
            paint: String(prior.paint || d.paint || '')
          });
        });
        // Legacy icon overrides apply only when no unified equipment record exists.
        var unifiedKeys = Object.create(null);
        if (snaps[2]) snaps[2].forEach(function (doc) {
          var d = doc.data() || {};
          var equipNumber = String(d.id || '').trim();
          var equipKind = String(d.type || '').trim().toLowerCase();
          var equipAgencyName = d.railroad || d.agency || '';
          var normalizedEquipAgency = equipAgency(equipAgencyName);
          var normalizedEquipId = canonEquipId(equipNumber);
          var equipKey = normalizedEquipAgency && normalizedEquipId ? normalizedEquipAgency + '|' + normalizedEquipId : '';
          if (equipKind === 'trainset' && root.rrAmtrakTrainsets && typeof root.rrAmtrakTrainsets.applyRosterOverride === 'function') {
            root.rrAmtrakTrainsets.applyRosterOverride(d);
          }
          if (equipNumber && (!equipKind || equipKind === 'locomotive' || equipKind === 'trainset')) {
            if (d.active === false) {
              if (equipKey) { rosterRemoved[equipKey] = true; delete equipIndex[equipKey]; }
            } else {
              if (equipKey) delete rosterRemoved[equipKey];
              rememberEquip(equipAgencyName, equipNumber, d);
            }
          }
          if (String(d.railroad || '').trim().toUpperCase() !== 'MBTA' ||
              equipKind !== 'locomotive') return;
          var number = String(d.id || '').trim();
          if (!number) return;
          var key = number.toUpperCase();
          unifiedKeys[key] = true;
          if (d.active === false) { delete merged[key]; return; }
          merged[key] = Object.assign({}, merged[key] || {}, {
            number: number,
            type: String(d.locoType || d.equipmentSubtype || (merged[key] && merged[key].type) || ''),
            paint: String(d.paint || (merged[key] && merged[key].paint) || ''),
            iconUrl: rrLegacyP42Icon(String(d.iconUrl || (merged[key] && merged[key].iconUrl) || ''))
          });
        });
        if (snaps[1]) snaps[1].forEach(function (doc) {
          var d = doc.data() || {};
          var specialNumber = String(d.id || '').trim();
          if (specialNumber) rememberEquip(d.agency || '', specialNumber, { type: d.locoType, paint: d.name, name: d.name, iconUrl: d.iconUrl });
          if (String(d.agency || '').trim().toLowerCase() !== 'mbta') return;
          var number = String(d.id || '').trim();
          if (!number) return;
          var key = number.toUpperCase();
          if (unifiedKeys[key] && merged[key] && merged[key].iconUrl) return;
          var prior = merged[key] || {};
          merged[key] = Object.assign({}, prior, {
            number: number,
            type: String(prior.type || d.locoType || ''),
            paint: String(prior.paint || d.name || ''),
            iconUrl: rrLegacyP42Icon(String(prior.iconUrl || d.iconUrl || ''))
          });
        });
        indexRoster(Object.keys(merged).map(function (key) { return merged[key]; }));
        if (snaps[3]) snaps[3].forEach(function (doc) { applyRosterOverride(doc.data() || {}); });
        return list;
      }).catch(function (err) {
        console.warn('[mbta locomotives] Firestore roster overlay unavailable; using built-in roster', err);
        return list;
      });
    } catch (err) {
      console.warn('[mbta locomotives] Firestore roster overlay unavailable; using built-in roster', err);
      return Promise.resolve(list);
    }
  }
  root.rrReloadMbtaLocoRoster = function () {
    return applyFirestoreRoster().then(function () { finish(); return list; });
  };

  function finish() {
    root.rrMbtaLocoRosterIsReady = true;
    if (typeof root.rrMbtaLocoRosterLoaded === 'function') {
      try { root.rrMbtaLocoRosterLoaded(); } catch (_) {}
    }
  }

  if (typeof fetch === 'function') {
    root.rrMbtaLocoRosterReady = fetch(ROSTER_URL, { credentials: 'same-origin' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        indexRoster(data && data.locomotives);
        return applyFirestoreRoster().then(function () { finish(); return list; });
      })
      .catch(function (err) {
        console.warn('[mbta locomotives] roster failed', err);
        finish();
        return list;
      });
  } else {
    root.rrMbtaLocoRosterReady = Promise.resolve(list);
  }
})(typeof window !== 'undefined' ? window : globalThis);
