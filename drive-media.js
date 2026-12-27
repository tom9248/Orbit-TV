'use strict';
// Link-shared Drive files only. API keys stay on the current device.
const OrbitDrive = (() => {
 const KEY='orbit.drive.api-key.1';
 const validKey=k=>/^AIza[A-Za-z0-9_-]{20,100}$/.test(k);
 const validId=s=>typeof s==='string' && /^[A-Za-z0-9_-]{8,200}$/.test(s);
 const getKey=()=>{try{return localStorage.getItem(KEY)||''}catch(_){return ''}};
 function setKey(k){if(k&&!validKey(k))throw Error('key');if(k)localStorage.setItem(KEY,k);else localStorage.removeItem(KEY)}
 const endpoint=(id,key,media=false)=>{
  if(!validId(id)||!validKey(key))throw Error('invalid');
  const u=new URL('https://www.googleapis.com/drive/v3/files/'+id);
  u.searchParams.set('key',key);u.searchParams.set('supportsAllDrives','true');
  if(media)u.searchParams.set('alt','media');else u.searchParams.set('fields','id,mimeType,size,capabilities(canDownload)');
  return u.href;
 };
 let active=null,workerPromise=null;
 function clear(){active=null}
 function listen(e){
  if(e.source!==navigator.serviceWorker.controller||!e.ports[0]||e.data?.type!=='orbit-drive-credentials')return;
  e.ports[0].postMessage(active&&active.session===e.data.session?active:null);
 }
 async function workerReady(){
  if(!('serviceWorker' in navigator))throw Error('worker');
  if(!workerPromise)workerPromise=(async()=>{
   navigator.serviceWorker.addEventListener('message',listen);
   await navigator.serviceWorker.register('./orbit-drive-worker.js',{scope:'./'});
   await Promise.race([navigator.serviceWorker.ready,new Promise((_,rej)=>setTimeout(()=>rej(Error('worker')),10000))]);
   if(!navigator.serviceWorker.controller)await new Promise((res,rej)=>{
    const ready=()=>{if(navigator.serviceWorker.controller){clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',ready);res()}};
    const timer=setTimeout(()=>{navigator.serviceWorker.removeEventListener('controllerchange',ready);rej(Error('worker'))},10000);
    navigator.serviceWorker.addEventListener('controllerchange',ready);ready();
   });
  })().catch(e=>{workerPromise=null;navigator.serviceWorker.removeEventListener('message',listen);throw e});
  return workerPromise;
 }
 async function prepare(v){
  const key=getKey(),id=v.drive,resource=v.resource||'';
  if(!validKey(key)||!validId(id)||(resource&&!validId(resource)))throw Error('invalid');
  const headers={Accept:'application/json'};
  if(resource)headers['X-Goog-Drive-Resource-Keys']=id+'/'+resource;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  let r,meta;
  try{
   r=await fetch(endpoint(id,key),{headers,mode:'cors',credentials:'omit',cache:'no-store',referrerPolicy:'origin',signal:controller.signal});
   if(!r.ok){let code=String(r.status);try{const err=await r.json();const reason=err.error?.errors?.[0]?.reason;if(reason==='accessNotConfigured'||reason==='keyInvalid')code='key'}catch(_){}throw Error(code)}
   meta=await r.json();
  }finally{clearTimeout(timer)}
  if(meta.capabilities?.canDownload!==true)throw Error('permission');
  if(!/^video\//i.test(meta.mimeType||''))throw Error('format');
  if(!resource)return endpoint(id,key,true);
  // A resource key must be sent in an HTTP header, which an HTML video tag cannot add.
  await workerReady();
  const session=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  active={session,id,key,resource,size:Number(meta.size)||0,mime:meta.mimeType};
  return new URL('./__orbit_drive_media__/'+session,location.href).href;
 }
 return {getKey,setKey,validKey,prepare,clear,endpoint};
})();
