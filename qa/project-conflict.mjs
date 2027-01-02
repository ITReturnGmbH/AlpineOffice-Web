// Confirm a conflict rescue never adopts the other tab's project name or
// overwrites its committed document. Use fresh storage for each module.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const button=(page,name)=>page.getByRole('button',{name,exact:true}).first();
 const status=(page,text)=>page.locator('#save-state').filter({hasText:text}).waitFor();
 async function rename(page,title){
  await button(page,'Datei').click();
  await page.getByRole('button',{name:/Umbenennen/}).first().click();
  const field=page.locator('#modal input').first();
  await field.fill(title);await field.press('Enter');
  await page.locator('#modal').waitFor({state:'hidden'});
 }
 for(const module of ['Writer','Calc','Slides','Notes','Draw','PDF']){
  const ctx=await browser.newContext({serviceWorkers:'block',acceptDownloads:true});
  const first=await ctx.newPage(),other=await ctx.newPage();
  await first.goto(url.href);
  await first.getByRole('button',{name:new RegExp('^Alpine'+module)}).first().click();
  await status(first,'Lokal gespeichert');
  await other.goto(url.href);
  await other.locator('.file-open').first().click();
  await status(other,'Lokal gespeichert');
  const original=module+' A',draft=module+' B';
  await rename(first,original);
  await status(first,'Lokal gespeichert');
  await rename(other,draft);
  await status(other,'Speicherkonflikt');
  const download=other.waitForEvent('download');
  await button(other,'Projektkopie herunterladen (unverschlüsselt)').click();
  const file=await download;
  assert.ok(file.suggestedFilename().endsWith('.a'+module.toLowerCase()));
  const bytes=await readFile(await file.path());
  const copy=JSON.parse(bytes.toString('utf8')).document;
  assert.equal(copy.title,draft);
  assert.equal(copy.kind,module.toLowerCase());
  await status(other,'Speicherkonflikt');
  const verify=await ctx.newPage();
  await verify.goto(url.href);
  await button(verify,original).waitFor();
  assert.equal(await verify.locator('.file-open').count(),1);
  const chooser=verify.waitForEvent('filechooser');
  await verify.getByRole('button',{name:/Öffnen/}).first().click();
  await (await chooser).setFiles({name:file.suggestedFilename(),mimeType:'application/octet-stream',buffer:bytes});
  await status(verify,'Lokal gespeichert');
  await verify.reload();
  await button(verify,draft).waitFor();
  await button(verify,original).waitFor();
  assert.equal(await verify.locator('.file-open').count(),2);
  await ctx.close();
  console.log('PASS',module,'concurrent rename, rescue download and independent reimport');
 }
}finally{await browser.close();}
