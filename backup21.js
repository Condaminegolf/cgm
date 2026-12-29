/* One private player snapshot, one shared bag, three independent scorecards.
   The phone remains usable while offline. Only the fields below cross the network. */
window.GolfBackup = (() => {
'use strict';
const $=id=>document.getElementById(id);
const courses=['condamine','miles','chinchilla'];
const here=location.pathname.endsWith('miles.html')?'miles':location.pathname.endsWith('chinchilla.html')?'chinchilla':'condamine';
const title=c=>c[0].toUpperCase()+c.slice(1);
const metaKey='cgm21-backup',pendingKey=k=>'cgm21-pending-'+k;
const clubs=['Driver','3 Wood','5 Wood','Hybrid','5 Iron','6 Iron','7 Iron','8 Iron','9 Iron','Pitching Wedge','Gap Wedge','Sand Wedge','Lob Wedge'];
const keys={name:'cgm18-local-name',bag:'cgm19-bag-condamine',shots:'cgm18-distances',style:'cgm20-style',approach:'cgm19-approach',large:'cgm20-large',theme:'cgm-player-theme'};
const legacy='condamine_gps_my_carry_v13',cardID='cgm-condamine-active-round-v163';
const recordKey=c=>'cgm18-round-'+title(c);
const scoreKey=c=>c==='condamine'?'condamine_golf_gps_v6_score':'cgm-'+c+'-scores';
const progressKey=c=>c==='condamine'?'cgm-condamine-hole-progress-v154':'cgm-'+c+'-progress';
for(const c of courses){
  if(c!=='condamine'){keys[c+'Theme']='cgm-'+c+'-theme';keys[c+'Auto']='cgm-'+c+'-autoHole'}
  keys[c+'Past']=c==='condamine'?'condamine_v8_competition':'cgm-'+c+'-rounds';
}
const sections=[...Object.keys(keys),...courses];
const sources=new Map(Object.entries(keys).map(([key,value])=>[value,key]));
for(const c of courses)for(const k of [scoreKey(c),progressKey(c),recordKey(c)])sources.set(k,c);
const read=(k,f=null)=>{const s=localStorage.getItem(k);return s===null?f:JSON.parse(s)};
const write=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const validScore=a=>Array.isArray(a)&&a.length===9&&a.every(v=>v===null||(Number.isInteger(v)&&v>=1&&v<=30));
const metres=x=>Number.isFinite(x)&&x>=10&&x<=350;
const hole=n=>Number.isInteger(n)&&n>=1&&n<=9;
const label=n=>typeof n==='string'?n.trim().slice(0,50):'';
const id=x=>typeof x==='string'&&/^[a-z0-9_-]{1,90}$/i.test(x)?x:null;
const time=v=>Number.isSafeInteger(v)&&v>0&&v<8640000000000000?v:null;
const style=v=>['Conservative','Balanced','Aggressive'].includes(v)?v:null;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=()=>{throw Error('format')};
// Use the same strict decoder for local imports and downloads. Never write arbitrary keys.
function cleanBag(v){
  const distances={},fixed=[];
  const src=v.base??v;
  for(const [i,club] of clubs.entries()){
    const d=Array.isArray(src)?(src[i]?.[0]===club?src[i][1]:null):src[club];
    if(metres(d))distances[club]=Math.round(d);
    if(Array.isArray(v.fixed)&&v.fixed.includes(club))fixed.push(club);
  }
  if(!Object.keys(distances).length)return null;
  return {base:distances,fixed};
}
function cleanShots(v){
  const out={};
  for(const club of clubs)if(Array.isArray(v[club]))out[club]=v[club].filter(metres).slice(-9);
  if(Array.isArray(v._history20))out._history20=v._history20.slice(-600).filter(e=>
    e&&id(e.id)&&clubs.includes(e.club)&&courses.includes(e.course?.toLowerCase?.())&&
    (metres(e.carry)||metres(e.total))).map(e=>({
      id:e.id,club:e.club,round:id(e.round),course:title(e.course.toLowerCase()),hole:hole(e.hole)?e.hole:1,
      tee:e.tee===true,mode:style(e.mode)||'Balanced',time:time(e.time),carry:metres(e.carry)?e.carry:null,total:metres(e.total)?e.total:null
    }));
  return out;
}
function cleanRound(v){
  const item={};
  if(id(v.id))item.id=v.id;
  if(label(v.name))item.name=label(v.name);
  if(typeof v.date==='string')item.date=v.date.slice(0,40);
  if(time(v.start))item.start=v.start;
  if(time(v.end))item.end=v.end;
  if(Array.isArray(v.pars)&&v.pars.length===9)item.pars=v.pars.map(x=>Number.isInteger(x)&&x>=2&&x<=7?x:null);
  if(Number.isInteger(v.checked)&&v.checked>=0&&v.checked<=9)item.checked=v.checked;
  return item;
}
function cleanProgress(p){
  if(!p||!hole(p.activeHole)||!time(p.startedAt))return null;
  return {version:1,activeHole:p.activeHole,completed:Array.isArray(p.completed)?[...new Set(p.completed.filter(hole))]:[],
    phase:['toward_green','await_next_tee','last_green'].includes(p.phase)?p.phase:'await_tee',
    startedAt:p.startedAt,teeSeen:p.teeSeen===true,greenSeen:p.greenSeen===true};
}
function clean(k,v){
  if(v===undefined||v===null)return null;
  if(k==='name')return label(v).length>=2?label(v):null;
  if(k==='bag')return cleanBag(v);
  if(k==='shots')return cleanShots(v);
  if(k==='style')return style(v);
  if(k==='approach')return Number.isInteger(v)&&(v===0||v>=30&&v<=180)?v:null;
  if(k==='large'||k.endsWith('Auto'))return typeof v==='boolean'?v:null;
  if(k.toLowerCase().endsWith('theme'))return ['light','dark'].includes(v)?v:null;
  if(k.endsWith('Past')){
    if(!Array.isArray(v))return fail();
    const home=k==='condaminePast';
    return v.map(r=>{
      const scores=r?.strokes??r?.scores;
      if(!validScore(scores))return fail();
      const row=cleanRound(r);
      if(home)return {...row,name:row.name||'Guest',strokes:scores};
      return {...row,scores,holes:scores.filter(Boolean).length,total:scores.reduce((a,b)=>a+(b||0),0)};
    });
  }
  if(courses.includes(k)){
    if(!id(v.record?.id)||!validScore(v.scores))return fail();
    const record=cleanRound(v.record);
    if(record.end)record.strokes=v.scores;
    return {record,scores:v.scores,progress:cleanProgress(v.progress)};
  }
  return fail();
}
function local(k){
  if(courses.includes(k)){
    const record=read(recordKey(k)),scores=read(scoreKey(k),Array(9).fill(null));
    if(!record?.id||(!record.start&&!record.end&&!scores.some(Boolean)))return null;
    return clean(k,{record,scores,progress:read(progressKey(k))});
  }
  if(k==='theme')return clean(k,localStorage.getItem(keys.theme));
  const value=read(keys[k]);
  if(k==='bag')return clean(k,value??read(legacy));
  return clean(k,k==='condaminePast'?value?.entries:value);
}
function installField(k,v){
  if(courses.includes(k)){
    write(recordKey(k),v.record);
    write(scoreKey(k),v.scores);
    if(k==='condamine')localStorage.setItem(cardID,v.record.id);
    if(v.progress)write(progressKey(k),v.progress);else localStorage.removeItem(progressKey(k));
  }else if(k==='theme')localStorage.setItem(keys.theme,v);
  else write(keys[k],k==='condaminePast'?{event:'',entries:v}:v);
}
function meaningful(k,v){
  if(v===null)return false;
  if(k.endsWith('Past'))return v.length>0;
  if(k==='shots')return Object.values(v).some(arr=>arr.length);
  return !['theme','large','milesTheme','chinchillaTheme','milesAuto','chinchillaAuto'].includes(k);
}
const occupied=()=>sections.some(k=>k!=='name'&&meaningful(k,local(k)));
const pending=k=>localStorage.getItem(pendingKey(k));
const waiting=()=>sections.some(pending);
const metadata=()=>read(metaKey,{rev:0});
let ready=false,busy=false,again=false,pull=true,suspended=false,refreshing=false;
let timer,delay=3000,lastMessage='',localError=false;
const token=()=>crypto.randomUUID?.()||String(Date.now())+'-'+Math.random();
function schedule(ms=220,check=false){
  if(!ready||suspended||refreshing)return;
  if(check)pull=true;
  clearTimeout(timer);
  if(busy){again=true;return}
  if(navigator.onLine)timer=setTimeout(()=>sync(),ms);
  render();
}
// Each pending flag identifies a specific edit. The saved section itself is the durable outbox.
// An acknowledgment for an earlier shot must never clear a later edit.
let progressPrint='';
function changed(storageKey){
  if(!ready||refreshing)return;
  const k=sources.get(storageKey);
  if(!k)return;
  try{
    if(storageKey===progressKey(k)){
      const s=JSON.stringify(cleanProgress(read(storageKey)));
      if(progressPrint===s)return;
      progressPrint=s;
      if(!read(recordKey(k))?.start)return;
    }
    localStorage.setItem(pendingKey(k),token());
    schedule(k==='shots'||storageKey===recordKey(k)?35:230);
  }catch{localError=true;render()}
}
async function player(){
  let c,uid;
  if(window.CGMV16Competition?.session){
    ({c,uid}=await CGMV16Competition.session());
  }else{
    c=window.CGMClubClient ||= window.supabase.createClient('https://ezyeexvpuuzmnjpoxqay.supabase.co','sb_publishable_mRNgVa5HNIjs3-7ejM441Q_udpjxvTH',{auth:{persistSession:true,autoRefreshToken:true}});
    let auth=await c.auth.getSession();
    if(auth.error)throw auth.error;
    if(!auth.data.session)auth=await c.auth.signInAnonymously();
    if(auth.error)throw auth.error;
    uid=auth.data.session?.user?.id;
  }
  const user=(await c.auth.getSession()).data.session?.user;
  if(!uid||user?.id!==uid)throw Error('session');
  if(user.is_anonymous===false)throw Error('admin');
  return {c,uid};
}
async function rpc(p,action,rev=0,patch=null,code=null){
  const request=p.c.rpc('golf_player_backup',{p_owner:p.uid,p_action:action,p_revision:rev,p_patch:patch,p_code:code});
  const abort=new AbortController();
  const timeout=setTimeout(()=>abort.abort(),18000);
  try{
    const {data,error}=await (request.abortSignal?request.abortSignal(abort.signal):request);
    if(error)throw error;
    if(!data?.state)throw Error('connection');
    if(data.state!=='ok')throw Error(data.state);
    if(!Number.isSafeInteger(data.rev))throw Error('format');
    const session=(await p.c.auth.getSession()).data.session;
    if(p.uid!==session?.user?.id)throw Error('session');
    return data;
  }finally{clearTimeout(timeout)}
}
function remember(user,data){
  write(metaKey,{owner:user,rev:data.rev,saved:data.saved,codeActive:!!data.codeActive});
}
function restored(changes){
  // The scorecard, tracker and history keep in-memory state. Rebind only after
  // a real restore, never on a routine open, dirty upload or GPS update.
  if(!changes.length)return;
  const reload=changes.some(k=>[here,here+'Past',here==='condamine'?'theme':here+'Theme',here+'Auto'].includes(k));
  if(reload){
    refreshing=true;
    try{sessionStorage.setItem('cgm21-restored','1')}catch{}
    location.reload();return;
  }
  if(changes.includes('name')){
    const dlg=$('g18Modal');
    if(dlg?.dataset.page==='profile'&&!$('g18Name')?.value)dlg.close();
    if($('ui163PlayerName')&&!window.CGMV16Competition?.hasPending()&&!Golf18.finished()){
      $('ui163PlayerName').value=Golf18.name();
      $('ui163PlayerName').dispatchEvent(new Event('input',{bubbles:true}));
    }
  }
  SmartCaddie.syncBag();Golf18.draw();
  Golf18.toast('Your player backup was restored.');
}
function applyRemote(p,data,fromCode=false){
  const values={},remote=data.data;
  if(!remote||Array.isArray(remote)||typeof remote!=='object')throw Error('format');
  for(const k of sections){
    if(!Object.hasOwn(remote,k)||pending(k))continue;
    const value=clean(k,remote[k]);
    if(value===null)throw Error('format');
    if(!equal(value,local(k)))values[k]=value;
  }
  // All fields are decoded before writing. If storage fills, the next read repairs missing keys.
  const changes=Object.keys(values);
  for(const k of changes)if(!pending(k))installField(k,values[k]);
  remember(p.uid,data);
  if(fromCode){refreshing=true;try{sessionStorage.setItem('cgm21-restored','1')}catch{}location.reload();return}
  restored(changes);
}
async function reconcile(p){
  let meta=metadata();
  if(meta.owner&&meta.owner!==p.uid)throw Error('changed');
  if(pull||!meta.owner){
    pull=false;
    const data=await rpc(p,'read');
    if(data.rev<metadata().rev||data.rev<meta.rev)throw Error('conflict');
    // Bootstrap existing v20 phones once, and import any section that has never reached this backup.
    const initial=sections.filter(k=>!Object.hasOwn(data.data,k)&&local(k)!==null);
    if(data.rev||initial.some(k=>meaningful(k,local(k)))||waiting()){
      for(const k of initial)if(!pending(k))localStorage.setItem(pendingKey(k),token());
    }
    applyRemote(p,data);meta=metadata();
    if(refreshing)return;
  }
  const patch={},tags={};
  for(const k of sections){
    const tag=pending(k);
    if(!tag)continue;
    const val=local(k);
    if(val===null)continue;
    patch[k]=val;tags[k]=tag;
  }
  if(!Object.keys(patch).length)return;
  const result=await rpc(p,'save',meta.rev,patch);
  if(metadata().rev>result.rev)throw Error('conflict');
  remember(p.uid,result);
  for(const [k,tag] of Object.entries(tags)){
    if(pending(k)===tag&&equal(local(k),patch[k]))localStorage.removeItem(pendingKey(k));
  }
  if(waiting())again=true;
}
const exclusive=fn=>navigator.locks?.request?navigator.locks.request('condamine-profile-21',fn):fn();
const issues={
  admin:'Backup paused. Sign out of club admin first.',
  changed:'Player session changed. Check your backup.',
  occupied:'Use a new phone or browser without saved golf data.',
  invalid:'This recovery code is incorrect, replaced or already used.',
  limited:'Too many attempts. Try again in 10 minutes.',
  empty:'Save a player profile before creating a code.',
  format:'Backup paused. The saved data needs checking.',
  quota:'Storage full. Free space and try again.'
};
function problem(e){
  if(e.name==='QuotaExceededError')return issues.quota;
  if(e.code==='22023'||e instanceof SyntaxError)return issues.format;
  return issues[e.message]||'Backup pending · will retry';
}
async function sync(){
  if(busy||refreshing||suspended||!navigator.onLine)return;
  busy=true;lastMessage='';render();
  try{
    await exclusive(async()=>reconcile(await player()));
    delay=3000;localError=false;
  }catch(e){
    pull=true;lastMessage=problem(e);
    if(e.message==='conflict'&&delay===3000)again=true;
    delay=Math.min(delay*2,120000);
  }finally{
    busy=false;render();
    if(again){again=false;schedule(125)}
    else if(lastMessage&&lastMessage!==issues.changed&&lastMessage!==issues.admin)schedule(delay,true);
  }
}
let showModal;
function status(){
  try{
    const meta=metadata(),unsent=waiting(),saved=meta.saved&&new Date(meta.saved);
    if(localError)return 'Check phone storage';
    if(!navigator.onLine)return unsent||!saved?'Offline · backup pending':'Offline · saved on phone';
    if(lastMessage)return lastMessage;
    if(busy)return unsent?'Backing up…':'Checking backup…';
    if(unsent)return 'Backup pending';
    if(!saved)return 'Set up player backup';
    const today=new Date().toDateString()===saved.toDateString();
    return 'Backed up · '+(today?'':saved.toLocaleDateString('en-AU',{day:'numeric',month:'short'})+' ')+saved.toLocaleTimeString('en-AU',{hour:'numeric',minute:'2-digit'});
  }catch{return 'Check phone storage'}
}
function render(){
  if(!ready)return;
  try{
    const meta=metadata(),message=status();
    document.querySelectorAll('[data-cloud-state]').forEach(e=>{if(e.textContent!==message)e.textContent=message});
    if($('cloud21'))$('cloud21').classList.toggle('ok',!!meta.saved&&!lastMessage&&!waiting()&&navigator.onLine);
    if($('protect21'))$('protect21').hidden=!meta.saved||meta.codeActive||!!lastMessage||waiting()||!navigator.onLine||busy;
    if(!$('backUp21'))return;
    const disabled=!navigator.onLine||busy||suspended;
    for(const b of document.querySelectorAll('[data-online21]'))b.disabled=disabled;
    $('rebind21').hidden=lastMessage!==issues.changed;
    $('backUp21').hidden=!$('rebind21').hidden||(!meta.rev&&!waiting());
    $('startProfile21').hidden=!!meta.rev||waiting()||!$('rebind21').hidden;
    $('issue21').hidden=!meta.rev||!$('rebind21').hidden;
    $('issue21').textContent=meta.codeActive?'Replace recovery code':'Create recovery code';
    $('revoke21').hidden=!meta.codeActive||!$('rebind21').hidden;
    $('restore21').hidden=occupied()||!$('rebind21').hidden;
    $('why21').hidden=!$('restore21').hidden;
  }catch{}
}
function note(s){if($('cloudNote21'))$('cloudNote21').textContent=s}
async function action(kind){
  if(suspended||busy||!navigator.onLine)return;
  let code=null;
  if(kind==='restore'){
    code=$('code21').value.replace(/[\s-]/g,'').toLowerCase();
    if(!/^[0-9a-f]{32}$/.test(code)){note('Enter all 32 characters of your recovery code.');return}
    if(!confirm('Copy your saved profile to this phone? This uses the code once and replaces any new name or display settings here.'))return;
  }
  if(kind==='issue'&&metadata().codeActive&&!confirm('Replace your recovery code? The previous code will stop working.'))return;
  if(kind==='revoke'&&!confirm('Disable your current recovery code? Your backup stays in place.'))return;
  if(kind==='rebind'&&!confirm('Create a separate backup from this phone under the new player session? Your previous backup will stay separate.'))return;
  suspended=true;clearTimeout(timer);render();note('Checking your backup…');
  const dlg=$('g18Modal'),block=e=>e.preventDefault();
  dlg.addEventListener('cancel',block);$('g18Close').disabled=true;
  $('printed21').hidden=true;$('secret21').value='';
  try{
    await exclusive(async()=>{
      const p=await player();
      if(kind==='rebind'){
        const target=await rpc(p,'read');
        if(target.rev||p.uid===metadata().owner)throw Error('occupied');
        localStorage.removeItem(metaKey);pull=true;
      }
      await reconcile(p);
      if(refreshing)return;
      lastMessage='';
      if(kind==='rebind'){note('This phone now uses a separate backup.');return}
      if(kind==='restore'&&occupied())throw Error('occupied');
      const res=await rpc(p,kind,metadata().rev,null,code);
      if(kind==='restore'){applyRemote(p,res,true);return}
      remember(p.uid,res);
      if(kind==='issue'){
        $('secret21').value=res.code.toUpperCase().match(/.{4}/g).join('-');
        $('printed21').hidden=false;
        note('Code created. Keep it private and save it somewhere safe before closing.');
        $('printed21').scrollIntoView({block:'nearest'});
      }else note('Recovery code disabled.');
    });
  }catch(e){
    note(issues[e.message]||'Could not confirm. Check the backup status and try again.');
    pull=true;
  }finally{
    suspended=false;dlg.removeEventListener('cancel',block);if($('g18Close'))$('g18Close').disabled=false;
    render();if(pull||waiting())schedule(240,true);
  }
}
function open(restore=false){
  const dlg=showModal('backup','Player backup',`
    <div id="panel21">
      <div class="last21"><strong data-cloud-state role="status"></strong><span>Private · All three courses</span></div>
      <p>We save your name, bag, confirmed shots, preferences and scorecards to Supabase. If you lose reception, open the app online to catch up.</p>
      <p>Your backup excludes GPS coordinates, sharing links and competition eligibility.</p>
      <button id="backUp21" class="hot" data-online21>Back up now</button>
      <button id="startProfile21" hidden>Set up my profile</button>
      <button id="rebind21" hidden data-online21>Back up under this session</button>
      <h3>Moving to a new phone?</h3>
      <p>Create and keep a one-time code before you lose access to this phone. It restores your latest backup on a fresh device. The two phones then save independently.</p>
      <button id="issue21" data-online21 hidden>Create recovery code</button>
      <p id="cloudNote21" role="status"></p>
      <div id="printed21" hidden>
        <label>Private recovery code<textarea id="secret21" readonly rows="2" spellcheck="false"></textarea></label>
        <button id="copy21">Copy code</button>
      </div>
      <button id="revoke21" hidden data-online21>Disable code</button>
      <details id="restore21" hidden><summary>Restore with a code</summary>
        <label>Recovery code<input id="code21" type="text" spellcheck="false" autocomplete="off" autocorrect="off" maxlength="65" placeholder="Enter or paste your code"></label>
        <button id="redeem21" class="hot" data-online21>Restore my profile</button>
      </details>
      <p id="why21" hidden>Restore on a fresh device to keep existing golf data safe.</p>
    </div>`);
  $('startProfile21').onclick=()=>$('g18Edit').click();
  $('backUp21').onclick=()=>{note('');lastMessage='';schedule(0,true)};
  for(const [id,kind] of Object.entries({issue21:'issue',revoke21:'revoke',redeem21:'restore',rebind21:'rebind'}))$(id).onclick=()=>action(kind);
  $('copy21').onclick=async()=>{
    try{await navigator.clipboard.writeText($('secret21').value);note('Copied. Keep this code private.')}
    catch{$('secret21').select();note('Press and hold the code and select Copy.')}
  };
  dlg.addEventListener('close',()=>{for(const id of ['secret21','code21'])if($(id))$(id).value=''},{once:true});
  render();
  if(restore&&!$('restore21').hidden){$('restore21').open=true;$('code21').focus()}
}
function init(modal){
  if(ready)return;
  ready=true;showModal=modal;
  $('g18Edit').parentElement.insertAdjacentHTML('afterend',`<button id="cloud21" type="button" aria-label="Player backup and recovery">
   <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M6 19a5 5 0 0 1-.6-9.96A7 7 0 0 1 19 10a4.5 4.5 0 0 1-1 9H6Z"/><path d="m9 13 2 2 4-4"/></svg>
   <span data-cloud-state>Player backup</span><span aria-hidden="true">›</span></button><button type="button" id="protect21" hidden>Save a recovery code for a new phone</button>`);
  $('protect21').onclick=$('cloud21').onclick=()=>open();
  try{
    if(sessionStorage.getItem('cgm21-restored')){
      sessionStorage.removeItem('cgm21-restored');Golf18.toast('Player backup restored.');
    }
    progressPrint=JSON.stringify(cleanProgress(read(progressKey(here))));
  }catch{}
  const resume=()=>schedule(100,true);
  window.addEventListener('online',resume);window.addEventListener('offline',render);
  window.addEventListener('pageshow',e=>{if(e.persisted)resume()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume();else if(waiting())sync()});
  window.addEventListener('storage',e=>{
    if(e.key===metaKey||e.key?.startsWith('cgm21-pending-'))render();
    if(e.key?.startsWith('cgm21-pending-')&&e.newValue&&!document.hidden)schedule(650);
  });
  schedule(20,true);
}
return {init,open,changed,render};
})();
