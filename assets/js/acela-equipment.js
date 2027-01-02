/* Acela Equipment reports (live map) + Combined Trainset & Head-End reporting.
   Riders report ahead of time which Acela trains run as NextGen (Avelia Liberty) or Legacy
   equipment between two dates (Firestore `acelaEquipment`), AND can select a combined trainset
   (NextGen Acela, Acela Legacy, or Amtrak Airo) and its leading head end so both ends are
   recorded cleanly in `trainReports`. */
(function () {
  'use strict';
  var COLLECTION = 'acelaEquipment';
  var MAX_DAYS_AHEAD = 180;
  var MAX_SPAN_DAYS = 120;
  var TYPES = { nextgen: 'NextGen', legacy: 'Legacy' };
  var TYPE_DETAIL = { nextgen: 'Avelia Liberty', legacy: 'Original Acela' };

  var reports = [];
  var loaded = false;
  var loading = null;

  function sampleMode() {
    try { return !!window.rrAcelaEquipSample || /[?&]equipSample=1(&|$)/.test(location.search); } catch (_) { return false; }
  }

  function easternDate(d) {
    try {
      var parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
      var get = function (t) { return (parts.find(function (p) { return p.type === t; }) || {}).value; };
      return get('year') + '-' + get('month') + '-' + get('day');
    } catch (_) {
      return d.toISOString().slice(0, 10);
    }
  }
  function addDays(ymd, n) {
    var d = new Date(ymd + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function daysBetween(a, b) {
    return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
  }
  function prettyDate(ymd) {
    var d = new Date(ymd + 'T12:00:00Z');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  function isAcelaNumber(n) {
    var v = parseInt(String(n || '').replace(/\D/g, ''), 10);
    return v >= 2100 && v <= 2299;
  }
  function isAcela(num, route) {
    return /acela/i.test(String(route || '')) || isAcelaNumber(num);
  }

  function sampleReports() {
    var today = easternDate(new Date());
    return [
      { id: 's1', trainNumber: '2153', from: today, until: addDays(today, 30), type: 'legacy', uid: 'sample-a', reportedByLabel: 'Sample Rider A.', reportedByVerified: true, createdAtMs: 4 },
      { id: 's2', trainNumber: '2153', from: today, until: addDays(today, 20), type: 'legacy', uid: 'sample-b', reportedByLabel: 'Sample Rider B.', reportedByVerified: false, createdAtMs: 3 },
      { id: 's3', trainNumber: '2153', from: today, until: addDays(today, 14), type: 'legacy', uid: 'sample-c', reportedByLabel: 'Sample Rider C.', reportedByVerified: false, createdAtMs: 2 },
      { id: 's4', trainNumber: '2153', from: today, until: addDays(today, 7), type: 'nextgen', uid: 'sample-d', reportedByLabel: 'Sample Rider D.', reportedByVerified: false, createdAtMs: 5 },
      { id: 's6', trainNumber: '2160', from: today, until: addDays(today, 21), type: 'nextgen', uid: 'sample-f', reportedByLabel: 'Sample Rider F.', reportedByVerified: false, createdAtMs: 2 },
      { id: 's7', trainNumber: '2160', from: today, until: addDays(today, 10), type: 'nextgen', uid: 'sample-g', reportedByLabel: 'Sample Rider G.', reportedByVerified: false, createdAtMs: 1 },
      { id: 's5', trainNumber: '2104', from: addDays(today, 10), until: addDays(today, 40), type: 'legacy', uid: 'sample-e', reportedByLabel: 'Sample Rider E.', reportedByVerified: false, createdAtMs: 1 }
    ];
  }

  function load() {
    if (loading) return loading;
    if (!sampleMode() && !(window.firebase && firebase.apps && firebase.apps.length)) return Promise.resolve(reports);
    loading = new Promise(function (resolve) {
      if (sampleMode()) { reports = sampleReports(); loaded = true; resolve(reports); return; }
      try {
        var fs = window.firebase && firebase.firestore ? firebase.firestore() : null;
        if (!fs) { loaded = true; resolve(reports); return; }
        var day = easternDate(new Date());
        var run = function () { return fs.collection(COLLECTION).where('until', '>=', day).limit(500).get(); };
        var read = (window.rrFsCache && window.rrFsCache.getPublicReports)
          ? window.rrFsCache.getPublicReports().then(function (b) {
              if (b && Array.isArray(b.acelaEquipment)) {
                var filtered = b.acelaEquipment.filter(function (row) {
                  return row && row.data && String(row.data.until || '') >= day;
                });
                return window.rrFsCache.snapFromRows(filtered);
              }
              return window.rrFsCache.query('acelaEquipment:' + day, window.rrFsCache.PUBLIC_TTL, run);
            })
          : ((window.rrFsCache && window.rrFsCache.query) ? window.rrFsCache.query('acelaEquipment:' + day, window.rrFsCache.PUBLIC_TTL, run) : run());
        read.then(function (snap) {
          reports = snap.docs.map(function (d) { var x = d.data() || {}; x.id = d.id; return x; });
          loaded = true; resolve(reports);
        }).catch(function (e) { console.warn('[acela-equip] load failed', e); loaded = true; resolve(reports); });
      } catch (e) { loaded = true; resolve(reports); }
    });
    return loading;
  }

  function reportAt(r) {
    return r.createdAt && r.createdAt.toMillis ? r.createdAt.toMillis() : (r.createdAtMs || 0);
  }

  function summarize(trainNumber, ymd) {
    var byUid = {};
    reports.forEach(function (r) {
      if (String(r.trainNumber) !== String(trainNumber)) return;
      if (!(r.from <= ymd && ymd <= r.until)) return;
      if (!TYPES[r.type]) return;
      var prev = byUid[r.uid];
      var at = reportAt(r);
      if (!prev || at >= prev.at) byUid[r.uid] = { type: r.type, at: at, r: r };
    });
    var counts = { nextgen: 0, legacy: 0 };
    var latest = { nextgen: null, legacy: null };
    Object.keys(byUid).forEach(function (u) {
      var v = byUid[u];
      counts[v.type]++;
      if (!latest[v.type] || v.at >= latest[v.type].at) latest[v.type] = v;
    });
    var total = counts.nextgen + counts.legacy;
    if (!total) return null;
    var top = counts.nextgen >= counts.legacy ? 'nextgen' : 'legacy';
    return { type: top, count: counts[top], total: total, tie: counts.nextgen === counts.legacy, counts: counts,
      latest: latest[top] ? latest[top].r : null };
  }

  function reporterHtml(r) {
    var name = String((r && r.reportedByLabel) || '').trim() || 'A Rider';
    try {
      if (typeof reporterNameWithBadgeHtml === 'function') {
        return reporterNameWithBadgeHtml(name, { uid: r && r.uid, verified: !!(r && r.reportedByVerified) });
      }
    } catch (_) {}
    return esc(name);
  }

  function sourceHtml(sum) {
    if (sum.tie) return esc('Riders Are Split, ' + sum.counts.nextgen + ' and ' + sum.counts.legacy);
    var others = sum.count - 1;
    var html = 'Reported by ' + reporterHtml(sum.latest);
    if (others > 0) html += ' and ' + others + (others === 1 ? ' Other' : ' Others');
    return html;
  }
  function splitText(sum) {
    if (sum.tie) return '';
    var other = sum.type === 'nextgen' ? 'legacy' : 'nextgen';
    var n = sum.counts[other];
    return n ? (n + (n === 1 ? ' Rider Says ' : ' Riders Say ') + TYPES[other]) : '';
  }

  // ---- Live map popup block (Acela trains) ----
  var unitByTrain = {};
  function popupBlockInner(num) {
    var today = easternDate(new Date());
    var sum = loaded ? summarize(num, today) : null;
    var unit = unitByTrain[num];
    var ts = unit && unit.trainsetInfo ? unit.trainsetInfo : null;
    var body;
    if (!loaded) {
      body = '<div class="acela-equip-pop-label">Reported Equipment</div><div class="acela-equip-pop-type is-empty">Checking Reports...</div>';
    } else if (sum) {
      var main = sum.tie ? 'NextGen or Legacy' : TYPES[sum.type];
      body = '<div class="acela-equip-pop-label">Reported Equipment</div>' +
        '<div class="acela-equip-pop-type" data-type="' + (sum.tie ? 'split' : sum.type) + '">' +
          (!sum.tie && sum.type === 'legacy' && !(ts && ts.family === 'acela-legacy') && window.rrAmtrakTrainsets && window.rrAmtrakTrainsets.legacyAcelaImg ? window.rrAmtrakTrainsets.legacyAcelaImg({ family: 'acela-legacy' }) : '') +
          esc(main) + '</div>' +
        '<div class="acela-equip-pop-src">' + sourceHtml(sum) + '</div>' +
        (splitText(sum) ? '<div class="acela-equip-pop-split">' + esc(splitText(sum)) + '</div>' : '');
    } else if (ts && ts.familyLabel) {
      var inferredType = ts.acelaEquipType || 'nextgen';
      body = '<div class="acela-equip-pop-label">Reported Equipment</div>' +
        '<div class="acela-equip-pop-type" data-type="' + esc(inferredType) + '">' + esc(ts.familyLabel) + '</div>';
    } else {
      body = '<div class="acela-equip-pop-label">Reported Equipment</div><div class="acela-equip-pop-type is-empty">No Reports Yet</div>';
    }
    if (unit && unit.unitHtml) body += unit.unitHtml;
    if (sampleMode()) body += '<div class="acela-equip-pop-sample"><span class="acela-equip-sample">Sample Data</span></div>';
    var safe = String(num).replace(/[^0-9]/g, '');
    return '<div class="loco-report-text">' + body + '</div>' +
      '<button type="button" class="popup-action-btn update-pairing-btn acela-equip-pop-btn" onclick="rrAcelaEquipReport(\'' + safe + '\')">Report Train</button>' +
      (unit && unit.onclick ? '<button type="button" class="acela-equip-pop-unit-link" onclick="' + esc(unit.onclick) + '">' + (unit.hasUnit ? 'Update Trainset / Unit' : 'Report Trainset / Unit') + '</button>' : '');
  }
  function popupHtml(num, route, unit) {
    num = String(num || '').trim();
    if (!num || !isAcela(num, route)) return '';
    if (unit && typeof unit === 'object') unitByTrain[num] = unit;
    if (!loaded) load().then(refreshPopups);
    return '<div class="loco-report-block acela-equip-pop" data-acela-train="' + esc(num) + '">' + popupBlockInner(num) + '</div>';
  }

  function isLegacyToday(num) {
    num = String(num || '').trim();
    if (!num) return false;
    if (!loaded) { load().then(refreshPopups); }
    var sum = loaded ? summarize(num, easternDate(new Date())) : null;
    if (sum && !sum.tie) return sum.type === 'legacy';
    // Fall back to the active trainset report if no acelaEquipment vote exists today.
    var u = unitByTrain[num];
    if (u && u.trainsetInfo && u.trainsetInfo.acelaEquipType) {
      return u.trainsetInfo.acelaEquipType === 'legacy';
    }
    return false;
  }

  function refreshPopups() {
    try { if (window.rrAcelaEquipRefreshIcons) window.rrAcelaEquipRefreshIcons(); } catch (_) {}
    document.querySelectorAll('.acela-equip-pop[data-acela-train]').forEach(function (n) {
      n.innerHTML = popupBlockInner(n.getAttribute('data-acela-train'));
    });
  }

  function currentUid() {
    try { return (window.firebase && firebase.auth && firebase.auth().currentUser && firebase.auth().currentUser.uid) || ''; } catch (_) { return ''; }
  }
  function requireSignIn() {
    if (currentUid()) return true;
    try { showNotification('Sign in to report Acela equipment.', 'error'); } catch (_) {}
    var b = document.getElementById('btn-google-signin');
    if (b) b.click();
    return false;
  }
  function reportFromPopup(num) {
    if (typeof window.openReportTrainModal === 'function') {
      window.openReportTrainModal({ agency: 'amtrak', trainNumber: String(num || '') });
      if (typeof window.rrAcelaEquipRefreshForm === 'function') window.rrAcelaEquipRefreshForm();
    }
  }

  // ---- Combined Trainset & Head-End Picker inside Report a Train ----
  function el(id) { return document.getElementById(id); }
  var chosenType = '';
  var chosenSetId = '';
  var chosenLeadingEnd = '';

  function tsApi() { return window.rrAmtrakTrainsets || null; }

  function ensureTrainsetPickerDom() {
    var locosList = el('report-locos-list');
    if (!locosList || !locosList.parentNode) return null;
    var wrap = el('rr-trainset-picker-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'rr-trainset-picker-wrap';
      wrap.hidden = true;
      wrap.innerHTML =
        '<div id="rr-trainset-acela-box" class="rr-trainset-box">' +
          '<p class="rr-trainset-box-title" id="rr-trainset-box-title">Combined Trainset &amp; Head End</p>' +
          '<label for="rr-trainset-select">Select Trainset</label>' +
          '<select id="rr-trainset-select" class="rr-trainset-select"><option value="">None / Enter individual unit below</option></select>' +
          '<div id="rr-headend-wrap" class="rr-headend-wrap" hidden>' +
            '<span class="rr-headend-label" id="rr-headend-label">Which End Is Leading? (Direction of Travel)</span>' +
            '<div class="rr-headend-choices" id="rr-headend-choices" role="group" aria-labelledby="rr-headend-label"></div>' +
          '</div>' +
          '<div id="rr-trainset-preview" class="rr-trainset-preview" hidden></div>' +
          '<button type="button" id="rr-trainset-clear" class="rr-trainset-clear" hidden>Clear Trainset Selection</button>' +
        '</div>';
      locosList.parentNode.insertBefore(wrap, locosList);
      var sel = el('rr-trainset-select');
      if (sel) {
        sel.addEventListener('change', function () {
          chosenSetId = String(sel.value || '').trim();
          chosenLeadingEnd = '';
          var api = tsApi();
          var set = api && chosenSetId ? api.byId(chosenSetId) : null;
          if (set) {
            if (set.acelaEquipType && isAcelaNumber(reportTrainNumber())) {
              setType(set.acelaEquipType, true);
            }
            if (set.endA && !set.endB) chosenLeadingEnd = 'endA';
            else if (set.endB && !set.endA) chosenLeadingEnd = 'endB';
          }
          renderHeadEndPicker();
        });
      }
      var clearBtn = el('rr-trainset-clear');
      if (clearBtn) {
        clearBtn.addEventListener('click', function () {
          chosenSetId = '';
          chosenLeadingEnd = '';
          if (sel) sel.value = '';
          renderHeadEndPicker();
        });
      }
    }
    return wrap;
  }

  function populateTrainsetSelect(acelaMode) {
    var sel = el('rr-trainset-select');
    var api = tsApi();
    if (!sel || !api) return;
    var groups = [];
    if (acelaMode) {
      if (!chosenType || chosenType === 'nextgen') {
        groups.push({ label: 'NextGen Acela (Avelia Liberty)', sets: api.listSets('acela-nextgen') });
      }
      if (!chosenType || chosenType === 'legacy') {
        groups.push({ label: 'Acela Legacy (1st Gen)', sets: api.listSets('acela-legacy') });
      }
    } else {
      groups.push({ label: 'Amtrak Airo Trainsets', sets: api.listSets('amtrak-airo') });
      groups.push({ label: 'NextGen Acela (Avelia Liberty)', sets: api.listSets('acela-nextgen') });
      groups.push({ label: 'Acela Legacy (1st Gen)', sets: api.listSets('acela-legacy') });
    }
    var html = '<option value="">' + (acelaMode ? 'Pick an Acela Set' : 'Pick a Combined Trainset (Airo / Acela, Optional)') + '</option>';
    groups.forEach(function (g) {
      var usable = g.sets.filter(function (s) { return s.endA || s.endB; });
      if (!usable.length) return;
      html += '<optgroup label="' + esc(g.label) + '">';
      usable.forEach(function (s) {
        var ends = [s.endA, s.endB].filter(Boolean).join(' / ');
        var statusTag = s.status && s.status !== 'active' ? (' · ' + s.status.replace(/_/g, ' ')) : '';
        var label = 'Set ' + s.setNumber + (ends ? (' (' + ends + ')') : '') + (s.service ? (' · ' + s.service) : '') + statusTag;
        html += '<option value="' + esc(s.id) + '"' + (s.id === chosenSetId ? ' selected' : '') + '>' + esc(label) + '</option>';
      });
      html += '</optgroup>';
    });
    sel.innerHTML = html;
    if (chosenSetId && !sel.querySelector('option[value="' + chosenSetId.replace(/"/g, '') + '"]')) {
      chosenSetId = '';
      chosenLeadingEnd = '';
    } else {
      sel.value = chosenSetId;
    }
  }

  function renderHeadEndPicker() {
    var api = tsApi();
    var set = api && chosenSetId ? api.byId(chosenSetId) : null;
    var hw = el('rr-headend-wrap');
    var choices = el('rr-headend-choices');
    var preview = el('rr-trainset-preview');
    var clearBtn = el('rr-trainset-clear');
    if (!hw || !choices || !preview) return;
    if (!set) {
      hw.hidden = true;
      preview.hidden = true;
      if (clearBtn) clearBtn.hidden = true;
      return;
    }
    if (clearBtn) clearBtn.hidden = false;
    var ends = [];
    if (set.endA) ends.push({ key: 'endA', num: set.endA, role: set.endARole, endLabel: set.endALabel, partner: set.endB });
    if (set.endB) ends.push({ key: 'endB', num: set.endB, role: set.endBRole, endLabel: set.endBLabel, partner: set.endA });
    hw.hidden = !ends.length;
    choices.innerHTML = ends.map(function (e) {
      var on = chosenLeadingEnd === e.key;
      return '<button type="button" class="rr-headend-btn' + (on ? ' is-on' : '') + '" data-end="' + e.key + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span class="rr-headend-btn-main">' + esc(e.role + ' ' + e.num + ' Leading') + '</span>' +
        '<span class="rr-headend-btn-sub">' + esc(e.endLabel + (e.partner ? (' · Trailing: ' + e.partner) : '')) + '</span>' +
        '</button>';
    }).join('');
    choices.querySelectorAll('.rr-headend-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        chosenLeadingEnd = btn.getAttribute('data-end') || '';
        renderHeadEndPicker();
      });
    });
    if (chosenLeadingEnd) {
      var lead = chosenLeadingEnd === 'endB' ? { num: set.endB, role: set.endBRole, label: set.endBLabel } : { num: set.endA, role: set.endARole, label: set.endALabel };
      var trail = chosenLeadingEnd === 'endB' ? { num: set.endA, role: set.endARole, label: set.endALabel } : { num: set.endB, role: set.endBRole, label: set.endBLabel };
      preview.hidden = false;
      preview.innerHTML = (window.rrAmtrakTrainsets && window.rrAmtrakTrainsets.legacyAcelaImg ? window.rrAmtrakTrainsets.legacyAcelaImg(set) : '') + '<strong>' + esc(set.familyLabel + ' · Set ' + set.setNumber) + '</strong><br>' +
        'Leading: <strong>' + esc(lead.role + ' ' + lead.num) + '</strong> (' + esc(lead.label) + ')' +
        (trail.num ? (' · Trailing: <strong>' + esc(trail.role + ' ' + trail.num) + '</strong>') : '');
    } else {
      preview.hidden = false;
      preview.innerHTML = (window.rrAmtrakTrainsets && window.rrAmtrakTrainsets.legacyAcelaImg ? window.rrAmtrakTrainsets.legacyAcelaImg(set) : '') + '<strong>' + esc(set.familyLabel + ' · Set ' + set.setNumber) + '</strong> — Pick which end is leading above.';
    }
  }

  function getTrainsetFormLocomotives() {
    var api = tsApi();
    if (!api || !chosenSetId) return null;
    var set = api.byId(chosenSetId);
    if (!set) return null;
    if (!chosenLeadingEnd) {
      return { error: 'Pick which end of ' + set.familyLabel + ' Set ' + set.setNumber + ' is leading.' };
    }
    return { locomotives: api.buildConsistLocomotives(set, chosenLeadingEnd), set: set, leadingEnd: chosenLeadingEnd };
  }

  function setType(t, keepSet) {
    chosenType = t;
    document.querySelectorAll('#rr-acela-equipment-fields .acela-equip-choice').forEach(function (b) {
      var on = b.getAttribute('data-type') === t;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (!keepSet && chosenSetId) {
      var api = tsApi();
      var set = api ? api.byId(chosenSetId) : null;
      if (set && t && set.acelaEquipType && set.acelaEquipType !== t) {
        chosenSetId = '';
        chosenLeadingEnd = '';
      }
    }
    var agency = String((el('report-agency') || {}).value || '').toLowerCase();
    if (agency === 'amtrak') {
      populateTrainsetSelect(reportTrainIsAcela());
      renderHeadEndPicker();
    }
  }

  function currentSummaryHtml(num) {
    if (!isAcelaNumber(num)) return '';
    var mine = reports.filter(function (r) { return String(r.trainNumber) === String(num) && TYPES[r.type]; })
      .sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : reportAt(b) - reportAt(a); });
    if (!mine.length) return '<p class="acela-equip-none">No reports yet for Acela ' + esc(num) + '. Yours would be the first.</p>';
    return '<p class="acela-equip-current-title">Reports for Acela ' + esc(num) + '</p><ul class="acela-equip-current">' +
      mine.slice(0, 6).map(function (r) {
        return '<li><span class="acela-equip-type" data-type="' + r.type + '">' + TYPES[r.type] + '</span> ' +
          esc(prettyDate(r.from)) + ' to ' + esc(prettyDate(r.until)) +
          ' <span class="acela-equip-by">by ' + reporterHtml(r) + '</span></li>';
      }).join('') + '</ul>';
  }

  function refreshFormSummary() {
    var box = el('rr-acela-equipment-summary');
    if (box) box.innerHTML = currentSummaryHtml(reportTrainNumber());
  }
  function reportTrainNumber() {
    // The visible search box holds the chosen or typed train number.
    var typed = String((el('report-train-number') || {}).value || '').trim();
    if (typed) return typed;
    return String((el('report-train-select') || {}).value || '').trim();
  }
  // Acela the same way the site detects it: the schedule label says Acela, or the number is 2100-2299.
  function reportTrainIsAcela() {
    var num = reportTrainNumber();
    if (!num) return false;
    if (isAcelaNumber(num)) return true;
    var sel = el('report-train-select');
    if (sel && sel.options) {
      for (var i = 0; i < sel.options.length; i++) {
        var o = sel.options[i];
        if (String(o.value || '').trim() === num && /acela/i.test(String(o.textContent || ''))) return true;
      }
    }
    return false;
  }
  // For Acela trains the individual equipment section (locomotive slots, "+ Add another
  // locomotive", and its hint) is hidden; only the Acela set + head end choice remains.
  function setOtherEquipmentHidden(hide) {
    // Acela never splits into sections, so the "Does this train split into sections?" block is hidden too.
    ['report-locos-list', 'report-add-loco-btn', 'report-train-hint', 'rr-train-section-fields'].forEach(function (id) {
      var node = id === 'rr-train-section-fields' ? document.querySelector('.rr-train-section-fields') : el(id);
      if (!node) return;
      if (hide) {
        if (!node.hasAttribute('data-rr-acela-prev-display')) node.setAttribute('data-rr-acela-prev-display', node.style.display || '');
        node.style.display = 'none';
        node.setAttribute('data-rr-acela-hidden', '1');
      } else if (node.getAttribute('data-rr-acela-hidden') === '1') {
        node.style.display = node.getAttribute('data-rr-acela-prev-display') || '';
        node.removeAttribute('data-rr-acela-prev-display');
        node.removeAttribute('data-rr-acela-hidden');
      }
    });
  }
  function refreshEquipmentFields() {
    var wrap = el('rr-acela-equipment-fields');
    var agency = String((el('report-agency') || {}).value || '').toLowerCase();
    var acelaActive = agency === 'amtrak' && reportTrainIsAcela();
    if (wrap) {
      // The older "Acela equipment (optional)" date-range / NextGen-Legacy section is retired;
      // Acela trains pick an Acela set instead. Existing acelaEquipment data is still read for popups and icons.
      wrap.hidden = true;
      if (!acelaActive) { setType('', true); }
      else {
        var today = easternDate(new Date());
        [el('rr-acela-equipment-from'), el('rr-acela-equipment-until')].forEach(function (input) {
          if (!input) return;
          input.min = today; input.max = addDays(today, MAX_DAYS_AHEAD);
          if (!input.value) input.value = today;
        });
        refreshFormSummary();
      }
    }
    var tsWrap = ensureTrainsetPickerDom();
    if (tsWrap) {
      var showTs = agency === 'amtrak' && !!tsApi();
      tsWrap.hidden = !showTs;
      if (showTs) {
        var title = el('rr-trainset-box-title');
        if (title) title.textContent = acelaActive ? 'Acela Trainset & Head End' : 'Combined Trainset & Head End (Airo / Acela)';
        populateTrainsetSelect(acelaActive);
        renderHeadEndPicker();
      } else {
        chosenSetId = '';
        chosenLeadingEnd = '';
      }
    }
    setOtherEquipmentHidden(acelaActive);
    var ph = el('rr-trainset-select');
    if (ph && acelaActive && ph.options && ph.options.length && ph.options[0].value === '') {
      ph.options[0].textContent = 'Pick an Acela Set';
    }
  }
  function resetEquipmentForm() {
    var today = easternDate(new Date());
    chosenSetId = '';
    chosenLeadingEnd = '';
    setType('', true);
    [el('rr-acela-equipment-from'), el('rr-acela-equipment-until')].forEach(function (input) {
      if (input) input.value = today;
    });
    var sel = el('rr-trainset-select');
    if (sel) sel.value = '';
    refreshEquipmentFields();
  }
  function prefillTrainset(setId, leadingEndKey) {
    ensureTrainsetPickerDom();
    chosenSetId = String(setId || '').trim();
    chosenLeadingEnd = String(leadingEndKey || '').trim();
    var api = tsApi();
    var set = api && chosenSetId ? api.byId(chosenSetId) : null;
    if (set && set.acelaEquipType && isAcelaNumber(reportTrainNumber())) {
      setType(set.acelaEquipType, true);
    }
    populateTrainsetSelect(isAcelaNumber(reportTrainNumber()));
    renderHeadEndPicker();
  }
  function getEquipmentFormData(agency, trainNumber) {
    // Retired section: never submit a date-range Acela equipment report from the form.
    return null;
    if (String(agency || '').toLowerCase() !== 'amtrak' || !isAcelaNumber(trainNumber) || !TYPES[chosenType]) return null;
    var from = String((el('rr-acela-equipment-from') || {}).value || '');
    var until = String((el('rr-acela-equipment-until') || {}).value || '');
    var today = easternDate(new Date());
    if (!from || !until) return { error: 'Choose the Acela equipment date range.' };
    if (from < today) return { error: 'Equipment reports can start today or later.' };
    if (until < from) return { error: 'Until must be on or after From.' };
    if (daysBetween(today, until) > MAX_DAYS_AHEAD) return { error: 'Equipment reports can reach up to ' + MAX_DAYS_AHEAD + ' days ahead.' };
    if (daysBetween(from, until) > MAX_SPAN_DAYS) return { error: 'One equipment report can cover up to ' + MAX_SPAN_DAYS + ' days.' };
    return { trainNumber: String(trainNumber).replace(/\D/g, ''), from: from, until: until, type: chosenType };
  }

  function showErr(msg) {
    var e = el('acela-equip-error');
    if (!e) return;
    e.textContent = msg || '';
    e.classList.toggle('show', !!msg);
  }

  function saveEquipmentReport(data) {
    if (!data || !TYPES[data.type]) return Promise.resolve(null);
    if (!requireSignIn()) return Promise.reject(new Error('Sign in to report Acela equipment.'));
    var num = String(data.trainNumber || '').replace(/\D/g, '');
    if (!isAcelaNumber(num)) return Promise.reject(new Error('Enter an Acela train number, like 2153.'));
    var from = String(data.from || '');
    var until = String(data.until || '');
    var today = easternDate(new Date());
    if (!from || !until) return Promise.reject(new Error('Choose the Acela equipment date range.'));
    if (from < today) return Promise.reject(new Error('Equipment reports can start today or later.'));
    if (until < from) return Promise.reject(new Error('Until must be on or after From.'));
    if (daysBetween(today, until) > MAX_DAYS_AHEAD) return Promise.reject(new Error('Equipment reports can reach up to ' + MAX_DAYS_AHEAD + ' days ahead.'));
    if (daysBetween(from, until) > MAX_SPAN_DAYS) return Promise.reject(new Error('One equipment report can cover up to ' + MAX_SPAN_DAYS + ' days.'));
    var label = 'A Rider', mode = 'first_initial', verified = false;
    try {
      if (typeof getCurrentReporterAttribution === 'function') {
        var attr = getCurrentReporterAttribution();
        if (attr) {
          label = String(attr.label || '').trim() || label;
          mode = attr.displayMode || mode;
          verified = !!attr.verified;
        }
      }
    } catch (_) {}
    var doc = {
      trainNumber: num, from: from, until: until, type: data.type,
      uid: currentUid(), reportedByLabel: label.slice(0, 120),
      reportedByDisplayMode: mode, reportedByVerified: verified,
      createdAt: sampleMode() ? null : firebase.firestore.FieldValue.serverTimestamp()
    };
    if (sampleMode()) {
      doc.id = 'sample-' + Date.now(); doc.createdAtMs = Date.now();
      reports.push(doc); refreshPopups(); refreshFormSummary();
      return Promise.resolve(doc);
    }
    return firebase.firestore().collection(COLLECTION).add(doc).then(function (ref) {
      doc.id = ref.id; doc.createdAtMs = Date.now();
      reports.push(doc);
      if (window.rrFsCache && window.rrFsCache.invalidate) window.rrFsCache.invalidate('acelaEquipment:');
      refreshPopups(); refreshFormSummary();
      return doc;
    });
  }

  function wireEmbeddedForm() {
    var wrap = el('rr-acela-equipment-fields');
    if (wrap && !wrap.__rrAcelaWired) {
      wrap.__rrAcelaWired = true;
      wrap.querySelectorAll('.acela-equip-choice').forEach(function (b) {
        b.addEventListener('click', function () {
          setType(chosenType === b.getAttribute('data-type') ? '' : b.getAttribute('data-type'));
        });
      });
    }
    ['report-agency', 'report-train-select', 'report-train-number', 'report-train-extra-btn'].forEach(function (id) {
      var node = el(id);
      if (!node || node.__rrAcelaWatch) return;
      node.__rrAcelaWatch = true;
      node.addEventListener('change', refreshEquipmentFields);
      node.addEventListener('input', refreshEquipmentFields);
      node.addEventListener('click', function () { setTimeout(refreshEquipmentFields, 0); });
    });
    if (window.rrAmtrakTrainsets && typeof window.rrAmtrakTrainsets.onReady === 'function') {
      window.rrAmtrakTrainsets.onReady(refreshEquipmentFields);
    }
  }

  // ---- MyTrips trip logging: Acela trips pick an Acela set instead of typing rolling stock ----
  var tripSetId = '';
  var tripLeadEnd = '';
  var tripSyncing = false;

  function tripSegmentIsAcela(card) {
    var rr = String(((card.querySelector('[data-seg-field="railroad"]') || {}).value) || '').toLowerCase();
    if (rr !== 'amtrak') return false;
    var line = card.querySelector('[data-seg-field="line"]');
    if (line) {
      if (String(line.value || '') === '40751') return true;
      var opt = line.options && line.selectedIndex >= 0 ? line.options[line.selectedIndex] : null;
      if (opt && /acela/i.test(String(opt.textContent || ''))) return true;
    }
    var train = String(((card.querySelector('[data-seg-field="train"]') || {}).value) || '').trim();
    return !!train && isAcelaNumber(train);
  }
  function tripIsAcela() {
    var cards = document.querySelectorAll('#trip-log-segments .trip-segment');
    for (var i = 0; i < cards.length; i++) if (tripSegmentIsAcela(cards[i])) return true;
    return false;
  }
  function tripStockLabel(set, leadKey) {
    var base = set.familyLabel + ' Set ' + set.setNumber;
    if (leadKey === 'endA' && set.endA) base += ' · Leading ' + set.endA;
    else if (leadKey === 'endB' && set.endB) base += ' · Leading ' + set.endB;
    return base.slice(0, 64);
  }
  function parseTripStock(text) {
    var m = String(text || '').trim().match(/^(NextGen Acela|Acela Legacy)\s+Set\s+(\d+)(?:\s+·\s+Leading\s+(\d+))?$/i);
    var api = tsApi();
    if (!m || !api) return null;
    var fam = /legacy/i.test(m[1]) ? 'acela-legacy' : 'acela-nextgen';
    var set = api.bySetNumber(m[2], fam);
    if (!set) return null;
    var lead = '';
    if (m[3]) {
      if (set.endA && String(set.endA) === String(parseInt(m[3], 10))) lead = 'endA';
      else if (set.endB && String(set.endB) === String(parseInt(m[3], 10))) lead = 'endB';
    }
    return { setId: set.id, lead: lead };
  }
  function ensureTripPickerDom() {
    var stock = el('trip-log-rolling-stock');
    if (!stock || !stock.parentNode) return null;
    var wrap = el('rr-trip-acela-set');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'rr-trip-acela-set';
      wrap.hidden = true;
      wrap.innerHTML =
        '<div class="rr-trainset-box">' +
          '<p class="rr-trainset-box-title">Acela Set &amp; Head End</p>' +
          '<label for="rr-trip-acela-set-select">Select Acela Set</label>' +
          '<select id="rr-trip-acela-set-select" class="rr-trainset-select"></select>' +
          '<div id="rr-trip-acela-headend-wrap" class="rr-headend-wrap" hidden>' +
            '<span class="rr-headend-label" id="rr-trip-acela-headend-label">Which End Is Leading? (Direction of Travel)</span>' +
            '<div class="rr-headend-choices" id="rr-trip-acela-headend" role="group" aria-labelledby="rr-trip-acela-headend-label"></div>' +
          '</div>' +
        '</div>';
      var label = stock.parentNode.querySelector('label[for="trip-log-rolling-stock"]');
      stock.parentNode.insertBefore(wrap, label || stock);
      el('rr-trip-acela-set-select').addEventListener('change', function () {
        tripSetId = String(this.value || '').trim();
        tripLeadEnd = '';
        var api = tsApi();
        var set = api && tripSetId ? api.byId(tripSetId) : null;
        if (set && set.endA && !set.endB) tripLeadEnd = 'endA';
        else if (set && set.endB && !set.endA) tripLeadEnd = 'endB';
        renderTripPicker();
        writeTripStock();
      });
    }
    return wrap;
  }
  function renderTripPicker() {
    var api = tsApi();
    var sel = el('rr-trip-acela-set-select');
    if (!api || !sel) return;
    var html = '<option value="">Pick an Acela Set</option>';
    [['acela-nextgen', 'NextGen Acela (Avelia Liberty)'], ['acela-legacy', 'Acela Legacy (1st Gen)']].forEach(function (g) {
      var sets = api.listSets(g[0]).filter(function (s) { return s.endA || s.endB; });
      if (!sets.length) return;
      html += '<optgroup label="' + esc(g[1]) + '">';
      sets.forEach(function (s) {
        var ends = [s.endA, s.endB].filter(Boolean).join(' / ');
        html += '<option value="' + esc(s.id) + '">Set ' + esc(s.setNumber) + (ends ? (' (' + esc(ends) + ')') : '') + '</option>';
      });
      html += '</optgroup>';
    });
    sel.innerHTML = html;
    sel.value = tripSetId;
    if (sel.value !== tripSetId) { tripSetId = ''; tripLeadEnd = ''; }
    var set = tripSetId ? api.byId(tripSetId) : null;
    var hw = el('rr-trip-acela-headend-wrap');
    var box = el('rr-trip-acela-headend');
    if (!hw || !box) return;
    hw.hidden = !set;
    if (!set) { box.innerHTML = ''; return; }
    var ends = [];
    if (set.endA) ends.push({ key: 'endA', num: set.endA, role: set.endARole, label: set.endALabel, partner: set.endB });
    if (set.endB) ends.push({ key: 'endB', num: set.endB, role: set.endBRole, label: set.endBLabel, partner: set.endA });
    var legacyTripImg = window.rrAmtrakTrainsets && window.rrAmtrakTrainsets.legacyAcelaImg ? window.rrAmtrakTrainsets.legacyAcelaImg(set) : '';
    box.innerHTML = ends.map(function (e) {
      var on = tripLeadEnd === e.key;
      return '<button type="button" class="rr-headend-btn' + (on ? ' is-on' : '') + '" data-end="' + e.key + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span class="rr-headend-btn-main">' + legacyTripImg + esc(e.role + ' ' + e.num + ' Leading') + '</span>' +
        '<span class="rr-headend-btn-sub">' + esc(e.label + (e.partner ? (' · Trailing: ' + e.partner) : '')) + '</span></button>';
    }).join('');
    box.querySelectorAll('.rr-headend-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        tripLeadEnd = btn.getAttribute('data-end') || '';
        renderTripPicker();
        writeTripStock();
      });
    });
  }
  function writeTripStock() {
    var stock = el('trip-log-rolling-stock');
    var api = tsApi();
    if (!stock || !api) return;
    var set = tripSetId ? api.byId(tripSetId) : null;
    tripSyncing = true;
    stock.value = set ? tripStockLabel(set, tripLeadEnd) : '';
    tripSyncing = false;
  }
  function refreshTripAcelaSet() {
    var stock = el('trip-log-rolling-stock');
    if (!stock) return;
    var wrap = ensureTripPickerDom();
    if (!wrap) return;
    var label = stock.parentNode.querySelector('label[for="trip-log-rolling-stock"]');
    var active = !!tsApi() && tripIsAcela();
    if (active) {
      if (wrap.hidden) {
        // Entering Acela mode: restore a saved set label when editing, otherwise start empty.
        var parsed = parseTripStock(stock.value);
        tripSetId = parsed ? parsed.setId : '';
        tripLeadEnd = parsed ? parsed.lead : '';
        if (!parsed) {
          stock.setAttribute('data-rr-prev-stock', stock.value || '');
          tripSyncing = true; stock.value = ''; tripSyncing = false;
        }
      }
      wrap.hidden = false;
      stock.hidden = true;
      if (label) label.hidden = true;
      renderTripPicker();
    } else {
      if (!wrap.hidden) {
        wrap.hidden = true;
        if (stock.hasAttribute('data-rr-prev-stock')) {
          tripSyncing = true; stock.value = stock.getAttribute('data-rr-prev-stock') || ''; tripSyncing = false;
          stock.removeAttribute('data-rr-prev-stock');
        }
        tripSetId = ''; tripLeadEnd = '';
      }
      stock.hidden = false;
      if (label) label.hidden = false;
    }
  }
  function wireTripAcelaSet() {
    var root = el('trip-log-segments');
    if (!root || root.__rrTripAcelaWired) return;
    root.__rrTripAcelaWired = true;
    var later = function () { setTimeout(refreshTripAcelaSet, 0); };
    root.addEventListener('change', later);
    root.addEventListener('input', later);
    root.addEventListener('click', later);
    new MutationObserver(later).observe(root, { childList: true, subtree: true });
    var stock = el('trip-log-rolling-stock');
    if (stock) stock.addEventListener('input', function () {
      // Editing an existing trip fills rolling stock programmatically or by typing.
      if (tripSyncing) return;
      var wrap = el('rr-trip-acela-set');
      if (wrap && !wrap.hidden) {
        var parsed = parseTripStock(stock.value);
        tripSetId = parsed ? parsed.setId : '';
        tripLeadEnd = parsed ? parsed.lead : '';
        renderTripPicker();
      }
    });
    if (tsApi() && typeof tsApi().onReady === 'function') tsApi().onReady(refreshTripAcelaSet);
    refreshTripAcelaSet();
  }

  window.rrAcelaEquipRefreshForm = refreshEquipmentFields;
  window.rrAcelaEquipReportTrainIsAcela = reportTrainIsAcela;
  window.rrAcelaEquipTrainsetChosen = function () { return !!chosenSetId; };
  window.rrAcelaEquipResetForm = resetEquipmentForm;
  window.rrAcelaEquipPrefillTrainset = prefillTrainset;
  window.rrTrainsetGetFormLocomotives = getTrainsetFormLocomotives;
  window.rrAcelaEquipPopupHtml = popupHtml;
  window.rrAcelaEquipReport = reportFromPopup;
  window.rrAcelaEquipGetFormData = getEquipmentFormData;
  window.rrAcelaEquipSave = saveEquipmentReport;
  window.rrAcelaEquipSummarize = summarize;
  window.rrAcelaEquipIsLegacy = isLegacyToday;
  window.rrAcelaEquipSampleMode = sampleMode;
  window.rrAcelaEquipLoad = load;

  function wireAllForms() { wireEmbeddedForm(); wireTripAcelaSet(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireAllForms);
  else wireAllForms();
  load().then(refreshPopups);
})();
