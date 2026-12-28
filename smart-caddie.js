/* Condamine Golf 19.1. A local, distance-based planner. Only the map adapter can
   place a marker. Planning never writes a score or advances the selected hole. */
window.SmartCaddie=(()=>{
'use strict';
const $=id=>document.getElementById(id);
const txt=(id,t)=>{const e=$(id);if(e&&e.textContent!==String(t))e.textContent=t};
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}};
const save=(k,value)=>{try{localStorage.setItem(k,JSON.stringify(value));return true}catch{return false}};
const defaults=[['Driver',195],['3 Wood',180],['5 Wood',165],['Hybrid',155],['5 Iron',145],['6 Iron',135],['7 Iron',125],['8 Iron',115],['9 Iron',105],['Pitching Wedge',95],['Gap Wedge',80],['Sand Wedge',65],['Lob Wedge',50]];
const book='cgm18-distances',approachKey='cgm19-approach';
const home=!/\/(miles|chinchilla)\.html$/.test(location.pathname);
// Condamine is the existing per-device bag. Read it even on a first visit
// to an away course. Never import a guest override into the home bag.
const settingsKey='cgm19-bag-condamine',legacyKey='condamine_gps_my_carry_v13';
const valid=m=>Number.isFinite(m)&&m>=10&&m<=350;
const parseBase=values=>defaults.map(([club,d],i)=>{
  const n=Array.isArray(values)?(values[i]?.[0]===club?values[i][1]:null):values?.[club];
  return [club,valid(n)?Math.round(n):d];
});
let base,locked,preference;
const edits=new Set();
let editingGoal=false;
function readBag(){
  const settings=read(settingsKey,{});
  const values=settings.base??read(legacyKey,{});
  const next=parseBase(values);
  const pins=new Set(Array.isArray(settings.fixed)?settings.fixed:[]);
  return {base:next,locked:pins};
}
function readGoal(){
  const m=Number(read(approachKey,0));
  return Number.isInteger(m)&&m>=30&&m<=180?m:0;
}
({base,locked}=readBag());
preference=readGoal();
let source,ready=false,plan=null,tracked=null,previousHole=null,autoPin=false;
const cleanShots=arr=>Array.isArray(arr)?arr.filter(valid).slice(-9):[];
function median(arr){
  const sorted=arr.slice().sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);
  return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
}
function clubs(values=base){
  const logs=read(book,{});
  return values.map(([name,start])=>{
    const shots=cleanShots(logs[name]),n=shots.length,fixed=locked.has(name);
    const mid=n?median(shots):start,weight=n<3?0:Math.min(1,n/6);
    const learned=Math.round(start*(1-weight)+mid*weight);
    const m=fixed?start:learned;
    const spread=n?Math.sqrt(shots.reduce((s,x)=>s+(x-mid)**2,0)/n):0;
    const confidence=n<3?'Learning':spread>mid*.15?'Low':n>=6&&spread<=mid*.08?'High':'Medium';
    return {name,start,shots,n,m,fixed,confidence,mid,learned,spread};
  });
}
const adjusted=values=>clubs(values).map(c=>[c.name,c.m]);
const metres=m=>Math.round(m)+' m';
const round=m=>Math.round(m);
const validPoint=p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
const distance=(a,b)=>L.latLng(a).distanceTo(L.latLng(b));
const mix=(a,b,t)=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
const nearest=(d,bag)=>bag.reduce((a,b)=>Math.abs(b.m-d)<Math.abs(a.m-d)?b:a);
function locationText(c){
  if(c.fixed)return 'Manual distance';
  if(!c.n)return c.start===Object.fromEntries(defaults)[c.name]?'Starter distance':'Personal distance';
  return c.n<3?'Learning · '+c.n+'/3 shots':c.confidence+' confidence · '+c.n+' shots';
}
// Work in local metres for polygon and segment tests. Carries and distances
// displayed to the player use Leaflet's geodesic distance, as does the HUD.
function geometry(h,start){
  const scale=Math.cos(h.tee[0]*Math.PI/180)*111195;
  const xy=p=>[(p[1]-h.tee[1])*scale,(p[0]-h.tee[0])*111195];
  const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const projection=(p,a,b)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1];
    return Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
  };
  const lineGap=(p,a,b)=>len(p,mix(a,b,projection(p,a,b)));
  const polygon=(h.fairway||[]).filter(validPoint).map(xy);
  const hazards=(h.hazards||[]).filter(validPoint).map(xy);
  const mapped=polygon.length>=3;
  function boundary(p){
    let inside=false,min=Infinity;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const a=polygon[j],b=polygon[i];
      if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
      min=Math.min(min,lineGap(p,a,b));
    }
    return inside?min:-min;
  }
  const origin=xy(start),route=mapped?Golf18.fairwayGuide(h):[];
  // Begin at the closest segment along the centre line. A club's carry is
  // a straight shot to a point on the line, never the distance around a bend.
  let along=0,lateral=Infinity;
  for(let i=1;i<route.length;i++){
    const a=xy(route[i-1]),b=xy(route[i]),t=projection(origin,a,b);
    const d=len(origin,mix(a,b,t));
    if(d<lateral){along=i-1+t;lateral=d}
  }
  function landing(m){
    if(lateral>40||lateral>=m||route.length<3)return null;
    for(let i=Math.floor(along)+1;i<route.length;i++){
      if(distance(start,route[i])<m)continue;
      let lo=route[i-1],hi=route[i];
      for(let n=0;n<14;n++){
        const p=mix(lo,hi,.5);
        if(distance(start,p)<m)lo=p;else hi=p;
      }
      return hi;
    }
    return null;
  }
  function inspect(point){
    const end=xy(point),length=len(origin,end);
    let gap=Infinity,path=Infinity;
    for(const p of hazards){
      gap=Math.min(gap,len(p,end));
      if(len(p,origin)>8)path=Math.min(path,lineGap(p,origin,end));
    }
    // A few metres at the tee or green may be outside the recorded polygon.
    // Reject lines cutting across a dogleg, even when the endpoint is central.
    let cuts=false;
    if(mapped)for(let m=9;m<length-8;m+=3){
      if(boundary(mix(origin,end,m/length)) < -2){cuts=true;break}
    }
    return {gap,path,cuts,edge:mapped?boundary(end):null};
  }
  return {mapped,landing,inspect,lateral};
}
function chooseLayup(h,start,bag,geo,goal,direct){
  const fairwayClubs=bag.filter(c=>c.name!=='Driver');
  const longest=Math.max(...fairwayClubs.map(c=>c.m));
  const options=[];
  for(const club of bag){
    if(club.m>direct-25)continue;
    const point=geo.landing(club.m);
    if(!point)continue;
    const left=distance(point,h.green),zone=geo.inspect(point);
    if(left>=direct-12||zone.edge<4||zone.cuts||zone.gap<18||zone.path<9)continue;
    const approach=nearest(left,fairwayClubs);
    const widthPenalty=Math.max(0,14-zone.edge)*1.3;
    const hazardPenalty=Math.max(0,32-zone.gap)+Math.max(0,17-zone.path);
    const mismatch=Math.min(20,Math.abs(left-approach.m));
    const spreadPenalty=club.n>=3?Math.min(14,club.spread*.65):0;
    // Prefer a useful next shot over maximum length. On very long holes
    // keep advancing rather than claiming the next club will reach the flag.
    const next=left<=longest+5&&left>=Math.min(...fairwayClubs.map(c=>c.m))-5?geometry(h,point).inspect(h.green):null;
    const blocked=next&&(next.cuts||next.path<9||next.gap<18);
    const cost=Math.abs(left-goal)+widthPenalty+hazardPenalty+mismatch*.6+spreadPenalty+(blocked?32:0);
    options.push({club,point,left,zone,cost,short:left<Math.min(...fairwayClubs.map(c=>c.m))-5,approach:!next||blocked?null:approach});
  }
  return options.sort((a,b)=>a.cost-b.cost)[0]||null;
}
function decide(data,marker,all){
  const {h,position:start,target,gps,accuracy}=data;
  if(!h||!validPoint(h.green)||!validPoint(h.tee))return {empty:'Course map pending',reason:'Load the course layout to plan a shot.'};
  if(!validPoint(start))return {empty:'Finding GPS…',reason:'Wait for a position or use the tee in Map settings.'};
  if(marker&&!validPoint(target))return {empty:'Tap the map',reason:'Place your marker on the map or switch back to Flag.'};
  const point=marker?target:h.green,d=distance(start,point);
  const tee=distance(start,h.tee)<22;
  const bag=tee?all:all.filter(c=>c.name!=='Driver');
  const longest=Math.max(...bag.map(c=>c.m)),shortest=Math.min(...bag.map(c=>c.m));
  const geo=geometry(h,start),zone=geo.inspect(point),flag=distance(start,h.green);
  const left=marker?distance(point,h.green):null;
  const goal=preference||Math.min(100,nearest(90,bag).m);
  const weak=gps&&(!Number.isFinite(accuracy)||accuracy>30);
  const offCourse=flag>Math.max(600,distance(h.tee,h.green)+140)||geo.mapped&&geo.lateral>65;
  const uncertain=weak||offCourse;
  const hazard=zone.gap<18||zone.path<9;
  const dogleg=zone.cuts&&geo.lateral<=20;
  const long=d>longest+5;
  const wantPlan=!marker&&(long||dogleg||hazard)&&d>shortest+30;
  const option=wantPlan&&!uncertain?chooseLayup(h,start,bag,geo,goal,d):null;
  const club=option?.club||nearest(d,bag);
  let heading=club.name,reason='',type=marker?'Marker':'Flag',warning='';
  if(weak)warning='Weak GPS. Wait for a better fix before choosing a landing spot.';
  else if(offCourse)warning='Check your selected hole or use the tee in Map settings.';
  else if(zone.gap<18)warning='A mapped hazard point is '+metres(zone.gap)+' from the '+(marker?'marker.':'flag.');
  else if(zone.path<9)warning='The direct line passes close to a mapped hazard point.';
  else if(zone.cuts)warning='The direct line leaves the mapped fairway.';
  else if(marker&&zone.edge!=null&&zone.edge<0)warning='Your marker is outside the mapped fairway.';
  if(option){
    type='Smart lay-up';
    reason=option.short?'This leaves a partial wedge to the flag.':option.approach?'Your '+option.approach.name+' is the closest match for the approach at '+metres(option.approach.m)+'.':
      'Plan another shot from the landing spot before going for the flag.';
  }else if(d<8){
    heading=marker?'Touch shot':'Short game';
    reason=marker?'Very close to your marker.':'Check the lie and distance at the green.';
  }else if(d<shortest-5){
    heading='Partial wedge';
    reason='A full '+club.name+' usually goes '+metres(club.m)+'. Play a shorter shot.';
  }else if(long||(!marker&&wantPlan&&(dogleg||hazard))){
    heading=marker?'Out of range':'Plan in stages';
    reason=marker?'Your longest option here is '+club.name+' at '+metres(longest)+'. Move the marker closer.':
      uncertain?'Choose a fresh position before planning a lay-up.':!geo.mapped?'No fairway outline is available. Tap the map to choose a landing spot.':
      'No clear centre-line lay-up fits your clubs. Check the map and place a marker yourself.';
  }else{
    const diff=round(club.m-d);
    reason=diff===0?'Your usual distance matches this target.':'A full shot finishes about '+metres(Math.abs(diff))+(diff>0?' past':' short of')+' this target.';
    
  }
  const full=heading===club.name;
  return {heading,reason,type,warning,club:full?club:null,option,d,left,flag,marker,tee,
    aim:option?option.club.m:d,goal,weak,offCourse,zone};
}
const node=(tag,label,cls)=>{
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(label!=null)el.textContent=label;
  return el;
};
function button(label,fn){
  const el=node('button',label);el.type='button';el.onclick=fn;return el;
}
function mount(){
  if(ready)return;
  const container=$('c19'),choice=$('targetChoice');
  container.innerHTML=`
  <section class="s19-plan" aria-label="Shot recommendation">
    <div class="s19-head"><div><span class="s19-kicker" id="s19Hole">SMART CADDIE</span>
      <div id="s19Origin"></div></div><div id="s19Aim"></div></div>
    <div class="s19-recommend"><h2 id="s19Club" aria-live="polite"></h2><div id="s19Distance"></div></div>
    <div id="s19Source"></div>
    <div id="s19Legs" hidden>
      <div class="s19-lines" aria-hidden="true"><i></i><i></i></div>
      <div class="s19-split"><span id="s19Out"></span><span id="s19In"></span></div>
    </div>
    <p id="s19Why"></p><p id="s19Warning" hidden></p>
    <div id="s19Actions"><button type="button" id="s19Place">Place lay-up on map</button>
      <button type="button" id="s19View">View map</button><button type="button" id="s19Clear">Clear marker</button></div>
  </section>
  <section class="s19-track">
    <button type="button" id="g18StartShot">Track a shot</button>
    <span id="s19Hint"></span>
  </section>
  <details class="s19-box" id="s19Learn"><summary>My tracked clubs <small id="s19Count"></small></summary>
    <p>Three good full shots start adjusting your distance. From six shots, the caddie uses the median of your last nine. Confidence reflects how many you saved and how closely they agree.</p>
    <div id="g18Clubs"></div><button id="g18Forget" type="button">Forget learned distances</button>
  </details>
  <details class="s19-box" id="s19Approach"><summary>Lay-up preference <small id="s19Goal"></small></summary>
    <p>How far would you like to leave for your approach? The caddie looks for a full shot that gets close to that distance.</p>
    <label for="s19Preferred">Preferred distance to flag (m)</label>
    <div class="s19-edit"><input id="s19Preferred" type="number" inputmode="numeric" min="30" max="180" placeholder="Auto"><button type="button" id="s19SaveGoal">Apply</button><button type="button" id="s19Auto">Auto</button></div>
    <div id="s19Saved" role="status"></div>
  </details>`;
  $('s19Aim').append(choice);
  choice.onchange=refresh;
  const editor=$(home?'v13Advanced':'guestAdvanced');
  editor.innerHTML=`<summary>My club distances</summary><p>Your Condamine bag travels with you. Distances and tracked shots apply to all three courses on this device. Enter metres to lock a club, or tap Auto and save to use its learned distance.</p>
    <div class="s19-editor" id="${home?'v13DistanceInputs':'clubs'}"></div>
    <button type="button" id="${home?'v13Save':'saveClubs'}">Save my distances</button>
    <button type="button" id="${home?'v13Reset':'resetClubs'}">Restore starter distances</button>
    <p id="v13SavedStatus" role="status"></p>`;
  container.append(editor);
  const planner=$('shotPlanner');
  if(planner){
    planner.querySelector('summary').textContent='Map settings';
    container.append(planner);
  }
  const disclaimer='Distances are estimates. Check the lie, wind and roll. Hazard dots mark individual points. They do not show full hazard boundaries or every obstacle.';
  container.append(node('p',disclaimer+(home?' Never play over the Campdraft Arena.':''),'s19-foot'));
  $('s19Place').onclick=place;
  $('s19View').onclick=()=>{
    if(plan?.heading==='Plan in stages'&&!source.read().target)setAim('marker');
    showMap();
  };
  $('s19Clear').onclick=()=>{autoPin=false;setAim('green');source.place(null)};
  $('s19SaveGoal').onclick=()=>applyGoal(Number($('s19Preferred').value),false);
  $('s19Auto').onclick=()=>applyGoal(0,true);
  $(home?'v13Save':'saveClubs').onclick=()=>saveEditor(false);
  $(home?'v13Reset':'resetClubs').onclick=()=>saveEditor(true);
  $('s19Preferred').value=preference||'';
  $('s19Preferred').oninput=()=>{editingGoal=true;txt('s19Saved','')};
  window.addEventListener('storage',event=>{
    if(event.key===null||[settingsKey,legacyKey,approachKey,book].includes(event.key))syncBag();
  });
  // iOS can restore the previous course from its back/forward cache.
  window.addEventListener('pageshow',event=>{if(event.persisted)syncBag()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncBag()});
  ready=true;
  editorView();learningView();refresh();
}
function syncBag(){
  if(!ready)return;
  const latest=readBag();
  const changed=base.some(([club,d],i)=>latest.base[i][1]!==d||locked.has(club)!==latest.locked.has(club));
  if(changed){
    ({base,locked}=latest);
    // Refresh untouched rows in place, preserving any unsaved edits.
    for(const [i,[club,d]] of base.entries()){
      if(edits.has(club))continue;
      const input=$('s19Base'+i);
      input.value=d;
      setLock(input.nextElementSibling,locked.has(club));
    }
    txt('v13SavedStatus',edits.size?'Your bag changed in another tab. Save to apply your edits across all courses.':'Club distances updated across all courses.');
  }
  const goal=readGoal();
  if(preference!==goal){
    preference=goal;
    if(!editingGoal)$('s19Preferred').value=goal||'';
    txt('s19Saved',editingGoal?'Tap Apply to save your preference across all courses.':'Lay-up preference updated across all courses.');
  }
  learningView();refresh();
}
function applyGoal(value,auto){
  if(!auto&&(!Number.isInteger(value)||value<30||value>180)){
    txt('s19Saved','Enter 30 to 180 metres or select Auto.');return;
  }
  if(!save(approachKey,value))return txt('s19Saved','Could not save on this device.');
  editingGoal=false;preference=value;$('s19Preferred').value=value||'';
  refresh();
  txt('s19Saved',plan?.marker?'Saved. Switch to Flag to recalculate.':'Preference saved for all three courses.');
}
function setLock(button,pinned){
  button.dataset.fixed=pinned?'yes':'no';
  button.textContent=pinned?'Auto':'Learning';
  button.disabled=!pinned;
  button.parentElement.classList.toggle('locked',pinned);
}
function editorView(){
  const grid=$(home?'v13DistanceInputs':'clubs');
  grid.replaceChildren();
  for(const [i,[club,d]] of base.entries()){
    const row=node('div'),label=node('label',club),inp=node('input');
    label.htmlFor=inp.id='s19Base'+i;
    inp.type='number';inp.inputMode='numeric';inp.min=10;inp.max=350;inp.value=d;
    inp.dataset.club=home?String(i):club;
    const change=fixed=>{
      edits.add(club);setLock(use,fixed);
      txt('v13SavedStatus','Save to apply your changes across all courses.');
    };
    const use=button('Auto',()=>{inp.value=base[i][1];change(false)});
    use.setAttribute('aria-label','Use automatic distance for '+club);
    inp.oninput=()=>change(true);
    row.append(label,inp,use);grid.append(row);
    setLock(use,locked.has(club));
  }
}
function saveEditor(reset){
  if(reset&&!confirm('Restore starter distances on all three courses? This removes manual locks and keeps your tracked shots.'))return;
  // A second course may have saved a change before its storage event arrived.
  // Merge only the clubs explicitly changed here with the latest saved bag.
  const latest=readBag(),next=[],fixed=[];
  for(const [i,[name,d]] of defaults.entries()){
    const input=$('s19Base'+i),edited=edits.has(name);
    const m=reset?d:edited?Number(input.value):latest.base[i][1];
    if(!Number.isInteger(m)||!valid(m)){
      input.focus();return txt('v13SavedStatus','Enter a whole distance between 10 and 350 m for '+name+'.');
    }
    const pinned=edited?input.nextElementSibling.dataset.fixed==='yes':latest.locked.has(name);
    if(!reset&&pinned)fixed.push(name);
    next.push([name,m]);
  }
  if(!save(settingsKey,{base:next,fixed}))return txt('v13SavedStatus','Could not save. Check space on your device.');
  edits.clear();base=next;locked=new Set(fixed);editorView();learningView();refresh();
  txt('v13SavedStatus',reset?'Starter distances restored across all courses. Your shot history is unchanged.':'Distances saved for all three courses.');
}
function learningView(){
  if(!ready)return;
  const box=$('g18Clubs'),all=clubs(),used=all.filter(c=>c.n);
  for(const [i,c] of all.entries()){
    const label=$('s19Base'+i)?.previousElementSibling;
    if(!label)continue;
    label.querySelector('small')?.remove();
    if(c.n>=3)label.append(node('small','Learned '+metres(c.learned)));
  }
  box.replaceChildren();
  txt('s19Count',used.length?String(used.length):'');
  for(const c of used){
    const item=node('article'),top=node('div',null,'s19-split');
    top.append(node('strong',c.name),node('strong',metres(c.m)));
    const samples=node('div',null,'s19-samples');
    for(const value of c.shots)samples.append(node('span',String(value)));
    const stats=node('div',null,'s19-split');
    const variation=c.learned-c.start;
    const shift=variation?(variation>0?'+':'−')+metres(Math.abs(variation)):'Same as base';
    const caption=c.n<3?(3-c.n)+' more to learn':c.fixed?'Learned '+metres(c.learned):shift+' vs base';
    stats.append(node('span',caption),button('Undo last',()=>{
      if(!confirm('Remove the last '+c.name+' shot?'))return;
      const logs=read(book,{});logs[c.name]=cleanShots(logs[c.name]).slice(0,-1);
      if(!save(book,logs))return Golf18.toast('Could not update saved shots.');
      learningView();refresh();
    }));
    item.append(top,node('div',locationText(c),'s19-confidence'),samples,stats);
    box.append(item);
  }
  if(!used.length)box.append(node('p','Track a good full shot to start your club history.'));
  $('g18Forget').hidden=!used.length;
}
function trackState(club){
  tracked=club;
  if(!ready)return;
  txt('g18StartShot',club?'At ball · '+club:'Track a shot');
  const tab=document.querySelector('[data-tab="caddie"]');
  tab?.classList.toggle('s19-tracking',!!club);
  txt('s19Hint',Golf18.finished()?'Start a new round to track shots.':club?'Tap when you reach your ball. You can skip a mishit.':'Choose your club before hitting. Only good shots count.');
}
function showMap(){
  const d=source?.read(),map=window.CGMMapInstance;
  if(map&&d?.target&&d?.position){
    map.fitBounds(L.latLngBounds([d.position,d.target,d.h.green]),{paddingTopLeft:[38,127],paddingBottomRight:[38,96],maxZoom:19,animate:false});
  }
  window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
}
function setAim(aim){
  const select=$('targetChoice');
  if(select.value!==aim){select.value=aim;select.dispatchEvent(new Event('change',{bubbles:true}))}
}
function place(){
  refresh();
  if(!plan?.option)return;
  const p=plan.option.point;
  source.place(p);
  autoPin=true;
  setAim('marker');showMap();
}
function refresh(){
  if(!ready||!source)return;
  const d=source.read();
  if(autoPin&&(!d.target||d.hole!==previousHole)){
    autoPin=false;setAim('green');
  }
  previousHole=d.hole;
  const marker=$('targetChoice').value==='marker';
  plan=decide(d,marker,clubs());
  const p=plan;
  txt(home?'v13Club':'clubAdvice',p.heading||p.empty);
  txt('v13Distance',p.d!=null?round(p.d):'—');
  txt('s19Hole','HOLE '+d.hole+'  /  '+(p.type||'SMART CADDIE').toUpperCase());
  txt('s19Origin',d.gps?(Number.isFinite(d.accuracy)?'Live GPS · ±'+metres(d.accuracy):'GPS pending'):'From the tee');
  txt('s19Club',p.heading||p.empty);
  txt('s19Distance',p.aim!=null?metres(p.aim):'');
  txt('s19Source',p.club?(p.option?metres(p.flag)+' direct to flag':metres(p.club.m)+' full shot')+' · '+locationText(p.club):'');
  const legs=p.option||p.marker&&p.left!=null;
  $('s19Legs').hidden=!legs;
  if(legs){
    const out=p.aim,left=p.option?.left??p.left;
    $('s19Legs').style.setProperty('--s19-flight',Math.min(98,Math.max(2,100*out/(out+left||1)))+'%');
    txt('s19Out',metres(out)+(p.option?' carry':' to marker'));
    txt('s19In',metres(left)+' to flag');
  }
  txt('s19Why',p.reason);
  txt('s19Warning',p.warning||'');
  $('s19Warning').hidden=!p.warning;
  $('s19Place').hidden=!p.option;
  $('s19View').hidden=!!p.option;
  $('s19Clear').hidden=!d.target||!!p.option;
  txt('s19View',p.marker?'View marker':marker||p.heading==='Plan in stages'&&!d.target?'Choose landing spot':'View map');
  txt('s19Goal',preference?metres(preference):'Auto');
  if(p.option)txt('s19Place',d.target?'Replace marker with lay-up':'Place lay-up on map');
  trackState(tracked);
}
function connect(adapter){source=adapter;refresh()}
window.GolfBag={base:()=>base,refresh:()=>{learningView();refresh()}};
return {mount,connect,refresh,adjusted,clubs,learningView,trackState,recommended:()=>plan?.club?.name,decide};
})();
