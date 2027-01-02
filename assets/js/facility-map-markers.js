(function () {
  'use strict';
  if (window.__rrFacilityMapMarkers) return;
  window.__rrFacilityMapMarkers = true;
  var FALLBACK_FACILITIES = [
    { id: 'southampton-street-yard', name: 'Southampton Street Yard', lat: 42.33293, lon: -71.06091, agency: 'amtrak', color: '#00529B' },
    { id: 'readville-layover', name: 'Readville Layover', lat: 42.23232, lon: -71.13580, agency: 'mbta', color: '#80276C' },
    { id: 'boston-engine-terminal', name: 'Boston Engine Terminal', lat: 42.37500, lon: -71.07583, agency: 'mbta', color: '#80276C' }
  ];
  function facilityColor(agency, raw) {
    var color = String(raw || '').trim();
    if (/^#[0-9A-Fa-f]{6}$/.test(color)) return color;
    return agency === 'amtrak' ? '#00529B' : '#80276C';
  }
  function normalizeFacility(id, data) {
    var d = data || {};
    var name = String(d.name || '').trim();
    var agency = String(d.agency || '').toLowerCase();
    var lat = Number(d.lat);
    var lon = Number(d.lng != null ? d.lng : d.lon);
    if (!name || (agency !== 'amtrak' && agency !== 'mbta') || !isFinite(lat) || !isFinite(lon)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    return { id: String(id || ''), name: name, lat: lat, lon: lon, agency: agency, color: facilityColor(agency, d.color) };
  }
  function loadFacilities() {
    var db = window.firebase && firebase.firestore ? firebase.firestore() : null;
    var fallback = function () { return FALLBACK_FACILITIES.slice(); };
    if (!db) return Promise.resolve(fallback());
    var run = function () { return db.collection('facilities').get(); };
    var read = (window.rrFsCache && window.rrFsCache.getPublicRoster)
      ? window.rrFsCache.getPublicRoster().then(function (b) {
          if (b && Array.isArray(b.facilities)) return window.rrFsCache.snapFromRows(b.facilities);
          return window.rrFsCache.query('facilities', window.rrFsCache.ROSTER_TTL, run);
        })
      : ((window.rrFsCache && window.rrFsCache.query)
        ? window.rrFsCache.query('facilities', window.rrFsCache.ROSTER_TTL, run)
        : run());
    return read.then(function (snap) {
      var rows = [];
      snap.forEach(function (doc) {
        var row = normalizeFacility(doc.id, doc.data());
        if (row) rows.push(row);
      });
      return rows.length ? rows : fallback();
    }).catch(function () { return fallback(); });
  }
  window.rrLoadFacilities = loadFacilities;
  function getMap() { var m = window.__rrLiveMap; return m && typeof m.addLayer === 'function' ? m : null; }
  function hookLeafletMap() {
    if (!window.L || !L.Map || L.Map.prototype.__rrFacilityMapHook) return;
    L.Map.prototype.__rrFacilityMapHook = true;
    var original = L.Map.prototype.addLayer;
    L.Map.prototype.addLayer = function (layer) {
      if (!window.__rrLiveMap && this.getContainer && this.getContainer().id === 'map') {
        window.__rrLiveMap = this; addMarkers(this);
      }
      return original.call(this, layer);
    };
  }
  var facilityMarkers = [];
  var MIN_MARKER_ZOOM = 13;
  function setFacilityMarkersVisible(visible) {
    facilityMarkers.forEach(function (marker) {
      var el = marker.getElement();
      if (el) el.style.visibility = visible ? '' : 'hidden';
      if (!visible && marker.isPopupOpen()) marker.closePopup();
    });
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function asDate(v) {
    if (!v) return null;
    var d = null;
    if (typeof v.toDate === 'function') d = v.toDate();
    else if (typeof v.seconds === 'number') d = new Date(v.seconds * 1000);
    else d = v instanceof Date ? v : new Date(v);
    return d && !isNaN(d.getTime()) ? d : null;
  }
  function ago(v) {
    var d = asDate(v);
    if (!d) return '';
    var min = Math.round((Date.now() - d.getTime()) / 60000);
    if (min < 1) return 'Just Now';
    if (min < 60) return min + ' Min Ago';
    var hr = Math.round(min / 60);
    if (hr < 24) return hr + ' Hr Ago';
    var days = Math.round(hr / 24);
    return days + (days === 1 ? ' Day Ago' : ' Days Ago');
  }
  // Same public label Recent Reports stores on the report. Never an email or a user id.
  function publicName(r) {
    var mode = String(r.reportedByDisplayMode || '');
    var label = String(r.reportedByLabel || '').trim();
    var uid = String(r.reportedByUid || '');
    if (mode === 'anonymous' || /^anonymous$/i.test(label)) return 'Anonymous';
    if (!label || label.indexOf('@') !== -1 || label.indexOf('<') !== -1 || label.indexOf('>') !== -1) return 'Anonymous';
    if (uid && label === uid) return 'Anonymous';
    if (/^[A-Za-z0-9_-]{20,128}$/.test(label)) return 'Anonymous';
    return label.slice(0, 80);
  }
  function reporterHtml(r) {
    var name = publicName(r);
    var html = esc(name);
    if (name !== 'Anonymous' && r.reportedByVerified === true) {
      html += '<img class="admin-badge-icon verified-badge-icon is-visible" src="/assets/admin-badge.png" alt="Verified" width="11" height="11">';
    }
    return html;
  }
  function statusOf(r) {
    return r.reportType === 'shopped' ? 'Shopped' : 'Stored';
  }
  function samePlace(value, facility) {
    var v = String(value || '');
    return v === facility.name || (facility.id && v === facility.id);
  }
  function atFacility(r, facility) {
    if (!r || r.status === 'pending' || r.status === 'removed' || r.reportType === 'removal') return false;
    if (r.reportType === 'facility') return samePlace(r.facility, facility);
    if (r.reportType === 'shopped') return samePlace(r.location, facility);
    return false;
  }
  // Units an admin (or an approved Back In Service / Not There Anymore report) removed stay
  // on the document for audit, in removedUnits, but are no longer listed.
  function unitRemoved(r, n) {
    if (!r) return false;
    if (r.status === 'removed') return true;
    var m = r.removedUnits;
    return !!(m && typeof m === 'object' && m[n]);
  }
  function unitsOf(r) {
    var out = [];
    (Array.isArray(r.locomotives) ? r.locomotives : []).forEach(function (id) {
      var n = String(id || '').trim();
      if (n && out.indexOf(n) < 0 && !unitRemoved(r, n)) out.push(n);
    });
    return out;
  }
  function isAdminViewer() {
    try { return typeof window.rrWrappedIsAdmin === 'function' && !!window.rrWrappedIsAdmin(); } catch (_) { return false; }
  }
  var viewerCanReportRemoval = false;
  function actionsHtml(facility, number) {
    var attrs = ' data-facility="' + esc(facility.name) + '" data-facility-id="' + esc(facility.id || '') +
      '" data-agency="' + esc(facility.agency) + '" data-unit="' + esc(number) + '"';
    if (isAdminViewer()) {
      return '<span class="rr-facility-actions"><button type="button" class="rr-facility-remove" title="Remove ' + esc(number) +
        '" aria-label="Remove ' + esc(number) + '"' + attrs + ' onclick="window.__rrFacilityRemoveUnit(this)">Remove</button></span>';
    }
    if (viewerCanReportRemoval) {
      return '<span class="rr-facility-actions"><button type="button" class="rr-facility-gone" title="Back In Service / Not There Anymore"' +
        attrs + ' onclick="window.__rrFacilityGoneUnit(this)">Not There?</button></span>';
    }
    return '';
  }
  function iconFor(facility, number) {
    if (facility.agency !== 'mbta' || typeof window.rrMbtaLocoIconFor !== 'function') return '';
    var url = String(window.rrMbtaLocoIconFor(number) || '');
    return url.indexOf('/assets/') === 0 && url.indexOf('..') === -1 ? url : '';
  }
  function popupOpts() {
    var w = 520;
    try { w = Math.min(window.innerWidth || 520, (window.screen && screen.width) || 520); } catch (_) {}
    if (w <= 700) {
      var boxW = Math.min(336, Math.max(160, w - 40));
      return {
        maxWidth: boxW, minWidth: Math.min(200, boxW), closeOnClick: true, autoClose: true, closeButton: true,
        autoPan: true, autoPanPaddingTopLeft: L.point(20, 84), autoPanPaddingBottomRight: L.point(20, 12)
      };
    }
    return {
      maxWidth: 350, minWidth: 240, closeOnClick: true, autoClose: true, closeButton: true,
      autoPan: true, autoPanPaddingTopLeft: L.point(5, 84), autoPanPaddingBottomRight: L.point(5, 5)
    };
  }
  var REFRESH_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>';
  function shell(facility, body) {
    var refresh = '<button type="button" class="rr-sp-refresh" title="Refresh" aria-label="Refresh" data-facility="' +
      esc(facility.name) + '" onclick="window.__rrFacilityRefresh(this)">' + REFRESH_SVG + '</button>';
    var report = '<div class="rr-sp-foot"><button type="button" class="rr-facility-report" data-facility="' +
      esc(facility.name) + '" data-agency="' + esc(facility.agency) + '" onclick="window.__rrFacilityReport(this)">Report</button></div>';
    return '<div class="station-popup rr-sp rr-facility-popup"><div class="rr-sp-head"><div class="rr-sp-title">' +
      esc(facility.name) + '</div><div class="rr-sp-sub">Equipment</div>' + refresh + '</div>' + body + report + '</div>';
  }
  function rowHtml(facility, r, number) {
    var icon = iconFor(facility, number);
    var iconHtml = icon ? '<img src="' + esc(icon) + '" alt="">' : '';
    return '<li class="rr-sp-row" style="--rr-sp-line:' + facility.color + '"><span class="rr-sp-time">' + iconHtml + '</span>' +
      '<span class="rr-sp-main"><span class="rr-sp-dest">' + esc(number) + '</span>' +
      '<span class="rr-sp-track"><span class="rr-sp-status">' + statusOf(r) + '</span><span class="rr-facility-who">' + reporterHtml(r) + '</span></span></span>' +
      '<span class="rr-facility-side"><span class="rr-sp-chip">' + esc(ago(r.approvedAt || r.createdAt)) + '</span>' + actionsHtml(facility, number) + '</span></li>';
  }
  function listHtml(facility, rows) {
    if (!rows.length) return shell(facility, '<div class="rr-sp-empty">No Equipment Reported Here</div>');
    var items = [];
    rows.forEach(function (r) {
      unitsOf(r).forEach(function (number) { items.push(rowHtml(facility, r, number)); });
    });
    if (!items.length) return shell(facility, '<div class="rr-sp-empty">No Equipment Reported Here</div>');
    return shell(facility, '<ul class="rr-sp-list">' + items.join('') + '</ul>');
  }
  function loadPopup(marker, facility) {
    var popup = marker.getPopup();
    if (!popup || !marker.isPopupOpen()) return;
    popup.setContent(shell(facility, '<div class="rr-sp-empty"><span class="loading-spinner"></span> Loading Equipment</div>'));
    var db = window.firebase && firebase.firestore ? firebase.firestore() : null;
    if (!db) {
      popup.setContent(shell(facility, '<div class="rr-sp-empty">Equipment Reports Are Temporarily Unavailable</div>'));
      return;
    }
    var roleReady = Promise.resolve(false);
    if (!isAdminViewer() && typeof window.rrCanReportFacilityRemoval === 'function') {
      try { roleReady = Promise.resolve(window.rrCanReportFacilityRemoval()).catch(function () { return false; }); } catch (_) {}
    }
    var yardRead = (window.rrFsCache && rrFsCache.getPublicReports)
      ? rrFsCache.getPublicReports().then(function (b) {
          if (b && Array.isArray(b.yardReports)) return rrFsCache.snapFromRows(b.yardReports);
          return rrFsCache.query('yardReports', rrFsCache.PUBLIC_TTL, function () { return db.collection('yardReports').get(); });
        })
      : ((window.rrFsCache && rrFsCache.query)
        ? rrFsCache.query('yardReports', rrFsCache.PUBLIC_TTL, function () { return db.collection('yardReports').get(); })
        : db.collection('yardReports').get());
    // Only current, undated train-set reports count. Historical trip reports must
    // not remove equipment from a facility's active listing.
    var trainRead = db.collection('trainReports').where('agency', '==', facility.agency).get();
    Promise.all([yardRead, trainRead, roleReady]).then(function (results) {
      if (!marker.isPopupOpen()) return;
      viewerCanReportRemoval = results[2] === true;
      var paired = Object.create(null);
      results[1].docs.forEach(function (doc) {
        var report = doc.data() || {};
        if (report.serviceDate != null && report.serviceDate !== '') return;
        var locos = Array.isArray(report.locomotives) ? report.locomotives : [];
        if (!locos.length) locos = [report.locomotiveId, report.locomotiveId2].filter(Boolean);
        locos.forEach(function (item) {
          var number = String(item && typeof item === 'object'
            ? (item.locomotiveId || item.id || item.unitName || '') : (item || '')).trim();
          if (number) paired[number] = true;
        });
      });
      var rows = results[0].docs.map(function (d) { return d.data() || {}; })
        .filter(function (r) {
          return atFacility(r, facility) && !unitsOf(r).some(function (number) { return paired[number]; });
        });
      rows.sort(function (a, b) {
        function time(r) { var d = asDate(r.approvedAt || r.createdAt); return d ? d.getTime() : 0; }
        return time(b) - time(a);
      });
      popup.setContent(listHtml(facility, rows));
    }).catch(function (err) {
      console.warn('[facility markers] equipment lookup failed', err);
      if (marker.isPopupOpen()) popup.setContent(shell(facility, '<div class="rr-sp-empty">Could Not Load Equipment Reports</div>'));
    });
  }
  window.__rrFacilityRefresh = function (btn) {
    var name = btn && btn.getAttribute('data-facility');
    facilityMarkers.forEach(function (marker) {
      if (marker.__rrFacility && marker.__rrFacility.name === name) loadPopup(marker, marker.__rrFacility);
    });
  };
  function facilityFromButton(btn) {
    var name = btn && btn.getAttribute('data-facility');
    var id = btn && btn.getAttribute('data-facility-id');
    var agency = btn && btn.getAttribute('data-agency');
    var facility = null;
    facilityMarkers.forEach(function (marker) {
      if (marker.__rrFacility && marker.__rrFacility.name === name) facility = marker.__rrFacility;
    });
    return facility || { id: id || '', name: name, agency: agency || 'mbta' };
  }
  function refreshFacility(name) {
    facilityMarkers.forEach(function (marker) {
      if (marker.__rrFacility && marker.__rrFacility.name === name && marker.isPopupOpen()) loadPopup(marker, marker.__rrFacility);
    });
  }
  window.__rrFacilityRemoveUnit = function (btn) {
    var unit = btn && btn.getAttribute('data-unit');
    var facility = facilityFromButton(btn);
    if (!unit || !facility.name || !isAdminViewer() || typeof window.rrAdminRemoveFacilityUnit !== 'function') return;
    if (!window.confirm('Remove ' + unit + ' from ' + facility.name + '?')) return;
    btn.disabled = true;
    window.rrAdminRemoveFacilityUnit(facility, unit).then(function () {
      refreshFacility(facility.name);
    }).catch(function (err) {
      btn.disabled = false;
      console.warn('[facility markers] remove failed', err);
      window.alert('Could not remove this unit: ' + ((err && err.message) || err));
    });
  };
  window.__rrFacilityGoneUnit = function (btn) {
    var unit = btn && btn.getAttribute('data-unit');
    var facility = facilityFromButton(btn);
    if (!unit || !facility.name || typeof window.rrReportFacilityRemoval !== 'function') return;
    btn.disabled = true;
    window.rrReportFacilityRemoval(facility, unit).then(function () {
      btn.disabled = false;
    }).catch(function (err) {
      btn.disabled = false;
      window.alert((err && err.message) || 'Could not submit this report.');
    });
  };
  window.addEventListener('rr-yard-reports-changed', function () {
    facilityMarkers.forEach(function (marker) {
      if (marker.isPopupOpen && marker.isPopupOpen()) loadPopup(marker, marker.__rrFacility);
    });
  });
  window.__rrFacilityReport = function (btn) {
    var name = btn && btn.getAttribute('data-facility');
    var agency = btn && btn.getAttribute('data-agency');
    var facility = null;
    facilityMarkers.forEach(function (marker) {
      if (marker.__rrFacility && marker.__rrFacility.name === name) facility = marker.__rrFacility;
    });
    if (!facility) facility = { name: name, agency: agency || 'mbta' };
    if (typeof window.rrOpenFacilityReport === 'function') window.rrOpenFacilityReport(facility);
  };
  function addMarkers(map) {
    if (map.__rrFacilityMarkersAdded || !window.L) return;
    map.__rrFacilityMarkersAdded = true;
    loadFacilities().then(function (list) {
      if (!map.getContainer || !map.getContainer()) return;
      paintMarkers(map, list);
    });
  }
  function paintMarkers(map, list) {
    var layer = L.layerGroup();
    list.forEach(function (facility) {
      var html = '<span class="rr-facility-marker" style="--rr-facility-color:' + facility.color + '"><span class="rr-facility-marker-label">' + esc(facility.name) + '</span></span>';
      var icon = L.divIcon({
        className: 'rr-facility-marker-icon',
        html: html,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        popupAnchor: [0, -16]
      });
      var marker = L.marker([facility.lat, facility.lon], {
        icon: icon,
        pane: 'markerPane',
        title: facility.name + ' (' + (facility.agency === 'amtrak' ? 'Amtrak' : 'MBTA') + ')',
        keyboard: true,
        zIndexOffset: 650
      });
      marker.__rrFacility = facility;
      marker.bindPopup(shell(facility, '<div class="rr-sp-empty"><span class="loading-spinner"></span> Loading Equipment</div>'), popupOpts());
      marker.on('popupopen', function () { loadPopup(marker, facility); });
      facilityMarkers.push(marker);
      marker.addTo(layer);
    });
    layer.addTo(map);
    function onZoom() { setFacilityMarkersVisible(map.getZoom() > MIN_MARKER_ZOOM); }
    onZoom();
    map.on('zoom zoomend', onZoom);
  }
  window.rrFocusFacility = function (facility) {
    var map = getMap();
    if (!map || !facility) return;
    var target = null;
    facilityMarkers.forEach(function (marker) {
      if (target) return;
      var f = marker.__rrFacility;
      if (!f) return;
      if (facility.id && f.id === facility.id) target = marker;
      else if (f.name === facility.name) target = marker;
    });
    var lat = target ? target.getLatLng().lat : facility.lat;
    var lon = target ? target.getLatLng().lng : (facility.lng ?? facility.lon);
    var zoom = map.getZoom() > MIN_MARKER_ZOOM ? map.getZoom() : 14;
    map.flyTo([lat, lon], zoom);
    map.once('moveend', function () {
      setFacilityMarkersVisible(map.getZoom() > MIN_MARKER_ZOOM);
      if (target) target.openPopup();
    });
  };
  function start() { hookLeafletMap(); var m = getMap(); if (m) addMarkers(m); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  var attempts = 0, timer = window.setInterval(function () {
    start(); attempts++;
    if ((getMap() && getMap().__rrFacilityMarkersAdded) || attempts >= 240) window.clearInterval(timer);
  }, 250);
})();
