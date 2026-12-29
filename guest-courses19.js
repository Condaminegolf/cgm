(()=>{'use strict';const $=id=>document.getElementById(id), API='https://ezyeexvpuuzmnjpoxqay.supabase.co',KEY='sb_publishable_mRNgVa5HNIjs3-7ejM441Q_udpjxvTH';
const chinchilla=location.pathname.endsWith('chinchilla.html');
const slug=chinchilla?'chinchilla':'miles',title=chinchilla?'Chinchilla':'Miles';
const center=chinchilla?[-26.74274,150.632996]:[-26.66742,150.19078],prefix='cgm-'+slug+'-';
let course=null,hole=1,position=null,target=null,watch=null,marker=null,rings=false;const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(prefix+k))??f}catch{return f}},write=(k,v)=>{localStorage.setItem(prefix+k,JSON.stringify(v));window.GolfBackup?.changed(prefix+k)};let scores=read('scores',Array(9).fill(null)),rounds=read('rounds',[]);const map=window.CGMMapInstance=L.map('map',chinchilla?{maxZoom:22}:{}).setView(center,16);
if(chinchilla)createChinchillaBasemap(map,$('chinchillaMapSource'));else L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:20,maxNativeZoom:19,attribution:'© Esri and contributors'}).addTo(map);let layer=L.layerGroup().addTo(map);function msg(s){$('status').textContent=s}
function hav(a,b){if(!a||!b)return null;let r=Math.PI/180,dl=(b[1]-a[1])*r,d=(b[0]-a[0])*r,aa=Math.sin(d/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dl/2)**2;return 12742000*Math.asin(Math.min(1,Math.sqrt(aa)))}
function shown(d){return Number.isFinite(d)?Math.round(d)+' m':'—'}
function advice(){SmartCaddie.refresh()}
const pinIcon=L.divIcon({className:'s19-pin',html:'<span></span>',iconSize:[26,26],iconAnchor:[13,13]});
function draw(){layer.clearLayers();let h=course?.holes?.[hole];if(!h)return;if(h.fairway?.length>=3)L.polygon(h.fairway,{color:'#bcdf96',fillOpacity:.18}).addTo(layer);const dot=(p,c,label)=>L.circleMarker(p,{radius:7,color:'#fff',fillColor:c,fillOpacity:1,weight:2}).bindTooltip(label).addTo(layer);L.polyline(Golf18.fairwayGuide?.(h)??[h.tee,h.green],{color:'#d2e898',weight:2.5,opacity:.9,interactive:false,smoothFactor:1,className:'fairway-guide'}).addTo(layer);dot(h.green,'#d2e898','Green');dot(h.tee,'#64b9ff','Tee');(h.hazards||[]).forEach((p,i)=>dot(p,'#ff7a71','Hazard '+(i+1)));if(position)dot(position,'#00c9e2','Position');if(!target&&marker){marker.remove();marker=null}
if(target){
 if(!marker){
   marker=L.marker(target,{draggable:true,autoPan:true,icon:pinIcon,alt:'Landing marker'}).addTo(map);
   marker.on('dragstart',()=>marker.moving=true);
   marker.on('dragend',e=>{marker.moving=false;const p=e.target.getLatLng();target=[p.lat,p.lng];draw()});
 }else if(!marker.moving)marker.setLatLng(target);
 L.polyline([target,h.green],{color:'#ffa745',weight:2,interactive:false}).addTo(layer);if(position)L.polyline([position,target],{color:'#ffa745',dashArray:'6 6',interactive:false}).addTo(layer)}if(rings)[100,150,200].forEach(r=>L.circle(h.green,{radius:r,fillOpacity:0,color:'#ffde8b',weight:1}).addTo(layer));$('greenDistance').textContent=shown(hav(position,h.green));$('markerDistance').textContent=shown(hav(position,target));$('remainingDistance').textContent=shown(hav(target,h.green));advice()}
