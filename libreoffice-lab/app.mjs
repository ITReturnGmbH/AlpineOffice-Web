import {WorkerBrowserConverter,createWasmPaths} from '@matbee/libreoffice-converter/browser';
import JSZip from 'jszip';
const $=id=>document.getElementById(id);
const state={engine:null,original:null,bytes:null,name:'',format:'',page:0,count:0,busy:false};
const controls=()=>{const ready=!!state.engine,doc=!!state.bytes;
  $('init').disabled=state.busy||ready;$('file').disabled=state.busy||!ready;
  for(const id of ['find','replacement','replace','reset'])$(id).disabled=state.busy||!doc;
  for(const el of document.querySelectorAll('[data-format]'))el.disabled=state.busy||!doc;
  $('prev').disabled=state.busy||!doc||state.page===0;$('next').disabled=state.busy||!doc||state.page+1>=state.count;
};
function status(message){$('status').textContent=message;}
async function task(action){if(state.busy)return;state.busy=true;controls();try{await action();}catch(e){status('Fehler: '+(e?.message||String(e)));}finally{state.busy=false;controls();}}
function copy(data){return new Uint8Array(data);}
const paths=()=>createWasmPaths(new URL('wasm/',location.href).href);
async function start(){
 if(!crossOriginIsolated||typeof SharedArrayBuffer==='undefined')throw Error('Dieser Server benötigt COOP/COEP-Header. Der bestehende GitHub-Pages-Stand bleibt unverändert.');
 $('progress').hidden=false;$('progress').removeAttribute('value');
 const engine=new WorkerBrowserConverter({...paths(),browserWorkerJs:new URL('vendor/browser.worker.js',location.href).href,enableProgressTracking:true,onProgress(p){if(Number.isFinite(p.percent))$('progress').value=p.percent;status('LibreOffice: '+p.message);}});
 try{await engine.initialize();state.engine=engine;status('LibreOffice-Technologie bereit.');}catch(e){try{await engine.destroy()}catch{}throw e;}finally{$('progress').hidden=true;}
}
async function inspect(data,format,page=0){
 const info=await state.engine.getDocumentInfo(copy(data),{inputFormat:format});
 if(info.documentType!==0)throw Error('Nur Writer-Dokumente sind in diesem Test zugelassen.');
 const count=Number(info.pageCount);if(!Number.isInteger(count)||count<1)throw Error('Keine Seiten erkannt.');
 const index=Math.max(0,Math.min(page,count-1));
 const preview=await state.engine.renderPage(copy(data),{inputFormat:format},index,850);
 if(!preview.width||!preview.height||preview.data.length!==preview.width*preview.height*4)throw Error('Ungültige Seitenvorschau.');
 return {count,index,preview};
}
function show(next){state.count=next.count;state.page=next.index;
 const c=$('canvas');c.width=next.preview.width;c.height=next.preview.height;
 c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(next.preview.data),c.width,c.height),0,0);
 c.hidden=false;$('empty').hidden=true;$('pages').textContent=(state.page+1)+' / '+state.count;$('filename').textContent=state.name;
}
async function open(file){if(!file)return;const format=file.name.split('.').pop().toLowerCase();
 if(!['docx','odt'].includes(format)||!file.size||file.size>30*1024*1024)throw Error('Bitte eine DOCX- oder ODT-Datei bis 30 MB auswählen.');
 status('Dokument wird lokal geladen …');const data=new Uint8Array(await file.arrayBuffer());const next=await inspect(data,format);
 state.original=copy(data);state.bytes=copy(data);state.name=file.name;state.format=format;show(next);status('Dokument geöffnet. Originaldatei bleibt unverändert.');
}
// Verify actual Office XML independently of the rendering/conversion engine.
async function extract(data,format=state.format){
 const zip=await JSZip.loadAsync(data);const name=format==='docx'?'word/document.xml':'content.xml';
 const entry=zip.file(name);if(!entry)throw Error('Office-Datei enthält keinen Dokumenttext.');
 const xml=new DOMParser().parseFromString(await entry.async('string'),'application/xml');
 if(xml.querySelector('parsererror'))throw Error('Dokument-XML ist ungültig.');
 const word='http://schemas.openxmlformats.org/wordprocessingml/2006/main',odf='urn:oasis:names:tc:opendocument:xmlns:text:1.0';
 if(format==='docx')return [...xml.getElementsByTagNameNS(word,'p')].map(p=>[...p.getElementsByTagNameNS(word,'t')].map(t=>t.textContent).join('')).join('\n');
 const body=xml.getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:office:1.0','text')[0];
 if(!body)throw Error('Kein ODF-Textkörper.');
 const flatten=node=>{if(node.nodeType===3)return node.nodeValue;if(node.namespaceURI===odf){if(node.localName==='s')return ' '.repeat(Math.min(10000,Number(node.getAttributeNS(odf,'c'))||1));if(node.localName==='tab')return '\t';if(node.localName==='line-break')return '\n';}return [...node.childNodes].map(flatten).join('');};
 return [...body.getElementsByTagNameNS(odf,'*')].filter(n=>['p','h'].includes(n.localName)).map(flatten).join('\n');
}
async function replace(){
 const find=$('find').value,replacement=$('replacement').value;
 if(!find||find===replacement||/[\r\n]/.test(find+replacement))throw Error('Einen anderen, einzeiligen Text eingeben.');
 status('Text wird mit LibreOffice in einer Kopie ersetzt …');
 const before=await extract(state.bytes);if(!before.includes(find))throw Error('Der exakte Suchtext wurde nicht gefunden.');
 const result=await state.engine.editText(copy(state.bytes),{inputFormat:state.format},{findText:find,replaceText:replacement});
 if(!result.success||!result.modifiedDocument?.length)throw Error('LibreOffice konnte die Änderung nicht speichern.');
 const after=await extract(result.modifiedDocument);
 if(after!==before.split(find).join(replacement))throw Error('Die Änderung konnte nicht eindeutig verifiziert werden. Original und bisherige Kopie bleiben erhalten.');
 const next=await inspect(result.modifiedDocument,state.format,state.page);
 state.bytes=copy(result.modifiedDocument);show(next);status('Textänderung in Kopie verifiziert.');
}
async function save(format){status('Export wird lokal erstellt …');
 const mime={docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',odt:'application/vnd.oasis.opendocument.text'};
 const r=format===state.format?{data:copy(state.bytes),filename:state.name,mimeType:mime[format]}:await state.engine.convert(copy(state.bytes),{inputFormat:state.format,outputFormat:format},state.name);
 if(!r.data?.length)throw Error('Leere Ausgabedatei.');
 if(format==='docx'||format==='odt'){const expected=await extract(state.bytes,state.format),actual=await extract(r.data,format);if(expected!==actual)throw Error('Der exportierte Text weicht von der Arbeitskopie ab. Kein Download erstellt.');}
 const url=URL.createObjectURL(new Blob([r.data],{type:r.mimeType}));const a=document.createElement('a');a.href=url;a.download=r.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);status(format.toUpperCase()+' exportiert.');}
$('init').onclick=()=>task(start);$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';task(()=>open(f));};
$('replace').onclick=()=>task(replace);$('reset').onclick=()=>task(async()=>{const next=await inspect(state.original,state.format);state.bytes=copy(state.original);show(next);status('Original wiederhergestellt.');});
$('prev').onclick=()=>task(async()=>show(await inspect(state.bytes,state.format,state.page-1)));
$('next').onclick=()=>task(async()=>show(await inspect(state.bytes,state.format,state.page+1)));
document.querySelectorAll('[data-format]').forEach(el=>el.onclick=()=>task(()=>save(el.dataset.format)));controls();
