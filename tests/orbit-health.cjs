const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const root='https://tom9248.github.io/Orbit-TV/';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(root+'play.html',{waitUntil:'domcontentloaded'});
  await page.locator('#rail [data-do="playHome"]').waitFor();
  assert.equal(await page.title(),'Orbit Play');
  await page.locator('#rail [data-do="vod"]').click();
  await page.locator('#tabs [data-do="playCategory:-1"]').waitFor();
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
  await page.goto(root+'?tv=1',{waitUntil:'domcontentloaded'});
  await page.locator('#rail button').first().waitFor();
  assert.ok(await page.locator('#rail button').count()>5);
  assert.equal(errors.length,0,'The site reported a JavaScript runtime error');
  console.log('PASS: existing TV edition');
 }finally{await browser.close()}
})().catch(()=>{console.error('Orbit website health test failed. Inspect the site and configuration; credentials are not printed.');process.exit(1)});
