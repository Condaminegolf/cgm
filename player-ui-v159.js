
(function(){
  'use strict';
  function $(sel, root=document){ return root.querySelector(sel); }
  function $all(sel, root=document){ return Array.from(root.querySelectorAll(sel)); }
  function onReady(fn){ if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  function parsePar(text){ const m=String(text||'').match(/Par\s*(\d+)/i); return m?m[1]:''; }
  function parseHoleText(sel){ if(!sel) return {hole:'1', par:''}; const opt=sel.options[sel.selectedIndex]; if(!opt) return {hole:String(sel.value||1), par:''}; const text=opt.textContent||''; const hm=text.match(/Hole\s*(\d+)/i); return {hole: hm?hm[1]:String(sel.value||1), par: parsePar(text)}; }
  function openDetails(target){ if(!target) return; let el=target; while(el){ if(el.tagName==='DETAILS') el.open=true; el=el.parentElement; }
    target.scrollIntoView({behavior:'smooth', block:'start'});
  }
  function buildBubbleNav(items){
    const nav=document.createElement('div');
    nav.className='cgm-bubble-nav';
    items.forEach(item=>{ const btn=document.createElement('button'); btn.type='button'; btn.className='cgm-bubble'; btn.textContent=item.label; btn.addEventListener('click',()=>openDetails(document.getElementById(item.id))); nav.append(btn); });
    return nav;
  }
  function observeText(el, cb){ if(!el) return; cb(el.textContent||''); const mo=new MutationObserver(()=>cb(el.textContent||'')); mo.observe(el,{childList:true,subtree:true,characterData:true}); }
  function observeValue(el, cb){ if(!el) return; const run=()=>cb(el.value||''); ['input','change'].forEach(ev=>el.addEventListener(ev,run)); run(); }
  function updateCondamineOverlay(root){
    const holeSel=$('#hole');
    const holeMeta=parseHoleText(holeSel);
    const holeEl=$('#ui159Hole', root), parEl=$('#ui159Par', root);
    if(holeEl) holeEl.textContent='Hole '+holeMeta.hole;
    if(parEl) parEl.textContent=holeMeta.par ? 'Par '+holeMeta.par : 'Ready';
    const mapStage=$('.map-stage');
    if(mapStage){ mapStage.dataset.rangeActive = document.getElementById('rangePanel') && !document.getElementById('rangePanel').classList.contains('hidden') ? '1' : '0'; }
  }
  function setText(id,val){ const el=document.getElementById(id); if(el) el.textContent=val; }
  function syncCondamineOverlay(){
    const holeMeta=parseHoleText(document.getElementById('hole'));
    setText('ui159Hole','Hole '+holeMeta.hole);
    setText('ui159Par', holeMeta.par ? 'Par '+holeMeta.par : 'Ready');
    setText('ui159ToGreen', (document.getElementById('toGreen')?.textContent||'—')+' m');
    setText('ui159ToMarker', (document.getElementById('toTarget')?.textContent||'—')+' m');
    setText('ui159ToRemain', (document.getElementById('toRemain')?.textContent||'—')+' m');
    setText('ui159ClubName', document.getElementById('v13Club')?.textContent?.trim() || 'Smart Caddie');
    setText('ui159ClubMeta', (document.getElementById('v13Distance')?.textContent||'—')+' m · '+(document.getElementById('v13Explanation')?.textContent?.trim() || 'Tap to open caddie'));
  }
  function buildCondamineUI(){
    const map=document.getElementById('map');
    const main=document.querySelector('main');
    if(!map || !main || document.querySelector('.map-stage')) return;
    const stage=document.createElement('section');
    stage.className='map-stage';
    map.parentNode.insertBefore(stage,map);
    stage.appendChild(map);
    stage.insertAdjacentHTML('beforeend', `
      <div class="map-overlay top compact" id="ui159InfoCard">
        <div class="map-overlay-row">
          <div class="map-hole-pill"><strong id="ui159Hole">Hole 1</strong><span id="ui159Par">Par</span></div>
          <button type="button" class="map-mini-action" id="ui159OpenRange">⟷ Range</button>
        </div>
        <div class="map-distance-grid">
          <div><small>Green</small><strong id="ui159ToGreen">— m</strong></div>
          <div><small>Marker</small><strong id="ui159ToMarker">— m</strong></div>
          <div><small>Remain</small><strong id="ui159ToRemain">— m</strong></div>
        </div>
      </div>
      <button type="button" class="map-overlay bottom caddie-strip" id="ui159CaddieQuick" aria-label="Open Smart Caddie">
        <span class="caddie-strip__title">⛳ <strong id="ui159ClubName">Smart Caddie</strong></span>
        <span class="caddie-strip__meta" id="ui159ClubMeta">Tap to open caddie</span>
      </button>`);
    main.insertBefore(buildBubbleNav([
      {id:'v13Advice',label:'Caddie'},
      {id:'shotPlanner',label:'Planner'},
      {id:'digitalScorecard',label:'Scores'},
      {id:'competition',label:'Past rounds'},
      {id:'liveComp',label:'Competition'},
      {id:'smartHolePanel',label:'Progress'},
      {id:'roundProgressPanel',label:'Share'},
      {id:'clubHub',label:'Notices'}
    ]), main.firstChild.nextSibling);
    const metrics=document.querySelector('.metrics'); if(metrics) metrics.classList.add('ui159-hidden');
    const btn=document.getElementById('ui159CaddieQuick'); if(btn) btn.addEventListener('click',()=>openDetails(document.getElementById('v13Advice')));
    const rangeBtn=document.getElementById('ui159OpenRange'); if(rangeBtn) rangeBtn.addEventListener('click',()=>{
      const toggle=document.getElementById('rangeToggle'); if(toggle) toggle.click();
    });
    const holeSel=document.getElementById('hole'); if(holeSel) holeSel.addEventListener('change', syncCondamineOverlay);
    ['toGreen','toTarget','toRemain','v13Club','v13Distance','v13Explanation'].forEach(id=>observeText(document.getElementById(id), syncCondamineOverlay));
    syncCondamineOverlay();
  }
  function buildGuestUI(){
    const map=document.getElementById('map');
    const main=document.querySelector('main');
    if(!map || !main || document.querySelector('.map-stage')) return;
    const caddie=document.getElementById('caddie');
    const shot=document.querySelector('details summary')?.parentElement; // not used
    const stage=document.createElement('section'); stage.className='map-stage';
    map.parentNode.insertBefore(stage,map); stage.appendChild(map);
    stage.insertAdjacentHTML('beforeend', `
      <div class="map-overlay top compact">
        <div class="map-overlay-row"><div class="map-hole-pill"><strong id="ui159Hole">Hole 1</strong><span id="ui159Par">Ready</span></div></div>
        <div class="map-distance-grid">
          <div><small>Green</small><strong id="ui159ToGreen">— m</strong></div>
          <div><small>Marker</small><strong id="ui159ToMarker">— m</strong></div>
          <div><small>Remain</small><strong id="ui159ToRemain">— m</strong></div>
        </div>
      </div>
      <button type="button" class="map-overlay bottom caddie-strip" id="ui159CaddieQuick" aria-label="Open Smart Caddie">
        <span class="caddie-strip__title">⛳ <strong id="ui159ClubName">Smart Caddie</strong></span>
        <span class="caddie-strip__meta" id="ui159ClubMeta">Tap to open caddie</span>
      </button>`);
    const items=[];
    if(document.getElementById('caddie')) items.push({id:'caddie',label:'Caddie'});
    const details=$all('main details');
    details.forEach(d=>{ const sum=d.querySelector('summary'); if(!sum||d.id==='caddie') return; const label=(sum.textContent||'').trim().replace(/\s+/g,' '); if(label) items.push({id:d.id||(d.id='ui159-'+Math.random().toString(36).slice(2,7)), label: label.split('·')[0].trim().slice(0,14)});});
    const nav=buildBubbleNav(items.slice(0,8));
    const insertionPoint=main.firstChild && main.firstChild.classList && main.firstChild.classList.contains('toolbar') ? main.firstChild.nextSibling : main.firstChild;
    main.insertBefore(nav, insertionPoint || null);
    const metrics=document.querySelector('.metrics'); if(metrics) metrics.classList.add('ui159-hidden');
    document.getElementById('ui159CaddieQuick')?.addEventListener('click',()=>openDetails(document.getElementById('caddie')));
    const sync=()=>{
      const hm=parseHoleText(document.getElementById('hole'));
      setText('ui159Hole','Hole '+hm.hole);
      setText('ui159Par', hm.par ? 'Par '+hm.par : 'Map view');
      setText('ui159ToGreen',(document.getElementById('greenDistance')?.textContent||'—')+' m');
      setText('ui159ToMarker',(document.getElementById('markerDistance')?.textContent||'—')+' m');
      setText('ui159ToRemain',(document.getElementById('remainingDistance')?.textContent||'—')+' m');
      setText('ui159ClubName', (document.getElementById('clubAdvice')?.textContent||'Smart Caddie').trim().split(/\s+/).slice(0,5).join(' '));
      setText('ui159ClubMeta', (document.getElementById('clubAdvice')?.textContent||'Tap to open caddie').trim().slice(0,120));
    };
    ['greenDistance','markerDistance','remainingDistance','clubAdvice'].forEach(id=>observeText(document.getElementById(id), sync));
    document.getElementById('hole')?.addEventListener('change', sync);
    sync();
  }
  function bubbleMenuEnhancements(){
    // Nothing yet; reserved for future per-course enhancements.
  }
  onReady(()=>{
    if(document.getElementById('v13Advice')) buildCondamineUI();
    else buildGuestUI();
    bubbleMenuEnhancements();
  });
})();
