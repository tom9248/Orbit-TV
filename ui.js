'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s)), byId=s=>document.getElementById(s);
const icons={
 tv:'<rect x="2" y="6" width="20" height="15" rx="3"/><path d="m7 2 5 4 5-4"/>',
 play:'<path d="M6 4.3A1.5 1.5 0 0 1 8.3 3l12 7.7a1.5 1.5 0 0 1 0 2.6L8.3 21A1.5 1.5 0 0 1 6 19.7z" fill="currentColor" stroke="none"/>',
 pause:'<path stroke-width="4.5" d="M7 5v14M17 5v14"/>',
 folder:'<path d="M3 7h18v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l3 4"/>',
 search:'<circle cx="10.7" cy="10.7" r="7.7"/><path d="m16.3 16.3 5 5"/>',
 heart:'<path d="M20.7 5.3a5.7 5.7 0 0 0-8.7.9 5.7 5.7 0 0 0-8.7-.9C-2 10.6 6.2 17 12 21c5.8-4 14-10.4 8.7-15.7Z"/>',
 sync:'<rect x="2.5" y="3" width="19" height="14" rx="2.5"/><path d="M9 21h6M12 17v4M7.8 9a6.7 6.7 0 0 1 8.4 0M10 11.3a3.4 3.4 0 0 1 4 0M12 13.6h.01"/>',
 full:'<path d="M3 9V4a1 1 0 0 1 1-1h5m6 0h5a1 1 0 0 1 1 1v5m0 6v5a1 1 0 0 1-1 1h-5m-6 0H4a1 1 0 0 1-1-1v-5"/>',
 vod:'<rect x="3" y="6.5" width="18" height="14.5" rx="2.4"/><path d="M6 3h12M10 10.6v6.2l5.2-3.1Z" />',
 globe:'<circle cx="12" cy="12" r="9.6"/><ellipse cx="12" cy="12" rx="4.2" ry="9.6"/><path d="M2.5 12h19"/>',
 close:'<path d="m5 5 14 14M5 19 19 5"/>', add:'<path d="M4 12h16M12 4v16"/>',
 dots:'<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></g>',
 clock:'<circle cx="12" cy="12" r="9.4"/><path d="M12 6.5v6l4 2"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
 list:'<path d="M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13" stroke-width="2.2"/>',
 drive:'<g stroke="none"><path fill="#00832d" d="M4 21 1 16h6Z"/><path fill="#00ac47" d="M1 16 9 2l3 5.2L7 16Z"/><path fill="#ffba00" d="m12 7.2 3-5.2 8 14h-6Z"/><path fill="#e94235" d="M9 2h6l-3 5.2Z"/><path fill="#2684fc" d="M4 21l3-5h10l3 5Z"/><path fill="#0066da" d="M20 21l-3-5h6Z"/></g>',
 gear:'<circle cx="12" cy="12" r="3.4"/><path d="M9.6 2h4.8l.6 2.8 2 .9 2.4-1.3 2.4 4.2-2.1 1.9.1 2.8 2 1.9-2.4 4.2-2.6-1.2-1.9 1-.5 2.8H9.6l-.7-2.8-1.9-1-2.5 1.2-2.4-4.2 2.1-1.9-.1-2.8-2-1.9 2.4-4.2L7 5.7l2-.9Z"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/>',
 edit:'<path d="m3 21 1.3-5.8L17 2.5l4.5 4.5L9 19.7ZM14 6l4 4"/>',
 next:'<path d="M5 4v16l12-8Z" fill="currentColor"/><path d="M19 4v16" stroke-width="3"/>',
 link:'<path d="M10 14a5 5 0 0 0 7 .3l3.6-3.6a5 5 0 0 0-7-7L11 6M14 10a5 5 0 0 0-7-.3l-3.6 3.6a5 5 0 0 0 7 7L13 18"/>',
 file:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 4v16M17 4v16M3 9h4m-4 6h4M17 9h4m-4 6h4"/>',
 check:'<path d="m4 13 5 5L20 6"/>',refresh:'<path d="M21 4v6h-6M20 10a8.5 8.5 0 1 0-1 7"/>',
 pen:'<path d="m3 21 1-5L17 3a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20ZM14.5 5.5l4 4"/>'
};
function icon(id){return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+icons[id]+'</svg>'}
function esc(a){return String(a==null?'':a).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))}
const categories=[['Movies','סרטים'],['Series','סדרות'],['VOD Young','VOD Young'],['Sports','ספורט'],['Music','מוזיקה'],['Docs','דוקו'],['Gaming','גיימינג'],['Travel','טיולים'],['Comedy','קומדיה'],['Food','אוכל'],['Family','משפחה'],['Clips','קליפים']];
const logoParts=[
'<svg viewBox="0 0 46 46"><path fill="#ff2967" d="M2 7h10l10 13L33 7h10v32H32V23L22 36 12 23v16H2Z"/><path fill="#ff884a" d="M2 7h10l10 13-6 8Z"/></svg><b style="font:2em Bebas">MOVIES</b>',
'<i class="offset">series<span>.</span></i>',
'<i class="young"><em>VOD</em><b>Y</b><b>O</b><b>U</b><b>N</b><b>G</b></i>',
'<i class="sport"><em></em>SPORTS</i>',
'<svg viewBox="0 0 48 44" fill="none" stroke-width="5.5" stroke-linecap="round"><path d="M5 17v10M15 10v24" stroke="#983cff"/><path d="M25 4v36" stroke="#cf2bfe"/><path d="M35 9v26M45 18v8" stroke="#fb3dca"/></svg><b style="letter-spacing:-.07em">music</b>',
'<i class="docs">D<span>O</span>CS</i>',
'<i class="game"><svg viewBox="0 0 48 36"><path d="M15 6h18q7 0 9 9l3 11q1 7-6 5l-8-6H17l-8 6q-7 2-6-5l3-11q2-9 9-9Z" fill="#61fa86"/><path stroke="#13141a" stroke-width="3" d="M15 11v9M10.5 15.5h9"/><circle fill="#13141a" cx="30" cy="18" r="2.2"/><circle fill="#13141a" cx="36" cy="13" r="2.2"/></svg>GAME</i>',
'<i class="travel">Travel<span>✦</span></i>',
'<i class="comedy">COMEDY</i>',
'<i class="food">food</i>',
'<i class="family">fami<span>l</span>y</i>',
'<i class="clips"><svg viewBox="0 0 40 46"><path fill="#6650fb" d="M1 4v38l28-19Z"/><path fill="#44baff" d="M13 4v38l27-19Z"/><path fill="white" d="M13 12v22l16-11Z"/></svg>CLIPS</i>'
];
const brand=(n)=>'<span aria-hidden="true" class="identity" dir="ltr">'+logoParts[n]+'</span>';
const pad=n=>String(n).padStart(2,'0');
const timecode=s=>{s=Math.max(Math.floor(s||0),0);return (s>=3600?Math.floor(s/3600)+':':'')+pad(Math.floor(s/60)%60)+':'+pad(s%60)};
function button(act,ic,title,style='',label='',attrs=''){
  return '<button data-do="'+esc(act)+'" class="'+style+'" title="'+esc(title)+'" aria-label="'+esc(title)+'" '+attrs+'>'+(ic?icon(ic):'')+(label?'<span>'+esc(label)+'</span>':'')+'</button>'
}
function driveId(value){
 try{const u=new URL(value.trim());if(u.protocol!=='https:'||!['drive.google.com','drive.usercontent.google.com','docs.google.com'].includes(u.hostname))return '';
 const m=u.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/);const id=m?m[1]:u.searchParams.get('id');return id&&/^[\w-]{12,150}$/.test(id)?id:''}catch(_){return ''}
}
const original={id:'gumball-1-1',drive:'18LRl0cETJaJfxQB_V_IbeBnXuh8UckU2',title:'The Amazing World of Gumball',heTitle:'העולם המופלא של גאמבול',channel:2,episode:1,season:1,added:1,filename:'העולם המופלא של גאמבול עונה 1 פרק 1.mp4'};
