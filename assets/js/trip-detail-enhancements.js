/* MyTrips detail: saved-data speed chart and public equipment-report matches. */
(function () {
  'use strict';
  var cache = Object.create(null), current = '';
  function agency(v) {
    var s = String(v || '').toLowerCase().replace(/[^a-z]/g, '');
    var map = { amtrak:'amtrak',mbta:'mbta',mnr:'mnr',metronorth:'mnr',lirr:'lirr',longislandrailroad:'lirr',njt:'njt',njtransit:'njt',ctrail:'ctrail',marc:'marc',septa:'septa' };
    return map[s] || s;
  }
  function dateOf(v) {
    if (!v) return '';
    if (typeof v === 'string') { var iso = v.match(/^(\\d{4}-\\d{2}-\\d{2})/); if (iso) return iso[1]; }
    if (v.toDate) v = v.toDate();
    if (v.seconds) v = new Date(v.seconds * 1000);
    var d = v instanceof Date ? v : new Date(v);
    return isNaN(d.getTime()) ? (String(v).match(/^\d{4}-\d{2}-\d{2}/) || [''])[0] : d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  }
  function safe(v) { return String(v == null ? '' : v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function pairs(t) {
    var segs = Array.isArray(t.segments) && t.segments.length ? t.segments : [t], out = [], seen = {};
    segs.forEach(function(s) {
      var a = agency(s.agency || s.railroad || t.agency || t.railroad);
      var raw = s.trainNumber != null ? s.trainNumber : (s.trainNumbers || t.trainNumber || t.trainNumbers || []);
      (Array.isArray(raw) ? raw : [raw]).forEach(function(n) {
        n = String(n || '').trim().toUpperCase(); var k = a+'|'+n;
        if (a && n && !seen[k]) { seen[k]=1; out.push({agency:a,number:n}); }
      });
    });
    return out.slice(0,6);
  }
  function speedCard(t) {
    var a = t.speedReadings || t.speedHistory || t.speedSamples || t.recordedSpeeds;
    if (!Array.isArray(a)) return '';
    var rows = a.map(function(r) {
      if (!r) return null;
      var tv = r.timestamp || r.recordedAt || r.at || r.time;
      if (tv && tv.toDate) tv = tv.toDate();
      var ms = new Date(tv).getTime();
      var v = Number(r.speedMph != null ? r.speedMph : (r.speedKph != null ? r.speedKph : r.speed));
      return isFinite(ms) && isFinite(v) && v >= 0 ? {t:ms,v:v,unit:r.speedMph!=null?'mph':(r.speedKph!=null?'km/h':(r.speedUnit||''))} : null;
    }).filter(Boolean).sort(function(x,y){return x.t-y.t;}).slice(-500);
    if (!rows.length) return '';
    var w=600,h=150,p=28,lo=rows[0].t,hi=rows[rows.length-1].t,max=Math.max(1,...rows.map(function(r){return r.v;}));
    var pts=rows.map(function(r){return (p+(hi===lo?.5:(r.t-lo)/(hi-lo))*(w-2*p)).toFixed(1)+','+(h-p-r.v/max*(h-2*p)).toFixed(1);}).join(' ');
    var unit=rows.every(function(r){return r.unit===rows[0].unit;})?rows[0].unit:'';
    return '<section class="rr-trip-extra"><h3>Recorded speed</h3><svg viewBox="0 0 600 150" role="img" aria-label="Recorded speed graph"><line x1="28" y1="122" x2="572" y2="122" stroke="currentColor" opacity=".2"/><polyline points="'+pts+'" fill="none" stroke="var(--rr-trip-rail,#07093e)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><text x="28" y="17" fill="currentColor" font-size="12">'+safe(max.toFixed(1)+' '+unit+' peak')+'</text><text x="28" y="144" fill="currentColor" font-size="10">'+safe(new Date(lo).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}))+'</text><text x="572" y="144" text-anchor="end" fill="currentColor" font-size="10">'+safe(new Date(hi).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}))+'</text></svg><p class="rr-trip-muted">'+rows.length+' timestamped readings · '+safe(unit || 'unit not specified')+'</p></section>';
  }
  function styles() {
    if (document.getElementById('rr-trip-extra-style')) return;
    var s=document.createElement('style'); s.id='rr-trip-extra-style';
    s.textContent='.rr-trip-extra{margin:14px 0 0;padding:14px;border:1px solid rgba(7,9,62,.14);border-radius:14px;background:#f8f9fc;color:#1a2030}.rr-trip-extra h3{font-size:15px;margin:0 0 10px;font-weight:700}.rr-trip-extra svg{width:100%;height:auto;display:block}.rr-trip-muted{font-size:12px;opacity:.7;margin:6px 0 0}.rr-trip-report{padding:10px 0;border-top:1px solid rgba(7,9,62,.12);font-size:13px;line-height:1.45}.rr-trip-report:first-of-type{border-top:0}.rr-trip-tag{display:inline-block;font-size:11px;font-weight:700;border-radius:99px;padding:3px 8px;background:rgba(27,125,76,.13);color:#176b43}.rr-trip-tag.possible{background:rgba(179,111,16,.14);color:#8b570d}';
    document.head.appendChild(s);
  }
  async function reportRows(pair) {
    var key=pair.agency+'|'+pair.number, c=cache[key];
    if (c && Date.now()-c.at<120000) return c.rows;
    if (!window.firebase || !firebase.firestore) return [];
    var snap=await firebase.firestore().collection('trainReports').where('trainNumber','==',pair.number).limit(30).get(), rows=[];
    snap.forEach(function(doc){var r=doc.data()||{};if(agency(r.agency)===pair.agency)rows.push(r);});
    cache[key]={at:Date.now(),rows:rows}; return rows;
  }
  async function render() {
    var active=window.rrTripDetailOpenTrip && window.rrTripDetailOpenTrip();
    if (!active || !active.data) return;
    var overlay=document.getElementById('trip-detail-overlay'), panel=overlay&&overlay.querySelector('.trip-detail-panel');
    if (!panel) return;
    styles();
    var data=active.data, id=String(active.id||''), host=document.getElementById('rr-trip-detail-extras');
    if (!host) {host=document.createElement('div');host.id='rr-trip-detail-extras';}
    var body=panel.querySelector('.trip-detail-body')||panel;
    if (host.parentNode!==body) body.appendChild(host);
    if (current!==id) {current=id;host.innerHTML='';}
    host.innerHTML=speedCard(data);
    var ps=pairs(data), day=dateOf(data.serviceDate||data.startTime||data.departTime||(data.segments&&data.segments[0]&&data.segments[0].departTime));
    var section=document.createElement('section');section.className='rr-trip-extra';section.innerHTML='<h3>Equipment reports</h3><p class="rr-trip-muted">Checking reports for this trip…</p>';host.appendChild(section);
    if (!ps.length) {section.innerHTML='<h3>Equipment reports</h3><p class="rr-trip-muted">No train number is saved, so reports cannot be matched reliably.</p>';return;}
    var found=[], lookupFailed=false;
    for(var i=0;i<ps.length;i++){try{var rr=await reportRows(ps[i]);rr.forEach(function(r){found.push({pair:ps[i],r:r});});}catch(e){lookupFailed=true;console.warn('[MyTrips] report lookup failed',e);}var now=window.rrTripDetailOpenTrip&&window.rrTripDetailOpenTrip();if(!now||String(now.id||'')!==id)return;}
    if(lookupFailed){section.innerHTML='<h3>Equipment reports</h3><p class="rr-trip-muted">Could not load equipment reports right now. Please try closing and reopening this trip.</p>';return;}
    var exact=[],maybe=[];
    found.forEach(function(x){var d=dateOf(x.r.serviceDate);if(day&&d===day)exact.push(x);else if(!d)maybe.push(x);});
    function item(x,possible){
      var r=x.r,eq=[];
      (Array.isArray(r.locomotives)?r.locomotives:[]).forEach(function(l){var n=l&&(l.locomotiveId||l.unitName);if(n&&eq.indexOf(String(n))<0)eq.push(String(n));});
      if(!eq.length&&(r.unitName||r.vehicleId))eq.push(r.unitName||r.vehicleId);
      var h='<article class="rr-trip-report"><span class="rr-trip-tag'+(possible?' possible':'')+'">'+(possible?'Possible match · no service date':'Confirmed · same train and service date')+'</span><p><strong>'+safe(x.pair.agency.toUpperCase()+' · Train '+x.pair.number)+'</strong></p>';
      if(eq.length)h+='<p><strong>Reported equipment:</strong> '+safe(eq.join(', '))+'</p>';
      if(r.comment)h+='<p>'+safe(String(r.comment).slice(0,280))+'</p>';
      return h+'</article>';
    }
    var html=exact.map(function(x){return item(x,false);}).join('')+maybe.map(function(x){return item(x,true);}).join('');
    section.innerHTML='<h3>Equipment reports</h3>'+(html||'<p class="rr-trip-muted">No matching public equipment reports were found for this trip.</p>');
  }
  function attach() {
    var o=document.getElementById('trip-detail-overlay'); if(!o||o.__rrExtraObserver)return;
    o.__rrExtraObserver=new MutationObserver(function(){if(o.classList.contains('open')&&!o.hidden)requestAnimationFrame(render);else current='';});
    o.__rrExtraObserver.observe(o,{attributes:true,attributeFilter:['class','hidden']});
    if(o.classList.contains('open')&&!o.hidden)render();
  }
  new MutationObserver(attach).observe(document.documentElement,{childList:true,subtree:true}); attach();
})();
