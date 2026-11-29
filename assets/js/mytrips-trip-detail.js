/* MyTrips detail enrichment: match public trainReports to saved trip legs; render speed only from recorded samples. */
(function(){
  'use strict';
  var cache=Object.create(null), observer=null, lastId='';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function normAgency(s){s=String(s||'').toLowerCase();var m={mta:'mnr',metronorth:'mnr',metro_north:'mnr',lirr:'lirr',njt:'njt',njtransit:'njt',mbta:'mbta',amtrak:'amtrak',ctrail:'ctrail',marc:'marc'};return m[s]||s;}
  function train(s){return String(s||'').split('/')[0].replace(/^#/,'').trim();} function trainNorm(s){return train(s).toLowerCase();}
  function dateOf(s){var t=s&& (s.departTime||s.actualDepartTime||s.startTime);if(!t)return '';var d=new Date(t);return isNaN(d)?'':d.toISOString().slice(0,10);}
  function reportDate(r){return String(r.serviceDate||'').slice(0,10);}
  function reportId(r){return r.id||'';}
  function tripSegments(d){return Array.isArray(d.segments)&&d.segments.length?d.segments:[d];}
  function speedSamples(d){var a=d.speedSamples||d.speedHistory||d.speedReadings||d.recordedSpeeds;return Array.isArray(a)?a.filter(function(p){return p&&isFinite(Number(p.speed))&&(p.timestamp||p.time||p.at);}).map(function(p){return {t:new Date(p.timestamp||p.time||p.at).getTime(),v:Number(p.speed)};}).filter(function(p){return isFinite(p.t)&&p.v>=0&&p.v<=200;}).sort(function(x,y){return x.t-y.t;}):[];}
  function insertPanel(){
    var ov=document.getElementById('trip-detail-overlay'), segs=document.getElementById('trip-detail-segs');if(!ov||!segs)return null;
    var panel=ov.querySelector('#rr-trip-enrichment');if(!panel){panel=document.createElement('section');panel.id='rr-trip-enrichment';panel.className='rr-trip-enrichment';segs.parentNode.insertBefore(panel,segs.nextSibling);}return panel;
  }
  function speedHtml(samples){
    if(samples.length<2)return '<section class="rr-trip-speed"><h3>Speed</h3><p class="rr-trip-muted">No recorded speed data is available for this trip. Live-location speed is temporary and is not stored in trip history.</p></section>';
    var minT=samples[0].t,maxT=Math.max(samples[samples.length-1].t,minT+1),minV=0,maxV=Math.max(10,Math.ceil(Math.max.apply(null,samples.map(function(p){return p.v}))/10)*10);
    var w=640,h=180,pts=samples.map(function(p){return ((p.t-minT)/(maxT-minT)*w)+','+(h-(p.v-minV)/(maxV-minV)*h);}).join(' ');
    return '<section class="rr-trip-speed"><h3>Recorded speed</h3><svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Recorded speed graph"><polyline points="'+pts+'" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg><div class="rr-trip-speed-foot">Recorded samples · max '+Math.max.apply(null,samples.map(function(p){return p.v})).toFixed(1)+' mph</div></section>';
  }
  function findReports(data){
    if(!window.firebase||!firebase.firestore)return Promise.resolve([]);
    var legs=tripSegments(data), keys=[];
    legs.forEach(function(s){var a=normAgency(s.railroad||data.railroad),n=train(s.trainNumber||data.trainNumber),dt=dateOf(s);if(a&&n)keys.push({a:a,n:n,dt:dt});});
    keys=keys.filter(function(k,i){return keys.findIndex(function(x){return x.a===k.a&&x.n===k.n&&x.dt===k.dt;})===i;});
    return Promise.all(keys.map(function(k){
      var ck=k.a+'|'+k.n+'|'+k.dt;if(cache[ck])return Promise.resolve(cache[ck]);
      return firebase.firestore().collection('trainReports').where('agency','==',k.a).where('trainNumber','==',k.n).limit(25).get().then(function(snap){var rows=[];snap.forEach(function(doc){var r=doc.data()||{};r.id=doc.id;if(trainNorm(r.trainNumber)!==trainNorm(k.n))return;var rd=reportDate(r),match=rd===k.dt?'confirmed':(k.dt&&rd&&Math.abs(Date.parse(rd+'T12:00:00Z')-Date.parse(k.dt+'T12:00:00Z'))<=86400000?'possible':'none');if(match!=='none')rows.push({r:r,match:match,k:k});});cache[ck]=rows;return rows;}).catch(function(){cache[ck]=[];return [];});
    })).then(function(x){return [].concat.apply([],x);});
  }
  function render(data,id){
    var panel=insertPanel();if(!panel)return;
    var samples=speedSamples(data),token=id;
    panel.innerHTML='<div class="rr-trip-report"><h3>RailroadRadar sightings</h3><p class="rr-trip-muted">Checking reports for this trip…</p></div>'+speedHtml(samples);
    findReports(data).then(function(rows){if(lastId!==token||!panel.isConnected)return;
      var unique=Object.create(null);rows=rows.filter(function(x){if(unique[x.r.id])return false;unique[x.r.id]=1;return true;});
      var html='<section class="rr-trip-report"><h3>RailroadRadar sightings</h3>';
      if(!rows.length)html+='<p class="rr-trip-muted">No matching equipment reports found.</p>';
      else html+='<ul>'+rows.map(function(x){var r=x.r,confirmed=x.match==='confirmed',equipment=[r.unitName,r.locomotiveId,r.locomotiveId2,r.unitName2].filter(Boolean).join(' · '),when=r.createdAt&&r.createdAt.toDate?r.createdAt.toDate().toLocaleString():String(r.createdAt||r.serviceDate||'');return '<li><span class="rr-trip-match '+(confirmed?'confirmed':'possible')+'">'+(confirmed?'Date match':'Possible date match')+'</span><strong>'+esc(equipment||'Equipment reported')+'</strong><span>'+esc(String(r.agency||'').toUpperCase()+' · Train '+(r.trainNumber||'—'))+'</span><span>'+esc(when)+'</span>'+(r.comment?'<p>'+esc(r.comment)+'</p>':'')+'</li>';}).join('')+'</ul>';
      html+='</section>'+speedHtml(samples);panel.innerHTML=html;
    });
  }
  function check(){
    var open=window.rrTripDetailOpenTrip&&window.rrTripDetailOpenTrip();if(!open){lastId='';return;}
    if(open.id===lastId)return;lastId=open.id;render(open.data||{},open.id);
  }
  function start(){var ov=document.getElementById('trip-detail-overlay');if(!ov)return;observer=new MutationObserver(check);observer.observe(ov,{attributes:true,attributeFilter:['class','style','hidden','aria-hidden']});document.addEventListener('click',function(){setTimeout(check,0);});setInterval(check,900);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();