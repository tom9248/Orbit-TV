'use strict';
const $=id=>document.getElementById(id), keyStorage='orbit.drive.api-key.1';
const readKey=()=>{try{return localStorage.getItem(keyStorage)||''}catch{return ''}};
const validKey=k=>/^AIza[A-Za-z0-9_-]{20,100}$/.test(k);
const status=(node,kind,message)=>{node.className='status '+kind;node.textContent=message};
function result(parent,title,kind,message){
 const row=document.createElement('div');row.className='result';
 const line=document.createElement('div');line.className='row';
 const t=document.createElement('strong');t.textContent=title;
 const b=document.createElement('span');status(b,kind,kind==='pass'?'Pass':kind==='skip'?'Skipped':'Failed');
 line.append(t,b);row.append(line);
 const m=document.createElement('small');m.textContent=message;row.append(m);parent.append(row);
}
async function get(path){const c=new AbortController(),tm=setTimeout(()=>c.abort(),15000);try{const res=await fetch(path,{cache:'no-store',credentials:'omit',signal:c.signal});if(!res.ok)throw Error('HTTP '+res.status);return await res.text()}finally{clearTimeout(tm)}}
const tests=[
 ['Orbit Play page',async()=>{const s=await get('play.html');if(!s.includes('data-orbit-play')||!s.includes('Orbit Play'))throw Error('Mobile entrypoint missing')}],
 ['Orbit TV page',async()=>{const s=await get('index.html');if(!s.includes('Orbit TV'))throw Error('TV entrypoint missing')}],
 ['Mobile app manifest',async()=>{const m=JSON.parse(await get('play.webmanifest'));if(m.name!=='Orbit Play'||m.display!=='standalone'||!m.start_url.includes('play.html'))throw Error('Invalid install manifest')}],
 ['Shared player script',async()=>{const s=await get('app.js');if(!s.includes('playVideo')||!s.includes('prepareDrive'))throw Error('Player hooks missing')}],
 ['Google Drive integration',async()=>{const s=await get('drive-media.js');if(!s.includes('googleapis.com/drive/v3/files/'))throw Error('Drive API integration missing')}],
 ['Published catalog',async()=>{await get('catalog.txt')}],
 ['Mobile stylesheet',async()=>{const s=await get('play.css');if(!s.includes('play-section'))throw Error('Mobile layout missing')}]
];
$('run').onclick=async()=>{
 $('run').disabled=true;$('out').replaceChildren();$('summary').textContent='Running tests…';let pass=0;
 for(const [name,run] of tests){try{await run();result($('out'),name,'pass','Available and valid');pass++}catch(e){result($('out'),name,'fail',e.message==='Failed to fetch'?'Network request failed':String(e.message).slice(0,100))}}
 $('summary').textContent=pass+' of '+tests.length+' checks passed · '+new Date().toLocaleString();$('summary').dataset.complete='true';$('run').disabled=false;
};
function keyState(){status($('keyState'),validKey(readKey())?'pass':'skip',validKey(readKey())?'Configured':'Not configured')}
keyState();window.addEventListener('focus',keyState);
$('driveCheck').onclick=async()=>{
 const parent=$('driveResult');parent.replaceChildren();const key=readKey();
 if(!validKey(key)){result(parent,'Drive access','skip','Save your API key in Orbit Play settings first.');return}
 let id,resource;
 try{const u=new URL($('driveLink').value.trim());if(u.protocol!=='https:'||!['drive.google.com','docs.google.com','drive.usercontent.google.com'].includes(u.hostname))throw Error();id=u.pathname.match(/\/file\/d\/([\w-]+)/)?.[1]||u.searchParams.get('id');resource=u.searchParams.get('resourcekey')||'';if(!id||!(/^[\w-]{8,200}$/.test(id))||(resource&&!/^[\w-]{8,200}$/.test(resource)))throw Error()}catch{result(parent,'Drive access','fail','Use a valid Google Drive video sharing link.');return}
 $('driveCheck').disabled=true;const c=new AbortController(),tm=setTimeout(()=>c.abort(),15000);
 try{
 const u=new URL('https://www.googleapis.com/drive/v3/files/'+id);u.searchParams.set('key',key);u.searchParams.set('fields','mimeType,capabilities(canDownload)');u.searchParams.set('supportsAllDrives','true');
 const headers={Accept:'application/json'};if(resource)headers['X-Goog-Drive-Resource-Keys']=id+'/'+resource;
 const r=await fetch(u,{headers,credentials:'omit',mode:'cors',cache:'no-store',referrerPolicy:'origin',signal:c.signal});
 if(!r.ok)throw Error('Drive returned HTTP '+r.status+'. Check key restrictions and file sharing.');
 const d=await r.json();if(!d.capabilities?.canDownload)throw Error('Download permission denied.');if(!/^video\//.test(d.mimeType||''))throw Error('The selected file is not a video.');
 result(parent,'Drive access','pass','Video metadata and download permission verified.');
 }catch(e){result(parent,'Drive access','fail',e.message==='Failed to fetch'?'Network request failed.':String(e.message).replace(/AIza[\w-]+/g,'[redacted]').slice(0,160))}
 finally{clearTimeout(tm);$('driveCheck').disabled=false}
};
