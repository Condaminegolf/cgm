import {readSwing,compareSwing} from './swing-motion.js';

// The only network resources here are static application assets on this site.
// No files, video handles, coordinates or pose data enter app storage.
const asset=file=>new URL(file,import.meta.url).href;
const names=['Setup','Top','Return'];
const cameraIcon='<svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none" aria-hidden="true"><rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4"/></svg>';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const titleOf=view=>view==='line'?'Down the line':'Face-on';
const hint=view=>view==='line'?'Set the phone behind your hands, looking along the target line.':'Face the phone. Centre it opposite your hands, square to your stance.';
const choice=(group,options,value)=>'<div class="choices" role="group" aria-label="'+group+'">'+options.map(([key,label])=>
  '<button type="button" data-value="'+key+'" aria-pressed="'+(key===value)+'">'+label+'</button>').join('')+'</div>';
const angles=view=>choice('Camera angle',[['face','Face-on'],['line','Down the line']],view);
const explain='These 2D estimates highlight movement to review. The camera angle and motion blur can affect them. The return frame shows the hands near the ball. Clubface, contact and ball flight aren’t measured.';
function guide(line){
  const data=line?[[147,44],[137,58],[137,58],[139,83],[139,83],[140,107],[140,107],[113,92],[113,92],[130,123],[130,123],[122,154],[122,154]]:
    [[140,39],[118,57],[162,57],[123,84],[157,84],[137,106],[143,106],[125,97],[155,97],[121,124],[159,124],[115,154],[165,154]];
  const paths=[[1,2,4,6],[1,3,5],[1,7,9,11],[2,8,10,12],[7,8]];
  const x=line?122:140;
  return `<svg role="img" aria-label="Frame your whole body with room to swing" viewBox="0 0 280 180">
  <defs><pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="#c6f5cb" stroke-opacity=".085"/></pattern></defs>
  <rect width="280" height="180" fill="url(#grid)"/>
  <path d="M12 34V12h22m212 0h22v22M12 146v22h22m212 0h22v-22" fill="none" stroke="#95b7a0" stroke-width="2"/>
  <path d="M40 158H240M${x} 23V158" fill="none" stroke="#deecd8" stroke-dasharray="3 4" opacity=".58"/>
  <path d="M${line?'208 155Q26 150 105 35':'150 156Q22 127 68 36'}" fill="none" stroke="#fc8658" stroke-width="2" stroke-linecap="round" stroke-dasharray="1 6"/>
  <g stroke-linecap="round" stroke-linejoin="round" fill="none">
   <path d="M140 106L${line?200:146} 152h7" stroke="#fff9e9" stroke-width="3"/>
   <path d="M${line?'125 60L113 92':'139 66L140 90'}" stroke="#577963" stroke-width="30"/>
   <circle cx="${data[0][0]}" cy="${data[0][1]}" r="11" fill="#ff946a"/>
   <path d="M${data[0]}l11 1" stroke="#ff946a" stroke-width="4"/>
   ${paths.map(row=>'<polyline points="'+row.map(k=>data[k].join(',')).join(' ')+'" stroke="#a8e5a4" stroke-width="4"/>').join('')}
   ${data.slice(1).map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3.6" stroke="#18402d" stroke-width="1.2" fill="#fffbec"/>').join('')}
  </g><circle cx="${line?212:157}" cy="154" r="4" fill="white"/>
  </svg>`;
}

