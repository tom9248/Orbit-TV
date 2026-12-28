'use strict';
// Catalog rows are public metadata. Local files, history and preferences never go into this feed.
const OrbitCatalog = (() => {
  const editor='https://github.com/tom9248/Orbit-TV/edit/gh-pages/catalog.txt';
  function number(s){
    if(!s)return 0;
    if(!/^[0-9]{1,5}$/.test(s)||Number(s)<1)throw Error('number');
    return Number(s)
  }
  function parse(text){
    if(!text.trim()||text.length>1500000)throw Error('size');
    const byDrive=new Map();
    for(const raw of text.split(/\r?\n/)){
      const line=raw.trim();
      if(!line||line.startsWith('#'))continue;
      const fields=line.split('|').map(x=>x.trim());
      if(fields.length===1&&driveId(fields[0]))fields.unshift('03','Drive video '+(byDrive.size+1));
      const [channel,title,url,s,e,he,runtime,series,seriesHe]=fields;
      const drive=url&&driveId(url);
      if(!drive||!title||title.length>150||fields.length>9||String(series||'').length>150||String(seriesHe||'').length>150||!/^\d{1,2}$/.test(channel)||+channel<1||+channel>categories.length||String(he||'').length>150)throw Error('row');
      const resource=new URL(url).searchParams.get('resourcekey')||'';
      if(resource&&!/^[a-zA-Z0-9_-]{1,250}$/.test(resource))throw Error('key');
      const episode=number(e),season=number(s)||(episode?1:0);
      const v={id:drive===original.drive?original.id:'pub-'+drive,drive,resource,title,heTitle:he||'',channel:Number(channel)-1,season,episode,series:series||'',seriesHe:seriesHe||''};
      if(runtime){
        if(!/^\d{1,4}:[0-5]\d$/.test(runtime))throw Error('runtime');
        const [min,sec]=runtime.split(':');v.listedDuration=Number(min)*60+Number(sec)
      }
      if(drive===original.drive)v.filename=original.filename;
      byDrive.set(drive,v)
    }
    // Do not discard a working guide if a proxy returns an empty response.
    if(!byDrive.size&&!text.includes('# Orbit TV'))throw Error('empty');
    return Array.from(byDrive.values())
  }
  function line(channel,title,url,season,episode,he,series='',seriesHe=''){
    const id=driveId(url);
    if(!id)throw Error('drive');
    const key=new URL(url).searchParams.get('resourcekey');
    const canonical='https://drive.google.com/file/d/'+id+'/view'+(key?'?resourcekey='+encodeURIComponent(key):'');
    const clean=s=>String(s||'').replace(/[|\r\n]/g,' ').trim();
    const fields=[pad(channel+1),clean(title),canonical,clean(season),clean(episode),clean(he),'',clean(series),clean(seriesHe)];
    while(!fields[fields.length-1])fields.pop();
    const row=fields.join(' | ');
    parse(row);
    return row
  }
  function merge(data,feed,now){
    const hidden=new Set(data.hiddenDrives||[]);
    const managed=v=>v.published||v.id===original.id||v.id.startsWith('pub-');
    const byDrive=new Map(data.items.filter(v=>v.drive).map(v=>[v.drive,v]));
    const byId=new Map(data.items.map(v=>[v.id,v]));
    const active=new Set(feed.map(v=>v.drive));
    const next=[];
    for(const [i,row] of feed.entries()){
      const old=byDrive.get(row.drive)||byId.get(row.id);
      if(hidden.has(row.drive)||(old&&!managed(old)))continue;
      const v=Object.assign({added:now+i},old,row,{published:true});
      if(!row.listedDuration)delete v.listedDuration;
      if(old&&(old.personalEdit||(!old.published&&old.id===original.id&&['title','heTitle','channel'].some(k=>old[k]!==original[k])))){
        v.personalEdit=true;
        for(const k of ['title','heTitle','channel','series','seriesHe','season','episode'])if(old[k]!==undefined)v[k]=old[k]
      }
      next.push(v)
    }
    for(const v of data.items){
      if(!managed(v)){next.push(v);continue}
      if(v.local&&!active.has(v.drive)&&!next.some(row=>row.id===v.id)){
        // A matched MP4 still belongs to the viewer after a published link is removed.
        const copy={...v,published:false};delete copy.drive;delete copy.resource;
        next.push(copy)
      }
    }
    return next
  }
  return {parse,line,merge,editor}
})();

