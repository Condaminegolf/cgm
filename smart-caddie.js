/* Condamine Golf 20. A local, distance-based planner. Only the map adapter can
   place a marker. Planning never writes a score or advances the selected hole. */
window.SmartCaddie=(()=>{
'use strict';
const $=id=>document.getElementById(id);
const txt=(id,t)=>{const e=$(id);if(e&&e.textContent!==String(t))e.textContent=t};
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}};
const save=(k,value)=>{try{localStorage.setItem(k,JSON.stringify(value));window.GolfBackup?.changed(k);return true}catch{return false}};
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
const modeKey='cgm20-style';
const modes=['Conservative','Balanced','Aggressive'];
const modeInfo=[
  'Prefer more room at the edge and a wider buffer around hazards.',
  'Balance the next shot, your preferred approach and room to miss.',
  'Gain distance when the mapped line is clear. Hazard limits still apply.'
];
let mode=modes.includes(read(modeKey))?read(modeKey):'Balanced';
const history20=()=>{const data=read(book,{})._history20;return Array.isArray(data)?data:[]};
function distanceStats(arr){
  if(arr.length<3)return null;
  const sorted=[...arr].sort((a,b)=>a-b),cut=arr.length>=6?1:0;
  const centre=median(sorted);
  return {centre:round(centre),lo:sorted[cut],hi:sorted[sorted.length-1-cut],
    spread:Math.sqrt(arr.reduce((s,n)=>s+(n-centre)**2,0)/arr.length)};
}
const here=home?'Condamine':location.pathname.endsWith('miles.html')?'Miles':'Chinchilla';
// Count only the first confirmed tee shot in a completed nine. Keep the
// signal small and course specific. Never learn from a different profile name.
function holeRecord(hole){
  const history=(home?window.CGMCondamineRound:window.GolfGuest)?.history?.()||[];
  const completed=new Map(history.filter(x=>x.end&&x.name===Golf18.name()&&x.strokes?.length===9&&
    x.strokes.every(Boolean)&&x.id!==Golf18.roundID()).map(x=>[x.id,x.strokes[hole-1]]));
  const tees=new Map();
  for(const x of history20()){
    if(x.course!==here||x.hole!==hole||!x.tee||!completed.has(x.round)||tees.has(x.round))continue;
    tees.set(x.round,x.club);
  }
  const result=new Map();
  for(const [id,club] of tees){
    const list=result.get(club)||[];
    list.push(completed.get(id));result.set(club,list);
  }
  const rank=[];
  for(const [club,scores] of result)if(scores.length>=3){
    rank.push({club,count:scores.length,avg:scores.reduce((x,y)=>x+y,0)/scores.length});
  }
  return rank.sort((a,b)=>a.avg-b.avg||b.count-a.count)[0];
}
let wind=null,windTimer=0,windRequest=0;
const directions=['N','NE','E','SE','S','SW','W','NW'];
function activeWind(){return wind&&Date.now()<wind.until?wind:null}
function air(start,end){
  const w=activeWind();
  if(!w)return {factor:1};
  const north=end[0]-start[0],east=(end[1]-start[1])*Math.cos(start[0]*Math.PI/180);
  const head=w.speed*Math.cos(Math.atan2(east,north)-w.from*Math.PI/180);
  // Modest, capped heuristic. Never write weather adjustments into the bag.
  return {head,factor:1+Math.min(.18,Math.max(-.10,head*(head>0?.006:.0035)))};
}
function setWind(value){
  ++windRequest;clearTimeout(windTimer);wind=value;
  txt('windNow20',value?value.speed+' km/h '+directions[Math.round(value.from/45)%8]:'Off');
  txt('windNote20',value?(value.manual?'Manual wind':'Course forecast')+' · ends '+new Date(value.until).toLocaleTimeString('en-AU',{hour:'numeric',minute:'2-digit'}):'Wind adjustment off.');
  if(value)windTimer=setTimeout(()=>setWind(null),Math.max(0,value.until-Date.now()));
  refresh();
}
async function weather(){
  const tee=source?.read().h?.tee;
  if(!validPoint(tee))return txt('windNote20','Load a course first.');
  const request=++windRequest;
  const cancel=new AbortController(),timeout=setTimeout(()=>cancel.abort(),8000);
  txt('windNote20','Checking the course forecast…');
  try{
    const u=new URL('https://api.open-meteo.com/v1/forecast');
    u.search=new URLSearchParams({latitude:tee[0].toFixed(2),longitude:tee[1].toFixed(2),
      current:'wind_speed_10m,wind_direction_10m',wind_speed_unit:'kmh',timeformat:'unixtime'});
    const res=await fetch(u,{signal:cancel.signal,referrerPolicy:'no-referrer',cache:'no-store'});
    if(!res.ok)throw Error();
    const {current:c}=await res.json();
    if(request!==windRequest)return;
    const speed=c?.wind_speed_10m,from=c?.wind_direction_10m;
    if(!Number.isFinite(speed)||speed<0||speed>150||!Number.isFinite(from)||from<0||from>360||
      !Number.isFinite(c.time)||Math.abs(Date.now()-1000*c.time)>1800000)throw Error();
    setWind({speed:round(speed),from,until:Date.now()+1800000});
  }catch{
    if(request===windRequest){setWind(null);txt('windNote20','Forecast unavailable. Enter wind manually or leave it off.')}
  }finally{clearTimeout(timeout)}
}
function setMode(value){
  mode=modes.includes(value)?value:'Balanced';
  for(const el of document.querySelectorAll('[data-mode20]'))el.setAttribute('aria-pressed',String(el.dataset.mode20===mode));
  txt('modeCopy20',modeInfo[modes.indexOf(mode)]);
}
let dispersionLayer;
function plot(p,d){
  if(dispersionLayer){dispersionLayer.remove();dispersionLayer=null}
  const map=window.CGMMapInstance;
  const range=p.club?.range;
  const end=p.option?.point||(p.marker?d.target:d.h?.green);
  if(!map||!range||!validPoint(end)||!p.club||p.club.fixed||!validPoint(d.position)||p.d<10)return;
  const origin=d.position,dist=distance(origin,end);
  if(dist<5)return;
  const at=x=>mix(origin,end,x/(dist*air(origin,end).factor));
  const low=at(range.lo),high=at(range.hi);
  // A distance band is one-dimensional. Do not invent lateral accuracy.
  dispersionLayer=L.layerGroup().addTo(map);
  const props={interactive:false,lineCap:'round',color:'#ffe07a',opacity:.96};
  L.polyline([low,high],{...props,opacity:.48,weight:15}).addTo(dispersionLayer);
  L.polyline([low,high],{...props,weight:3}).addTo(dispersionLayer);
  for(const pt of [low,high])L.circleMarker(pt,{...props,weight:2,radius:3,fillColor:'#203e30',fillOpacity:1}).addTo(dispersionLayer);
}
function extraPlan(p,d){
  const c=p.club,r=c?.range;
  const w=activeWind(),end=p.option?.point||(p.marker?d.target:d.h?.green);
  const factor=w&&validPoint(d.position)&&validPoint(end)?air(d.position,end):null;
  const weatherLine=factor&&c?w.speed+' km/h from '+directions[Math.round(w.from/45)%8]+
    ' · '+(Math.abs(factor.head)<2?'crosswind':factor.head>0?'headwind':'tailwind')+
    (p.option?' · estimated reach '+metres(p.aim):' · plays like '+metres(p.d*factor.factor)):'';
  const rangeLine=r&&!c.fixed?'Gold band · '+r.lo+'–'+r.hi+' m '+(c.useTotal?'total':'carry')+' in still conditions':'';
  const personal=p.record?'On this hole you averaged '+p.record.avg.toFixed(1)+' strokes with '+p.record.club+' off the tee in '+p.record.count+' completed rounds.':'';
  const line=[weatherLine,rangeLine,personal].filter(Boolean).join('\n');
  txt('evidence20',line);$('evidence20').hidden=!line;
  plot(p,d);
  const hud=$('ui16Club');
  if(hud){
    hud.dataset.plan=p.option?'layup':'';
    hud.dataset.weak=p.weak||p.offCourse?'yes':'no';
    hud.title=p.option?'Track a lay-up with '+p.heading:'Track or review a shot';
  }
}

