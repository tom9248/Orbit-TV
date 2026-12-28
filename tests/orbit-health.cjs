const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const root='https://tom9248.github.io/Orbit-TV/';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await context.addInitScript(()=>{
   if(localStorage.getItem('orbit.qa.series.seed'))return;
   const items=[
    {id:'qa-series-2',title:'Second episode',series:'Orbit QA series',channel:2,season:1,episode:2},
    {id:'qa-series-1',title:'First episode',series:'Orbit QA series',channel:2,season:1,episode:1},
    {id:'qa-series-3',title:'New season',series:'Orbit QA series',channel:2,season:2,episode:1}
   ];
   localStorage.setItem('orbit.guide.v2',JSON.stringify({items,names:{},hiddenDrives:[]}));
   localStorage.setItem('orbit.qa.series.seed','1');
  });
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(root+'play.html',{waitUntil:'domcontentloaded'});
  await page.locator('#rail [data-do="playHome"]').waitFor();
  assert.equal(await page.title(),'Orbit Play');
  await page.locator('#rail [data-do="vod"]').click();
  await page.locator('#tabs [data-do="playCategory:-1"]').waitFor();
  const card=page.locator('#shelf .series-card').filter({hasText:'Orbit QA series'});
  await card.waitFor();assert.equal(await card.count(),1);
  await card.click();
  await page.locator('.series-page h1').filter({hasText:'Orbit QA series'}).waitFor();
  assert.equal(await page.locator('.series-episode').count(),2);
  assert.match(await page.locator('.series-episode').first().innerText(),/Episode 1/);
  await page.locator('[data-do="season:2"]').click();
  assert.equal(await page.locator('.series-episode').count(),1);
  assert.match(await page.locator('.series-episode').first().innerText(),/New season/);
  await page.locator('.series-add-actions [data-do^="episodeAdd:"]').click();
  await page.locator('[data-do="episodeDirect"]').click();
  assert.equal(await page.locator('#seriesTitle').inputValue(),'Orbit QA series');
  assert.equal(await page.locator('#seriesSeason').inputValue(),'2');
  assert.equal(await page.locator('#seriesEpisode').inputValue(),'2');
  await page.locator('#box [data-do="dismiss"]').click();
  await page.locator('[data-do="seriesBack"]').click();
  await card.waitFor();
  console.log('PASS: mobile grouping, episode order and season navigation');
  await page.locator('#rail [data-do="playSaved"]').click();
  await page.locator('[data-play-view="playSaved"]').waitFor();
  await page.locator('#rail [data-do="settings"]').click();
  await page.getByRole('button',{name:/Google Drive playback/}).waitFor();
  await page.goto(root+'console.html');
  await page.locator('#run').click();
  await page.locator('#summary[data-complete="true"]').waitFor({timeout:90000});
  assert.equal(await page.locator('#out .status.fail').count(),0);
  console.log('PASS: published player, mobile navigation, Drive settings, public health checks');
  const key=process.env.ORBIT_DRIVE_API_KEY, link=process.env.ORBIT_TEST_DRIVE_URL;
  if(key&&link){
   // Credentials live only in this test browser's storage; no secret is committed or printed.
   await page.evaluate(k=>localStorage.setItem('orbit.drive.api-key.1',k),key);
   await page.reload();
   await page.locator('#driveLink').fill(link);
   await page.locator('#driveCheck').click();
   await page.locator('#driveResult .status').waitFor({timeout:30000});
   assert.equal(await page.locator('#driveResult .status.pass').count(),1,'Credentialed Drive permission test failed');
   await page.evaluate(()=>localStorage.removeItem('orbit.drive.api-key.1'));
   console.log('PASS: Drive permission test (metadata only)');
  }else console.log('SKIP: Drive permission test — repository secrets not configured');
  await page.setViewportSize({width:1280,height:720});
  await page.goto(root+'?tv=1',{waitUntil:'domcontentloaded'});
  await page.locator('#rail button').first().waitFor();
  assert.ok(await page.locator('#rail button').count()>5);
  await page.locator('#rail [data-do="vod"]').click();
  const tvCard=page.locator('#shelf .series-card').filter({hasText:'Orbit QA series'});
  await tvCard.waitFor();
  await tvCard.focus();await page.keyboard.press('Enter');
  await page.locator('.series-page h1').filter({hasText:'Orbit QA series'}).waitFor();
  await page.locator('[data-do="season:2"]').focus();await page.keyboard.press('Enter');
  assert.equal(await page.locator('.series-episode').count(),1);
  await page.keyboard.press('Escape');await tvCard.waitFor();
  console.log('PASS: TV series page, season selection and Back using keyboard remote controls');
  await page.locator('[data-do="newSeries"]').click();
  await page.locator('[data-do="episodeDirect"]').click();
  await page.locator('#directURL').fill(root+'test-media/orbit-test.mp4');
  await page.locator('#seriesTitle').fill('Orbit QA new series');
  await page.locator('#videoTitle').fill('QA first episode');
  await page.locator('[data-do="directSave"]').click();
  await page.locator('.series-page h1').filter({hasText:'Orbit QA new series'}).waitFor();
  assert.equal(await page.locator('.series-episode').count(),1);
  await page.locator('.series-add-actions [data-do^="episodeAdd:"]').click();
  await page.locator('[data-do="episodeDirect"]').click();
  assert.equal(await page.locator('#seriesEpisode').inputValue(),'2');
  await page.locator('#directURL').fill(root+'test-media/orbit-test.mp4?episode=2');
  await page.locator('#videoTitle').fill('QA second episode');
  await page.locator('[data-do="directSave"]').click();
  await page.locator('.series-episode').nth(1).waitFor();
  assert.match(await page.locator('.series-episode').nth(1).innerText(),/QA second episode/);
  console.log('PASS: create new series and save additional episode using silent test media');
  assert.equal(errors.length,0,'The site reported a JavaScript runtime error');
  console.log('PASS: existing TV edition');
 }finally{await browser.close()}
})().catch(()=>{console.error('Orbit website health test failed. Inspect the site and configuration; credentials are not printed.');process.exit(1)});

