function alpUpdatesPage(){
 const notes=["Eigene Dateiformate und Dateisymbole für alle sechs AlpineOffice-Module.","Bestehende AlpineOffice- und Office-Dateien weiterhin öffnen und exportieren.","Update-Fortschritt anhand tatsächlich zwischengespeicherter Dateien.","Bild direkt in Start und Einfügen in AlpineWriter einfügen."];
 const status=e("p",{role:"status","aria-live":"polite",class:"alp-update-status"},"Noch nicht geprüft.");
 const latest=e("p",{},"Verfügbare Version: noch nicht geprüft");
 const remoteNotes=e("ul",{}),bar=e("progress",{"aria-label":"Update-Fortschritt"}),detail=e("small",{});
 const progress=e("div",{class:"alp-update-progress",hidden:true},bar,detail);
 let targetVersion=null;
 const install=t("Update installieren",()=>{}, {class:"primary",disabled:true});install.disabled=true;
 const check=t("Nach Updates suchen",$(async()=>{check.disabled=true;install.disabled=true;install.remove();progress.hidden=true;targetVersion=null;status.textContent="Suche nach Updates …";try{
  const response=await fetch("./version.json?check="+Date.now(),{cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error("Server nicht erreichbar");
  const release=await response.json();if(!/^\d+\.\d+\.\d+$/.test(release.version))throw Error("Ungültige Versionsinformation");
  latest.textContent="Verfügbare Version: "+release.version;
  const a=release.version.split(".").map(Number),b=yn.split(".").map(Number),diff=a.findIndex((v,i)=>v!==b[i]),newer=diff>=0&&a[diff]>b[diff];
  targetVersion=newer?release.version:null;
  remoteNotes.replaceChildren(...(newer&&Array.isArray(release.notes)?release.notes.slice(0,20).map(n=>e("li",{},String(n).slice(0,500))):[]));
  status.textContent=newer?"Eine neue Version ist verfügbar.":"Du verwendest die aktuelle Version.";
  install.disabled=!newer;if(newer)check.parentElement?.append(install);
 }catch{latest.textContent="Verfügbare Version: unbekannt";remoteNotes.replaceChildren();status.textContent="Updateprüfung nicht möglich. Prüfe deine Internetverbindung. Offline bleibt AlpineOffice nutzbar."}finally{check.disabled=false}}),{class:"primary"});
 install.addEventListener("click",$(async()=>{if(install.disabled||!install.isConnected||!targetVersion)return;if(Tn.length||En.size){status.textContent="Bitte zuerst alle offenen Dokumente speichern und schließen. Danach kannst du das Update installieren.";return}if(!await Rn("AlpineOffice aktualisieren und neu laden? Lokal gespeicherte Dokumente bleiben erhalten."))return;
 install.disabled=true;check.disabled=true;progress.hidden=false;bar.removeAttribute("value");detail.textContent="Verbindung zum Update-Dienst …";status.textContent="Update wird vorbereitet …";
 const sw=navigator.serviceWorker;let timer,interval,listener;
 try{
  if(!sw)throw Error("Dieser Browser unterstützt keine Offline-Update-Installation. Bitte lade die Seite neu.");
  const registration=await sw.getRegistration();if(!registration)throw Error("Update-Dienst noch nicht eingerichtet. Bitte lade die Seite neu.");
  await new Promise((resolve,reject)=>{
    const query=()=>{for(const worker of [registration.installing,registration.waiting,registration.active])worker?.postMessage({type:"ALP_UPDATE_STATUS"})};
    listener=ev=>{const data=ev.data;if(data?.type!=="ALP_UPDATE_PROGRESS"||data.version!==targetVersion)return;
      if(data.phase==="error"){reject(Error("Download fehlgeschlagen"));return}
      if(!Number.isInteger(data.total)||data.total<1||!Number.isInteger(data.completed)||data.completed<0||data.completed>data.total)return;
      bar.max=data.total;bar.value=data.completed;detail.textContent=data.completed+" / "+data.total+" Dateien · "+Math.floor(data.completed/data.total*100)+" %";
      status.textContent=data.completed===data.total?"Update wird aktiviert …":"Update wird heruntergeladen …";
      if(data.phase==="ready"&&data.completed===data.total&&ev.source===registration.active&&registration.active?.state==="activated")resolve();
    };
    sw.addEventListener("message",listener);
    timer=setTimeout(()=>reject(Error("Zeitüberschreitung beim Update. Bitte erneut prüfen.")),180000);
    interval=setInterval(query,500);query();registration.update().then(query).catch(reject);
  });
  if(Tn.length||En.size)throw Error("Bitte offene Dokumente schließen.");
  status.textContent="Update vollständig. AlpineOffice wird neu geladen …";location.reload();
 }catch(err){progress.hidden=true;status.textContent="Update noch nicht installiert. "+err.message;install.disabled=false;check.disabled=false}
 finally{clearTimeout(timer);clearInterval(interval);if(listener)sw?.removeEventListener("message",listener)}
 }));
 return e("div",{class:"subpage alpine-updates"},e("h1",{},"Updates"),e("section",{class:"panel settings"},e("h2",{},"AlpineOffice aktualisieren"),e("p",{},"Installierte Version: ",e("strong",{},yn+" (Vorschau)")),latest,e("div",{class:"alp-update-actions"},check),status,progress,remoteNotes,e("p",{},"Die Updateprüfung benötigt Internet. Dokumente werden dabei nicht übertragen.")),e("section",{class:"panel settings"},e("h2",{},"Neuerungen in "+yn),e("ul",{},...notes.map(n=>e("li",{},n)))));
}
