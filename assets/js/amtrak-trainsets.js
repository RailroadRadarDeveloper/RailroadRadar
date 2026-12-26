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

  var api = {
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
