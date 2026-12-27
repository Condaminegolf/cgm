/* Condamine Golf GPS v16 — one digital scorecard, optional club competition upload.
   No separate live stroke inputs. Uses existing Supabase scoring tables/RLS. */
(()=>{
'use strict';
const URL='https://ezyeexvpuuzmnjpoxqay.supabase.co';
const KEY='sb_publishable_mRNgVa5HNIjs3-7ejM441Q_udpjxvTH';
const $=id=>document.getElementById(id);
const ST='cggps_v9_comp';
const PENDING='cggps_v9_pending';
const SCORES='condamine_golf_gps_v6_score';
let sb=null,uid=null,competitionId=null,competitionTitle='',competitionActive=false;
let channel=null,poll=null,busy=false;
const htmlEscape=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
function status(t){if($('liveStatus'))$('liveStatus').textContent=t;}
function report(t){status(t);document.dispatchEvent(new CustomEvent('cgm:competition-upload-status',{detail:{message:t}}));}
function reportState(){document.dispatchEvent(new CustomEvent('cgm:competition-state',{detail:{joined:!!competitionId,title:competitionTitle}}));}
function migrateLegacyPending(){try{const old=JSON.parse(localStorage.getItem('cggps_v10_pending')||'{}');const fresh=JSON.parse(localStorage.getItem(PENDING)||'{}');if(old&&typeof old==='object'&&Object.keys(old).length){for(const [comp,holes] of Object.entries(old)){if(!fresh[comp])fresh[comp]=holes;}localStorage.setItem(PENDING,JSON.stringify(fresh));localStorage.removeItem('cggps_v10_pending');}}catch{}}
function readPending(){try{const q=JSON.parse(localStorage.getItem(PENDING)||'{}');return q&&typeof q==='object'&&!Array.isArray(q)?q:{}}catch{return {}}}
function writePending(q){try{localStorage.setItem(PENDING,JSON.stringify(q));return true}catch(e){report('Cannot store pending upload on this device. '+e.message);return false;}}
function readCard(){
 // On-page Digital Scorecard is authoritative. Never resurrect a deliberately cleared hole
 // from older localStorage when the on-page input is empty.
 const data=[];let stored=null;
 for(let i=1;i<=9;i++){
  const el=$('score'+i);
  if(!el && !stored){try{stored=JSON.parse(localStorage.getItem(SCORES)||'[]')}catch{stored=[]}}
  const raw=el?el.value.trim():(stored?.[i-1]==null?'':String(stored[i-1]));
  if(raw===''){data.push(null);continue;}
  const n=Number(raw);
  if(!Number.isInteger(n)||n<1||n>25)throw new Error('Hole '+i+' must contain 1–25 strokes for competition scoring.');
  data.push(n);
 }
 return data;
}
function updateLocalPreview(){
 const box=$('liveCardStatus');if(!box)return;
 try{const scores=readCard(),filled=scores.filter(x=>x!==null);box.textContent=`Scorecard ready: ${filled.length}/9 holes · ${filled.reduce((a,b)=>a+b,0)} strokes. Edit scores in the Scores tab.`;}
 catch(e){box.textContent=e.message;}
}
function preparedUi(){
 const holes=$('liveHoles');if(holes){holes.replaceChildren();holes.hidden=true;}
 if($('liveSaveBtn'))$('liveSaveBtn').hidden=true;
 if($('liveMain')&&!$('liveCardStatus')){
  const p=document.createElement('p');p.id='liveCardStatus';p.className='note';
  $('liveMain').insertBefore(p,$('liveTitle')?.nextSibling||$('liveMain').firstChild);
 }
 updateLocalPreview();
 $('scoregrid')?.addEventListener('input',updateLocalPreview);
 $('scoregrid')?.addEventListener('change',updateLocalPreview);
}
function updateButtons(){
 const joined=!!competitionId;
 if($('liveJoin'))$('liveJoin').hidden=joined;
 if($('liveMain'))$('liveMain').hidden=!joined;
 reportState();
}
async function init(){
 migrateLegacyPending();preparedUi();
 $('liveJoinBtn')?.addEventListener('click',join);
 $('liveLeaveBtn')?.addEventListener('click',leave);
 if(!window.supabase?.createClient){report('Supabase library unavailable. You can still save scores on this device. Reconnect and reload to join competitions.');return;}
 sb=window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true}});
 try{
  const result=await sb.auth.getSession();let session=result.data?.session;
  if(!session){if(!navigator.onLine){report('Internet needed once to activate club competition scoring.');return;}
   const res=await sb.auth.signInAnonymously();if(res.error)throw res.error;session=res.data?.session;}
  if(!session?.user?.id)throw Error('Could not establish player identity');
  uid=session.user.id;
  const saved=JSON.parse(localStorage.getItem(ST)||'null');
  if(saved?.id){competitionId=saved.id;await openCompetition();}
  else report('Ready to join a competition. Enter your name and code below.');
 }catch(e){report('Competition sign-in unavailable: '+e.message);}
}
async function join(){
 const name=$('liveName')?.value.trim()||'',code=$('liveCode')?.value.trim()||'';
 if(name.length<2||code.length<6){report('Enter your name and the organiser’s competition code.');return;}
 if(!sb||!uid||!navigator.onLine){report('Internet needed to join a competition.');return;}
 $('liveJoinBtn').disabled=true;report('Joining competition…');
 try{
  const res=await sb.rpc('join_golf_competition',{p_name:name,p_code:code});
  if(res.error)throw res.error;
  const id=typeof res.data==='string'?res.data:res.data?.id;
  if(!id)throw Error('No competition was returned');
  competitionId=id;
  localStorage.setItem(ST,JSON.stringify({id,name}));
  await openCompetition();
 }catch(e){competitionId=null;report('Could not join: '+e.message);updateButtons();}
 finally{$('liveJoinBtn').disabled=false;}
}
async function openCompetition(){
 if(!sb||!competitionId)return;
 const res=await sb.from('golf_competitions').select('title,active').eq('id',competitionId).single();
 if(res.error){report('Could not read joined competition: '+res.error.message);competitionId=null;updateButtons();return;}
 competitionTitle=String(res.data.title||'Competition');competitionActive=res.data.active===true;
 $('liveTitle').textContent=competitionTitle+(competitionActive?'':' · Closed');
 preparedUi();updateButtons();report(competitionActive?'Joined '+competitionTitle+'. Enter scores under Scores, then Upload.':'Competition closed. Results are read-only.');
 await refreshBoard();subscribe();
 await flushPending();
}
function leave(){
 if(channel&&sb)sb.removeChannel(channel);channel=null;
 if(poll){clearInterval(poll);poll=null;}
 competitionId=null;competitionTitle='';competitionActive=false;
 localStorage.removeItem(ST);
 updateButtons();report('Switched out of competition. Your device scorecard has not been erased.');
}
function saveQueue(comp,data){
 const q=readPending();q[comp]={};data.forEach((value,i)=>{if(value!=null)q[comp][i+1]=value});
 return writePending(q);
}
async function upload(){
 if(busy)return false;
 if(!sb||!uid||!competitionId){report('Join a club competition first.');window.CGMV16OpenTab?.('competition');return false;}
 if(!competitionActive){report('This competition is closed. Scores cannot be uploaded.');return false;}
 const card=readCard();const valid=card.filter(x=>x!=null);
 if(!valid.length){report('Enter at least one hole score under Scores.');return false;}
 busy=true;
 try{
  if(!saveQueue(competitionId,card))return false;
  report('Saved '+valid.length+' holes on your phone; uploading to '+competitionTitle+'…');
  if(!navigator.onLine){report('Saved on this device; offline. It will sync when you reopen the app with reception.');return false;}
  return await flushPending();
 }finally{busy=false;reportState();}
}
async function flushPending(){
 if(!sb||!uid||!competitionId||!navigator.onLine)return false;
 const q=readPending(),pending=q[competitionId]||{};
 const rows=Object.entries(pending).map(([h,s])=>({competition_id:competitionId,user_id:uid,hole:Number(h),strokes:Number(s)}));
 if(!rows.length)return true;
 try{
  const r=await sb.from('golf_scores').upsert(rows,{onConflict:'competition_id,user_id,hole'});
  if(r.error)throw r.error;
  delete q[competitionId];writePending(q);
  const message='Uploaded '+rows.length+' hole '+(rows.length===1?'score':'scores')+' to '+competitionTitle+'. Blank holes are not submitted or deleted.';
  report(message);
  if($('livePending'))$('livePending').textContent='All pending scores synced.';
  await refreshBoard();return true;
 }catch(e){
  report('Upload pending on this device: '+e.message);
  if($('livePending'))$('livePending').textContent=rows.length+' saved hole scores awaiting sync.';
  return false;
 }
}
async function refreshBoard(){
 if(!competitionId||!sb)return;
 if(!navigator.onLine){
  const cached=localStorage.getItem('cggps_v9_board_'+competitionId);
  if(cached&&$('liveBoard'))$('liveBoard').innerHTML=cached;
  return;
 }
 const [people,scores]=await Promise.all([
  sb.from('golf_entries').select('user_id,player_name').eq('competition_id',competitionId),
  sb.from('golf_scores').select('user_id,hole,strokes').eq('competition_id',competitionId)
 ]);
 if(people.error||scores.error){report('Leaderboard refresh failed: '+(people.error||scores.error).message);return;}
 const by=new Map();for(const p of people.data||[])by.set(p.user_id,{name:p.player_name,holes:new Set(),total:0});
 for(const s of scores.data||[]){const p=by.get(s.user_id);if(!p)continue;p.holes.add(s.hole);p.total+=Number(s.strokes)||0;}
 const ranked=[...by.values()].sort((a,b)=>(a.holes.size===9?0:1)-(b.holes.size===9?0:1)||
 (a.holes.size===9?a.total-b.total:b.holes.size-a.holes.size)||String(a.name).localeCompare(String(b.name)));
 const rows=ranked.map((r,i)=>'<tr><td>'+(i+1)+'</td><td>'+htmlEscape(r.name)+'</td><td>'+r.holes.size+'/9</td><td>'+r.total+'</td></tr>').join('');
 const html='<div style="overflow-x:auto"><table class="lbtable"><thead><tr><th>#</th><th>Player</th><th>Holes</th><th>Strokes</th></tr></thead><tbody>'+(rows||'<tr><td colspan="4">No scores yet</td></tr>')+'</tbody></table></div>';
 if($('liveBoard'))$('liveBoard').innerHTML=html;
 try{localStorage.setItem('cggps_v9_board_'+competitionId,html)}catch{}
}
function subscribe(){
 if(!sb||!competitionId)return;
 if(channel)sb.removeChannel(channel);
 channel=sb.channel('golf-v16-'+competitionId)
  .on('postgres_changes',{event:'*',schema:'public',table:'golf_scores',filter:'competition_id=eq.'+competitionId},refreshBoard)
  .on('postgres_changes',{event:'*',schema:'public',table:'golf_entries',filter:'competition_id=eq.'+competitionId},refreshBoard)
  .subscribe();
 if(poll)clearInterval(poll);
 poll=setInterval(()=>{if(competitionId){flushPending();refreshBoard();}},30000);
}
window.CGMV16Competition={
 isJoined:()=>!!competitionId,
 getCompetitionName:()=>competitionTitle,
 isActive:()=>competitionActive,
 upload,
 openJoin:()=>window.CGMV16OpenTab?.('competition')
};
window.addEventListener('online',()=>{if(competitionId){flushPending();refreshBoard();}else if(!sb)init();});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
