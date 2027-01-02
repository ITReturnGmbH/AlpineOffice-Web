// Two tabs share a disposable browser profile and the same IndexedDB.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const ctx=await browser.newContext({serviceWorkers:'block'});
 const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
 assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname));
 const first=await ctx.newPage();
 const limited=await ctx.newCDPSession(first);
 const quota=quotaSize=>limited.send('Storage.overrideQuotaForOrigin',{origin:url.origin,quotaSize});
 // Apply the limit before opening IndexedDB so Chromium has no cached
 // allocation from a previous write with a larger quota.
 await quota(256*1024);
 const open=async existing=>{
  const page=existing??await ctx.newPage();
  page.setDefaultTimeout(45000);
  await page.goto(url.href);
  return page;
 };
 const editor=p=>p.locator('article.paper[contenteditable]').first();
 const status=(p,hasText)=>p.locator('#save-state').filter({hasText}).waitFor();
 const saved=p=>status(p,'Lokal gespeichert');
 await open(first);
 await first.getByRole('button',{name:/^AlpineWriter/}).first().click();
 await editor(first).click();
 await first.keyboard.type('Basis');
 await saved(first);
 const second=await open();
 const file=second.locator('.file-open').first();
 const title=await file.getAttribute('aria-label');
 await file.click();
 assert.equal(await editor(second).innerText(),'Basis');
 await editor(first).click();
 await first.keyboard.press('End');
 await first.keyboard.type(' aus Fenster A');
 await saved(first);
 await editor(second).click();
 await second.keyboard.press('End');
 await second.keyboard.insertText(' aus Fenster B');
 await status(second,'Speicherkonflikt');
 await second.keyboard.insertText(' – später');
 await status(second,'Speicherkonflikt');
 // A stale document can hit a second failure while creating its local
 // conflict copy. Use real browser storage pressure in this profile.
 const fork=second.getByRole('button',{name:'Als Kopie sichern',exact:true});
 const rescue=second.getByRole('button',{name:'Projektkopie herunterladen (unverschlüsselt)',exact:true});
 const extra=' – '+'Großer Entwurf '.repeat(24000)+'Ende';
 assert.ok(await rescue.isVisible());
 await second.keyboard.insertText(extra);
 await status(second,'Speicherkonflikt');
 await fork.click();
 await status(second,'Speicherkonflikt – Zu wenig Browser-Speicher');
 await second.setViewportSize({width:390,height:844});
 for(const control of [rescue,fork]){
  const box=await control.boundingBox();
  assert.ok(box&&box.x>=0&&box.x+box.width<=390&&box.y>=0&&box.y+box.height<=844,JSON.stringify(box));
 }
 assert.ok(await rescue.isVisible());
 assert.ok((await editor(second).innerText())==='Basis aus Fenster B – später'+extra);
 const pending=second.waitForEvent('download');
 await rescue.click();
 const copy=await pending;
 assert.match(copy.suggestedFilename(),/^Notkopie .*\.awriter$/);
 const clean=await browser.newPage({serviceWorkers:'block'});
 await clean.goto(url.href);
 const chooser=clean.waitForEvent('filechooser');
 await clean.getByRole('button',{name:/Öffnen/}).first().click();
 await (await chooser).setFiles({name:copy.suggestedFilename(),mimeType:'application/octet-stream',
  buffer:await readFile(await copy.path())});
 assert.ok((await editor(clean).innerText())==='Basis aus Fenster B – später'+extra);
 await clean.close();
 const untouched=await open();
 await untouched.locator('.file-open').first().waitFor();
 assert.equal(await untouched.locator('.file-open').count(),1);
 await untouched.locator('.file-open').first().click();
 assert.equal(await editor(untouched).innerText(),'Basis aus Fenster A');
 await untouched.close();
 await second.bringToFront();
 await quota(undefined);
 await fork.click();
 await saved(second);
 assert.equal(await rescue.isVisible(),false);
 console.log('PASS conflict plus real quota, downloaded copy, independent reopen and retry');

 const check=async(name,value)=>{
  const page=await open();
  await page.locator('.file-open').and(page.getByRole('button',{name,exact:true})).first().click();
  assert.ok((await editor(page).innerText())===value,name);
  return page;
 };
 const stale=await check(title,'Basis aus Fenster A');
 await check(title+' – Konfliktkopie','Basis aus Fenster B – später'+extra);
 // Remove the original from a fresh tab. An old editor must not revive it.
 const manager=await open();
 const button=(p,name)=>p.getByRole('button',{name,exact:true}).first();
 await button(manager,'Optionen für '+title).click();
 await button(manager,'Löschen').click();
 await button(manager,'Bestätigen').click();
 await manager.locator('.file-open').and(manager.getByRole('button',{name:title,exact:true})).waitFor({state:'detached'});
 await editor(stale).click();
 await stale.keyboard.press('End');
 const cdp=await ctx.newCDPSession(stale);
 for(const text of ['に','にほ','日本']){
  await cdp.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
 }
 await cdp.send('Input.insertText',{text:'日本語'});
 await status(stale,'Speicherkonflikt');
 assert.equal(await editor(stale).innerText(),'Basis aus Fenster A日本語');
 await button(stale,'Als Kopie sichern').click();
 await saved(stale);
 const final=await open();
 await final.locator('.file-open').first().waitFor();
 assert.equal(await final.locator('.file-open').and(final.getByRole('button',{name:title,exact:true})).count(),0);
 assert.equal(await final.locator('.file-open').count(),2);
 await final.locator('.file-open').and(final.getByRole('button',{name:title+' – Konfliktkopie 2',exact:true})).click();
 assert.equal(await editor(final).innerText(),'Basis aus Fenster A日本語');
 console.log('PASS deletion preserved and IME composition committed to a copy');
 console.log('PASS concurrent Writer tabs keep both edits after reopening');
}finally{await browser.close();}
