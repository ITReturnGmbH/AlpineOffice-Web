// Run from the repository root after lab QA and the suite build.
// Never open a real profile or upload a user document.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const {chromium}=createRequire(new URL('../libreoffice-lab/package.json',import.meta.url))('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(150000);
 await page.goto('http://127.0.0.1:4181/writer/index.html');
 await page.evaluate(()=>{
  window.writes=[];
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,key){
   if(this.name==='drafts'&&key==='autosave'){
    window.writes.push(crypto.subtle.digest('SHA-256',value.bytes).then(hash=>
     Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')));
   }
   return put.apply(this,arguments);
  };
 });
 const field=page.locator('#caret-text'),status=page.locator('#status');
 const ready=()=>page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
 const writes=()=>page.evaluate(()=>Promise.all(window.writes));
 const digest=async()=>{
  const [file]=await Promise.all([page.waitForEvent('download'),field.press('Control+s')]);
  await ready();
  return createHash('sha256').update(await readFile(await file.path())).digest('hex');
 };
 await page.locator('#init').click();
 await page.waitForFunction(()=>!document.querySelector('#file').disabled);
 await page.locator('#autosave-toggle').check();
 for(const ext of ['odt','docx']){
  const name='blank-single.'+ext;
  await page.locator('#file').setInputFiles('libreoffice-lab/qa-output/'+name);
  await page.waitForFunction(name=>document.querySelector('#filename').innerText===name&&
   !document.querySelector('#reset').disabled,name);
  async function drag(half){
   await page.evaluate(()=>window.scrollTo(0,0));
   const [x,y,end]=await page.locator('#canvas').evaluate(canvas=>{
    const {width:w,height:h}=canvas,r=canvas.getBoundingClientRect();
    const data=canvas.getContext('2d').getImageData(0,0,w,h).data;
    let left=w,right=0,top=h,bottom=0;
    for(let i=0;i<w*h;i++)if(data[i*4]<120&&data[i*4+3]>200){
     left=Math.min(left,i%w);right=Math.max(right,i%w);
     top=Math.min(top,Math.floor(i/w));bottom=Math.max(bottom,Math.floor(i/w));
    }
    return [r.x+(left-2)*r.width/w,r.y+(top+bottom)/2*r.height/h,r.x+(right+3)*r.width/w];
   });
   await page.mouse.move(x,y);await page.mouse.down();
   await page.mouse.move(half?(x+end)/2-2:end,y,{steps:5});await page.mouse.up();
   await ready();
   assert.equal(await status.innerText(),'Textauswahl geprüft.');
   return [x,y];
  }
  await drag(false);
  await field.fill('Wien Wien');await field.press('Control+Enter');await ready();
  const baseline=await digest(),prior=await writes();
  assert.equal(prior.at(-1),baseline);
  await field.press('Escape');
  const [x,y]=await drag(true);
  assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „Wien“');
  assert.deepEqual(await writes(),prior);
  await field.press('Escape');
  await page.mouse.click(x,y);
  await field.press('ArrowRight');await ready();
  assert.match(await status.innerText(),/^Einfügemarke um ein Zeichen/);
  assert.deepEqual(await writes(),prior);
  await field.press('Backspace');await ready();
  assert.match(await status.innerText(),/^Zeichen am Cursor/);
  const changed=await digest();
  assert.notEqual(changed,baseline);
  await field.press('Control+z');await ready();
  assert.equal(await digest(),baseline);
  assert.deepEqual(await writes(),[...prior,changed,baseline]);
  await field.press('Escape');
  console.log('PASS selection and cursor probes wrote no autosaves, edit and undo matched downloads',ext);
  // Delay the first movement so the next two run against verified
  // positions while a confirmed draft is already waiting.
  const beforeMoves=await writes();
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.mouse.click(x,y);
  await page.evaluate(()=>{
   const send=Worker.prototype.postMessage;
   Worker.prototype.postMessage=function(...args){
    Worker.prototype.postMessage=send;
    window.resumeMove=()=>{delete window.resumeMove;send.apply(this,args);};
   };
  });
  await field.press('ArrowRight');await page.waitForFunction(()=>!!window.resumeMove);
  await field.press('ArrowRight');await field.press('ArrowRight');
  await field.fill('X');await field.press('Control+Enter');
  await page.evaluate(()=>window.resumeMove());await ready();
  assert.match(await status.innerText(),/^Native Cursor-Einfügung/);
  const moved=await digest();
  assert.notEqual(moved,baseline);
  assert.deepEqual(await writes(),[...beforeMoves,moved]);
  await field.press('Control+z');await ready();
  assert.deepEqual(await writes(),[...beforeMoves,moved,baseline]);
  await field.press('Escape');
  console.log('PASS queued arrow steps autosaved only the confirmed text and undo',ext);
  // Identical W characters force both the original and the edited cursor
  // to be verified on disposable copies. Neither may enter IndexedDB.
  const beforeTyping=await writes();
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.mouse.click(x+3,y);
  await field.fill('W');await field.press('Control+Enter');await ready();
  assert.match(await status.innerText(),/^Native Cursor-Einfügung/);
  assert.equal(await field.isVisible(),true);
  const doubled=await digest();
  assert.notEqual(doubled,baseline);
  assert.deepEqual(await writes(),[...beforeTyping,doubled]);
  await field.press('Control+z');await ready();
  assert.deepEqual(await writes(),[...beforeTyping,doubled,baseline]);
  console.log('PASS repeated initial letter autosaved only the edit and byte-exact undo',ext);
 }
}finally{await browser.close();}