// Browsers can remember a failed module import for the life of this page.
// Keep the clip available and use a fresh module URL on an explicit retry.
let engineAttempt=0,vision;
async function engineFiles(){
  if(!vision){
    const url=asset('swing-vision.js')+(engineAttempt?'?retry='+engineAttempt:'');
    vision=import(url).catch(error=>{vision=null;engineAttempt++;throw error});
  }
  const {FilesetResolver,PoseLandmarker}=await vision;
  const wasm=await FilesetResolver.forVisionTasks(asset('.').slice(0,-1));
  return {PoseLandmarker,wasm,urls:[asset('swing-vision.js'),asset('swing-pose.task'),wasm.wasmLoaderPath,wasm.wasmBinaryPath]};
}
async function cached(urls){
  if(!('caches' in window)||!navigator.serviceWorker?.controller)return false;
  const cache=await caches.open('condamine-golf-v22-1');
  return (await Promise.all(urls.map(u=>cache.match(u)))).every(Boolean);
}
const timeout=(p,ms)=>new Promise((ok,fail)=>{
  const timer=setTimeout(()=>fail(Error('timeout')),ms);
  p.then(v=>{clearTimeout(timer);ok(v)},e=>{clearTimeout(timer);fail(e)});
});
function waitFor(video,event,go,ms=5000){
  return new Promise((ok,fail)=>{
    const done=e=>{
      clearTimeout(timer);video.removeEventListener(event,done);video.removeEventListener('error',done);
      if(e?.type===event)ok();else fail(Error('video'));
    };
    const timer=setTimeout(done,ms);
    video.addEventListener(event,done);video.addEventListener('error',done);
    try{go()}catch{done()}
  });
}
function surface(w,h){
  const c=document.createElement('canvas'),factor=Math.min(1,960/Math.max(w,h));
  c.width=Math.round(w*factor);c.height=Math.round(h*factor);
  return c;
}
const jpeg=c=>new Promise(r=>c.toBlob(r,'image/jpeg',.86));
function asImage(blob){
  return new Promise((resolve,reject)=>{
    const img=new Image(),src=URL.createObjectURL(blob);
    img.onload=()=>{URL.revokeObjectURL(src);resolve(img)};
    img.onerror=()=>{URL.revokeObjectURL(src);reject(Error('frame'))};
    img.src=src;
  });
}

