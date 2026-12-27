
(()=>{'use strict';
const URL='https://ezyeexvpuuzmnjpoxqay.supabase.co';
const KEY='sb_publishable_mRNgVa5HNIjs3-7ejM441Q_udpjxvTH';
const $=id=>document.getElementById(id), msg=t=>{const s=$('liveStatus'); if(s) s.textContent=t};
const escapeHTML=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const storageKey='cggps_v9_comp';
const scoreStore='condamine_golf_gps_v6_score';
let sb=null,uid=null,comp=null,sub=null,refreshTimer=null;
function pending(){try{return JSON.parse(localStorage.getItem('cggps_v9_pending')||'{}')}catch{return {}}}
function setPending(v){localStorage.setItem('cggps_v9_pending',JSON.stringify(v))}
function readMainScores(){
  const arr=[];
  for(let i=1;i<=9;i++){
    const input=$('score'+i); let v=input?input.value.trim():'';
    if(v===''){
      try{ const ls=JSON.parse(localStorage.getItem(scoreStore)||'[]'); if(Array.isArray(ls)&&ls[i-1]!=null) v=String(ls[i-1]); }catch{}
    }
    if(v==='') arr.push(null); else { const n=Number(v); arr.push(Number.isInteger(n)&&n>=1&&n<=30?n:null); }
  }
  return arr;
}
function scoreSummary(){ const scores=readMainScores(); const played=scores.filter(v=>v!=null); const total=played.reduce((a,b)=>a+b,0); return {scores, played:played.length, total}; }
function ensureUi(){
  const holes=$('liveHoles'); if(holes){ holes.innerHTML=''; holes.hidden=true; }
  const saveBtn=$('liveSaveBtn'); if(saveBtn) saveBtn.textContent='Upload saved scorecard';
  const main=$('liveMain');
  if(main && !$('liveScoreSource')){
    const info=document.createElement('div');
    info.id='liveScoreSource';
    info.style.cssText='padding:10px 12px;border:1px solid #5a765f;border-radius:12px;background:rgba(255,255,255,.04);font-size:13px;margin:10px 0';
    info.innerHTML='<strong>Single score entry area</strong><br>This competition now uses the Digital scorecard above. Enter or edit scores there, then upload them here.';
    const title = main.querySelector('h3');
    main.insertBefore(info, title?title.nextSibling:main.firstChild);
    const status=document.createElement('p');
    status.id='liveCardStatus';
    status.style.cssText='font-size:12px;opacity:.85;margin:8px 0 2px';
    info.appendChild(status);
  }
  updateCardStatus();
}
function updateCardStatus(){
  const box=$('liveCardStatus'); if(!box) return; const s=scoreSummary();
  box.textContent=s.played?`Current saved scorecard: ${s.played}/9 holes entered · ${s.total} strokes total.`:'Current saved scorecard: no hole scores entered yet.';
}
async function init(){
  ensureUi();
  ['liveSaveBtn','submitScore','newRound','export','scoregrid'].forEach(id=>{ const el=$(id); if(el) ['click','change','input'].forEach(ev=>el.addEventListener(ev,()=>setTimeout(updateCardStatus,0))); });
  for(let i=1;i<=9;i++){ const el=$('score'+i); if(el){ ['input','change'].forEach(ev=>el.addEventListener(ev, updateCardStatus)); } }
  $('liveJoinBtn').onclick=join;
  $('liveSaveBtn').onclick=save;
  $('liveLeaveBtn').onclick=()=>{comp=null;localStorage.removeItem(storageKey);$('liveMain').hidden=true;$('liveJoin').hidden=false;msg('Enter a name and competition code'); if(sub)sb.removeChannel(sub)};
  if(!window.supabase?.createClient){msg('Live scoring library unavailable. GPS and local scoring still work. Connect to the internet and reload.');return}
  sb=window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true}});
  try{let {data:{session}}=await sb.auth.getSession();if(!session){if(!navigator.onLine){msg('Connect once to activate live scoring. Offline GPS still works.');return}const result=await sb.auth.signInAnonymously();if(result.error)throw result.error;session=result.data.session}uid=session.user.id;
  const old=JSON.parse(localStorage.getItem(storageKey)||'null');if(old?.id){comp=old.id; if($('liveName')&&!$('liveName').value&&old.name) $('liveName').value=old.name; await openCompetition();}else msg('Ready to join a competition');
  }catch(e){msg('Live scoring setup required: '+e.message)} }
async function join(){let name=$('liveName').value.trim(), code=$('liveCode').value.trim();if(name.length<2||code.length<6){msg('Enter your name and access code');return}if(!sb||!navigator.onLine){msg('Internet needed to join. Try again with reception.');return}
 $('liveJoinBtn').disabled=true;msg('Joining competition…');try{const r=await sb.rpc('join_golf_competition',{p_name:name,p_code:code});if(r.error)throw r.error;comp=r.data;localStorage.setItem(storageKey,JSON.stringify({id:comp,name}));await openCompetition();}catch(e){msg('Could not join: '+e.message)}finally{$('liveJoinBtn').disabled=false}}
