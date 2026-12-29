/* Condamine Golf GPS v18.4: persistent map HUD and bubble-switched content below.
   Condamine uses the single open event. Away courses remain local. */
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
 const marker=$('targetChoice').value==='marker';
 const toggle=$('ui181Target');
 const current=marker?'Marker':'Flag',next=marker?'Flag':'Marker';
 toggle.dataset.aim=marker?'marker':'green';
 setText('ui181Aim',current);
 const h=parseHole();setText('ui16Hole','Hole '+h.num);setText('ui16Par',h.par?'Par '+h.par:'Par —');
 const green=metres($(isHome?'toGreen':'greenDistance')?.textContent);
 const target=metres($(isHome?'toTarget':'markerDistance')?.textContent);
 setText('ui16Green',green);
 setText('ui16Marker',target);
 const placed=target!=='—'||metres($(isHome?'toRemain':'remainingDistance')?.textContent)!=='—';
 one('.cgm-v16-map-hud').classList.toggle('single184',!placed);
 $('centre184').hidden=!window.GolfGPS?.on();
 setText('ui16Remain',metres($(isHome?'toRemain':'remainingDistance')?.textContent));
 const advice=($(isHome?'v13Club':'clubAdvice')?.textContent||'').trim();
 // Keep the club visible. All details, including lay-up guidance, live in Caddie.
 let club=isHome?advice.replace(/^Lay up · /,''):advice.split(' · ')[0];
 if(marker&&target==='—')club='Tap map';
 else if((marker?target:green)==='—')club='—';
 const shot=window.Golf18?.shotLabel?.();
 setText('ui16Club',shot||club||'—');
 $('ui16Club').toggleAttribute('data-tracking',!!shot);
 $('ui16Club').setAttribute('aria-label',shot?shot+' · Review shot':'Track a shot · '+(club||'Choose club'));
 toggle.setAttribute('aria-label',current+' · '+club+'. Switch to '+next.toLowerCase());
 toggle.title='Switch to '+next.toLowerCase();
}
function watchText(id){const el=$(id);if(!el)return;
 new MutationObserver(updateHud).observe(el,{childList:true,subtree:true,characterData:true});}
