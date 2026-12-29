/* Condamine Golf GPS 22.1. Only static files on this site belong in the cache. */
const CACHE='condamine-golf-v22-1';
const core=[
  'swing-check.js','swing-motion.js','swing-check.css',
  'index.html','backup21.js','backup21.css','leaflet.css','leaflet.js','supabase.js',
  'mobile-shell.css','mobile-shell.js','golf18.css','golf19.js','smart-caddie.css','smart-caddie.js','gps18.js',
  'player-ui-v16.js','live-competition-v16.js','club-v11.js',
  'offline-course.jpg','manifest.webmanifest','condamine-golf-logo.png',
  'apple-touch-icon.png','icon-192.png','icon-512.png',
  'miles.html','chinchilla.html','guest-courses19.js','chinchilla-basemap.js','smart-hole.js'
];
const extra=[
  'course-default.json','round.html','round-view.js','round-progress.js',
  'admin.html','admin-chinchilla.js','admin-miles.js','admin-v10.js','admin-v12.js','admin-club-v11.js',
  ...['layers-2x','layers','marker-icon','marker-icon-2x','marker-shadow'].map(x=>x+'.png')
];
const url=path=>new URL(path,self.registration.scope).href;
// Download the tracker only when a golfer asks for it. No frames or clips are cached.
const practice=['swing-vision.js','swing-pose.task','vision_wasm_internal.js','vision_wasm_internal.wasm',
  'vision_wasm_nosimd_internal.js','vision_wasm_nosimd_internal.wasm'];
const allowed=new Set([...core,...extra,...practice].map(url));
const request=x=>new Request(url(x),{cache:'reload'});
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  // Keep the previous version live if any required file fails to download.
  await cache.addAll(core.map(request));
  await Promise.allSettled(extra.map(x=>cache.add(request(x))));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  // Take over page requests before removing the old course files.
  await self.clients.claim();
  for(const key of await caches.keys()){
    if(key!==CACHE&&key.startsWith('condamine-golf-'))await caches.delete(key);
  }
})()));
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope)||req.headers.has('range'))return;
  const target=new URL(req.url);
  target.search='';target.hash='';
  const key=target.href===self.registration.scope?url('index.html'):target.href;
  if(!allowed.has(key))return;
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const cached=await cache.match(key);
    if(cached&&(req.mode!=='navigate'||['index.html','miles.html','chinchilla.html'].some(x=>url(x)===key)))return cached;
    const controller=new AbortController();
    const timer=cached?setTimeout(()=>controller.abort(),2600):null;
    try{
      const response=await fetch(req,{signal:controller.signal});
      if(!response.ok)return cached||response;
      // A new worker installs complete releases together. Never mix a new
      // navigation response into the previous version's offline shell.
      if(!cached&&!response.redirected)await cache.put(key,response.clone()).catch(()=>{});
      return response;
    }catch(err){if(cached)return cached;throw err}
    finally{clearTimeout(timer)}
  })());
});
self.addEventListener('push',e=>{
  let item={};
  try{item=e.data.json()}catch{}
  const title=item.title||'Club competition';
  const body=item.opened===true?title+' is open':item.opened===false?
    title+' has closed'+(item.best?' · Best score '+item.best:''):'Open Competition for club updates.';
  e.waitUntil(self.registration.showNotification('Condamine Golf',{
    body,icon:url('icon-192.png'),badge:url('icon-192.png'),tag:'condamine-event-'+(item.id||'news')
  }));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const w of windows){
      const u=new URL(w.url);u.search='';u.hash='';
      if(u.href===url('index.html')||u.href===self.registration.scope){
        await w.focus();w.postMessage({type:'club'});return;
      }
    }
    await self.clients.openWindow(url('index.html#view=competition'));
  })());
});
