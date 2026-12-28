'use strict';
const classic=()=>!document.documentElement.hasAttribute('data-orbit-play')&&prefs.skin!=='orbit';
const classicBrand=brand;
function classicNav(){
 const ids=['all','young','vod','films','shows','games','kids','sports','music','docs','life','clips'];
 const labels=[t('All','הכל'),'VOD Young','VOD',t('Movies','סרטים'),t('Series & entertainment','סדרות ובידור'),t('Gaming','גיימינג'),t('Kids','ילדים'),t('Sports','ספורט'),t('Music','מוזיקה'),t('Docs & nature','תעודה טבע ופנאי'),t('Lifestyle','פנאי'),t('Clips','קליפים')];
 return ids.map((id,i)=>button(id,'',labels[i],(tab===id?'active ':'')+(id==='young'?'vody':''),labels[i],'aria-pressed="'+(tab===id)+'"')).join('')
}
const groupIds={films:[0],shows:[1,8],games:[6],kids:[2,10],sports:[3],music:[4],docs:[5,7],life:[9,7],clips:[11]};
function classicHero(v){
 const el=$('#details'),c=ch(channel),length=videoLength(v),position=v?playPos(v):0;
 const episode=v&&seriesKey(v)?seriesCount(seriesEpisodes(v)):v&&v.episode?t('Season ','עונה ')+v.season+' · '+t('Episode ','פרק ')+v.episode:C(channel);
 const des=v?isGumball(v)?t('Gumball and his best friend Darwin turn an ordinary day in Elmore into an adventure.','גאמבול וחברו הטוב דרווין הופכים יום רגיל באלמור להרפתקה.'):v.title:t('Add your own videos to this channel.','הוסיפו סרטונים משלכם לערוץ הזה.');
 const label=v&&seriesKey(v)?t('View series','לצפייה בסדרה'):t('Play','ניגון'), add=t('Add videos','הוספת סרטונים');
 el.innerHTML='<div class="cPreview"><button class="cThumb" data-do="'+(v?'play':'add')+'" aria-label="'+(v?label:add)+'">'+(artFor(v)||classicBrand(channel))+'<span>'+icon(v?'play':'add')+'</span></button><div class="track"><b style="width:'+(length?position/length*100:0)+'%"></b></div><div class="cTimes" dir="ltr"><span>'+timecode(position)+'</span><span>'+(length?timecode(length):'–:––')+'</span></div><div class="cUnder">'+esc(episode)+'</div></div>'+
 '<div class="cProgram"><small>'+esc(v?t('On demand','לפי דרישה'):t('My channel','הערוץ שלי'))+'</small><h1 dir="auto">'+esc(v?(seriesKey(v)?seriesName(v):name(v)):C(channel))+'</h1><div class="cMeta">'+esc(episode)+(length&&!seriesKey(v)?' &nbsp; | &nbsp; <span dir="ltr">'+timecode(length)+'</span>':'')+'</div><p dir="auto">'+esc(des)+'</p><div class="cActions">'+(v?btn('play','play',label,'classicPlay')+button('heart','heart',favTitle(v),v.favorite?'wish':'')+button('details','dots',t('Video details','פרטי סרטון')):btn('add','add',add,'classicPlay')+button('rename','pen',t('Rename channel','שינוי שם הערוץ')))+'</div></div>'+
 '<button class="cStation" data-do="openChannel" aria-label="'+esc(C(channel))+'">'+classicBrand(channel)+'<span>'+esc(c)+'</span></button>';
}
function classicRail(){
 let entries=[['search','search',t('Search','חיפוש')],['vod','vod','VOD'],['history','clock',titleFor('history')],['young','folder','VOD Young'],['all','tv',titleFor('all')],['fav','heart',titleFor('fav')],['mode',prefs.list?'grid':'list',t('Change view','שינוי תצוגה')],['add','add',t('Add videos','הוספת סרטונים')],['sync','sync',t('TV sync','סנכרון טלוויזיה')]];
 return '<button class="miniBrand" data-do="home" aria-label="Orbit TV"><img src="icon.svg" alt=""><span>ORBIT</span></button>'+entries.map(([k,ic,n])=>button(k,ic,n,(k===tab||k==='all'&&groupIds[tab])?'active':'')).join('')+'<i></i>'+button('language','globe',t('עברית','English'))+button('settings','gear',t('Settings','הגדרות'))
}

