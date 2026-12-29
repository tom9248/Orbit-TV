'use strict';
// Orbit TV. A standalone guide and an optional same-origin home library.
const params=new URLSearchParams(location.search);
const isPlay=document.documentElement.hasAttribute('data-orbit-play');
const isTV=!isPlay&&(document.documentElement.hasAttribute('data-tv')||params.get('tv')==='1');
const server=document.documentElement.hasAttribute('data-home-server');
const online=!server&&location.protocol==='https:'&&typeof OrbitCatalog!=='undefined';
const stateKey='orbit.guide.v2';
const HOME_TAB=isPlay?'playHome':(online||isTV?'vod':'all');
const UI_RELEASE=17;
function loadStore(key,def){try{return JSON.parse(localStorage.getItem(key))||def}catch(_){return def}}
function storeData(key,v){try{localStorage.setItem(key,JSON.stringify(v));return true}catch(_){return false}}
let prefs=loadStore('orbit.settings.2',{lang:'en',list:false,auto:true});
let data=server?{items:[],names:{}}:loadStore(stateKey,{items:[{...original}],names:{}});
// Do not bring back a previously removed built-in episode after the first online refresh.
if(online&&!Array.isArray(data.hiddenDrives))data.hiddenDrives=data.items.some(v=>v.id===original.id)?[]:[original.drive];
let tab=HOME_TAB,channel=2,selected=original.id,lastFocus,screen='',editing='',playing='',db=null,queuedFile='',seeking=false,pending=0,revision=-1,paired=false;
let msgTimer,toolsTimer,remoteAddress='',pendingChanges=Promise.resolve(),lastRefresh=0;
const urls=new Map(), covers=new Map(), invalidCovers=new Set(),temporary=new Set();
const rtl=()=>prefs.lang==='he',t=(en,he)=>rtl()?he:en;
const C=n=>data.names[n]||categories[n][rtl()?1:0],ch=n=>t('Channel ','ערוץ ')+pad(n+1);
const item=id=>data.items.find(v=>v.id===id),channelItems=n=>data.items.filter(v=>v.channel===n);
const name=v=>rtl()&&v.heTitle?v.heTitle:v.title;
const favTitle=v=>v.favorite?t('Remove from favorites','הסרה מהמועדפים'):t('Add to favorites','הוספה למועדפים');
const src=v=>v.mp4||v.path||urls.get(v.id);
const driveReady=()=>online&&typeof OrbitDrive!=='undefined'&&OrbitDrive.validKey(OrbitDrive.getKey());
const matchFile=f=>f.name===original.filename||/(?:gumball|גאמבול|גמבול).*(?:s0?1[.\s_-]*e0?1|(?:עונה|season)\s*0?1\D+(?:פרק|episode)\s*0?1)(?:\D|$)/i.test(f.name);
function isGumball(v){return v.id===original.id||(v.published&&v.title===original.title&&v.channel===original.channel)}
function videoLength(v){return v&&(v.duration||v.listedDuration||(v.id===original.id?1347:0))}
function photo(v){if(!v)return '';if(isGumball(v))return 'media/young.webp';if(covers.has(v.id))return covers.get(v.id);if(v.drive&&!invalidCovers.has(v.id))return 'https://drive.google.com/thumbnail?id='+v.drive+'&sz=w1200'+(v.resource?'&resourcekey='+encodeURIComponent(v.resource):'');return ''}
function playPos(v){return v.pos>0&&(!v.duration||v.pos<v.duration-1)?v.pos:0}
function prog(v){return v&&playPos(v)&&v.duration?'<span class="progress"><i style="width:'+Math.min(100,v.pos/v.duration*100)+'%"></i></span>':''}
function tell(m){clearTimeout(msgTimer);$('#toast').textContent=m;$('#toast').hidden=false;msgTimer=setTimeout(()=>$('#toast').hidden=true,3900)}
function titleFor(tabId){return ({playHome:t('Home','בית'),playSaved:t('My library','הספרייה שלי'),all:t('All channels','כל הערוצים'),vod:'VOD',young:'VOD Young',fav:t('Favorites','מועדפים'),history:t('Continue watching','המשך צפייה'),recent:t('Recently added','נוספו לאחרונה')})[tabId]}
const tabs=isPlay?['playHome','all','vod','young','playSaved','fav','history','recent']:['all','vod','young','fav','history','recent'];
let playFilter=-1,seriesState=null,episodeDraft=null,activeEpisodeDraft=null,folderDraft=null;
const seriesKey=v=>v&&(v.series||v.episode)?v.channel+':'+String(v.series||v.title).normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase():null;
const seriesName=v=>rtl()?(v.seriesHe||v.series||v.heTitle||v.title):(v.series||v.title);
const seriesEpisodes=v=>{const key=seriesKey(v);return key?data.items.filter(x=>seriesKey(x)===key).sort((a,b)=>(a.season||1)-(b.season||1)||(a.episode||0)-(b.episode||0)||String(a.title).localeCompare(b.title)):[]};
const seasonOf=v=>Number(v.season)||1;
function seriesCount(a){const n=new Set(a.map(seasonOf)).size;return n+' '+(n===1?t('season','עונה'):t('seasons','עונות'))+' · '+a.length+' '+(a.length===1?t('episode','פרק'):t('episodes','פרקים'))}
function grouped(a){const seen=new Set();return a.filter(v=>{const k=seriesKey(v)||'item:'+v.id;if(seen.has(k))return false;seen.add(k);return true})}
function groupTile(v){const a=seriesEpisodes(v);if(!a.length)return tile(v);const sel=a.some(x=>x.id===selected);
 return '<button class="vcard series-card'+(sel?' selected':'')+'" data-do="series:'+esc(v.id)+'" aria-pressed="'+sel+'"><span class="plate">'+(classic()?classicBrand(v.channel):brand(v.channel))+artFor(v)+'</span><span class="caption"><strong dir="auto">'+esc(seriesName(v))+'</strong><span>'+esc(seriesCount(a))+'</span></span></button>'}
function episodeHeading(v){const prefix=v.episode?t('Episode ','פרק ')+v.episode:t('Episode','פרק');return v.series&&v.title!==v.series?(v.episode?prefix+' · ':'')+name(v):prefix}
function openSeries(v){
 if(!v||!seriesKey(v))return details(v);
 const origin=screen?lastFocus:document.activeElement.dataset.do;
 if(screen)hideDialog(false);
 const a=seriesEpisodes(v);if(!a.length)return;
 seriesState={key:seriesKey(v),season:seasonOf(v),origin:origin||'series:'+v.id};
 selected=v.id;channel=v.channel;paint();window.scrollTo(0,0);focusOn($('.series-page [data-do^="watch:"]')||findAct('seriesBack'));
}
function closeSeries(){
 if(!seriesState)return;const k=seriesState.origin;seriesState=null;paint();window.scrollTo(0,0);restore(k);
}
function renderSeries(){
 const a=data.items.filter(x=>seriesKey(x)===seriesState.key).sort((a,b)=>seasonOf(a)-seasonOf(b)||(a.episode||0)-(b.episode||0));
 if(!a.length){seriesState=null;document.body.classList.remove('series-open');renderShelf();renderHero();return}
 const v=a.find(x=>x.id===selected)||a[0],seasons=[...new Set(a.map(seasonOf))];
 if(!seasons.includes(seriesState.season))seriesState.season=seasons[0];
 const list=a.filter(x=>seasonOf(x)===seriesState.season);
 const resume=a.filter(x=>x.viewed&&!x.ended&&playPos(x)>0).sort((x,y)=>y.viewed-x.viewed)[0];
 $('#shelf').innerHTML='<section class="series-page"><div class="series-head">'+btn('seriesBack','back',t('Back','חזרה'),'btn series-back')+'<div class="series-banner"><div class="series-art">'+(artFor(v)||brand(v.channel))+'</div><div><div class="series-kind">'+esc(C(v.channel))+'</div><h1 dir="auto">'+esc(seriesName(v))+'</h1><p>'+esc(seriesCount(a))+'</p>'+(resume?btn('watch:'+resume.id,'play',t('Resume episode ','המשך פרק ')+(resume.episode||'')):btn('watch:'+a[0].id,'play',t('Start watching','התחלת צפייה')))+'<div class="series-add-actions">'+btn('episodeAdd:'+v.id,'add',t('Add episode','הוספת פרק'),'btn')+'</div></div></div></div><div class="season-list" aria-label="'+esc(t('Seasons','עונות'))+'">'+seasons.map(n=>button('season:'+n,'',t('Season ','עונה ')+n,'season-btn'+(n===seriesState.season?' active':''),t('Season ','עונה ')+n,'aria-pressed="'+(n===seriesState.season)+'"')).join('')+'</div><h2>'+esc(t('Episodes','פרקים'))+'</h2><div class="series-episodes">'+list.map(x=>'<div class="series-episode"><button class="ep-open" data-do="watch:'+esc(x.id)+'"><span class="ep-art">'+(artFor(x)||brand(x.channel))+'</span><span class="ep-copy"><strong dir="auto">'+esc(episodeHeading(x))+'</strong><small>'+esc((videoLength(x)?timecode(videoLength(x))+' · ':'')+(playPos(x)?t('Resume','המשך צפייה'):t('Play episode','ניגון פרק')))+'</small>'+prog(x)+'</span><span class="ep-play">'+icon('play')+'</span></button>'+button('info:'+x.id,'dots',t('Episode details','פרטי פרק'),'roundBtn')+'</div>').join('')+'</div></section>';
}