function setupHud(){
 const map=$('map');if(!map||one('.cgm-v16-map'))return;
 const stage=document.createElement('div');stage.className='cgm-v16-map';
 map.parentNode.insertBefore(stage,map);stage.append(map);
 const hud=document.createElement('div');hud.className='cgm-v16-map-hud';
 hud.innerHTML=`<div class="cgm-v16-hud-header"><div class="holeLine184"><span id="ui16Hole">Hole 1</span><span id="ui16Par">Par 4</span></div><div class="info184"><span id="running184"></span><span id="check184" hidden></span></div></div>
   <div class="cgm-v16-map-stats">
    <div><small>TO GREEN</small><strong id="ui16Green">—</strong></div>
    <div><small>TO MARKER</small><strong id="ui16Marker">—</strong></div>
    <div><small>THEN TO FLAG</small><strong id="ui16Remain">—</strong></div>
   </div>`;
 const caddie=document.createElement('div');caddie.className='cgm-v16-map-caddie';
 caddie.innerHTML=`<button type="button" id="ui16Club" aria-label="Track or review a shot" title="Track a shot"></button>
  <button type="button" id="ui181Target" data-aim="green">
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path class="aim-flag" d="M5 21V3l14 4.5L5 12M2 21h7"/>
      <g class="aim-marker"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3"/></g>
    </svg>
    <span id="ui181Aim">Flag</span>
    <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M3 6h14l-3-3M17 14H3l3 3"/></svg>
  </button>`;
 const centre=document.createElement('button');
 centre.type='button';centre.id='centre184';centre.hidden=true;
 centre.setAttribute('aria-label','Centre map on my GPS position');centre.innerHTML=glyph('locate');
 centre.onclick=()=>{
   const fix=window.GolfGPS?.read(),map=window.CGMMapInstance;
   if(!fix||!map)return Golf18.toast('Waiting for a fresh GPS position.');
   map.setView(fix.point,Math.max(map.getZoom(),18),{animate:false});
 };
 stage.append(hud,caddie,centre);
 $('ui16Club').onclick=()=>Golf18.track();
 document.addEventListener('cgm:shot',updateHud);
 document.addEventListener('cgm:gps-state',updateHud);
 if(!isHome)new MutationObserver(updateHud).observe($('gps'),{childList:true,characterData:true,subtree:true});
 const choice=$('targetChoice');
 $('ui181Target').addEventListener('click',()=>{
   choice.value=choice.value==='marker'?'green':'marker';
   choice.dispatchEvent(new Event('change',{bubbles:true}));
 });
 choice.addEventListener('change',updateHud);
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
function createHomePanel(){
 let section=$('cgmV163Home');if(section)return section;
 section=document.createElement('section');section.id='cgmV163Home';section.className='cgm-v163-home';
 section.innerHTML=`<div class="cgm-v163-home-head"><span class="cgm-v163-home-kicker">READY FOR THE NEXT NINE?</span><h2>Home · Condamine Golf</h2><p>Start a fresh round, then follow your scorecard and hole progression as you play.</p></div>
 <div class="cgm-v163-home-progress"><span>Current round</span><strong id="ui163HomeProgress">0 of 9 holes scored</strong><small id="ui163HomeSharing">Private sharing is off</small></div>
 <div class="cgm-v163-home-actions"><button class="cgm-v163-action-primary" id="ui163StartRound" type="button">⛳ Start round</button>
 <button class="cgm-v163-action-outline" id="ui163StartShare" type="button">↗ Start new round and share</button></div>
 <section class="club-check" data-event-card aria-label="Current competition">
 <span class="event-kicker">CONDAMINE · COMPETITION</span>
 <strong>Club competition</strong>
 <span data-check role="status">Checking availability…</span>
 <button type="button" data-enable hidden>Use competition GPS</button>
 <small data-gps-note hidden>The club checks tee and green locations online and saves confirmed holes and times.</small>
</section>
 <p class="cgm-v163-home-hint">A new nine saves any current scores in Past Rounds. Sharing creates a private, expiring link.</p>
 <p class="cgm-v163-home-status" id="ui163HomeStatus" role="status" aria-live="polite">Scores are saved on this phone as you play.</p>`;
 return section;
}
const nested=new Map();
const shapes={
 home:'M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z',
 caddie:'M6 21V3l13 4-13 5M3 21h6',
 scorecard:'M6 4h12a2 2 0 0 1 2 2v14H4V6a2 2 0 0 1 2-2ZM8 2v4m8-4v4M8 11h8m-8 5h4',
 competition:'M6 3h12v5c0 5-2 8-6 8s-6-3-6-8zM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 4v5m-5 0h10',
 more:'M4 6h16M4 12h16M4 18h16',
 locate:'M12 2v4m0 12v4M2 12h4m12 0h4M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0'
};
function glyph(key){
 return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+shapes[key]+'"/></svg>';
}
function getTabDefs(){
 const guest=isHome?[]:discoverGuestTabs();
 const find=key=>guest.find(t=>t.key===key)?.el;
 const caddie=isHome?$('v13Advice'):find('caddie');
 const planner=isHome?$('shotPlanner'):find('planner');
 const score=isHome?$('digitalScorecard'):find('scorecard');
 const more=document.createElement('section');more.id='more184';
 more.innerHTML='<h2>More</h2>';
 if(planner&&caddie){
   planner.id='shotPlanner';planner.classList.add('sub184');
   const controls=isHome?one('.v13-inner',caddie):caddie;
   controls.insertBefore(planner,one('details',controls));
   nested.set('planner',{parent:'caddie',el:planner});
 }
 const pages=isHome?[
   ['share','Share my round & finish time',$('roundProgressPanel')],
   ['progress','Smart hole progression',$('smartHolePanel')],
   ['club','Club notices & calendar',$('clubHub')],
   ['statistics','Competition statistics',$('playerStats')],
   ['rules','Club rules & hole pars',$('clubRules')]
 ]:[['course','Course information',find('course')]];
 for(const [key,title,el] of pages){
   if(!el)continue;
   el.classList.add('sub184');
   one('summary',el).textContent=title;
   more.append(el);nested.set(key,{parent:'more',el});
 }
 let home;
 if(isHome)home=createHomePanel();
 else{
   home=document.createElement('section');home.className='cgm-v163-home';home.id='away184';
   home.innerHTML='<span class="cgm-v163-home-kicker">SOCIAL ROUND</span><h2 id="awayTitle"></h2><p id="ui163HomeProgress"></p><button type="button" id="awayStart" class="primary"></button><p class="note">Your Condamine Smart Caddie learns here too. Your private scorecard stays separate from Condamine competitions.</p>';
   home.querySelector('#awayStart').after($('clearScores'));
   const notice=$('setupStatus');if($('awayNotice20'))home.querySelector('#awayStart').before($('awayNotice20'));
   if(notice)more.prepend(notice);
 }
 return [
   {key:'home',label:'Home',el:home},
   {key:'caddie',label:'Caddie',el:caddie},
   {key:'scorecard',label:'Scores',el:score},
   {key:'competition',label:'Competition',el:isHome?$('liveComp'):null},
   {key:'more',label:'More',el:more}
 ].filter(t=>t.el);
}
function scrollToSelectedContent(){
 // Map remains in the page above the bubble navigation. Scroll only the page
 // to the selected section; do not hide or recreate Leaflet.
 const bar=$('cgmV16Tabs');if(!bar)return;
 const header=one('header.cgm-mobile-header');
 const headerH=header?header.getBoundingClientRect().height:0;
 const y=one('.cgm-v16-map').getBoundingClientRect().bottom+window.scrollY-headerH;
 const doScroll=()=>{try{window.scrollTo({top:Math.max(0,y),behavior:'smooth'});}catch{window.scrollTo(0,Math.max(0,y));}};
 requestAnimationFrame(doScroll);
}
function selectTab(key,{scroll=false,focus=false,historyMode='replace'}={}){
 const requested=key,sub=nested.get(key);
 if(sub)key=sub.parent;
 if(!panelMap.has(key))return;
 if(sub){
   for(const item of nested.values())if(item.parent===key)item.el.open=item===sub;
 }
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
  const fragment='#view='+encodeURIComponent(requested);
  if(location.hash!==fragment){
   try{history[historyMode==='push'?'pushState':'replaceState']({cgmView:key},'',location.pathname+location.search+fragment);}catch{}
  }
 }
 if(scroll){
   if(sub)requestAnimationFrame(()=>sub.el.scrollIntoView({block:'start',behavior:'smooth'}));
   else scrollToSelectedContent();
 }
}
window.CGMV16OpenTab=(key)=>selectTab(key,{scroll:true,historyMode:'push'});
function setupTabs(){
 const main=one('main'),stage=one('.cgm-v16-map');if(!main||!stage)return;
 const defs=getTabDefs();if(!defs.length)return;
 const nav=document.createElement('div');nav.className='cgm-v16-tabs';nav.dataset.count=defs.length;nav.id='cgmV16Tabs';nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Golf app sections');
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
  const icon=document.createElement('span');icon.className='cgm-v16-tab-icon';icon.innerHTML=glyph(def.key);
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
 const setupNotice=isHome?$('setupStatus'):null;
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
 const initial=hash&&(panelMap.has(hash[1])||nested.has(hash[1]))?hash[1]:(panelMap.has('home')?'home':panelMap.has('caddie')?'caddie':defs[0].key);
 selectTab(initial,{historyMode:'replace',scroll:!!hash&&initial!=='home'});
 window.addEventListener('popstate',()=>{
  const requested=/^#view=([a-z]+)$/.exec(location.hash);
  selectTab(requested&&(panelMap.has(requested[1])||nested.has(requested[1]))?requested[1]:(panelMap.has('home')?'home':panelMap.has('caddie')?'caddie':defs[0].key),{scroll:true,historyMode:'none'});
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
 setText('ui16ScoreProgress',played+' / 9 scored · '+total+' strokes');setText('ui163HomeProgress',played+' of 9 holes scored');
 let sum=0,known=true;
 for(let i=0;i<9;i++){
   const input=inputForHole(i+1),v=Number(input?.value);
   if(!Number.isInteger(v)||v<1||v>30)continue;
   const value=scoreInfoFromInput(input,i);
   if(!value)known=false;else sum+=v-value;
 }
 const vs=known?(sum===0?'Even':(sum>0?'+':'')+sum):total+' shots';
 setText('running184',played?vs+' · '+played+'/9':'');
 $('running184').hidden=!played;
 const blank=!h?.value;
 const quick=(id,word,num)=>{
   const el=$(id);
   setText(id,word);
   el.setAttribute('aria-label',blank&&par?word+' · '+num+' strokes':word);
 };
 quick('ui16ScoreMinus',blank&&par?'−1 · '+(par-1):'− 1',par-1);
 quick('ui16ScorePlus',blank&&par?'+1 · '+(par+1):'+ 1',par+1);
 quick('ui16ScoreSetPar',par?'Par · '+par:'Par',par);
 const here=parseHole().num;
 $('return184').hidden=here===focusHole||Golf18.finished();
 setText('return184','Back to Hole '+here);
 const dots=$('ui16ScoreDots');if(dots){for(const b of dots.querySelectorAll('button')){
   const n=Number(b.dataset.hole);b.classList.toggle('current',n===focusHole);
   const raw=inputForHole(n)?.value?.trim()||'';const value=Number(raw);const completed=raw!==''&&Number.isInteger(value)&&value>=1&&value<=30;b.classList.toggle('filled',completed);b.setAttribute('aria-label','Hole '+n+(completed?' completed, score '+value:' not scored'));
   b.setAttribute('aria-current',n===focusHole?'true':'false');
 }}
 const prev=$('ui16ScorePrev');if(prev)prev.disabled=focusHole===1;
 const next=$('ui16ScoreNext');if(next)next.disabled=focusHole===9;
}
function setFocusHole(n){focusHole=Math.max(1,Math.min(9,Number(n)||1));updateScoreView();}
function changeScore(delta){
 const input=inputForHole(focusHole);if(!input||input.readOnly)return;
 const par=scoreInfoFromInput(input,focusHole-1);
 if(!input.value&&!par){Golf18.toast('Enter strokes directly until the course par is available.');return}
 const current=Number(input.value)||par;
 const next=delta==='par'?par:Math.max(1,Math.min(30,current+(Number(delta)||0)));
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
 controls.innerHTML=`<div class="cgm-v16-score-caption"><span>SCORECARD</span><span id="ui16ScoreProgress">0 / 9 scored</span></div>
 <div class="cgm-v16-score-nav"><button type="button" id="ui16ScorePrev" aria-label="Previous scorecard hole">‹</button><div><strong id="ui16ScoreHole">Hole 1 of 9</strong><span id="ui16ScorePar">Par 4</span></div><button type="button" id="ui16ScoreNext" aria-label="Next scorecard hole">›</button></div>
 <div id="ui16ScoreDots" class="cgm-v16-score-dots" aria-label="Jump to scorecard hole"></div>
 <div class="cgm-v16-score-quick"><button type="button" id="ui16ScoreMinus">− 1</button><button type="button" id="ui16ScoreSetPar">Set par</button><button type="button" id="ui16ScorePlus">+ 1</button></div>
 <p id="ui163AutoSaved" class="cgm-v16-score-tip" role="status">Autosave on</p>
 <button id="return184" type="button" hidden></button>`;
 parent.insertBefore(controls,grid);
 // Keep the real input next to the quick score controls. No second scorecard.
 one('.cgm-v16-score-quick',controls).before(grid);
 $('return184').onclick=()=>setFocusHole(parseHole().num);
 const dots=$('ui16ScoreDots');for(let n=1;n<=9;n++){
  const btn=document.createElement('button');btn.type='button';btn.dataset.hole=String(n);btn.textContent=String(n);btn.setAttribute('aria-label','Enter score for hole '+n);
  btn.addEventListener('click',()=>setFocusHole(n));dots.append(btn);
 }
 $('ui16ScorePrev').addEventListener('click',()=>setFocusHole(focusHole-1));
 $('ui16ScoreNext').addEventListener('click',()=>setFocusHole(focusHole+1));
 $('ui16ScoreMinus').addEventListener('click',()=>changeScore(-1));
 $('ui16ScoreSetPar').addEventListener('click',()=>changeScore('par'));
 $('ui16ScorePlus').addEventListener('click',()=>changeScore(1));
 grid.addEventListener('input',()=>{Golf18.begin();updateScoreView();document.dispatchEvent(new CustomEvent('cgm:scorecard-change'));});
 grid.addEventListener('change',()=>{updateScoreView();document.dispatchEvent(new CustomEvent('cgm:scorecard-change'));});
 grid.addEventListener('input',e=>{if(!e.target.validity.valid)setText('ui163AutoSaved','Enter 1–30 whole strokes.');});
 document.addEventListener('cgm:storage-error',()=>setText('ui163AutoSaved','Not saved. Export your scores before closing.'));
 document.addEventListener('cgm:scorecard-saved',()=>{setText('ui163AutoSaved','✓ Saved on phone');updateScoreView();});
 document.addEventListener('cgm:round-reset',()=>{setFocusHole(1);updateScoreView();});
 new MutationObserver(()=>updateScoreView()).observe(grid,{childList:true});
 let initial=parseHole().num;setFocusHole(initial);
 $('hole')?.addEventListener('change',()=>setFocusHole(parseHole().num));
 document.addEventListener('cgm:holechange',()=>{if(!grid.contains(document.activeElement))setFocusHole(parseHole().num);else updateScoreView();});
 if(isHome)setupScoreUpload(parent);
 document.addEventListener('cgm:round-state',updateScoreView);
}
function setupScoreUpload(parent){
 if(!$('digitalScorecard')||$('ui163RoundActions'))return;
 const box=document.createElement('div');box.id='ui163RoundActions';box.className='cgm-v163-save-actions';
 let lastName='';try{lastName=localStorage.getItem('cgm-v163-last-name')||JSON.parse(localStorage.getItem('cggps_v9_comp')||'null')?.name||'';}catch(_){}
 box.innerHTML=`<div class="cgm-v163-save-buttons">
 <button type="button" id="g18Finish">Finish round</button>
 <button type="button" id="ui163SaveUpload" disabled hidden aria-describedby="ui17UploadHint">Finish &amp; upload</button>
 <button type="button" id="viewBoard22" hidden>Leaderboard</button></div>
 <small id="ui17UploadHint" role="status"></small><p id="ui163SaveStatus" role="status" hidden></p>`;
 const controls=$('ui16ScoreEditor');
 controls?.insertAdjacentHTML('beforebegin',`<section id="scoreCompetition" class="club-check" data-event-card aria-label="Current competition">

 <strong>Club competition</strong>
 <span data-check role="status">Checking availability…</span>
 <button type="button" data-enable hidden>Use competition GPS</button>
 <small data-gps-note hidden>The club checks tee and green locations online and saves confirmed holes and times.</small>
</section>
`);
 controls?.insertAdjacentHTML('beforeend','<details class="name184"><summary>Playing as <span id="who184"></span></summary><label class="cgm-v163-name">Player name <input type="text" id="ui163PlayerName" maxlength="50" placeholder="Your name" autocomplete="name"></label></details>');
 const line=document.createElement('div');line.id='saveLine22';
 controls.append(line);line.append($('ui163AutoSaved'),one('.name184',controls));
 const footer=one('.scorefooter',parent);
 if(footer)parent.insertBefore(box,footer);else parent.append(box);
 $('ui163PlayerName').value=lastName;
 const showName=()=>setText('who184',$('ui163PlayerName').value.trim()||'Guest · enter name');
 $('ui163PlayerName').addEventListener('input',showName);
 document.addEventListener('cgm:round-state',showName);
 showName();
 if($('newRound'))$('newRound').hidden=true;

 $('ui163SaveUpload').onclick=()=>Golf18.finish(true);
 $('viewBoard22').onclick=()=>window.CGMV16OpenTab('competition');
 window.CGMV16Competition?.render();
}
function updateHomeProgress(){
 const {played,total}=countScores();
 setText('ui163HomeProgress',played+' of 9 holes scored · '+total+' strokes');
 setText('ui163HomeSharing',window.CGMShareRound?.isActive?.()?'Private progress sharing is active':'Private sharing is off');
}
function setupHomeActions(){
 const start=$('ui163StartRound'),startShare=$('ui163StartShare');if(!start||!startShare)return;
 let busy=false;
 const announce=text=>setText('ui163HomeStatus',text);
 const startNew=async(share)=>{
  if(busy)return;
  const {played}=countScores();
  const queued=window.CGMV16Competition?.hasPending();
  if(queued&&!confirm('Start another nine? The queued card will still upload when you reconnect. Your current scores will also stay in Past Rounds.'))return;
  if(!queued && !Golf18.finished() && (played||Golf18.active()) && !confirm('Start a new nine? Any current scores will be saved in Past Rounds.'))return;
  busy=true;start.disabled=startShare.disabled=true;
  try{
   const shareApi=window.CGMShareRound;
   if(shareApi?.isActive?.()){
    announce('Stopping the previous private link before starting a new nine…');
    const stopped=shareApi.endLink(false);
    if(!stopped){announce('Your previous link is still active. Reconnect and stop it in Share before starting a new nine.');return;}
   }
   const roundApi=window.CGMCondamineRound;
   if(!roundApi?.reset)throw new Error('Round controls are still loading. Refresh and try again.');
   if(!Golf18.beforeNew()){announce('Could not save the current nine. Your scores have been kept.');return;}
   roundApi.reset();setFocusHole(1);updateHomeProgress();
   if(!share){announce('✓ Fresh nine started. Scores and hole progression are reset.');selectTab('scorecard',{scroll:true,historyMode:'push'});return;}
   announce('Round started. Creating your private link…');
   if(!shareApi?.start){announce('Round started, but link sharing is unavailable. Open Share to retry.');selectTab('share',{scroll:true,historyMode:'push'});return;}
   const ready=await shareApi.start();updateHomeProgress();
   if(!ready){announce('Round started; the private link could not be created. Check your connection and retry from Share.');selectTab('share',{scroll:true,historyMode:'push'});return;}
   announce('✓ Fresh round started and your private link is ready. Select Share by text to send it.');
   selectTab('scorecard',{scroll:true,historyMode:'push'});
   // Open the native share sheet where the browser permits it. On iOS the
   // user may need to tap Share by text again after this asynchronous network step.
   try{await shareApi.share();}catch(_){/* Share panel remains visible with link and button. */}
  }catch(e){announce('Could not start a new round: '+(e?.message||String(e)));}
  finally{busy=false;start.disabled=startShare.disabled=false;updateHomeProgress();}
 };
 start.addEventListener('click',()=>startNew(false));
 startShare.addEventListener('click',()=>startNew(true));
 document.addEventListener('cgm:scorecard-change',updateHomeProgress);
 document.addEventListener('cgm:scorecard-saved',updateHomeProgress);
 document.addEventListener('cgm:sharing-change',updateHomeProgress);
 document.addEventListener('cgm:round-reset',updateHomeProgress);
 updateHomeProgress();
}
function setupHeader(){
 const head=one('header.cgm-mobile-header'),drawer=one('.cgm-course-drawer');
 const meta=one('.cgm-header-meta',head);
 const theme=isHome?one('.theme-control',meta):$('theme');
 const appearance=document.createElement('div');
 appearance.className='appearance184';
 appearance.innerHTML='<h3>Appearance</h3>';appearance.append(theme);
 one('.cgm-course-links',drawer).after(appearance);
 $('courseMenu').setAttribute('aria-label','Courses, Swing Check and appearance');
 const swing=document.createElement('button');
 swing.id='swingOpen';swing.type='button';swing.setAttribute('aria-haspopup','dialog');
 swing.innerHTML=`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h4l2-3h6l2 3h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/></svg>
   <span><b>Swing Check</b><small>Record or review a video</small></span><span aria-hidden="true">›</span>`;
 appearance.before(swing);
 swing.onclick=async()=>{
   swing.disabled=true;
   const label=one('small',swing);
   label.textContent='Opening…';
   try {
     const tool=await import('./swing-check.js');
     if(drawer.hidden)return;
     one('.cgm-drawer-close',drawer).click();
     tool.openCheck();
   }catch(e){
     label.textContent='Reconnect and tap to retry';
     return;
   }finally{swing.disabled=false}
   label.textContent='Record or review a video';
 };
 const quick=document.createElement('button');
 quick.type='button';quick.id='quick184';
 $('courseMenu').before(quick);
 const brand=one('.cgm-nav-brand > div',head);
 if(!isHome){
   const status=$('guestQuality');
   if(status){status.textContent=status.textContent||'Social round';meta.replaceChildren(status)}
 }
 brand.append(meta);
 const map=$('map');
 const goMap=()=>window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 let below=false;
 const action=()=>{
   if(below){goMap();return}
   startOrResume();
 };
 function startOrResume(){
   if(Golf18.finished()){Golf18.summaryCurrent();return}
   if(!isHome&&!inputForHole(1))return;
   if(!Golf18.active()&&isHome){$('ui163StartRound').click();return}
   if(!isHome&&!Golf18.active())Golf18.begin();
   const here=parseHole().num;
   if(!inputForHole(here)?.value)setFocusHole(here);
   window.CGMV16OpenTab('scorecard');
 }
 quick.onclick=action;
 if(!isHome)$('awayStart').onclick=startOrResume;
 function refresh(){
   below=map.getBoundingClientRect().bottom<=head.offsetHeight+125;
   const done=Golf18.finished(),live=Golf18.active(),loading=!isHome&&!inputForHole(1);
   const label=loading?'Course pending':done?'Summary':live?'Resume':'Start round';
   setText('quick184',below?'↑ Map':label);
   quick.disabled=!below&&loading;
   quick.dataset.mode=below?'map':live||done?'active':'start';
   if(!isHome){
     setText('awayStart',done?'View summary':live?'Resume round':label);
     setText('awayTitle',done?'Round finished':live?'Round in progress':'Ready to play?');
     $('awayStart').disabled=loading;
     $('clearScores').hidden=loading||(!done&&!live);
     if(loading&&$('setupStatus'))$('awayTitle').textContent=$('setupStatus').textContent;
   }
   if(done||!live)clearPrompt();
 }
 window.addEventListener('scroll',refresh,{passive:true});
 window.addEventListener('resize',refresh);
 document.addEventListener('cgm:round-state',refresh);
 if(!isHome){
   const changes=new MutationObserver(refresh);
   changes.observe($('scoreGrid'),{childList:true});
   changes.observe($('setupStatus'),{childList:true});
 }
 refresh();
}
let pendingScore=null;
function clearPrompt(){
 pendingScore=null;
 if($('scorePrompt184'))$('scorePrompt184').hidden=true;
}
function setupPrompt(){
 const prompt=document.createElement('div');
 prompt.id='scorePrompt184';prompt.hidden=true;
 prompt.innerHTML='<span id="promptText184" role="status"></span><button id="quickPar20" type="button">Par</button><button id="enter184" type="button">Score</button><button id="later184" type="button">Later</button>';
 one('header.cgm-mobile-header').append(prompt);
 $('later184').onclick=clearPrompt;
 $('quickPar20').onclick=()=>{
   if(!pendingScore||Golf18.finished())return;
   const n=pendingScore,field=inputForHole(n),par=scoreInfoFromInput(field,n-1);
   if(!par||!field||field.readOnly||field.value)return;
   field.value=String(par);field.dispatchEvent(new Event('input',{bubbles:true}));
   field.dispatchEvent(new Event('change',{bubbles:true}));
   Golf18.toast('Hole '+n+' · Par '+par+'. Edit in Scores.');
 };
 document.addEventListener('cgm:round-state',()=>{if(Golf18.finished())clearPrompt()});
 $('enter184').onclick=()=>{
   const n=pendingScore;clearPrompt();
   if(!n||Golf18.finished())return;
   setFocusHole(n);window.CGMV16OpenTab('scorecard');
 };
 document.addEventListener('cgm:advanced',({detail:{from,to}})=>{
   if(Golf18.finished()||inputForHole(from)?.value)return;
   pendingScore=from;
   const par=scoreInfoFromInput(inputForHole(from),from-1);
   $('quickPar20').hidden=!par;setText('quickPar20','Par '+par);
   setText('promptText184','Hole '+from+' score?');
   $('enter184').setAttribute('aria-label','Enter score for Hole '+from);
   prompt.hidden=false;
 });
 document.addEventListener('cgm:round-reset',clearPrompt);
 document.addEventListener('cgm:scorecard-saved',()=>{
   if(pendingScore&&inputForHole(pendingScore)?.value)clearPrompt();
 });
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
 setupHud();setupTabs();setupScorecard();if(isHome)setupHomeActions();window.Golf18.init();setupPrompt();setupHeader();updateHeaderHeight();
 // Budget for actual controls, including a guest-course notice or a wrapped GPS status.
 const stage=one('.cgm-v16-map'),nav=$('cgmV16Tabs');
 const fit=()=>{
   const controls=Math.ceil(stage.getBoundingClientRect().top+window.scrollY+nav.offsetHeight);
   stage.style.setProperty('--map-controls',controls+'px');
 };
 fit();
 if(typeof ResizeObserver!=='undefined'){
   const chrome=new ResizeObserver(fit);
   [one('header.cgm-mobile-header'),one('.cgm-hole-toolbar'),$('setupStatus'),$('guestQuality'),nav].filter(Boolean).forEach(el=>chrome.observe(el));
   new ResizeObserver(()=>window.CGMMapInstance?.invalidateSize({animate:false,pan:true})).observe($('map'));
 }else window.addEventListener('resize',fit);
 const startBtn=$('ui16ScorePlus');
 if(!startBtn)console.warn('V16 scorecard controls not initialised');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
})();
