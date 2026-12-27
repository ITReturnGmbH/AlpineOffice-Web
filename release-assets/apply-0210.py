import sys,re,hashlib,json,base64
from pathlib import Path
root,src=map(Path,sys.argv[1:3]);assets=root/'assets'
js=next(assets.glob('index-*-0209.js'));css=next(assets.glob('index-*-0209.css'));sw=root/'sw.js';html=root/'index.html'
s=js.read_text()
def replace(a,b):
 global s
 assert s.count(a)==1,(a[:150],s.count(a))
 s=s.replace(a,b)
replace('yn=`0.2.9`','yn=`0.2.10`')
kinds=['writer','calc','slides','notes','pdf','draw']
types={k:{'ext':'.a'+k,'mime':'application/x-alpine'+k,'label':'Alpine'+('PDF' if k=='pdf' else k.title())+'-Dokument'} for k in kinds}
types['calc']['label']='AlpineCalc-Arbeitsmappe';types['slides']['label']='AlpineSlides-Präsentation';types['notes']['label']='AlpineNotes-Notizbuch';types['draw']['label']='AlpineDraw-Zeichnung'
replace('function er(e){','const alpNativeTypes=Object.freeze('+json.dumps(types,ensure_ascii=False)+');function alpNativeTypeByName(name){return Object.entries(alpNativeTypes).find(([kind,type])=>String(name).toLowerCase().endsWith(type.ext))?.[0]||null}function er(e){')
replace('function tr(e){','function tr(e,kind){')
replace('return/\\.alpine$/i.test(t)?t:t+`.alpine`','const ext=alpNativeTypes[kind]?.ext||".alpine";return t.replace(/\\.(?:alpine|awriter|acalc|aslides|anotes|apdf|adraw)$/i,"")+ext')
replace('function ir(e,t=tr(e.title)){n(t,er(e),`application/json`)}','function ir(e,t=tr(e.title,e.kind)){n(t,er(e),alpNativeTypes[e.kind]?.mime||"application/x-alpineoffice")}')
replace('let e=tr(r.value);','let e=tr(r.value,n.kind);')
replace('h(`Dateiname`),r),a?null:', 'h(`Dateiname`),r),e(`p`,{},alpNativeTypes[n.kind].label+" ("+alpNativeTypes[n.kind].ext+")"),a?null:')
replace('types:[{description:`AlpineOffice`,accept:{"application/json":[`.alpine`]}}]','types:[{description:alpNativeTypes[n.kind].label,accept:{[alpNativeTypes[n.kind].mime]:[alpNativeTypes[n.kind].ext]}},{description:"AlpineOffice-Projekt (kompatibel)",accept:{"application/x-alpineoffice":[".alpine"]}}]')
replace('if(t.size>(/\\.pdf$/i.test(t.name)?60*1024*1024:26214400))','if(t.size>(/\\.pdf$/i.test(t.name)?60*1024*1024:/\\.(?:apdf|alpine)$/i.test(t.name)?85*1024*1024:26214400))')
replace('if(/\\.alpine$/i.test(t.name)){let e=JSON.parse(r);','if(/\\.alpine$/i.test(t.name)||alpNativeTypeByName(t.name)){const kind=alpNativeTypeByName(t.name);let e=JSON.parse(r),encrypted=e.format==="alpine-encrypted";')
replace('let t=Yn(e.document);await Un(t),q.set(t.id,t),Gn(t.id)}else throw','if(kind&&e.document?.kind!==kind)throw Error("Dateiendung und Dokumenttyp stimmen nicht überein.");let opened=Yn(e.document);await Un(opened),q.set(opened.id,opened),Gn(opened.id);return encrypted?null:opened}else throw')
replace('.alpine,.txt,.csv,.tsv,.pdf,.docx,.dotx,.odt,.xlsx','.awriter,.acalc,.aslides,.anotes,.apdf,.adraw,.alpine,.txt,.csv,.tsv,.pdf,.docx,.dotx,.odt,.xlsx')
replace('accept:".docx,.dotx,.odt,.txt,.alpine"','accept:".docx,.dotx,.odt,.txt,.alpine,.awriter"')
replace('if(handle.kind==="file")await Xn(await handle.getFile())','if(handle.kind==="file"){const opened=await Xn(await handle.getFile());if(opened&&alpNativeTypeByName(handle.name)===opened.kind){Dn.set(opened.id,handle);try{await S(J,"settings","readwrite",s=>s.put({fileDocumentId:opened.id,handle},"document-file:"+opened.id))}catch{}}}')
# Explicit caret snapshot before opening system picker; same action for either ribbon.
replace('let oe=e(`input`,{type:`file`','let alpImageRange=null;function alpPickWriterImage(){alpImageRange=V();oe.value="";oe.click()}let oe=e(`input`,{type:`file`')
replace(',i.isConnected&&p(`insertHTML`,e(`img`,{src:n,alt:t.name}).outerHTML)',';if(i.isConnected){let range=alpImageRange;alpImageRange=null;if(!range||!i.contains(range.commonAncestorContainer)){range=document.createRange();range.selectNodeContents(i);range.collapse(false)}p(`insertHTML`,e(`img`,{src:n,alt:t.name}).outerHTML,range)}')
replace('()=>{oe.value=``,oe.click()},"alp-large"','alpPickWriterImage,"alp-large"')
replace('C(`Ausgabe`,e(`div`,{class:`start-output-tools`}', 'C("Illustrationen",alpButton("Bild einfügen","▧",alpPickWriterImage,"alp-large")),C(`Ausgabe`,e(`div`,{class:`start-output-tools`}')
# Update page with actual worker progress and target version check.
start=s.index('function alpUpdatesPage(){');end=s.index('\nfunction hr()',start)
s=s[:start]+(src/'update-0210.js').read_text()+'\n'+s[end:]
# Use existing module artwork on a paper-style file icon, generated in build as PNG data.
manifest=json.loads((root/'manifest.webmanifest').read_text());icons=json.loads((src/'native-icons-0210.json').read_text());extra=[]
for kind,typ in types.items():
 name='assets/file-'+kind+'.png';(root/name).write_bytes(base64.b64decode(icons[kind]));extra.append(name)
 manifest['file_handlers'].append({'action':'./','accept':{typ['mime']:[typ['ext']]},'icons':[{'src':name,'sizes':'96x96','type':'image/png'}],'launch_type':'single-client'})
