// An explicit user action installs the complete, build-pinned Writer set.
// Cache.addAll commits atomically, even when one integrity check fails.
const labRoot=new URL('writer/',self.registration.scope);
const labPrefix='alpineoffice-writer:'+self.registration.scope+':';
const labCache=labPrefix+'WRITER_VERSION';
const labFiles=new Map(Object.entries(WRITER_FILES).map(([name,hash])=>[new URL(name,labRoot).href,hash]));
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>
  key.startsWith(labPrefix)&&key!==labCache).map(key=>caches.delete(key)))));
});
async function installedLab(){
 if(!await caches.has(labCache))return false;
 const keys=await (await caches.open(labCache)).keys();
 const urls=new Set(keys.map(key=>key.url));
 return urls.size===labFiles.size&&[...labFiles.keys()].every(url=>urls.has(url));
}
let labQueue=Promise.resolve();
self.addEventListener('message',event=>{
 if(event.data?.type!=='WRITER_OFFLINE'||!event.ports[0]||
    event.source?.url!==new URL('index.html',labRoot).href)return;
 const {action}=event.data;
 labQueue=labQueue.then(async()=>{
  let error=false;
  try{
   if(action==='install'&&!await installedLab()){
    const cache=await caches.open(labCache);
    await cache.addAll([...labFiles].map(([url,integrity])=>new Request(url,{
     integrity,credentials:'omit',cache:'reload',redirect:'error',mode:'same-origin'
    })));
   }else if(action==='remove')await caches.delete(labCache);
  }catch{error=true;}
  event.ports[0].postMessage({ready:await installedLab(),error,size:WRITER_SIZE});
 }).catch(()=>event.ports[0].postMessage(null));
 event.waitUntil(labQueue);
});

// The threaded Writer lab needs its own isolated browsing context. Only
// strengthen the lab document and worker responses within this app's scope.
// Keep the suite's normal navigation, cross-origin resources and caches intact.
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const lab=labRoot;
 const url=new URL(request.url);
 if(url.origin!==lab.origin||!url.pathname.startsWith(lab.pathname))return;
 const document=request.mode==='navigate'&&url.pathname===lab.pathname+'index.html';
 const worker=request.destination==='worker'&&['vendor/browser.worker.js','wasm/soffice.js','wasm/soffice.worker.js'].includes(url.pathname.slice(lab.pathname.length));
 const pinned=labFiles.has(request.url)&&!request.headers.has('Range');
 if(!document&&!worker&&!pinned)return;
 event.respondWith((async()=>{
  const cached=pinned&&await caches.match(request,{cacheName:labCache});
  const response=cached||await fetch(request);
  if(!document&&!worker)return response;
  if(response.type!=='basic'||response.status!==200||response.redirected)return response;
  const headers=new Headers(response.headers);
  if(document&&!headers.has('Cross-Origin-Opener-Policy'))
   headers.set('Cross-Origin-Opener-Policy','same-origin');
  if(!headers.has('Cross-Origin-Embedder-Policy'))
   headers.set('Cross-Origin-Embedder-Policy','require-corp');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
 })());
});