function clubs(values=base){
  const logs=read(book,{}),events=history20();
  return values.map(([name,start])=>{
    const shots=cleanShots(logs[name]),n=shots.length,fixed=locked.has(name);
    const mid=n?median(shots):start,weight=n<3?0:Math.min(1,n/6);
    const learned=Math.round(start*(1-weight)+mid*weight);
    const m=fixed?start:learned;
    const spread=n?Math.sqrt(shots.reduce((s,x)=>s+(x-mid)**2,0)/n):0;
    const confidence=n<3?'Learning':spread>mid*.15?'Low':n>=6&&spread<=mid*.08?'High':'Medium';
    const totals=events.filter(x=>x.club===name&&valid(x.total)).slice(-9).map(x=>x.total);
    const totalRange=distanceStats(totals);
    return {name,start,shots,n,m,fixed,confidence,mid,learned,spread,range:distanceStats(shots),
      totals,totalRange,total:totalRange?.centre||null};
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
  if(c.useTotal)return 'GPS total · '+c.totals.length+' shots';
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
function chooseLayup(h,start,bag,geo,goal,direct,record){
  const cautious=mode==='Conservative',attack=mode==='Aggressive';
  const fairwayClubs=bag.filter(c=>c.name!=='Driver');
  const longest=Math.max(...fairwayClubs.map(c=>c.m));
  const options=[];
  for(const club of bag){
    if(club.m>direct-25)continue;
    let point=geo.landing(club.m);
    if(activeWind()){
      for(let i=0;i<3;i++)point=geo.landing(club.m/air(start,point||h.green).factor);
    }
    if(!point)continue;
    const left=distance(point,h.green),zone=geo.inspect(point);
    if(left>=direct-12||zone.edge<(cautious?8:4)||zone.cuts||zone.gap<(cautious?25:18)||zone.path<(cautious?14:9))continue;
    const approach=nearest(left*air(point,h.green).factor,fairwayClubs);
    const widthPenalty=Math.max(0,14-zone.edge)*1.3;
    const hazardPenalty=Math.max(0,32-zone.gap)+Math.max(0,17-zone.path);
    const mismatch=Math.min(20,Math.abs(left-approach.m));
    const spreadPenalty=club.n>=3?Math.min(14,club.spread*.65):0;
    // Prefer a useful next shot over maximum length. On very long holes
    // keep advancing rather than claiming the next club will reach the flag.
    const next=left<=longest+5&&left>=Math.min(...fairwayClubs.map(c=>c.m))-5?geometry(h,point).inspect(h.green):null;
    const blocked=next&&(next.cuts||next.path<9||next.gap<18);
    const known=record?.club===club.name?6:0;
    const cost=(attack?left*.82+Math.abs(left-goal)*.18:Math.abs(left-goal))+
      (widthPenalty+hazardPenalty+spreadPenalty)*(cautious?2.1:attack?.65:1)+mismatch*.6+(blocked?32:0)-known;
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
  const available=tee?all:all.filter(c=>c.name!=='Driver');
  const geo=geometry(h,start),zone=geo.inspect(point),flag=distance(start,h.green);
  const weak=gps&&(!Number.isFinite(accuracy)||accuracy>30);
  const offCourse=flag>Math.max(600,distance(h.tee,h.green)+140)||geo.mapped&&geo.lateral>65;
  if(weak||offCourse)return {weak,offCourse,d,flag,marker,tee,
    heading:weak?'Wait for GPS':'Check hole',
    reason:weak?'Your position is too uncertain to choose a club.':'The position is too far from the selected fairway.',
    warning:weak?'Wait for GPS accuracy of 30 m or better. Shot tracking needs 15 m or better.':'Choose the correct hole or use the tee in Map settings.'};
  const play=d*air(start,point).factor;
  const cautious=mode==='Conservative';
  const hazard=zone.gap<(cautious?25:18)||zone.path<(cautious?14:9);
  const record=tee&&data.hole?holeRecord(data.hole):null;
  // Use learned run-out for the finish point on open ground. Never
  // substitute a rolling distance for carry across an obstacle.
  const bag=available.map(c=>!c.fixed&&c.total&&!hazard&&!zone.cuts?
    {...c,m:c.total,range:c.totalRange,spread:c.totalRange.spread,useTotal:true}:c);
  const longest=Math.max(...bag.map(c=>c.m)),shortest=Math.min(...bag.map(c=>c.m));
  const left=marker?distance(point,h.green):null;
  const goal=preference||Math.min(100,nearest(90,bag).m);
  const dogleg=zone.cuts&&geo.lateral<=20;
  const long=play>longest+5;
  const wantPlan=!marker&&(long||dogleg||hazard)&&d>shortest+30;
  const option=wantPlan?chooseLayup(h,start,bag,geo,goal,d,record):null;
  const rank=c=>Math.abs(c.m-play)+(cautious?Math.min(6,(c.range?.spread||0)*.4):0)
      +(mode==='Aggressive'&&c.m<play?2:0)-(record?.club===c.name?2:0);
  const club=option?.club||bag.reduce((a,b)=>rank(b)<rank(a)?b:a);
  let heading=club.name,reason='',type=marker?'Marker':'Flag',warning='';
  if(cautious&&hazard&&zone.gap>=18&&zone.path>=9)warning='A hazard is inside your preferred buffer.';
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
      !geo.mapped?'No fairway outline is available. Tap the map to choose a landing spot.':
      'No clear centre-line lay-up fits your clubs. Check the map and place a marker yourself.';
  }else{
    const diff=round(club.m/air(start,point).factor-d);
    reason=diff===0?'Your usual distance matches this target.':'A full shot finishes about '+metres(Math.abs(diff))+(diff>0?' past':' short of')+' this target.';
    
  }
  const full=heading===club.name;
  return {heading,reason,type,warning,club:full?club:null,option,d,left,flag,marker,tee,
    aim:option?distance(start,option.point):d,goal,weak,offCourse,zone,record};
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
    <p>Three confirmed shots start learning. GPS totals include roll and guide shots on open ground. Known carries train separately. The gold band shows your recent distance spread, excluding the two extremes from six shots onwards.</p>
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
  const extra=node('div');extra.className='options20';
  extra.innerHTML=`
    <section class="style20"><div class="s19-kicker">Playing style</div>
      <div role="group" aria-label="Playing style" class="modes20">
      ${modes.map(v=>'<button type="button" data-mode20="'+v+'">'+v+'</button>').join('')}
      </div><div id="modeCopy20"></div>
    </section>
    <details class="s19-box" id="weather20"><summary>Wind <small id="windNow20">Off</small></summary>
      <p>Estimate headwind and tailwind for this shot. Check conditions where you stand. Wind resets after 30 minutes or when you leave the course.</p>
      <div class="wind20"><label>Speed · km/h<input type="number" min="0" max="150" inputmode="numeric" placeholder="15" id="speed20"></label>
      <label>Blowing from<select id="from20">${directions.map((v,i)=>'<option value="'+i*45+'">'+v+'</option>').join('')}</select></label></div>
      <div class="wind20"><button id="use20" type="button">Apply wind</button><button id="off20" type="button">Turn off</button></div>
      <button type="button" id="forecast20">Use course forecast</button>
      <p class="s19-foot">Forecast uses the approximate course location. Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>.</p>
      <p id="windNote20" role="status"></p></details>`;
  container.querySelector('.s19-track').after(extra);
  const evidence=node('p');evidence.id='evidence20';$('s19Why').after(evidence);
  setMode(mode);
  for(const btn of extra.querySelectorAll('[data-mode20]'))btn.onclick=()=>{
    if(!save(modeKey,btn.dataset.mode20))return Golf18.toast('Unable to save playing style.');
    setMode(btn.dataset.mode20);refresh();
  };
  $('use20').onclick=()=>{
    const speed=$('speed20').valueAsNumber;
    if(!Number.isInteger(speed)||speed<0||speed>150)return txt('windNote20','Enter a whole speed from 0 to 150 km/h.');
    setWind(speed?{speed,from:Number($('from20').value),manual:true,until:Date.now()+1800000}:null);
  };
  $('off20').onclick=()=>setWind(null);
  $('forecast20').onclick=weather;
  document.addEventListener('cgm:round-reset',()=>{setWind(null);refresh()});
  document.addEventListener('visibilitychange',()=>{if(wind&&!activeWind())setWind(null)});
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
  const display=node('details',null,'s19-box');display.id='display20';
  display.innerHTML='<summary>On-course display</summary><label><input id="large20" type="checkbox"> Larger map distances</label><label><input id="wake20" type="checkbox"> Keep screen on during play</label><p id="wakeNote20" role="status"></p>';
  container.append(display);
  setupDisplay();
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
    if(event.key===null||[settingsKey,legacyKey,approachKey,book,modeKey,'cgm20-large'].includes(event.key))syncBag();
  });
  // iOS can restore the previous course from its back/forward cache.
  window.addEventListener('pageshow',event=>{if(event.persisted)syncBag()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncBag()});
  ready=true;
  editorView();learningView();refresh();
}
function syncBag(){
  if(!ready)return;
  setMode(read(modeKey));largeDisplay();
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
function largeDisplay(){
  const enabled=!!read('cgm20-large');
  $('large20').checked=enabled;
  document.documentElement.classList.toggle('large20',enabled);
}
function setupDisplay(){
  largeDisplay();
  $('large20').onchange=()=>{save('cgm20-large',$('large20').checked);largeDisplay()};
  const toggle=$('wake20');
  let lock,asking=false;
  if(!navigator.wakeLock?.request){toggle.disabled=true;txt('wakeNote20','Screen wake lock is unavailable in this browser.');return}
  const wanted=()=>toggle.checked&&!document.hidden&&Golf18.active();
  async function change(){
    if(!wanted()){
      if(lock)await lock.release().catch(()=>{});
      lock=null;
      txt('wakeNote20',toggle.checked?'Active only during an open round.':'');
    }else if(!lock&&!asking){
      asking=true;
      try{
        const next=await navigator.wakeLock.request('screen');
        if(!wanted()){await next.release();return}
        lock=next;
        txt('wakeNote20','Screen awake while playing. This uses more battery.');
        lock.addEventListener('release',()=>{
          if(lock===next){lock=null;txt('wakeNote20',wanted()?'Phone released the screen. Toggle to retry.':'')}
        });
      }catch{txt('wakeNote20','Couldn’t keep the screen awake. Check battery settings.')}
      finally{asking=false}
    }
  }
  toggle.onchange=change;
  document.addEventListener('visibilitychange',change);
  document.addEventListener('cgm:round-state',change);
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
  const box=$('g18Clubs'),all=clubs(),used=all.filter(c=>c.n||c.totals.length);
  for(const [i,c] of all.entries()){
    const label=$('s19Base'+i)?.previousElementSibling;
    if(!label)continue;
    label.querySelector('small')?.remove();
    if(c.n>=3)label.append(node('small','Learned '+metres(c.learned)));
  }
  box.replaceChildren();
  txt('s19Count',used.length?String(used.length):'');
  const reliable=used.map(c=>({c,r:c.totalRange||c.range})).filter(x=>x.r)
    .sort((a,b)=>a.r.spread/a.r.centre-b.r.spread/b.r.centre);
  if(reliable.length>1)box.append(node('p','Most consistent distance · '+reliable[0].c.name));
  for(const c of used){
    const item=node('article'),top=node('div',null,'s19-split');
    top.append(node('strong',c.name),node('strong',metres(c.m)+' carry'));
    const samples=node('div',null,'s19-samples');
    if(c.n)samples.append(node('small','Carry'));
    for(const value of c.shots)samples.append(node('span',String(value)));
    const totals=node('div',null,'s19-samples');
    if(c.totals.length){
      totals.append(node('small','Total'+(c.total?' · '+metres(c.total):'')));
      for(const value of c.totals)totals.append(node('span',String(value)));
    }
    const stats=node('div',null,'s19-split');
    const variation=c.learned-c.start;
    const shift=variation?(variation>0?'+':'−')+metres(Math.abs(variation)):'Same as base';
    const caption=!c.n?c.total?'GPS total learned':(3-c.totals.length)+' more totals':c.n<3?(3-c.n)+' more to learn':c.fixed?'Learned '+metres(c.learned):shift+' vs base';
    stats.append(node('span',caption),button('Undo last',()=>{
      if(!confirm('Remove the last '+c.name+' shot?'))return;
      const logs=read(book,{}),events=history20();
      const idx=events.map(e=>e.club).lastIndexOf(c.name);
      if(idx<0||events[idx].carry!=null)logs[c.name]=cleanShots(logs[c.name]).slice(0,-1);
      if(idx>=0){events.splice(idx,1);logs._history20=events}
      if(!save(book,logs))return Golf18.toast('Could not update saved shots.');
      learningView();refresh();
    }));
    const range=c.totalRange||c.range;
    const quality=range?' · ±'+round(range.spread)+' m typical variation'+(c.totalRange?' (total)':' (carry)'):'';
    item.append(top,node('div',locationText(c)+quality,'s19-confidence'),samples,totals,stats);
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
  txt('s19Hint',Golf18.finished()?'Start a new round to track shots.':club?'Tap when you reach your ball. You can skip a mishit.':'Tap the club on the map to start. Confirm the distance at your ball.');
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
  extraPlan(p,d);
  txt('s19Hole','HOLE '+d.hole+'  /  '+(p.type||'SMART CADDIE').toUpperCase());
  txt('s19Origin',d.gps?(Number.isFinite(d.accuracy)?'Live GPS · ±'+metres(d.accuracy):'GPS pending'):'From the tee');
  txt('s19Club',p.heading||p.empty);
  txt('s19Distance',p.aim!=null?metres(p.aim):'');
  txt('s19Source',p.club?(p.option?metres(p.flag)+' direct to flag':metres(p.club.m)+(p.club.useTotal?' total':' carry'))+' · '+locationText(p.club):'');
  const legs=p.option||p.marker&&p.left!=null;
  $('s19Legs').hidden=!legs;
  if(legs){
    const out=p.aim,left=p.option?.left??p.left;
    $('s19Legs').style.setProperty('--s19-flight',Math.min(98,Math.max(2,100*out/(out+left||1)))+'%');
    txt('s19Out',metres(out)+(p.option?(p.club.useTotal?' total':' to lay-up'):' to marker'));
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
return {syncBag,strategy:()=>mode,atTee:()=>!!plan?.tee,mount,connect,refresh,adjusted,clubs,learningView,trackState,recommended:()=>plan?.club?.name,decide};
})();
