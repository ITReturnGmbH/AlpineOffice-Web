// Confirm a visible focus destination under Chromium's forced-colors emulation.
// This cannot assess the physical keyboard, screen reader or OS shortcut bindings.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block',forcedColors:'active',viewport:{width:320,height:640}});
 // Hold Draw's first toolbar measurement until Tab has moved focus.
 // A provisional arrow used to take focus and lose it on disable.
 await page.addInitScript(()=>{
  let hold=true;
  const pending=[];
  window.ResizeObserver=class extends ResizeObserver{
   constructor(callback){
    super((entries,observer)=>{
     if(hold&&entries.some(entry=>entry.target.matches('.office-strip')))
      pending.push(()=>callback(entries,observer));
     else callback(entries,observer);
    });
   }
  };
  window.releaseCommands=()=>{
   hold=false;
   for(const deliver of pending.splice(0))deliver();
  };
 });
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const key=name=>page.keyboard.press(name);
 async function check(control,step){
  const found=await control.evaluate(async el=>{
   await new Promise(resolve=>requestAnimationFrame(resolve));
   const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
   const x=(Math.max(rect.left,0)+Math.min(rect.right,innerWidth))/2;
   const y=(Math.max(rect.top,0)+Math.min(rect.bottom,innerHeight))/2;
   return document.activeElement===el&&
    style.outlineStyle!=='none'&&parseFloat(style.outlineWidth)*(el.currentCSSZoom??1)>=2&&el.contains(document.elementFromPoint(x,y));
  });
  assert.ok(found,step);
 }
 for(const kind of ['Writer','Calc','Slides','PDF','Notes','Draw']){
  await page.goto('http://127.0.0.1:4181/');
  assert.ok(await page.evaluate(()=>matchMedia('(forced-colors: active)').matches));
  await page.getByRole('button',{name:new RegExp('^Alpine'+kind)}).first().click();
  const bar=page.getByRole('toolbar',{name:'Menüband',exact:true});
  await bar.waitFor();
  assert.equal(await bar.getAttribute('aria-keyshortcuts'),'Alt+F10');
  if(kind!=='Draw')await page.evaluate(()=>window.releaseCommands());
  if(kind==='Draw')await page.getByRole('button',{name:'Verschieben',exact:true}).first().click();
  const selectors={Writer:'article.paper[contenteditable]',Draw:'svg.drawing',PDF:'.work-body button',
   Notes:'.work-body textarea',Slides:'[aria-label="Folientitel"]',Calc:'[aria-label="B2"]'};
  const source=page.locator(selectors[kind]).first();
  await source.focus();
  await key('Alt+F10');
  await key('Tab');
  if(kind==='Draw'){
   await page.locator('.office-groups button:focus').waitFor({timeout:3000});
   await page.evaluate(()=>window.releaseCommands());
  }
  await check(page.locator('.toolbar :focus'),kind+' first command');
  await key('Shift+Tab');
  await check(bar.locator('button[aria-pressed=true]'),kind+' reverse tab');
  await key('Tab');
  await key('Tab');
  await check(page.locator('.toolbar :focus'),kind+' second command');
  await key('Escape');
  await check(source,kind+' return from command');
  for(const path of ['End','Home']){
   await key('Alt+F10');
   await check(bar.locator('button[aria-pressed=true]'),kind+' active tab');
   await key(path);
   await check(bar.locator('button:focus'),kind+' '+path);
   if(path==='Home'){
    await key('Enter');
    await bar.locator('button[aria-pressed=true]:focus').filter({hasText:'Datei'}).waitFor();
   }
   await key('Escape');
   await check(source,kind+' return from '+path);
  }
  console.log('PASS',kind,'forced colors, tab focus and return at 320 x 640');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
