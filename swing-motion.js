// Positions in image pixels. All comparisons are 2-D within the same clip.
// Thresholds below select conspicuous movement for review, not clinical norms.
const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.min(a[2],b[2])];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const median=a=>{const b=a.slice().sort((x,y)=>x-y);return (b[(b.length-1)>>1]+b[b.length>>1])/2};
const range=(n,m)=>Array.from({length:Math.max(0,m-n)},(_,i)=>i+n);
function pose(frame,w,h){
  const p=frame.p;
  if(p?.length!==33)return null;
  const seen=(a,q=.55)=>a[2]>=q&&a[0]>.01*w&&a[0]<.99*w&&a[1]>.01*h&&a[1]<.99*h;
  const head=p[0],s=mid(p[11],p[12]),hip=mid(p[23],p[24]),feet=mid(p[27],p[28]);
  if(!seen(s)||!seen(hip)||!seen(head,.45)||!seen(feet,.32)||!seen(p[27],.32)||!seen(p[28],.32))return null;
  const size=feet[1]-head[1],trunk=dist(hip,s);
  if(size<Math.max(92,h*.32)||trunk<size*.19||trunk>size*.63||s[1]>=hip[1])return null;
  const [u,v]=p.slice(15,17).sort((a,b)=>b[2]-a[2]);
  if(!seen(u,.5))return null;
  const hand=seen(v,.42)&&dist(u,v)<.22*size?mid(u,v):u;
  return {head,s,hip,feet,hand,size,trunk,stance:Math.abs(p[27][0]-p[28][0]),
    width:Math.abs(p[11][0]-p[12][0]),lift:(hip[1]-hand[1])/size};
}
function smoothAt(a,i){
  const pts=a.slice(Math.max(0,i-1),i+2).filter(Boolean);
  if(!a[i]||pts.length<2)return null;
  const out={...a[i]};
  for(const k of ['s','head','feet','hip','hand'])out[k]=[0,1].map(c=>median(pts.map(p=>p[k][c])));
  return out;
}
export function readSwing(frames,w,h){
  const a=frames.map(f=>pose(f,w,h));
  const lift=a.map((x,i)=>x?median(a.slice(Math.max(0,i-1),i+2).filter(Boolean).map(p=>p.lift)):null);
  // Search for a complete low-high-low arc. The second high point is usually the finish.
  const arcs=[];
  let start=null;
  for(let i=0;i<a.length;i++){
    if(!a[i])continue;
    if(lift[i]>.21&&start===null)start=i;
    if(start===null||lift[i]>.06)continue;
    const peak=start;start=null;
    const highs=range(peak,i).filter(j=>a[j]&&lift[j]>.28);
    if(highs.length<2)continue;
    const max=Math.max(...highs.map(j=>lift[j]));
    const crest=highs.filter(j=>lift[j]>=max-.015);
    const top=crest[Math.floor((crest.length-1)/2)];
    let back=peak-1;
    while(back>=0&&(lift[back]===null||lift[back]>.005))back--;
    if(back<2)continue;
    const setup=range(Math.max(0,back-4),back+1).filter(j=>a[j]&&lift[j]<.04);
    if(setup.length<2)continue;
    // Use the last settled window near the low point before takeaway.
    // A single pair of still frames can occur in the middle of a slow swing.
    const before=range(0,back+1).filter(j=>a[j]&&frames[back].t-frames[j].t<1.25);
    const rest=Math.min(...before.map(j=>lift[j]));
    let address=setup[0],settled=false;
    for(const j of before.reverse()){
      if(lift[j]>rest+.034)continue;
      const sample=before.filter(k=>k<=j&&frames[j].t-frames[k].t<=.2);
      if(sample.length<3||frames[j].t-frames[sample.at(-1)].t<.09)continue;
      const still=sample.filter(k=>dist(a[k].hand,a[j].hand)<.045*a[j].size);
      if(still.length>=sample.length*.75){address=sample[Math.floor(sample.length/2)];settled=true;break}
    }
    if(!settled)continue;
    let low=i;
    for(let j=i+1;j<a.length&&frames[j].t-frames[i].t<.85;j++){
      if(!a[j])continue;
      if(lift[j]>lift[low]+.075)break;
      if(lift[j]<lift[low]||(lift[j]===lift[low]&&a[j].lift<a[low].lift))low=j;
    }
    const up=frames[top].t-frames[address].t,down=frames[low].t-frames[top].t;
    if(up<.2||down<.09||down>up*1.8||max-lift[low]<.33||max-lift[address]<.33)continue;
    if(!a.slice(low+1).some(p=>p&&p.lift>lift[low]+.15))continue;
    const span=range(address,low+1),ok=span.filter(j=>a[j]);
    if(ok.length<.68*span.length||ok.length<7||ok.some((j,n)=>n&&frames[j].t-frames[ok[n-1]].t>Math.max(.19,down*.42)))continue;
    arcs.push({idx:[address,top,low],score:max-lift[low]+Math.min(1,ok.length/span.length)});
  }
  const pick=arcs.sort((x,y)=>y.score-x.score)[0];
  const fail=a.filter(Boolean).length<8?'Keep your head, hands and both feet in view. Try brighter light and stand closer.':
    'A full swing wasn’t clear. Hold your setup for a second, swing once and hold the finish.';
  return {a,marks:pick?.idx||[null,null,null],reason:pick?'':fail};
}
export function compareSwing(a,marks,view){
  const empty=reason=>({reason,items:[],guides:null});
  if(marks.some(i=>i==null))return empty('Mark the setup, top and return to compare positions.');
  const [base,top,ret]=marks.map(i=>smoothAt(a,i));
  if(!base||!top||!ret)return empty('Tracking was unclear in a marked frame. Choose a nearby frame with clear tracking.');
  if(base.lift>.13||top.lift<.22||ret.lift>.19||top.lift-Math.max(base.lift,ret.lift)<.24)
    return empty('Check the three frames. Start with hands low, then at the top, then back near the ball.');
  const line=view==='line';
  if(line&&(base.stance>.17*base.size||base.width>.24*base.size))
    return empty('This looks more like a face-on view. Check the camera angle below.');
  if(!line&&(base.stance<.17*base.size||base.width<.13*base.size))
    return empty('Your feet or shoulders overlap. Check the camera angle below.');
  for(const f of [top,ret]){
    if(dist(f.feet,base.feet)>.088*base.size||Math.abs(f.size/base.size-1)>.22)
      return empty('The frame or your stance moved too far for a fair comparison. Keep the phone still and your feet in frame.');
  }
  const guides={line,hip:base.hip,shoulder:base.s,head:base.head};
  const items=[];
  if(line){
    const tilt=p=>Math.atan2(Math.abs(p.s[0]-p.hip[0]),p.hip[1]-p.s[1])*180/Math.PI;
    const change=tilt(base)-tilt(ret);
    if(tilt(base)<10||tilt(base)>65)return empty('Use a straight view from behind your hands. Check the setup frame.');
    const dx=(ret.hip[0]-base.hip[0])*Math.sign(base.s[0]-base.hip[0])/base.trunk;
    items.push({i:2,title:'Forward bend',value:Math.round(tilt(base))+'° → '+Math.round(tilt(ret))+'°',
      flag:change>12,tip:'Your torso appears more upright as the hands return. Try a half swing and compare your chest angle with the dashed setup line.'});
    items.push({i:2,title:'Hip movement',value:Math.round(Math.abs(dx)*100)+'% '+(dx>0?'toward ball':'back'),
      flag:dx>.19,tip:'Your hips appear to move towards the ball. Rehearse turning your lead hip back to leave space for your hands.'});
  }else{
    const sway=(top.hip[0]-base.hip[0])/base.stance;
    const rise=(base.head[1]-ret.head[1])/base.stance;
    // Looking down shifts the nose without necessarily changing body height.
    const shoulderRise=(base.s[1]-ret.s[1])/base.stance;
    items.push({i:1,title:'Hip shift at top',value:Math.round(Math.abs(sway)*100)+'% '+(sway>=0?'right':'left'),
      flag:Math.abs(sway)>.23,tip:'Your hips moved sideways in the backswing. Try turning around your trail hip and compare the shift on your next swing.'});
    items.push({i:2,title:'Head height',value:Math.round(Math.abs(rise)*100)+'% '+(rise>=0?'up':'down'),
      flag:Math.abs(rise)>.21&&Math.sign(rise)*shoulderRise>.09,tip:'Your head appears to move '+(rise>=0?'up':'down')+' as the hands return. Try a slower swing and compare your height against the dashed line.'});
  }
  return {items,guides,reason:'',note:line?'From setup to return. Hip shift is a percentage of torso length.':'Hip shift at the top and head height on return are compared with setup. Percentages use stance width. Directions are on screen.'};
}