export function openCheck(){
  if(document.getElementById('swingShell'))return;
  const dlg=document.createElement('dialog');dlg.id='swingShell';dlg.setAttribute('aria-label','Swing Check');
  const host=document.createElement('div');host.style.height='100%';host.classList.toggle('sun',document.documentElement.dataset.theme==='light');dlg.append(host);
  const root=host.attachShadow({mode:'open'}),$=sel=>root.querySelector(sel);
  root.innerHTML=`<link rel="stylesheet" href="${asset('swing-check.css')}">
    <div class="screen"><div class="bar"><div><small>CONDAMINE GOLF</small><h1>Swing Check</h1></div>
    <button id="exit" aria-label="Close Swing Check">×</button></div><main></main></div>`;
  document.body.append(dlg);
  let run=0,view='face',facing='environment',delay=7,stream,video,fileURL,timer,raf,playing=false;
  let sound=true,audio;
  let frames=[],w,h,analysis,trackingFailure='',index=0,drawId=0,lines=true,rate=.25;
  const stage=$('main');
  const alive=id=>run===id&&dlg.open;
  function page(html){
    stage.innerHTML=html;$('.screen').scrollTop=0;
  }
  function choose(el,fn){
    el.querySelectorAll('button[data-value]').forEach(b=>b.onclick=()=>{
      el.querySelectorAll('button[data-value]').forEach(s=>s.setAttribute('aria-pressed',String(s===b)));
      fn(b.dataset.value);
    });
  }
  // One short timer cue for a golfer using the rear camera. No microphone.
  function beep(){
    if(!sound||!audio||audio.state!=='running')return;
    try{
      const tone=audio.createOscillator(),level=audio.createGain(),t=audio.currentTime;
      tone.frequency.value=880;
      level.gain.setValueAtTime(0,t);level.gain.linearRampToValueAtTime(.22,t+.01);
      level.gain.setValueAtTime(.22,t+.23);level.gain.linearRampToValueAtTime(0,t+.26);
      tone.connect(level);level.connect(audio.destination);tone.start(t);tone.stop(t+.28);
    }catch{}
  }
  function release(){
    if(audio){audio.close().catch(()=>{});audio=null}
    if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}
    if(video){video.pause();video.srcObject=null;video.removeAttribute('src');video.load();video=null}
    if(fileURL){URL.revokeObjectURL(fileURL);fileURL=null}
  }
  function reset(){
    ++run;++drawId;clearTimeout(timer);cancelAnimationFrame(raf);playing=false;
    release();frames=[];analysis=null;trackingFailure='';index=0;
  }
  const onHide=()=>{
    if(!document.hidden)return;
    if(playing)pause();
    if(stream||$('#waiting')||$('#live'))setup('Recording stopped when you left Swing Check. Please try again.');
  };
  function leave(){
    if(!dlg.isConnected)return;
    reset();document.removeEventListener('visibilitychange',onHide);
    window.removeEventListener('pagehide',leave);
    if(dlg.open)dlg.close();dlg.remove();document.getElementById('courseMenu')?.focus({preventScroll:true});
  }
  dlg.oncancel=e=>{e.preventDefault();leave()};dlg.onclose=leave;
  $('#exit').onclick=leave;
  document.addEventListener('visibilitychange',onHide);
  window.addEventListener('pagehide',leave);
  function bindFile(sel){
    const input=$(sel);
    input.onchange=()=>{const f=input.files?.[0];if(f)loadClip(f)};
  }
  function setup(error='',useNative=false){
    reset();
    const id=run;
    page(`${error?'<div id="error" class="message" role="alert"></div>':''}
    <div class="angle">${angles(view)}</div>
    <div class="guide">${guide(view==='line')}</div>
    <section class="prep"><h2>${view==='line'?'Check your posture':'Check hip shift & head height'}</h2>
    <p id="aim">${hint(view)}</p>
    <p>Prop the phone at hand height. Keep your whole body in view. Hold your setup for a second, then make one full swing.</p></section>
    <button class="hot" id="camera">${cameraIcon} Open camera</button>
    <button id="pick">Choose a video</button>
    <input id="file" type="file" accept="video/*,.mov,.mp4,.webm" hidden>
    <input id="capture" type="file" accept="video/*" capture="environment" hidden>
    <p class="fine">Choose a clip up to 15 seconds. Analysis stays on this device. Closing Swing Check clears the replay.</p>
    <details><summary>Offline tracking &amp; limits</summary><p>${explain}</p>
    <p>The first analysis downloads a tracker. Prepare it here before playing with limited reception.</p>
    <button id="prep">Prepare tracker · 15 MB</button><p id="prepStatus" role="status"></p></details>`);
    if(error)$('#error').textContent=error;
    choose($('.angle'),v=>{
      view=v;$('.guide').innerHTML=guide(view==='line');$('#aim').textContent=hint(view);
      $('h2').textContent=view==='line'?'Check your posture':'Check hip shift & head height';
    });
    bindFile('#file');bindFile('#capture');
    $('#pick').onclick=()=>$('#file').click();
    const native=()=>$('#capture').click();
    $('#camera').onclick=useNative||!navigator.mediaDevices?.getUserMedia?native:openCamera;
    if(useNative)$('#camera').innerHTML=cameraIcon+' Use phone camera';
    $('#prep').onclick=async()=>{
      const button=$('#prep'),status=$('#prepStatus');button.disabled=true;
      try{
        status.textContent='Preparing the tracker…';
        const {urls}=await engineFiles();
        if(!await cached(urls)){
          await Promise.all(urls.map(async url=>{
            const res=await fetch(url);if(!res.ok)throw Error();await res.arrayBuffer();
          }));
        }
        if(!alive(id))return;
        if(!await cached(urls))throw Error();
        status.textContent='Tracker ready for offline use on this device.';button.hidden=true;
      }catch{status.textContent='Couldn’t confirm offline storage. Reopen the app online and try again.'}
      finally{button.disabled=false}
    };
  }
  async function openCamera(){
    reset();const id=run;
    page('<div id="waiting" class="message" role="status">Waiting for camera access…</div><button id="back">Back</button>');
    $('#back').onclick=()=>setup();
    try{
      const source=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}},audio:false});
      if(!alive(id)||document.hidden){source.getTracks().forEach(t=>t.stop());return}
      stream=source;
      source.getVideoTracks()[0].onended=()=>{if(alive(id)&&stream===source)setup('The camera stopped. Check permission or choose a video.')};
      page(`<div class="finder"><video muted autoplay playsinline id="live"></video><div id="count" hidden></div>
      <div id="pill">${titleOf(view)}</div></div>
      <p id="cue" role="status">Take your stance during the countdown. Swing once when the red border appears. Recording lasts 7 seconds.</p>
      <div id="options"><div class="delayRow"><b>Start delay</b><label><input type="checkbox" id="sound" ${sound?'checked':''}> Start beep</label></div>${choice('Start delay',[[3,'3 sec'],[7,'7 sec'],[10,'10 sec']],delay)}</div>
      <button id="record" class="hot" disabled>Start timer</button>
      <div class="row"><button id="back">Back</button><button id="flip">Flip camera</button></div>`);
      $('#back').onclick=()=>setup();
      $('#flip').onclick=()=>{facing=facing==='user'?'environment':'user';openCamera()};
      choose($('#options'),v=>{delay=Number(v)});
      $('#sound').onchange=e=>{sound=e.target.checked};
      video=$('#live');video.muted=true;video.playsInline=true;video.srcObject=source;
      await timeout(video.play(),6500);
      if(!alive(id))return;
      if(!video.videoWidth)throw Error();
      const button=$('#record');button.disabled=false;
      button.onclick=()=>{
        if(sound){
          try{
            audio=new (window.AudioContext||window.webkitAudioContext)();
            audio.resume().catch(()=>{});
          }catch{}
        }
        $('#options').hidden=true;$('#flip').hidden=true;
        button.textContent='Cancel timer';button.onclick=()=>setup();
        const until=performance.now()+delay*1000;
        const step=()=>{
          if(!alive(id))return;
          const left=Math.ceil((until-performance.now())/1000);
          if(left<=0){record(id);return}
          $('#count').hidden=false;$('#count').textContent=left;
          timer=setTimeout(step,120);
        };
        step();
      };
    }catch(e){
      if(alive(id))setup(e.name==='NotAllowedError'?'Camera access was declined. Allow it in your browser settings, use the phone camera or choose a video.':'Live preview is unavailable. Use the phone camera or choose a video.',true);
    }
  }
  // Capture muted, timestamped frames directly. No audio permission, upload or recorder codec required.
  function record(id){
    const c=surface(video.videoWidth,video.videoHeight),ctx=c.getContext('2d',{alpha:false});
    w=c.width;h=c.height;
    const start=performance.now(),samples=[],active=video;
    let last=-1,previous=-1,pending=0,ended=false;
    beep();$('#count').hidden=true;$('.finder').classList.add('rec');
    $('#cue').textContent='Recording · Swing once and hold your finish.';
    const stop=$('#record');
    stop.textContent='Stop & review';
    const done=async()=>{
      if(ended||!alive(id))return;
      ended=true;cancelAnimationFrame(raf);stop.disabled=true;
      release();
      const all=await Promise.all(samples);
      if(!alive(id))return;
      frames=all.filter(f=>f?.blob);
      if(frames.length<10||frames.at(-1).t<.7){setup('Too few frames. Record one full swing or choose a video.');return}
      track();
    };
    stop.onclick=done;
    const capture=now=>{
      if(ended||!alive(id))return;
      const t=Math.max(0,(now-start)/1000);
      if(t>=7){done();return}
      $('#pill').textContent='● REC  '+Math.ceil(7-t)+'s';
      if(active.readyState>=2&&t-last>=.028&&pending<3&&previous!==active.currentTime){
        if(Math.abs(active.videoWidth/active.videoHeight-w/h)>.08){setup('The phone rotated. Keep it in one orientation and try again.');return}
        previous=active.currentTime;last=t;
        ctx.drawImage(active,0,0,w,h);pending++;
        samples.push(jpeg(c).then(blob=>({t,blob})).catch(()=>null).finally(()=>pending--));
      }
      raf=requestAnimationFrame(capture);
    };
    raf=requestAnimationFrame(capture);
  }
  function progress(title,detail){
    page(`<section class="work"><div class="scanIcon">${cameraIcon}</div><h2 role="status">${title}</h2>
      <progress aria-label="Progress" max="1"></progress><p id="percent">${detail}</p>
      <button id="cancel">Cancel</button></section>`);
    $('#cancel').onclick=()=>setup();
  }
  function pct(n){$('progress').value=n;$('#percent').textContent=Math.round(n*100)+'%'}
  async function loadClip(file){
    reset();const id=run;
    progress('Reading your swing','Opening video on this device…');
    video=document.createElement('video');video.playsInline=true;video.muted=true;video.preload='auto';
    video.className='decoder';stage.append(video);
    try{
      fileURL=URL.createObjectURL(file);
      await waitFor(video,'loadedmetadata',()=>{video.src=fileURL;video.load()},10000);
      if(!alive(id))return;
      const d=video.duration;
      if(!Number.isFinite(d)||d>15.05||d<.7){
        setup('Choose a clip between 1 and 15 seconds. Trim it to one swing in Photos first.');return;
      }
      const c=surface(video.videoWidth,video.videoHeight),ctx=c.getContext('2d',{alpha:false});
      w=c.width;h=c.height;
      const n=Math.min(240,Math.ceil(30*d));
      for(let i=0;i<n;i++){
        const t=(i+.25)*d/n;
        await waitFor(video,'seeked',()=>{video.currentTime=t});
        if(!alive(id))return;
        if(!video.videoWidth||Math.abs(video.currentTime-t)>.11)throw Error('seek');
        ctx.drawImage(video,0,0,w,h);
        const blob=await jpeg(c);
        if(!alive(id))return;
        if(!blob)throw Error('decode');
        frames.push({t,blob});pct((i+1)/n);
      }
      release();track();
    }catch{if(alive(id))setup('Couldn’t read that clip. Try a short MP4 or record a swing here.')}
  }
  async function track(){
    const id=++run;
    trackingFailure='';analysis=null;
    progress('Preparing tracking','First use downloads about 15 MB. Your clip stays here.');
    let model;
    try{
      const {wasm,PoseLandmarker}=await timeout(engineFiles(),25000);
      if(!alive(id))return;
      const job=PoseLandmarker.createFromOptions(wasm,{
        baseOptions:{modelAssetPath:asset('swing-pose.task'),delegate:'CPU'},
        runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.55,
        minPosePresenceConfidence:.55,minTrackingConfidence:.5,outputSegmentationMasks:false
      });
      try{model=await timeout(job,55000)}catch(e){job.then(m=>m.close(),()=>{});throw e}
      if(!alive(id))return;
      $('h2').textContent='Tracking your swing';
      const c=surface(w,h),ctx=c.getContext('2d',{alpha:false});
      for(let i=0;i<frames.length;i++){
        const f=frames[i],img=await asImage(f.blob);
        if(!alive(id))return;
        ctx.drawImage(img,0,0,w,h);
        const result=model.detectForVideo(c,Math.round(f.t*1000));
        f.p=result.landmarks[0]?.map(k=>[k.x*w,k.y*h,k.visibility])||[];
        pct((i+1)/frames.length);
        if(i%5===0)await sleep(0);
        if(!alive(id))return;
      }
      analysis=readSwing(frames,w,h);
    }catch{
      if(!alive(id))return;
      trackingFailure=navigator.onLine?'Tracking couldn’t start. Check your connection and browser, then try again.':'The tracker needs an initial download. Reconnect and tap Retry tracking.';
      for(const f of frames)delete f.p;
      analysis={a:[],marks:[null,null,null],reason:trackingFailure};
    }finally{model?.close()}
    if(alive(id))review();
  }
  let report,fromSetup=false;
  function drawOverlay(ctx,frame){
    if(!lines||!frame.p?.length)return;
    const p=frame.p,sz=Math.max(1,Math.max(w,h)/380);
    ctx.lineWidth=sz*1.75;ctx.lineCap='round';ctx.lineJoin='round';
    const segment=(a,b)=>{ctx.beginPath();ctx.moveTo(...a.slice(0,2));ctx.lineTo(...b.slice(0,2));ctx.stroke()};
    const g=report?.guides;
    if(g){
      ctx.strokeStyle='#ff7845';ctx.setLineDash([5*sz,4*sz]);
      const [x,y]=g.hip;
      segment([x,y-h*.24],[x,y+h*.23]);
      if(g.line)segment(g.hip,g.shoulder);
      else segment([x-w*.24,g.head[1]],[x+w*.24,g.head[1]]);
      ctx.setLineDash([]);
    }
    const bones=[[11,12],[11,13],[12,14],[13,15],[14,16],[11,23],[12,24],[23,24],[23,25],[24,26],[25,27],[26,28]];
    ctx.strokeStyle='#9affbb';ctx.shadowColor='#002a15';ctx.shadowBlur=sz*2;
    for(const [i,j] of bones)if(p[i][2]>.48&&p[j][2]>.48)segment(p[i],p[j]);
    for(const i of [0,11,12,13,14,15,16,23,24,25,26,27,28]){
      if(p[i][2]<.48)continue;
      ctx.fillStyle=i===15||i===16?'#ffd080':'#fff';
      ctx.beginPath();ctx.arc(p[i][0],p[i][1],2.8*sz,0,2*Math.PI);ctx.fill();
    }
    if(g&&analysis.a[index]){
      const q=analysis.a[index];
      ctx.strokeStyle='#ffcf5a';ctx.lineWidth=sz*2.5;
      segment(q.hip,g.line?q.s:[g.hip[0],q.hip[1]]);
    }
  }
  async function paint(n){
    index=Math.min(frames.length-1,Math.max(0,n));
    const frame=frames[index],ticket=++drawId;
    const range=$('#timeline');range.value=index;
    const where=analysis.marks.indexOf(index);
    $('#label').textContent=(where>=0?names[where]+' · ':'')+frame.t.toFixed(2)+'s';
    range.setAttribute('aria-valuetext',$('#label').textContent);
    $('#jumps').querySelectorAll('button').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===where)));
    try{
      const img=await asImage(frame.blob);
      if(ticket!==drawId)return;
      const ctx=$('#replay').getContext('2d');
      ctx.drawImage(img,0,0,w,h);
      ctx.save();drawOverlay(ctx,frame);ctx.restore();
    }catch{if(ticket===drawId)$('#label').textContent='Frame unavailable'}
  }
  function pause(){
    playing=false;cancelAnimationFrame(raf);
    if($('#play')){$('#play').textContent=fromSetup?'Replay':'Play';$('#play').title=fromSetup?'Replay from setup':'Play from this frame'}
  }
  function jump(i){fromSetup=false;pause();paint(i)}
  function togglePlay(){
    if(playing){pause();return}
    if(fromSetup&&analysis.marks[0]!=null){
      let first=analysis.marks[0];
      const t=frames[first].t;
      while(first>0&&frames[first].t>t-.18)first--;
      paint(first);
    }else if(index===frames.length-1)paint(0);
    fromSetup=false;
    playing=true;$('#play').textContent='Pause';$('#play').title='Pause';
    const start=performance.now(),base=frames[index].t,id=run;
    const tick=now=>{
      if(!playing||!alive(id))return;
      const t=base+(now-start)*rate/1000;
      let i=index;
      while(i<frames.length-1&&frames[i+1].t<=t)i++;
      if(i!==index)paint(i);
      if(i===frames.length-1)pause();else raf=requestAnimationFrame(tick);
    };
    raf=requestAnimationFrame(tick);
  }
  function feedback(){
    const marks=analysis.marks;
    const all=marks.every(n=>n!==null);
    report=compareSwing(analysis.a,marks,view);
    const body=$('#feedback');
    const focus=report.items.find(x=>x.flag);
    const note=trackingFailure||(!all?analysis.reason:'')||report.reason;
    $('#jumps').innerHTML=names.map((name,i)=>'<button '+(marks[i]===null?'disabled':'')+'>'+name+'</button>').join('');
    $('#jumps').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>jump(marks[i]));
    $('#lines').hidden=!!trackingFailure;
    $('#jumps').hidden=!!trackingFailure;
    $('#adjust').hidden=!!trackingFailure;
    if(note){
      body.innerHTML='<div class="message"><h3>'+(trackingFailure?'Replay only':'Check the clip')+'</h3><p>'+note+'</p>'+
        (trackingFailure?'<button id="retry">Retry tracking</button>':'<p>Scrub to each position and use Adjust checkpoints below.</p>')+'</div>';
      if($('#retry'))$('#retry').onclick=()=>{pause();++drawId;track()};
      return;
    }
    body.innerHTML=`<div class="insight${focus?' flag':''}"><small>${focus?'TRY THIS':'MOVEMENT CHECK'}</small>
      <h3>${focus?focus.title:'No large change flagged'}</h3>
      <p>${focus?focus.tip:'Neither check showed a clear issue. Check the selected frames, especially if your hands were blurred.'}</p></div>
      <div class="metrics">${report.items.map(item=>'<button data-jump="'+item.i+'"><span>'+item.title+'</span><b>'+item.value+'</b></button>').join('')}</div>
      <p class="fine">${report.note} Orange dashes mark setup. Yellow shows the current position.</p>`;
    body.querySelectorAll('[data-jump]').forEach(b=>b.onclick=()=>{jump(marks[b.dataset.jump]);$('.screen').scrollTop=0});
  }
  function review(){
    const marks=analysis.marks;
    page(`<div class="viewer"><canvas id="replay" width="${w}" height="${h}" aria-label="Swing replay"></canvas>
        <span id="label"></span><button id="lines" aria-pressed="${lines}">Lines ${lines?'on':'off'}</button></div>
      <input type="range" id="timeline" min="0" max="${frames.length-1}" step="1" aria-label="Scrub swing">
      <div class="transport"><button id="prev" aria-label="Previous frame">‹</button><button id="play">Play</button><button id="next" aria-label="Next frame">›</button>
      <select id="speed" aria-label="Replay speed"><option value=".25">¼ speed</option><option value=".5">½ speed</option><option value="1">1× speed</option></select></div>
      <div id="jumps" class="row"></div>
      <div id="feedback" aria-live="polite"></div>
      <details id="adjust"><summary>Adjust checkpoints</summary><p>Pause on the frame you want, then set its position. Return is when the hands come back near the ball.</p>
       <div id="setMarks" class="row">${names.map(s=>'<button>Set '+s.toLowerCase()+'</button>').join('')}</div>
       <p id="markStatus" role="status"></p></details>
      <div class="angle">${angles(view)}</div><p class="fine">${explain}</p>
      <button id="again" class="hot">New swing</button><button id="close">Back to course</button>`);
    $('#timeline').oninput=e=>jump(Number(e.target.value));
    $('#prev').onclick=()=>jump(index-1);$('#next').onclick=()=>jump(index+1);
    $('#play').onclick=togglePlay;
    $('#speed').value=String(rate).replace(/^0/,'');
    $('#speed').onchange=e=>{const resume=playing;pause();rate=Number(e.target.value);if(resume)togglePlay()};
    $('#lines').onclick=()=>{
      lines=!lines;$('#lines').textContent=lines?'Lines on':'Lines off';
      $('#lines').setAttribute('aria-pressed',String(lines));paint(index);
    };
    $('#setMarks').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
      pause();
      if(marks.some((v,k)=>v!=null&&((k<i&&v>=index)||(k>i&&v<=index)))){
        $('#markStatus').textContent='Keep the frames in order. Setup first, then top, then return.';return;
      }
      marks[i]=index;$('#markStatus').textContent=names[i]+' set at '+frames[index].t.toFixed(2)+'s.';
      feedback();paint(index);
    });
    choose($('.angle'),v=>{view=v;feedback();jump(marks[v==='line'?2:1]??index);$('.screen').scrollTop=0});
    $('#again').onclick=()=>setup();$('#close').onclick=leave;
    feedback();
    const focus=report.items.find(x=>x.flag);
    fromSetup=marks[0]!=null;
    if(fromSetup){$('#play').textContent='Replay';$('#play').title='Replay from setup'}
    paint(marks[focus?.i??(view==='line'?2:1)]??0);
  }
  dlg.showModal();
  setup();
}
