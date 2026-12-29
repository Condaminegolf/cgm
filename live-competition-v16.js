/* Condamine Golf v18. Only loaded on the Condamine player page.
   The club checks an automatic progression sequence, never manual selections.
   No coordinates are put into local storage, the score queue or the share link. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const URL = 'https://ezyeexvpuuzmnjpoxqay.supabase.co';
const KEY = 'sb_publishable_mRNgVa5HNIjs3-7ejM441Q_udpjxvTH';
const CACHE = 'cgm-event-v17', QUEUE = 'cgm-card-v17';
const round = () => window.CGMCondamineRound?.getId() || null;
const currentGPS = () => window.CGMCondamineRound?.gpsOn() && $('auto')?.checked;
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
function store(key,value){
  try { if(value) localStorage.setItem(key,JSON.stringify(value)); else localStorage.removeItem(key); return true; }
  catch { return false; }
}
let db, authTask, uid, live=null, lastRound=null, fresh=false, busy=false, request=0;
let until=0, onlineError='', gpsMessage='', consenting=null, sending=Promise.resolve();
let lastBoard='';
const verified = () => !!live && lastRound===round() && live.stage==='verified' && Date.now()<until;
const consented = () => live && consenting===live.id;
const total = card => card.reduce((a,b)=>a+b,0);
const cardReady = scores => Array.isArray(scores) && scores.length===9 && scores.every(v=>Number.isInteger(v)&&v>=1&&v<=25);
const name = () => $('ui163PlayerName')?.value.trim()||'';
const strokes = () => Array.from({length:9},(_,i)=>Number($('score'+(i+1))?.value||0));
const formatTime = time => new Date(time).toLocaleString('en-AU',{weekday:'short',hour:'numeric',minute:'2-digit',timeZone:'Australia/Brisbane'});
const text = (el,val) => { if(el && el.textContent!==val)el.textContent=val; };
function status(message){ text($('liveStatus'),message); text($('ui163SaveStatus'),message); }
function errorText(e){
  return e.code==='PGRST202' ? 'Club update pending. Try again later.' :
    e.code?.startsWith('P0') ? e.message : 'Cannot reach the club. Check your connection and refresh.';
}
async function session(){
  if(!window.supabase?.createClient)throw Error('Club service unavailable');
  db=window.CGMClubClient ||= window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true}});
  if(!authTask)authTask=(async()=>{
    let res=await db.auth.getSession();
    if(res.error)throw res.error;
    if(!res.data.session) res=await db.auth.signInAnonymously();
    if(res.error||!res.data.session?.user?.id)throw res.error||Error('Missing player session');
    return {c:db,uid:res.data.session.user.id};
  })().finally(()=>{authTask=null;});
  return authTask;
}
// A verified hole permits submission. Only a successful submission is an upload receipt.
const RECEIPT='cgm184-receipt';
// The server holds one current check per player and event. Protect the
// authorised snapshot until delivery, even when the next social nine starts.
const earlier=(q=read(QUEUE))=>q&&q.round!==round();
let queueMessage='';
function showQueue(q){
  if(!$('prior20'))return;
  const waiting=earlier(q);
  $('prior20').hidden=!waiting&&!queueMessage;
  $('cancelPrior20').hidden=!waiting;
  $('cancelPrior20').disabled=busy;
  text($('priorStatus20'),waiting?
    q.title+' · '+total(q.scores)+' strokes queued. Reopen Condamine online before your GPS check expires. Personal play remains available.':queueMessage);
}
async function sendPrior(item){
  const current=()=>read(QUEUE)?.token===item.token;
  const done=message=>{
    if(!current())return;
    discard(item);queueMessage=message;
    window.Golf18?.toast(message,true);
  };
  const fail='Previous card saved locally only. Check the event and GPS verification.';
  if(item.uid!==uid||item.id!==live?.id||!cardReady(item.scores))return done(fail);
  try{
    const {data:old,error}=await db.rpc('golf_current_event',{p_round:item.round});
    if(error||!current())return;
    if(old?.id!==item.id||old.stage!=='verified'||Date.parse(old.expires)<=Date.parse(old.server_time)||
        (old.entry&&old.entry!=='current'&&old.entry!==item.previous))return done(fail);
    if((await session()).uid!==item.uid||!current())return;
    const result=await db.rpc('golf_submit_card',{p_comp:item.id,p_round:item.round,p_name:item.name,p_strokes:item.scores,p_previous:item.previous});
    if(result.error){
      if(/^(P0|42501|22023)/.test(result.error.code||''))done(fail);
      return;
    }
    if(result.data!==total(item.scores))return;
    store(RECEIPT,{id:item.id,uid:item.uid,round:item.round,name:item.name,scores:item.scores});
    done('Previous round uploaded to '+item.title+' · '+result.data+' strokes.');
    await refresh();
  }catch{/* Retry on next connection or poll. */}
}

