(function () {
'use strict';
if (window.__rrYardReportsLoaded) return;
window.__rrYardReportsLoaded = true;
var FACILITY_AGENCIES = {'Southampton Street Yard':'amtrak','Readville Layover':'mbta','Boston Engine Terminal':'mbta'};
var FACILITIES = Object.keys(FACILITY_AGENCIES);
var LOCATIONS = ['South Station','Back Bay','North Station','Ruggles','Forest Hills','Readville','Braintree','Worcester','Framingham','Providence','Pawtucket/Central Falls','Newburyport','Rockport','Lowell','Haverhill','Fitchburg','Wickford Junction','Hyannis','Middleborough/Lakeville'];
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function firestore(){return window.firebase&&firebase.firestore?firebase.firestore():null;}
function auth(){return window.firebase&&firebase.auth?firebase.auth():null;}
function asDate(v){if(!v)return null;if(v.toDate)return v.toDate();var d=v instanceof Date?v:new Date(v);return isNaN(d.getTime())?null:d;}
function fmt(v){var d=asDate(v);return d?d.toLocaleString([],{dateStyle:'medium',timeStyle:'short'}):'—';}
function style(){
 if(document.getElementById('rr-yard-reports-style'))return;
 var s=document.createElement('style');s.id='rr-yard-reports-style';
 s.textContent='.rr-yard-report-fields{border-top:1px solid rgba(100,116,139,.25);margin-top:12px;padding-top:12px}.rr-yard-report-fields .rr-yard-field{margin:10px 0}.rr-yard-report-fields label{display:block;font-weight:600;margin:0 0 5px}.rr-yard-report-fields input,.rr-yard-report-fields select,.rr-yard-report-fields textarea{box-sizing:border-box;width:100%;min-height:40px;border:1px solid #aab3c2;border-radius:8px;padding:9px 10px;font:inherit;background:#fff;color:#172033}.rr-yard-report-fields textarea{min-height:72px;resize:vertical}.rr-yard-toggle{display:flex!important;align-items:center;gap:9px;margin:12px 0!important}.rr-yard-toggle input{width:18px!important;min-height:18px!important}.rr-yard-subfields{padding:10px 12px;border-left:3px solid #4263a5;background:rgba(100,116,139,.07);border-radius:5px}.rr-yard-help,.rr-yard-muted{font-size:12px;opacity:.72;margin:5px 0 0}.rr-yard-disclaimer{font-size:12px;line-height:1.45;margin:10px 0 8px;color:#5a6577}html.rr-theme-dark .rr-yard-disclaimer{color:#b7becc}.rr-yard-admin-card,.rr-yard-public-card{border:1px solid rgba(100,116,139,.3);border-radius:10px;padding:12px;margin:10px 0;background:var(--card-bg,#fff);color:var(--text-color,inherit)}.rr-yard-admin-card p,.rr-yard-public-card p{margin:5px 0;white-space:pre-wrap;overflow-wrap:anywhere}.rr-yard-admin-actions{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}.rr-yard-admin-actions button{padding:7px 12px}.rr-yard-gone{margin-top:14px;padding-top:12px;border-top:1px solid rgba(100,116,139,.25)}.rr-yard-gone[hidden]{display:none}.rr-yard-gone-title{margin:0 0 8px;font-weight:700}.rr-yard-gone-list{display:flex;flex-wrap:wrap;gap:8px}.rr-yard-gone-list button{padding:7px 11px;border:1px solid #07093e;border-radius:8px;background:#fff;color:#07093e;font:600 13px/1.2 inherit;cursor:pointer}.rr-yard-gone-list button:hover{background:#eef0fb}.rr-yard-gone-list button[disabled]{opacity:.55;cursor:default}html.rr-theme-dark .rr-yard-gone-list button{background:transparent;color:#fff;border-color:#8f96c9}.rr-yard-gone-choice{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(7,9,62,.55);padding:16px}.rr-yard-gone-dialog{width:100%;max-width:360px;box-sizing:border-box;background:#fff;color:#07093e;border-radius:12px;padding:18px;box-shadow:0 10px 30px rgba(0,0,0,.35);font:14px/1.4 "Segoe UI",system-ui,sans-serif}.rr-yard-gone-dialog h3{margin:0 0 6px;font-size:18px}.rr-yard-gone-dialog p{margin:0 0 14px}.rr-yard-gone-dialog .rr-yard-gone-buttons{display:flex;flex-direction:column;gap:8px}.rr-yard-gone-dialog button{min-height:40px;padding:9px 14px;border-radius:8px;border:1px solid #07093e;background:#07093e;color:#fff;font:700 14px/1.2 inherit;cursor:pointer}.rr-yard-gone-dialog button.secondary{background:#fff;color:#07093e}.rr-yard-gone-dialog button.green{background:#0ac700;border-color:#0ac700;color:#07093e}.rr-yard-equip{margin-top:22px}.rr-yard-equip h3{margin:0 0 6px}.rr-yard-equip-actions{display:flex;gap:6px;flex-wrap:wrap}.rr-yard-equip-removed{opacity:.7}';
 document.head.appendChild(s);
}
function addMapFields(){
 var list=document.getElementById('report-locos-list');if(!list||document.getElementById('rr-yard-report-fields'))return;
 var w=document.createElement('section');w.id='rr-yard-report-fields';w.className='rr-yard-report-fields';
 function options(values){return values.map(function(v){return '<option value="'+esc(v)+'"></option>';}).join('');}
 w.innerHTML=
 '<label class="rr-yard-toggle" for="rr-report-shopped"><input type="checkbox" id="rr-report-shopped"><span>Stored/Shopped?</span></label>'+
 '<div class="rr-yard-subfields" id="rr-report-shopped-fields" hidden><div class="rr-yard-field"><label for="rr-report-shopped-location">Current location</label><input id="rr-report-shopped-location" list="rr-yard-facility-options" placeholder="Search facility" autocomplete="off"></div><div class="rr-yard-field"><label for="rr-report-shopped-reason">Reason (required)</label><textarea id="rr-report-shopped-reason" maxlength="500" placeholder="Why is this locomotive shopped?"></textarea></div></div>'+
 '<label class="rr-yard-toggle" for="rr-report-special-move"><input type="checkbox" id="rr-report-special-move"><span>Special Move?</span></label>'+
 '<div class="rr-yard-subfields" id="rr-report-special-fields" hidden><div class="rr-yard-field"><label for="rr-report-special-from">From station, town, or facility</label><input id="rr-report-special-from" list="rr-yard-special-location-options" placeholder="Search origin" autocomplete="off"></div><div class="rr-yard-field"><label for="rr-report-special-to">To station, town, or facility</label><input id="rr-report-special-to" list="rr-yard-special-location-options" placeholder="Search destination" autocomplete="off"></div><div class="rr-yard-field"><label for="rr-report-special-departure">Estimated departure time</label><input id="rr-report-special-departure" type="datetime-local"></div><div class="rr-yard-field"><label for="rr-report-special-arrival">Estimated arrival time</label><input id="rr-report-special-arrival" type="datetime-local"></div><div class="rr-yard-field"><label for="rr-report-special-equipment">Equipment</label><textarea id="rr-report-special-equipment" maxlength="500" placeholder="Locomotive numbers and any other equipment involved"></textarea></div><div class="rr-yard-field"><label for="rr-report-special-notes">Additional notes (optional)</label><textarea id="rr-report-special-notes" maxlength="1000" placeholder="Other details about the move"></textarea></div><p class="rr-yard-help">Special moves remain public through estimated arrival; they are not removed at departure.</p></div>'+
 '<datalist id="rr-yard-facility-options">'+options(FACILITIES)+'</datalist><datalist id="rr-yard-special-location-options">'+options(LOCATIONS.concat(FACILITIES))+'</datalist>';
 list.insertAdjacentElement('afterend',w);
 var facility=null,shopped=document.getElementById('rr-report-shopped'),special=document.getElementById('rr-report-special-move'),agencySelect=document.getElementById('report-agency');
 function sync(){
  var agency=String((agencySelect||{}).value||'mbta').toLowerCase();
  var sp=special.checked,sh=shopped.checked&&!sp;
  document.getElementById('rr-report-shopped-fields').hidden=!sh;
  document.getElementById('rr-report-special-fields').hidden=!sp;
  shopped.disabled=sp;
  var vehicleWrap=document.getElementById('report-mbta-vehicle-wrap');if(vehicleWrap)vehicleWrap.style.display=(agency!=='mbta'||sp||sh)?'none':'';
  if(sp)shopped.checked=false;
 }
 shopped.addEventListener('change',sync);special.addEventListener('change',sync);if(agencySelect)agencySelect.addEventListener('change',sync);sync();
}
function collectLocos(){
 var out=[];document.querySelectorAll('[id^="report-custom-vehicle-"],[id^="report-unit-select-"]').forEach(function(el){var v=String(el.value||'').trim();if(v&&out.indexOf(v)<0)out.push(v);});return out.slice(0,5);
}
function localDate(id){var v=String((document.getElementById(id)||{}).value||'').trim();if(!v)return null;var d=new Date(v);return isNaN(d.getTime())?null:d;}
function type(){
 if(document.getElementById('rr-report-special-move')&&document.getElementById('rr-report-special-move').checked)return 'special_move';
 if(document.getElementById('rr-report-shopped')&&document.getElementById('rr-report-shopped').checked)return 'shopped';
 return '';
}
function formError(msg){var e=document.getElementById('report-train-error');if(e){e.textContent=msg;e.classList.add('visible');}else alert(msg);}
function labelFor(user,settings){
 var mode=String(settings.reportDisplayMode||'first_initial'),name=String(user.displayName||'').trim();
 if(mode==='anonymous')return 'Anonymous';
 if(mode==='custom'&&settings.reportCustomLabel)return String(settings.reportCustomLabel).slice(0,120);
 if(mode==='full_name'&&name)return name.slice(0,120);
 if(name){var p=name.split(/\s+/);return p.length>1?p[0].charAt(0)+'. '+p[p.length-1]:p[0];}
 return String(user.email||'Reporter').split('@')[0].slice(0,120);
}
async function submitYard(button){
 var a=auth(),f=firestore(),user=a&&a.currentUser;
 if(!user||!user.emailVerified)throw new Error('Sign in with a verified email address to submit a report.');
 if(!f)throw new Error('Reports are temporarily unavailable.');
 var agency=String((document.getElementById('report-agency')||{}).value||'mbta').toLowerCase();
 var kind=type();
 if(kind==='special_move'&&agency!=='mbta')throw new Error('Special-move reports are currently for MBTA equipment only.');
 var locos=collectLocos();if(!locos.length)throw new Error('Add at least one locomotive before submitting this report.');
 var data={reportType:kind,agency:agency,locomotives:locos,reportedByUid:user.uid,reportedByLabel:'Reporter',reportedByDisplayMode:'first_initial',reportedByVerified:false,createdAt:firebase.firestore.FieldValue.serverTimestamp(),status:'pending'};
 var settings={};try{var us=await f.collection('userSettings').doc(user.uid).get();if(us.exists)settings=us.data()||{};}catch(_){}
 data.reportedByLabel=labelFor(user,settings);data.reportedByDisplayMode=String(settings.reportDisplayMode||'first_initial');
 try{var vr=await f.collection('verifiedReporters').doc(user.uid).get();data.reportedByVerified=!!vr.exists;}catch(_){}
 if(kind==='shopped'){
  data.location=String(document.getElementById('rr-report-shopped-location').value||'').trim();data.reason=String(document.getElementById('rr-report-shopped-reason').value||'').trim();
  if(!data.location)throw new Error('Search for and select the locomotive location.');if(!data.reason)throw new Error('Enter a reason for marking this locomotive shopped.');
 }else{
  data.fromLocation=String(document.getElementById('rr-report-special-from').value||'').trim();data.toLocation=String(document.getElementById('rr-report-special-to').value||'').trim();
  data.departureAt=localDate('rr-report-special-departure');data.arrivalAt=localDate('rr-report-special-arrival');
  data.equipment=String(document.getElementById('rr-report-special-equipment').value||'').trim();data.notes=String(document.getElementById('rr-report-special-notes').value||'').trim();
  if(!data.fromLocation||!data.toLocation)throw new Error('Enter both the origin and destination.');
  if(!data.departureAt||!data.arrivalAt)throw new Error('Enter estimated departure and arrival times.');
  if(data.arrivalAt<=data.departureAt)throw new Error('Estimated arrival must be after estimated departure.');
  if(!data.equipment)throw new Error('Enter the equipment involved in this special move.');
  if(data.departureAt<new Date(Date.now()-3600000))throw new Error('Estimated departure cannot be more than one hour in the past.');
 }
 button.disabled=true;
 try{
  await f.collection('pendingYardReports').add(data);
  if(typeof window.showNotification==='function')window.showNotification('Report submitted for admin approval.');else alert('Report submitted for admin approval.');
  var modal=document.getElementById('report-train-modal');if(modal){modal.classList.remove('open');modal.setAttribute('aria-hidden','true');}
  ['rr-report-shopped-location','rr-report-shopped-reason','rr-report-special-from','rr-report-special-to','rr-report-special-departure','rr-report-special-arrival','rr-report-special-equipment','rr-report-special-notes'].forEach(function(id){var el=document.getElementById(id);if(el)el.value='';});
  ['rr-report-shopped','rr-report-special-move'].forEach(function(id){var el=document.getElementById(id);if(el)el.checked=false;});
  var sp=document.getElementById('rr-report-special-move');if(sp)sp.dispatchEvent(new Event('change'));
 }finally{button.disabled=false;}
}
var DISCLAIMER = 'Reports made by trespassing are never allowed. Sightings must be made onboard trains, from public property, or with explicit permission from the proper authority.';
function addDisclaimer(){
 var btn=document.getElementById('report-train-submit');
 if(!btn||document.getElementById('rr-yard-disclaimer'))return;
 var p=document.createElement('p');
 p.id='rr-yard-disclaimer';
 p.className='rr-yard-disclaimer';
 p.textContent=DISCLAIMER;
 btn.parentNode.insertBefore(p, btn);
}
function wireMap(){
 addMapFields();var btn=document.getElementById('report-train-submit');if(!btn||btn.dataset.rrYardHooked)return;btn.dataset.rrYardHooked='1';
 btn.addEventListener('click',function(ev){if(!type())return;ev.preventDefault();ev.stopImmediatePropagation();submitYard(btn).catch(function(e){console.error('[yard reports] submit failed',e);formError(e&&e.message?e.message:'Could not submit this report.');});},true);
}
// Removal: an approved yard report keeps its data for audit, and each removed unit is
// recorded in removedUnits { "<unit>": { removedAt, removedByUid, removedVia } }.
function removedMap(r){return r&&r.removedUnits&&typeof r.removedUnits==='object'?r.removedUnits:{};}
function isUnitRemoved(r,unit){return !!(r&&(r.status==='removed'||removedMap(r)[String(unit)]));}
function activeUnits(r){
 var out=[];(Array.isArray(r&&r.locomotives)?r.locomotives:[]).forEach(function(id){var n=String(id||'').trim();if(n&&out.indexOf(n)<0&&!isUnitRemoved(r,n))out.push(n);});return out;
}
function isListedReport(r){return !!r&&r.reportType!=='removal'&&r.status!=='removed'&&r.status!=='pending';}
function placeOf(r){return String((r&&(r.reportType==='facility'?r.facility:r.location))||'').trim();}
function sameFacility(r,name,id){var v=placeOf(r);return !!v&&(v===String(name||'')||(!!id&&v===String(id)));}
window.rrYardUnitRemoved=isUnitRemoved;
window.rrYardListedReport=isListedReport;
function currentUser(){var a=auth();return a&&a.currentUser;}
function addPublicTab(){
 var tabs=document.querySelector('#specials-board-modal .rr-admin-tabs'),modal=document.getElementById('specials-board-modal');
 if(!tabs||!modal||document.getElementById('board-tab-yard-reports'))return;
 var b=document.createElement('button');b.type='button';b.className='rr-admin-tab';b.id='board-tab-yard-reports';b.dataset.boardTab='yard-reports';b.textContent='Yard Reports';tabs.appendChild(b);
 var pane=document.createElement('div');pane.className='rr-admin-pane';pane.id='board-pane-yard-reports';pane.dataset.boardPane='yard-reports';pane.innerHTML='<div id="rr-yard-public-list"><p>Loading yard reports…</p></div>';
 var all=modal.querySelectorAll('.rr-admin-pane[data-board-pane]');if(all.length)all[all.length-1].insertAdjacentElement('afterend',pane);else modal.appendChild(pane);
 b.addEventListener('click',function(){tabs.querySelectorAll('.rr-admin-tab').forEach(function(x){x.classList.toggle('active',x===b);});modal.querySelectorAll('.rr-admin-pane[data-board-pane]').forEach(function(x){x.classList.toggle('active',x===pane);});loadPublic();});
}
async function loadPublic(){
 var host=document.getElementById('rr-yard-public-list'),f=firestore();if(!host||!f)return;host.textContent='Loading yard reports…';
 try{
  var snap=window.rrFsCache?await window.rrFsCache.query('yardReports',window.rrFsCache.PUBLIC_TTL,function(){return f.collection('yardReports').get();}):await f.collection('yardReports').get(),rows=snap.docs.map(function(d){return Object.assign({id:d.id},d.data()||{});});
  rows=rows.filter(function(r){return r.reportType!=='removal'&&r.status!=='removed'&&(r.reportType==='special_move'||activeUnits(r).length||!(r.locomotives||[]).length);});
  rows=rows.filter(function(r){return r.reportType!=='special_move'||(asDate(r.arrivalAt)&&asDate(r.arrivalAt).getTime()>Date.now());});
  rows.sort(function(x,y){return (asDate(y.approvedAt||y.createdAt)||new Date(0))-(asDate(x.approvedAt||x.createdAt)||new Date(0));});
  host.innerHTML='';if(!rows.length){host.textContent='No active yard reports.';return;}
  rows.forEach(function(r){
   var card=document.createElement('article');card.className='rr-yard-public-card';
   var title=document.createElement('strong');title.textContent=(r.reportType==='special_move'?(r.locomotives||[]):activeUnits(r)).join(', ')||'MBTA equipment';card.appendChild(title);
   var p=document.createElement('p');
   if(r.reportType==='facility')p.textContent=r.facility+' · '+(r.reason||'');
   else if(r.reportType==='shopped')p.textContent='Shopped at '+r.location+' · '+(r.reason||'');
   else p.textContent='Special move: '+r.fromLocation+' → '+r.toLocation+'\nDeparture: '+fmt(r.departureAt)+'\nEstimated arrival: '+fmt(r.arrivalAt)+'\nEquipment: '+(r.equipment||'')+(r.notes?'\nNotes: '+r.notes:'');
   card.appendChild(p);var by=document.createElement('p');by.className='rr-yard-muted';by.textContent='Reported by '+(r.reportedByLabel||'RailroadRadar user')+' · Approved '+fmt(r.approvedAt||r.createdAt);card.appendChild(by);host.appendChild(card);
  });
 }catch(e){console.error('[yard reports] public load failed',e);host.textContent='Yard reports could not be loaded.';}
}
var adminRows=[];
function addAdminQueue(){
 var status=document.getElementById('admin-pending-status');if(!status)return;
 if(document.getElementById('rr-admin-yard-pending')){loadAdmin();return;}
 var section=document.createElement('section');section.id='rr-admin-yard-pending';section.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin:18px 0 6px"><h3 style="margin:0">Facility, Shopped &amp; Special-Move Reports</h3><button type="button" class="rr-btn secondary" id="rr-admin-yard-refresh">Refresh</button></div><p class="rr-modal-hint" id="rr-admin-yard-status">Loading pending reports…</p><div id="rr-admin-yard-list"></div>';status.insertAdjacentElement('afterend',section);
 section.addEventListener('click',function(ev){var yes=ev.target.closest('[data-yard-approve]'),no=ev.target.closest('[data-yard-reject]'),refresh=ev.target.closest('#rr-admin-yard-refresh');if(yes)review(yes.dataset.yardApprove,true);if(no)review(no.dataset.yardReject,false);if(refresh)loadAdmin();});
 loadAdmin();
}
function desc(r){
 if(r.reportType==='facility')return r.facility+' — '+(r.reason||'');
 if(r.reportType==='shopped')return 'Shopped at '+r.location+' — '+(r.reason||'');
 if(r.reportType==='removal')return (r.reason||'Not There Anymore')+' at '+r.location+' — approving removes '+(activeUnits(r).join(', ')||'this unit')+' from this facility';
 return 'Special move '+r.fromLocation+' → '+r.toLocation+' · '+fmt(r.departureAt)+' to '+fmt(r.arrivalAt)+' · '+(r.equipment||'')+(r.notes?' · '+r.notes:'');
}
async function loadAdmin(){
 var host=document.getElementById('rr-admin-yard-list'),status=document.getElementById('rr-admin-yard-status'),f=firestore();if(!host||!f)return;
 try{
  // pendingYardReports is admin-only to list. Before Firebase Auth restores the session the
  // read is unauthenticated and denied, so wait for a signed-in user; the auth listener reloads.
  if(!currentUser()){adminRows=[];host.innerHTML='';if(status)status.textContent='Waiting for sign-in…';return;}
  var snap=await f.collection('pendingYardReports').get();adminRows=snap.docs.map(function(d){return Object.assign({id:d.id},d.data()||{});});
  adminRows.sort(function(a,b){return (asDate(b.createdAt)||new Date(0))-(asDate(a.createdAt)||new Date(0));});
  host.innerHTML='';if(status)status.textContent=adminRows.length+' pending report(s)';if(!adminRows.length){host.textContent='No pending facility or special-move reports.';return;}
  adminRows.forEach(function(r){
   var card=document.createElement('article');card.className='rr-yard-admin-card';
   var title=document.createElement('strong');title.textContent=(r.reportType==='removal'?'REMOVAL REQUEST':(r.reportType||'Report').replace('_',' ').toUpperCase())+' · '+(r.locomotives||[]).join(', ');card.appendChild(title);
   var p=document.createElement('p');p.textContent=desc(r);card.appendChild(p);
   var by=document.createElement('p');by.className='rr-yard-muted';by.textContent='Submitted '+fmt(r.createdAt)+' by '+(r.reportedByLabel||'Unknown reporter');card.appendChild(by);
   var actions=document.createElement('div');actions.className='rr-yard-admin-actions';
   var yes=document.createElement('button');yes.type='button';yes.className='rr-btn';yes.textContent='Approve';yes.dataset.yardApprove=r.id;
   var no=document.createElement('button');no.type='button';no.className='rr-btn danger secondary';no.textContent='Reject';no.dataset.yardReject=r.id;
   actions.append(yes,no);card.appendChild(actions);host.appendChild(card);
  });
 }catch(e){console.error('[yard reports] admin load failed',e);if(status)status.textContent='Could not load pending yard reports.';}
}
async function removePairings(row){
 var f=firestore(),shopped=new Set((row.locomotives||[]).map(function(x){return String(x).trim();}).filter(Boolean));if(!shopped.size)return;
 var snap=await f.collection('trainReports').where('agency','==','mbta').get(),batch=f.batch(),changes=0;
 snap.docs.forEach(function(doc){
  var d=doc.data()||{};if(d.serviceDate!=null&&d.serviceDate!=='')return;var locos=Array.isArray(d.locomotives)?d.locomotives.slice():[];
  if(!locos.length&&(d.locomotiveId||d.locomotiveId2))locos=[d.locomotiveId,d.locomotiveId2].filter(Boolean).map(function(id){return {locomotiveId:String(id),unitName:String(id),locoType:'',locoIconUrl:null};});
  var remaining=locos.filter(function(l){return !shopped.has(String((l&&(l.locomotiveId||l.id))||'').trim());});
  if(remaining.length===locos.length)return;
  if(!remaining.length)batch.delete(doc.ref);
  else{var one=remaining[0],two=remaining[1]||{};batch.update(doc.ref,{locomotives:remaining,locomotiveId:one.locomotiveId||'',unitName:one.unitName||one.locomotiveId||'',locoType:one.locoType||'',locoIconUrl:one.locoIconUrl||null,locomotiveId2:two.locomotiveId||'',unitName2:two.unitName||'',locoType2:two.locoType||'',locoIconUrl2:two.locoIconUrl||null,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});}
  changes++;
 });
 if(changes)await batch.commit();
}
async function review(id,approve){
 var row=adminRows.find(function(x){return x.id===id;}),f=firestore();if(!row||!f)return;
 if(!approve&&!window.confirm('Reject this pending yard report?'))return;
 try{
  if(approve&&row.reportType==='removal'){
   var removedCount=await removeUnits(row.location,null,activeUnits(row),'report');
   var audit=Object.assign({},row);delete audit.id;audit.status='approved';audit.approvedAt=firebase.firestore.FieldValue.serverTimestamp();audit.approvedByUid=(currentUser()&&currentUser().uid)||null;audit.removedCount=removedCount;
   await f.collection('yardReports').doc(id).set(audit);
   if(window.rrFsCache)window.rrFsCache.drop('yardReports');
  }else if(approve){var data=Object.assign({},row);delete data.id;delete data.status;data.approvedAt=firebase.firestore.FieldValue.serverTimestamp();data.approvedByUid=(auth()&&auth().currentUser&&auth().currentUser.uid)||null;
   await f.collection('yardReports').doc(id).set(data);
   if(window.rrFsCache)window.rrFsCache.drop('yardReports');
   if(row.reportType==='shopped'&&row.agency==='mbta')await removePairings(row);
  }
  await f.collection('pendingYardReports').doc(id).delete();
  if(typeof window.showNotification==='function')window.showNotification(approve?(row.reportType==='removal'?'Removal approved':'Yard report approved'):'Yard report rejected');
  await loadAdmin();if(approve)await loadPublic();if(approve)loadAdminEquipment();notifyFacilityChange();
 }catch(e){console.error('[yard reports] review failed',e);if(typeof window.showNotification==='function')window.showNotification('Could not review report: '+(e.message||e),'error');}
}
function facilityNames(list){
 return (list||[]).map(function(f){return String(f&&f.name||'').trim();}).filter(Boolean);
}
function fillFacilityLists(list){
 var names=facilityNames(list);if(!names.length)names=FACILITIES.slice();
 function options(values){return values.map(function(v){return '<option value="'+esc(v)+'"></option>';}).join('');}
 var facilities=document.getElementById('rr-yard-facility-options');
 if(facilities)facilities.innerHTML=options(names);
 var special=document.getElementById('rr-yard-special-location-options');
 if(special)special.innerHTML=options(LOCATIONS.concat(names));
}
function refreshFacilityLists(){
 var load=typeof window.rrLoadFacilities==='function'?window.rrLoadFacilities():Promise.resolve(FACILITIES.map(function(name){return {name:name,agency:FACILITY_AGENCIES[name]||'mbta'};}));
 return load.then(fillFacilityLists).catch(function(){fillFacilityLists([]);});
}
window.rrOpenFacilityReport=function(facility){
 if(!facility||!facility.name)return;
 var user=auth()&&auth().currentUser;
 if(!user){
  if(typeof window.openSignupPrompt==='function')window.openSignupPrompt();
  return;
 }
 var agency=String(facility.agency||'mbta').toLowerCase()==='amtrak'?'amtrak':'mbta';
 if(typeof window.openReportTrainModal==='function')window.openReportTrainModal({agency:agency});
 addMapFields();
 refreshFacilityLists();
 var agencyEl=document.getElementById('report-agency');
 if(agencyEl){agencyEl.value=agency;agencyEl.dispatchEvent(new Event('change'));}
 var special=document.getElementById('rr-report-special-move');
 if(special&&special.checked){special.checked=false;special.dispatchEvent(new Event('change'));}
 var shopped=document.getElementById('rr-report-shopped');
 if(shopped){shopped.disabled=false;shopped.checked=true;shopped.dispatchEvent(new Event('change'));}
 var loc=document.getElementById('rr-report-shopped-location');
 if(loc)loc.value=facility.name;
 addGoneList();
 refreshGoneList();
};
// Marks units removed on every listed report at the facility (soft delete, kept for audit).
async function removeUnits(facilityName,facilityId,units,via){
 var f=firestore(),user=currentUser();
 if(!f)throw new Error('Reports are temporarily unavailable.');
 if(!user)throw new Error('Sign in as an admin to remove equipment.');
 var want=(units||[]).map(function(u){return String(u||'').trim();}).filter(Boolean);
 if(!want.length)return 0;
 var snap=await f.collection('yardReports').get(),batch=f.batch(),changes=0;
 snap.docs.forEach(function(doc){
  var d=doc.data()||{};
  if(!isListedReport(d)||(d.reportType!=='facility'&&d.reportType!=='shopped')||!sameFacility(d,facilityName,facilityId))return;
  var removed=Object.assign({},removedMap(d)),hit=false;
  (Array.isArray(d.locomotives)?d.locomotives:[]).forEach(function(id){
   var n=String(id||'').trim();
   if(n&&want.indexOf(n)>=0&&!removed[n]&&d.status!=='removed'){removed[n]={removedAt:firebase.firestore.FieldValue.serverTimestamp(),removedByUid:user.uid,removedVia:via||'admin'};hit=true;}
  });
  if(hit){batch.update(doc.ref,{removedUnits:removed});changes++;}
 });
 if(changes)await batch.commit();
 if(window.rrFsCache)window.rrFsCache.drop('yardReports');
 return changes;
}
function notifyFacilityChange(){try{window.dispatchEvent(new CustomEvent('rr-yard-reports-changed'));}catch(_){}}
window.rrAdminRemoveFacilityUnit=async function(facility,unit){
 var n=await removeUnits(facility&&facility.name,facility&&facility.id,[unit],'admin');
 notifyFacilityChange();
 loadAdminEquipment();
 return n;
};
async function isBannedUser(user){
 var f=firestore();if(!f||!user)return true;
 try{var b=await f.collection('bannedUsers').doc(user.uid).get();if(b.exists)return true;}catch(_){}
 try{if(user.email){var e=await f.collection('bannedEmails').doc(String(user.email).toLowerCase()).get();if(e.exists)return true;}}catch(_){}
 return false;
}
window.rrCanReportFacilityRemoval=async function(){
 var user=currentUser();
 if(!user||!user.emailVerified)return false;
 return !(await isBannedUser(user));
};
function chooseRemovalReason(unit,facilityName){
 return new Promise(function(resolve){
  var old=document.getElementById('rr-yard-gone-choice');if(old)old.remove();
  var wrap=document.createElement('div');wrap.id='rr-yard-gone-choice';wrap.className='rr-yard-gone-choice';
  wrap.innerHTML='<div class="rr-yard-gone-dialog" role="dialog" aria-modal="true" aria-labelledby="rr-yard-gone-title"><h3 id="rr-yard-gone-title">'+esc(unit)+' At '+esc(facilityName)+'</h3><p>Tell us why this unit should come off the list. An admin reviews every report before the unit is removed.</p><div class="rr-yard-gone-buttons"><button type="button" class="green" data-reason="Back In Service">Back In Service</button><button type="button" data-reason="Not There Anymore">Not There Anymore</button><button type="button" class="secondary" data-reason="">Cancel</button></div></div>';
  function done(v){wrap.remove();resolve(v);}
  wrap.addEventListener('click',function(ev){var b=ev.target.closest('button[data-reason]');if(b)done(b.getAttribute('data-reason')||null);else if(ev.target===wrap)done(null);});
  document.body.appendChild(wrap);
  var first=wrap.querySelector('button');if(first)first.focus();
 });
}
window.rrReportFacilityRemoval=async function(facility,unit){
 var f=firestore(),user=currentUser();
 if(!user){if(typeof window.openSignupPrompt==='function')window.openSignupPrompt();return false;}
 if(!user.emailVerified)throw new Error('Sign in with a verified email address to submit a report.');
 if(await isBannedUser(user))throw new Error('This account cannot submit reports.');
 var reason=await chooseRemovalReason(unit,facility.name);
 if(!reason)return false;
 var agency=String(facility.agency||'mbta').toLowerCase()==='amtrak'?'amtrak':'mbta';
 var data={reportType:'removal',agency:agency,locomotives:[String(unit)],location:String(facility.name),reason:reason,reportedByUid:user.uid,reportedByLabel:'Reporter',reportedByDisplayMode:'first_initial',reportedByVerified:false,createdAt:firebase.firestore.FieldValue.serverTimestamp(),status:'pending'};
 var settings={};try{var us=await f.collection('userSettings').doc(user.uid).get();if(us.exists)settings=us.data()||{};}catch(_){}
 data.reportedByLabel=labelFor(user,settings);data.reportedByDisplayMode=String(settings.reportDisplayMode||'first_initial');
 if(['first_initial','full_name','anonymous','custom'].indexOf(data.reportedByDisplayMode)<0)data.reportedByDisplayMode='first_initial';
 try{var vr=await f.collection('verifiedReporters').doc(user.uid).get();data.reportedByVerified=!!vr.exists;}catch(_){}
 await f.collection('pendingYardReports').add(data);
 if(typeof window.showNotification==='function')window.showNotification('Thanks! Your report was submitted for admin approval.');
 return true;
};
// Report modal: offer removal for units currently listed at the chosen facility.
var goneUnits={};
async function refreshGoneList(){
 var host=document.getElementById('rr-yard-gone'),f=firestore();if(!host||!f)return;
 var shopped=document.getElementById('rr-report-shopped');
 var name=String((document.getElementById('rr-report-shopped-location')||{}).value||'').trim();
 if(!shopped||!shopped.checked||!name){host.hidden=true;return;}
 if(!(await window.rrCanReportFacilityRemoval())){host.hidden=true;return;}
 try{
  var pubBundle=(window.rrFsCache&&window.rrFsCache.getPublicReports)?await window.rrFsCache.getPublicReports():null;var snap=(pubBundle&&Array.isArray(pubBundle.yardReports))?window.rrFsCache.snapFromRows(pubBundle.yardReports):(window.rrFsCache?await window.rrFsCache.query('yardReports',window.rrFsCache.PUBLIC_TTL,function(){return f.collection('yardReports').get();}):await f.collection('yardReports').get());
  var units=[];
  snap.docs.forEach(function(doc){var d=doc.data()||{};if(!isListedReport(d)||(d.reportType!=='facility'&&d.reportType!=='shopped')||!sameFacility(d,name,null))return;activeUnits(d).forEach(function(u){if(units.indexOf(u)<0)units.push(u);});});
  units.sort(function(a,b){return a.localeCompare(b,undefined,{numeric:true});});
  if(!units.length){host.hidden=true;return;}
  goneUnits={};units.forEach(function(u,i){goneUnits[i]=u;});
  host.hidden=false;
  host.querySelector('.rr-yard-gone-list').innerHTML=units.map(function(u,i){return '<button type="button" data-gone="'+i+'">'+esc(u)+' · Back In Service / Not There Anymore</button>';}).join('');
 }catch(_){host.hidden=true;}
}
function addGoneList(){
 var fields=document.getElementById('rr-report-shopped-fields');if(!fields||document.getElementById('rr-yard-gone'))return;
 var box=document.createElement('div');box.id='rr-yard-gone';box.className='rr-yard-gone';box.hidden=true;
 box.innerHTML='<p class="rr-yard-gone-title">No Longer Here?</p><div class="rr-yard-gone-list"></div><p class="rr-yard-help">Report a listed unit that is back in service or not there anymore. An admin approves it before it is removed.</p>';
 fields.appendChild(box);
 box.addEventListener('click',function(ev){
  var b=ev.target.closest('button[data-gone]');if(!b)return;
  var unit=goneUnits[b.getAttribute('data-gone')],name=String((document.getElementById('rr-report-shopped-location')||{}).value||'').trim();
  if(!unit||!name)return;
  var agency=String((document.getElementById('report-agency')||{}).value||'mbta').toLowerCase();
  b.disabled=true;
  window.rrReportFacilityRemoval({name:name,agency:agency},unit).then(function(sent){
   b.disabled=false;
   if(sent){var modal=document.getElementById('report-train-modal');if(modal){modal.classList.remove('open');modal.setAttribute('aria-hidden','true');}}
  }).catch(function(e){b.disabled=false;formError(e&&e.message?e.message:'Could not submit this report.');});
 });
 var loc=document.getElementById('rr-report-shopped-location'),shopped=document.getElementById('rr-report-shopped');
 if(loc){loc.addEventListener('change',refreshGoneList);loc.addEventListener('input',refreshGoneList);}
 if(shopped)shopped.addEventListener('change',function(){setTimeout(refreshGoneList,0);});
}
// Admin Facilities tab: listed equipment with a Remove button per unit.
var adminEquipRows=[];
function addAdminEquipment(){
 var pane=document.getElementById('admin-pane-facilities');if(!pane||document.getElementById('rr-admin-facility-equipment'))return;
 var sec=document.createElement('section');sec.id='rr-admin-facility-equipment';sec.className='rr-yard-equip';
 sec.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 6px"><h3 style="margin:0">Reported Equipment</h3><button type="button" class="rr-btn secondary" id="rr-admin-equip-refresh">Refresh</button></div><p class="rr-modal-hint">Stored and shopped units listed at each facility. Remove takes a unit off the facility list right away.</p><p class="rr-modal-hint" id="rr-admin-equip-status">Loading equipment…</p><div class="rr-admin-table-wrap"><table class="rr-admin-table"><thead><tr><th>Facility</th><th>Unit</th><th>Status</th><th>Reported By</th><th>Approved</th><th></th></tr></thead><tbody id="rr-admin-equip-list"></tbody></table></div><details id="rr-admin-equip-removed-wrap" hidden><summary>Recently Removed</summary><div class="rr-admin-table-wrap"><table class="rr-admin-table"><thead><tr><th>Facility</th><th>Unit</th><th>Removed</th></tr></thead><tbody id="rr-admin-equip-removed"></tbody></table></div></details>';
 pane.appendChild(sec);
 sec.addEventListener('click',function(ev){
  if(ev.target.closest('#rr-admin-equip-refresh')){if(window.rrFsCache)window.rrFsCache.drop('yardReports');loadAdminEquipment();return;}
  var b=ev.target.closest('button[data-equip-remove]');if(!b)return;
  var row=adminEquipRows[Number(b.getAttribute('data-equip-remove'))];if(!row)return;
  if(!window.confirm('Remove '+row.unit+' from '+row.facility+'?'))return;
  b.disabled=true;
  var status=document.getElementById('rr-admin-equip-status');
  removeUnits(row.facility,row.facilityId,[row.unit],'admin').then(function(){notifyFacilityChange();return loadAdminEquipment();}).catch(function(e){b.disabled=false;if(status)status.textContent='Could not remove this unit: '+((e&&e.message)||e);});
 });
 loadAdminEquipment();
}
async function loadAdminEquipment(){
 var body=document.getElementById('rr-admin-equip-list'),status=document.getElementById('rr-admin-equip-status'),f=firestore();if(!body||!f)return;
 try{
  var facs=[];
  try{var fs=await f.collection('facilities').get();fs.docs.forEach(function(d){var x=d.data()||{};facs.push({id:d.id,name:String(x.name||'').trim()});});}catch(_){}
  if(!facs.length)facs=FACILITIES.map(function(n){return {id:'',name:n};});
  var snap=await f.collection('yardReports').get(),rows=[],removedRows=[],seen={};
  var docs=snap.docs.map(function(d){return Object.assign({id:d.id},d.data()||{});});
  docs.forEach(function(r){
   if(r.reportType==='removal'||(r.reportType!=='facility'&&r.reportType!=='shopped'))return;
   var fac=facs.filter(function(x){return sameFacility(r,x.name,x.id);})[0]||{id:'',name:placeOf(r)};
   (Array.isArray(r.locomotives)?r.locomotives:[]).forEach(function(id){
    var u=String(id||'').trim();if(!u)return;
    if(isUnitRemoved(r,u)){var info=removedMap(r)[u]||{};removedRows.push({facility:fac.name,unit:u,at:info.removedAt||r.removedAt||null});return;}
    if(r.status==='pending')return;
    var key=fac.name+'|'+u;if(seen[key])return;seen[key]=true;
    rows.push({facility:fac.name,facilityId:fac.id,unit:u,status:r.reportType==='shopped'?'Shopped':'Stored',by:r.reportedByLabel||'',at:r.approvedAt||r.createdAt});
   });
  });
  rows.sort(function(a,b){return a.facility.localeCompare(b.facility)||a.unit.localeCompare(b.unit,undefined,{numeric:true});});
  adminEquipRows=rows;
  body.innerHTML=rows.map(function(r,i){return '<tr><td>'+esc(r.facility)+'</td><td>'+esc(r.unit)+'</td><td>'+esc(r.status)+'</td><td>'+esc(r.by)+'</td><td>'+esc(fmt(r.at))+'</td><td><div class="rr-yard-equip-actions"><button type="button" class="rr-btn danger secondary" data-equip-remove="'+i+'">Remove</button></div></td></tr>';}).join('');
  if(status)status.textContent=rows.length?rows.length+' listed unit'+(rows.length===1?'':'s'):'No stored or shopped units are listed.';
  var wrap=document.getElementById('rr-admin-equip-removed-wrap'),rb=document.getElementById('rr-admin-equip-removed');
  if(wrap&&rb){
   removedRows.sort(function(a,b){return (asDate(b.at)||new Date(0))-(asDate(a.at)||new Date(0));});
   wrap.hidden=!removedRows.length;
   rb.innerHTML=removedRows.slice(0,50).map(function(r){return '<tr class="rr-yard-equip-removed"><td>'+esc(r.facility)+'</td><td>'+esc(r.unit)+'</td><td>'+esc(fmt(r.at))+'</td></tr>';}).join('');
  }
 }catch(e){console.error('[yard reports] admin equipment load failed',e);if(status)status.textContent='Could not load listed equipment.';}
}
window.rrLoadAdminFacilityEquipment=loadAdminEquipment;
function boot(){style();addDisclaimer();wireMap();addGoneList();refreshFacilityLists();addPublicTab();addAdminQueue();addAdminEquipment();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
if(window.firebase&&firebase.auth){try{firebase.auth().onAuthStateChanged(function(){addAdminQueue();addAdminEquipment();});}catch(_){}}
window.addEventListener('rr-yard-reports-changed',function(){loadAdminEquipment();});
})();