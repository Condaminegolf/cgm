/* GPS is independent of scorekeeping. Each scan owns its callbacks, including
   the optional second reading when stationary near a checkpoint. */
window.createGolfGPS=function({fix,change,label,lost}){
  let watch=null,latest=null,wanted=false,version=0,timer,attempt=0,second=null;
  const remembered='cgm-wants-gps-'+(location.pathname.split('/').pop()||'index.html');
  const options={enableHighAccuracy:true,maximumAge:0,timeout:25000};
  function remember(value){try{value?sessionStorage.setItem(remembered,'1'):sessionStorage.removeItem(remembered)}catch{}}
  function clear(){
    version++;
    clearTimeout(timer);clearTimeout(second);second=null;
    if(watch!==null)navigator.geolocation?.clearWatch(watch);
    watch=null;latest=null;
  }
  function stop(reason=''){
    clear();wanted=false;attempt=0;remember(false);
    label(reason||'GPS off');change(false,reason);
  }
  function retry(){
    clear();if(!wanted)return;
    lost?.();label('GPS signal lost · retrying');
    timer=setTimeout(scan,Math.min(30000,2000*2**Math.min(4,attempt++)));
  }
  function scan(){
    clear();if(!wanted||document.hidden)return;
    const v=version,valid=()=>v===version&&wanted&&!document.hidden;
    lost?.();label('Finding GPS…');
    if(!navigator.geolocation||!window.isSecureContext){stop('GPS needs HTTPS and permission');return;}
    function sample(p){
      if(!valid())return;
      const {latitude,longitude,accuracy}=p.coords;
      const stamp=p.timestamp||Date.now();
      if(![latitude,longitude,accuracy,stamp].every(Number.isFinite)||accuracy<0||Date.now()-stamp>15000||stamp>Date.now()+5000)return;
      if(latest&&stamp<=latest.time)return;
      attempt=0;latest={point:[latitude,longitude],accuracy,time:stamp};
      clearTimeout(timer);
      timer=setTimeout(()=>{if(valid())retry()},Math.max(1000,stamp+16000-Date.now()));
      label('GPS ±'+Math.round(accuracy)+' m'+(accuracy>30?' · weak':''));
      const checkpoint=fix(latest.point,accuracy,stamp);
      const measuring=window.Golf18?.onFix?.(latest);
      const needsSecond=checkpoint||measuring;
      if(!needsSecond){clearTimeout(second);second=null}
      else if(!second&&navigator.geolocation.getCurrentPosition){
        // Some phones only issue watch callbacks while moving. Ask for a
        // fresh measurement at a tee or green. Never count one fix twice.
        second=setTimeout(()=>{
          if(!valid())return;
          navigator.geolocation.getCurrentPosition(p=>{second=null;sample(p)},()=>{if(valid())second=null},options);
        },3000);
      }
    }
    try{
      timer=setTimeout(()=>{if(valid())retry()},28000);
      watch=navigator.geolocation.watchPosition(sample,e=>{
        if(!valid())return;
        if(e.code===1)stop('GPS denied · allow location in settings');
        else retry();
      },options);
    }catch{stop('GPS unavailable · check settings');}
  }
  function start(){if(wanted)return;wanted=true;remember(true);change(true,'');scan();}
  document.addEventListener('visibilitychange',()=>{if(!wanted)return;if(document.hidden)clear();else scan();});
  window.addEventListener('pagehide',clear);
  window.addEventListener('pageshow',e=>{if(e.persisted&&wanted)scan();});
  return {start,stop,on:()=>wanted,read:()=>latest&&Date.now()-latest.time<=15000?latest:null,
    resume:()=>{try{if(sessionStorage.getItem(remembered)==='1')start()}catch{}}};
};
