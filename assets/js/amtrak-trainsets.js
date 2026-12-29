/* Amtrak combined trainsets (NextGen Acela / Avelia Liberty, Acela Legacy, Amtrak Airo).
   Models each trainset as a set ID + ordered consist with two ends (power car / power car, or
   locomotive / cab car), resolves head-end / trailing-end reporting, avoids GE P42DC and
   Caltrans number collisions on Acela trains, and merges admin equipmentRoster trainset overrides. */
(function (root) {
  'use strict';
  var DATA_URL = '/assets/data/amtrak-trainsets.json?v=05ee4967a5';
  var FAMILIES = Object.create(null);
  var SETS = [];
  var SETS_BY_ID = Object.create(null);
  var OVERRIDES = Object.create(null);
  var READY_LISTENERS = [];

  function normNum(v) {
    var s = String(v == null ? '' : v).trim().toUpperCase().replace(/^[#]+/, '');
    if (/^\d+$/.test(s)) return String(parseInt(s, 10));
    return s;
  }

  function isAcelaTrainNumber(n) {
    var v = parseInt(String(n || '').replace(/\D/g, ''), 10);
    return v >= 2100 && v <= 2299;
  }

  function isCaltransContext(ctx) {
    if (!ctx) return false;
    var text = String(ctx.route || '') + ' ' + String(ctx.locoType || '') + ' ' + String(ctx.unitName || '') + ' ' + String(ctx.paint || '');
    return /caltrans|surfliner|capitol corridor|san joaquin|f59phi|sc-?44/i.test(text);
  }

  function isAcelaContext(ctx) {
    if (!ctx) return false;
    if (ctx.isAcela === true) return true;
    if (isAcelaTrainNumber(ctx.trainNumber)) return true;
    var text = String(ctx.route || '') + ' ' + String(ctx.family || '') + ' ' + String(ctx.locoType || '') + ' ' + String(ctx.unitName || '');
    return /acela|avelia|nextgen|next-gen/i.test(text);
  }

  function isCaltransOverlapNumber(numStr) {
    var n = parseInt(numStr, 10);
    if (!Number.isFinite(n)) return false;
    return (n >= 2001 && n <= 2015) || (n >= 2101 && n <= 2124);
  }

  function normalizeFamilyKey(raw) {
    var s = String(raw || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
    if (!s) return '';
    if (s === 'nextgen' || s === 'acela-nextgen' || s === 'avelia' || s === 'avelia-liberty' || s === 'nextgen-acela') return 'acela-nextgen';
    if (s === 'legacy' || s === 'acela-legacy' || s === 'original-acela' || s === 'acela-1st-gen' || s === 'acela-express') return 'acela-legacy';
    if (s === 'airo' || s === 'amtrak-airo' || s === 'siemens-airo') return 'amtrak-airo';
    return s;
  }

  function hydrateSet(raw) {
    var famKey = normalizeFamilyKey(raw.family);
    var fam = FAMILIES[famKey] || {
      id: famKey || 'trainset',
      label: famKey === 'acela-nextgen' ? 'NextGen Acela' : famKey === 'acela-legacy' ? 'Acela Legacy' : famKey === 'amtrak-airo' ? 'Amtrak Airo' : 'Amtrak Trainset',
      shortLabel: famKey === 'acela-nextgen' ? 'NextGen' : famKey === 'acela-legacy' ? 'Legacy' : famKey === 'amtrak-airo' ? 'Airo' : 'Trainset',
      detail: '',
      acelaEquipType: famKey === 'acela-nextgen' ? 'nextgen' : famKey === 'acela-legacy' ? 'legacy' : '',
      iconUrl: famKey === 'amtrak-airo' ? '/assets/alc42-phase7.png' : '/assets/amtrak-acela.png',
      color: famKey === 'amtrak-airo' ? '#07093e' : '#00B3E3',
      endALabel: famKey === 'amtrak-airo' ? 'Locomotive End' : 'First Class End',
      endBLabel: famKey === 'amtrak-airo' ? 'Cab Car End' : 'Business Class End',
      endARole: famKey === 'amtrak-airo' ? 'ALC-42E Locomotive' : 'Power Car',
      endBRole: famKey === 'amtrak-airo' ? 'Cab Car' : 'Power Car',
      coachSummary: ''
    };
    var setNum = Number(raw.setNumber || 0) || String(raw.setNumber || '').trim();
    var id = String(raw.id || (famKey + '-' + setNum)).trim();
    return {
      id: id,
      family: famKey,
      familyInfo: fam,
      familyLabel: fam.label,
      shortLabel: fam.shortLabel,
      detail: fam.detail || '',
      acelaEquipType: fam.acelaEquipType || '',
      iconUrl: String(raw.iconUrl || fam.iconUrl || '/assets/amtrak-acela.png'),
      color: fam.color || '#00B3E3',
      setNumber: setNum,
      service: String(raw.service || '').trim(),
      endA: normNum(raw.endA),
      endB: normNum(raw.endB),
      endALabel: String(raw.endALabel || fam.endALabel || 'End A'),
      endBLabel: String(raw.endBLabel || fam.endBLabel || 'End B'),
      endARole: String(raw.endARole || fam.endARole || 'Power Car'),
      endBRole: String(raw.endBRole || fam.endBRole || 'Power Car'),
      coaches: Array.isArray(raw.coaches) ? raw.coaches.map(normNum).filter(Boolean) : [],
      status: String(raw.status || 'active').trim(),
      note: String(raw.note || '').trim(),
      active: raw.active !== false
    };
  }

  function rebuildIndex() {
    SETS_BY_ID = Object.create(null);
    SETS.forEach(function (s) {
      if (s && s.id && s.active !== false) SETS_BY_ID[s.id] = s;
    });
  }

  function loadData(data) {
    FAMILIES = Object.create(null);
    SETS = [];
    if (data && data.families) {
      Object.keys(data.families).forEach(function (k) {
        FAMILIES[k] = data.families[k];
      });
    }
    ((data && data.sets) || []).forEach(function (raw) {
      var s = hydrateSet(raw);
      SETS.push(s);
    });
    // Re-apply any Firestore overrides that arrived before JSON finished loading.
    Object.keys(OVERRIDES).forEach(function (k) {
      applyRosterOverride(OVERRIDES[k], true);
    });
    rebuildIndex();
    READY_LISTENERS.splice(0).forEach(function (fn) { try { fn(); } catch (_) {} });
    return SETS;
  }

  function applyRosterOverride(doc, skipStore) {
    if (!doc || typeof doc !== 'object') return;
    var kind = String(doc.type || '').trim().toLowerCase();
    if (kind !== 'trainset') return;
    var rr = String(doc.railroad || doc.agency || '').trim().toLowerCase();
    if (rr && rr !== 'amtrak') return;
    var famKey = normalizeFamilyKey(doc.trainsetFamily || doc.locoType || doc.equipmentSubtype || '');
    if (!famKey) {
      var idTxt = String(doc.id || doc.name || '').toLowerCase();
      if (/nextgen|avelia/.test(idTxt)) famKey = 'acela-nextgen';
      else if (/legacy|original/.test(idTxt)) famKey = 'acela-legacy';
      else if (/airo/.test(idTxt)) famKey = 'amtrak-airo';
    }
    if (!famKey) return;
    var setNum = doc.setNumber != null && String(doc.setNumber).trim() !== ''
      ? (Number(doc.setNumber) || String(doc.setNumber).trim())
      : (parseInt(String(doc.id || '').replace(/\D/g, ''), 10) || String(doc.id || '').trim());
    var setId = String(doc.setId || (famKey + '-' + setNum)).trim();
    if (!skipStore) OVERRIDES[setId] = doc;
    var existingIdx = SETS.findIndex(function (s) { return s.id === setId; });
    if (doc.active === false) {
      if (existingIdx >= 0) SETS[existingIdx].active = false;
      rebuildIndex();
      return;
    }
    var base = existingIdx >= 0 ? SETS[existingIdx] : {};
    var coaches = Array.isArray(doc.coaches)
      ? doc.coaches
      : (typeof doc.coaches === 'string' && doc.coaches.trim() ? doc.coaches.split(/[\s,;]+/) : (base.coaches || []));
    var merged = hydrateSet({
      id: setId,
      family: famKey,
      setNumber: setNum,
      service: doc.service || base.service || '',
      endA: doc.endA != null && String(doc.endA).trim() !== '' ? doc.endA : (base.endA || ''),
      endB: doc.endB != null && String(doc.endB).trim() !== '' ? doc.endB : (base.endB || ''),
      coaches: coaches,
      status: doc.status || base.status || 'active',
      note: doc.paint || doc.notes || doc.note || base.note || '',
      iconUrl: doc.iconUrl || base.iconUrl || '',
      active: true
    });
    if (existingIdx >= 0) SETS[existingIdx] = merged;
    else SETS.push(merged);
    rebuildIndex();
  }

  function listSets(family) {
    var famKey = family ? normalizeFamilyKey(family) : '';
    return SETS.filter(function (s) {
      return s.active !== false && (!famKey || s.family === famKey);
    });
  }

  function byId(id) {
    return SETS_BY_ID[String(id || '').trim()] || null;
  }

  function bySetNumber(setNumber, family) {
    var numStr = normNum(setNumber);
    if (!numStr) return null;
    var famKey = family ? normalizeFamilyKey(family) : '';
    var matches = SETS.filter(function (s) {
      return s.active !== false && normNum(s.setNumber) === numStr && (!famKey || s.family === famKey);
    });
    if (!matches.length) return null;
    // Prefer active NextGen if no family specified
    if (!famKey && matches.length > 1) {
      var ng = matches.find(function (m) { return m.family === 'acela-nextgen'; });
      if (ng) return ng;
    }
    return matches[0];
  }

  function makeEndMatch(set, endKey) {
    var isA = endKey === 'endA';
    var unitId = isA ? set.endA : set.endB;
    var partnerId = isA ? set.endB : set.endA;
    return {
      set: set,
      family: set.family,
      familyLabel: set.familyLabel,
      shortLabel: set.shortLabel,
      setNumber: set.setNumber,
      endKey: endKey,
      unitId: unitId,
      partnerId: partnerId,
      endLabel: isA ? set.endALabel : set.endBLabel,
      endRole: isA ? set.endARole : set.endBRole,
      partnerLabel: isA ? set.endBLabel : set.endALabel,
      partnerRole: isA ? set.endBRole : set.endARole,
      iconUrl: set.iconUrl,
      ambiguousWithCaltrans: isCaltransOverlapNumber(unitId)
    };
  }

  function byUnit(unitNumber, ctx) {
    var num = normNum(unitNumber);
    if (!num) return null;
    if (ctx && isCaltransContext(ctx) && !isAcelaContext(ctx) && isCaltransOverlapNumber(num)) {
      return null;
    }
    var famFilter = ctx && ctx.family ? normalizeFamilyKey(ctx.family) : '';
    for (var i = 0; i < SETS.length; i++) {
      var s = SETS[i];
      if (s.active === false) continue;
      if (famFilter && s.family !== famFilter) continue;
      if (s.endA && s.endA === num) return makeEndMatch(s, 'endA');
      if (s.endB && s.endB === num) return makeEndMatch(s, 'endB');
    }
    return null;
  }

  function search(query, opts) {
    opts = opts || {};
    var q = String(query || '').trim().toLowerCase();
    var famKey = opts.family ? normalizeFamilyKey(opts.family) : '';
    var limit = opts.limit > 0 ? opts.limit : 20;
    var pool = listSets(famKey);
    var scored = [];
    pool.forEach(function (s) {
      if (!s.endA && !s.endB && opts.requireEnds) return;
      var setStr = String(s.setNumber);
      var label = (s.familyLabel + ' set ' + setStr + ' ' + s.endA + ' ' + s.endB + ' ' + s.service).toLowerCase();
      var rank = 99;
      if (!q) {
        rank = s.status === 'active' ? 1 : 2;
      } else if (s.endA === q || s.endB === q) {
        rank = 0;
      } else if (setStr === q || ('set ' + setStr) === q || ('set' + setStr) === q) {
        rank = 1;
      } else if ((s.endA && s.endA.indexOf(q) === 0) || (s.endB && s.endB.indexOf(q) === 0)) {
        rank = 2;
      } else if (label.indexOf(q) >= 0) {
        rank = 3;
      } else {
        return;
      }
      scored.push({ set: s, rank: rank, activeRank: s.status === 'active' ? 0 : 1 });
    });
    scored.sort(function (a, b) {
      return a.rank - b.rank || a.activeRank - b.activeRank || (Number(a.set.setNumber) - Number(b.set.setNumber));
    });
    return scored.slice(0, limit).map(function (x) { return x.set; });
  }

  function formatEndShort(role, unitId) {
    if (!unitId) return '';
    return role + ' ' + unitId;
  }

  function buildConsistLocomotives(setOrId, leadingEndOrUnit) {
    var set = typeof setOrId === 'string' ? byId(setOrId) : setOrId;
    if (!set) return [];
    var leadKey = 'endA';
    var sel = String(leadingEndOrUnit || '').trim();
    if (sel === 'endB' || (set.endB && normNum(sel) === set.endB)) leadKey = 'endB';
    else if (sel === 'endA' || (set.endA && normNum(sel) === set.endA)) leadKey = 'endA';

    var lead = makeEndMatch(set, leadKey);
    var trail = makeEndMatch(set, leadKey === 'endA' ? 'endB' : 'endA');
    var out = [];
    if (lead.unitId) {
      out.push({
        locomotiveId: lead.unitId,
        locoType: String(set.familyLabel).slice(0, 32),
        unitName: (set.familyLabel + ' Set ' + set.setNumber + ' · ' + lead.endRole + ' ' + lead.unitId).slice(0, 120),
        locoIconUrl: set.iconUrl || '/assets/amtrak-acela.png',
        specialOverride: true,
        customLoco: false,
        consistPosition: 'leading'
      });
    }
    if (trail.unitId) {
      out.push({
        locomotiveId: trail.unitId,
        locoType: String(set.familyLabel).slice(0, 32),
        unitName: (set.familyLabel + ' Set ' + set.setNumber + ' · ' + trail.endRole + ' ' + trail.unitId).slice(0, 120),
        locoIconUrl: set.iconUrl || '/assets/amtrak-acela.png',
        specialOverride: true,
        customLoco: false,
        consistPosition: 'trailing'
      });
    }
    return out;
  }

  function detectFromReport(rep) {
    if (!rep || typeof rep !== 'object') return null;
    var agency = String(rep.agency || '').trim().toLowerCase();
    if (agency && agency !== 'amtrak') return null;
    var trainNum = String(rep.trainNumber || '').trim();
    var ctx = {
      trainNumber: trainNum,
      isAcela: isAcelaTrainNumber(trainNum),
      locoType: String(rep.locoType || ''),
      unitName: String(rep.unitName || '')
    };
    var locos = Array.isArray(rep.locomotives) && rep.locomotives.length
      ? rep.locomotives
      : [
          rep.locomotiveId ? { locomotiveId: rep.locomotiveId, locoType: rep.locoType, unitName: rep.unitName, consistPosition: 'leading' } : null,
          rep.locomotiveId2 ? { locomotiveId: rep.locomotiveId2, locoType: rep.locoType2, unitName: rep.unitName2, consistPosition: 'trailing' } : null
        ].filter(Boolean);

    if (!locos.length) return null;

    // 1. Try matching any reported unit ID against known trainset power cars / locos / cab cars.
    var matched = null;
    var leadingMatch = null;
    var trailingMatch = null;
    for (var i = 0; i < locos.length; i++) {
      var L = locos[i];
      if (!L || !L.locomotiveId) continue;
      var m = byUnit(L.locomotiveId, Object.assign({}, ctx, { locoType: L.locoType || ctx.locoType, unitName: L.unitName || ctx.unitName }));
      if (!m) continue;
      if (!matched) matched = m;
      var pos = String(L.consistPosition || '').toLowerCase();
      if (pos === 'leading' && !leadingMatch) leadingMatch = m;
      else if (pos === 'trailing' && !trailingMatch) trailingMatch = m;
      else if (!leadingMatch && i === 0) leadingMatch = m;
      else if (!trailingMatch && i > 0) trailingMatch = m;
    }

    if (matched) {
      var lead = leadingMatch || matched;
      var trailKey = lead.endKey === 'endA' ? 'endB' : 'endA';
      var trail = (trailingMatch && trailingMatch.set.id === lead.set.id) ? trailingMatch : makeEndMatch(lead.set, trailKey);
      var set = lead.set;
      return {
        set: set,
        family: set.family,
        familyLabel: set.familyLabel,
        shortLabel: set.shortLabel,
        acelaEquipType: set.acelaEquipType,
        setNumber: set.setNumber,
        leadingEndKey: lead.endKey,
        leadingUnit: lead.unitId,
        leadingRole: lead.endRole,
        leadingEndLabel: lead.endLabel,
        trailingUnit: trail.unitId,
        trailingRole: trail.endRole,
        trailingEndLabel: trail.endLabel,
        iconUrl: set.iconUrl,
        summaryLabel: 'Set ' + set.setNumber + (lead.unitId ? (' · Leading: ' + lead.endRole + ' ' + lead.unitId) : ''),
        fullLabel: set.familyLabel + ' · Set ' + set.setNumber + (lead.unitId ? (' · Leading: ' + lead.endRole + ' ' + lead.unitId) : ''),
        correctedFromP42: false
      };
    }

    // 2. Existing-data display fix: if an Acela train (2100-2299) has a report saved as
    //    GE P42DC #1..28 (because entering a trainset number previously matched P42 1-207),
    //    correct it in display logic without modifying Firestore.
    if (ctx.isAcela) {
      var firstId = normNum(locos[0] && locos[0].locomotiveId);
      var num = parseInt(firstId, 10);
      if (Number.isFinite(num) && num >= 1 && num <= 28) {
        var famHint = /legacy|original/i.test(String(rep.unitName || '') + ' ' + String(rep.locoType || '')) ? 'acela-legacy' : 'acela-nextgen';
        var inferredSet = bySetNumber(num, famHint) || bySetNumber(num, 'acela-legacy');
        if (inferredSet) {
          return {
            set: inferredSet,
            family: inferredSet.family,
            familyLabel: inferredSet.familyLabel,
            shortLabel: inferredSet.shortLabel,
            acelaEquipType: inferredSet.acelaEquipType,
            setNumber: inferredSet.setNumber,
            leadingEndKey: '',
            leadingUnit: '',
            leadingRole: inferredSet.endARole,
            leadingEndLabel: '',
            trailingUnit: '',
            trailingRole: inferredSet.endBRole,
            trailingEndLabel: '',
            iconUrl: inferredSet.iconUrl,
            summaryLabel: 'Set ' + inferredSet.setNumber + (inferredSet.endA && inferredSet.endB ? (' (' + inferredSet.endA + ' / ' + inferredSet.endB + ')') : ''),
            fullLabel: inferredSet.familyLabel + ' · Set ' + inferredSet.setNumber,
            correctedFromP42: /p42/i.test(String(locos[0].locoType || rep.locoType || ''))
          };
        }
      }
    }
    return null;
  }

  function formatOptionLabel(set) {
    if (!set) return '';
    var ends = [set.endA, set.endB].filter(Boolean).join(' / ');
    return set.familyLabel + ' Set ' + set.setNumber + (ends ? (' (' + ends + ')') : '');
  }

  // Original Legacy Acela artwork (display only). Saved report icon paths stay unchanged
  // because Firestore report rules require existing /assets/ PNG paths.
  var LEGACY_ACELA_DISPLAY_ICON = 'data:image/png;base64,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';
  function defaultAcelaIcon(url) {
    var u = String(url == null ? '' : url).trim();
    return !u || u === LEGACY_ACELA_DISPLAY_ICON ||
      /^(?:(?:https?:)?\/\/(?:www\.)?railroadradar\.com)?\/?assets\/amtrak-acela\.png(?:[?#].*)?$/i.test(u);
  }
  function legacyAcelaIcon(set, currentUrl, unitId) {
    if (!set || set.family !== 'acela-legacy') return '';
    if (!defaultAcelaIcon(set.iconUrl) || !defaultAcelaIcon(currentUrl)) return '';
    var id = String(unitId == null ? '' : unitId).trim();
    if (id) {
      try {
        var equip = typeof root.rrEquipmentLocoLookup === 'function' ? root.rrEquipmentLocoLookup('amtrak', id) : null;
        if (equip && equip.iconUrl && !defaultAcelaIcon(equip.iconUrl)) return '';
      } catch (_) {}
    }
    return LEGACY_ACELA_DISPLAY_ICON;
  }
  function legacyAcelaIconForReport(rep, loco, currentUrl) {
    var ts = detectFromReport(rep);
    if (!ts || ts.family !== 'acela-legacy') return '';
    var id = String((loco && (loco.locomotiveId || loco.id)) || (!loco && rep.locomotiveId) || '').trim();
    if (ts.correctedFromP42 || (!ts.leadingUnit && !ts.trailingUnit)) {
      var old = String(currentUrl == null ? '' : currentUrl).trim();
      if (/^\/?assets\/amtrak-p42(?:-front\.jpg|\.svg)(?:[?#].*)?$/i.test(old)) currentUrl = '';
      return legacyAcelaIcon(ts.set, currentUrl, '');
    }
    if (id) {
      var n = normNum(id);
      if (n !== ts.set.endA && n !== ts.set.endB) return '';
    }
    return legacyAcelaIcon(ts.set, currentUrl, id);
  }
  function legacyAcelaImg(set, currentUrl, unitId) {
    var icon = legacyAcelaIcon(set, currentUrl, unitId);
    if (!icon) return '';
    return '<img class="rr-acela-legacy-icon" src="' + icon + '" alt="Acela Legacy" width="32" height="32" style="display:inline-block;width:32px;height:32px;object-fit:contain;vertical-align:middle;margin-right:6px;">';
  }

  var api = {
    legacyAcelaDisplayIcon: LEGACY_ACELA_DISPLAY_ICON,
    legacyAcelaIcon: legacyAcelaIcon,
    legacyAcelaIconForReport: legacyAcelaIconForReport,
    legacyAcelaImg: legacyAcelaImg,
    loadData: loadData,
    applyRosterOverride: applyRosterOverride,
    listSets: listSets,
    byId: byId,
    bySetNumber: bySetNumber,
    byUnit: byUnit,
    search: search,
    buildConsistLocomotives: buildConsistLocomotives,
    detectFromReport: detectFromReport,
    formatOptionLabel: formatOptionLabel,
    formatEndShort: formatEndShort,
    isAcelaTrainNumber: isAcelaTrainNumber,
    isAcelaContext: isAcelaContext,
    isCaltransContext: isCaltransContext,
    isCaltransOverlapNumber: isCaltransOverlapNumber,
    normalizeFamilyKey: normalizeFamilyKey,
    onReady: function (fn) {
      if (SETS.length) { try { fn(); } catch (_) {} return; }
      READY_LISTENERS.push(fn);
    }
  };

  root.rrAmtrakTrainsets = api;
  root.rrAmtrakTrainsetsReady = typeof fetch === 'function'
    ? fetch(DATA_URL, { credentials: 'same-origin' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (data) { return loadData(data); })
        .catch(function (e) { console.warn('[amtrak trainsets] load failed', e); return SETS; })
    : Promise.resolve(SETS);
})(typeof window !== 'undefined' ? window : globalThis);
