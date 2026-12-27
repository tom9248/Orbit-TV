'use strict';
// Does not cache content or credentials. It handles only Orbit's virtual media URLs.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
const route=new URL('__orbit_drive_media__/',self.registration.scope).pathname;
const safe=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{8,200}$/.test(s);
function fail(status){return new Response(null,{status,headers:{'Cache-Control':'no-store'}})}
async function getSession(e,session){
 const client=await self.clients.get(e.clientId);
 if(!client)return null;
 return new Promise(resolve=>{
  const channel=new MessageChannel();
  const timer=setTimeout(()=>{channel.port1.close();resolve(null)},4000);
  channel.port1.onmessage=m=>{clearTimeout(timer);channel.port1.close();resolve(m.data)};
  client.postMessage({type:'orbit-drive-credentials',session},[channel.port2]);
 });
}
async function media(e,session){
 try{
  const s=await getSession(e,session);
  if(!s||s.session!==session||!safe(s.id)||!safe(s.resource)||!/^AIza[A-Za-z0-9_-]{20,100}$/.test(s.key))return fail(403);
  const url=new URL('https://www.googleapis.com/drive/v3/files/'+s.id);
  url.searchParams.set('alt','media');url.searchParams.set('key',s.key);url.searchParams.set('supportsAllDrives','true');
  const headers=new Headers({'X-Goog-Drive-Resource-Keys':s.id+'/'+s.resource});
  const range=e.request.headers.get('Range');
  if(range){if(!/^bytes=(?:\d+-\d*|-\d+)$/.test(range))return fail(416);headers.set('Range',range)}
  const r=await fetch(url,{headers,mode:'cors',credentials:'omit',cache:'no-store',referrerPolicy:'origin',signal:e.request.signal});
  if(!r.ok)return fail(r.status>=400&&r.status<=599?r.status:502);
  const h=new Headers({'Cache-Control':'no-store','Content-Type':/^video\/[\w.+-]+$/i.test(s.mime)?s.mime:'application/octet-stream','Accept-Ranges':'bytes'});
  let cr=r.headers.get('Content-Range'),cl=r.headers.get('Content-Length');
  if(r.status===206&&!cr&&range&&Number.isSafeInteger(s.size)&&s.size>0){
   const m=/^bytes=(\d*)-(\d*)$/.exec(range);
   let start=m[1]?Number(m[1]):Math.max(0,s.size-Number(m[2]));
   let end=m[1]&&m[2]?Math.min(s.size-1,Number(m[2])):s.size-1;
   if(start>end||start<0||end>=s.size||(cl!==null&&Number(cl)!==end-start+1))return fail(502);
   cr='bytes '+start+'-'+end+'/'+s.size;cl=String(end-start+1);
  }
  if(r.status===206&&!cr)return fail(502);
  if(cr)h.set('Content-Range',cr);if(cl)h.set('Content-Length',cl);
  return new Response(r.body,{status:r.status,headers:h});
 }catch(_){return fail(502)}
}
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(u.origin!==self.location.origin||!u.pathname.startsWith(route))return;
 const session=u.pathname.slice(route.length);
 if(e.request.method!=='GET'||!/^[a-f0-9]{32}$/.test(session)){e.respondWith(fail(400));return}
 e.respondWith(media(e,session));
});
