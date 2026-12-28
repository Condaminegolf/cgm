/* Condamine Golf GPS V15.4 — opt-in, read-only live round progress links.
   No precise GPS coordinates or scorecard details are uploaded. */
(() => {
  'use strict';
  const ENDPOINT='https://ezyeexvpuuzmnjpoxqay.supabase.co';
  const KEY='sb_publishable_mRNgVa5HNIjs3-7ejM441Q_udpjxvTH';
  const STORE='cgm-condamine-share-v1';
  const $=id=>document.getElementById(id);
  const state={record:null,client:null,busy:false,networkError:false,lastSync:0,prevHole:null,timer:null};
  function say(t){$('roundShareStatus').textContent=t;}
  function clock(iso){if(!iso)return '—';return new Intl.DateTimeFormat('en-AU',{hour:'numeric',minute:'2-digit',hour12:true,timeZone:'Australia/Brisbane'}).format(new Date(iso));}
  function selectedHole(){let n=Number($('hole')?.value||1);return Number.isInteger(n)&&n>=1&&n<=9?n:1;}
  function getMinutes(){let n=Number($('roundDuration').value);return Number.isInteger(n)&&n>=60&&n<=360?n:135;}
  function shareUrl(){return new URL('round.html?id='+encodeURIComponent(state.record.id),document.baseURI).href;}
  function save(){try{if(state.record)localStorage.setItem(STORE,JSON.stringify(state.record));else localStorage.removeItem(STORE);}catch(e){console.warn('Round progress storage:',e)}}
  function hydrate(){try{const r=JSON.parse(localStorage.getItem(STORE)||'null');if(r&&/^[0-9a-f-]{36}$/i.test(r.id)&&Date.now()<Date.parse(r.expiresAt)&&!r.finished){state.record=r;state.prevHole=r.lastHole||1;$('roundDuration').value=String(r.minutes||135)}}catch(e){console.info('No saved round sharing session')}}
  function eta(record){
    const now=Date.now(),per=record.minutes/9;
    const elapsedCurrent=Math.max(0,(now-Date.parse(record.enteredAt||record.startedAt))/60000);
    const remaining=(10-record.lastHole)*per;
    return new Date(now+Math.max(1,remaining-Math.min(per*.95,elapsedCurrent))*60000).toISOString();
  }
  function show(){
    const r=state.record,enabled=!!r&&!r.finished;
    $('roundStart').hidden=enabled;
    $('roundActions').hidden=!enabled;
    $('roundShareHole').textContent='Hole '+selectedHole()+' of 9';
    if(enabled){$('roundEta').textContent=clock(eta(r));$('roundShareLink').textContent=shareUrl();$('roundShareLink').href=shareUrl();$('roundShareLink').hidden=false;}
    else {$('roundEta').textContent=clock(new Date(Date.now()+(10-selectedHole())*(getMinutes()/9)*60000).toISOString());$('roundShareLink').hidden=true;}
    if(!enabled && !state.networkError)say('Not sharing. Start a round to create a private link.');
  }
  async function client(){
    if(!window.supabase?.createClient){
      const sources=['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js','https://unpkg.com/@supabase/supabase-js@2/dist/umd/supabase.min.js'];
      for(const source of sources){
        try{await new Promise((resolve,reject)=>{const js=document.createElement('script');js.src=source;js.onload=resolve;js.onerror=()=>reject(new Error('SDK unavailable'));document.head.appendChild(js);});if(window.supabase?.createClient)break;}catch(e){console.warn('Supabase script:',e.message)}
      }
    }
    if(!window.supabase?.createClient)throw new Error('Live sharing library could not load. Connect to the internet and refresh.');
    if(!state.client)state.client=window.supabase.createClient(ENDPOINT,KEY,{auth:{persistSession:true,autoRefreshToken:true}});
    return state.client;
  }
  async function signedInClient(){
    const c=await client();let {data:{session},error}=await c.auth.getSession();
    if(error)throw error;
    if(!session){const r=await c.auth.signInAnonymously();if(r.error)throw r.error;session=r.data.session;}
    if(!session?.user?.id)throw new Error('Unable to start your private player session. Try again online.');
    return {c,uid:session.user.id};
  }
  function id(){return crypto.randomUUID();}
  async function start(){
    if(state.busy)return;
    if(!navigator.onLine){say('Connect to the internet to start live sharing.');return;}
    state.busy=true;$('roundStart').disabled=true;say('Creating private progress link…');
    try{
      const {c,uid}=await signedInClient();const now=new Date();
      const r={id:id(),startedAt:now.toISOString(),enteredAt:now.toISOString(),lastHole:selectedHole(),minutes:getMinutes(),expiresAt:new Date(now.getTime()+6*3600000).toISOString(),finished:false};
      const {error}=await c.from('golf_round_shares').insert({share_id:r.id,owner_id:uid,started_at:r.startedAt,current_hole:r.lastHole,planned_minutes:r.minutes,eta_at:eta(r),updated_at:now.toISOString(),expires_at:r.expiresAt,is_active:true});
      if(error)throw error;
      state.record=r;state.prevHole=r.lastHole;state.lastSync=Date.now();state.networkError=false;save();show();
      say('✓ Sharing is on. Use “Share by text” to send the private link. Updates while this app is open and online.');
    }catch(e){state.networkError=true;say('Could not start sharing: '+(e.message||e));}
    finally{state.busy=false;$('roundStart').disabled=false;}
  }
  function syncHole(){
    if(!state.record)return false;const hole=selectedHole();
    if(state.record.lastHole!==hole){state.record.lastHole=hole;state.record.enteredAt=new Date().toISOString();state.prevHole=hole;save();return true;}return false;
  }
  async function sync(force=false){
    const r=state.record;if(!r||r.finished||state.busy)return;
    const changed=syncHole();show();
    if(!navigator.onLine){say('Offline: round progress is saved on this phone. The shared link will show the last online update.');return;}
    if(Date.now()>=Date.parse(r.expiresAt)){state.record=null;save();state.networkError=true;show();say('The private link has expired after 6 hours. Start another round to share again.');return;}
    if(!force&&!changed&&Date.now()-state.lastSync<90000)return;
    state.busy=true;
    try{
      const {c}=await signedInClient();
      const now=new Date().toISOString();
      const {error}=await c.from('golf_round_shares').update({current_hole:r.lastHole,planned_minutes:r.minutes,eta_at:eta(r),updated_at:now}).eq('share_id',r.id).select('share_id').single();
      if(error)throw error;
      state.lastSync=Date.now();state.networkError=false;
      say('✓ Hole '+r.lastHole+' shared · ETA '+clock(eta(r))+' · last synced '+clock(now));
    }catch(e){state.networkError=true;say('Progress saved on phone; link may be outdated: '+(e.message||e));}
    finally{state.busy=false;}
  }
  async function finish(){
    if(!state.record||state.busy)return;if(!navigator.onLine){say('Connect to the internet to mark the round finished on the shared link.');return;}
    state.busy=true;
    try{
      const {c}=await signedInClient();const now=new Date().toISOString();
      const {error}=await c.from('golf_round_shares').update({ended_at:now,current_hole:selectedHole(),updated_at:now}).eq('share_id',state.record.id).select('share_id').single();
      if(error)throw error;
      state.record.finished=true;save();state.record=null;save();state.networkError=true;show();say('✓ Round marked finished. The link will show that you have finished until it expires.');
    }catch(e){say('Could not finish sharing: '+(e.message||e));}
    finally{state.busy=false;}
  }
  async function stop(){
    if(!state.record||state.busy)return;
    if(!navigator.onLine){say('Cannot revoke the link while offline. Connect to internet and tap Stop sharing. It expires automatically after six hours.');return;}
    state.busy=true;
    try{
      const {c}=await signedInClient();
      const {error}=await c.from('golf_round_shares').update({is_active:false,updated_at:new Date().toISOString()}).eq('share_id',state.record.id).select('share_id').single();
      if(error)throw error;state.record=null;save();state.networkError=true;show();say('✓ Sharing stopped. The link no longer displays your progress.');
    }catch(e){say('Could not revoke the link: '+(e.message||e));}
    finally{state.busy=false;}
  }
  function shareText(){return `I'm playing golf at Condamine. I'm on hole ${selectedHole()} of 9, and I expect to finish around ${clock(eta(state.record))} (Brisbane time). See my round progress: ${shareUrl()}\nUpdates while my golf app is open and online.`;}
  async function share(){
    if(!state.record){say('Start sharing first to create a link.');return;}
    const text=shareText();
    if(navigator.share){try{await navigator.share({title:'Condamine golf · Round progress',text});return;}catch(e){if(e.name==='AbortError')return;}}
    try{await navigator.clipboard.writeText(text);say('Message copied. Paste it into Messages and send.');}
    catch(e){say('Copy the link above and paste it into a text message.');}
  }
  async function copy(){if(!state.record)return;try{await navigator.clipboard.writeText(shareUrl());say('Private progress link copied.');}catch(e){say('Press and hold the link above to copy it.')}}
  function init(){
    if(!$('roundProgressPanel'))return;
    try{hydrate();show();}catch(err){say('Sharing setup error: '+(err.message||err));console.error(err);}
    $('roundStart').addEventListener('click',start);
    $('roundShare').addEventListener('click',share);
    $('roundCopy').addEventListener('click',copy);
    $('roundSync').addEventListener('click',()=>sync(true));
    $('roundFinish').addEventListener('click',finish);
    $('roundStop').addEventListener('click',stop);
    $('hole').addEventListener('change',()=>{if(state.record)sync(true);else show();});
    document.addEventListener('cgm:holechange',()=>{if(state.record)sync(true);else show();});
    $('roundProgressPanel').addEventListener('toggle',show);
    $('roundDuration').addEventListener('change',()=>{if(state.record){state.record.minutes=getMinutes();save();sync(true)}else show();});
    state.timer=setInterval(()=>{if(!state.record)return;const changed=syncHole();show();if(document.visibilityState==='visible')sync(changed);},15000);
    window.addEventListener('online',()=>sync(true));
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync(true)});
    if(state.record){say('Sharing restored on this phone. Tap Share by text or Sync now.');sync(true);}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
