import {preparePortraits} from './demo-portraits.mjs';
import {resetDemoHistory} from './demo-history.mjs';
const activeKey='sport360-demo-active-v2',legacyKey='sport360-scheduler-pilot-state-v1';
const app=document.querySelector('#app'),gate=document.querySelector('#demo-access');
const error=document.querySelector('#demo-access-error'),status=document.querySelector('#demo-access-status');
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let loading=false,started=false;
let copies=[];
try {
  if(resetDemoHistory(localStorage))document.querySelector('#demo-reset-note').hidden=false;
  if(localStorage.getItem(legacyKey))copies.push({key:legacyKey,label:'Earlier demo (November 19)'});
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);
    if(key.startsWith('sport360-demo-state-v2:'))copies.push({key,label:`Saved testing copy · ${key.split(':')[1]}`});
  }
  document.querySelector('#demo-history').hidden=!copies.length;
  document.querySelector('#demo-start-copy').insertAdjacentHTML('beforeend',copies.map(c=>`<option value="${escape(c.key)}">${escape(c.label)}</option>`).join(''));
} catch { showError('Browser storage is unavailable. Enable site storage to keep your testing history.'); }

function showError(message){error.textContent=message;error.hidden=false;}
function method(value){
  document.querySelector('#demo-account').hidden=value!=='account';document.querySelector('#demo-keyword').hidden=value!=='keyword';
  for(const name of ['account','keyword']){const tab=document.querySelector(`#${name}-tab`);tab.classList.toggle('active',name===value);tab.setAttribute('aria-pressed',String(name===value));}
  error.hidden=true;
}
document.querySelector('#account-tab').onclick=()=>method('account');
document.querySelector('#keyword-tab').onclick=()=>method('keyword');

async function open(meta,state){
  if(started)return;
  if(!state?.profiles?.length||!state.users?.some(u=>u.id===state.currentUserId))throw new Error('This testing copy could not be loaded. Sign in again.');
  window.__SPORT360_CONFIG__={demoMode:true,release:meta.version};
  if(!window.__SPORT360_DEMO_PHOTOS__)await preparePortraits(meta.mediaVersion||meta.version);
  window.__SPORT360_DEMO__={...meta,state};
  localStorage.setItem(activeKey,JSON.stringify(meta));
  gate.hidden=true;app.hidden=false;started=true;
  try{await import(`./assets/main.js?v=${encodeURIComponent(meta.version)}`);}catch{started=false;gate.hidden=false;app.hidden=true;throw new Error('The demo could not start. Reload and try again.');}
}
async function submit(event){
  event.preventDefault();if(loading)return;loading=true;error.hidden=true;status.textContent='Opening your testing copy…';
  const form=event.currentTarget,fields=new FormData(form),kind=form.id==='demo-account'?'account':'keyword';
  form.querySelector('button').disabled=true;
  try {
    const response=await fetch('/api/demo-access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({method:kind,...Object.fromEntries(fields)}),cache:'no-store'});
    const result=await response.json();if(!response.ok)throw new Error(result.error||'Unable to open the demo.');
    await preparePortraits(result.version,result.portraits);
    let key=`sport360-demo-state-v2:${result.version}:${result.userId}`,state=result.state;
    const previous=document.querySelector('#demo-start-copy').value;
    if(kind==='keyword'&&previous!=='latest'){
      const saved=JSON.parse(localStorage.getItem(previous));
      if(saved){state=saved;key=`sport360-demo-state-v2:restored-${previous===legacyKey?'nov19':previous.split(':')[1]}:${result.userId}`;}
    }
    const stored=localStorage.getItem(key);if(stored)state=JSON.parse(stored);
    // Returning account sign-in always restores that account, never a prior role-preview selection.
    if(kind==='account')state.currentUserId=result.userId;
    localStorage.setItem(key,JSON.stringify(state));
    const meta={key,version:result.version,exportedAt:result.exportedAt,method:kind,userId:result.userId};
    form.reset();await open(meta,state);
  }catch(e){showError(e.message);}finally{loading=false;form.querySelector('button').disabled=false;status.textContent='';}
}
document.querySelector('#demo-account').onsubmit=submit;document.querySelector('#demo-keyword').onsubmit=submit;
try{
  const meta=JSON.parse(localStorage.getItem(activeKey));
  // Code-only updates retain this browser's testing work. A new data snapshot
  // still starts separately and keeps the earlier copy available at the gate.
  if(meta&&(meta.version==='DEMO_VERSION'||meta.exportedAt==='DEMO_EXPORTED_AT')&&localStorage.getItem(meta.key))await open({...meta,mediaVersion:meta.mediaVersion||meta.version,version:'DEMO_VERSION'},JSON.parse(localStorage.getItem(meta.key)));
}catch(e){showError(e.message);}

window.addEventListener('sport360-demo-signout',()=>{localStorage.removeItem(activeKey);location.reload();});
window.addEventListener('sport360-demo-backup',()=>{
  const meta=window.__SPORT360_DEMO__,state=localStorage.getItem(meta.key);
  const url=URL.createObjectURL(new Blob([state],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=`sport360-testing-${new Date().toISOString().slice(0,10)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});

window.addEventListener('storage',event=>{if(started&&event.key==='sport360-demo-reset-generation-v1')location.reload();});
