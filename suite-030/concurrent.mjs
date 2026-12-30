// Two tabs share a disposable browser profile and the same IndexedDB.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const ctx=await browser.newContext({serviceWorkers:'block'});
 const open=async()=>{
  const page=await ctx.newPage();
  page.setDefaultTimeout(20000);
  await page.goto(process.env.SUITE_URL||'http://127.0.0.1:4181/');
  return page;
 };
 const editor=p=>p.locator('article.paper[contenteditable]').first();
 const status=(p,hasText)=>p.locator('#save-state').filter({hasText}).waitFor();
 const saved=p=>status(p,'Lokal gespeichert');
 const first=await open();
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
 await second.getByRole('button',{name:'Als Kopie sichern',exact:true}).click();
 await saved(second);
 const check=async(name,value)=>{
  const page=await open();
  await page.locator('.file-open').and(page.getByRole('button',{name,exact:true})).first().click();
  assert.equal(await editor(page).innerText(),value);
  return page;
 };
 const stale=await check(title,'Basis aus Fenster A');
 await check(title+' – Konfliktkopie','Basis aus Fenster B – später');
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