(root/'manifest.webmanifest').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
js.write_text(s)
css.write_text(css.read_text()+'''\n.alp-update-progress{margin-block:12px;display:grid;gap:6px;max-width:620px}.alp-update-progress[hidden]{display:none}.alp-update-progress progress{width:100%;height:13px;accent-color:#1967a2}.alp-update-progress small{color:inherit}.writer-toolbar[data-writer-tab="Start"] .start-output-tools .alp-ribbon-button{min-width:0;width:100%;display:flex;align-items:center;justify-content:flex-start;gap:.22rem;white-space:nowrap;font-size:inherit}.writer-toolbar[data-writer-tab="Start"] .start-output-tools .alp-ribbon-button .alp-ribbon-caption{white-space:normal;overflow-wrap:normal}\n''')
renames={p.name:p.name.replace('-0209.','-0210.') for p in (js,css)}
for p in list(assets.glob('*.js'))+list(assets.glob('*.css'))+[sw,html]:
 data=p.read_text();new=data
 for a,b in renames.items():new=new.replace(a,b)
 if new!=data:p.write_text(new)
for p in (js,css):p.rename(p.with_name(renames[p.name]))
notes=['Eigene Dateiformate und Dateisymbole für alle sechs AlpineOffice-Module.','Bestehende AlpineOffice- und Office-Dateien weiterhin öffnen und exportieren.','Update-Fortschritt anhand tatsächlich zwischengespeicherter Dateien.','Bild direkt aus Start und Einfügen in AlpineWriter an der Cursorposition einfügen.']
(root/'version.json').write_text(json.dumps({'version':'0.2.10','date':'2026-12-27','notes':notes},ensure_ascii=False))
v=sw.read_text();v=re.sub(r"(const cacheName = prefix \+ ')[^']+(')",lambda m:m[1]+"pages-0210-"+hashlib.sha256((s+(src/'update-0210.js').read_text()).encode()).hexdigest()[:10]+m[2],v)
m=re.search(r'const files = (\[.*?\]);',v);files=sorted(set(json.loads(m[1])+extra));v=v[:m.start(1)]+json.dumps(files)+v[m.end(1):]
start=v.index("self.addEventListener('install'");end=v.index("self.addEventListener('activate'",start)
v=v[:start]+'''const releaseVersion = '0.2.10';
let progress = {type:'ALP_UPDATE_PROGRESS',version:releaseVersion,completed:0,total:files.length,phase:'downloading'};
async function publish(phase,completed=progress.completed){
  progress={...progress,phase,completed};
  for(const client of await self.clients.matchAll({includeUncontrolled:true,type:'window'}))client.postMessage(progress);
}
self.addEventListener('message',event=>{
  if(event.data?.type!=='ALP_UPDATE_STATUS')return;
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    const completed=(await cache.keys()).filter(req=>known.has(req.url)).length;
    event.source?.postMessage({...progress,completed,phase:completed===files.length?'ready':'downloading'});
  })());
});
self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    try{
      await publish('downloading',0);
      for(let offset=0;offset<files.length;offset+=8){
        const group=files.slice(offset,offset+8);
        const results=await Promise.allSettled(group.map(file=>cache.add(new Request(new URL(file,scope),{cache:'reload'}))));
        const done=results.filter(item=>item.status==='fulfilled').length;
        await publish('downloading',offset+done);
        if(done!==group.length)throw Error('Asset download failed');
      }
      await publish('ready',files.length);
      await self.skipWaiting();
    }catch(error){await publish('error');await caches.delete(cacheName);throw error}
  })());
});
\n'''+v[end:]
v=v.replace('await self.clients.claim();','await self.clients.claim();\n    await publish("ready",files.length);')
sw.write_text(v)
for f in files:assert (root/f).is_file(),f
print('0.2.10: native formats, actual update progress and Writer image insertion')
