/* Condamine Golf GPS v16: map-first HUD, bubble tabs and focused score entry.
   Presentation only: preserves legacy score storage and all existing map logic. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const one=(selector,root=document)=>root.querySelector(selector);
const all=(selector,root=document)=>Array.from(root.querySelectorAll(selector));
const pars=[4,4,4,4,3,4,5,4,4];
const isHome=!!$('digitalScorecard');
let activeTab=null,focusHole=1,tabButtons=new Map(),panelMap=new Map();
function parseHole(){
 const e=$('hole');if(!e)return {num:1,par:null};
 const num=Number(e.value)||1;const t=e.options[e.selectedIndex]?.textContent||'';
 const m=t.match(/\bpar\s*(\d+)/i);return {num,par:m?Number(m[1]):(isHome?pars[num-1]:null)};
}
function setText(id,val){const el=$(id);if(el&&el.textContent!==String(val))el.textContent=String(val)}
function metres(text){let v=String(text||'').trim();if(!v||v==='—'||v==='--'||v==='null'||v==='NaN')return '—';return v.replace(/\s*m$/i,'')+' m'}
function updateHud(){
 const h=parseHole();setText('ui16Hole','Hole '+h.num);setText('ui16Par',h.par?'Par '+h.par:'Par —');
 if(isHome){
   setText('ui16Green',metres($('toGreen')?.textContent));
   setText('ui16Marker',metres($('toTarget')?.textContent));
   setText('ui16Remain',metres($('toRemain')?.textContent));
   const club=($('v13Club')?.textContent||'').trim();
   const dist=($('v13Distance')?.textContent||'').trim();
   setText('ui16Club',club||'Smart Caddie');
   setText('ui16ClubSub',dist&&dist!=='—'?('Estimated shot: '+metres(dist)):'Tap to see club advice');
 }else{
   setText('ui16Green',metres($('greenDistance')?.textContent));
   setText('ui16Marker',metres($('markerDistance')?.textContent));
   setText('ui16Remain',metres($('remainingDistance')?.textContent));
   const advice=($('clubAdvice')?.textContent||'').trim();
   setText('ui16Club',advice.split(' · ')[0]||'Smart Caddie');
   setText('ui16ClubSub',advice.split(' · ').slice(1).join(' · ')||'Tap for your club recommendation');
 }
}
function watchText(id){const el=$(id);if(!el)return;
 new MutationObserver(updateHud).observe(el,{childList:true,subtree:true,characterData:true});}
function setupHud(){
 const map=$('map');if(!map||one('.cgm-v16-map'))return;
 const stage=document.createElement('div');stage.className='cgm-v16-map';
 map.parentNode.insertBefore(stage,map);stage.append(map);
 const hud=document.createElement('div');hud.className='cgm-v16-map-hud';
 hud.innerHTML=`<div class="cgm-v16-hud-header"><span id="ui16Hole">Hole 1</span><span id="ui16Par">Par 4</span></div>
   <div class="cgm-v16-map-stats">
    <div><small>TO GREEN</small><strong id="ui16Green">—</strong></div>
    <div><small>TO MARKER</small><strong id="ui16Marker">—</strong></div>
    <div><small>REMAINING</small><strong id="ui16Remain">—</strong></div>
   </div>`;
 const caddie=document.createElement('button');caddie.type='button';caddie.className='cgm-v16-map-caddie';
 caddie.innerHTML='<span class="cgm-v16-caddie-label">⛳ SMART CADDIE</span><strong id="ui16Club">Smart Caddie</strong><small id="ui16ClubSub">Tap for club advice</small>';
 caddie.addEventListener('click',()=>selectTab('caddie',{scroll:true}));
 stage.append(hud,caddie);
 const source=isHome?['toGreen','toTarget','toRemain','v13Club','v13Distance']:['greenDistance','markerDistance','remainingDistance','clubAdvice'];
 source.forEach(watchText);$('hole')?.addEventListener('change',updateHud);
 const sel=$('hole');if(sel)new MutationObserver(updateHud).observe(sel,{childList:true,subtree:true});
 document.addEventListener('cgm:holechange',updateHud);
 updateHud();
}
function discoverGuestTabs(){
 const main=one('main');if(!main)return [];
 const top=all(':scope > details',main);
 let labelToTab=t=>{
  if(/smart caddie/i.test(t))return ['caddie','⛳','Caddie'];
  if(/shot planner/i.test(t))return ['planner','◎','Planner'];
  if(/digital scorecard/i.test(t))return ['scorecard','✎','Scores'];
  if(/course information/i.test(t))return ['course','▤','Course'];
  return null;
 };
 return top.map(el=>{const m=labelToTab(one('summary',el)?.textContent||'');return m?{key:m[0],icon:m[1],label:m[2],el}:null}).filter(Boolean);
}
function getTabDefs(){
 if(!isHome)return discoverGuestTabs();
 return [
  {key:'caddie',icon:'⛳',label:'Caddie',el:$('v13Advice')},
  {key:'planner',icon:'◎',label:'Planner',el:$('shotPlanner')},
  {key:'scorecard',icon:'✎',label:'Scores',el:$('digitalScorecard')},
  {key:'competition',icon:'🏆',label:'Competition',el:$('liveComp')},
  {key:'progress',icon:'↗',label:'Progress',el:$('smartHolePanel')},
  {key:'share',icon:'◷',label:'Share',el:$('roundProgressPanel')},
  {key:'club',icon:'▤',label:'Club',el:$('clubHub')},
  {key:'statistics',icon:'▥',label:'Stats',el:$('playerStats')},
  {key:'rules',icon:'⚑',label:'Rules',el:$('clubRules')}
 ].filter(x=>x.el);
}
function selectTab(key,{scroll=false,focus=false}={}){
 if(!panelMap.has(key))return;
 activeTab=key;
 for(const [k,panel] of panelMap){
  const selected=k===key;
  panel.hidden=!selected;
  if(selected && panel.tagName==='DETAILS')panel.open=true;
  const btn=tabButtons.get(k);
  if(btn){btn.classList.toggle('selected',selected);btn.setAttribute('aria-selected',String(selected));btn.tabIndex=selected?0:-1;}
 }
 const b=tabButtons.get(key);
 if(b){const bar=$('cgmV16Tabs');if(bar&&(scroll||focus)){const left=b.offsetLeft-bar.offsetLeft-(bar.clientWidth-b.clientWidth)/2;bar.scrollTo({left:Math.max(0,left),behavior:scroll?'smooth':'instant'});}if(focus)b.focus({preventScroll:true});}
 try{sessionStorage.setItem('cgm-v16-tab-'+(isHome?'condamine':location.pathname.split('/').pop()),key)}catch{}
 const content=$('cgmV16PanelContent');if(scroll&&content){content.scrollIntoView({behavior:'smooth',block:'start'});}
}
window.CGMV16OpenTab=(key)=>selectTab(key,{scroll:true});
function setupTabs(){
 const main=one('main'),stage=one('.cgm-v16-map');if(!main||!stage)return;
 const defs=getTabDefs();if(!defs.length)return;
 const nav=document.createElement('div');nav.className='cgm-v16-tabs';nav.id='cgmV16Tabs';nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Golf app sections');
 const content=document.createElement('section');content.id='cgmV16PanelContent';content.className='cgm-v16-tab-panels';
 const oldNav=one('.cgm-bubble-nav');if(oldNav)oldNav.remove();
 const primaryToolbar=one('.cgm-hole-toolbar',main);
 const insertBefore=primaryToolbar || main.firstElementChild;
 main.insertBefore(content,insertBefore?insertBefore.nextSibling:null);
 stage.insertAdjacentElement('afterend',nav);
 for(const def of defs){
  const panel=def.el;
  panelMap.set(def.key,panel);
  panel.hidden=true;panel.setAttribute('role','tabpanel');
  if(!panel.id)panel.id='cgm-v16-'+def.key;
  content.appendChild(panel);
  const b=document.createElement('button');b.type='button';b.className='cgm-v16-tab';
  b.setAttribute('role','tab');b.setAttribute('aria-controls',panel.id);b.dataset.tab=def.key;
  const icon=document.createElement('span');icon.className='cgm-v16-tab-icon';icon.textContent=def.icon;
  const name=document.createElement('span');name.textContent=def.label;
  b.append(icon,name);
  b.addEventListener('click',()=>selectTab(def.key,{scroll:true,focus:true}));
  b.addEventListener('keydown',e=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   e.preventDefault();const keys=[...tabButtons.keys()];let index=keys.indexOf(def.key);
   if(e.key==='Home')index=0;else if(e.key==='End')index=keys.length-1;
   else index=(index+(e.key==='ArrowRight'?1:-1)+keys.length)%keys.length;
   selectTab(keys[index],{focus:true});
  });
  nav.appendChild(b);tabButtons.set(def.key,b);
 }
 // Keep map-setting controls with the Shot Planner instead of a second loose toolbar.
 if(isHome){
  const planner=$('shotPlanner');const body=planner?.querySelector('.fold-body');
  const mapbar=[...main.children].find(x=>x.matches?.('.toolbar') && x.querySelector('#basemap'));
  if(mapbar&&body){mapbar.classList.add('cgm-v16-map-settings');body.prepend(mapbar);}
  // Hide duplicated distance boxes; live originals remain in DOM for the HUD.
  one('.metrics',main)?.classList.add('cgm-v16-source-metrics');
  const range=$('rangePanel');if(range)range.classList.add('cgm-v16-source-range');
  const toggle=$('rangeToggle');if(toggle)toggle.classList.add('cgm-v16-range-toggle');
 }
 const pageKey='cgm-v16-tab-'+(isHome?'condamine':location.pathname.split('/').pop());let restore='scorecard';
 try{restore=sessionStorage.getItem(pageKey)||restore}catch{}
 selectTab(panelMap.has(restore)?restore:defs[0].key);
}
function scoreInfoFromInput(input,idx){
 let par=isHome?pars[idx]:null;
 if(!isHome){const s=input?.closest('label')?.textContent||'';const m=s.match(/Par\s*(\d+)/i);if(m)par=Number(m[1]);}
 return par;
}
function inputForHole(n){
 if(isHome)return $('score'+n);
 return all('#scoreGrid input[type=number]')[n-1]||null;
}
function countScores(){let total=0,played=0;for(let n=1;n<=9;n++){
 const v=inputForHole(n)?.value?.trim()||'';
 const number=Number(v);
 if(v && Number.isInteger(number)&&number>=1&&number<=30){total+=number;played++;}
 }
 return {played,total};
}
function updateScoreView(){
 const grid=$(isHome?'scoregrid':'scoreGrid');if(!grid)return;
 const cards=Array.from(grid.children);
 if(cards.length!==9)return;
 grid.classList.add('cgm-v16-scoregrid');
 cards.forEach((card,i)=>{card.classList.toggle('cgm-v16-score-active',i===focusHole-1);card.setAttribute('aria-hidden',String(i!==focusHole-1));});
 const h=inputForHole(focusHole);
 setText('ui16ScoreHole','Hole '+focusHole+' of 9');
 const par=scoreInfoFromInput(h,focusHole-1);
 setText('ui16ScorePar',par?'Par '+par:'Par not set');
 const {played,total}=countScores();
 setText('ui16ScoreProgress',played+' / 9 scored · '+total+' strokes');
 const dots=$('ui16ScoreDots');if(dots){for(const b of dots.querySelectorAll('button')){
   const n=Number(b.dataset.hole);b.classList.toggle('current',n===focusHole);
   b.classList.toggle('filled',!!inputForHole(n)?.value?.trim());
   b.setAttribute('aria-current',n===focusHole?'true':'false');
 }}
 const prev=$('ui16ScorePrev');if(prev)prev.disabled=focusHole===1;
 const next=$('ui16ScoreNext');if(next)next.disabled=focusHole===9;
}
function setFocusHole(n){focusHole=Math.max(1,Math.min(9,Number(n)||1));updateScoreView();}
function changeScore(delta){
 const input=inputForHole(focusHole);if(!input)return;
 const current=Number(input.value)||0;
 const next=delta==='par'?scoreInfoFromInput(input,focusHole-1):Math.max(1,Math.min(30,current+(Number(delta)||0)));
 if(!Number.isInteger(next)||next<1||next>30)return;
 input.value=String(next);
 input.dispatchEvent(new Event('input',{bubbles:true}));
 input.dispatchEvent(new Event('change',{bubbles:true}));
 updateScoreView();
}
function setupScorecard(){
 const section=$(isHome?'digitalScorecard':null)||all('main details').find(d=>/digital scorecard/i.test(one('summary',d)?.textContent||''));
 const grid=$(isHome?'scoregrid':'scoreGrid');if(!section||!grid)return;
 const parent=grid.parentElement;
 const controls=document.createElement('div');controls.className='cgm-v16-score-editor';controls.id='ui16ScoreEditor';
 controls.innerHTML=`<div class="cgm-v16-score-caption"><span>ONE-HOLE SCORE ENTRY</span><span id="ui16ScoreProgress">0 / 9 scored</span></div>
 <div class="cgm-v16-score-nav"><button type="button" id="ui16ScorePrev" aria-label="Previous scorecard hole">‹</button><div><strong id="ui16ScoreHole">Hole 1 of 9</strong><span id="ui16ScorePar">Par 4</span></div><button type="button" id="ui16ScoreNext" aria-label="Next scorecard hole">›</button></div>
 <div id="ui16ScoreDots" class="cgm-v16-score-dots" aria-label="Jump to scorecard hole"></div>
 <div class="cgm-v16-score-quick"><button type="button" id="ui16ScoreMinus">− 1</button><button type="button" id="ui16ScoreSetPar">Set par</button><button type="button" id="ui16ScorePlus">+ 1</button></div>
 <p class="cgm-v16-score-tip">Scores save automatically on this device. Score entry does not change the GPS playing hole.</p>`;
 parent.insertBefore(controls,grid);
 const dots=$('ui16ScoreDots');for(let n=1;n<=9;n++){
  const btn=document.createElement('button');btn.type='button';btn.dataset.hole=String(n);btn.textContent=String(n);btn.setAttribute('aria-label','Enter score for hole '+n);
  btn.addEventListener('click',()=>setFocusHole(n));dots.append(btn);
 }
 $('ui16ScorePrev').addEventListener('click',()=>setFocusHole(focusHole-1));
 $('ui16ScoreNext').addEventListener('click',()=>setFocusHole(focusHole+1));
 $('ui16ScoreMinus').addEventListener('click',()=>changeScore(-1));
 $('ui16ScoreSetPar').addEventListener('click',()=>changeScore('par'));
 $('ui16ScorePlus').addEventListener('click',()=>changeScore(1));
 grid.addEventListener('input',()=>{updateScoreView();document.dispatchEvent(new CustomEvent('cgm:scorecard-change'));});
 grid.addEventListener('change',()=>{updateScoreView();document.dispatchEvent(new CustomEvent('cgm:scorecard-change'));});
 new MutationObserver(()=>updateScoreView()).observe(grid,{childList:true});
 let initial=parseHole().num;setFocusHole(initial);
 $('hole')?.addEventListener('change',()=>setFocusHole(parseHole().num));
 document.addEventListener('cgm:holechange',()=>{if(!grid.contains(document.activeElement))setFocusHole(parseHole().num);});
 if(isHome)setupScoreUpload(parent);
}
function setupScoreUpload(parent){
 if(!$('digitalScorecard')||$('ui16Upload'))return;
 const box=document.createElement('div');box.id='ui16Upload';box.className='cgm-v16-upload';
 box.innerHTML=`<div><strong>Club competition</strong><small id="ui16CompetitionName">Join a competition to upload scores</small></div>
 <button type="button" id="ui16UploadBtn">Join competition</button><p id="ui16UploadStatus" role="status">Your scorecard stays on this device until you choose Upload.</p>`;
 const footer=one('.scorefooter',parent);if(footer)footer.insertAdjacentElement('afterend',box);else parent.append(box);
 $('ui16UploadBtn').addEventListener('click',async()=>{
  const api=window.CGMV16Competition;
  if(!api?.isJoined()){
   selectTab('competition',{scroll:true});return;
  }
  const button=$('ui16UploadBtn');button.disabled=true;button.textContent='Uploading…';
  try{await api.upload();}catch(e){setText('ui16UploadStatus','Upload not completed: '+(e?.message||String(e)));}
  finally{button.disabled=false;updateUploadState();}
 });
 document.addEventListener('cgm:competition-state',updateUploadState);
 document.addEventListener('cgm:competition-upload-status',e=>setText('ui16UploadStatus',e.detail?.message||''));
 document.addEventListener('cgm:scorecard-change',updateUploadState);
 updateUploadState();
}
function updateUploadState(){
 const api=window.CGMV16Competition;
 const joined=!!api?.isJoined();
 const title=api?.getCompetitionName?.()||'Club competition';
 const {played}=countScores();
 setText('ui16CompetitionName',joined?title:'Join a Condamine competition to upload scores');
 const btn=$('ui16UploadBtn');if(!btn||btn.textContent==='Uploading…')return;
 btn.textContent=joined?'↑ Upload to competition':'Join a competition';
 btn.disabled=joined&&played===0;
 if(joined&&!played)setText('ui16UploadStatus','Enter at least one hole score above to upload.');
}
function setup(){
 setupHud();setupTabs();setupScorecard();
 const startBtn=$('ui16ScorePlus');
 if(!startBtn)console.warn('V16 scorecard controls not initialised');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
})();
