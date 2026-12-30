// The threaded Writer lab needs its own isolated browsing context. Only
// strengthen the lab document and worker responses within this app's scope.
// Keep the suite's normal navigation, cross-origin resources and caches intact.
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const lab=new URL('writer/',self.registration.scope);
 const url=new URL(request.url);
 if(url.origin!==lab.origin||!url.pathname.startsWith(lab.pathname))return;
 const document=request.mode==='navigate'&&url.pathname===lab.pathname+'index.html';
 const worker=request.destination==='worker'&&['vendor/browser.worker.js','wasm/soffice.js','wasm/soffice.worker.js'].includes(url.pathname.slice(lab.pathname.length));
 if(!document&&!worker)return;
 event.respondWith((async()=>{
  const response=await fetch(request);
  if(response.type!=='basic'||response.status!==200||response.redirected)return response;
  const headers=new Headers(response.headers);
  if(document&&!headers.has('Cross-Origin-Opener-Policy'))
   headers.set('Cross-Origin-Opener-Policy','same-origin');
  if(!headers.has('Cross-Origin-Embedder-Policy'))
   headers.set('Cross-Origin-Embedder-Policy','require-corp');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
 })());
});