function episodes(){let a=data.items.slice();if(isPlay&&tab==='vod'&&playFilter>=0)a=a.filter(x=>x.channel===playFilter);if(tab==='fav')a=a.filter(x=>x.favorite);if(tab==='young')a=a.filter(x=>x.channel===2);if(tab==='history')a=a.filter(x=>x.viewed&&!x.ended).sort((a,b)=>b.viewed-a.viewed);if(tab==='recent')a.sort((a,b)=>b.added-a.added);return a}
function current(){let v=item(selected);return v&&v.channel===channel?v:channelItems(channel)[0]}
function meta(v){let a=[];if(v.season)a.push(t('Season ','עונה ')+v.season);if(v.episode)a.push(t('Episode ','פרק ')+v.episode);if(videoLength(v))a.push(timecode(videoLength(v)));if(!src(v)&&v.drive)a.push(driveReady()?t('Drive · Orbit player','Drive · נגן Orbit'):'Google Drive');else a.push(v.mp4?t('Online MP4','MP4 מקוון'):server?t('Home library','ספרייה ביתית'):t('On this device','במכשיר זה'));return a}
function artFor(v){return photo(v)?'<img class="'+(isGumball(v)?'posterCut':'')+'" src="'+esc(photo(v))+'" data-art="'+esc(v.id)+'" alt="" referrerpolicy="no-referrer">':''}
document.addEventListener('error',e=>{const el=e.target;if(el.dataset&&el.dataset.art){invalidCovers.add(el.dataset.art);el.remove()}},true);
function tick(){const el=$('#clock');if(el)el.textContent=new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false})}
function updateTVTitle(){
 if(isPlay)document.title='Orbit Play';else if(online&&isTV)document.title=!screen&&!playing&&tab==='all'?'Orbit Guide':'Orbit TV'
}
function paint(){
 updateTVTitle();
 document.body.classList.toggle('classic',classic());document.body.classList.toggle('series-open',!!seriesState);document.body.classList.toggle('tv-library',!isPlay&&tab==='vod'&&!seriesState&&(online||isTV));
 const d=rtl()?'rtl':'ltr';document.documentElement.lang=prefs.lang;document.documentElement.dir=d;$('#details').dir=d;
 let add=t('Add videos','הוספת סרטונים'),lang=t('עברית','English');
 if(isPlay){document.body.dataset.playView=tab;const heading=$('#playPageHeading');if(heading)heading.textContent=titleFor(tab)||C(channel)}
 $('#top').innerHTML=isPlay?button('search','search',t('Search','חיפוש'),'play-top-icon')+button('add','add',add,'play-top-icon'):button('add','add',add,'addTop',add)+button('language','globe',lang,'',lang,'id="lang"')+'<i class="sep"></i><time dir="ltr" id="clock"></time>';tick();
 const rail=isPlay?[['playHome','play',t('Home','בית')],['all','tv',t('Channels','ערוצים')],['vod','vod','VOD'],['playSaved','heart',t('My library','הספרייה שלי')],['settings','gear',t('Settings','הגדרות')]]:[['search','search',t('Search','חיפוש')],['all','tv',titleFor('all')],['vod','vod','VOD'],['fav','heart',titleFor('fav')],['history','clock',titleFor('history')],['sync','sync',t('TV sync','סנכרון טלוויזיה')],['menu','gear',t('Menu','תפריט')],[],['full','full',t('Full screen','מסך מלא')],['settings','gear',t('Settings','הגדרות')]];
 $('#rail').innerHTML=rail.map(([k,ic,n])=>!k?'<i></i>':button(k,ic,n,k===tab||(k==='vod'&&['young','recent'].includes(tab))||(isPlay&&k==='playSaved'&&['fav','history'].includes(tab))?'active':'')).join('');
 $('#tabs').innerHTML=isPlay?[-1,...categories.map((_,i)=>i)].map(i=>button('playCategory:'+i,'',i===-1?t('All','הכל'):C(i),i===playFilter?'active':'',i===-1?t('All','הכל'):C(i),'aria-pressed="'+(i===playFilter)+'"')).join(''):tabs.map(k=>button(k,'',titleFor(k),k===tab?'active':'',titleFor(k),'aria-pressed="'+(k===tab)+'"')).join('');
 $('#views').innerHTML=button('grid','grid',t('Grid','תצוגת רשת'),prefs.list?'':'active')+button('list','list',t('List','תצוגת רשימה'),prefs.list?'active':'');
 if(classic()){$('#rail').innerHTML=classicRail();$('#tabs').innerHTML=classicNav()}
 renderShelf();renderHero()
}
function renderHero(){
 if(seriesState||document.body.classList.contains('tv-library'))return;
 const v=current(),where=$('#details'), key=channel+':'+(v?v.id:'')+':'+photo(v);
 if($('#art').dataset.key!==key){$('#art').dataset.key=key;$('#art').innerHTML='<div class="fallback">'+brand(channel)+'</div>'+artFor(v)}
 if(classic()){classicHero(v);if(v&&src(v)&&!photo(v))loadCover(v);return}
 let des=v?(seriesKey(v)?[seriesCount(seriesEpisodes(v))]:meta(v)).map(a=>'<span class="'+(a==='Google Drive'?'drive':'')+'">'+(a==='Google Drive'?icon('drive'):'')+esc(a)+'</span>').join('<i class="dot"></i>'):esc(t('Choose videos from your device or Google Drive.','בחרו סרטונים מהמכשיר או מ־Google Drive.'));
 const play=v&&seriesKey(v)?t('View series','לצפייה בסדרה'):v&&playPos(v)?t('Resume','המשך צפייה'):t('Play','ניגון'),add=t('Add videos','הוספת סרטונים');
 where.innerHTML='<div class="eyebrow">'+icon('tv')+'<span>'+esc(ch(channel))+'</span><i class="bar"></i><span class="secondary">'+esc(C(channel))+'</span></div><h1 dir="auto">'+esc(v?(seriesKey(v)?seriesName(v):name(v)):C(channel))+'</h1><div class="meta">'+des+'</div>'+
 '<div class="act">'+(v?button('play','play',play,'primary',play)+button('heart','heart',favTitle(v),'roundBtn'+(v.favorite?' wish':''),'','aria-pressed="'+!!v.favorite+'"')+button('details','dots',t('Video details','פרטי סרטון'),'roundBtn'):button('add','add',add,'primary',add)+button('rename','pen',t('Rename channel','שינוי שם הערוץ'),'roundBtn'))+'</div>';
 if(isPlay&&tab==='playHome'&&grouped(data.items).length>1)where.innerHTML+='<div class="feature-pager">'+button('featuredPrev','back',t('Previous featured video','הסרטון הקודם'),'roundBtn')+button('featuredNext','next',t('Next featured video','הסרטון הבא'),'roundBtn')+'</div>';
 if(v&&src(v)&&!photo(v))loadCover(v);
}
function tile(v,n){
 let vid=!!v,sel=vid?selected===v.id:channel===n, c=vid?v.channel:n;
 let heading=vid?name(v):ch(n), sub=vid?(v.episode?t('Season ','עונה ')+v.season+' · '+t('Episode ','פרק ')+v.episode:C(v.channel)):C(n);
 let key=vid?'video:'+v.id:'channel:'+n;
 const duration=vid&&videoLength(v)?'<span class="time-badge" dir="ltr">'+timecode(videoLength(v))+'</span>':'';
 return '<button class="'+(vid?'vcard':'channel')+(sel?' selected':'')+'" data-do="'+esc(key)+'" aria-pressed="'+sel+'"><span class="plate">'+(classic()?classicBrand(c):brand(c))+(vid?artFor(v):'')+duration+(vid&&v.favorite?'<span class="heartTag">'+icon('heart')+'</span>':'')+prog(vid?v:channelItems(c)[0])+'</span><span class="caption"><strong dir="auto">'+esc(heading)+'</strong><span dir="auto">'+esc(sub)+'</span></span></button>'
}
function mobileSection(title,contents,action='',grid=false){
 if(!contents)return '';
 return '<section class="play-section"><div class="section-head"><h2>'+esc(title)+'</h2>'+(action?button(action,'',t('See all','הצג הכל'),'section-link',t('See all','הצג הכל')):'')+'</div><div class="sgrid '+(grid?'play-category-grid':'play-strip')+'">'+contents+'</div></section>';
}
function renderPlayShelf(){
 const all=data.items.slice(),recent=all.slice().sort((a,b)=>(b.added||0)-(a.added||0)),history=all.filter(v=>v.viewed&&!v.ended).sort((a,b)=>b.viewed-a.viewed),favorites=all.filter(v=>v.favorite);
 const cards=(a,n=12)=>grouped(a).slice(0,n).map(groupTile).join('');
 const sections=[];
 if(tab==='playHome'){
  if(all.length&&!item(selected)){selected=recent[0].id;channel=recent[0].channel}
  if(history.length)sections.push(mobileSection(t('Continue watching','המשך צפייה'),cards(history),'history'));
  if(recent.length)sections.push(mobileSection(t('Latest series & videos','סדרות וסרטונים חדשים'),cards(recent),'recent'));
  sections.push(mobileSection(t('Explore channels','גלו ערוצים'),categories.map((_,i)=>tile(null,i)).join(''),'all',true));
  if(favorites.length)sections.push(mobileSection(t('My favorites','המועדפים שלי'),cards(favorites),'fav'));
 } else {
  if(history.length)sections.push(mobileSection(t('Continue watching','המשך צפייה'),cards(history),'history'));
  if(favorites.length)sections.push(mobileSection(t('My favorites','המועדפים שלי'),cards(favorites),'fav'));
  if(!sections.length)sections.push('<div class="empty"><h2>'+t('Your library is empty','הספרייה ריקה')+'</h2><p>'+t('Save a video or start watching to find it here.','שמרו סרטון או התחילו לצפות כדי למצוא אותו כאן.')+'</p>'+btn('vod','play',t('Browse videos','עיון בסרטונים'))+'</div>');
 }
 $('#shelf').innerHTML=sections.join('');
}
function renderShelf(){
 if(seriesState){renderSeries();return}
 if(isPlay&&(tab==='playHome'||tab==='playSaved')){renderPlayShelf();return}
 let a=episodes();
 if(tab!=='all'&&!groupIds[tab]&&a.length&&!a.some(v=>v.id===selected)){selected=a[0].id;channel=a[0].channel}
 if(tab==='young'&&!a.length){channel=2;selected=''}
 const ids=groupIds[tab]||categories.map((_,i)=>i);
 if(groupIds[tab]&&!ids.includes(channel)){channel=ids[0];selected=(channelItems(channel)[0]||{}).id||''}
 const showingChannels=tab==='all'||groupIds[tab];
 let h=showingChannels?ids.map(i=>tile(null,i)).join(''):grouped(a).map(groupTile).join('');
 let hint=tab==='fav'?t('Select the heart on a video to save it here.','סמנו לב ליד סרטון כדי לשמור אותו כאן.'):tab==='history'?t('Videos you start will appear here.','סרטונים שהתחלתם לצפות בהם יופיעו כאן.'):t('Add your first video to this collection.','הוסיפו את הסרטון הראשון לאוסף הזה.');
 const libraryTitle=tab==='vod'?'<div class="tv-library-heading"><h1>'+esc(t('Series & videos','סדרות וסרטונים'))+'</h1><div class="library-add-actions">'+btn('newSeries','add',t('New series','סדרה חדשה'),'btn')+btn('chooseEpisode','add',t('Add episode','הוספת פרק'),'btn')+(online?btn('driveFolder','folder',t('Import Drive folder','ייבוא תיקיית Drive'),'btn'):'')+'</div></div>':'';
 $('#shelf').innerHTML=libraryTitle+(h?'<div class="sgrid'+(showingChannels?'':' episode-grid')+(prefs.list?' asList':'')+'">'+h+'</div>':'<div class="empty"><h2>'+esc(titleFor(tab))+'</h2><p>'+hint+'</p>'+btn('add','add',t('Add videos','הוספת סרטונים'))+'</div>');
}
function choose(el){
 if(!el||!el.dataset.do)return;
 const [act,key]=el.dataset.do.split(':');
 if(act!=='channel'&&act!=='video'&&act!=='series')return;
 let v=act==='channel'?channelItems(+key)[0]:item(key);if(act!=='channel'&&!v)return;channel=act==='channel'?+key:v.channel;selected=v?v.id:'';
 $$('.sgrid .selected').forEach(e=>{e.classList.remove('selected');e.setAttribute('aria-pressed','false')});el.classList.add('selected');el.setAttribute('aria-pressed','true');renderHero()
}
function findAct(act,scope=document){return Array.from(scope.querySelectorAll('[data-do]')).find(x=>x.dataset.do===act&&x.offsetWidth)}
function focusOn(el){if(el){el.focus({preventScroll:true});el.scrollIntoView({block:'nearest',inline:'nearest'})}}
function restore(k){focusOn(findAct(k)||$('.sgrid .selected')||$('#tabs .active'))}
function gotoTab(k,keep){seriesState=null;tab=k;paint();if(isPlay){window.scrollTo(0,0);return}if(keep)focusOn(findAct(k,$('#tabs')));else focusOn($('.sgrid .selected')||$('#tabs .active'));window.scrollTo(0,0)}
function btn(id,ic,title,classes='btn primary'){return button(id,ic,title,classes,title)}
function opt(id,ic,title,desc='',extra=''){return '<button class="opt '+extra+'" data-do="'+esc(id)+'">'+(ic?icon(ic):'')+'<span><strong>'+esc(title)+'</strong>'+(desc?'<small>'+esc(desc)+'</small>':'')+'</span></button>'}
function linkBtn(url,title){return '<a class="btn" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+icon('link')+'<span>'+esc(title)+'</span></a>'}
function dialog(k,title,body,first){
 if(!screen)lastFocus=document.activeElement.dataset.do;
 screen=k;updateTVTitle();$('#dialog').hidden=false;document.body.classList.add('freeze');
 $('#box').innerHTML='<div class="line"><h2 id="heading">'+esc(title)+'</h2>'+button('dismiss','close',t('Close','סגירה'),'roundBtn')+'</div>'+body;
 $('#box').scrollTop=0;focusOn(first?$('#box '+first):$('#box .opt, #box input, #box .btn')||$('#box button'))
}
function hideDialog(focus=true){if(screen==='pin'&&!paired)return;screen='';updateTVTitle();$('#dialog').hidden=true;$('#box').innerHTML='';if(!playing)document.body.classList.remove('freeze');if(focus)restore(lastFocus)}
function chooser(n,locked=false){return '<label>'+t('Channel','ערוץ')+'<select id="dest"'+(locked?' disabled':'')+'>'+categories.map((_,i)=>'<option value="'+i+'" '+(i===n?'selected':'')+'>'+esc(ch(i)+' · '+C(i))+'</option>').join('')+'</select></label>'}
function formField(label,id,val='',placeholder=''){return '<label>'+esc(label)+'<input type="text" dir="auto" id="'+id+'" value="'+esc(val)+'" placeholder="'+esc(placeholder)+'" maxlength="'+(id==='driveURL'?550:150)+'" autocomplete="off"></label>'}
function row(v){return '<div class="entry">'+opt('watch:'+v.id,v.drive&&!src(v)?'drive':'play',name(v),C(v.channel)+(v.episode?' · S'+v.season+' E'+v.episode:''))+button('info:'+v.id,'dots',t('Video details','פרטי סרטון'),'roundBtn')+'</div>'}
function collection(n){
 const videos=grouped(channelItems(n));if(videos.length===1){seriesKey(videos[0])?openSeries(videos[0]):details(videos[0]);return}if(!videos.length){openAdd(n);return}
 dialog('collection',C(n),'<div class="stack">'+videos.map(v=>seriesKey(v)?opt('series:'+v.id,'vod',seriesName(v),seriesCount(seriesEpisodes(v))):row(v)).join('')+'</div><div class="row">'+btn('add','add',t('Add videos','הוספת סרטונים'))+btn('rename','pen',t('Rename','שינוי שם'),'btn')+'</div>')
}
function openAdd(n=channel){
 episodeDraft=null;activeEpisodeDraft=null;let content=chooser(n)+'<div class="stack">'+opt('newSeries','add',t('New series','סדרה חדשה'),t('Create a series with its first episode','יצירת סדרה עם הפרק הראשון'))+opt('chooseEpisode','add',t('Add episode','הוספת פרק'),t('Choose an existing series','בחרו סדרה קיימת'))+opt('direct','play',t('Direct MP4 link','קישור MP4 ישיר'),t('Best for TV remote playback','מומלץ להפעלה בשלט הטלוויזיה'))+opt('drive','drive',t('Google Drive link','קישור מ־Google Drive'),(online?t('Add a link on this device only','הוספת קישור במכשיר זה בלבד'):t('Paste a video sharing link','הדבקת קישור לשיתוף סרטון')));
 if(online)content+=opt('driveFolder','folder',t('Import Google Drive folder','ייבוא תיקייה מ־Google Drive'),t('Add multiple episodes at once','הוספת מספר פרקים יחד'));
 if(online&&!isTV)content+=opt('publish','sync',t('Publish to TVs','פרסום לטלוויזיות'),t('For the owner · publish a Drive link in the public guide','לבעלי המאגר · פרסום קישור Drive במדריך הציבורי'));
 if(!server&&!isTV)content+=opt('files','file',t('MP4 files','קובצי MP4'),t('Choose one or more videos on this device','בחירת סרטון אחד או יותר מהמכשיר'))+opt('folder','folder',t('Video folder','תיקיית סרטונים'),t('Include videos from subfolders','כולל סרטונים מתיקיות משנה'));
 else if(server)content+=opt('refresh','refresh',t('Scan PC folder','סריקת תיקייה במחשב'),t('Use the folder selected on your PC','השתמשו בתיקייה שנבחרה במחשב'));
 content+='</div><p>'+(isTV&&online?t('Published videos appear automatically. Links you enter here stay on this TV.','סרטונים שפורסמו יופיעו אוטומטית. קישורים שתוסיפו כאן יישארו בטלוויזיה זו.'):isTV&&!server?t('For local videos, connect your PC in TV sync.','לצפייה בסרטונים מקומיים, חברו את המחשב בסנכרון טלוויזיה.'):t(server?'The PC library is shared with paired devices.':'Device imports stay in this browser. For synchronized viewing, use TV sync.',''+(server?'ספריית המחשב משותפת עם מכשירים מקושרים.':'ייבוא מקומי נשמר בדפדפן הזה. לצפייה מסונכרנת בחרו בסנכרון טלוויזיה.')))+'</p>';
 dialog('add',t('Add videos','הוספת סרטונים'),content)
}
function chooseEpisodeSeries(){
 const shows=grouped(data.items.filter(v=>seriesKey(v)));
 dialog('episodeChoose',t('Add episode','הוספת פרק'),shows.length?'<div class="stack">'+shows.map(v=>opt('episodeAdd:'+v.id,'vod',seriesName(v),seriesCount(seriesEpisodes(v)))).join('')+'</div>':'<p>'+t('No series yet. Create one with its first episode.','עדיין אין סדרות. צרו סדרה עם הפרק הראשון.')+'</p>'+btn('newSeries','add',t('New series','סדרה חדשה')));
}
function episodeSources(v=null,n=channel){
 const a=v?seriesEpisodes(v):[],season=v?(seriesState&&seriesState.key===seriesKey(v)?seriesState.season:Math.max(...a.map(seasonOf))):1;
 const next=v?Math.max(0,...a.filter(x=>seasonOf(x)===season).map(x=>Number(x.episode)||0))+1:1;
 episodeDraft={mode:v?'existing':'new',series:v?(v.series||v.title):'',seriesHe:v?(v.seriesHe||(!v.series?v.heTitle:'')):'',channel:v?v.channel:n,season,episode:next};
 const actions=opt('episodeDirect','play',t('Direct MP4 link','קישור MP4 ישיר'))+opt('episodeDrive','drive',t('Google Drive link','קישור Google Drive'))+(online&&!isTV?opt('episodePublish','sync',t('Publish to all devices','פרסום לכל המכשירים'),t('Prepare a public catalog entry','הכנת פריט בקטלוג הציבורי')):'');
 dialog('episodeSource',v?t('Add episode to ','הוספת פרק לסדרה ')+seriesName(v):t('New series','סדרה חדשה'),'<p>'+esc(v?t('Choose the source for the next episode.','בחרו מקור לפרק הבא.'):t('Choose a source for the first episode.','בחרו מקור לפרק הראשון.'))+'</p><div class="stack">'+actions+'</div>');
}
function seriesFields(v={},draft=null){
 const required=!!draft,locked=draft?.mode==='existing';
 const series=locked?'<label>'+esc(t('Series title','שם הסדרה'))+'<input id="seriesTitle" readonly aria-readonly="true" dir="auto" value="'+esc(v.series||'')+'"></label>':formField(required?t('Series title','שם הסדרה'):t('Series title (optional)','שם הסדרה (לא חובה)'),'seriesTitle',v.series||'');
 return series+'<div class="episode-pair">'+formField(t('Season','עונה'),'seriesSeason',v.season||'')+formField(t('Episode','פרק'),'seriesEpisode',v.episode||'')+'</div>'
}
function seriesValues(draft=null,n=channel){
 const series=$('#seriesTitle').value.trim(),s=$('#seriesSeason').value.trim(),e=$('#seriesEpisode').value.trim();
 if([s,e].some(x=>x&&!/^[1-9]\d{0,4}$/.test(x))||(draft&&(!series||!s||!e)))throw Error('fields');
 const result={series,season:s?+s:(e?1:0),episode:e?+e:0};
 if(draft){
  const key=seriesKey({...result,channel:n,title:series}),existing=data.items.filter(v=>seriesKey(v)===key);
  if(draft.mode==='new'&&existing.length)throw Error('exists');
  if(draft.mode==='existing'&&existing.some(v=>seasonOf(v)===result.season&&+v.episode===result.episode))throw Error('duplicate');
  if(draft.seriesHe)result.seriesHe=draft.seriesHe;
 }
 return result
}
function seriesError(err){tell(err.message==='exists'?t('This series already exists. Choose Add episode instead.','הסדרה כבר קיימת. בחרו הוספת פרק.'):err.message==='duplicate'?t('That season and episode number already exists. Choose another.','מספר העונה והפרק כבר קיימים. בחרו מספר אחר.'):t('Enter a series title and positive season and episode numbers.','הזינו שם סדרה ומספרי עונה ופרק חיוביים.'))}
function directForm(n,draft=null){
 activeEpisodeDraft=draft;
 dialog('direct',draft?(draft.mode==='new'?t('New series · first episode','סדרה חדשה · פרק ראשון'):t('Add episode','הוספת פרק')):t('Add direct MP4','הוספת קישור MP4 ישיר'),formField(t('Direct HTTPS MP4 URL','קישור HTTPS ישיר ל־MP4'),'directURL','','https://example.com/video.mp4')+formField(draft?t('Episode title (optional)','שם הפרק (לא חובה)'):t('Title','שם הסרטון'),'videoTitle')+seriesFields(draft||{},draft)+chooser(n,draft?.mode==='existing')+'<p>'+t('Use a publicly accessible direct video URL, not a webpage or Drive preview.','יש להשתמש בקישור ישיר לסרטון, ולא בדף אינטרנט או בתצוגה מקדימה של Drive.')+'</p>'+btn('directSave','add',draft?t('Save episode','שמירת פרק'):t('Add video','הוספת סרטון')),'#directURL')
}
function driveForm(n,draft=null){
 activeEpisodeDraft=draft;
 dialog('drive',draft?(draft.mode==='new'?t('New series · first episode','סדרה חדשה · פרק ראשון'):t('Add episode','הוספת פרק')):t('Add from Google Drive','הוספה מ־Google Drive'),formField(t('Video link','קישור לסרטון'),'driveURL','','https://drive.google.com/file/d/…')+formField(draft?t('Episode title (optional)','שם הפרק (לא חובה)'):t('Title','שם הסרטון'),'videoTitle')+seriesFields(draft||{},draft)+chooser(n,draft?.mode==='existing')+'<p>'+t('Use a link to one video. Each viewer needs permission to open it in Drive.','השתמשו בקישור לסרטון יחיד. נדרשת הרשאת צפייה בקובץ ב־Drive.')+'</p>'+btn('driveSave','add',draft?t('Save episode','שמירת פרק'):t('Add video','הוספת סרטון')),'#driveURL')
}
function afterEpisodeSave(v,draft){
 hideDialog(false);activeEpisodeDraft=null;episodeDraft=null;
 if(draft){tab='vod';if(isPlay)playFilter=-1;seriesState={key:seriesKey(v),season:seasonOf(v),origin:'series:'+v.id};paint();window.scrollTo(0,0);focusOn(findAct('watch:'+v.id,$('#shelf')));tell(t('Episode saved on this device','הפרק נשמר במכשיר זה'))}
 else gotoTab(isTV?HOME_TAB:'all');
}
function driveFolderId(value){
 if(/^[A-Za-z0-9_-]{8,200}$/.test(value))return {id:value,resource:''};
 try{const u=new URL(value);if(u.protocol!=='https:'||u.hostname!=='drive.google.com')return null;const m=u.pathname.match(/\/folders\/([A-Za-z0-9_-]{8,200})(?:\/|$)/);const resource=u.searchParams.get('resourcekey')||'';return m&&(!resource||/^[A-Za-z0-9_-]{1,250}$/.test(resource))?{id:m[1],resource}:null}catch(_){return null}
}
function folderForm(url='',title=''){
 folderDraft=null;
 dialog('driveFolder',t('Import Google Drive folder','ייבוא תיקייה מ־Google Drive'),
  '<p>'+t('Import a folder once, then choose Import & follow to automatically check for new episodes on this device. Other files are ignored.','ייבאו תיקייה פעם אחת ובחרו ייבוא ומעקב כדי לבדוק פרקים חדשים באופן אוטומטי. קבצים אחרים לא ייובאו.')+'</p>'+
  formField(t('Drive folder link or ID','קישור או מזהה תיקיית Drive'),'folderURL',url,'https://drive.google.com/drive/folders/…')+
  formField(t('Series title','שם הסדרה'),'folderSeries',title)+formField(t('Default season','עונת ברירת מחדל'),'folderSeason','1')+chooser(channel)+
  '<p id="folderStatus" role="status"></p><div class="stack">'+btn('folderScan','search',t('Find episodes','חיפוש פרקים'))+(!driveReady()?opt('driveSetup','drive',t('Set up Google Drive API key','הגדרת מפתח Drive API')):'')+'</div>','#folderURL');
}
function folderEpisode(file,series,defaultSeason){
 let stem=String(file.name||'').replace(/\.(mp4|m4v|webm)$/i,'').trim();
 const se=stem.match(/\bS(\d{1,5})[. _-]*E(\d{1,5})\b/i)||stem.match(/\bSeason\s+(\d{1,5})\s*[-._ ]*Episode\s+(\d{1,5})\b/i);
 const ep=stem.match(/\b(?:episode|ep)\s*[._-]?\s*(\d{1,5})\b/i)||stem.match(/^\s*(\d{1,5})(?:[ ._-]|$)/);
 const season=se?+se[1]:defaultSeason,episode=se?+se[2]:ep?+ep[1]:0;
 const named=se||ep;
 let title=named?stem.slice(named.index+named[0].length).replace(/^[ ._:-]+/,'').trim():stem;
 title=title.replace(/\s+-\s+(?:video(?:\s+.*)?|vid|upscaled)$/i,'').trim()||series;
 return {id:'folder-'+file.id,drive:file.id,resource:file.resourceKey||'',series,title,season,episode,filename:file.name};
}
const followedKey='orbit.followed.folders.1';
let followBusy=false;
function followedFolders(){const a=loadStore(followedKey,[]);return Array.isArray(a)?a.filter(x=>x&&/^[A-Za-z0-9_-]{8,200}$/.test(x.id||'')&&typeof x.series==='string').slice(0,30):[]}
function followIgnored(id){return followedFolders().find(x=>x.id===id)?.ignored||[]}
function storeFollowed(a){return storeData(followedKey,a)}
function rememberFolder(d){
 const old=followedFolders(),before=old.find(x=>x.id===d.folder.id);
 return storeFollowed([...old.filter(x=>x.id!==d.folder.id),{id:d.folder.id,resource:d.folder.resource||'',series:d.series,channel:d.channel,season:d.season,ignored:before?.ignored||[],checked:Date.now()}].slice(-30));
}
async function listFolderFiles(f){
  const files=[];let page='',pages=0;
  do{
   const u=new URL('https://www.googleapis.com/drive/v3/files');u.searchParams.set('key',OrbitDrive.getKey());u.searchParams.set('q',"'"+f.id+"' in parents and trashed = false");u.searchParams.set('fields','nextPageToken,files(id,name,mimeType,resourceKey,capabilities(canDownload))');u.searchParams.set('pageSize','100');if(page)u.searchParams.set('pageToken',page);
   const headers={};if(f.resource)headers['X-Goog-Drive-Resource-Keys']=f.id+'/'+f.resource;
   const r=await fetch(u,{headers,credentials:'omit',cache:'no-store',referrerPolicy:'origin',signal:AbortSignal.timeout?AbortSignal.timeout(20000):undefined});
   if(!r.ok)throw Error('access');const result=await r.json();files.push(...(result.files||[]));page=result.nextPageToken||'';if(++pages>20)throw Error('size');
  }while(page);
 return files
}
function planFolderEpisodes(files,series,season,n,ignored=[]){
  const video=files.filter(x=>/^[A-Za-z0-9_-]{8,200}$/.test(x.id||'')&&/^video\//.test(x.mimeType||'')&&/\.(mp4|m4v|webm)$/i.test(x.name||'')&&x.capabilities?.canDownload!==false&&(!x.resourceKey||/^[A-Za-z0-9_-]{1,250}$/.test(x.resourceKey)));
  const parsed=video.map(x=>({...folderEpisode(x,series,season),channel:n,added:Date.now()})).sort((a,b)=>a.season-b.season||(a.episode||Infinity)-(b.episode||Infinity)||a.filename.localeCompare(b.filename,undefined,{numeric:true}));
  const existing=data.items.filter(v=>seriesKey(v)===seriesKey({series,channel:n,title:series,episode:1})),used=new Set(existing.filter(x=>x.episode).map(x=>seasonOf(x)+':'+x.episode)),driveIds=new Set(data.items.map(v=>v.drive).filter(Boolean)),seen=new Set();let next=1;
  const accepted=[];
  for(const v of parsed){if(driveIds.has(v.drive)||seen.has(v.drive)||ignored.includes(v.drive))continue;seen.add(v.drive);if(!v.episode){while(used.has(v.season+':'+next))next++;v.episode=next++;}const key=v.season+':'+v.episode;if(used.has(key))continue;used.add(key);accepted.push(v)}
 return accepted
}
function applyFolderItems(d){let added=[];for(const v of d.items){if(data.items.some(x=>x.drive===v.drive||(seriesKey(x)===seriesKey(v)&&seasonOf(x)===v.season&&+x.episode===v.episode)))continue;if(d.folder)v.followFolder=d.folder.id;data.items.push(v);added.push(v)}if(added.length)saveLocal();return added}
function followedBox(){
 const a=followedFolders();
 dialog('followed',t('Automatic folder sync','סנכרון תיקיות אוטומטי'),'<p>'+t('Folders are private to this device. New episodes are added while browsing; nothing is deleted in Drive.','התיקיות פרטיות למכשיר זה. פרקים חדשים מתווספים בזמן הדפדוף; דבר אינו נמחק ב־Drive.')+'</p><div class="stack">'+a.map(f=>'<div class="entry">'+opt('followNow:'+f.id,'refresh',f.series,f.checked?t('Last checked: ','בדיקה אחרונה: ')+new Date(f.checked).toLocaleString():t('Not checked yet','טרם נבדק'))+button('unfollow:'+f.id,'close',t('Stop following','הפסקת מעקב'),'roundBtn')+'</div>').join('')+opt('driveFolder','folder',t('Follow another folder','מעקב אחר תיקייה נוספת'))+'</div>');
}
async function syncFollowed(manualId=''){
 if(!online||followBusy||(!manualId&&(screen||playing||document.hidden))||!driveReady())return;
 const a=followedFolders().filter(f=>!manualId||f.id===manualId);if(!a.length)return;followBusy=true;let count=0,failed=false;
 try{for(const f of a){
  if(!manualId&&(screen||playing||document.hidden))break;
  try{const files=await listFolderFiles(f);if(!manualId&&(screen||playing||document.hidden))break;
   const current=followedFolders().find(x=>x.id===f.id);if(!current)continue;
   const items=planFolderEpisodes(files,current.series,current.season,current.channel,current.ignored||[]);
   count+=applyFolderItems({items,folder:current}).length;
   storeFollowed(followedFolders().map(x=>x.id===f.id?{...x,checked:Date.now()}:x));
  }catch(_){failed=true}
 }
 if(count){const active=document.activeElement.dataset.do;paint();if(!screen)restore(active||'');tell(t('New folder episodes: ','פרקים חדשים בתיקייה: ')+count)}
 else if(manualId)tell(failed?t('Folder check failed. Check Drive access.','בדיקת התיקייה נכשלה. בדקו הרשאות Drive.'):t('Folder is up to date','התיקייה מעודכנת'));
 if(manualId&&screen==='followed')followedBox();
 }finally{followBusy=false}
}
async function folderScan(){
 if(screen!=='driveFolder')return;
 const f=driveFolderId($('#folderURL').value.trim()),series=$('#folderSeries').value.trim(),season=Number($('#folderSeason').value),n=+$('#dest').value;
 const status=$('#folderStatus');if(!f||!series||!Number.isInteger(season)||season<1||season>99999){status.textContent=t('Enter a folder link, series title and valid season.','הזינו קישור תיקייה, שם סדרה ומספר עונה תקין.');return}
 if(!driveReady()){status.textContent=t('Set up your Google Drive API key first.','תחילה הגדירו מפתח Google Drive API.');return}
 const scan=findAct('folderScan',$('#box'));if(scan.disabled)return;scan.disabled=true;status.textContent=t('Reading file names…','קורא שמות קבצים…');
 try{
  const files=await listFolderFiles(f);
  if(screen!=='driveFolder'||!status.isConnected)return;
  const accepted=planFolderEpisodes(files,series,season,n,followIgnored(f.id));
  folderDraft={series,channel:n,items:accepted,folder:f,season};
  dialog('folderReview',t('Review episodes','בדיקת פרקים'),'<p>'+esc(series)+' · '+accepted.length+' '+t('new episodes ready to import','פרקים חדשים מוכנים לייבוא')+'</p><div class="stack">'+accepted.map(v=>'<div class="opt"><span><strong>'+esc('S'+v.season+' E'+v.episode+' · '+v.title)+'</strong><small>'+esc(v.filename)+'</small></span></div>').join('')+'</div><p>'+esc(String(files.length-accepted.length)+' '+t('other or duplicate files ignored','קבצים אחרים או כפולים לא יובאו'))+'</p><div class="stack">'+btn('folderFollowSave','sync',t('Import & follow','ייבוא ומעקב'))+(accepted.length?btn('folderSave','add',t('Import once','ייבוא חד פעמי'),'btn'):'')+'</div>');
 }catch(_){if(status.isConnected)status.textContent=t('Could not list this folder. Check sharing permissions and your Drive API key.','לא ניתן לקרוא את התיקייה. בדקו הרשאות שיתוף ואת מפתח Drive API.')}
 finally{scan.disabled=false}
}
async function folderSave(follow=false){
 if(!folderDraft||screen!=='folderReview')return;
 const d=folderDraft;folderDraft=null;
 if(follow&&!rememberFolder(d)){tell(t('Could not save folder settings.','לא ניתן לשמור הגדרות תיקייה.'));return}
 const added=applyFolderItems(d);hideDialog(false);
 if(!added.length){tell(follow?t('Folder followed. New episodes will appear automatically.','התיקייה במעקב. פרקים חדשים יופיעו אוטומטית.'):t('No new episodes','אין פרקים חדשים'));return}
 tab='vod';if(isPlay)playFilter=-1;const v=added[0];selected=v.id;channel=v.channel;seriesState={key:seriesKey(v),season:seasonOf(v),origin:'series:'+v.id};paint();window.scrollTo(0,0);focusOn(findAct('seriesBack'));tell(t('Imported ','יובאו ')+added.length+' '+t('episodes','פרקים')+(follow?' · '+t('Following folder','עוקב אחר התיקייה'):''))
}
function details(v){
 if(!v)return;editing=v.id;
 let cover=photo(v),m=meta(v).join(' · '),body='<div class="videoInfo">'+(cover?'<img src="'+esc(cover)+'" data-art="'+v.id+'" alt="">':'')+'<div><h3 dir="auto">'+esc(name(v))+'</h3><p>'+esc(C(v.channel))+'<br>'+esc(m)+'</p><div class="act">'+btn('watch:'+v.id,'play',t('Play','ניגון'))+button('like:'+v.id,'heart',favTitle(v),'roundBtn'+(v.favorite?' wish':''))+'</div></div></div>';
 body+='<div class="stack">'+opt('edit','pen',t('Edit details','עריכת פרטים'));
 if(v.drive){if(online)body+=opt('driveSetup:'+v.id,'drive',t('Drive playback setup','הגדרת ניגון Drive'));if(!server&&!isTV)body+=opt('match','file',t('Link local MP4','קישור לקובץ MP4 מקומי'),t('Use a copy on this device for resume and seeking.','הפעלת עותק מקומי עם אפשרות להמשיך מאותה נקודה.'))}
 if(!server||!v.path)body+=opt('confirm','trash',t('Remove from guide','הסרה מהמדריך'),'','danger');
 dialog('details',t('Video details','פרטי סרטון'),body+'</div>','.primary')
}
function searchBox(){
 dialog('search',t('Search','חיפוש'),'<input id="query" dir="auto" aria-label="'+t('Search','חיפוש')+'" placeholder="'+t('Search videos and channels','חיפוש סרטונים וערוצים')+'"><div class="stack" style="margin-top:1em" id="results"></div>','#query');updateSearch()
}
function updateSearch(){
 const q=$('#query').value.toLowerCase().trim(), includes=a=>String(a||'').toLowerCase().includes(q);
 const a=grouped(data.items.filter(v=>[v.title,v.heTitle,v.series,v.seriesHe,v.filename,C(v.channel),v.episode?'S'+seasonOf(v)+' E'+v.episode:''].some(includes))).map(v=>seriesKey(v)?opt('series:'+v.id,'vod',seriesName(v),seriesCount(seriesEpisodes(v))):row(v));
 if(q)categories.forEach((c,i)=>{if([...c,C(i),ch(i)].some(includes))a.push(opt('go:'+i,'tv',C(i),ch(i)))});
 $('#results').innerHTML=a.join('')||'<p>'+t('No matching videos or channels.','לא נמצאו סרטונים או ערוצים מתאימים.')+'</p>'
}
function ultimateMenu(){
 dialog('menu',t('Orbit TV Menu','תפריט Orbit TV'),'<div class="stack">'+
  opt('home','tv',t('Home & channels','בית וערוצים'),t('Browse your TV guide','עיון במדריך הטלוויזיה'))+
  opt('vod','vod',t('Video on demand','וידאו לפי דרישה'),t('Browse shows and episodes','עיון בתוכניות ובפרקים'))+
  opt('fav','heart',t('Favorites','מועדפים'),t('Your saved videos','הסרטונים השמורים שלך'))+
  opt('history','clock',t('Continue watching','המשך צפייה'),t('Watch recently played videos','צפייה בסרטונים האחרונים'))+
  opt('add','add',t('Add MP4 video','הוספת סרטון MP4'),t('Import a direct MP4 link or local file','ייבוא קישור MP4 ישיר או קובץ מקומי'))+
  opt('sync','sync',t('Check for new episodes','בדיקת פרקים חדשים'))+
  opt('remoteHelp','play',t('Remote controls','שלט רחוק'),t('Playback shortcuts and navigation','קיצורי דרך וניהול הניגון'))+
  opt('settings','gear',t('Settings','הגדרות'))+
  opt('aboutOrbit','tv',t('About Orbit TV','אודות Orbit TV'),t('Ultimate web edition · automatic website updates','מהדורת Ultimate · עדכוני אתר אוטומטיים'))+
 '</div>')
}
function remoteHelp(){
 dialog('remoteHelp',t('Remote control guide','מדריך שלט רחוק'),
 '<p>'+t('Orbit TV Ultimate supports direct MP4 playback with remote controls.','Orbit TV Ultimate תומך בניגון MP4 ישיר באמצעות השלט.')+'</p>'+
 '<div class="stack">'+
 opt('menu','play',t('OK / Play','אישור / ניגון'),t('Play or pause a video','ניגון או השהיית הסרטון'))+
 opt('menu','back',t('Left / Right','שמאלה / ימינה'),t('Skip backward or forward 10 seconds','דילוג 10 שניות אחורה או קדימה'))+
 opt('menu','grid',t('Up / Down','למעלה / למטה'),t('Move between player controls','מעבר בין פקדי הנגן'))+
 opt('menu','close',t('Back','חזרה'),t('Return to the guide','חזרה למדריך'))+
 '</div><p>'+t('Google Drive preview videos use Google’s own player and may not respond to these shortcuts.','סרטוני Google Drive משתמשים בנגן של Google וייתכן שלא יגיבו לקיצורים.')+'</p>')
}
function aboutOrbit(){
 if(isPlay){dialog('aboutOrbit',t('About Orbit Play','אודות Orbit Play'),'<p><strong>Orbit Play</strong></p><p>'+t('The mobile edition of Orbit TV. Watch your shared library, local videos and direct MP4 links. Install it from your browser to your home screen.','מהדורת הנייד של Orbit TV. צפו בספרייה המשותפת, בסרטונים מקומיים ובקישורי MP4. התקינו דרך הדפדפן למסך הבית.')+'</p>');return}
 dialog('aboutOrbit',t('About Orbit TV','אודות Orbit TV'),
 '<p><strong>Orbit TV Ultimate</strong></p><p>'+t('The TV guide, custom MP4 player, favorites, watch history, languages and menus are updated from the Orbit TV website.','מדריך הטלוויזיה, נגן MP4, מועדפים, היסטוריה, שפות ותפריטים מתעדכנים מאתר Orbit TV.')+'</p>'+
 '<p>'+t('App compatibility depends on Android TV, the browser engine and the availability of video links. No app can be guaranteed to work forever.','תאימות האפליקציה תלויה ב־Android TV, בדפדפן ובזמינות קישורי הווידאו. אין הבטחה לפעילות לנצח.')+'</p>'+
 '<div class="stack">'+opt('remoteHelp','play',t('Remote control guide','מדריך שלט רחוק'))+opt('menu','back',t('Back to menu','חזרה לתפריט'))+'</div>')
}
let drivePending='',driveRequest=0;
function driveSetup(v=null,message=''){
 drivePending=v?v.id:'';
 const key=OrbitDrive.getKey();
 dialog('driveSetup',t('Google Drive playback','ניגון Google Drive'),
 '<p>'+t('Use the Orbit player for MP4 files shared with anyone who has the link. Add your Google Drive API key once on this device.','השתמשו בנגן Orbit לקובצי MP4 המשותפים לכל מי שיש לו קישור. הוסיפו מפתח API במכשיר זה.')+'</p>'+
 (message?'<p role="alert">'+esc(message)+'</p>':'')+
 '<label>'+t('Drive API key','מפתח API של Drive')+'<input id="driveAPIKey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr" maxlength="120" value="'+esc(key)+'" placeholder="AIza…"></label>'+
 '<p>'+t('Create an API key in Google Cloud Console, enable Google Drive API, and restrict the key to this website and Drive API. The key stays on your device.','צרו מפתח ב-Google Cloud, הפעילו Drive API והגבילו אותו לאתר זה ול-Drive API. המפתח נשמר במכשיר.')+'</p>'+
 '<div class="stack">'+opt('driveKeySave','play',v?t('Save and play','שמירה וניגון'):t('Save key','שמירת מפתח'))+
 (key?opt('driveKeyRemove','trash',t('Remove saved key','הסרת מפתח')):'')+
 (v?opt('drivePreview:'+v.id,'drive',t('Use Google preview instead','שימוש בתצוגת Google במקום')):'')+'</div>',key?'.opt':'#driveAPIKey')
}
function driveError(e){
 const code=String(e&&e.message||'');
 if(code==='403'||code==='404'||code==='permission')return t('Drive denied access. Check the video sharing and download permissions, and the API key restrictions.','Drive דחה את הגישה. בדקו הרשאות שיתוף והורדה ואת הגבלות המפתח.');
 if(code==='400'||code==='key'||code==='invalid')return t('Check the API key and enable Google Drive API in your Google Cloud project.','בדקו את המפתח והפעילו Drive API בפרויקט Google Cloud.');
 if(code==='format')return t('This Drive file is not a video.','הקובץ אינו סרטון.');
 if(code==='429')return t('Drive request limit reached. Try again later.','הגעתם למגבלת בקשות Drive. נסו מאוחר יותר.');
 if(code==='worker')return t('Close and reopen Orbit TV, then retry. This video needs a resource key.','סגרו ופתחו את Orbit TV ונסו שוב.');
 return t('Could not reach Drive. Check your connection and try again.','לא ניתן להתחבר ל-Drive. בדקו את החיבור ונסו שוב.');
}
async function prepareDrive(v){
 if(!driveReady()){driveSetup(v);return}
 const request=++driveRequest;
 dialog('driveLoading',t('Opening Drive video','פתיחת סרטון Drive'),'<p role="status">'+t('Checking access and video format…','בודקים גישה ופורמט…')+'</p>');
 try{
  const source=await OrbitDrive.prepare(v);
  if(request!==driveRequest||screen!=='driveLoading')return;
  hideDialog(false);playVideo(v,false,source);
 }catch(e){if(request===driveRequest&&screen==='driveLoading')driveSetup(v,driveError(e))}
}
function settings(){
 dialog('settings',t('Settings','הגדרות'),'<div class="stack">'+(online?opt('driveSetup','drive',t('Google Drive playback','ניגון Google Drive'),driveReady()?t('API key saved','מפתח שמור'):t('Set up the custom player','הגדרת הנגן המותאם')):'')+(isPlay?'':opt('skin','grid',classic()?t('Switch to Cinema layout','מעבר לתצוגת קולנוע'):t('Switch to Guide layout','מעבר לתצוגת מדריך'),t('Choose how Orbit TV shows your library.','בחירת תצוגה לספרייה שלכם ב־Orbit TV.')))+opt('reloadInterface','refresh',t('Refresh app interface','רענון ממשק האפליקציה'),t('Load the latest menu without deleting settings','טען את התפריט העדכני ללא מחיקת הגדרות'))+opt('diagnosticPlayback','play',t('Player test','בדיקת נגן'),t('Play a silent test clip','ניגון סרטון בדיקה שקט'))+opt('language','globe',t('Language','שפה'),t('Switch to Hebrew · עברית','מעבר לאנגלית · English'))+opt('autoplay','next',t('Play next local video','ניגון הסרטון המקומי הבא'),prefs.auto?t('On','פעיל'):t('Off','כבוי'))+opt('rename','pen',t('Rename this channel','שינוי שם הערוץ'),C(channel))+opt('sync','sync',t('TV sync','סנכרון טלוויזיה'))+opt('full','full',t('Full screen','מסך מלא'))+(isPlay?'':opt('remoteHelp','play',t('Remote control guide','מדריך שלט רחוק')))+opt('aboutOrbit','tv',isPlay?t('About Orbit Play','אודות Orbit Play'):t('About Orbit TV Ultimate','אודות Orbit TV Ultimate'))+(isPlay?'<a class="opt" href="console.html">'+icon('gear')+'<span><strong>'+t('Developer console','מסוף בדיקות')+'</strong></span></a>':'')+'</div><p>'+(isPlay?t('Tap a video to open it. Playback history and settings stay on this device.','לחצו על סרטון לפתיחתו. היסטוריית צפייה והגדרות נשמרות במכשיר זה.'):t('Use the arrow keys and Enter to browse. Press Back or Esc to return.','עברו עם מקשי החצים ואשרו עם Enter. לחזרה לחצו על Back או Esc.'))+'</p>')
}
function syncBox(){
 if(online){
  let controls=opt('followed','folder',t('Automatic folder sync','סנכרון תיקיות אוטומטי'),followedFolders().length+' '+t('followed folders','תיקיות במעקב'))+opt('checkFeed','refresh',t('Check for new videos','בדיקת סרטונים חדשים'),refreshStatus());
  if(data.hiddenDrives.length)controls+=opt('restoreFeed','vod',t('Show hidden guide videos','הצגת סרטונים מוסתרים'),String(data.hiddenDrives.length));
  if(!isTV)controls+=opt('publish','add',t('Publish to TVs','פרסום לטלוויזיות'),t('For the owner · add a public Drive link','לבעלי המאגר · הוספת קישור Drive ציבורי'))+opt('pcSync','sync',t('Connect to PC library','חיבור לספריית המחשב'));
  dialog('sync',t('TV sync','סנכרון טלוויזיה'),'<p>'+t('Orbit TV checks for published videos when you open the guide and every minute while browsing. Playback is never interrupted.','המדריך בודק אם נוספו סרטונים בפתיחה ובכל דקה בזמן הדפדוף. הצפייה לא תיעצר.')+'</p><div class="stack">'+controls+'</div><p>'+t('Favorites, history and private imports stay on this device.','המועדפים, ההיסטוריה והייבוא הפרטי נשארים במכשיר הזה.')+'</p>');
  return
 }
 pcSyncBox()
}
function pcSyncBox(){
 let body=server?'<p>'+t('Your PC shares video links, favorites and local MP4 watch positions with paired devices. Keep its library window open.','המחשב מסנכרן קישורים, מועדפים ומיקום צפייה בקובצי MP4 מקומיים במכשירים מקושרים. השאירו את חלון הספרייה במחשב פתוח.')+'</p><p dir="ltr">'+esc(remoteAddress)+'</p><div class="stack">'+opt('refresh','refresh',t('Refresh library','רענון הספרייה'))+opt('disconnect','close',t('Unpair this device','ניתוק מכשיר זה'))+'</div>':
 '<p>'+t('For TV sync, use the Orbit TV Home kit on the PC with your MP4s.','לסנכרון עם הטלוויזיה, הפעילו את Orbit TV Home במחשב עם קובצי ה־MP4.')+'</p><p>'+t('1. Run Start Orbit TV.cmd and choose a folder. A synced Google Drive folder works too.','1. הפעילו את Start Orbit TV.cmd ובחרו תיקייה. אפשר לבחור גם תיקיית Google Drive מסונכרנת.')+'</p><p>'+t('2. On the same Wi-Fi, open the address on your TV and enter the PIN shown on the PC.','2. באותה רשת Wi-Fi, פתחו את הכתובת בטלוויזיה והקלידו את הקוד המוצג במחשב.')+'</p><p>'+t('3. Use the PC guide on both devices. This browser’s private imports stay here.','3. השתמשו במדריך של המחשב בשני המכשירים. קבצים שייבאתם לדפדפן זה נשארים כאן.')+'</p><div class="row">'+linkBtn('http://127.0.0.1:8790/',t('Open running PC guide','פתיחת המדריך במחשב'))+'</div>';
 if(isTV&&!server)body='<p>'+t('Enter your PC address to use a shared library on the same Wi-Fi. Start Orbit TV Home on the PC first.', 'הפעילו את Orbit TV Home במחשב והזינו את כתובתו כדי להתחבר דרך אותה רשת ביתית.')+'</p><div class="stack">'+opt('connect','sync',t('Connect to PC','חיבור למחשב'))+'</div>';
 dialog('sync',t('TV sync','סנכרון טלוויזיה'),body+'<p>'+t('Google Drive controls its own player. Use the local MP4 to sync playback position.','הנגן של Google Drive פועל בנפרד. לסנכרון מיקום הצפייה השתמשו ב־MP4 מקומי.')+'</p>')
}

// Keep local files in IndexedDB. The PC version streams directly from the selected directory.
async function openDb(){
 try{db=await new Promise((ok,no)=>{const r=indexedDB.open('OrbitMedia2',1);r.onupgradeneeded=()=>r.result.createObjectStore('media');r.onsuccess=()=>ok(r.result);r.onerror=no;r.onblocked=no})}catch(_){db=null}
}
function dbOp(id,blob){
 return new Promise((ok,no)=>{
  if(!db){no();return}const read=blob===undefined,tx=db.transaction('media',read?'readonly':'readwrite'),s=tx.objectStore('media'),op=read?s.get(id):(blob===null?s.delete(id):s.put(blob,id));
  tx.oncomplete=()=>ok(op.result);tx.onabort=tx.onerror=no
 })
}
function attach(id,file){if(urls.has(id))URL.revokeObjectURL(urls.get(id));urls.set(id,URL.createObjectURL(file));covers.delete(id)}
function newId(){return 'v'+Date.now().toString(36)+Math.random().toString(36).slice(2,11)}
async function addFiles(files,n,target){
 if(server)return;
 let valid=[...files].filter(f=>/\.(mp4|m4v|webm)$/i.test(f.name));if(!valid.length)return tell(t('Choose an MP4 video.','בחרו קובץ MP4.'));
 let first=null,session=false;
 for(const f of valid){
  let v=item(target)||(matchFile(f)&&item(original.id))||data.items.find(x=>x.filename===f.name&&x.bytes===f.size&&x.channel===n);
  if(!v){v={id:newId(),title:f.name.replace(/\.[^.]+$/,'').replace(/_/g,' '),channel:n,added:Date.now()};data.items.push(v)}
  if(!first)first=v;
  v.filename=f.name;v.bytes=f.size;v.local=true;attach(v.id,f);
  if(!server)try{await dbOp(v.id,f);temporary.delete(v.id)}catch(_){temporary.add(v.id);session=true}
  if(target)break
 }
 if(first){seriesState=null;tab='all';selected=first.id;channel=first.channel;saveLocal();paint();restore('channel:'+channel)}
 tell(session?t('Browser storage is full or unavailable. Keep this tab open to play these files.','אחסון הדפדפן מלא או לא זמין. השאירו לשונית זו פתוחה לצפייה.'):t('Added to ','נוסף אל ')+C(channel))
}
const extracting=new Set();
function loadCover(v){
 if(extracting.has(v.id)||!src(v)||photo(v))return;
 extracting.add(v.id);let a=document.createElement('video');a.muted=true;a.playsInline=true;a.preload='metadata';
 let timer=setTimeout(end,15000);
 function end(){clearTimeout(timer);a.onloadedmetadata=a.onerror=a.onseeked=null;a.removeAttribute('src');a.load()}
 a.onloadedmetadata=()=>{if(isFinite(a.duration)&&a.duration>0){v.duration=a.duration;a.currentTime=Math.min(16,a.duration*.17)}else end()};
 a.onseeked=()=>{try{let c=document.createElement('canvas');c.width=880;c.height=Math.max(1,Math.min(1320,Math.round(c.width*a.videoHeight/a.videoWidth)));c.getContext('2d').drawImage(a,0,0,c.width,c.height);covers.set(v.id,c.toDataURL('image/jpeg',.8));if(current()===v&&!playing&&!screen)renderHero();const slot=findAct('video:'+v.id);if(slot&&!slot.querySelector('img'))slot.querySelector('.plate').insertAdjacentHTML('beforeend',artFor(v))}catch(_){}end()};a.onerror=end;a.src=src(v)
}
function saveLocal(){
 if(server)return;
 const items=data.items.filter(v=>!temporary.has(v.id)||v.drive).map(v=>temporary.has(v.id)?{...v,local:false}:v);
 if(!storeData(stateKey,{items,names:data.names,hiddenDrives:data.hiddenDrives}))tell(t('This browser cannot save changes.','הדפדפן אינו יכול לשמור שינויים.'))
}
async function request(path,body){
 const r=await fetch('/api/'+path,{cache:'no-store',method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 if(r.status===401){paired=false;if(playing)closePlayer(false);if(screen!=='pin')pinDialog();throw new Error('pair')}
 if(!r.ok)throw new Error(String(r.status));return r.json()
}
async function refresh(force=false){
 if(!server||(!force&&(pending||screen||playing)))return;
 try{const seq=++lastRefresh;const next=await request('list?rev='+(force?-1:revision));if(seq!==lastRefresh||(!force&&(pending||playing||screen||!next.items)))return;
  if(!next.items)return;
  const key=document.activeElement.dataset.do;paired=true;revision=next.rev;data=next;remoteAddress=next.address;
  if(screen==='pin'){location.reload();return}
  paint();if(key&&findAct(key))focusOn(findAct(key));else if(!screen)focusOn($('.sgrid .selected')||$('#tabs .active'))
 }catch(e){if(e.message!=='pair'&&force)tell(t('Cannot reach the PC library.','אין חיבור לספריית המחשב.'))}
}
function save(change){
 if(!server){saveLocal();return Promise.resolve()}
 pending++;lastRefresh++;
 pendingChanges=pendingChanges.then(()=>request('change',change)).then(()=>{revision=-1}).catch(e=>{if(e.message!=='pair')tell(t('Sync failed. Check the PC connection.','הסנכרון נכשל. בדקו את החיבור למחשב.'))}).finally(()=>pending--);
 return pendingChanges
}
function change(v,fields){Object.assign(v,fields);return save({id:v.id,fields})}
function pinDialog(){
 let nums=['1','2','3','4','5','6','7','8','9','⌫','0','OK'];
 dialog('pin',t('Pair with your PC','חיבור למחשב'),'<p>'+t('Enter the six digits shown by Orbit TV Home.','הקלידו את שש הספרות המוצגות במחשב.')+'</p><div id="code">––––––</div><div class="numPad" dir="ltr">'+nums.map(x=>btn('pin:'+x,null,x,'digit')).join('')+'</div>','.digit');
 $('#box .roundBtn').hidden=true;$('#code').dataset.val=''
}
async function pinDigit(x){
 const el=$('#code');if(!el)return;let pin=el.dataset.val||'';
 if(x==='⌫')pin=pin.slice(0,-1);else if(/^\d$/.test(x))pin=(pin+x).slice(0,6);
 el.dataset.val=pin;el.textContent=pin.padEnd(6,'–');
 if(pin.length===6&&!el.busy){el.busy=true;try{await request('pair',{pin});await refresh(true)}catch(e){el.dataset.val='';el.textContent='––––––';tell(e.message==='429'?t('Wait a minute, then try again.','המתינו דקה ונסו שוב.'):t('Check the PIN on the PC.','בדקו את הקוד במחשב.'))}el.busy=false}
}
let lastSent=0,playSession=0;
function remember(ended=false){
 let v=item(playing),p=$('#localVideo');
 if(!v||!p||!isFinite(p.duration)||p.duration<=0)return;
 let pos=ended?0:p.currentTime;if(!ended&&pos<.2)return;
 change(v,{pos,duration:p.duration,ended,viewed:Date.now()});lastSent=Date.now()
}
function closePlayer(record=true){
 if(!playing)return;
 const previous=playing;if(record)remember();
 let p=$('#localVideo');playing='';playSession++;clearTimeout(toolsTimer);
 if(p){p.onpause=p.onended=p.ontimeupdate=p.onerror=null;p.pause();p.removeAttribute('src');p.load()}
 if(typeof OrbitDrive!=='undefined')OrbitDrive.clear();
 $('#player').innerHTML='';$('#player').className='';$('#player').hidden=true;document.body.classList.remove('freeze');paint();if(seriesState){const v=item(previous);if(v&&seriesKey(v)===seriesState.key&&seasonOf(v)!==seriesState.season){seriesState.season=seasonOf(v);renderSeries()}restore('watch:'+previous)}else restore(tab==='all'?'channel:'+channel:seriesKey(item(selected))?'series:'+selected:'video:'+selected);if(online)checkCatalog()
}
function playerTime(n){if(!Number.isFinite(n))return '--:--';return timecode(Math.max(0,Math.floor(n)))}
function updatePlayerUI(){
 const p=$('#localVideo');if(!p)return;
 const slider=$('#playScrub');if(slider&&Number.isFinite(p.duration)&&p.duration>0){slider.max=String(p.duration);if(!slider.dataset.dragging)slider.value=String(p.currentTime);slider.disabled=false;}
 const toggle=$('[data-do="pause"]',$('#player')),fill=$('#seekFill'),clock=$('#playClock'),seek=$('#seekBar');
 if(toggle){toggle.textContent=p.paused?'▶':'❚❚';toggle.setAttribute('aria-label',p.paused?t('Play','ניגון'):t('Pause','השהיה'))}
 if(fill)fill.style.width=(Number.isFinite(p.duration)&&p.duration>0?Math.min(100,p.currentTime/p.duration*100):0)+'%';
 if(clock)clock.textContent=playerTime(p.currentTime)+' / '+playerTime(p.duration);
 if(seek)seek.setAttribute('aria-valuenow',String(Math.floor(p.currentTime||0)));
}
function seekPlayer(delta){const p=$('#localVideo');if(p&&Number.isFinite(p.duration)){p.currentTime=Math.max(0,Math.min(p.duration,p.currentTime+delta));updatePlayerUI();showTools()}}
function showTools(){
 const box=$('#player');box.classList.remove('theater');updatePlayerUI();clearTimeout(toolsTimer);
 const p=$('#localVideo');if(p&&!p.paused)toolsTimer=setTimeout(()=>{if(!p.paused&&!box.contains(document.activeElement))box.classList.add('theater')},4500)
}
function playVideo(v,preview=false,driveSource=''){
 if(!v)return;if(playing)closePlayer();if(screen)hideDialog(false);
 if(online&&v.drive&&!src(v)&&!preview&&!driveSource){prepareDrive(v);return}
 const diagnostic=!!v.diagnostic;if(!diagnostic){selected=v.id;channel=v.channel}const source=driveSource||src(v);
 if(!source&&!v.drive){queuedFile=v.id;$('#pick').multiple=false;$('#pick').click();return}
 playing=v.id;updateTVTitle();const seq=++playSession;if(!diagnostic)change(v,{viewed:Date.now(),ended:false});
 const box=$('#player');box.hidden=false;document.body.classList.add('freeze');
 const q=diagnostic?[]:seriesKey(v)?seriesEpisodes(v):channelItems(channel).filter(x=>!seriesKey(x)),more=q.indexOf(v)>=0&&q.indexOf(v)<q.length-1;
 box.innerHTML='<div class="toolbar">'+button('back','close',t('Back to guide','חזרה למדריך'),'roundBtn')+'<b dir="auto">'+esc(name(v))+'</b>'+
 (more?button('next','next',t('Next video','הסרטון הבא'),'roundBtn'):'')+(diagnostic?'':button('playerHeart','heart',favTitle(v),'roundBtn'+(v.favorite?' wish':'')))+button('full','full',t('Full screen','מסך מלא'),'roundBtn')+'</div>';
 if(source){
  box.classList.add('custom-player');
  const p=document.createElement('video');p.controls=false;p.autoplay=true;p.playsInline=true;if(diagnostic)p.muted=true;p.id='localVideo';p.tabIndex=-1;
  p.onloadedmetadata=()=>{if(playPos(v)>0&&v.pos<p.duration-1)p.currentTime=v.pos};
  p.ontimeupdate=()=>{updatePlayerUI();if(!p.paused&&Date.now()-lastSent>5000)remember()};
  p.onplay=showTools;p.onpause=()=>{if(!p.ended)remember();showTools()};
  p.onended=()=>{remember(true);let n=q[q.indexOf(v)+1];closePlayer(false);if(n&&prefs.auto&&(src(n)||(n.drive&&driveReady())))playVideo(n)};
  p.onerror=()=>{if(seq!==playSession)return;closePlayer(false);if(driveSource){driveSetup(v,t('Drive access was checked, but this device could not stream the video. Check its format and sharing permissions.','הגישה נבדקה אך המכשיר לא הצליח לנגן את הסרטון. בדקו פורמט והרשאות.'));return}tell(t('This device could not play that file. Check the connection or video format.','לא ניתן לנגן את הקובץ. בדקו את החיבור או את פורמט הסרטון.'))};
  box.appendChild(p);
  const controls=document.createElement('div');controls.className='orbit-controls';
  controls.innerHTML=(isPlay?'<input type="range" id="playScrub" min="0" max="1" step="0.1" value="0" disabled aria-label="'+esc(t('Seek video','דילוג בסרטון'))+'">':'<div class="orbit-seek" id="seekBar" role="progressbar" aria-label="Playback progress" aria-valuemin="0" aria-valuenow="0"><i id="seekFill"></i></div>')+'<div class="orbit-actions">'+
   button('rewind','back',t('Back 10 seconds','אחורה 10 שניות'),'orbit-action')+
   button('pause','play',t('Play or pause','ניגון או השהיה'),'orbit-action orbit-toggle')+
   button('forward','next',t('Forward 10 seconds','קדימה 10 שניות'),'orbit-action')+
   '<span id="playClock" dir="ltr">00:00 / --:--</span></div>';
  box.appendChild(controls);
  if(isPlay){
   const scrub=$('#playScrub');scrub.addEventListener('pointerdown',()=>{scrub.dataset.dragging='1'});
   scrub.addEventListener('input',()=>{if(Number.isFinite(p.duration))p.currentTime=Number(scrub.value)});
   for(const ev of ['change','pointerup','pointercancel','blur'])scrub.addEventListener(ev,()=>{delete scrub.dataset.dragging;updatePlayerUI()});
   p.addEventListener('click',()=>{if(box.classList.remove&&box.classList.contains('screen-fill')){box.classList.remove('screen-fill');showTools();return}p.paused?p.play().catch(()=>{}):p.pause();showTools()});
  }
  p.src=source;
  focusOn(findAct('pause',box));p.play().catch(()=>{if(seq===playSession)showTools()})
 }else{
  const stage=document.createElement('div');
  stage.className='drive-stage';
  const f=document.createElement('iframe');
  // Keep Drive playback inside Orbit, including when the pop-out gets keyboard focus.
  f.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation');
  f.setAttribute('allow','autoplay; fullscreen; encrypted-media; picture-in-picture');
  f.title=name(v);f.allowFullscreen=true;
  f.src='https://drive.google.com/file/d/'+v.drive+'/preview'+(v.resource?'?resourcekey='+encodeURIComponent(v.resource):'');
  stage.appendChild(f);box.appendChild(stage);f.focus()
 }
}
function toggleFull(){
 if(isPlay&&playing){$('#player').classList.toggle('screen-fill');showTools();return}
 if(isTV&&online&&playing){
  const p=$('#player');p.classList.toggle('screen-fill');const frame=p.querySelector('iframe');if(frame)frame.focus();return
 }
 try{const x=document.fullscreenElement||document.webkitFullscreenElement;
  const p=x?(document.exitFullscreen||document.webkitExitFullscreen).call(document):(document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen).call(document.documentElement);
  if(p&&p.catch)p.catch(()=>tell(t('Full screen is unavailable in this window.','אין תמיכה במסך מלא בחלון זה.')))
 }catch(_){tell(t('Use your device’s full-screen control.','השתמשו באפשרות המסך המלא במכשיר.'))}
}
async function handle(action,trigger){
 const [k,id]=action.split(':');if(screen==='pin'&&k!=='pin')return;
 if(tabs.includes(k)||groupIds[k]){if(isPlay&&k==='vod')playFilter=-1;gotoTab(k,trigger&&trigger.parentElement.id==='tabs');return}
 switch(k){
 case 'playCategory':playFilter=+id;gotoTab('vod',false);break;
 case 'featuredPrev':case 'featuredNext':{const a=grouped(data.items);if(!a.length)break;const i=a.findIndex(v=>v.id===selected||(seriesKey(v)&&seriesKey(v)===seriesKey(item(selected)))),v=a[(i+(k==='featuredNext'?1:a.length-1))%a.length];selected=v.id;channel=v.channel;renderShelf();renderHero();focusOn(findAct(k));break}
 case 'pin':return pinDigit(id);
 case 'openChannel':collection(channel);break;
 case 'mode':prefs.list=!prefs.list;storeData('orbit.settings.2',prefs);paint();restore('mode');break;
 case 'skin':prefs.skin=classic()?'orbit':'guide';prefs.list=false;storeData('orbit.settings.2',prefs);hideDialog(false);gotoTab(HOME_TAB);break;
 case 'home':channel=2;selected=(channelItems(2)[0]||{}).id||'';gotoTab(HOME_TAB);break;
 case 'language':{const settingsOpen=screen==='settings';prefs.lang=rtl()?'en':'he';storeData('orbit.settings.2',prefs);paint();if(settingsOpen)settings();else restore('language');break}
 case 'grid':case 'list':prefs.list=k==='list';storeData('orbit.settings.2',prefs);paint();restore(k);break;
 case 'channel':choose(trigger);collection(+id);break;
 case 'go':hideDialog(false);channel=+id;selected=(channelItems(channel)[0]||{}).id||'';gotoTab('all');break;
 case 'series':openSeries(item(id));break;
 case 'seriesBack':closeSeries();break;
 case 'season':if(seriesState){seriesState.season=+id;renderSeries();focusOn(findAct('season:'+id))}break;
 case 'video':choose(trigger);details(item(id));break;
 case 'add':openAdd();break;
 case 'driveFolder':folderForm();break;
 case 'folderScan':await folderScan();break;
 case 'folderSave':await folderSave();break;
 case 'folderFollowSave':await folderSave(true);break;
 case 'followed':followedBox();break;
 case 'followNow':await syncFollowed(id);break;
 case 'unfollow':storeFollowed(followedFolders().filter(f=>f.id!==id));followedBox();break;
 case 'newSeries':episodeSources(null,$('#dest')?+$('#dest').value:channel);break;
 case 'chooseEpisode':chooseEpisodeSeries();break;
 case 'episodeAdd':{const v=item(id);if(v&&seriesKey(v))episodeSources(v);break}
 case 'episodeDirect':if(episodeDraft)directForm(episodeDraft.channel,episodeDraft);break;
 case 'episodeDrive':if(episodeDraft)driveForm(episodeDraft.channel,episodeDraft);break;
 case 'episodePublish':if(episodeDraft)publishForm(episodeDraft.channel,episodeDraft);break;
 case 'publish':publishForm($('#dest')?+$('#dest').value:channel);break;
 case 'prepare':preparePublish();break;
 case 'copyLine':await copyLine();break;
 case 'pcSync':pcSyncBox();break;
 case 'restoreFeed':data.hiddenDrives=[];saveLocal();hideDialog();await checkCatalog(true);break;
 case 'checkFeed':hideDialog();await checkCatalog(true);break;
 case 'files':case 'folder':channel=+$('#dest').value;queuedFile='';$('#pick').multiple=true;hideDialog(false);$(k==='files'?'#pick':'#folder').click();break;
 case 'match':queuedFile=editing;$('#pick').multiple=false;hideDialog(false);$('#pick').click();break;
 case 'direct':directForm(+$('#dest').value);break;
 case 'directSave':{
  const url=$('#directURL').value.trim();let u;try{u=new URL(url)}catch(_){tell(t('Enter a valid video URL.','הזינו קישור תקין.'));return}
  if(u.protocol!=='https:'||!(/\.mp4(?:$|[?#])/i.test(url)||/\.m4v(?:$|[?#])/i.test(url))){tell(t('Use a direct HTTPS MP4 or M4V link.','יש להשתמש בקישור HTTPS ישיר ל־MP4 או M4V.'));return}
  const draft=activeEpisodeDraft;let series;try{series=seriesValues(draft,+$('#dest').value)}catch(err){return seriesError(err)}
  const v={...series,title:$('#videoTitle').value.trim()||series.series||t('MP4 video','סרטון MP4'),channel:+$('#dest').value,id:newId(),mp4:url,added:Date.now()};
  data.items.push(v);await save({add:v});channel=v.channel;selected=v.id;afterEpisodeSave(v,draft);break}
 case 'driveSetup':driveSetup(id?item(id):null);break;
 case 'driveKeySave':{
  const key=$('#driveAPIKey').value.trim(),v=item(drivePending);
  if(!OrbitDrive.validKey(key)){tell(t('Enter a valid Google Cloud API key.','הזינו מפתח Google Cloud תקין.'));return}
  try{OrbitDrive.setKey(key)}catch(_){tell(t('Could not save the key on this device.','לא ניתן לשמור את המפתח.'));return}
  hideDialog(false);paint();if(v)playVideo(v);else settings();break}
 case 'driveKeyRemove':{OrbitDrive.setKey('');driveSetup(item(drivePending));break}
 case 'drivePreview':playVideo(item(id),true);break;
 case 'drive':driveForm(+$('#dest').value);break;
 case 'driveSave':{
  const url=$('#driveURL').value.trim(),d=driveId(url);if(!d){tell(t('Paste a Google Drive video link.','הדביקו קישור לסרטון ב־Google Drive.'));return}
  const clone=data.items.find(v=>v.drive===d);if(clone){details(clone);return}
  const draft=activeEpisodeDraft;let series;try{series=seriesValues(draft,+$('#dest').value)}catch(err){return seriesError(err)}
  const title=$('#videoTitle').value.trim()||series.series||t('Drive video ','סרטון Drive ')+(data.items.length+1);
  const v={...series,title,channel:+$('#dest').value,id:newId(),drive:d,resource:new URL(url).searchParams.get('resourcekey')||'',added:Date.now()};
  if(online)data.hiddenDrives=data.hiddenDrives.filter(id=>id!==d);if(d===original.drive)Object.assign(v,original);data.items.push(v);await save({add:v});channel=v.channel;selected=v.id;afterEpisodeSave(v,draft);break}
 case 'play':{const v=current();if(seriesKey(v))openSeries(v);else playVideo(v);break}
 case 'watch':playVideo(item(id));break;
 case 'playerHeart':case 'heart':case 'like':{
  const v=k==='like'?item(id):k==='playerHeart'?item(playing):current();if(!v)break;change(v,{favorite:!v.favorite});
  if(k==='playerHeart'){trigger.classList.toggle('wish',!!v.favorite);trigger.setAttribute('aria-label',favTitle(v));trigger.title=favTitle(v)}else{paint();if(k==='like')details(v);else restore('heart')}
  tell(v.favorite?t('Saved to favorites','נוסף למועדפים'):t('Removed from favorites','הוסר מהמועדפים'));break}
 case 'details':{const v=current();if(seriesKey(v))openSeries(v);else details(v);break}
 case 'info':details(item(id));break;
 case 'menu':ultimateMenu();break;
 case 'remoteHelp':remoteHelp();break;
 case 'aboutOrbit':aboutOrbit();break;
 case 'settings':settings();break;
 case 'reloadInterface':refreshInterface();break;
 case 'diagnosticPlayback':playVideo({id:'orbit-diagnostic-clip',channel,title:t('Orbit test clip','סרטון בדיקה Orbit'),mp4:new URL('test-media/orbit-test.mp4',location.href).href,diagnostic:true});break;
 case 'autoplay':prefs.auto=!prefs.auto;storeData('orbit.settings.2',prefs);settings();focusOn(findAct('autoplay'));break;
 case 'rename':dialog('rename',t('Rename channel','שינוי שם הערוץ'),formField(ch(channel),'renameInput',C(channel))+btn('applyName','check',t('Save','שמירה')),'#renameInput');break;
 case 'applyName':{let s=$('#renameInput').value.trim().slice(0,40);data.names[channel]=s;save({rename:channel,name:s});paint();hideDialog();break}
 case 'edit':{let v=item(editing);dialog('edit',t('Edit details','עריכת פרטים'),formField(t('Title','שם באנגלית'),'titleEn',v.title)+formField(t('Hebrew title','שם בעברית'),'titleHe',v.heTitle)+seriesFields(v)+chooser(v.channel)+btn('applyEdit','check',t('Save','שמירה')),'#titleEn');break}
 case 'applyEdit':{let v=item(editing);let series;try{series=seriesValues()}catch(_){return tell(t('Enter positive season and episode numbers.','הזינו מספרי עונה ופרק חיוביים.'))}if(online&&(v.published||v.id===original.id))v.personalEdit=true;channel=+$('#dest').value;selected=v.id;change(v,{...series,channel,title:$('#titleEn').value.trim()||v.title,heTitle:$('#titleHe').value.trim()});hideDialog(false);if(seriesState&&seriesKey(v)===seriesState.key){paint();restore('watch:'+v.id)}else gotoTab('all');break}
 case 'confirm':dialog('confirm',t('Remove from guide?','להסיר מהמדריך?'),'<p>'+t('The original file stays on the computer or in Drive.','הקובץ המקורי נשאר במחשב או ב־Drive.')+'</p><div class="row">'+btn('dismiss',null,t('Cancel','ביטול'),'btn')+btn('remove','trash',t('Remove','הסרה'))+'</div>');break;
 case 'remove':{let id=editing,v=item(id);if(v&&v.drive)storeFollowed(followedFolders().map(f=>f.id===v.followFolder?{...f,ignored:[...new Set([...(f.ignored||[]),v.drive])]}:f));if(online&&v&&v.drive&&(v.published||v.id===original.id))data.hiddenDrives.push(v.drive);data.items=data.items.filter(v=>v.id!==id);if(urls.has(id)){URL.revokeObjectURL(urls.get(id));urls.delete(id)}if(!server)dbOp(id,null).catch(()=>{});save({remove:id});hideDialog(false);gotoTab('all');break}
 case 'sync':syncBox();break;
 case 'connect':location.href='connect.html';break;
 case 'refresh':hideDialog(false);await refresh(true);break;
 case 'disconnect':await request('logout',{});if(location.search.includes('orbitTV=1'))history.back();else location.reload();break;
 case 'full':if(screen)hideDialog();toggleFull();break;
 case 'back':closePlayer();break;
 case 'pause':{const p=$('#localVideo');if(p){p.paused?p.play().catch(()=>{}):p.pause();showTools()}break}
 case 'rewind':seekPlayer(-10);break;
 case 'forward':seekPlayer(10);break;
 case 'next':{let currentVideo=item(playing);let q=seriesKey(currentVideo)?seriesEpisodes(currentVideo):channelItems(channel).filter(x=>!seriesKey(x));let v=q[q.findIndex(x=>x.id===playing)+1];if(v)playVideo(v);break}
 case 'search':searchBox();break;
 case 'dismiss':hideDialog();break
 }
}


function back(){
 if(screen){if(screen==='pin')return false;hideDialog();return true}
 if(playing){if($('#player').classList.contains('screen-fill')){$('#player').classList.remove('screen-fill');return true}closePlayer();return true}
 if(seriesState){closeSeries();return true}
 if(tab!==HOME_TAB){gotoTab(HOME_TAB);return true}
 return false
}
function spatial(key){
 const root=screen?$('#box'):playing?$('#player'):document,active=document.activeElement;
 let nodes=Array.from(root.querySelectorAll('button,a,input,select,video,iframe')).filter(x=>x.offsetWidth&&x.offsetHeight&&!x.disabled);
 if(!nodes.includes(active)){focusOn(nodes.find(x=>x.classList.contains('selected'))||nodes[0]);return}
 const h=key==='ArrowRight'||key==='ArrowLeft',sign=key==='ArrowRight'||key==='ArrowDown'?1:-1;
 const a=active.getBoundingClientRect(),ax=a.left+a.width/2,ay=a.top+a.height/2;
 let best=null,bestScore=1e8;
 for(const b of nodes){if(b===active)continue;const r=b.getBoundingClientRect(),x=r.left+r.width/2-ax,y=r.top+r.height/2-ay;
  let forward=(h?x:y)*sign;if(forward<5)continue;
  const cross=h?Math.abs(y):Math.abs(x);
  let score=forward+cross*2.7;
  if(h&&active.closest('.sgrid')&&b.closest('.sgrid')&&cross>10)continue;
  if(!h&&active.closest('.sgrid')&&b.closest('.sgrid')&&cross>10)score+=1000;
  if(!h&&active.closest('#rail')&&!b.closest('#rail'))continue;
  if(score<bestScore){bestScore=score;best=b}
 }
 if(best)focusOn(best)
}
document.addEventListener('click',e=>{
 if(e.target===$('#dialog'))return hideDialog();
 const b=e.target.closest('[data-do]');if(!b)return;
 handle(b.dataset.do,b).catch(()=>tell(t('That action could not be completed.','לא ניתן להשלים את הפעולה.')))
});
document.addEventListener('focusin',e=>{if(e.target.matches('.sgrid button'))choose(e.target)});
document.addEventListener('pointerdown',()=>document.body.classList.remove('remote'));
document.addEventListener('input',e=>{if(e.target.id==='query')updateSearch()});
for(const selector of ['#pick','#folder'])$(selector).onchange=e=>{const a=Array.from(e.target.files);e.target.value='';addFiles(a,channel,queuedFile);queuedFile=''};
window.addEventListener('dragover',e=>{if(!server)e.preventDefault()});
window.addEventListener('drop',e=>{e.preventDefault();if(!server&&!playing&&!screen)addFiles(e.dataTransfer.files,channel,'')});
$('#player').addEventListener('mousemove',showTools);$('#player').addEventListener('touchstart',showTools,{passive:true});
window.addEventListener('pagehide',()=>{if(playing)remember()});document.addEventListener('visibilitychange',()=>{if(document.hidden)remember();else refresh()});
document.addEventListener('keydown',e=>{
 let k=e.key||'',act=document.activeElement,typing=act.matches('input,textarea');
 if(screen==='pin'&&(/^\d$/.test(k)||k==='Backspace')){e.preventDefault();pinDigit(k==='Backspace'?'⌫':k);return}
 if(k==='Escape'||k==='BrowserBack'||e.keyCode===10009||(!typing&&k==='Backspace')||e.keyCode===461){if(back())e.preventDefault();else if(e.keyCode===10009){if(location.search.includes('orbitTV=1'))history.back();else if(window.tizen)window.tizen.application.getCurrentApplication().exit()}return}
 if(k==='Enter'&&typing){const cmd={rename:'applyName',drive:'driveSave',edit:'applyEdit',publish:'prepare',direct:'directSave',driveSetup:'driveKeySave'}[screen];if(cmd){e.preventDefault();handle(cmd)}else if(screen==='search'){e.preventDefault();focusOn($('#results button'))}return}
 if(typing&&(k==='ArrowRight'||k==='ArrowLeft'||k===' '))return;
 if(act.tagName==='SELECT'&&!['ArrowLeft','ArrowRight'].includes(k))return;
 if(!screen&&!playing&&!typing&&String(k).toLowerCase()==='l'){e.preventDefault();handle('language');return}
 if(!screen&&!playing&&!typing&&k==='/'){e.preventDefault();searchBox();return}
 if(playing){
  const p=$('#localVideo');showTools();
  if(p){
   if(['MediaPlayPause','MediaPlay','MediaPause',' '].includes(k)||e.keyCode===85){
    e.preventDefault();if(k==='MediaPlay')p.play().catch(()=>{});else if(k==='MediaPause')p.pause();else p.paused?p.play().catch(()=>{}):p.pause();return
   }
   if((k==='Enter'||e.keyCode===13||e.keyCode===23)&&(!act.closest('.toolbar,.orbit-controls')||act.dataset.do==='pause')){e.preventDefault();p.paused?p.play().catch(()=>{}):p.pause();return}
   if(k==='ArrowLeft'||k==='ArrowRight'){if(isPlay&&act.id==='playScrub')return;e.preventDefault();seekPlayer(k==='ArrowRight'?10:-10);return}
   if(k==='ArrowDown'){e.preventDefault();focusOn(findAct('pause'));return}
   if(k==='ArrowUp'){e.preventDefault();focusOn(findAct('back'));return}
  }
 }
 if(k.startsWith('Arrow')){e.preventDefault();document.body.classList.add('remote');spatial(k)}
},true);
window.orbitBack=()=>{if(!back()){if(location.search.includes('orbitTV=1'))history.back();else if(isTV&&window.tizen)window.tizen.application.getCurrentApplication().exit();else if(isTV){tell(t('Use Home to leave Orbit TV','לחצו על הבית ליציאה'))}}};
let releaseCheckBusy=false;
function refreshInterface(version=Date.now()){
 if(!online)return;
 const u=new URL(location.href);u.searchParams.set('orbit_ui',String(version));location.replace(u.href);
}
async function checkInterfaceRelease(){
 if(!online||releaseCheckBusy||screen||playing||document.hidden||seriesState)return;
 releaseCheckBusy=true;
 try{
  const r=await fetch('orbit-version.json?t='+Math.floor(Date.now()/60000),{cache:'no-store',credentials:'omit'});
  if(!r.ok)return;const latest=(await r.json()).ui;
  if(Number.isInteger(latest)&&latest>UI_RELEASE&&!screen&&!playing&&!seriesState){
   let last=0;try{last=Number(sessionStorage.getItem('orbit.ui.retry')||0)}catch(_){}
   if(Date.now()-last>300000){try{sessionStorage.setItem('orbit.ui.retry',String(Date.now()))}catch(_){}refreshInterface(latest)}
  }
 }catch(_){}finally{releaseCheckBusy=false}
}
async function init(){
 if(server){await refresh(true);setInterval(()=>refresh(),4500)}
 else{
  paint();await openDb();
  await Promise.all(data.items.filter(v=>v.local).map(async v=>{try{const f=await dbOp(v.id);if(f)attach(v.id,f)}catch(_){}}));
  if(!playing&&!screen){paint();if(document.activeElement===document.body)focusOn($('.sgrid .selected'))}
 }
 if(online){
  startCatalog();setInterval(syncFollowed,300000);setInterval(checkInterfaceRelease,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkInterfaceRelease()});checkInterfaceRelease();
  if(params.get('publish')==='1'&&!isTV)publishForm(channel);
  const importParams=new URLSearchParams(location.hash.slice(1));if(importParams.has('orbit_folder'))folderForm(importParams.get('orbit_folder'),importParams.get('series')||'');else syncFollowed();document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncFollowed()})
 }
 setInterval(tick,10000)
}
init();




