/* Condamine Golf 21. A round, a GPS watch, a share link and an event have
   independent lifetimes. Only New round and Finish round close a card. */
window.Golf18=(()=>{
'use strict';
const $=id=>document.getElementById(id);
const course=location.pathname.endsWith('miles.html')?'Miles':location.pathname.endsWith('chinchilla.html')?'Chinchilla':'Condamine';
const home=course==='Condamine';
// The guide belongs to the hole, independent of the GPS fix or the shot marker.
const guides=new WeakMap();
function fairwayGuide(h){
  if(guides.has(h))return guides.get(h);
  const direct=[h.tee,h.green], boundary=h.fairway;
  if(!Array.isArray(boundary)||boundary.length<3)return direct;
  if(!boundary.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])))return direct;
  const [lat,lon]=h.tee, scale=111200*Math.cos(lat*Math.PI/180);
  const xy=([y,x])=>[(x-lon)*scale,(y-lat)*111200];
  const ring=boundary.map(xy),tee=[0,0],pin=xy(h.green);
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const mix=(a,b,t=.5)=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
  function nearest(p,path){
    let d=Infinity,point,index;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b[0]-a[0],dy=b[1]-a[1];
      const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
      const q=mix(a,b,t),r=dist(p,q);
      if(r<d){d=r;point=q;index=i-1+t}
    }
    return {d,point,index};
  }
  // Split the perimeter into two sides at the ends of the hole.
  const closed=[...ring,ring[0]],start=nearest(tee,closed),end=nearest(pin,closed);
  function side(a,b){
    const chain=[a.point],last=b.index+(b.index<a.index?ring.length:0);
    for(let i=Math.floor(a.index)+1;i<last;i++)chain.push(ring[i%ring.length]);
    return chain.concat([b.point]);
  }
  if(start.index===end.index)return direct;
  const left=side(start,end),right=side(end,start).reverse();
  function length(path){
    return path.reduce((sum,p,i)=>i?sum+dist(p,path[i-1]):0,0);
  }
  const span=(length(left)+length(right))/2;
  if(!Number.isFinite(span)||span<5||span>2500||dist(tee,pin)<2)return direct;
  const count=Math.min(200,Math.max(12,Math.ceil(span/4)));
  function sample(path){
    const step=length(path)/count;
    let j=1,walked=0;
    return Array.from({length:count+1},(_,i)=>{
      const at=i*step;
      while(j<path.length-1 && walked+dist(path[j-1],path[j])<at){
        walked+=dist(path[j-1],path[j]);j++;
      }
      return mix(path[j-1],path[j],(at-walked)/(dist(path[j-1],path[j])||1));
    });
  }
  // Start between equal fractions of each side. On doglegs the outside edge
  // is longer, so refine against the nearest edges in metres at each station.
  const opposite=sample(right);
  let route=sample(left).map((p,i)=>mix(p,opposite[i]));
  const a=nearest(tee,route),b=nearest(pin,route);
  route=[tee,...route.slice(Math.ceil(a.index),Math.floor(b.index)+1),pin];
  for(let pass=0;pass<7;pass++){
    route=sample(route);
    route=route.map((p,i)=>{
      if(!i)return tee;
      if(i===count)return pin;
      const u=nearest(p,left),v=nearest(p,right),w=dist(u.point,v.point);
      const k=w>0.1?(v.d*v.d-u.d*u.d)/(2*w*w):0;
      const mid=[p[0]+(v.point[0]-u.point[0])*k,p[1]+(v.point[1]-u.point[1])*k];
      return mix(p,mid,Math.min(.85,dist(p,tee)/18,dist(p,pin)/18));
    });
    route=route.map((p,i)=>i&&i<count?mix(p,mix(route[i-1],route[i+1]),.6):p);
  }
  // Ease onto the real tee and flag when either is off-centre in the end cap.
  const approach=Math.min(Math.floor(count/4),Math.round(20*count/span));
  for(let i=1;i<approach;i++){
    const t=i/approach;
    route[i]=mix(mix(tee,route[approach],t),route[i],t*t);
    route[count-i]=mix(mix(pin,route[count-approach],t),route[count-i],t*t);
  }
  const points=route.map(([x,y])=>[lat+y/111200,lon+x/scale]);
  points[0]=h.tee;points[count]=h.green;
  guides.set(h,points);
  return points;
}