let feedBusy=false,feedChecked=0,feedError=false;
function refreshStatus(){
  if(feedError)return t('No update available. Check the connection or the catalog format.','העדכון נכשל. בדקו את החיבור או את מבנה הקטלוג.');
  if(!feedChecked)return t('Checks on launch and every minute while browsing.','בדיקה בפתיחה ובכל דקה בזמן הדפדוף.');
  const time=new Date(feedChecked).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false});
  return t('Last checked at ','בדיקה אחרונה בשעה ')+time
}
async function checkCatalog(manual=false){
  if(!online||feedBusy||playing||screen||(!manual&&document.hidden))return;
  feedBusy=true;
  const ac=typeof AbortController==='function'?new AbortController():null;
  const timer=ac&&setTimeout(()=>ac.abort(),12000);
  try{
    const r=await fetch('catalog.txt?check='+Math.floor(Date.now()/(manual?1000:60000)),{cache:'no-store',credentials:'omit',signal:ac?ac.signal:undefined});
    if(!r.ok)throw Error('HTTP '+r.status);
    const feed=OrbitCatalog.parse(await r.text());
    if(playing||screen||document.hidden)return;
    const items=OrbitCatalog.merge(data,feed,Date.now());
    feedChecked=Date.now();feedError=false;
    if(JSON.stringify(items)===JSON.stringify(data.items)){
      if(manual)tell(t('Your guide is up to date.','המדריך מעודכן.'));
      return
    }
    const active=document.activeElement.dataset.do;
    const known=new Set(data.items.map(v=>v.id));
    const added=items.filter(v=>!known.has(v.id)).length;
    data.items=items;
    if(!item(selected)||item(selected).channel!==channel)selected=(channelItems(channel)[0]||{}).id||'';
    saveLocal();paint();
    if(active||isTV)restore(active||'channel:'+channel);
    if(added)tell(t('New videos in the guide · ','סרטונים חדשים במדריך · ')+added);
    else if(manual)tell(t('Guide updated.','המדריך עודכן.'))
  }catch(_){
    feedError=true;
    if(manual)tell(refreshStatus())
  }finally{
    if(timer)clearTimeout(timer);feedBusy=false
  }
}
function startCatalog(){
  if(!online)return;
  checkCatalog();
  setInterval(()=>checkCatalog(),60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkCatalog()});
  window.addEventListener('online',()=>checkCatalog());
  window.addEventListener('pageshow',e=>{if(e.persisted)checkCatalog()});
  window.addEventListener('focus',()=>{if(Date.now()-feedChecked>15000)checkCatalog()})
}
let publishEpisodeDraft=null;
function publishForm(n,draft=null){
  if(!online||isTV)return;
  publishEpisodeDraft=draft;
  const title=t('Publish to TVs','פרסום לטלוויזיות');
  const info=t('Only a repository editor can publish. Published links and titles are public. Drive permissions stay the same.','רק עורכי המאגר יכולים לפרסם. הקישורים והשמות שיפורסמו יהיו גלויים לכולם. הרשאות Drive יישארו ללא שינוי.');
  dialog('publish',title,'<p>'+info+'</p>'+formField(t('Google Drive video link','קישור לסרטון ב־Google Drive'),'publishUrl','','https://drive.google.com/file/d/…')+formField(draft?t('Episode title (optional)','שם הפרק (לא חובה)'):t('Title','שם הסרטון'),'publishTitle')+chooser(n,draft?.mode==='existing')+
    '<div class="episode-pair">'+formField(draft?t('Season','עונה'):t('Season (optional)','עונה (לא חובה)'),'publishSeason',draft?.season||'')+formField(draft?t('Episode','פרק'):t('Episode (optional)','פרק (לא חובה)'),'publishEpisode',draft?.episode||'')+'</div>'+
    formField(t('Hebrew title (optional)','שם בעברית (לא חובה)'),'publishHe')+(draft?.mode==='existing'?'<label>'+esc(t('Series title','שם הסדרה'))+'<input id="publishSeries" readonly value="'+esc(draft.series)+'"></label>':formField(draft?t('Series title','שם הסדרה'):t('Series title (optional)','שם הסדרה (לא חובה)'),'publishSeries',draft?.series||''))+formField(t('Hebrew series title (optional)','שם הסדרה בעברית (לא חובה)'),'publishSeriesHe',draft?.seriesHe||'')+btn('prepare','check',t('Prepare catalog line','הכנת שורה לקטלוג')),'#publishUrl')
}
function preparePublish(){
  const url=$('#publishUrl').value.trim(),series=$('#publishSeries').value.trim(),season=$('#publishSeason').value.trim(),episode=$('#publishEpisode').value.trim(),n=+$('#dest').value,draft=publishEpisodeDraft;
  const title=$('#publishTitle').value.trim()||(draft?series:'');
  if(draft){
    if(!series||!season||!episode||[season,episode].some(x=>!/^[1-9]\d{0,4}$/.test(x)))return seriesError(Error('fields'));
    const key=seriesKey({series,title,channel:n,season:+season,episode:+episode}),existing=data.items.filter(v=>seriesKey(v)===key);
    if(draft.mode==='new'&&existing.length)return seriesError(Error('exists'));
    if(draft.mode==='existing'&&existing.some(v=>seasonOf(v)===+season&&+v.episode===+episode))return seriesError(Error('duplicate'));
  }
  if(!title||!driveId(url))return tell(t('Enter a title and a Google Drive video link.','הזינו שם וקישור לסרטון ב־Google Drive.'));
  let row;
  try{row=OrbitCatalog.line(+$('#dest').value,title,url,$('#publishSeason').value.trim(),$('#publishEpisode').value.trim(),$('#publishHe').value,$('#publishSeries').value,$('#publishSeriesHe').value)}
  catch(_){return tell(t('Check your link and enter positive season and episode numbers.','בדקו את הקישור ומלאו מספרי עונה ופרק חיוביים.'))}
  dialog('prepared',t('Publish to TVs','פרסום לטלוויזיות'),
    '<p>'+t('Copy this line. Open the catalog on GitHub and paste it on a new line at the end.','העתיקו את השורה. פתחו את הקטלוג ב־GitHub והדביקו אותה בשורה חדשה בסוף הקובץ.')+'</p>'+
    '<textarea dir="ltr" readonly id="catalogLine" aria-label="'+t('Catalog line','שורה לקטלוג')+'">'+esc(row)+'</textarea>'+
    '<div class="row">'+btn('copyLine','file',t('Copy line','העתקת שורה'))+linkBtn(OrbitCatalog.editor,t('Edit on GitHub','עריכה ב־GitHub'))+'</div>'+
    '<p>'+t('Choose Commit changes on gh-pages to make the link public. TVs will refresh after GitHub publishes the site.','בחרו Commit changes בענף gh-pages לפרסום הקישור לכולם. המדריך יתעדכן אחרי הפרסום ב־GitHub.')+'</p>','.primary')
}
async function copyLine(){
  const el=$('#catalogLine');
  try{await navigator.clipboard.writeText(el.value);tell(t('Line copied','השורה הועתקה'))}
  catch(_){el.focus();el.select();tell(t('Use Copy on the selected line.','העתיקו את השורה המסומנת.'))}
}

