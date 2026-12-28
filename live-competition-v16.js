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
function promptLine(){
  if(!live)return onlineError||(!fresh?'Looking for the open competition…':'You can still save your round on this device.');
  if(verified())return 'GPS check passed · '+(live.confirmed?.length||1)+'/9 holes · valid until '+formatTime(until)+' AEST.';
  if(gpsMessage)return gpsMessage;
  if(!navigator.onLine)return 'Reconnect to confirm an automatic hole. Personal scoring works offline.';
  if(Golf18.finished())return 'Round finished. No current GPS check.';
  if(!consented()||!currentGPS())return 'Start at a tee to qualify for 24 hours.';
  if(onlineError)return 'Unable to check GPS. Check reception and tap Refresh in Competition.';
  if(live.stage==='green')return 'Green confirmed. Walk to the next tee with GPS on.';
  if(live.stage==='tee')return 'Tee '+live.hole+' confirmed. Play through to the green.';
  return 'GPS on · waiting for the selected tee. Keep the app open.';
}
function render(){
  const eligible=verified(),enabled=consented()&&currentGPS(),pending=read(QUEUE);
  const heading=live?.title||(fresh?'No open competition':'Club competition');
  const line=promptLine();
  for(const box of document.querySelectorAll('[data-event-card]')){
    text(box.querySelector('strong'),heading);
    text(box.querySelector('[data-check]'),line);
    box.dataset.ready=eligible?'yes':'no';
    if(box.id==='scoreCompetition')box.hidden=!live;
    const btn=box.querySelector('[data-enable]');
    btn.hidden=!live || Golf18.finished() || (live.confirmed?.length===9 && !enabled);
    text(btn,enabled?'Stop GPS checks':eligible?'Track more holes':'Use competition GPS');
    const detail=box.querySelector('[data-gps-note]');
    if(detail)detail.hidden=!live||enabled||Golf18.finished();
  }
  text($('liveConnection'),onlineError||(!fresh?'Last known results · reconnect to refresh':'Updated just now · refreshes every 30 seconds'));
  $('liveMain').hidden=!live;
  const upload=$('ui163SaveUpload');
  if(upload){
    upload.disabled=busy || !live || !eligible || !cardReady(strokes()) || name().length<2;
    let help=!live?'Upload needs an open competition.':!eligible?'Upload unlocks after one automatic hole.':
      !cardReady(strokes())?'Enter 1–25 strokes on all nine holes.':name().length<2?'Enter your name above.':
      'Upload shows your name and total on the club leaderboard.';
    if(pending && pending.uid===uid)help='Waiting to send your saved card for '+pending.title+'.';
    text($('ui17UploadHint'),help);
  }
  const key=JSON.stringify([live?.id,live?.board]);
  if(lastBoard===key)return;
  lastBoard=key;
  const body=$('liveBoard');
  body.replaceChildren();
  let rank=0,prev=null;
  for(const [i,row] of (live?.board||[]).entries()){
    if(prev!==row.total)rank=i+1;
    const tr=document.createElement('tr');
    if(row.mine)tr.classList.add('mine');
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
  if(lastRound!==round()){live={...live,stage:null,expires:null,confirmed:[]};until=0;}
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
      consenting=null;gpsMessage='';text($('liveStatus'),'');
    }
    uid=player.uid;live=data;lastRound=rid;fresh=true;onlineError='';
    const left=Date.parse(data?.expires)-Date.parse(data?.server_time);
    until=left>0?Date.now()+left:0;
    store(CACHE,live?{uid,round:rid,event:live,until:until||Date.now()}:null);
    resumeChecks();
    if(verified())gpsMessage='';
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
  if(Golf18.finished()||!live||!currentGPS())return;
  try{if(sessionStorage.getItem(consentKey)===JSON.stringify([live.id,round(),uid]))consenting=live.id;}catch{}
}
function enable(){
  if(!live||Golf18.finished())return;
  const api=window.CGMCondamineRound;
  if(!api){status('Please wait for the course to load, then try again.');return;}
  if(consented()&&currentGPS()){consenting=null;rememberChecks();gpsMessage='Competition checks stopped. Personal GPS stays on.';render();return;}
  consenting=live.id;gpsMessage='';Golf18.begin();rememberChecks();
  if(!$('auto').checked){$('auto').checked=true;$('auto').dispatchEvent(new Event('change'));}
  if(!api.gpsOn())api.startGPS();
  render();
}
function offer(){
  if(!live || Golf18.finished() || consented() || !$('auto').checked)return;
  if(confirm('Use GPS for '+live.title+'? The club checks tee and green locations online for each hole until you stop. Only confirmed holes and times are saved. Choose Cancel for personal GPS only.')){
    consenting=live.id;gpsMessage='';Golf18.begin();rememberChecks();
  }
}
function checkpoint(event,point,accuracy){
  if(!consented()||Golf18.finished()||!currentGPS()||!round())return;
  const stage={tee_confirmed:'tee',green_confirmed:'green',next_tee_confirmed:'next',final_green:'green'}[event.reason];
  if(!stage)return;
  const id=live.id,rid=round(),owner=uid,when=Date.now();
  const args={p_comp:id,p_round:rid,p_stage:stage,p_hole:event.state.activeHole,
    p_lat:point[0],p_lng:point[1],p_accuracy:accuracy};
  const valid=()=>id===live?.id&&rid===round()&&owner===uid&&consented();
  sending=sending.then(async()=>{
    if(!valid())return;
    if(!navigator.onLine||Date.now()-when>20000)throw Error('No reception');
    if((await session()).uid!==owner||!valid())return;
    const {data,error}=await db.rpc('golf_check_point',args);
    if(!valid())return;
    if(error)throw error;
    gpsMessage=data==='need_tee'?'Check missed. Leave GPS on for the next tee.':'';

    await refresh();
  }).catch(()=>{if(valid()){gpsMessage='Checkpoint missed. Check reception and continue to the next tee.';render();}});
}
function discard(item){
  if(read(QUEUE)?.token===item.token)store(QUEUE,null);
}
async function transmit(item){
  if(!navigator.onLine||!fresh){status('Saved on this device. Upload queued until you reconnect.');return;}
  if(item.uid!==uid||item.id!==live?.id||item.round!==round()||!verified()){
    discard(item);
    status('Saved locally. The competition, player or GPS check changed. Review your card before uploading again.');
    return;
  }
  if(item.scores.join()!==strokes().join()||item.name!==name()){
    discard(item);status('Your card changed. Save and upload again to submit these scores.');return;
  }
  try{
    const {data,error}=await db.rpc('golf_submit_card',{p_comp:item.id,p_round:item.round,
      p_name:item.name,p_strokes:item.scores,p_previous:item.previous});
    if(error)throw error;
    if(data!==total(item.scores))throw Error('No confirmation');
    discard(item);
    if(round()===item.round){
      const edited=item.scores.join()!==strokes().join()||item.name!==name();
      status('Saved and uploaded to '+item.title+' · '+data+' strokes.'+(edited?' Upload again for your latest edits.':''));
    }
    await refresh();
  }catch(e){
    const permanent=e.code?.startsWith('P0')||e.code==='42501'||e.code==='22023';
    if(permanent)discard(item);
    status('Saved locally. '+(permanent?errorText(e):'Upload unconfirmed. The app will retry when connected.'));
    if(permanent)await refresh();
  }
}
async function upload(){
  if(busy)return;
  if(!verified()||!live||!cardReady(strokes())||name().length<2){
    status('Round saved locally. Check your GPS status, name and all nine scores.');return;
  }
  const item={id:live.id,uid,round:round(),title:live.title,name:name(),scores:strokes(),token:crypto.randomUUID(),previous:null};
  busy=true;render();
  try{
    if(navigator.onLine)await refresh();
    if(item.id!==live?.id||uid!==item.uid||item.round!==round()||!verified()){
      status('Saved locally. The competition or GPS check changed. Review before uploading.');return;
    }
    if(live.entry&&live.entry!=='current'){
      if(!confirm('Replace your existing score in '+item.title+' with this round of '+total(item.scores)+' strokes?')){
        status('Saved on this device. The original competition score is unchanged.');return;
      }
      item.previous=live.entry;
    }
    if(!store(QUEUE,item)){status('Round saved locally. Free space on this phone and try uploading again.');return;}
    await transmit(item);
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
  const pending=read(QUEUE);
  if(!pending && $('ui163SaveStatus')?.textContent.includes('uploaded to'))text($('ui163SaveStatus'),'Changes are local until you upload again.');
  if(pending&&pending.round===round()&&(pending.name!==name()||strokes().join()!==pending.scores.join())){
    discard(pending);status('Card changed. Upload again to send the updated scores.');
  }
  render();
}
function init(){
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
    if(live)live={...live,stage:null,expires:null,hole:null,confirmed:[]};
    until=0;lastRound=round();gpsMessage='';
    consenting=null;rememberChecks();
    if(read(QUEUE)){store(QUEUE,null);status('Previous upload cancelled. The saved card is in Past Rounds.');}
    else status('New nine started. Scores save on this device.');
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
window.CGMV16Competition={count:()=>verified()?(live.confirmed?.length||1):0,upload,checkpoint,offer,session,render,hasPending:()=>!!read(QUEUE)};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