const read=(key,fallback=null)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const write=(key,val)=>{try{localStorage.setItem(key,JSON.stringify(val));window.GolfBackup?.changed(key);return true}catch{return false}};
const key='cgm18-round-'+course,profile='cgm18-local-name',install='cgm18-install',book='cgm18-distances';
const name=()=>read(profile,'')||'Guest';
const getName=()=>$('ui163PlayerName')?.value.trim()||name();
const api=()=>window.CGMCondamineRound;
const getScores=()=>home?api()?.getScores()||[]:window.GolfGuest?.scores()||[];
const pars=()=>home?[4,4,4,4,3,4,5,4,4]:GolfGuest.pars();
const played=()=>getScores().filter(Boolean).length;
const uuid=()=>crypto.randomUUID?.()||String(Date.now());
let record=read(key,{}),dlg,installEvent=null,shot=null,ready=false;
const finished=()=>!!record.end, active=()=>!!record.start&&!record.end,roundID=()=>record.id;
const online=()=>navigator.onLine;
const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e});
window.addEventListener('appinstalled',()=>{installEvent=null;write(install,true);if(dlg?.open&&dlg.dataset.page==='install')askProfile()});
function text(id,s){const el=$(id);if(el&&el.textContent!==s)el.textContent=s}
// Keep notifications clear of the target switch and the navigation below the map.
function placeToast(){
  const notice=$('g18Toast'),target=$('ui181Target'),nav=$('cgmV16Tabs');
  if(!notice||notice.hidden||!target||!nav)return;
  const y=target.getBoundingClientRect().top;
  const overlaps=nav.getBoundingClientRect().bottom>innerHeight-notice.offsetHeight-55;
  notice.style.bottom=overlaps&&y>notice.offsetHeight+105&&y<innerHeight?
    Math.max(18,Math.ceil(innerHeight-y)+16)+'px':'';
}
window.addEventListener('scroll',placeToast,{passive:true});
window.addEventListener('resize',placeToast);
function toast(message,link=false){
  const n=$('g18Toast');if(!n)return;
  n.textContent=message;n.hidden=false;placeToast();n.onclick=()=>{n.hidden=true;if(link)window.CGMV16OpenTab?.('competition')};
  clearTimeout(n.timer);n.timer=setTimeout(()=>{n.hidden=true},6500);
}
function modal(page,title,body){
  const d=dlg;d.dataset.page=page;
  d.innerHTML='<div class="g18-head"><img src="icon-192.png" width="40" height="40" alt=""><span>'+course+' · Golf</span><button type="button" aria-label="Close" id="g18Close">×</button></div><h2 id="g18Title"></h2>'+body;
  text('g18Title',title);
  $('g18Close').onclick=()=>d.close();
  if(!d.open)d.showModal();
  d.scrollTop=0;return d;
}
function askProfile(){
  if(!read(profile))editProfile();else if(dlg.open)dlg.close();
}
function editProfile(){
  modal('profile',read(profile)?'Edit your profile':'What’s your name?',
    '<p>Your name fills in your scorecard. Supabase privately backs up your bag, confirmed shots and rounds. Only a competition upload puts your name on the leaderboard.</p>'+
    '<form id="g18Profile"><label>Player name<input id="g18Name" required minlength="2" maxlength="50" autocomplete="name" placeholder="Your name"></label>'+
    '<p id="g18ProfileError" role="status"></p><button class="hot">Save profile</button></form><button id="profileBackup21" type="button">'+(read(profile)?'Player backup &amp; recovery':'Restore with a code')+'</button><button id="g18Later">Later</button>');
  $('g18Name').value=read(profile,'')||$('ui163PlayerName')?.value||'';
  $('g18Later').onclick=()=>dlg.close();
  $('profileBackup21').onclick=()=>GolfBackup.open(!read(profile));
  $('g18Profile').onsubmit=e=>{
    e.preventDefault();const n=$('g18Name').value.trim();
    if(n.length<2||/[\x00-\x1f]/.test(n))return text('g18ProfileError','Enter at least two characters.');
    if(!write(profile,n))return text('g18ProfileError','Storage unavailable. Allow website data to save your profile.');
    if(home&&!finished()&&!window.CGMV16Competition?.hasPending()){
      $('ui163PlayerName').value=n;$('ui163PlayerName').dispatchEvent(new Event('input',{bubbles:true}));
    }
    dlg.close();draw();
  };
}
function installPrompt(){
  if(standalone()){write(install,true);askProfile();return}
  modal('install','Add Golf to your Home Screen?',
    '<p>Open your scorecard and course map from one icon. Keep the Condamine aerial ready for days with patchy reception.</p>'+
    '<button class="hot" id="g18Yes">Yes, add to Home Screen</button><button id="g18No">Continue in browser</button>');
  const skip=()=>{write(install,true);askProfile()};
  $('g18No').onclick=skip;
  $('g18Close').onclick=skip;
  $('g18Yes').onclick=async()=>{
    write(install,true);
    if(installEvent){
      const e=installEvent;installEvent=null;
      try{await e.prompt();await e.userChoice;askProfile();return}catch{}
    }
    const ios=/iPhone|iPod|iPad/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    modal('install','Add the golf icon',
      (ios?'<ol><li>In Safari, tap <b>Share</b>. You may need to tap <b>More</b> first.</li><li>Choose <b>Add to Home Screen</b>.</li><li>Leave <b>Open as Web App</b> on if shown, then tap <b>Add</b>.</li></ol>':
       '<p>In the browser menu, choose <b>Install app</b> or <b>Add to Home Screen</b> and confirm. If neither appears, open this site in Safari or Chrome.</p>')+
      '<p>Open the new icon to set up your name there. Website data can be separate in your browser.</p><button class="hot" id="g18Next">Continue here instead</button>');
    $('g18Next').onclick=askProfile;
  };
}
function begin(){
  if(!ready||finished()||active())return;
  record.start=Date.now();write(key,record);draw();
}
function beforeNew(){
  if(!ready||!api())return false;
  return true;
}
function newCard(){
  record={id:home?api().getId():uuid(),start:Date.now()};
  clearShot();write(key,record);
  if(home&&read(profile))$('ui163PlayerName').value=name();
  draw();
}
function duration(start,end){
  if(!start||!end||start>end)return '—';
  const minutes=Math.floor((end-start)/60000);
  if(minutes<1)return '<1 min';
  return (minutes>=60?Math.floor(minutes/60)+'h ':'')+(minutes%60)+'m';
}
function finish(){
  if(finished())return summary(record);
  const scores=getScores(),n=played();
  if(!active()&&!n){toast('Start a round or enter a score first.');return}
  const who=getName().length>=2?getName():name();
  if(!confirm(n<9?'Finish with '+n+' of 9 scores? This saves a partial round and stops GPS.':'Finish this round and save your scorecard? Your competition upload is a separate choice.'))return;
  const data={...record,end:Date.now(),name:who,strokes:scores,pars:pars(),checked:window.CGMV16Competition?.count()||0};
  const meta={start:data.start,end:data.end,pars:data.pars,checked:data.checked};
  try{
    if(home)api().saveLocal(who,meta);else GolfGuest.save(data.id,who,meta);
    if(!write(key,data))throw Error('Could not store round status. Please free up space.');
  }catch(e){toast(e.message);return}
  record=data;clearShot();if(home)$('ui163PlayerName').value=who;window.GolfGPS?.stop();
  if(home&&window.CGMShareRound?.endLink(true)===false)toast('Could not queue the link update. Stop sharing in Share.');
  draw();summary(record);
}
function summary(item){
  const scores=item.strokes||item.scores||[],ps=item.pars||pars();
  const played=scores.map((v,i)=>v!=null?i:-1).filter(i=>i>=0);
  const total=played.reduce((s,i)=>s+scores[i],0);
  const valid=played.length&&played.every(i=>Number(ps[i])>=3);
  const delta=valid?played.map(i=>scores[i]-ps[i]):[];
  const diff=delta.reduce((a,b)=>a+b,0);
  const history=home?api().history():GolfGuest.history();
  const prior=history.filter(x=>x.id!==item.id&&x.strokes?.length===9&&x.strokes.every(Boolean)&&
    x.name===item.name&&(!x.end||!item.end||x.end<item.end)).map(x=>x.strokes.reduce((a,b)=>a+b,0));
  const best=prior.length?Math.min(...prior):null;
  const pb=played.length===9&&best!==null?(total<best?'New personal best':total===best?'Matched your best':'Personal best · '+best):'';
  modal('summary','Round summary',
    '<p id="g18SummaryName"></p><div class="g18-result"><strong>'+total+'</strong><div>Strokes<br><b>'+
    (valid?(diff===0?'Even par':(diff>0?'+':'')+diff+' to par'):'Par unavailable')+'</b></div><div>'+played.length+' / 9 holes<br><b id="g18Time"></b></div></div>'+
    (pb?'<p class="g18-best">'+pb+'</p>':'')+
    '<div class="g18-row g18-holes">'+Array.from({length:9},(_,i)=>'<div><small>'+(i+1)+'</small><b class="'+(scores[i]==null?'blank':scores[i]<=ps[i]?'good':'')+'">'+(Number(scores[i])||'–')+'</b></div>').join('')+'</div>'+
    (valid?'<div class="g18-facts"><div><strong>'+delta.filter(n=>n<0).length+'</strong>Birdie or better</div><div><strong>'+delta.filter(n=>!n).length+'</strong>Pars</div><div><strong>'+delta.filter(n=>n>0).length+'</strong>Over par</div></div>':'')+
    (home&&Number.isInteger(item.checked)?'<p>Competition GPS · '+item.checked+' of 9 holes confirmed</p>':'')+
    '<p>Saved in Past Rounds.'+(home&&window.CGMShareRound?.pending()?' The share link will update when connected.':'')+'</p>'+
    (home&&item.id===record.id&&played.length===9?'<button class="hot" id="g18ReviewUpload">Review competition upload</button>':'')+
    '<button id="g18Done">Done</button>');
  text('g18SummaryName',(item.name||name())+' · '+course+(item.end?' · '+new Date(item.end).toLocaleDateString('en-AU'):''));
  if(item.id===record.id&&finished()){
    const undo=document.createElement('button');
    undo.id='reopen20';undo.type='button';undo.textContent='Undo finish · resume round';
    undo.onclick=reopen;$('g18Done').after(undo);
  }
  if(home&&item.id===record.id){
    const state=window.CGMV16Competition?.delivery?.();
    if(state){
      const note=document.createElement('p');note.id='g184SummaryState';note.textContent=state==='Scorecard not uploaded.'?'Competition entry not submitted.':state;
      $('g18Done').before(note);
    }
  }
  $('g18Done').before(Object.assign(document.createElement('small'),{id:'summarySync21'}));
  $('summarySync21').textContent='Private backup · ';
  const state21=document.createElement('span');
  state21.setAttribute('data-cloud-state','');
  $('summarySync21').append(state21);
  window.GolfBackup?.render();
  text('g18Time',duration(item.start,item.end));$('g18Done').onclick=()=>dlg.close();
  if($('g18ReviewUpload'))$('g18ReviewUpload').onclick=()=>{dlg.close();window.CGMV16OpenTab('scorecard');setTimeout(()=>$('ui163RoundActions').scrollIntoView({block:'center'}),380)};
}
function draw(){
  if(!ready)return;
  const done=finished(),live=active();
  text('g18Who',name());text('g18Finish',done?'Round summary':'Finish round');
  if(home){
    text('g18Resume',done?'View round summary':'Resume round');
    $('g18Resume').hidden=!done&&!live;
  }
  $('g18Finish').disabled=!done&&!live&&!played();
  SmartCaddie.trackState(shot?.club);
  for(const input of document.querySelectorAll('#scoregrid input,#scoreGrid input,#ui163PlayerName'))input.readOnly=done;
  for(const id of ['ui16ScorePlus','ui16ScoreMinus','ui16ScoreSetPar','ui163SaveRound','saveRound','roundStart']){
    if($(id))$(id).disabled=done;
  }
  document.dispatchEvent(new Event('cgm:round-state'));
  if(home){
    $('g18HomeFinish').hidden=done||!live;
    if(/^GPS off/.test($('gpsQuality').textContent))text('gpsQuality',live?'GPS off · round open':'GPS off');
    text('ui163StartRound',done||live?'New round':'Start round');
    text('ui163HomeStatus',done?'Round saved. Start a new nine when you’re ready.':live?'Round in progress · scores save as you play.':'Personal rounds work without competition GPS.');
    text('g18TitleHome',done?'Round finished':live?'Round in progress':'Ready to play?');
    $('smartHoleNext').disabled=done||api()?.progress().phase==='last_green';
    if(!done&&$('smartPhase')?.textContent==='Finished')$('auto').dispatchEvent(new Event('change'));
    if(done){text('smartPhase','Finished');text('smartHoleStatus','Round saved. Choose New round to start another nine.')}
    window.CGMV16Competition?.render();
  }
  if($('g18StartShot'))$('g18StartShot').disabled=done;
  if($('ui16Club'))$('ui16Club').disabled=done;
  document.dispatchEvent(new Event('cgm:shot'));
}
function bag(base){return SmartCaddie.adjusted(base)}
function resetLearning(ask=true){
  if(ask&&!confirm('Forget tracked shots for all three courses here and in your backup? This keeps your manual club settings.'))return;
  if(!write(book,{}))return toast('Could not change saved distances.');
  clearShot();GolfBag.refresh();draw();
}
function learningView(){SmartCaddie.learningView()}
// Only the open measurement needs its starting position. Never put a fix
// in shot history, the shared link, or the competition queue.
const shotKey='cgm20-open-'+course;
let stopAt=null,walked=0;
function clearShot(){
  shot=null;stopAt=null;walked=0;
  try{localStorage.removeItem(shotKey)}catch{}
  if(ready)document.dispatchEvent(new Event('cgm:shot'));
}
function restoreShot(){
  const prev=read(shotKey);
  if(active()&&prev?.round===record.id&&Array.isArray(prev.point)&&prev.point.length===2&&
    prev.point.every(Number.isFinite)&&prev.accuracy<=15&&GolfBag.base().some(([key])=>key===prev.club)){
    shot=prev;stopAt=null;walked=0;
    toast('Shot restored · '+shot.club+'. Tap the club on the map at your ball.');
  }else clearShot();
}
function shotLabel(){
  if(!shot)return '';
  if(!goodFix())return 'Resume shot';
  return walked?'At ball? '+walked+' m':'At ball?';
}
function onFix(fix){
  if(!shot||finished())return false;
  const metres=Math.round(L.latLng(shot.point).distanceTo(fix.point));
  const ok=fix.accuracy<=15&&metres>=Math.max(10,fix.accuracy+shot.accuracy)&&metres<=350;
  walked=ok?metres:0;
  document.dispatchEvent(new Event('cgm:shot'));
  if(!ok||metres<Math.max(25,shot.expected*.6)||shot.asked){stopAt=null;return false}
  if(!stopAt||fix.time-stopAt.time>16000||L.latLng(stopAt.point).distanceTo(fix.point)>5){
    stopAt=fix;return true;
  }
  if(fix.time-stopAt.time<5500)return true;
  if(document.hidden||dlg.open||$('map').getBoundingClientRect().bottom<innerHeight*.45)return false;
  // A stop might be a practice swing or a wait. Never log without confirmation.
  shot.asked=true;write(shotKey,shot);
  track();
  return false;
}
function reopen(){
  if(!finished()||read(key)?.id!==record.id)return;
  if(!confirm('Resume this nine? Your scores stay in place. Sharing stays off. Any changes to a submitted card need a separate upload.'))return;
  const next={id:record.id,start:record.start||Date.now()};
  if(!write(key,next)){text('g18Time','Storage unavailable');return}
  record=next;dlg.close();draw();
  window.CGMV16OpenTab('scorecard');
  toast('Round reopened. Finish again to update Past Rounds.');
}