const tracker=CGMHoleProgression.create(read('progress',null),()=>course?.holes);
hole=tracker.status().activeHole;
const saveProgress=()=>{try{write('progress',tracker.status())}catch{msg('Unable to save the current hole.')}};
function selected(automatic=false){
  if(!course)return;
  hole=Number($('hole').value);
  if(automatic!==true)tracker.manualSelect(hole);
  saveProgress();target=null;if(!locationWatch.on())position=course?.holes?.[hole]?.tee||null;draw();const h=course?.holes?.[hole];if(h)map.fitBounds(L.latLngBounds([h.green,h.tee,...(h.fairway||[])]),{paddingTopLeft:[24,110],paddingBottomRight:[24,100],maxZoom:18,animate:false});drawScore();
document.dispatchEvent(new CustomEvent('cgm:holechange',{detail:{hole}}));
}
function drawScore(){let h=course?.holes||{};
$('scoreGrid').replaceChildren();for(let i=1;i<=9;i++){let label=document.createElement('label');label.textContent='Hole '+i+' · Par '+(h[i]?.par??'—');let input=document.createElement('input');input.type='number';input.min='1';input.max='30';input.inputMode='numeric';input.value=scores[i-1]??'';input.readOnly=Golf18.finished();input.addEventListener('input',()=>{let v=input.value.trim(),n=Number(v);if(v&&(!Number.isInteger(n)||n<1||n>30)){input.value=scores[i-1]??'';return}scores[i-1]=v?n:null;try{write('scores',scores);document.dispatchEvent(new CustomEvent('cgm:scorecard-saved'))}catch{document.dispatchEvent(new CustomEvent('cgm:storage-error'));alert('Storage unavailable. Export the scorecard before closing.')}drawTotal()});label.append(input);$('scoreGrid').append(label)}drawTotal()}
function drawTotal(){let total=scores.reduce((n,s)=>n+(s||0),0),played=scores.filter(x=>x!==null).length,par=scores.reduce((n,s,i)=>n+(s==null?0:(course?.holes?.[i+1]?.par||0)),0);$('total').textContent=played+' / 9 holes · '+total+' strokes'+(played&&course?' · '+(total-par>=0?'+':'')+(total-par)+' vs par':played?' · Par unavailable':'')}
function renderRounds(){$('rounds').replaceChildren();if(!rounds.length){$('rounds').textContent='No '+title+' rounds saved';return}rounds.forEach(r=>{const p=document.createElement('p');p.textContent=r.date+' · '+r.total+' strokes · '+r.holes+'/9 holes';if(r.end){const view=document.createElement('button');view.type='button';view.textContent='Summary';view.onclick=()=>Golf18.summary(r);p.append(' ',view)}$('rounds').append(p)})}
function csv(){let s='Hole,Par,Strokes\n'+Array.from({length:9},(_,i)=>[i+1,course?.holes?.[i+1]?.par||'',scores[i]??''].join(',')).join('\n');download(slug+'-scorecard.csv',s,'text/csv')}
function download(name,data,type){let u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function validLayout(d){
  const pair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180;
  return Array.from({length:9},(_,i)=>d?.holes?.[i+1]).every(h=>h&&pair(h.tee)&&pair(h.green)&&
    Number.isInteger(+h.par)&&+h.par>=3&&+h.par<=6&&
    [h.fairway||[],h.hazards||[]].every(a=>Array.isArray(a)&&a.every(pair)));
}
let loading=false,revision=null;
function layoutNotice(state){
  const offline=state==='offline';
  const detail=!course?'No saved layout. Connect to load the holes and pars. Strokes still save here.':
    offline?'Using the saved course layout. Aerial imagery needs reception.':
    state==='storage'?'Course loaded. Free up space to keep the layout offline.':
    'Course ready · revision '+revision+' · Social rounds only';
  $('setupStatus').textContent=title+' · '+detail;
  $('setupStatus').style.borderColor=course?'#639d71':'#c07444';
  const notice=$('awayNotice20')||document.createElement('p');
  notice.id='awayNotice20';notice.className='note';
  if(!notice.isConnected)$('setupStatus').before(notice);
  notice.textContent=detail;notice.hidden=state==='ready';
  if($('awayStart'))$('awayStart').before(notice);
  if(!course||offline)msg(detail);
  if($('guestQuality')&&!locationWatch.on())$('guestQuality').textContent=course?(offline?'Saved layout':'Social round'):'Scores only';
}
function applyLayout(row,cached){
  const first=!course;
  if(!first&&row.revision===revision){layoutNotice(cached?'offline':'ready');return}
  course=row.layout;revision=row.revision;
  $('gps').disabled=false;
  const options=[];
  for(let i=1;i<=9;i++){
    const h=course.holes[i];h.par=Number(h.par);
    options.push(new Option('Hole '+i+' · Par '+h.par,i));
  }
  $('hole').replaceChildren(...options);$('hole').value=String(hole);
  $('pars').textContent='Nine-hole par: '+options.reduce((n,_,i)=>n+course.holes[i+1].par,0);
  selected(true);Golf18.draw();
  if(!Golf18.finished())locationWatch.resume();
  layoutNotice(cached?'offline':'ready');
}
async function loadCourse(){
  if(loading)return;
  loading=true;
  const cancel=new AbortController(),timer=setTimeout(()=>cancel.abort(),9000);
  try{
    const r=await fetch(API+'/rest/v1/golf_guest_courses?slug=eq.'+slug+'&select=layout,revision',
      {headers:{apikey:KEY},cache:'no-store',signal:cancel.signal});
    if(!r.ok)throw Error();
    const row=(await r.json())[0];
    if(!validLayout(row?.layout))throw Error();
    applyLayout(row,false);
    try{write('layout20',row)}catch{layoutNotice('storage')}
  }catch{layoutNotice('offline')}
  finally{clearTimeout(timer);loading=false}
}
function themeApply(){let t=read('theme','dark');document.documentElement.dataset.theme=t;$('theme').textContent=t==='dark'?'☀ Light':'🌙 Dark'}themeApply();$('theme').onclick=()=>{write('theme',read('theme','dark')==='dark'?'light':'dark');themeApply()};
$('courseMenu').onclick=()=>{$('drawer').hidden=false;$('courseMenu').setAttribute('aria-expanded','true')};
$('closeMenu').onclick=()=>{$('drawer').hidden=true;$('courseMenu').setAttribute('aria-expanded','false')};
$('hole').onchange=selected;$('fit').onclick=()=>{const h=course?.holes?.[hole];if(h)map.fitBounds(L.latLngBounds([h.green,h.tee,...(h.fairway||[])]),{paddingTopLeft:[24,110],paddingBottomRight:[24,100],maxZoom:18,animate:false})};
$('targetChoice').onchange=advice;$('caddie').addEventListener('toggle',advice);$('useTee').onclick=()=>{if(!course)return;locationWatch.stop();position=course.holes[hole].tee;draw()};
$('clearMarker').onclick=()=>{target=null;draw()};
$('ringToggle').onclick=()=>{rings=!rings;draw()};const locationWatch=window.GolfGPS=createGolfGPS({
    lost:()=>{position=null;draw()},
    fix:(pt,accuracy,stamp)=>{
      position=pt;
      if(!course||Golf18.finished()||!$('autoAway20')?.checked){draw();return}
      const event=tracker.observe(pt,accuracy,stamp);
      if(event.changed){
        Golf18.begin();saveProgress();
        if(event.advanced){$('hole').value=String(event.to);selected(true)}
        if(event.advanced||event.reason==='final_green'){
          document.dispatchEvent(new CustomEvent('cgm:advanced',{detail:{from:event.from||9,to:event.to||9}}));
        }
      }
      draw();return event.pending;
    },
    change:on=>{$('gps').textContent=on?'Stop GPS':'◎ Live GPS';if(!on){position=course?.holes[hole]?.tee;draw()}},
    label:t=>{msg(t);if($('guestQuality'))$('guestQuality').textContent=t}
 });
 $('gps').onclick=()=>{if(course)locationWatch.on()?locationWatch.stop():locationWatch.start()};
 SmartCaddie.connect({
    read:()=>({h:course?.holes?.[hole],hole,position,target,gps:locationWatch.on(),accuracy:locationWatch.read()?.accuracy}),
    place:p=>{target=p;draw()}
 });
 window.GolfGuest={
    scores:()=>scores.slice(),pars:()=>Array.from({length:9},(_,i)=>course?.holes?.[i+1]?.par||null),
    history:()=>rounds.map(x=>({...x,strokes:x.scores})),
    save:(id,name,meta)=>{const entry={id,name,date:new Date().toLocaleDateString('en-AU'),holes:scores.filter(x=>x!=null).length,total:scores.reduce((s,n)=>s+(n||0),0),scores:[...scores],...meta};const next=[entry,...rounds.filter(x=>x.id!==id)];write('rounds',next);rounds=next;renderRounds()}
 };
 map.on('click',e=>{if(!course)return;target=[e.latlng.lat,e.latlng.lng];draw()});$('saveRound').onclick=()=>{if(scores.some(Boolean)){
  try{GolfGuest.save(Golf18.roundID(),Golf18.name(),{pars:GolfGuest.pars()});$('saveRound').textContent='Saved on this device'}
  catch{Golf18.toast('Storage full. Export the scorecard to keep it.')}
}else Golf18.toast('Enter at least one score first.')};
$('clearScores').onclick=()=>{if(!confirm('Start a new '+title+' scorecard?'))return;try{write('scores',Array(9).fill(null))}catch{alert('Storage unavailable. Your current scores are unchanged.');return}scores=Array(9).fill(null);tracker.startNew(1);saveProgress();$('saveRound').textContent='Save round';drawScore();$('hole').value='1';selected();document.dispatchEvent(new CustomEvent('cgm:round-reset'))};
$('exportScores').onclick=csv;$('exportRounds').onclick=()=>download(slug+'-past-rounds.json',JSON.stringify(rounds,null,2),'application/json');drawScore();renderRounds();advice();
const opt=document.createElement('label');
opt.className='autoAway20';opt.innerHTML='<input type="checkbox" id="autoAway20"> Advance at the next tee with GPS';
$('ringToggle').parentElement.after(opt);
$('autoAway20').checked=read('autoHole',true);
$('autoAway20').onchange=()=>{try{write('autoHole',$('autoAway20').checked)}catch{}};
const local=read('layout20');
if(validLayout(local?.layout))applyLayout(local,true);
else $('gps').disabled=true;
loadCourse();
window.addEventListener('online',loadCourse);
window.addEventListener('offline',()=>layoutNotice('offline'));})();
