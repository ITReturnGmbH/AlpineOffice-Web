// The pinned 2.7.2 bridge has no response deadline after the worker loads.
// destroy() itself waits for a reply, so a stalled worker needs termination.
export function guardWorker(engine,onStop,operationMs=40000,startMs=150000){
 const send=engine.sendMessage.bind(engine);
 let failure;
 function stop(error){
  if(failure)return;
  failure=error;
  engine.worker?.terminate();
  engine.worker=null;
  for(const request of engine.pendingRequests.values())request.reject(error);
  engine.pendingRequests.clear();
  onStop(error);
 }
 engine.sendMessage=async(type,...args)=>{
  if(failure)throw failure;
  const worker=engine.worker;
  const fail=()=>stop(Error('LibreOffice-Worker ausgefallen. Bitte erneut starten.'));
  worker?.addEventListener('error',fail);
  worker?.addEventListener('messageerror',fail);
  const timer=setTimeout(()=>stop(new DOMException('Zeitlimit für LibreOffice ('+type+'). Bitte erneut starten.','TimeoutError')),type==='init'?startMs:operationMs);
  try{return await send(type,...args);}
  finally{
   clearTimeout(timer);
   worker?.removeEventListener('error',fail);
   worker?.removeEventListener('messageerror',fail);
  }
 };
 return stop;
}

export function removeEdge(word,last){
 const chars=Array.from(new Intl.Segmenter('de',{granularity:'grapheme'}).segment(word),part=>part.segment);
 if(chars.length<2)throw Error('Mindestens zwei Zeichen erforderlich.');
 return last?chars.slice(0,-1).join(''):chars.slice(1).join('');
}

// Repeated text can make several positions equivalent. Match the longest
// common prefix, then verify both the inserted span and the remaining suffix.
export function isSingleInsertion(before,after,addition){
 if(!addition||after.length!==before.length+addition.length)return false;
 let i=0;
 while(i<before.length&&before[i]===after[i])i++;
 // A repeated prefix may have absorbed part of the insertion.
 const first=Math.max(0,after.length-addition.length-commonSuffix(before,after));
 const pos=after.indexOf(addition,first);
 return pos>=0&&pos<=i;
}
function commonSuffix(a,b){
 let n=0;
 while(n<a.length&&a[a.length-1-n]===b[b.length-1-n])n++;
 return n;
}

// Integrity check for accidental corruption, not an authentication mechanism.
async function draftDigest(draft){
 const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
  byte=>byte.toString(16).padStart(2,'0')).join('');
 const metadata=new TextEncoder().encode(JSON.stringify([draft.name,draft.format]));
 return Promise.all([metadata,draft.original,draft.bytes].map(hash)).then(parts=>parts.join(':'));
}
export async function sealDraft({name,format,bytes,original}){
 const draft={name,format,bytes:bytes.slice(),original:original.slice(),version:1};
 draft.digest=await draftDigest(draft);
 return draft;
}
export async function verifyDraft(draft){
 // Legacy slots predate checksums. The caller still validates both packages.
 if(!Object.hasOwn(draft,'version')&&!Object.hasOwn(draft,'digest'))return;
 if(draft.version!==1||draft.digest!==await draftDigest(draft))
  throw Error('Prüfsumme der lokalen Sicherung stimmt nicht. Arbeitskopie bleibt unverändert.');
}