async function openCompetition(){if(!comp||!sb)return;ensureUi();try{const {data, error}=await sb.from('golf_competitions').select('title,active').eq('id',comp).single();if(error)throw error;$('liveTitle').textContent=data.title+(data.active?'':' · Closed');$('liveJoin').hidden=true;$('liveMain').hidden=false;msg(navigator.onLine?'Connected — ready to upload your scorecard':'Offline — showing last available scores');await refresh();subscribe();await flushPending();}catch(e){msg('Could not load competition: '+e.message+' (join again if session was reset)');$('liveJoin').hidden=false;$('liveMain').hidden=true}}
async function save(){if(!comp)return;const summary=scoreSummary(); if(!summary.played){ msg('Enter at least one hole in the Digital scorecard first.'); return; }
 const queue=pending(); queue[comp]={}; summary.scores.forEach((strokes,idx)=>{ if(strokes!=null) queue[comp][idx+1]=strokes; }); setPending(queue); msg('Saved from the Digital scorecard. Syncing…'); await flushPending(summary.scores); await refresh(); }
async function flushPending(currentScores=null){if(!sb||!uid||!comp||!navigator.onLine)return;const q=pending(), mine=q[comp]||{}; const rows=Object.entries(mine).map(([hole,strokes])=>({competition_id:comp,user_id:uid,hole:Number(hole),strokes}));
 try{
   if(currentScores){
     const blankHoles=currentScores.map((v,i)=>v==null?i+1:null).filter(Boolean);
     if(blankHoles.length){ await sb.from('golf_scores').delete().eq('competition_id',comp).eq('user_id',uid).in('hole', blankHoles); }
   }
   if(rows.length){ const r=await sb.from('golf_scores').upsert(rows,{onConflict:'competition_id,user_id,hole'}); if(r.error) throw r.error; }
   delete q[comp]; setPending(q); if($('livePending')) $('livePending').textContent=rows.length?('Uploaded '+rows.length+' hole score'+(rows.length===1?'':'s')+'.'):'Cleared competition scores with blank local card.'; msg('Competition scores updated');
 }catch(err){ msg('Saved offline, sync pending: '+err.message); if($('livePending')) $('livePending').textContent=(rows.length||0)+' scores waiting to sync'; }
}
async function refresh(){if(!comp||!sb||!navigator.onLine){const cached=localStorage.getItem('cggps_v9_board_'+comp);if(cached)$('liveBoard').innerHTML=cached;return}
 const [a,b]=await Promise.all([sb.from('golf_entries').select('user_id,player_name').eq('competition_id',comp),sb.from('golf_scores').select('user_id,hole,strokes').eq('competition_id',comp)]);
 if(a.error||b.error){msg('Leaderboard refresh failed: '+(a.error||b.error).message);return}
 const by={};for(const p of a.data||[])by[p.user_id]={name:p.player_name,holes:new Set(),total:0};for(const s of b.data||[]){const p=by[s.user_id];if(!p)continue;p.holes.add(s.hole);p.total+=s.strokes}
 const records=Object.values(by).sort((x,y)=>(x.holes.size===9?0:1)-(y.holes.size===9?0:1)|| (x.holes.size===9?x.total-y.total:y.holes.size-x.holes.size)||x.name.localeCompare(y.name));
 let rows=records.map((p,i)=>'<tr><td style="padding:6px">'+(i+1)+'</td><td style="padding:6px">'+escapeHTML(p.name)+'</td><td style="padding:6px">'+p.holes.size+'/9</td><td style="padding:6px">'+p.total+'</td></tr>').join('');
 const html='<div style="overflow:auto"><table style="width:100%;font-size:13px"><thead><tr><th>Pos</th><th>Player</th><th>Holes</th><th>Strokes</th></tr></thead><tbody>'+ (rows||'<tr><td colspan="4">No scores yet</td></tr>')+'</tbody></table></div>';
 $('liveBoard').innerHTML=html;localStorage.setItem('cggps_v9_board_'+comp,html)}
function subscribe(){if(sub)sb.removeChannel(sub);sub=sb.channel('golf-v9-'+comp).on('postgres_changes',{event:'*',schema:'public',table:'golf_scores',filter:'competition_id=eq.'+comp},refresh).on('postgres_changes',{event:'*',schema:'public',table:'golf_entries',filter:'competition_id=eq.'+comp},refresh).subscribe();if(refreshTimer)clearInterval(refreshTimer);refreshTimer=setInterval(()=>{if(comp){flushPending(readMainScores());refresh()}},30000)}
window.addEventListener('online',()=>{if(comp){flushPending(readMainScores());refresh()}else init()});
init();})();
