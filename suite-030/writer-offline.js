// Exposed only by the integrated lab on its exact, isolated route.
const controller=navigator.serviceWorker?.controller;
if(controller&&crossOriginIsolated&&location.href===new URL('index.html',import.meta.url).href){
 const box=document.createElement('section');
 const status=document.createElement('p'),button=document.createElement('button');
 status.className='note';status.setAttribute('role','status');
 button.type='button';button.hidden=true;
 box.append(button,status);
 document.querySelector('aside').append(box);
 function outdated(){
  if(navigator.serviceWorker.controller===controller)return false;
  button.hidden=true;
  status.textContent='Neue Version verfügbar. Offene Entwürfe sichern, dann das Labor neu laden und den Offline-Status prüfen.';
  return true;
 }
 navigator.serviceWorker.addEventListener('controllerchange',outdated);
 function request(action){
  if(outdated())return;
  button.disabled=true;
  status.textContent=action==='install'?'Offline-Paket wird geladen und geprüft. Diesen Tab geöffnet lassen.':'Offline-Paket wird geprüft …';
  const channel=new MessageChannel();
  const timer=setTimeout(()=>finish(null),action==='install'?600000:12000);
  function finish(data){
   clearTimeout(timer);channel.port1.close();
   if(outdated())return;
   button.hidden=false;button.disabled=false;
   button.textContent=!data?'Offline-Status prüfen':data.ready?'Offline-Paket entfernen':'LibreOffice offline speichern ('+data.size+' MiB)';
   button.onclick=()=>request(!data?'status':data.ready?'remove':'install');
   status.textContent=!data?'Offline-Status unbekannt. Bitte erneut prüfen.':data.error?
    'Vorgang fehlgeschlagen. Verbindung, Speicherplatz und Version prüfen.':
    data.ready?'Dieses Labor ist offline verfügbar. Entfernen löscht nur das Paket, keine Dokumente.':
    'Optionaler Download für dieses Browserprofil. Nach einem Update oder bei Speicherknappheit kann ein neuer Download nötig sein.';
  }
  channel.port1.onmessage=event=>finish(event.data);
  try{controller.postMessage({type:'WRITER_OFFLINE',action},[channel.port2]);}
  catch{finish(null);}
 }
 request('status');
}
