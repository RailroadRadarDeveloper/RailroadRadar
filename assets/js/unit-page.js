/* Locomotive roster pages.
   Shareable URL: /reports/unit/<agency>/<id>
   GitHub Pages has no dynamic paths, so 404.html sends that address to
   /roster/?agency=&unit= and this page puts the pretty URL back.
   A unit with only a name and no locomotiveId is skipped: there is no stable id to key.
   Reports are not queried by the locomotives[] array (that would need a new field).
   MBTA uses the roster page's existing agency read. Other railroads use bounded
   equality reads on locomotiveId and locomotiveId2, plus the newest 200 reports,
   then this file keeps the ones that list the unit. */
(function (root) {
  'use strict';
  // Old roster records and saved reports can still point at the previous P42 picture.
  // Show the new P42 icon for those, without changing anything stored.
  function rrLegacyP42Icon(url) {
    if (typeof url !== 'string' || url.indexOf('amtrak-p42-front.jpg') === -1) return url;
    return /^(?:(?:https?:)?\/\/(?:www\.)?railroadradar\.com)?\/?assets\/amtrak-p42-front\.jpg(?:[?#].*)?$/i.test(url.trim())
      ? '/assets/amtrak-p42.svg' : url;
  }

  var AGENCY_NAMES = {
    mbta: 'MBTA', amtrak: 'Amtrak', mnr: 'Metro-North', lirr: 'LIRR',
    njt: 'NJ Transit', ctrail: 'CTrail', marc: 'MARC', via: 'VIA Rail'
  };
  var LINES = {
    'CR-Fairmount': 'Fairmount Line', 'CR-Fitchburg': 'Fitchburg Line', 'CR-Worcester': 'Framingham/Worcester Line',
    'CR-Franklin': 'Franklin/Foxboro Line', 'CR-Foxboro': 'Foxboro Line', 'CR-Greenbush': 'Greenbush Line',
    'CR-Haverhill': 'Haverhill Line', 'CR-Kingston': 'Kingston Line', 'CR-Lowell': 'Lowell Line',
    'CR-Middleborough': 'Middleborough/Lakeville Line', 'CR-NewBedford': 'Fall River/New Bedford Line',
    'CR-Needham': 'Needham Line', 'CR-Newburyport': 'Newburyport/Rockport Line',
    'CR-Providence': 'Providence/Stoughton Line', 'CapeFlyer': 'CapeFlyer'
  };

  function agencyOf(name) {
    var a = String(name || '').trim().toLowerCase();
    if (a === 'metro-north' || a === 'metronorth' || a === 'metro_north') return 'mnr';
    if (a === 'long island' || a === 'long-island') return 'lirr';
    if (a === 'nj transit' || a === 'njtransit' || a === 'nj-transit' || a === 'njt rail') return 'njt';
    if (a === 'marc train' || a === 'marc trains' || a === 'maryland transit' || a === 'mta maryland') return 'marc';
    return a;
  }

  function splitIds(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return [];
    if (/[,+]/.test(s)) return s.split(/\s*[,+]\s*/).map(function (p) { return p.trim(); }).filter(Boolean);
    return [s];
  }

  function canonId(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s || /[\/\\?#]/.test(s) || s.length > 64) return '';
    if (/^\d+$/.test(s)) {
      var n = String(parseInt(s, 10));
      return n === 'NaN' ? '' : n;
    }
    return s;
  }

  function sameId(a, b) {
    a = String(a || '').trim();
    b = String(b || '').trim();
    if (!a || !b) return false;
    if (a === b) return true;
    if (/^\d+$/.test(a) && /^\d+$/.test(b)) return String(parseInt(a, 10)) === String(parseInt(b, 10));
    return false;
  }

  function agencyOk(agency) {
    return /^[a-z]{2,16}$/.test(agencyOf(agency));
  }

  function unitHref(agency, id) {
    var a = agencyOf(agency);
    var c = canonId(id);
    if (!agencyOk(a) || !c) return '';
    return '/reports/unit/' + encodeURIComponent(a) + '/' + encodeURIComponent(c);
  }

  function agencyName(agency) {
    var a = agencyOf(agency);
    return AGENCY_NAMES[a] || a.toUpperCase();
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function reportUnits(rep) {
    var out = [];
    function add(id, extra) {
      extra = extra || {};
      var parts = splitIds(id);
      parts.forEach(function (one) {
        var c = canonId(one);
        if (!c || out.some(function (u) { return sameId(u.id, c); })) return;
        // A comma-separated id shares one locoType. Only the single-id case keeps it,
        // so a cab number in that list is not treated as a locomotive.
        var piece = parts.length === 1 ? extra : {};
        var name = String(piece.unitName || '').trim();
        if (/[,+]/.test(name)) name = '';
        out.push({
          id: c,
          raw: one,
          locoType: String(piece.locoType || '').trim(),
          unitName: name,
          specialOverride: !!piece.specialOverride
        });
      });
    }
    if (rep && Array.isArray(rep.locomotives)) {
      rep.locomotives.forEach(function (L) {
        if (L) add(L.locomotiveId || L.id, L);
      });
    }
    if (rep) {
      add(rep.locomotiveId, { locoType: rep.locoType, unitName: rep.unitName, specialOverride: rep.specialOverride });
      add(rep.locomotiveId2, { locoType: rep.locoType2, unitName: rep.unitName2 });
      // The cab car is usually the MBTA vehicle id, not a second locomotive.
      add(rep.vehicleId, {});
    }
    return out;
  }

  function reportMs(rep) {
    var t = rep && (rep.createdAt || rep.updatedAt);
    if (t == null) return 0;
    if (typeof t === 'number') return t < 1e12 ? t * 1000 : t;
    if (typeof t.toMillis === 'function') return t.toMillis();
    if (typeof t.toDate === 'function') {
      try { return t.toDate().getTime(); } catch (_) {}
    }
    if (typeof t.seconds === 'number') return t.seconds * 1000;
    var n = Date.parse(t);
    return isNaN(n) ? 0 : n;
  }

  function reporterName(rep) {
    var mode = String(rep && rep.reportedByDisplayMode || '');
    var label = String(rep && rep.reportedByLabel || '').trim();
    if (!rep || mode === 'anonymous' || /^anonymous$/i.test(label) || !label) return 'Anonymous';
    return label;
  }

  function lineLabel(route) {
    var r = String(route || '').trim();
    if (!r) return '';
    return LINES[r] || r.replace(/^CR-/, '') + (r ? ' Line' : '');
  }

  function easternDay(ms) {
    if (!ms) return '';
    try {
      var parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'
      }).formatToParts(new Date(ms));
      var values = {};
      parts.forEach(function (p) { values[p.type] = p.value; });
      return values.year + '-' + values.month + '-' + values.day;
    } catch (_) { return ''; }
  }

  function fmtTripTime(ms) {
    if (!ms) return '';
    try { return new Date(ms).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }); }
    catch (_) { return ''; }
  }

  function rosterTrip(trips, vehicleId, train, when, serviceDate) {
    var out = { line: '', dest: '', train: '', tripId: '', firstSeen: 0, lastSeen: 0 };
    if (!trips || !trips.vehicles || !vehicleId) return out;
    var v = trips.vehicles[vehicleId] || trips.vehicles[canonId(vehicleId)] || null;
    if (!v) {
      var vehicleKey = Object.keys(trips.vehicles).find(function (key) { return sameId(key, vehicleId); });
      if (vehicleKey) v = trips.vehicles[vehicleKey];
    }
    if (!v) return out;
    var day = /^\d{4}-\d{2}-\d{2}$/.test(String(serviceDate || '').trim())
      ? String(serviceDate).trim()
      : easternDay(when);
    var want = String(train || '').replace(/^0+/, '');
    var candidates = [];
    Object.keys(v.days || {}).forEach(function (d) {
      if (day && d !== day) return;
      (v.days[d] || []).forEach(function (x) {
        if (want && String(x.train || '').replace(/^0+/, '') !== want) return;
        candidates.push(x);
      });
    });
    // Never attach a different day's service to a report when its service date is known.
    if (!candidates.length && day) return out;
    if (!candidates.length && want) {
      Object.keys(v.days || {}).forEach(function (d) {
        (v.days[d] || []).forEach(function (x) {
          if (String(x.train || '').replace(/^0+/, '') === want) candidates.push(x);
        });
      });
    }
    if (!candidates.length) return out;
    candidates.sort(function (a, b) {
      var at = Number(a.firstSeen || a.lastSeen || 0), bt = Number(b.firstSeen || b.lastSeen || 0);
      return Math.abs(at - (when || 0)) - Math.abs(bt - (when || 0));
    });
    var found = candidates[0];
    out.line = lineLabel(found.route);
    out.dest = String(found.headsign || '').trim();
    out.train = String(found.train || '').trim();
    out.tripId = String(found.tripId || '').trim();
    out.firstSeen = Number(found.firstSeen || 0);
    out.lastSeen = Number(found.lastSeen || 0);
    return out;
  }
  function lineFromTrips(trips, vehicleId, train) {
    return rosterTrip(trips, vehicleId, train).line;
  }

  function knownLoco(agency, id, unit) {
    if (unit && (unit.specialOverride || unit.locoType)) return true;
    if (agency === 'mbta' && typeof root.rrMbtaLocoByNumber === 'function' && root.rrMbtaLocoByNumber(id)) return true;
    if (agency === 'amtrak' && root.rrAmtrakTrainsets && typeof root.rrAmtrakTrainsets.byUnit === 'function' && root.rrAmtrakTrainsets.byUnit(id)) return true;
    if (agency === 'amtrak' && typeof root.rrAmtrakLocoByNumber === 'function' && root.rrAmtrakLocoByNumber(id)) return true;
    if (typeof root.rrEquipmentLocoLookup === 'function' && root.rrEquipmentLocoLookup(agency, id)) return true;
    return false;
  }

  function identity(agency, id) {
    if (typeof root.rrRosterRemoved === 'function' && root.rrRosterRemoved(agency, id)) {
      return { id: canonId(id), type: '', paint: '', icon: '', rostered: false, removed: true };
    }
    var equip = typeof root.rrEquipmentLocoLookup === 'function' ? root.rrEquipmentLocoLookup(agency, id) : null;
    var mbta = agency === 'mbta' && typeof root.rrMbtaLocoByNumber === 'function' ? root.rrMbtaLocoByNumber(id) : null;
    var tsMatch = agency === 'amtrak' && root.rrAmtrakTrainsets && typeof root.rrAmtrakTrainsets.byUnit === 'function'
      ? root.rrAmtrakTrainsets.byUnit(id) : null;
    var amtrak = agency === 'amtrak' && typeof root.rrAmtrakLocoByNumber === 'function' ? root.rrAmtrakLocoByNumber(id) : null;
    var row = equip || null;
    var type = (row && row.type) || (mbta && mbta.type) || (tsMatch && tsMatch.familyLabel) || (amtrak && amtrak.type) || '';
    var paint = (row && (row.name || row.paint)) || (mbta && mbta.paint) || (tsMatch ? ('Set ' + tsMatch.setNumber + ' · ' + tsMatch.endRole) : '') || (amtrak && amtrak.paint) || '';
    var icon = (row && row.iconUrl) || (tsMatch && tsMatch.iconUrl) || '';
    if (tsMatch && tsMatch.family === 'acela-legacy' && root.rrAmtrakTrainsets && typeof root.rrAmtrakTrainsets.legacyAcelaIcon === 'function') {
      icon = root.rrAmtrakTrainsets.legacyAcelaIcon(tsMatch.set, icon, id) || icon;
    }
    if (!icon && agency === 'mbta' && typeof root.rrMbtaLocoIconFor === 'function') icon = root.rrMbtaLocoIconFor(id) || '';
    if (!icon && agency === 'amtrak' && typeof root.rrAmtrakLocoIconFor === 'function') icon = root.rrAmtrakLocoIconFor(id) || '';
    if (!icon && agency === 'mbta' && typeof root.rrMbtaLocoTypeIcon === 'function') icon = root.rrMbtaLocoTypeIcon(type) || '';
    var rostered = !!(mbta || tsMatch || amtrak || (equip && (equip.type || equip.name || equip.paint || equip.iconUrl)));
    var caltransAlt = (tsMatch && tsMatch.ambiguousWithCaltrans && amtrak && !/acela|airo/i.test(String(amtrak.type || ''))) ? amtrak : null;
    return { id: canonId(id), type: type, paint: paint, icon: icon, rostered: rostered, trainsetMatch: tsMatch, caltransAlt: caltransAlt };
  }

  function idVariants(id) {
    var c = canonId(id);
    var out = [];
    function add(v) {
      v = String(v || '').trim();
      if (v && out.indexOf(v) === -1) out.push(v);
    }
    add(c);
    add(String(id || '').trim());
    if (/^\d+$/.test(c) && c.length < 3) add(('000' + c).slice(-3));
    if (/^\d+$/.test(c) && c.length < 4) add(('0000' + c).slice(-4));
    return out.slice(0, 3);
  }

  function rowsFromSnap(snap) {
    var rows = [];
    if (!snap || !snap.forEach) return rows;
    snap.forEach(function (doc) {
      var d = (doc.data && doc.data()) || {};
      d.id = doc.id;
      rows.push(d);
    });
    return rows;
  }

  function loadReports(agency, id) {
    if (!root.firebase || !root.firebase.apps || !root.firebase.apps.length) return Promise.resolve([]);
    var db = root.firebase.firestore();
    var col = db.collection('trainReports');
    var cache = root.rrFsCache;
    var ttl = cache && cache.PUBLIC_TTL ? cache.PUBLIC_TTL : 5 * 60 * 1000;
    function read(key, run) {
      if (cache && cache.query) return cache.query(key, ttl, run).then(rowsFromSnap, function () { return []; });
      return run().then(rowsFromSnap, function () { return []; });
    }
    var pubP = (cache && cache.getPublicReports) ? cache.getPublicReports() : Promise.resolve(null);
    return pubP.then(function (bundle) {
      if (bundle && Array.isArray(bundle.trainReports)) {
        return [rowsFromSnap(cache.snapFromRows(bundle.trainReports))];
      }
      var jobs = [];
      if (agency === 'mbta') {
        jobs.push(read('trainReports:mbta', function () { return col.where('agency', '==', 'mbta').get(); }));
      } else {
        idVariants(id).forEach(function (n) {
          jobs.push(read('trainReports:loco:' + n, function () { return col.where('locomotiveId', '==', n).limit(40).get(); }));
          jobs.push(read('trainReports:loco2:' + n, function () { return col.where('locomotiveId2', '==', n).limit(40).get(); }));
        });
        jobs.push(read('trainReports:recent200', function () { return col.orderBy('updatedAt', 'desc').limit(200).get(); }));
      }
      return Promise.all(jobs);
    }).then(function (groups) {
      var byId = {};
      groups.forEach(function (rows) {
        rows.forEach(function (rep) {
          if (!rep || !rep.id || byId[rep.id]) return;
          if (agencyOf(rep.agency) !== agency) return;
          if (!reportUnits(rep).some(function (u) { return sameId(u.id, id); })) return;
          byId[rep.id] = rep;
        });
      });
      return Object.keys(byId).map(function (k) { return byId[k]; })
        .sort(function (a, b) { return reportMs(b) - reportMs(a); })
        .slice(0, 200);
    });
  }

  // Same rule as the map: a cab pairing is a locomotive plus a car that is not one
  // (often the vehicle id). A report that lists this locomotive alone is a self-report.
  // Running Solo wins only when that self-report is newer than the latest pairing.
  function classifyReport(agency, id, rep) {
    var units = reportUnits(rep);
    var others = units.filter(function (u) { return !sameId(u.id, id); });
    var cabs = others.filter(function (u) { return !knownLoco(agency, u.id, u); });
    var locos = others.filter(function (u) { return knownLoco(agency, u.id, u); });
    var vehicleIsSelf = sameId(rep && rep.vehicleId, id);
    var listsOnlySelf = !others.length;
    return {
      report: rep,
      ms: reportMs(rep),
      solo: listsOnlySelf || (vehicleIsSelf && !cabs.length && !locos.length),
      cabs: cabs,
      locos: locos
    };
  }

  function currentStatus(agency, id, reports) {
    if (!reports || !reports.length) return null;
    var sorted = reports.slice().sort(function (a, b) { return reportMs(b) - reportMs(a); });
    var pairing = null;
    var solo = null;
    sorted.forEach(function (rep) {
      var row = classifyReport(agency, id, rep);
      if (row.solo) { if (!solo) solo = row; }
      else if (!pairing) pairing = row;
    });
    if (solo && (!pairing || solo.ms > pairing.ms)) {
      return { kind: 'solo', report: solo.report, cabs: [], locos: [] };
    }
    if (pairing) {
      var kind = pairing.cabs.length ? 'cab' : 'with';
      return { kind: kind, report: pairing.report, cabs: pairing.cabs, locos: pairing.locos };
    }
    return null;
  }

  function fmtWhen(ms) {
    if (!ms) return '';
    try {
      return new Date(ms).toLocaleString('en-US', {
        timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
      });
    } catch (_) { return ''; }
  }

  function fmtDay(ms) {
    if (!ms) return '';
    try {
      return new Date(ms).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' });
    } catch (_) { return ''; }
  }

  function link(agency, id, label) {
    var href = unitHref(agency, id);
    if (!href) return esc(label);
    return '<a class="rr-unit-link" href="' + esc(href) + '">' + esc(label) + '</a>';
  }

  function render(mount, agency, id, who, reports, trips, pretty) {
    trips = trips || root.__rrRosterTrips || null;
    var name = agencyName(agency);
    var title = name + ' ' + who.id;
    if (who.paint && who.paint !== who.id) title += ' · ' + who.paint;
    else if (who.type) title += ' · ' + who.type;
    document.title = title + ' | Roster | RailroadRadar';
    var status = currentStatus(agency, id, reports);
    var nowHtml = '';
    if (!status) {
      nowHtml = '<h2>Current Pairing</h2><p class="unit-empty">No recent report for this locomotive.</p>';
    } else {
      var rep = status.report;
      var train = String(rep.trainNumber || '').trim();
      var tripInfo = rosterTrip(trips, String(rep.vehicleId || '').trim(), train, reportMs(rep));
      var line = tripInfo.line;
      var service = line || (train ? ('Train ' + train) : 'Reported service');
      var bits = [service];
      if (line && train) bits.push('Train ' + train);
      var when = fmtWhen(reportMs(rep));
      var whoName = reporterName(rep);
      var meta = [when, whoName].filter(Boolean).join(' · ');
      var head = '';
      function unitLabel(u) {
        return link(agency, u.id, u.unitName && u.unitName !== u.id ? (u.id + ' · ' + u.unitName) : u.id);
      }
      var tsRep = (agency === 'amtrak' && root.rrAmtrakTrainsets && typeof root.rrAmtrakTrainsets.detectFromReport === 'function')
        ? root.rrAmtrakTrainsets.detectFromReport(rep) : null;
      if (tsRep) {
        var endBits = [];
        if (tsRep.leadingUnit) endBits.push('Leading: ' + link(agency, tsRep.leadingUnit, tsRep.leadingRole + ' ' + tsRep.leadingUnit));
        if (tsRep.trailingUnit) endBits.push('Trailing: ' + link(agency, tsRep.trailingUnit, tsRep.trailingRole + ' ' + tsRep.trailingUnit));
        head = '<p class="unit-pair-label">' + esc(tsRep.familyLabel + ' · Set ' + tsRep.setNumber) +
          (endBits.length ? (' · ' + endBits.join(' · ')) : '') + '</p>';
      } else if (status.kind === 'cab' || status.kind === 'with') {
        var pairBits = [];
        if (status.cabs.length) pairBits.push('Cab Car ' + status.cabs.map(unitLabel).join(', '));
        if (status.locos.length) pairBits.push((status.cabs.length ? '' : 'With ') + status.locos.map(unitLabel).join(', '));
        head = '<p class="unit-pair-label">' + pairBits.join(' · ') + '</p>';
      } else {
        head = '<p class="unit-solo">Running Solo</p>';
      }
      nowHtml = '<h2>' + (tsRep ? 'Current Assignment' : 'Current Pairing') + '</h2>' + head +
        '<p class="unit-service">' + esc(bits.join(' · ')) + '</p>' +
        (meta ? '<p class="unit-meta">' + esc(meta) + '</p>' : '');
    }
    var trainsetCardHtml = '';
    if (who.trainsetMatch && who.trainsetMatch.set) {
      var tm = who.trainsetMatch;
      var ts = tm.set;
      var statusLabel = String(ts.status || 'active').replace(/_/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
      var endAHtml = ts.endA ? (sameId(ts.endA, who.id) ? ('<strong>' + esc(ts.endARole + ' ' + ts.endA) + '</strong> (This Unit)') : link(agency, ts.endA, ts.endARole + ' ' + ts.endA)) : 'Not Assigned';
      var endBHtml = ts.endB ? (sameId(ts.endB, who.id) ? ('<strong>' + esc(ts.endBRole + ' ' + ts.endB) + '</strong> (This Unit)') : link(agency, ts.endB, ts.endBRole + ' ' + ts.endB)) : 'Not Assigned';
      var consistCars = [];
      if (ts.endA) consistCars.push(ts.endA);
      if (Array.isArray(ts.coaches) && ts.coaches.length) consistCars = consistCars.concat(ts.coaches);
      if (ts.endB) consistCars.push(ts.endB);
      trainsetCardHtml =
        '<article class="unit-now unit-trainset-card">' +
          '<h2>Combined Trainset · ' + esc(ts.familyLabel + ' Set ' + ts.setNumber) + '</h2>' +
          '<p class="unit-service"><strong>' + esc(ts.endALabel) + ':</strong> ' + endAHtml + ' &nbsp;↔&nbsp; <strong>' + esc(ts.endBLabel) + ':</strong> ' + endBHtml + '</p>' +
          (consistCars.length ? ('<p class="unit-meta">Consist: ' + esc(consistCars.join(' · ')) + '</p>') : '') +
          '<p class="unit-meta">Status: ' + esc(statusLabel) + (ts.service ? (' · ' + esc(ts.service)) : '') + (ts.detail ? (' · ' + esc(ts.detail)) : '') + '</p>' +
          (who.caltransAlt ? ('<p class="unit-meta">Note: Number ' + esc(who.id) + ' is also shared with ' + esc(who.caltransAlt.type) + ' #' + esc(who.id) + ' in California Amtrak service.</p>') : '') +
        '</article>';
    }
    var groups = {};
    var order = [];
    reports.forEach(function (rep) {
      var train = String(rep.trainNumber || '').trim();
      var line = rosterTrip(trips, String(rep.vehicleId || '').trim(), train, reportMs(rep)).line;
      var key = line || (train ? ('Train ' + train) : 'Reported service');
      if (!groups[key]) {
        groups[key] = { name: key, count: 0, last: 0 };
        order.push(key);
      }
      groups[key].count += 1;
      var ms = reportMs(rep);
      if (ms > groups[key].last) groups[key].last = ms;
    });
    order.sort(function (a, b) { return groups[b].last - groups[a].last || a.localeCompare(b); });
    var linesHtml = '';
    if (!order.length) {
      linesHtml = '<p class="unit-empty">No line history in the loaded reports.</p>';
    } else {
      linesHtml = '<ul class="unit-lines">' + order.map(function (key) {
        var g = groups[key];
        var seen = g.last ? ('Last seen ' + fmtDay(g.last)) : '';
        var count = g.count + (g.count === 1 ? ' report' : ' reports');
        return '<li><span class="unit-line-name">' + esc(g.name) + '</span><span class="unit-line-meta">' +
          esc(count + (seen ? ' · ' + seen : '')) + '</span></li>';
      }).join('') + '</ul>';
    }
    var note = '';
    if (!who.rostered && reports.length) {
      note = '<p class="unit-note">This number is not on the equipment roster. Reports that named it are listed below.</p>';
    } else if (!who.rostered) {
      note = '<p class="unit-note">This number is not on the equipment roster, and there are no reports for it in the loaded window.</p>';
    }
    var icon = who.icon
      ? '<img class="unit-icon" src="' + esc(rrLegacyP42IconForUnit(agency, id, who.icon)) + '" alt="">'
      : '<span class="unit-icon unit-icon-empty" aria-hidden="true"></span>';
    mount.innerHTML =
      '<section class="roster-hero" aria-labelledby="unit-title">' +
        '<div class="roster-hero-inner">' +
          '<p class="unit-crumb"><a href="/roster/">Roster</a></p>' +
          '<div class="unit-hero-row">' + icon +
            '<div><h1 id="unit-title">' + esc(title) + '</h1>' +
            '<p class="roster-lead">' + esc(who.removed ? 'Removed from the roster' : (who.trainsetMatch ? (who.trainsetMatch.familyLabel + ' · Set ' + who.trainsetMatch.setNumber + ' · ' + who.trainsetMatch.endRole) : (who.type ? (who.type + ' locomotive') : 'Locomotive'))) + '</p>' +
            '<button type="button" class="rr-suggest unit-suggest" id="unit-suggest">Suggest Edit</button>' +
            '<p id="unit-request-status" class="unit-quiet"></p></div>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<section class="roster-wrap unit-wrap">' + note +
        trainsetCardHtml +
        '<article class="unit-now">' + nowHtml + '</article>' +
        '<div id="unit-live" class="unit-live"><p class="unit-quiet">Not Running Now</p></div>' +
        '<h2 class="unit-lines-title">Previous Trips</h2>' +
        '<div class="unit-trip-signin"><span>Sign in for more details</span><a href="/mytrips/">Sign In</a></div>' +
        '<div id="unit-trips"></div>' +
        '<h2 class="unit-lines-title">Lines</h2>' + linesHtml +
        '<p class="unit-foot">Line names and destinations use the 90-day MBTA vehicle history archive when a report names a vehicle. History is available only for dates collected after the archive was enabled; older reports may not have recoverable service details.</p>' +
      '</section>';
    mount.hidden = false;
    var tripSignin = mount.querySelector(".unit-trip-signin");
    if (tripSignin && root.firebase && root.firebase.auth && root.firebase.auth().currentUser) tripSignin.hidden = true;
    function goPretty() {
      if (!pretty || location.pathname.replace(/\/+$/, '') === pretty) return;
      try { history.replaceState({ rrUnit: pretty }, '', pretty); } catch (_) {}
    }
    if (document.readyState === 'complete') goPretty();
    else if (!mount.dataset.rrPretty) {
      mount.dataset.rrPretty = '1';
      root.addEventListener('load', goPretty);
    }
    startUnitLive(mount, agency, id, status);
    paintPreviousTrips(mount, agency, id, reports, trips);
    var suggest = mount.querySelector('#unit-suggest');
    if (suggest) suggest.addEventListener('click', function () { openRosterEdit({ agency: agency, unitId: id }); });
    if (root.__rrEditorProfile) showOwnRequests(agency, id);
  }

  // Every known train icon: the built-in files plus the uploaded special icons in the repo.
  // Kept static so the picker costs no extra Firestore reads.
  var ROSTER_ICON_FILES = [
    ['/assets/hsp46.png', 'HSP46'], ['/assets/f40ph.png', 'F40PH'], ['/assets/gp40mc.png', 'GP40MC'],
    ['/assets/amtrak.png', 'Amtrak'], ['/assets/amtrak-acs64.png', 'Amtrak ACS-64'], ['/assets/amtrak-acela.png', 'Amtrak Acela'],
    ['/assets/amtrak-empire.png', 'Amtrak Empire'], ['/assets/alc42-phase7.png', 'ALC-42 Phase VII'], ['/assets/njt-alp.png', 'NJ Transit ALP'],
    ['/assets/lirr.png', 'LIRR'], ['/assets/mnr.png', 'Metro-North'], ['/assets/mnr-new-haven.png', 'Metro-North New Haven'],
    ['/assets/mbta-1030.png', 'MBTA 1030'], ['/assets/mbta-1036.png', 'MBTA 1036'], ['/assets/mbta-1071.png', 'MBTA 1071'],
    ['/assets/mbta-1072.png', 'MBTA 1072'], ['/assets/mbta-1129.png', 'MBTA 1129'], ['/assets/mbta-1130.png', 'MBTA 1130'],
    ['/assets/mbta-1776.png', 'MBTA 1776'], ['/assets/mbta-massdot.png', 'MBTA MassDOT'],
    ['/assets/special-icons/acs64-v2-5d36a377.png', ''],
    ['/assets/special-icons/acs64-v2-6ae6da0e.png', ''],
    ['/assets/special-icons/alc-42-pvii-d1086309.png', ''],
    ['/assets/special-icons/amtk-642-71ffee21.png', ''],
    ['/assets/special-icons/amtrak-1b25b85a.png', ''],
    ['/assets/special-icons/dm-de30-521dd58b.png', ''],
    ['/assets/special-icons/dm-de30-87f3a848.png', ''],
    ['/assets/special-icons/dm-de30-de27fa5e.png', ''],
    ['/assets/special-icons/f40ph-3c-7f951eac.png', ''],
    ['/assets/special-icons/f40ph-3c-nobg-4adad414.png', ''],
    ['/assets/special-icons/f40ph-3c-nobg-9057e17a.png', ''],
    ['/assets/special-icons/f40ph-3c-nobg-9d21863f.png', ''],
    ['/assets/special-icons/f40ph-3c-nobg-a38bec44.png', ''],
    ['/assets/special-icons/f40ph-3c-nobg-b3305e14.png', ''],
    ['/assets/special-icons/f40ph-3c-nobg-e25f04d0.png', ''],
    ['/assets/special-icons/f40ph-4c-49d41217.png', ''],
    ['/assets/special-icons/f40ph-4c-8f563a25.png', ''],
    ['/assets/special-icons/f40ph-4c-b326417a.png', ''],
    ['/assets/special-icons/f40ph-4c-ce978415.png', ''],
    ['/assets/special-icons/f40ph-4c-fc7f53ed.png', ''],
    ['/assets/special-icons/hsp46-v2-107f41f7.png', ''],
    ['/assets/special-icons/hsp46-v2-1319e607.png', ''],
    ['/assets/special-icons/hsp46-v2-1374f204.png', ''],
    ['/assets/special-icons/hsp46-v2-3676c5dd.png', ''],
    ['/assets/special-icons/hsp46-v2-5571921b.png', ''],
    ['/assets/special-icons/hsp46-v2-700c7e5a.png', ''],
    ['/assets/special-icons/hsp46-v2-8fac8dd2.png', ''],
    ['/assets/special-icons/hsp46-v2-96fe45ec.png', ''],
    ['/assets/special-icons/hsp46-voldermort-534b13e2.png', ''],
    ['/assets/special-icons/hsp46-voldermort-eb2a453e.png', ''],
    ['/assets/special-icons/m7a-v2-5dfcdd3d.png', ''],
    ['/assets/special-icons/mp36-bc82c984.png', ''],
    ['/assets/special-icons/my-trips-11-fae9d9ba.png', ''],
    ['/assets/special-icons/my-trips-12-7c532a87.png', ''],
    ['/assets/special-icons/my-trips-14-4084d8f9.png', ''],
    ['/assets/special-icons/my-trips-882d2c48.png', ''],
    ['/assets/special-icons/my-trips-a03249a2.png', ''],
    ['/assets/special-icons/slim-downeaster-locomotive-portrait-83007a84.png', ''],
    ['/assets/special-icons/surfliner-sc44-1e18a568.png', ''],
    ['/assets/special-icons/surfliner-sc44-5a3e591f.png', ''],
    ['/assets/special-icons/untitled-design-44c6e893.png', ''],
    ['/assets/special-icons/xmas-f40-581f93ed.png', '']
  ];
  var REQUEST_NEW_ICON = '__request_new__';

  // Special and heritage P42 units keep their current icons, so the old-path rule skips them.
  function rrLegacyP42IconForUnit(agency, id, url) {
    try {
      if (agencyOf(agency) === 'amtrak' && typeof root.rrAmtrakSpecialP42 === 'function' && root.rrAmtrakSpecialP42(id)) return url;
    } catch (_) {}
    return rrLegacyP42Icon(url);
  }

  function rosterIconLabel(src) {
    var f = String(src || '').split('/').pop().replace(/\.[a-z0-9]+$/i, '');
    if (src.indexOf('/assets/special-icons/') === 0) f = f.replace(/-[0-9a-f]{8}$/, '');
    return f.replace(/-/g, ' ').replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }) || src;
  }

  // Full list: static files, plus any icon already used by a loaded roster row (no new reads).
  function rosterIconChoices(curIcon) {
    var out = [], seen = {};
    function add(src, label) {
      src = String(src || '').trim();
      if (!src || seen[src] || !/^\/assets\/.+[.]png$/.test(src)) return;
      seen[src] = true;
      out.push([src, label || rosterIconLabel(src)]);
    }
    ROSTER_ICON_FILES.forEach(function (p) { add(p[0], p[1]); });
    try {
      var lists = [];
      if (typeof root.rrMbtaLocoRosterList === 'function') lists = lists.concat(root.rrMbtaLocoRosterList() || []);
      if (typeof root.rrAmtrakLocoRosterList === 'function') lists = lists.concat(root.rrAmtrakLocoRosterList() || []);
      lists.forEach(function (row) { if (row && row.iconUrl) add(row.iconUrl); });
      if (typeof root.rrMbtaLocoRosterList === 'function') {
        (root.rrMbtaLocoRosterList() || []).forEach(function (row) {
          if (row && typeof root.rrMbtaLocoIconFor === 'function') add(root.rrMbtaLocoIconFor(row.number));
        });
      }
    } catch (_) {}
    add(curIcon, curIcon ? rosterIconLabel(curIcon) + ' (Current)' : '');
    return out;
  }

  var ICON_GRID_CSS =
    '.rr-icon-field{display:flex;flex-direction:column;gap:4px;font:700 13px/1.3 var(--font,inherit)}' +
    '.rr-icon-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;max-height:220px;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:6px;border:1px solid #c9ccd8;border-radius:4px;background:#fff}' +
    '.rr-icon-tile{position:relative;display:flex;align-items:center;justify-content:center;aspect-ratio:1/1;min-height:56px;padding:4px;border:2px solid #e1e3ec;border-radius:4px;background:#f6f7fb;color:#07093e;cursor:pointer}' +
    '.rr-icon-tile img{max-width:100%;max-height:100%;object-fit:contain;pointer-events:none}' +
    '.rr-icon-tile:hover{border-color:#9aa0b8}' +
    '.rr-icon-tile:focus-visible{outline:3px solid #07093e;outline-offset:1px}' +
    '.rr-icon-tile[aria-checked="true"]{border-color:#0ac700;box-shadow:0 0 0 2px #0ac700 inset;background:#eaffea}' +
    '.rr-icon-tile[aria-checked="true"]::after{content:"";position:absolute;top:3px;right:3px;width:10px;height:10px;border-radius:50%;background:#0ac700}' +
    '.rr-icon-keep{flex-direction:column;font:700 11px/1.1 var(--font,inherit);text-align:center}' +
    '.rr-icon-keep img{max-height:68%}' +
    '.rr-icon-keep span{display:block;margin-top:2px}' +
    '.rr-icon-new{font:700 30px/1 var(--font,inherit);color:#07093e}' +
    '@media(max-width:600px){.rr-icon-grid{grid-template-columns:repeat(auto-fill,minmax(56px,1fr));max-height:180px}}';

  function ensureIconGridCss(doc) {
    doc = doc || document;
    if (doc.getElementById('rr-icon-grid-css')) return;
    var st = doc.createElement('style');
    st.id = 'rr-icon-grid-css';
    st.textContent = ICON_GRID_CSS;
    (doc.head || doc.documentElement).appendChild(st);
  }

  function iconGridTiles(grid) {
    return Array.prototype.slice.call(grid.querySelectorAll('.rr-icon-tile'));
  }

  function selectIconTile(grid, tile, focus) {
    iconGridTiles(grid).forEach(function (t) {
      var on = t === tile;
      t.setAttribute('aria-checked', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
    });
    grid.setAttribute('data-value', tile ? (tile.getAttribute('data-value') || '') : '');
    if (focus && tile) tile.focus();
  }

  function makeIconTile(value, label, imgSrc, kind) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'rr-icon-tile' + (kind ? ' rr-icon-' + kind : '');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', 'false');
    b.setAttribute('aria-label', label);
    b.setAttribute('data-value', value);
    b.tabIndex = -1;
    if (kind === 'new') {
      b.textContent = '+';
    } else if (imgSrc) {
      var img = document.createElement('img');
      img.src = rrLegacyP42Icon(imgSrc);
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      b.appendChild(img);
      if (kind === 'keep') {
        var cap = document.createElement('span');
        cap.textContent = 'Keep Current';
        cap.setAttribute('aria-hidden', 'true');
        b.appendChild(cap);
      }
    } else if (kind === 'keep') {
      b.textContent = 'Keep Current';
    }
    return b;
  }

  function wireIconGrid(grid) {
    if (grid.__rrWired) return;
    grid.__rrWired = true;
    grid.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('.rr-icon-tile') : null;
      if (t && grid.contains(t)) selectIconTile(grid, t, true);
    });
    grid.addEventListener('keydown', function (e) {
      var tiles = iconGridTiles(grid);
      var i = tiles.indexOf(document.activeElement);
      if (i < 0 || !tiles.length) return;
      var cols = 1;
      try {
        var tpl = root.getComputedStyle(grid).gridTemplateColumns || '';
        cols = Math.max(1, tpl.split(' ').filter(Boolean).length);
      } catch (_) {}
      var next = null;
      if (e.key === 'ArrowRight') next = Math.min(tiles.length - 1, i + 1);
      else if (e.key === 'ArrowLeft') next = Math.max(0, i - 1);
      else if (e.key === 'ArrowDown') next = Math.min(tiles.length - 1, i + cols);
      else if (e.key === 'ArrowUp') next = Math.max(0, i - cols);
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tiles.length - 1;
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); selectIconTile(grid, tiles[i], true); return; }
      if (next === null) return;
      e.preventDefault();
      selectIconTile(grid, tiles[next], true);
      try { tiles[next].scrollIntoView({ block: 'nearest' }); } catch (_) {}
    });
  }

  // Icon grid: Keep Current first, existing icons, Request New Icon last (optional).
  // The chosen value is kept on the grid's data-value: '' = keep current, an /assets/ path, or REQUEST_NEW_ICON.
  function fillRosterIconGrid(grid, curIcon, choices, withRequestNew, agency, unitId) {
    ensureIconGridCss(grid.ownerDocument);
    wireIconGrid(grid);
    grid.innerHTML = '';
    grid.classList.add('rr-icon-grid');
    grid.setAttribute('role', 'radiogroup');
    var cur = String(curIcon || '').trim();
    var curOk = /^\/assets\/.+[.]png$/.test(cur);
    grid.appendChild(makeIconTile('', 'Keep Current', curOk ? cur : rrLegacyP42IconForUnit(agency, unitId, cur) === '/assets/amtrak-p42.svg' ? '/assets/amtrak-p42.svg' : (rrLegacyP42IconForUnit(agency, unitId, cur) === cur && rrLegacyP42Icon(cur) !== cur ? cur : ''), 'keep'));
    var selected = null;
    choices.forEach(function (p) {
      var tile = makeIconTile(p[0], p[1] || 'Icon', p[0], '');
      grid.appendChild(tile);
      if (curOk && p[0] === cur) selected = tile;
    });
    if (withRequestNew) grid.appendChild(makeIconTile(REQUEST_NEW_ICON, 'Request New Icon', '', 'new'));
    selectIconTile(grid, selected || grid.firstChild, false);
    grid.scrollTop = 0;
  }

  function currentRosterSnapshot(agency, unitId) {
    var row = typeof root.rrEquipmentLocoLookup === 'function' ? root.rrEquipmentLocoLookup(agency, unitId) : null;
    var mbta = agency === 'mbta' && typeof root.rrMbtaLocoByNumber === 'function' ? root.rrMbtaLocoByNumber(unitId) : null;
    return {
      name: (row && (row.name || row.paint)) || (mbta && mbta.paint) || '',
      type: (row && row.type) || (mbta && mbta.type) || '',
      iconUrl: (row && row.iconUrl) || ''
    };
  }

  function ensureRosterEditForm() {
    if (document.getElementById('rr-roster-edit')) return;
    var wrap = document.createElement('div');
    wrap.id = 'rr-roster-edit';
    wrap.hidden = true;
    wrap.innerHTML =
      '<div class="rr-edit-card" role="dialog" aria-modal="true" aria-labelledby="rr-edit-title">' +
      '<h2 id="rr-edit-title">Suggest Edit</h2>' +
      '<p id="rr-edit-unit" class="unit-quiet"></p>' +
      '<label>Change<select id="rr-edit-action"><option value="update">Update Details</option><option value="add">Add Unit</option><option value="remove">Remove Unit</option></select></label>' +
      '<label>Name / Paint<input id="rr-edit-name" maxlength="120" autocomplete="off"></label>' +
      '<label>Type / Series<input id="rr-edit-type" maxlength="80" autocomplete="off"></label>' +
      '<div class="rr-icon-field"><span id="rr-edit-icon-label">Icon</span><div id="rr-edit-icon" role="radiogroup" aria-labelledby="rr-edit-icon-label"></div></div>' +
      '<label>Notes<textarea id="rr-edit-notes" maxlength="500"></textarea></label>' +
      '<label>Reason<textarea id="rr-edit-reason" maxlength="500" required></textarea></label>' +
      '<p id="rr-edit-error" class="unit-quiet"></p>' +
      '<div class="rr-edit-actions"><button type="button" class="unit-more" id="rr-edit-cancel">Cancel</button><button type="button" class="unit-more rr-edit-save" id="rr-edit-save">Submit Request</button></div>' +
      '</div>';
    document.body.appendChild(wrap);
    wrap.querySelector('#rr-edit-cancel').addEventListener('click', function () { wrap.hidden = true; });
    wrap.addEventListener('click', function (e) { if (e.target === wrap) wrap.hidden = true; });
    wrap.querySelector('#rr-edit-save').addEventListener('click', submitRosterEdit);
  }

  function openRosterEdit(opts) {
    opts = opts || {};
    var profile = root.__rrEditorProfile;
    if (!profile) {
      var auth = root.firebase && root.firebase.auth && root.firebase.apps && root.firebase.apps.length ? root.firebase.auth() : null;
      if (root.__rrAuthKnown && auth && !auth.currentUser && root.confirm('Sign in to suggest an edit. Go to the sign-in page?')) {
        root.location.href = '/mytrips/';
      }
      return;
    }
    ensureRosterEditForm();
    var wrap = document.getElementById('rr-roster-edit');
    wrap.hidden = false;
    wrap.dataset.agency = agencyOf(opts.agency);
    wrap.dataset.unit = canonId(opts.unitId) || String(opts.unitId || '').trim();
    var cur = currentRosterSnapshot(wrap.dataset.agency, wrap.dataset.unit);
    wrap.dataset.current = JSON.stringify(cur);
    document.getElementById('rr-edit-unit').textContent = agencyName(wrap.dataset.agency) + ' ' + wrap.dataset.unit;
    document.getElementById('rr-edit-name').value = cur.name || '';
    document.getElementById('rr-edit-type').value = cur.type || '';
    var curIcon = String(cur.iconUrl || '');
    fillRosterIconGrid(document.getElementById('rr-edit-icon'), curIcon, rosterIconChoices(curIcon), true, wrap.dataset.agency, wrap.dataset.unit);
    document.getElementById('rr-edit-notes').value = '';
    document.getElementById('rr-edit-reason').value = '';
    document.getElementById('rr-edit-error').textContent = '';
  }

  function submitRosterEdit() {
    var wrap = document.getElementById('rr-roster-edit');
    var err = document.getElementById('rr-edit-error');
    var profile = root.__rrEditorProfile;
    if (!wrap || !profile || !root.firebase || !root.firebase.apps || !root.firebase.apps.length) return;
    var reason = String(document.getElementById('rr-edit-reason').value || '').trim();
    if (!reason) { err.textContent = 'Add a reason for this change.'; return; }
    var current = {};
    try { current = JSON.parse(wrap.dataset.current || '{}'); } catch (_) {}
    var iconChoice = document.getElementById('rr-edit-icon').getAttribute('data-value') || '';
    var wantsNewIcon = iconChoice === REQUEST_NEW_ICON;
    var icon = wantsNewIcon ? null : (iconChoice || null);
    var data = {
      agency: wrap.dataset.agency,
      unitId: wrap.dataset.unit,
      action: document.getElementById('rr-edit-action').value || 'update',
      name: String(document.getElementById('rr-edit-name').value || '').trim(),
      type: String(document.getElementById('rr-edit-type').value || '').trim(),
      iconUrl: icon,
      notes: String(document.getElementById('rr-edit-notes').value || '').trim(),
      reason: reason,
      current: {
        name: String(current.name || ''),
        type: String(current.type || ''),
        iconUrl: String(current.iconUrl || '')
      },
      uid: profile.uid,
      displayName: String(profile.name || 'Rider').slice(0, 80),
      status: 'pending',
      createdAt: root.firebase.firestore.FieldValue.serverTimestamp()
    };
    // A new icon request only flags the request; it never changes iconUrl.
    if (wantsNewIcon) data.iconRequest = true;
    err.textContent = 'Sending…';
    root.firebase.firestore().collection('rosterEditRequests').add(data).then(function () {
      wrap.hidden = true;
      showOwnRequests(data.agency, data.unitId);
    }).catch(function () { err.textContent = 'That request could not be saved.'; });
  }

  function showOwnRequests(agency, unitId) {
    var slot = document.getElementById('unit-request-status');
    var profile = root.__rrEditorProfile;
    if (!slot || !profile || !root.firebase || !root.firebase.firestore) return;
    root.firebase.firestore().collection('rosterEditRequests').where('uid', '==', profile.uid).limit(20).get().then(function (snap) {
      var lines = [];
      snap.forEach(function (doc) {
        var d = doc.data() || {};
        if (agencyOf(d.agency) !== agencyOf(agency) || !sameId(d.unitId, unitId)) return;
        var state = String(d.status || 'pending');
        state = state.charAt(0).toUpperCase() + state.slice(1);
        lines.push(state + (d.reviewNote ? (' · ' + d.reviewNote) : ''));
      });
      slot.textContent = lines.length ? ('Your requests: ' + lines.join('; ')) : '';
    }).catch(function () {});
  }

  var TRIP_PAGE = 8;

  function paintPreviousTrips(mount, agency, id, reports, trips) {
    var box = mount.querySelector('#unit-trips');
    if (!box) return;
    var shown = Number(mount.dataset.tripShown || TRIP_PAGE);
    if (!shown || shown < TRIP_PAGE) shown = TRIP_PAGE;

    function dayKey(rep) {
      // serviceDate is the service's calendar date; createdAt is only a fallback.
      var serviceDate = String(rep && rep.serviceDate || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(serviceDate)) return serviceDate;
      var ms = reportMs(rep);
      if (!ms) return 'unknown';
      try {
        var parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
        var values = {};
        parts.forEach(function (p) { values[p.type] = p.value; });
        return values.year + '-' + values.month + '-' + values.day;
      } catch (_) { return fmtDay(ms); }
    }
    function dayLabel(key) {
      if (key === 'unknown') return 'Date unavailable';
      var now = new Date();
      var today = dayKey({ createdAt: now.toISOString() });
      var yesterday = dayKey({ createdAt: new Date(now.getTime() - 86400000).toISOString() });
      if (key === today) return 'Today';
      if (key === yesterday) return 'Yesterday';
      var p = key.split('-');
      return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' }).format(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])));
    }

    // Resolve each report to its actual service day before sorting or matching it.
    // Multiple sightings/reports of the same train on the same day represent one trip.
    var unique = {};
    (reports || []).forEach(function (rep) {
      var day = dayKey(rep);
      var train = String(rep && rep.trainNumber || '').trim();
      var vehicle = String(rep && rep.vehicleId || '').trim();
      var trip = rosterTrip(trips, vehicle, train, reportMs(rep), rep && rep.serviceDate);
      var displayTrain = train || trip.train;
      var normalizedTrain = String(displayTrain || '').replace(/^0+/, '');
      var timestamp = reportMs(rep);
      var identity = trip.tripId
        ? 'trip:' + trip.tripId
        : (normalizedTrain ? 'train:' + normalizedTrain
          : (timestamp ? 'unidentified:' + canonId(id) + ':' + Math.floor(timestamp / 60000)
            : 'report:' + String(rep && rep.id || timestamp)));
      var key = day + '|' + identity;
      if (!unique[key]) unique[key] = { rep: rep, day: day, trip: trip, train: displayTrain, reportCount: 1 };
      else {
        // Multiple same-minute sightings of this same unit with no train number are one
        // unidentified trip entry, not separate Previous Trips rows.
        var old = unique[key];
        old.reportCount = (old.reportCount || 1) + 1;
        if ((!old.trip.line && trip.line) || (!old.trip.dest && trip.dest)) {
          if (!old.trip.line && trip.line) old.trip.line = trip.line;
          if (!old.trip.dest && trip.dest) old.trip.dest = trip.dest;
          if (!old.trip.firstSeen && trip.firstSeen) old.trip.firstSeen = trip.firstSeen;
          if (!old.trip.lastSeen && trip.lastSeen) old.trip.lastSeen = trip.lastSeen;
        }
        if (reportMs(rep) > reportMs(old.rep)) old.rep = rep;
      }
    });
    var rows = Object.keys(unique).map(function (key) { return unique[key]; });
    rows.sort(function (a, b) {
      if (a.day !== b.day) return b.day.localeCompare(a.day);
      return reportMs(b.rep) - reportMs(a.rep);
    });
    if (!rows.length) {
      box.innerHTML = '<p class="unit-empty">No previous trips in the loaded reports.</p>';
      return;
    }

    var groups = {};
    var order = [];
    rows.slice(0, shown).forEach(function (row) {
      if (!groups[row.day]) { groups[row.day] = []; order.push(row.day); }
      groups[row.day].push(row);
    });
    var html = order.map(function (day) {
      var items = groups[day].map(function (row) {
        var rep = row.rep;
        var trip = row.trip;
        var displayTrain = row.train;
        var time = trip.firstSeen
          ? (fmtTripTime(trip.firstSeen) + (trip.lastSeen && trip.lastSeen !== trip.firstSeen ? ' to ' + fmtTripTime(trip.lastSeen) : ''))
          : fmtTripTime(reportMs(rep));
        var heading = trip.line || (displayTrain ? 'Train ' + displayTrain : 'Service details unavailable');
        var where = '<span class="trip-where">' +
          '<b>' + esc(heading) + '</b>' +
          (displayTrain && trip.line ? '<span class="trip-num">Train ' + esc(displayTrain) + '</span>' : '') +
          (trip.dest ? '<span>To ' + esc(trip.dest) + '</span>' : '') +
          '</span>';
        var timeLabel = time ? (trip.firstSeen && trip.lastSeen && trip.firstSeen !== trip.lastSeen ? time : 'Seen at ' + time) : 'Time unavailable';
        if (row.reportCount > 1) timeLabel = row.reportCount + ' reports · ' + timeLabel;
        return '<li class="trip">' + where +
          '<span class="trip-time">' + esc(timeLabel) + '</span>' +
          '</li>';
      }).join('');
      return '<section class="day"><h3>' + esc(dayLabel(day)) + '</h3><ul class="trips">' + items + '</ul></section>';
    }).join('');
    if (rows.length > shown) html += '<button type="button" class="unit-more" id="unit-trips-more">Load More</button>';
    box.innerHTML = html;
    var more = box.querySelector('#unit-trips-more');
    if (more) more.addEventListener('click', function () {
      mount.dataset.tripShown = String(shown + TRIP_PAGE);
      paintPreviousTrips(mount, agency, id, reports, trips);
    });
  }
  var LIVE_API = 'https://railroadradar-proxy.railroadradar.workers.dev';
  var LIVE_MS = 15000;
  var liveTimer = 0;
  var liveWatch = '';
  var liveFrameOn = false;
  var liveSeen = false;

  function liveMatch(vehicle, ids) {
    if (!vehicle || !ids || !ids.length) return false;
    var label = vehicle.attributes && vehicle.attributes.label != null ? String(vehicle.attributes.label).trim() : '';
    return ids.some(function (id) { return sameId(vehicle.id, id) || sameId(label, id); });
  }

  function liveWatchIds(unitId, status) {
    var ids = [unitId];
    if (status) {
      (status.cabs || []).concat(status.locos || []).forEach(function (u) { if (u && u.id) ids.push(u.id); });
      if (status.report && status.report.vehicleId) ids.push(String(status.report.vehicleId));
    }
    var out = [];
    ids.forEach(function (id) {
      var c = canonId(id) || String(id || '').trim();
      if (c && out.indexOf(c) === -1) out.push(c);
    });
    return out;
  }

  function stopLivePoll() {
    if (liveTimer) { clearInterval(liveTimer); liveTimer = 0; }
  }

  function paintLive(box, msg) {
    if (!box) return;
    if (!msg || !msg.live) {
      box.innerHTML = '<p class="unit-quiet">Not Running Now</p>';
      return;
    }
    var mapSrc = box.getAttribute('data-map-src') || '';
    var frame = box.querySelector('iframe.unit-live-map');
    if (!frame) {
      box.innerHTML =
        '<h2>Live Now</h2>' +
        '<p class="unit-live-line"></p>' +
        '<p class="unit-live-status"><span class="unit-live-motion"></span> <span class="unit-live-pill"></span></p>' +
        '<div class="unit-live-map-wrap">' +
          '<iframe class="unit-live-map" title="Live map" src="' + esc(mapSrc) + '"></iframe>' +
          '<a class="unit-live-hit" href="/map/"><span>Open on the live map</span></a>' +
        '</div>' +
        '<div class="unit-live-stops"><p class="unit-quiet">Loading stops…</p></div>';
    }
    var line = box.querySelector('.unit-live-line');
    if (line) line.innerHTML = '<strong>' + esc(msg.line || 'Train') + '</strong> ' + esc(msg.train || '') + (msg.dest ? (' to ' + esc(msg.dest)) : '');
    var motion = box.querySelector('.unit-live-motion');
    if (motion) motion.textContent = msg.statusText || '';
    var pill = box.querySelector('.unit-live-pill');
    if (pill) pill.textContent = msg.delayStatus || '';
    var hit = box.querySelector('.unit-live-hit');
    if (hit && msg.href) hit.href = msg.href;
    if (msg.stopsHtml) {
      var stops = box.querySelector('.unit-live-stops');
      if (stops && stops.getAttribute('data-stops') !== msg.stopsHtml) {
        stops.setAttribute('data-stops', msg.stopsHtml);
        stops.innerHTML = msg.stopsHtml;
        var next = stops.querySelector('.stops-list li:not(.completed)');
        if (next) next.classList.add('is-next');
      }
    }
  }

  function armLive() {
    stopLivePoll();
    if (document.hidden || liveFrameOn || !liveWatch) return;
    liveTick();
    liveTimer = setInterval(liveTick, LIVE_MS);
  }

  function liveTick() {
    var box = document.getElementById('unit-live');
    if (!box || document.hidden || liveFrameOn || box.getAttribute('data-watch') !== liveWatch) return;
    var ids = liveWatch.split(',');
    fetch(LIVE_API + '/api/mbta/vehicles?filter[route_type]=2')
      .then(function (r) { return r.json(); })
      .then(function (data) {
        var hit = ((data && data.data) || []).some(function (v) { return liveMatch(v, ids); });
        if (!hit) { paintLive(box, null); return; }
        liveFrameOn = true;
        stopLivePoll();
        paintLive(box, { live: true, line: 'Live train', train: '', dest: '', statusText: 'Loading the live train…', delayStatus: '', href: '/map/', stopsHtml: '' });
      })
      .catch(function () { paintLive(box, null); });
  }

  function startUnitLive(mount, agency, unitId, status) {
    var box = mount.querySelector('#unit-live');
    if (!box) return;
    if (agency !== 'mbta') {
      box.innerHTML = '<p class="unit-quiet">Not Running Now</p>';
      return;
    }
    var ids = liveWatchIds(unitId, status);
    var watch = ids.join(',');
    var mapSrc = '/map/?embed=unit&agency=mbta&watch=' + encodeURIComponent(watch);
    box.setAttribute('data-watch', watch);
    box.setAttribute('data-map-src', mapSrc);
    if (liveWatch === watch && liveFrameOn && box.querySelector('iframe')) return;
    stopLivePoll();
    liveFrameOn = false;
    liveSeen = false;
    liveWatch = watch;
    if (!startUnitLive._wired) {
      startUnitLive._wired = true;
      root.addEventListener('message', function (ev) {
        if (ev.origin !== location.origin || !ev.data || ev.data.source !== 'rr-unit-embed') return;
        var current = document.getElementById('unit-live');
        if (!current || current.getAttribute('data-watch') !== liveWatch) return;
        if (!ev.data.live) {
          if (!liveSeen) return;
          liveSeen = false;
          liveFrameOn = false;
          paintLive(current, null);
          armLive();
          return;
        }
        liveSeen = true;
        liveFrameOn = true;
        stopLivePoll();
        paintLive(current, ev.data);
      });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) stopLivePoll();
        else if (!liveFrameOn) armLive();
      });
    }
    armLive();
  }

  function mountUnit(opts) {
    opts = opts || {};
    var agency = agencyOf(opts.agency);
    var id = canonId(opts.id);
    var mount = opts.root;
    if (!mount || !agencyOk(agency) || !id) return Promise.resolve();
    var pretty = unitHref(agency, id);
    function show(reports) {
      render(mount, agency, id, identity(agency, id), reports || [], opts.trips || null, pretty);
    }
    var ready = [];
    if (root.rrMbtaLocoRosterReady && typeof root.rrMbtaLocoRosterReady.then === 'function') ready.push(root.rrMbtaLocoRosterReady);
    if (agency === 'amtrak' && root.rrAmtrakTrainsetsReady && typeof root.rrAmtrakTrainsetsReady.then === 'function') ready.push(root.rrAmtrakTrainsetsReady);
    if (agency === 'amtrak' && root.rrAmtrakLocoRosterReady && typeof root.rrAmtrakLocoRosterReady.then === 'function') ready.push(root.rrAmtrakLocoRosterReady);
    return Promise.all(ready).then(function () {
      show([]);
      return loadReports(agency, id);
    }).then(function (reports) { show(reports); })
      .catch(function () { show([]); });
  }

  root.rrUnitSplitIds = splitIds;
  root.rrUnitCanonId = canonId;
  root.rrUnitSameId = sameId;
  root.rrUnitAgency = agencyOf;
  root.rrUnitPageHref = unitHref;
  root.rrReportUnitIds = reportUnits;
  root.rrUnitPairingDecision = currentStatus;
  root.rrUnitRosterTrip = rosterTrip;
  root.rrUnitLiveMatch = liveMatch;
  root.rrMountUnitRoster = mountUnit;
  root.rrOpenRosterEdit = openRosterEdit;
  root.rrShowOwnRosterRequests = showOwnRequests;
})(typeof window !== 'undefined' ? window : globalThis);
