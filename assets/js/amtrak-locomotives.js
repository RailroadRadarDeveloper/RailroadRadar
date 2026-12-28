/* Amtrak locomotive roster search for the Report a Train form.
   Expands the published series into searchable unit numbers and overlays named special-paint units.
   Delegates Acela Legacy, NextGen Acela, and Amtrak Airo power cars/cab cars to rrAmtrakTrainsets
   so trainsets never fall back to GE P42DC or collide with Caltrans units on Acela trains. */
(function(root){
  'use strict';
  var URL='/assets/data/amtrak-locomotives.json?v=65a74ed7ac';
  var byKey=Object.create(null),list=[];
  function keys(raw){
    var s=String(raw==null?'':raw).trim().toUpperCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim();
    if(!s)return [];
    var out=[s],compact=s.replace(/\s+/g,'');
    if(out.indexOf(compact)===-1)out.push(compact);
    if(/^\d+$/.test(compact)){var n=String(parseInt(compact,10));if(out.indexOf(n)===-1)out.push(n);}
    return out;
  }
  // Old roster records and saved reports can still point at the previous P42 picture.
  // Show the new P42 icon for those, without changing anything stored.
  function rrLegacyP42Icon(url) {
    if (typeof url !== 'string' || url.indexOf('amtrak-p42-front.jpg') === -1) return url;
    return /^(?:(?:https?:)?\/\/(?:www\.)?railroadradar\.com)?\/?assets\/amtrak-p42-front\.jpg(?:[?#].*)?$/i.test(url.trim())
      ? '/assets/amtrak-p42.svg' : url;
  }
  function add(row){
    if(!row||row.number==null)return;
    // Special and heritage P42 units keep the previous P42 picture, so the old-path rule skips them.
    var keepOld=!!row.special&&/P42/i.test(String(row.type||''));
    var entry={number:String(row.number).trim(),type:String(row.type||'').trim(),paint:String(row.paint||'').trim(),iconUrl:keepOld?String(row.iconUrl||'').trim():rrLegacyP42Icon(String(row.iconUrl||'').trim()),special:!!row.special};
    if(!entry.number)return;
    var existing=list.find(function(x){return x.number===entry.number;});
    if(existing){Object.assign(existing,entry);return;}
    list.push(entry);
  }
  function index(data){
    byKey=Object.create(null);list=[];
    var specials=Object.create(null);
    (data&&data.specialUnits||[]).forEach(function(s){if(s&&s.id!=null)specials[String(s.id)] = s;});
    (data&&data.series||[]).forEach(function(series){
      var nums=[];
      (series.numbers||[]).forEach(function(n){nums.push(String(n));});
      (series.ranges||[]).forEach(function(range){
        var lo=Number(range[0]),hi=Number(range[1]);
        if(!Number.isFinite(lo)||!Number.isFinite(hi))return;
        for(var n=Math.min(lo,hi);n<=Math.max(lo,hi);n++)nums.push(String(n));
      });
      nums.forEach(function(number){
        var sp=specials[number];
        add({number:number,type:series.model,paint:sp?sp.paint:'',iconUrl:(sp&&sp.iconUrl)||(series.iconUrl||''),special:!!sp});
      });
    });
    Object.keys(specials).forEach(function(number){
      if(byKey[number])return;
      var sp=specials[number];
      add({number:number,type:sp.model,paint:sp.paint||sp.name,iconUrl:sp.iconUrl||'',special:true});
    });
    list.forEach(function(row){keys(row.number).forEach(function(k){if(!byKey[k])byKey[k]=row;});});
  }
  function trainsetRowFor(raw,ctx){
    var ts=root.rrAmtrakTrainsets;
    if(!ts||typeof ts.byUnit!=='function')return null;
    var match=ts.byUnit(raw,ctx);
    if(!match)return null;
    // On non-Acela trains, keep Caltrans F59PHI (2001-2015) and SC-44 (2101-2124) unless Acela context is given.
    if(match.ambiguousWithCaltrans&&!(ctx&&ts.isAcelaContext(ctx)))return null;
    return {
      number:match.unitId,
      type:match.familyLabel,
      paint:'Set '+match.setNumber+' · '+match.endRole,
      iconUrl:match.iconUrl||'/assets/amtrak-acela.png',
      special:true,
      trainset:match.set,
      trainsetMatch:match
    };
  }
  function byNumber(raw,ctx){
    var ts=root.rrAmtrakTrainsets;
    var tsRow=trainsetRowFor(raw,ctx);
    if(tsRow)return tsRow;
    // Never classify bare trainset numbers (1-28) as GE P42DC when reporting an Acela train.
    if(ctx&&ts&&ts.isAcelaContext(ctx)){
      var n=parseInt(String(raw||'').trim(),10);
      if(Number.isFinite(n)&&n>=1&&n<=28)return null;
    }
    var ks=keys(raw);
    for(var i=0;i<ks.length;i++)if(byKey[ks[i]])return byKey[ks[i]];
    return null;
  }
  function iconFor(raw,ctx){var row=byNumber(raw,ctx);return row?row.iconUrl:'';}
  function search(query,limit,ctx){
    var q=String(query||'').trim().toUpperCase().replace(/[\s_-]+/g,'');
    if(!q)return [];
    var scored=[];
    var seen=Object.create(null);
    var ts=root.rrAmtrakTrainsets;
    var acelaOnly=!!(ctx&&ts&&ts.isAcelaContext(ctx));
    // Include trainset power cars & cab cars in search results (prioritized on Acela trains).
    if(ts&&typeof ts.listSets==='function'){
      ts.listSets().forEach(function(set){
        if(acelaOnly&&set.family!=='acela-nextgen'&&set.family!=='acela-legacy')return;
        [['endA',set.endA,set.endARole],['endB',set.endB,set.endBRole]].forEach(function(pair){
          var num=pair[1];
          if(!num)return;
          var n=num.toUpperCase();
          var setTag=('SET'+set.setNumber);
          var idx=n.indexOf(q);
          var setMatch=acelaOnly&&(String(set.setNumber)===q||setTag.indexOf(q)===0);
          if(idx<0&&!setMatch)return;
          if(seen[n])return;
          seen[n]=true;
          scored.push({
            row:{
              number:num,
              type:set.familyLabel,
              paint:'Set '+set.setNumber+' · '+pair[2],
              iconUrl:set.iconUrl||'/assets/amtrak-acela.png',
              special:true,
              trainset:set,
              endKey:pair[0]
            },
            rank:(n===q)?0:(setMatch?0:(idx===0?1:2))
          });
        });
      });
    }
    if(!acelaOnly){
      list.forEach(function(row){
        if(seen[row.number.toUpperCase()])return;
        if(typeof root.rrRosterRemoved==='function'&&root.rrRosterRemoved('amtrak',row.number))return;
        if(typeof root.rrEquipmentLocoLookup==='function'){var equipment=root.rrEquipmentLocoLookup('amtrak',row.number);if(equipment&&equipment.reportingSuspended)return;}
        var n=row.number.toUpperCase().replace(/[\s_-]+/g,''),bare=/^\d+$/.test(n)?String(parseInt(n,10)):'';
        var idx=n.indexOf(q),bi=bare?bare.indexOf(q):-1;
        if(idx<0&&bi<0)return;
        scored.push({row:row,rank:(n===q||bare===q)?0:((idx===0||bi===0)?1:2)});
      });
    }
    scored.sort(function(a,b){return a.rank-b.rank||(Number(a.row.number)-Number(b.row.number))||a.row.number.localeCompare(b.row.number);});
    return scored.slice(0,limit>0?limit:8).map(function(x){return x.row;});
  }
  root.rrAmtrakLocoByNumber=byNumber;
  root.rrAmtrakLocoIconFor=iconFor;
  // Special and heritage P42 units keep their current icons.
  root.rrAmtrakSpecialP42=function(raw){var row=byNumber(raw);return !!(row&&row.special&&/P42/i.test(String(row.type||'')));};
  root.rrAmtrakLocoSearch=search;
  root.rrAmtrakLocoRosterList=function(){return list.slice();};
  root.rrAmtrakLocoRosterReady=typeof fetch==='function'?fetch(URL,{credentials:'same-origin'}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}).then(function(data){index(data);return list;}).catch(function(e){console.warn('[amtrak locomotives] roster load failed',e);return list;}):Promise.resolve(list);
})(typeof window!=='undefined'?window:globalThis);
