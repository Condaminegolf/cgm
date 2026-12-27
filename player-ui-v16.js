/* Condamine Golf GPS v16.2: persistent map HUD and bubble-switched content below.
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
 const selected=isHome?$('v13Marker')?.getAttribute('aria-pressed')==='true':$('targetChoice')?.value==='marker';
 const flag=$('ui161Flag'),marker=$('ui161Marker');
 if(flag)flag.setAttribute('aria-pressed',String(!selected));
 if(marker)marker.setAttribute('aria-pressed',String(!!selected));
 const h=parseHole();setText('ui16Hole','Hole '+h.num);setText('ui16Par',h.par?'Par '+h.par:'Par —');
 if(isHome){
   setText('ui16Green',metres($('toGreen')?.textContent));
   setText('ui16Marker',metres($('toTarget')?.textContent));
   setText('ui16Remain',metres($('toRemain')?.textContent));
   const club=($('v13Club')?.textContent||'').trim();
   const dist=($('v13Distance')?.textContent||'').trim();
   setText('ui16Club',club||'Smart Caddie');
   setText('ui16ClubSub',dist&&dist!=='—'?('To '+(selected?'marker':'flag')+': '+metres(dist)):'Tap the target to see club advice');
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
 const caddie=document.createElement('div');caddie.className='cgm-v16-map-caddie';
 caddie.setAttribute('role','group');caddie.setAttribute('aria-label','Smart Caddie: choose target');
 caddie.innerHTML=`<div class="cgm-v161-caddie-heading"><span>⛳ SMART CADDIE</span><button type="button" id="ui161CaddieDetails" aria-label="Open full Smart Caddie settings">More ›</button></div>
 <div class="cgm-v161-caddie-main"><div class="cgm-v161-club-copy"><strong id="ui16Club">Smart Caddie</strong><small id="ui16ClubSub">Choose your target</small></div>
 <div class="cgm-v161-target" role="group" aria-label="Recommended club target"><button id="ui161Flag" type="button" aria-pressed="true">⚑ Flag</button><button id="ui161Marker" type="button" aria-pressed="false">◎ Marker</button></div></div>`;
 caddie.querySelector('#ui161CaddieDetails').addEventListener('click',()=>selectTab('caddie',{scroll:true,focus:true,historyMode:'push'}));
 function changeAim(which){
  if(isHome){const original=$(which==='green'?'v13Green':'v13Marker');if(original)original.click();}
  else {const select=$('targetChoice');if(select){select.value=which;select.dispatchEvent(new Event('change',{bubbles:true}));}}
  updateHud();
 }
 caddie.querySelector('#ui161Flag').addEventListener('click',()=>changeAim('green'));
 caddie.querySelector('#ui161Marker').addEventListener('click',()=>changeAim('marker'));
 stage.append(hud,caddie);
 if(isHome){['v13Green','v13Marker'].forEach(id=>$(id)?.addEventListener('click',()=>queueMicrotask(updateHud)));}
 else $('targetChoice')?.addEventListener('change',updateHud);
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
function scrollToSelectedContent(){
 // Map remains in the page above the bubble navigation. Scroll only the page
 // to the selected section; do not hide or recreate Leaflet.
 const bar=$('cgmV16Tabs');if(!bar)return;
 const header=one('header.cgm-mobile-header');
 const headerH=header?header.getBoundingClientRect().height:0;
 const y=bar.getBoundingClientRect().top+window.scrollY-headerH-8;
 const doScroll=()=>{try{window.scrollTo({top:Math.max(0,y),behavior:'smooth'});}catch{window.scrollTo(0,Math.max(0,y));}};
 requestAnimationFrame(doScroll);
}
function selectTab(key,{scroll=false,focus=false,historyMode='replace'}={}){
 if(!panelMap.has(key))return;
 activeTab=key;
 // Keep map, map toolbar, HUD, and the navigation bubbles visible at all times.
 for(const [k,panel] of panelMap){
  const selected=k===key;
  panel.hidden=!selected;
  if(selected && panel.tagName==='DETAILS')panel.open=true;
 }
 for(const [k,b] of tabButtons){
  const selected=k===key;
  b.classList.toggle('selected',selected);
  b.setAttribute('aria-selected',String(selected));
  b.tabIndex=selected?0:-1;
 }
 const b=tabButtons.get(key);
 if(b){const bar=$('cgmV16Tabs');if(bar){
  const left=b.offsetLeft-bar.offsetLeft-(bar.clientWidth-b.clientWidth)/2;
  bar.scrollTo({left:Math.max(0,left),behavior:'smooth'});
 }if(focus)b.focus({preventScroll:true});}
 if(historyMode!=='none'){
  const fragment='#view='+encodeURIComponent(key);
  if(location.hash!==fragment){
   try{history[historyMode==='push'?'pushState':'replaceState']({cgmView:key},'',location.pathname+location.search+fragment);}catch{}
  }
 }
 if(scroll)scrollToSelectedContent();
}
window.CGMV16OpenTab=(key)=>selectTab(key,{scroll:true,historyMode:'push'});
function setupTabs(){
 const main=one('main'),stage=one('.cgm-v16-map');if(!main||!stage)return;
 const defs=getTabDefs();if(!defs.length)return;
 const nav=document.createElement('div');nav.className='cgm-v16-tabs';nav.id='cgmV16Tabs';nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Golf app sections');
 const content=document.createElement('section');content.id='cgmV16PanelContent';content.className='cgm-v16-tab-panels';
 const oldNav=one('.cgm-bubble-nav');if(oldNav)oldNav.remove();
 const primaryToolbar=one('.cgm-hole-toolbar',main);
 main.insertBefore(content,main.firstChild);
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
  b.addEventListener('click',()=>selectTab(def.key,{scroll:true,focus:true,historyMode:'push'}));
  b.addEventListener('keydown',e=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   e.preventDefault();const keys=[...tabButtons.keys()];let index=keys.indexOf(def.key);
   if(e.key==='Home')index=0;else if(e.key==='End')index=keys.length-1;
   else index=(index+(e.key==='ArrowRight'?1:-1)+keys.length)%keys.length;
   selectTab(keys[index],{scroll:true,focus:true,historyMode:'push'});
  });
  nav.appendChild(b);tabButtons.set(def.key,b);
 }
 // Keep the hole selection controls above the map, independent of content tabs.
 if(primaryToolbar)stage.parentNode.insertBefore(primaryToolbar,stage);
 // Keep guest setup warnings visible before the map rather than losing them
 // amongst the tab panels (which only show one section at a time).
 const setupNotice=$('setupStatus');
 if(setupNotice)stage.parentNode.insertBefore(setupNotice,stage);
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
 const hash=/^#view=([a-z]+)$/.exec(location.hash);
 const initial=hash&&panelMap.has(hash[1])?hash[1]:(panelMap.has('caddie')?'caddie':defs[0].key);
 selectTab(initial,{historyMode:'replace'});
 window.addEventListener('popstate',()=>{
  const requested=/^#view=([a-z]+)$/.exec(location.hash);
  selectTab(requested&&panelMap.has(requested[1])?requested[1]:(panelMap.has('caddie')?'caddie':defs[0].key),{scroll:true,historyMode:'none'});
 });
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
   selectTab('competition',{scroll:true,historyMode:'push'});return;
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
function updateHeaderHeight(){
 const header=one('header.cgm-mobile-header');
 if(!header)return;
 document.documentElement.style.setProperty('--cgm-v161-header-height',Math.ceil(header.getBoundingClientRect().height)+'px');
}
function setup(){
 updateHeaderHeight();
 window.addEventListener('resize',updateHeaderHeight);
 if(typeof ResizeObserver!=='undefined'){
  const header=one('header.cgm-mobile-header');
  if(header)new ResizeObserver(updateHeaderHeight).observe(header);
 }
 setupHud();setupTabs();setupScorecard();
 const startBtn=$('ui16ScorePlus');
 if(!startBtn)console.warn('V16 scorecard controls not initialised');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
})();