function goodFix(){
  const x=window.GolfGPS?.read();return x&&x.accuracy<=15?x:null;
}
function track(){
  if(finished()||!window.GolfBag)return;
  const base=GolfBag.base(),club=SmartCaddie.recommended();
  if(!shot){
    modal('track','Track a shot','<p>At your ball, choose the club you’re about to hit. We’ll check when you stop near your next lie. You can also tap <b>At ball</b> on the map.</p>'+
      '<label>Club<select id="g18Club"></select></label><p id="g18Fix" role="status"></p>'+
      '<button class="hot" id="g18Mark">Start shot</button><button id="g18Manual">Enter a known distance</button>');
    if(!base.some(([c])=>c===club))$('g18Club').add(new Option('Choose your club','',true,true));
    for(const [c] of base)$('g18Club').add(new Option(c,c,false,c===club));
    const requireClub=()=>{
      if($('g18Club').value)return true;
      $('g18Club').focus();$('g18Club').required=true;$('g18Club').reportValidity();return false;
    };
    $('g18Manual').onclick=()=>{if(requireClub())confirmShot($('g18Club').value,null)};
    const reading=$('g18Fix');
    const update=()=>{
      if(!dlg.open||$('g18Fix')!==reading)return;
      const fix=goodFix();
      text('g18Fix',fix?'GPS ready · ±'+Math.round(fix.accuracy)+' m':GolfGPS.on()?'Waiting for accuracy within 15 m.':'Turn on GPS to mark your shot.');
      text('g18Mark',GolfGPS.on()?'Start shot':'Turn on GPS');
      $('g18Mark').disabled=GolfGPS.on()&&!fix;
      setTimeout(update,750);
    };
    update();
    $('g18Mark').onclick=()=>{
      if(!GolfGPS.on()){GolfGPS.start();return}
      const fix=goodFix();if(!fix||!requireClub())return;
      begin();
      const chosen=$('g18Club').value,info=SmartCaddie.clubs().find(c=>c.name===chosen);
      const current=read(shotKey);
      if(current&&current.round===record.id){dlg.close();restoreShot();draw();return}
      shot={id:uuid(),point:fix.point,accuracy:fix.accuracy,club:chosen,expected:info.total||info.m,
        hole:Number($('hole').value),tee:SmartCaddie.atTee(),mode:SmartCaddie.strategy(),round:record.id};
      if(!write(shotKey,shot)){shot=null;text('g18Fix','Free storage to start a shot.');return}
      dlg.close();draw();learningView();window.scrollTo({top:0,behavior:'instant'});toast(shot.club+' · Tap At ball when you reach your shot.');
    };
  }else{
    const end=goodFix();
    if(!end){
      modal('track','Waiting for GPS','<p>Get a fix within 15 m at the ball, then try again.</p><button class="hot" id="g18Retry">Check position</button><button id="g18Discard">Discard shot</button>');
      $('g18Retry').onclick=()=>{if(!GolfGPS.on())GolfGPS.start();track()};
      $('g18Discard').onclick=discardShot;return;
    }
    const distance=Math.round(L.latLng(shot.point).distanceTo(L.latLng(end.point)));
    if(distance<Math.max(10,end.accuracy+shot.accuracy)||distance>350){
      modal('track','Check the distance','<p>This reading is outside the useful range or too close to the GPS uncertainty. Try again at the ball.</p><button class="hot" id="g18Retry">Try again</button><button id="g18Discard">Discard shot</button>');
      $('g18Retry').onclick=track;$('g18Discard').onclick=discardShot;return;
    }
    confirmShot(shot.club,distance);
  }
}
function discardShot(){clearShot();dlg.close();draw();learningView()}
function confirmShot(club,m){
  modal('track',m?'At your ball?':'Review shot',
    '<p id="s19For"></p><label>Distance in metres<input id="g18Metres" type="number" inputmode="numeric" min="10" max="350" value="'+(m||'')+'"></label>'+
    (m?'<label>Save as<select id="kind20"><option value="total">Total distance · includes roll</option><option value="carry">I know the carry distance</option></select></label><p id="kindHelp20">GPS measures the full shot including roll. Only confirm a typical full swing.</p>':'<p>Enter the carry of a typical full swing, excluding roll.</p>')+
    '<p id="g18ShotError" role="status"></p>'+
    '<button class="hot" id="g18Keep">Good shot · save</button><div class="s19-feedback">'+
    '<button id="g18Discard">Mishit · skip</button><button id="s19Correct">Wrong club?</button></div>'+
    '<div id="s19Correction" hidden><label>Club used<select id="s19Actual"></select></label></div>');
  const list=$('s19Actual'),field=$('g18Metres'),keep=$('g18Keep');
  if(m){
    const wait=document.createElement('button');wait.id='walk20';wait.textContent='Still walking';wait.type='button';
    wait.onclick=()=>{dlg.close();toast('Tracking continues. Tap At ball when you get there.')};dlg.append(wait);
    $('kind20').onchange=()=>{
      const carry=$('kind20').value==='carry';
      field.value=carry?'':m;
      text('kindHelp20',carry?'Enter where it landed. We’ll keep the '+m+' m GPS total separately.':'Total distance includes roll. Your carry stays separate.');
      update();
    };
  }
  $('s19For').after($('s19Correction'));
  for(const [c] of GolfBag.base())list.add(new Option(c,c,false,c===club));
  let override=false;
  function update(){
    override=false;
    text('s19For',list.value+' · '+(m?'GPS measurement':'Manual entry'));
    text('g18Keep','Good shot · save');text('g18ShotError','');
  }
  field.oninput=update;list.onchange=update;update();
  $('s19Correct').onclick=()=>{
    $('s19Correction').hidden=false;$('s19Correct').hidden=true;
    list.focus();list.scrollIntoView({block:'nearest'});
  };
  $('g18Discard').onclick=()=>{discardShot();toast('Shot skipped. Your club distances are unchanged.')};
  keep.onclick=()=>{
    const v=Number(field.value),chosen=list.value;
    if(!Number.isInteger(v)||v<10||v>350)return text('g18ShotError','Enter a whole distance from 10 to 350 m.');
    if(m&&$('kind20').value==='carry'&&v>m)return text('g18ShotError','Carry cannot exceed the measured total here. Use manual entry to record it separately.');
    const clubInfo=SmartCaddie.clubs().find(c=>c.name===chosen);
    if(!clubInfo||finished()||keep.disabled)return;
    if(!override&&Math.abs(v-clubInfo.m)>Math.max(25,clubInfo.m*.35)){
      override=true;text('g18Keep','Confirm '+v+' m with '+chosen);
      return text('g18ShotError','Your usual '+chosen+' is '+clubInfo.m+' m. Check the club and distance before saving.');
    }
    const carry=!m||$('kind20').value==='carry';
    const old=read(book,{}),logs=old&&typeof old==='object'&&!Array.isArray(old)?old:{};
    if(shot&&read(shotKey)?.id!==shot.id){
      text('g18ShotError','This shot has changed on another screen. Reopen the course.');return;
    }
    // Save both distance types atomically. Legacy arrays remain the carry source.
    if(carry)logs[chosen]=[...clubInfo.shots,v].slice(-9);
    const entries=Array.isArray(logs._history20)?logs._history20:[];
    const entry={id:shot?.id||uuid(),club:chosen,round:record.id,course,hole:shot?.hole||Number($('hole').value),
      tee:!!shot?.tee,mode:shot?.mode||SmartCaddie.strategy(),time:Date.now(),carry:carry?v:null,total:m?(carry?m:v):null};
    if(entries.some(e=>e.id===entry.id))return text('g18ShotError','This shot is already saved.');
    logs._history20=[...entries,entry].slice(-600);
    if(!write(book,logs))return text('g18ShotError','Storage full. Free space to save this shot.');
    keep.disabled=true;
    discardShot();GolfBag.refresh();
    const next=SmartCaddie.clubs().find(c=>c.name===chosen);
    toast(chosen+' · '+(!carry?entry.total+' m total saved. Carry unchanged.':next.fixed?'Carry saved. Manual distance stays at '+next.m+' m.':next.n>=3?next.m+' m · '+next.confidence.toLowerCase()+' confidence':next.n+' of 3 good carries saved'));
  };
}
function alertText(item){
  return item.title+(item.opened?' is open':' has closed'+(item.best?' · Best score '+item.best:''));
}
let polling=false;
async function feed(){
  if(!home||polling||!online()||document.hidden||!window.CGMV16Competition)return;
  polling=true;
  try{
    const {c}=await CGMV16Competition.session();
    const {data,error}=await c.rpc('golf_alert_feed');
    if(error||!Array.isArray(data))return;
    const seen=read('cgm18-last-alert',null);
    if(data.length&&seen!==null&&data[0].id>seen)toast(alertText(data[0]),true);
    write('cgm18-last-alert',data[0]?.id||0);
    write('cgm18-alerts',data);showFeed();
  }catch{}finally{polling=false}
}
function showFeed(){
  const events=read('cgm18-alerts',[]),list=$('g18Alerts');list.replaceChildren();
  for(const item of events){
    const row=document.createElement('div');row.textContent=alertText(item)+' · '+new Date(item.created_at).toLocaleDateString('en-AU');list.append(row);
  }
  if(!events.length)list.textContent='New competitions and closing results will appear here.';
}
async function edge(action,subscription){
  const {c}=await CGMV16Competition.session();
  const {data,error}=await c.functions.invoke('golf-alerts',{body:{action,subscription}});
  if(error||!data||data.error)throw Error('Check your connection and try again.');
  return data;
}
function pushUI(){
  const supported='serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const button=$('g18Push');
  if(!supported){
    button.hidden=true;
    text('g18PushNote','Phone alerts need a compatible browser. On iPhone, add the app to your Home Screen and open it there.');
    return;
  }
  const enabled=()=>read('cgm18-push',false)&&Notification.permission==='granted';
  function display(){
    text('g18Push',enabled()?'Turn off phone alerts':'Enable phone alerts');
    text('g18PushNote',enabled()?'Phone alerts are on for this device.':'Get notified when the club opens a competition or posts closing results.');
  }
  display();
  button.onclick=async()=>{
    button.disabled=true;
    try{
      if(!online())throw Error('Reconnect to change your phone alerts.');
      const off=enabled();
      if(!off&&await Notification.requestPermission()!=='granted')throw Error('Allow notifications in your browser or phone settings.');
      const reg=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Reload once online and try again.')),7000))]);
      let sub=await reg.pushManager.getSubscription();
      if(off){
        if(sub){
          try{await edge('unsubscribe',sub.toJSON())}finally{await sub.unsubscribe();write('cgm18-push',false);}
        }
        write('cgm18-push',false);
      }else{
        if(!sub){
          const {key}=await edge('key');
          const b64=key.replace(/-/g,'+').replace(/_/g,'/');
          const bytes=Uint8Array.from(atob(b64+'='.repeat((4-b64.length%4)%4)),c=>c.charCodeAt(0));
          sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
        }
        await edge('subscribe',sub.toJSON());write('cgm18-push',true);
      }
      display();
    }catch(e){display();text('g18PushNote',e.message||'Could not change notifications.')}
    finally{button.disabled=false}
  };
}
async function offline(){
  const say=t=>{text('offlineStatus',t);text('g18Offline',t)};
  if(!('serviceWorker' in navigator)){say('Offline setup needs a secure website.');return}
  try{
    if(home)navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='club')window.CGMV16OpenTab?.('competition')});
    await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
    const reg=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Offline download pending')),30000))]);
    const check=async()=>{
      if(!home)return;
      const list=await caches.keys();
      const installed=list.includes('condamine-golf-v21');
      const keys=installed?await (await caches.open('condamine-golf-v21')).keys():[];
      const ok=['backup21.css','backup21.js','miles.html','chinchilla.html','guest-courses19.js','smart-hole.js','chinchilla-basemap.js','live-competition-v16.js','index.html','leaflet.js','leaflet.css','supabase.js','offline-course.jpg','player-ui-v16.js','golf19.js','gps18.js','mobile-shell.css','golf18.css','smart-caddie.js','smart-caddie.css'].every(x=>keys.some(v=>new URL(v.url).pathname.endsWith('/'+x)));
      say(ok?(online()?'Condamine offline map ready':'Offline · Condamine map ready'):'Reconnect and refresh to finish offline setup.');
    };
    navigator.serviceWorker.addEventListener('controllerchange',check);
    window.addEventListener('online',check);window.addEventListener('offline',check);
    if(reg.active)await check();
  }catch{say('Offline setup unavailable. Open the app online and refresh.')}
}
function setupComp(){
  const panel=$('liveComp').querySelector('.fold-body');
  panel.insertAdjacentHTML('beforeend','<section class="g18-card"><h3>Competition alerts</h3><p id="g18PushNote" role="status"></p><button id="g18Push" type="button">Enable phone alerts</button><div id="g18Alerts"></div></section>');
  pushUI();showFeed();feed();
  window.addEventListener('online',feed);document.addEventListener('visibilitychange',feed);
  setInterval(feed,60000);
}
function init(){
  if(ready)return;
  if(home&&!api()){document.addEventListener('cgm:round-ready',init,{once:true});return}
  ready=true;
  if(!record.id||(home&&record.id!==api().getId())){
    const restored=home?api().progress():{};
    record={id:home?api().getId():uuid()};
    if(played()||restored.completed?.length||restored.teeSeen||window.CGMShareRound?.isActive())record.start=restored.startedAt||Date.now();
    write(key,record);
  }
  document.body.insertAdjacentHTML('beforeend','<dialog class="g18-modal" id="g18Modal" aria-labelledby="g18Title"></dialog><button type="button" id="g18Toast" role="status" hidden></button>');
  dlg=$('g18Modal');
  const profileTools='<div class="g18-tools"><button id="g18Edit" type="button">Profile · <span id="g18Who"></span></button><button type="button" id="g18Install">Add to Home Screen</button></div>';
  const actions='<div class="g18-buttons"><button type="button" id="g18Finish">Finish round</button></div>';
  if(home){
    const header=document.querySelector('.cgm-v163-home-head');
    header.innerHTML='<span class="cgm-v163-home-kicker">CONDAMINE · NINE HOLES</span><h2 id="g18TitleHome">Ready to play?</h2>'+profileTools;
    $('ui163StartRound').insertAdjacentHTML('beforebegin','<button type="button" id="g18Resume" class="g18-resume">Resume round</button>');
    $('ui163RoundActions').insertAdjacentHTML('afterend',actions);
    $('ui163StartShare').insertAdjacentHTML('afterend','<button type="button" id="g18HomeFinish">Finish round</button>');
    $('g18HomeFinish').onclick=finish;
    $('cgmV163Home').insertAdjacentHTML('beforeend','<small id="g18Offline" role="status">Checking the offline map…</small>');
    const n=read(profile);
    if(finished()&&record.name)$('ui163PlayerName').value=record.name;
    else if(n&&!window.CGMV16Competition?.hasPending())$('ui163PlayerName').value=n;
    setupComp();
    $('ui163StartRound').closest('.cgm-v163-home-actions').querySelector('#g18Resume').onclick=()=>finished()?summary(record):CGMV16OpenTab('scorecard');
    if(!finished())GolfGPS.resume();
  }else{
    $('awayStart').insertAdjacentHTML('afterend',profileTools);
    $('saveRound').parentElement.insertAdjacentHTML('afterend',actions);
    $('gps').parentElement.insertAdjacentHTML('afterend','<div id="guestQuality" role="status"></div>');
  }
  $('g18Edit').onclick=editProfile;$('g18Install').onclick=installPrompt;$('g18Install').hidden=standalone();
  $('g18Finish').onclick=finish;
  if(!home&&!finished())GolfGPS.resume();
  SmartCaddie.mount();restoreShot();
  $('g18StartShot').onclick=track;$('g18Forget').onclick=()=>resetLearning();
  document.addEventListener('cgm:round-reset',newCard);
  document.addEventListener('cgm:scorecard-saved',()=>{begin();draw()});
  document.addEventListener('cgm:holechange',()=>{if(finished())draw()});
  if(home){
    $('smartHoleNext').addEventListener('click',begin);
    $('roundStart').addEventListener('click',begin);
    document.addEventListener('cgm:sharing-change',draw);
  }
  draw();learningView();offline();window.GolfBackup?.init(modal);
  if(!read(install)&&!standalone())installPrompt();else askProfile();
  dlg.addEventListener('cancel',e=>{
    if(dlg.dataset.page==='install'){e.preventDefault();write(install,true);askProfile()}
  });
}
return {version:21,onFix,track,shotLabel,fairwayGuide,init,draw,toast,summaryCurrent:()=>summary(record),begin,finish,finished,active,beforeNew,name,roundID,summary,bag,resetLearning};
})();
