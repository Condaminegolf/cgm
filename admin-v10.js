/* Condamine Golf v17. A single open competition, with history kept in place. */
(()=>{
'use strict';
const el=id=>document.getElementById(id);
const url='https://ezyeexvpuuzmnjpoxqay.supabase.co', key='sb_publishable_mRNgVa5HNIjs3-7ejM441Q_udpjxvTH';
let client,busy=false,active=true;
const status=message=>{el('adminStatus').textContent=message;};
async function rpc(name,args={}){
  const {data,error}=await client.rpc(name,args);
  if(error)throw error;
  return data;
}
function controls(){
  el('adminCreate').disabled=busy||active;
  el('adminTitle').disabled=busy||active;
  el('adminRefresh').disabled=busy;
  for(const b of el('adminList').querySelectorAll('button'))b.disabled=busy||(b.dataset.action==='open' && active);
}
async function list(){
  const rows=await rpc('golf_admin_list_competitions')||[];
  const open=rows.filter(row=>row.active);
  active=open.length>0;
  el('adminOpen').textContent=active?'Open · '+open.map(c=>c.title).join(', '):'No competition open';
  const container=el('adminList');container.replaceChildren();
  if(!rows.length)container.textContent='No competitions yet.';
  for(const c of rows.sort((a,b)=>Number(b.active)-Number(a.active))){
    const item=document.createElement('div'),label=document.createElement('div'),title=document.createElement('b'),
          details=document.createElement('small'),btn=document.createElement('button');
    item.className='adminitem';
    title.textContent=c.title;
    details.textContent=(c.active?'Open':'Closed')+' · '+c.players+' players · '+new Date(c.created_at).toLocaleDateString('en-AU',{timeZone:'Australia/Brisbane'});
    btn.type='button';btn.dataset.action=c.active?'close':'open';btn.textContent=c.active?'Close':'Reopen';
    btn.addEventListener('click',()=>{
      const warning=c.active?'Close '+c.title+'? Results stay in the archive. Pending uploads and unused GPS checks will expire.':
        'Reopen '+c.title+' as the current competition? Previous scores will remain.';
      if(!confirm(warning))return;
      change(()=>rpc('golf_admin_set_competition_active',{p_id:c.id,p_active:!c.active}),c.active?'Competition closed. Results archived.':'Competition reopened.');
    });
    label.append(title,details);item.append(label,btn);container.append(item);
  }
  controls();
}
async function change(action,message){
  if(busy)return;
  busy=true;controls();
  try{
    await action();status(message);
    sendAlerts();
    el('v12CompetitionRefresh')?.click();el('v12ArchiveRefresh')?.click();
  }catch(e){
    status(e.code==='23505'?'Another competition is already open. Close it first.':e.message);
  }finally{
    try{await list();}catch(e){active=true;status(e.message);}
    busy=false;controls();
  }
}
async function sendAlerts(){
  const output=el('adminAlerts');
  try{
    const {data,error}=await client.functions.invoke('golf-alerts',{body:{action:'dispatch'}});
    if(error)throw error;
    output.textContent=data.failed?'Club update saved. '+data.sent+' alerts sent, '+data.failed+' unavailable.':
      'Club update saved · '+data.sent+' phone alerts sent.';
  }catch{output.textContent='The event is saved. Push alerts could not be confirmed. Retry within an hour.';}
}
async function login(){
  try{
    status('Signing in…');
    const {error}=await client.auth.signInWithPassword({email:el('adminEmail').value.trim(),password:el('adminPassword').value});
    if(error)throw error;
    if(!await rpc('golf_admin_status')){await client.auth.signOut();throw Error('An authorised golf administrator account is required.');}
    el('adminPassword').value='';el('adminSignin').hidden=true;el('adminDashboard').hidden=false;status('Admin signed in');
    await list();
  }catch(e){status(e.message);}
}
function init(){
  if(!window.supabase?.createClient){status('Connect to the internet to load the club service.');return;}
  client=window.supabase.createClient(url,key,{auth:{persistSession:true}});
  el('adminLogin').onclick=login;el('adminRetryAlerts').onclick=sendAlerts;
  el('adminCreate').onclick=()=>{
    const title=el('adminTitle').value.trim();
    if(title.length<3||title.length>100){status('Enter a title of 3 to 100 characters.');el('adminTitle').focus();return;}
    if(active)return;
    change(async()=>{await rpc('golf_admin_open_event',{p_title:title});el('adminTitle').value='';},title+' is open to Condamine players.');
  };
  el('adminRefresh').onclick=()=>list().catch(e=>status(e.message));
  el('adminLogout').onclick=async()=>{
    await client.auth.signOut();active=true;controls();
    el('adminDashboard').hidden=true;el('adminSignin').hidden=false;status('Signed out');
  };
  status('Sign in using an administrator email and password');
}
window.addEventListener('DOMContentLoaded',init);
})();
