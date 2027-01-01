// Exercise storage and CRCs with synthetic base64 strings in an isolated
// Chromium profile. This is a storage boundary test, not a PDF parser test.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.goto('http://127.0.0.1:4181/');
 const results=await page.evaluate(async()=>{
  const {queueRecovery,recoveryList}=await import('/assets/recovery.js');
  const db=await new Promise((resolve,reject)=>{
   const open=indexedDB.open('synthetic-pdf-points',1);
   open.onupgradeneeded=()=>open.result.createObjectStore('settings');
   open.onsuccess=()=>resolve(open.result);
   open.onerror=()=>reject(open.error);
  });
  const prefix='writer-recovery:',id='pdf-boundary',key=prefix+id;
  const half=50*1024*1024;
  function transaction(alter){
   return new Promise((resolve,reject)=>{
    const tx=db.transaction('settings',alter?'readwrite':'readonly');
    const store=tx.objectStore('settings'),req=store.get(key);
    tx.onabort=()=>reject(tx.error);
    tx.oncomplete=()=>resolve(req.result);
    if(alter)req.onsuccess=()=>{
     req.result.versions[0].crc32^=1;
     store.put(req.result,key);
    };
   });
  }
  async function save(title,size){
   const doc={id,kind:'pdf',title,data:{pdf:title.repeat(size)}};
   const start=performance.now();
   await new Promise((resolve,reject)=>queueRecovery(db,new Map(),prefix,
    message=>message==='Sicherungsstand lokal gespeichert.'?resolve():reject(Error(message)),doc,true));
   const ms=Math.round(performance.now()-start);
   const record=await transaction(false);
   const list=recoveryList([record],prefix,()=>{});
   if(list.skipped)throw Error('Damaged entry retained');
   return {ms,entries:record.versions.map(({doc})=>{
    if(doc.data.pdf!==doc.title.repeat(doc.data.pdf.length))throw Error('Unexpected content');
    return [doc.title,doc.data.pdf.length-half];
   })};
  }
  try{
   return [await save('A',half),await save('B',half),
    await transaction(true).then(()=>save('C',half)),await save('D',half+4)];
  }finally{db.close();}
 });
 assert.deepEqual(results.map(r=>r.entries),[
  [['A',0]],[['B',0],['A',0]],[['C',0],['A',0]],[['D',4]]
 ]);
 console.log('PASS IndexedDB PDF checkpoints at 100 MiB of base64, corrupt newest entry, four bytes over limit. Commit ms',results.map(r=>r.ms));
}finally{await browser.close();}