let submissionError='';
const current=item=>item&&item.uid===uid&&item.round===round()&&item.id===live?.id;
const complete=()=>cardReady(strokes());
const named=()=>name().length>=2&&name().length<=50&&!/[\x00-\x1f\x7f]/.test(name());
function deliveryState(){
  const pending=read(QUEUE),receipt=read(RECEIPT);
  if(earlier(pending))return {badge:'Prior card',state:'wait',note:'Previous round queued. Open Competition for details.'};
  if(pending&&pending.round===round())return {badge:busy&&navigator.onLine?'Sending':'Queued',state:'wait',
    note:busy&&navigator.onLine?'Sending your score to '+pending.title+'…':
      'Upload queued · '+pending.title+'. Reopen Condamine online before your GPS check expires.'};
  if(submissionError)return {badge:'Check entry',state:'wait',note:submissionError};
  if(current(receipt)&&live.entry==='current'){
    const changed=receipt.name!==name()||receipt.scores.join()!==strokes().join();
    if(changed)return {badge:'Edited',state:'wait',note:'Your changes are private until you update the leaderboard.'};
    return {badge:'Uploaded',state:'ok',sent:true,note:'Uploaded to '+live.title+' · '+total(receipt.scores)+' strokes.'};
  }
  if(live?.entry==='current'&&lastRound===round()){
    return {badge:'On board',state:'ok',note:'This round has an entry. Check the leaderboard before updating it.'};
  }
  if(verified())return {badge:'GPS verified',state:'ok',note:Golf18.finished()?(complete()?'Saved privately. You can still enter '+live.title+'.':'Saved privately. Resume the round to complete your card.'):'GPS verified · '+(live.confirmed?.length||1)+'/9 holes confirmed.'};
  if(!live)return {badge:'',note:''};
  if(until&&until<=Date.now()||live.stage==='verified')return {badge:'Expired',state:'wait',note:'The competition GPS check expired.'};
  if(Golf18.finished())return {badge:'Private',state:'idle',note:'Saved privately. No GPS check for this round.'};
  if(!navigator.onLine||!fresh)return {badge:'Check pending',state:'wait',note:'Reconnect to check your competition status.'};
  if(consented()&&currentGPS())return {badge:'GPS pending',state:'wait',note:promptLine()};
  return {badge:'GPS needed',state:'idle',note:'One automatic hole unlocks entry for 24 hours.'};
}
function delivery(){return deliveryState().note}
function canEnter(info){
  return !!live&&verified()&&complete()&&named()&&!info.sent&&!busy&&!read(QUEUE);
}
function showDelivery(info){
  const {badge,state,note}=info,mark=$('check184');
  if(mark){
    mark.hidden=!badge||state==='idle'&&!Golf18.active();mark.dataset.state=state||'';text(mark,badge);
  }
  const tab=document.querySelector('[data-tab="competition"]');
  if(tab){
    if(badge&&state!=='idle')tab.dataset.notice=state;else delete tab.dataset.notice;
    tab.setAttribute('aria-label',badge?'Competition · '+badge:'Competition');
  }
  text($('g184SummaryState'),note);
  const action=$('g18ReviewUpload');
  if(action){
    action.hidden=!info.sent&&!canEnter(info);
    text(action,info.sent?'View leaderboard':live?.entry==='current'?'Update competition':'Upload to competition');
    action.onclick=()=>{
      if(info.sent){$('g18Modal').close();window.CGMV16OpenTab('competition')}
      else Golf18.finish(true);
    };
  }
}
function renderFinish(info,pending){
  const upload=$('ui163SaveUpload'),done=Golf18.finished();
  if(!upload)return;
  upload.hidden=!live||!!info.sent||!!pending||done&&!canEnter(info);
  upload.disabled=!canEnter(info);
  text(upload,done?(live?.entry==='current'?'Update competition':'Upload to competition'):'Finish & upload');
  const board=$('viewBoard22');
  board.hidden=!info.sent;
  const count=strokes().filter(n=>n>0).length;
  let hint='';
  const onCard=pending||submissionError||info.sent;
  if(onCard)hint=live?'':info.note;
  else if(live&&!done&&!verified())hint='Upload needs one GPS-verified hole.';
  else if(live&&verified()&&(!done||complete())){
    if(!complete())hint=count===9?'Competition scores must be 1–25 per hole.':'Enter '+(9-count)+' more '+(count===8?'score':'scores')+' to upload.';
    else if(!named())hint=done?'Resume the round to add your name.':'Enter your name under Playing as.';
    else hint=live.entry?'Uploading replaces your current competition score.':
      navigator.onLine?'Upload shares your name and total on the leaderboard.':'Offline · your upload will wait for reception.';
  }
  text($('ui17UploadHint'),hint);
  const label=$('ui163SaveStatus');
  if(label)label.hidden=!!hint||!!onCard||!label.textContent;
}
function promptLine(){
  if(!live)return onlineError||(!fresh?'Looking for the open competition…':'You can still save your round on this device.');
  if(verified())return 'GPS check passed · '+(live.confirmed?.length||1)+'/9 holes · valid until '+formatTime(until)+' AEST.';
  if(gpsMessage)return gpsMessage;
  if(!navigator.onLine)return 'Reconnect to confirm an automatic hole. Personal scoring works offline.';
  if(Golf18.finished())return 'Round finished. No current GPS check.';
  if(!consented()||!currentGPS())return window.GolfGPS?.on()?'Personal GPS only. Enable competition checks at a tee.':'Use competition GPS at a tee to qualify for 24 hours.';
  if(onlineError)return 'Unable to check GPS. Check reception and tap Refresh in Competition.';
  if(live.stage==='green')return 'Green confirmed. Walk to the next tee with GPS on.';
  if(live.stage==='tee')return 'Tee '+live.hole+' confirmed. Play through to the green.';
  return 'GPS on · waiting for the selected tee. Keep the app open.';
}
function render(){
  const eligible=verified(),enabled=consented()&&currentGPS(),pending=read(QUEUE);
  const heading=live?.title||(fresh?'No open competition':'Club competition');
  const line=promptLine();
  const info=deliveryState();
  showDelivery(info);showQueue(pending);
  for(const box of document.querySelectorAll('[data-event-card]')){
    text(box.querySelector('strong'),heading);
    let badge=box.querySelector('.badge22');
    if(!badge){
      badge=document.createElement('span');badge.className='badge22';
      box.querySelector('strong').after(badge);
    }
    badge.hidden=!info.badge;
    text(badge,info.badge);badge.dataset.state=info.state||'idle';
    let message=line;
    const msg=box.querySelector('[data-check]');
    if(pending||info.sent||submissionError||info.badge==='Edited'||info.badge==='On board'||Golf18.finished()&&live){
      message=info.note;
    }else if(box.id==='scoreCompetition'&&eligible){
      message='Valid until '+formatTime(until)+' AEST';
    }else if(box.id==='scoreCompetition'&&!enabled&&!gpsMessage&&fresh){
      message='One automatic hole unlocks entry for 24 hours.';
    }
    text(msg,message);
    box.dataset.ready=eligible||info.sent?'yes':'no';
    if(box.id==='scoreCompetition')box.hidden=!live;
    const btn=box.querySelector('[data-enable]');
    btn.hidden=!!earlier(pending)||!live || Golf18.finished() || (live.confirmed?.length===9 && !enabled);
    text(btn,enabled?'Stop checks':eligible?'Check more holes':'Use competition GPS');
    if(box.id==='scoreCompetition'&&eligible&&!enabled)btn.hidden=true;
    const detail=box.querySelector('[data-gps-note]');
    if(detail)detail.hidden=btn.hidden||enabled;
  }
  text($('liveConnection'),onlineError||(!fresh?'Last known results · reconnect to refresh':'Updated just now · refreshes every 30 seconds'));
  $('liveMain').hidden=!live;
  renderFinish(info,pending);
  const key=JSON.stringify([live?.id,live?.board]);
  if(lastBoard===key)return;
  lastBoard=key;
  const body=$('liveBoard');
  body.replaceChildren();
  const leader=live?.board?.find(r=>r.holes===9);
  let rank=0,prev=null;
  text($('place184'),'');
  for(const [i,row] of (live?.board||[]).entries()){
    if(prev!==row.total)rank=i+1;
    const tr=document.createElement('tr');
    if(row.mine){
      tr.classList.add('mine');
      if(leader&&row.holes===9){
        const back=row.total-leader.total;
        const tie=live.board.some(p=>!p.mine&&p.holes===9&&p.total===row.total);
        text($('place184'),(tie?'Tied ':'')+'#'+rank+' · '+(back?back+' stroke'+(back===1?'':'s')+' behind':tie?'Joint leader':'Leading'));
      }
    }
    for(const part of [row.holes===9?String(rank):'–',row.name+(row.mine?' · You':''),row.holes+'/9',String(row.total)]){
      const td=document.createElement('td'); td.textContent=part; tr.append(td);
    }
    body.append(tr);prev=row.total;
  }
  $('liveTable').hidden=!live?.board?.length;
  $('liveEmpty').hidden=!!live?.board?.length;
}
function restore(){
  const cache=read(CACHE);
  if(!cache || !cache.event || cache.until<Date.now()-86400000 || !cache.uid)return;
  uid=cache.uid;live=cache.event;until=cache.until;lastRound=cache.round;
  if(lastRound!==round()){live={...live,entry:null,stage:null,expires:null,confirmed:[]};until=0;}
}
async function refresh(){
  const ticket=++request, rid=round();
  if(!navigator.onLine){fresh=false;onlineError='Offline · last known results';render();return false;}
  try{
    const player=await session();
    const {data,error}=await db.rpc('golf_current_event',{p_round:rid});
    if(ticket!==request||rid!==round())return false;
    if(error)throw error;
    if(live?.id!==data?.id||uid!==player.uid){
      consenting=null;gpsMessage='';status('');
    }
    const wasVerified=verified();
    uid=player.uid;live=data;lastRound=rid;fresh=true;onlineError='';
    const left=Date.parse(data?.expires)-Date.parse(data?.server_time);
    until=left>0?Date.now()+left:0;
    store(CACHE,live?{uid,round:rid,event:live,until:until||Date.now()}:null);
    resumeChecks();
    if(verified()){
      gpsMessage='';
      if(!wasVerified&&consented()&&!Golf18.finished())Golf18.toast('Competition GPS verified. Upload after all nine scores.',true);
    }
    if(live?.confirmed?.length===9){consenting=null;rememberChecks();}
    render();
    return true;
  }catch(e){
    if(ticket!==request)return false;
    fresh=false;onlineError=errorText(e);render();return false;
  }
}
// Consent lasts only for the same tab, player, round and open competition. Personal Live GPS
// and private progress sharing never transmit fixes through this path.
const consentKey='cgm-competition-watch-v18';
function rememberChecks(){
  try{
    if(consenting&&round()&&uid)sessionStorage.setItem(consentKey,JSON.stringify([consenting,round(),uid]));
    else sessionStorage.removeItem(consentKey);
  }catch{}
}
function resumeChecks(){
  if(Golf18.finished()||!live||!currentGPS()||earlier())return;
  try{if(sessionStorage.getItem(consentKey)===JSON.stringify([live.id,round(),uid]))consenting=live.id;}catch{}
}
function enable(){
  if(!live||Golf18.finished()||earlier())return;
  const api=window.CGMCondamineRound;
  if(!api){status('Please wait for the course to load, then try again.');return;}
  if(consented()&&currentGPS()){consenting=null;rememberChecks();gpsMessage='Competition checks stopped. Personal GPS stays on.';render();return;}
  consenting=live.id;gpsMessage='';Golf18.begin();rememberChecks();
  if(!$('auto').checked){$('auto').checked=true;$('auto').dispatchEvent(new Event('change'));}
  if(!api.gpsOn())api.startGPS();
  render();
}
function offer(){
  if(!live || earlier() || Golf18.finished() || consented() || !$('auto').checked)return;
  if(confirm('Use GPS for '+live.title+'? The club checks tee and green locations online for each hole until you stop. Only confirmed holes and times are saved. Choose Cancel for personal GPS only.')){
    consenting=live.id;gpsMessage='';Golf18.begin();rememberChecks();
  }
}
// Only hold a checkpoint in memory for a short loss of coverage. Never replay
// an old fix, share one after consent ends, or qualify someone locally.
function waitForSignal(ms){
  return new Promise(resolve=>{
    const done=()=>{clearTimeout(timer);window.removeEventListener('online',done);resolve()};
    const timer=setTimeout(done,ms);
    window.addEventListener('online',done,{once:true});
  });
}
function checkpoint(event,point,accuracy){
  if(earlier()||!consented()||Golf18.finished()||!currentGPS()||!round())return;
  const stage={tee_confirmed:'tee',green_confirmed:'green',next_tee_confirmed:'next',final_green:'green'}[event.reason];
  if(!stage)return;
  const id=live.id,rid=round(),owner=uid,when=Date.now(),hole=event.state.activeHole;
  const valid=()=>id===live?.id&&rid===round()&&owner===uid&&consented()&&currentGPS()&&!Golf18.finished();
  sending=sending.then(async()=>{
    const deadline=when+20000;
    let retry=false;
    while(valid()&&Date.now()<deadline){
      if(!navigator.onLine||retry){
        gpsMessage='Waiting for reception. Keep GPS on near this checkpoint.';render();
        await waitForSignal(Math.min(deadline-Date.now(),retry?4000:2000));
        if(!valid())return;
        if(!navigator.onLine)continue;
        // A dropped response may have been accepted. Read it back before retrying.
        if(retry){
          if(!await refresh())continue;
          if(!valid())return;
          if(live.hole===hole&&(stage==='green'?live.stage==='green'||live.confirmed?.includes(hole):!!live.stage)){
            gpsMessage='';render();return;
          }
        }
      }
      try{
        if((await session()).uid!==owner||!valid())return;
        if(Date.now()>=deadline)break;
        const fix=window.GolfGPS?.read();
        if(retry||Date.now()-when>3000){
          if(!fix||fix.accuracy>30||L.latLng(point).distanceTo(L.latLng(fix.point))>12)break;
          point=fix.point;accuracy=fix.accuracy;
        }
        const {data,error}=await db.rpc('golf_check_point',{p_comp:id,p_round:rid,p_stage:stage,p_hole:hole,
          p_lat:point[0],p_lng:point[1],p_accuracy:accuracy});
        if(!valid())return;
        if(error){
          if(error.code)break;
          retry=true;continue;
        }
        gpsMessage=data==='need_tee'?'Check missed. Leave GPS on for the next tee.':'';
        await refresh();
        return;
      }catch{retry=true}
    }
    if(valid()){
      gpsMessage='Checkpoint missed. Check reception and continue to the next tee.';render();
    }
  }).catch(()=>{if(valid()){gpsMessage='Checkpoint missed. Check reception and continue to the next tee.';render();}});
}
function discard(item){
  if(read(QUEUE)?.token===item.token)store(QUEUE,null);
}
async function transmit(item){
  if(!navigator.onLine||!fresh){
    text($('liveStatus'),'');
    text($('ui163SaveStatus'),'Saved on this device. Upload queued until you reconnect.');return;
  }
  if(item.round!==round())return sendPrior(item);
  if(item.uid!==uid||item.id!==live?.id||!verified()){
    discard(item);
    submissionError='Saved privately. The competition, player or GPS check changed. Review your card before uploading again.';status(submissionError);
    return;
  }
  if(item.scores.join()!==strokes().join()||item.name!==name()){
    discard(item);status('Your card changed. Upload again to submit the new scores.');return;
  }
  try{
    const {data,error}=await db.rpc('golf_submit_card',{p_comp:item.id,p_round:item.round,
      p_name:item.name,p_strokes:item.scores,p_previous:item.previous});
    if(error)throw error;
    if(data!==total(item.scores))throw Error('No confirmation');
    discard(item);
    store(RECEIPT,{id:item.id,uid:item.uid,round:item.round,name:item.name,scores:item.scores});
    if(round()===item.round){
      if(live?.id===item.id&&uid===item.uid){
        live.entry='current';
        store(CACHE,{uid,round:item.round,event:live,until:until||Date.now()});
      }
      const edited=item.scores.join()!==strokes().join()||item.name!==name();
      text($('liveStatus'),'');
      text($('ui163SaveStatus'),'Saved and uploaded to '+item.title+' · '+data+' strokes.'+(edited?' Upload again for your latest edits.':''));
    }
    await refresh();
  }catch(e){
    const permanent=e.code?.startsWith('P0')||e.code==='42501'||e.code==='22023';
    if(permanent){discard(item);submissionError='Saved privately. '+errorText(e)}
    status('Saved locally. '+(permanent?errorText(e):'Upload unconfirmed. The app will retry when connected.'));
    if(permanent)await refresh();
  }
}
// Capture exactly the round and event shown in the confirmation, including the entry being replaced.
function prepare(){
  if(!canEnter(deliveryState()))return null;
  const item={id:live.id,uid,round:round(),title:live.title,name:name(),scores:strokes(),token:crypto.randomUUID(),
    previous:live.entry&&live.entry!=='current'?live.entry:null};
  const question=(Golf18.finished()?'Upload':'Finish and upload')+' '+total(item.scores)+' strokes as '+item.name+' to '+item.title+'?';
  const detail=live.entry?'This replaces your existing entry.':'Your name and total will appear on the club leaderboard.';
  return confirm(question+'\n\n'+detail+(navigator.onLine?'':' Reopen the app online to send it.'))?item:null;
}
async function upload(item){
  if(!Golf18.finished()||!current(item)||busy||read(QUEUE))return;
  submissionError='';
  if(!store(QUEUE,item)){
    submissionError='Saved privately. Free space on this phone and try uploading again.';
    status(submissionError);render();return;
  }
  // Persist the confirmed card before the first network request. A reload can safely retry.
  busy=true;render();
  try{
    if(navigator.onLine)await refresh();
    if(read(QUEUE)?.token===item.token)await transmit(item);
  }finally{busy=false;render();}
}
async function sync(){
  if(busy||!await refresh()||busy)return;
  const pending=read(QUEUE);
  if(!pending||!round()||!$('score9')||!$('ui163PlayerName'))return;
  busy=true;
  try{await transmit(pending);}finally{busy=false;render();}
}
function onEdit(){
  submissionError='';
  const pending=read(QUEUE);
  if(!pending && $('ui163SaveStatus')?.textContent.includes('uploaded to'))text($('ui163SaveStatus'),'Changes are local until you upload again.');
  if(pending&&pending.round===round()&&(pending.name!==name()||strokes().join()!==pending.scores.join())){
    discard(pending);status('Card changed. Upload again to send the updated scores.');
  }
  render();
}
function init(){
  $('liveStatus').insertAdjacentHTML('afterend','<strong id="place184"></strong>');
  $('place184').insertAdjacentHTML('beforebegin','<section id="prior20" class="g18-card" hidden><strong>Previous round</strong><p id="priorStatus20" role="status"></p><button id="cancelPrior20" type="button">Cancel queued upload</button></section>');
  $('cancelPrior20').onclick=()=>{
    const q=read(QUEUE);
    if(busy||!earlier(q)||!confirm('Cancel the queued upload? The saved scorecard stays in Past Rounds.'))return;
    discard(q);queueMessage='Upload cancelled. Card saved on this phone.';render();
  };
  restore();render();
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-enable]'))enable();
  });
  $('liveRefresh').onclick=sync;
  $('liveGoScores').onclick=()=>window.CGMV16OpenTab?.('scorecard');
  $('auto').addEventListener('change',render);
  document.addEventListener('input',e=>{if(e.target.id==='ui163PlayerName')onEdit();});
  document.addEventListener('cgm:scorecard-change',onEdit);
  document.addEventListener('cgm:round-ready',()=>{restore();render();sync();});
  document.addEventListener('cgm:round-reset',()=>{
    ++request;
    if(live)live={...live,entry:null,stage:null,expires:null,hole:null,confirmed:[]};
    until=0;lastRound=round();gpsMessage='';submissionError='';
    consenting=null;rememberChecks();
    if(read(QUEUE))status('New nine started. Previous card remains queued.');
    else status('');
    render();sync();
  });
  document.addEventListener('cgm:gps-state',e=>{
    if(!e.detail.on){consenting=null;rememberChecks();gpsMessage=e.detail.error||'';}
    render();
  });
  window.addEventListener('online',sync);
  window.addEventListener('offline',()=>{fresh=false;onlineError='Offline · last known results';render();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});
  setInterval(()=>{if(!document.hidden&&!busy)sync();},30000);
  setInterval(()=>{if(live?.stage==='verified'&&until&&Date.now()>=until){until=0;render();}},1000);
  if(read('cggps_v9_pending')||read('cggps_v10_pending')){
    const legacy=read('cggps_v9_pending')||read('cggps_v10_pending');
    if(Object.keys(legacy).length)status('Earlier pending scores are kept on this device. They need a new GPS check and manual upload.');
  }
  sync();
}
window.CGMV16Competition={prepare,delivery,count:()=>verified()?(live.confirmed?.length||1):0,upload,checkpoint,offer,session,render,hasPending:()=>!!read(QUEUE)};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
