import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyParagraphOrigin,blankDocxBody,replacementPlan,insertionStarts,manualStarts,terminalPageBreak,simpleBodySelection,bodyBreaks,clickOrigin,dragRange,toggledFlags,comparableParagraphs,matchesReplacement,tableStructure,guardWorker,searchSteps,isSingleInsertion,removeEdge,insertionEnd,insertionPosition,cursorPosition,stepPosition,selectionBoxes,selectionRange,paragraphTarget,wordTarget,adjacentText} from './safety.mjs';

test('insertion preserves every other character, including repeated boundaries',()=>{
 for(const old of ['','aaaa','aababb','Österreich','abc\nabc']){
  for(const value of ['a','aa','aba','\nä','🇦🇹']){
   for(let i=0;i<=old.length;i++)
    assert.ok(isSingleInsertion(old,old.slice(0,i)+value+old.slice(i),value));
  }
 }
 assert.ok(!isSingleInsertion('abc','axdc','x'));
 assert.ok(!isSingleInsertion('abc','abxc','X'));
 const long='a'.repeat(150000);
 assert.ok(isSingleInsertion(long,long+'ß','ß'));
});
test('cursor insertion must be adjacent to the native word hit',()=>{
 const old='AlpineOffice Test\nSchluss';
 for(const pos of [0,2,12])
  assert.ok(isSingleInsertion(old,old.slice(0,pos)+'Ö'+old.slice(pos),'Ö','AlpineOffice'));
 assert.ok(!isSingleInsertion(old,old+'Ö','Ö','AlpineOffice'));
 assert.ok(!isSingleInsertion(old,old+'Ö','Ö',''));
 assert.ok(isSingleInsertion('aab','aaab','a','b'));
 assert.ok(isSingleInsertion('rot rot','rot rÄot','Ä','rot'));
});
test('edge deletion respects grapheme clusters',()=>{
 assert.equal(removeEdge('Öl🇦🇹',true),'Öl');
 assert.equal(removeEdge('a\u0308pfel',false),'pfel');
 assert.throws(()=>removeEdge('👩‍💻',true));
});
for(const reason of ['timeout','error','messageerror']){
 test('worker '+reason+' settles all requests and prevents reuse',async()=>{
  let stops=0,terminated=0;
  const engine={
   worker:Object.assign(new EventTarget(),{terminate(){terminated++;}}),
   pendingRequests:new Map(),
   sendMessage(type){
    if(type==='ready')return Promise.resolve(42);
    return new Promise((resolve,reject)=>this.pendingRequests.set(type,{resolve,reject}));
   }
  };
  guardWorker(engine,()=>stops++,20);
  assert.equal(await engine.sendMessage('ready'),42);
  const pending=['load','render'].map(key=>assert.rejects(engine.sendMessage(key),/erneut starten/));
  if(reason!=='timeout')engine.worker.dispatchEvent(new Event(reason));
  await Promise.all(pending);
  assert.equal(engine.pendingRequests.size,0);
  assert.equal(terminated,1);assert.equal(stops,1);
  await assert.rejects(engine.sendMessage('ready'),/erneut starten/);
 });
}

import {sealDraft,verifyDraft} from './safety.mjs';
test('local snapshots are isolated and corruption is rejected before restore',async()=>{
 const source={bytes:Uint8Array.of(1,2),original:Uint8Array.of(3),name:'Ä.odt',format:'odt'};
 const draft=await sealDraft(source);
 source.bytes[0]=4;
 assert.equal(draft.bytes[0],1);
 await verifyDraft(draft);
 await verifyDraft(source);
 for(const field of ['original','bytes','format','name','digest','version']){
  const broken=structuredClone(draft);
  if(broken[field] instanceof Uint8Array)broken[field][0]++;
  else delete broken[field];
  await assert.rejects(verifyDraft(broken),/Prüfsumme/);
 }
});

import JSZip from 'jszip';
import {checkOfficeZipSizes} from './archive.mjs';
test('archive checks run before expansion and reject active parts',async()=>{
 const zip=new JSZip();
 zip.file('content.xml','<document/>');
 for(const compression of ['STORE','DEFLATE']){
  const bytes=await zip.generateAsync({type:'uint8array',compression});
  checkOfficeZipSizes(bytes,'content.xml');
  assert.throws(()=>checkOfficeZipSizes(bytes.slice(0,-1),'content.xml'));
  assert.throws(()=>checkOfficeZipSizes(bytes,'word/document.xml'));
  bytes[30]^=1;
  assert.throws(()=>checkOfficeZipSizes(bytes,'content.xml'),/Widersprüchliche/);
 }
 zip.file('Basic/Module1.xml','');
 const active=await zip.generateAsync({type:'uint8array'});
 assert.throws(()=>checkOfficeZipSizes(active,'content.xml'),/Aktive Office/);
});

test('idle worker failure after successful initialization disables the engine once',async()=>{
 let stops=0;
 const worker=Object.assign(new EventTarget(),{terminate(){this.stopped=true;}});
 const engine={worker,pendingRequests:new Map(),sendMessage:async()=>true};
 guardWorker(engine,()=>stops++);
 await engine.sendMessage('init');
 await engine.sendMessage('render');
 worker.dispatchEvent(new Event('messageerror'));
 worker.dispatchEvent(new Event('error'));
 assert.equal(stops,1);
 assert.ok(worker.stopped);
 assert.equal(engine.worker,null);
 await assert.rejects(engine.sendMessage('render'),/ausgefallen/);
});

import {verifiedOfficeZip} from './archive.mjs';
test('valid stored and deflated entries including stream descriptors',async()=>{
 for(const compression of ['STORE','DEFLATE']){
  for(const streamFiles of [true,false]){
   const bytes=await new JSZip().file('content.xml','<p>Grüße</p>').file('Bilder/Foto.png','abc')
    .generateAsync({type:'uint8array',compression,streamFiles});
   const zip=await verifiedOfficeZip(bytes,'content.xml',JSZip);
   assert.equal(await zip.file('content.xml').async('text'),'<p>Grüße</p>');
  }
 }
});
test('damage to an unrelated image stops the import before JSZip',async()=>{
 const bytes=await new JSZip().file('content.xml','<p/>').file('image.png','abc')
  .generateAsync({type:'uint8array',compression:'STORE'});
 const image=checkOfficeZipSizes(bytes,'content.xml').find(p=>p.name==='image.png');
 bytes[image.start]^=1;
 await assert.rejects(verifiedOfficeZip(bytes,'content.xml',null),/Prüfsumme/);
});
test('actual decompression is bounded even when both headers agree on an incorrect size',async()=>{
 const bytes=await new JSZip().file('content.xml','A'.repeat(65536))
  .generateAsync({type:'uint8array',compression:'DEFLATE'});
 const header=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const directory=header.getUint32(bytes.length-6,true);
 for(const size of [1,65537]){
  header.setUint32(22,size,true);
  header.setUint32(directory+24,size,true);
  await assert.rejects(verifiedOfficeZip(bytes,'content.xml',null),/Größenangabe|ZIP-Größe/);
 }
});

test('cursor follows only an unambiguous or previously verified insertion offset',()=>{
 assert.equal(insertionEnd('Alpen','Al♥pen','♥'),3);
 assert.equal(insertionEnd('Alpen','Al♥pen','♥',2),3);
 assert.equal(insertionEnd('Alpen','Al♥pen','♥',3),null);
 assert.equal(insertionEnd('aaaa','aaaaa','a'),null);
 assert.equal(insertionEnd('aaaa','aaaaa','a',2),3);
 assert.equal(insertionEnd('a','👋a','👋'),2);
 assert.equal(insertionEnd('abc','axbc','q'),null);
 assert.equal(insertionEnd('abc','axbd','x'),null);
});
test('native cursor geometry excludes stale pages and invalid rectangles',()=>{
 const pageBox='284, 284, 12000, 16000';
 assert.deepEqual(cursorPosition({pageBox,box:'1484, 2084, 0, 400'},2),{point:[2,.1,.125],height:.025});
 for(const box of ['EMPTY','284,284,100,100','284,284,0,0','284,16284,0,200','0,0,0,30',null])
  assert.equal(cursorPosition({box,pageBox},0),null);
 assert.equal(cursorPosition(null,0),null);
});

test('native arrows cannot split characters, emoji or paragraphs',()=>{
 const text='a\u0308👩‍💻\nb';
 assert.deepEqual(adjacentText(text,0,1),{value:'a\u0308',offset:2});
 assert.deepEqual(adjacentText(text,2,-1),{value:'a\u0308',offset:0});
 assert.deepEqual(adjacentText(text,2,1),{value:'👩‍💻',offset:7});
 assert.deepEqual(adjacentText(text,7,-1),{value:'👩‍💻',offset:2});
 for(const [offset,direction] of [[0,-1],[1,1],[4,-1],[7,1],[8,-1],[9,1],[2,0]])
  assert.equal(adjacentText(text,offset,direction),null);
});

import {packBackup,unpackBackup,maxBackupSize} from './portable.mjs';
test('portable backups preserve Unicode names and replace names unreadable by v1',async()=>{
 for(const format of ['odt','docx']){
  for(const name of ['Überblick 日本語.'+format,'x'.repeat(240),'x'.repeat(241),'a/b','a\\b','a\0b','']){
   const source={name,format,original:Uint8Array.of(1,2),bytes:Uint8Array.of(3,4)};
   const packed=packBackup(source);
   source.original.fill(9);source.bytes.fill(9);
   const {file}=await packed;
   const result=await unpackBackup(file);
   assert.equal(result.legacy,false);
   assert.equal(result.metadata.name,name.startsWith('Überblick')||name.length===240?name:'AlpineWriter.'+format);
   assert.deepEqual(result.original,Uint8Array.of(1,2));
   assert.deepEqual(result.working,Uint8Array.of(3,4));
  }
 }
});

test('portable backups reject changed headers, truncation and oversized input',async()=>{
 const source={name:'Ziel.odt',format:'odt',original:Uint8Array.of(11),bytes:Uint8Array.of(12)};
 const {file}=await packBackup(source);
 const bytes=Buffer.from(await file.arrayBuffer());
 for(const key of ['Ziel.odt','originalSha256','workingLength','headerSha256']){
  const broken=Buffer.from(bytes);
  const position=broken.indexOf(key);
  assert.ok(position>=13);
  broken[position]^=1;
  await assert.rejects(unpackBackup(new Blob([broken])));
 }
 for(const invalid of [file.slice(0,8),file.slice(0,-1),new Blob([file,'x'])])
  await assert.rejects(unpackBackup(invalid));
 await assert.rejects(unpackBackup({size:maxBackupSize+1}),/groß/);
 await assert.rejects(packBackup({...source,bytes:new Uint8Array()}),/Dokumente/);
});

test('word movements respect German words, punctuation, graphemes and paragraph boundaries',()=>{
 const text='Vor\nÜber,  die\tEnde';
 assert.deepEqual(wordTarget(text,14,-1),{value:'die',offset:11,steps:3});
 assert.deepEqual(wordTarget(text,11,-1),{value:'Über,  ',offset:4,steps:7});
 assert.deepEqual(wordTarget(text,4,1),{value:'Über,  ',offset:11,steps:7});
 assert.deepEqual(wordTarget(text,11,1),{value:'die',offset:14,steps:3});
 assert.deepEqual(wordTarget('a\u0308!',0,1),{value:'a\u0308!',offset:3,steps:2});
 for(const [offset,direction] of [[4,-1],[14,1],[0,-1],[19,1],[3,1]])assert.equal(wordTarget(text,offset,direction),null);
 assert.equal(wordTarget('x'.repeat(65),0,1),null);
});

test('converter source pack rejects an altered browser reference before writing',async()=>{
 const {writeSources}=await import('./converter-sources.mjs');
 const {readFile}=await import('node:fs/promises');
 const manifest=JSON.parse(await readFile(new URL('engine-sources.json',import.meta.url)));
 manifest.typescriptSha256['src/browser.ts']='0'.repeat(64);
 const root=new URL('node_modules/@matbee/libreoffice-converter',import.meta.url).pathname;
 await assert.rejects(()=>writeSources(root,'missing-output',manifest,'browser.worker.global.js'),
  {message:'Review converter source ../src/browser.ts'});
});

test('paragraph keys stop at newlines and use complete graphemes within the worker limit',()=>{
 const text='Vor\nÄ 🏔️!\nNach';
 const end=text.lastIndexOf('\n');
 assert.deepEqual(paragraphTarget(text,end,-1),{value:'Ä 🏔️!',offset:4,steps:4});
 assert.deepEqual(paragraphTarget(text,4,1),{value:'Ä 🏔️!',offset:end,steps:4});
 assert.equal(paragraphTarget(text,4,-1),null);
 assert.equal(paragraphTarget(text,end,1),null);
 assert.equal(paragraphTarget(text,5,1),null);
 assert.equal(paragraphTarget('a\tb',0,1),null);
 assert.equal(paragraphTarget('a'.repeat(501),501,-1),null);
 assert.equal(paragraphTarget('a'.repeat(500),500,-1).steps,500);
});

test('selection validates both grapheme boundaries, direction, size and separators',()=>{
 const text='aÖßA\u0308😀';
 assert.deepEqual(selectionRange(text,1,7),{start:1,direction:1,value:'ÖßA\u0308😀',steps:4,offset:7});
 assert.deepEqual(selectionRange(text,7,1),{start:1,direction:-1,value:'ÖßA\u0308😀',steps:4,offset:1});
 for(const index of [-1,0,4,6,8,1.5,NaN])assert.equal(selectionRange(text,0,index),null);
 for(const sep of ['\n','\r','\t'])assert.equal(selectionRange('a'+sep+'b',0,3),null);
 assert.equal(selectionRange('a'.repeat(501),501,0),null);
 assert.equal(selectionRange('a'.repeat(500),500,0).steps,500);
});

test('native highlights map all rectangles relative to the page and reject partial geometry',()=>{
 const boxes=selection=>selectionBoxes({pageBox:'284, 284, 12000, 16000',selection});
 assert.deepEqual(boxes('1484, 1884, 600, 400; 284, 2284, 300, 400;'),[
  {left:.1,top:.1,width:.05,height:.025},{left:0,top:.125,width:.025,height:.025}
 ]);
 for(const bad of [null,undefined,'','EMPTY','284,284,100,100;bad','280,284,100,100',
   '284,284,12001,1','284,284,0,1','284,16284,1,1','284,284,1,1;'.repeat(129)])
  assert.deepEqual(boxes(bad),[]);
 assert.deepEqual(selectionBoxes({pageBox:'0,0,0,0',selection:'1,1,1,1'}),[]);
});

test('DOCX table check rejects redistributed paragraphs, rows, nesting and changed merges',()=>{
 const w=(localName,...children)=>({localName,children,namespaceURI:'http://schemas.openxmlformats.org/wordprocessingml/2006/main',getAttributeNS:()=>null});
 const p=w('p'),cell=(...nodes)=>w('tc',...nodes),row=(...cells)=>w('tr',...cells);
 const shape=(...rows)=>tableStructure(w('body',w('tbl',...rows)));
 const a=cell(p,p),b=cell(p),original=shape(row(a,b));
 assert.equal(original,shape(row(cell(w('p',w('r')),p),b)));
 assert.notEqual(original,shape(row(b,a)));
 assert.notEqual(original,shape(row(a),row(b)));
 assert.notEqual(original,shape(row(cell(p,w('tbl',row(b))),b)));
 for(const prop of ['gridSpan','vMerge','hMerge','gridBefore','gridAfter']){
  const merged=val=>shape(row(cell(w('tcPr',{...w(prop),getAttributeNS:()=>val}),p,p),b));
  assert.notEqual(original,merged(null));
  assert.notEqual(merged('2'),merged('3'));
 }
});

test('ODT table check distinguishes covered cells and spans without expanding repetitions',()=>{
 const ns='urn:oasis:names:tc:opendocument:xmlns:table:1.0';
 const node=(localName,children=[],attrs={})=>({localName,children,namespaceURI:ns,getAttributeNS:(uri,k)=>uri===ns?attrs[k]??null:null});
 const p={...node('p'),namespaceURI:ns.replace(':table:',':text:')};
 const shape=(attrs={},second='table-cell',extra=false)=>tableStructure(node('table',[
  node('table-row',[node('table-cell',extra?[p,p]:[p],attrs),node(second,[p])])
 ]));
 assert.notEqual(shape(),shape({},'covered-table-cell'));
 assert.notEqual(shape(),shape({},'table-cell',true));
 for(const attr of ['number-columns-spanned','number-rows-spanned','number-columns-repeated','number-rows-repeated']){
  assert.equal(shape(),shape({[attr]:'1'}));
  assert.notEqual(shape(),shape({[attr]:'999999999'}));
 }
});

test('selection formatting changes only the requested flag and preserves adjacent runs',()=>{
 const flags=Uint8Array.of(7,0,1,4,0,7);
 const next=toggledFlags(flags,1,4,'italic');
 assert.deepEqual(next,Uint8Array.of(7,2,3,6,2,7));
 assert.deepEqual(toggledFlags(next,1,4,'italic'),flags);
 assert.deepEqual(toggledFlags(flags,0,1,'bold'),Uint8Array.of(6,0,1,4,0,7));
 assert.deepEqual(toggledFlags(flags,5,1,'underline'),Uint8Array.of(7,0,1,4,0,3));
 assert.deepEqual(flags,Uint8Array.of(7,0,1,4,0,7));
});

test('mixed direct formatting applies uniformly before toggling off',()=>{
 for(const [kind,bit] of [['bold',1],['italic',2],['underline',4]]){
  const flags=Uint8Array.of(7,bit,0,7,0,bit);
  const next=toggledFlags(flags,1,4,kind);
  assert.deepEqual(next,Uint8Array.of(7,bit,bit,7,bit,bit));
  assert.deepEqual(toggledFlags(next,1,4,kind),Uint8Array.of(7,0,0,7&~bit,0,bit));
 }
});

test('selection formatting rejects invalid ranges and unknown commands',()=>{
 const flags=new Uint8Array(66);
 flags[3]=3;
 for(const args of [[-1,1,'bold'],[1,0,'bold'],[2,65,'bold'],
  [66,1,'underline'],[.5,2,'italic'],[1,2.1,'italic'],[0,2,'constructor']])
  assert.equal(toggledFlags(flags,...args),null);
});

test('long paragraph selection retains grapheme boundaries and only toggles its range',()=>{
 const paragraph='ab '.repeat(166)+'A\u0308';
 const text='X\n'+paragraph+'\nY';
 assert.equal(paragraphTarget(text,2,1).steps,499);
 assert.equal(selectionRange(text,2,501),null);
 assert.equal(selectionRange(text,502,2).value,paragraph);
 const flags=new Uint8Array(text.length);
 assert.equal(toggledFlags(flags,1,501,'bold'),null);
 assert.deepEqual(toggledFlags(flags,2,500,'italic'),flags.slice().fill(2,2,502));
 assert.equal(selectionRange(text,3,503),null);
});

test('mouse selection locates a unique interval in either direction',()=>{
 const box=x=>({box:x+', 50, 0, 20',pageBox:'0, 0, 1000, 1000',selection:'20, 50, 50, 20'});
 for(const reverse of [false,true]){
  const hit={text:'Öl',anchor:box(reverse?70:20),cursor:box(reverse?20:70)};
  const result=dragRange('X\nÖl und Wasser',2,hit);
  assert.equal(result.range.start,2);
  assert.equal(result.anchor.offset,reverse?4:2);
  assert.equal(result.range.offset,reverse?2:4);
  assert.equal(result.range.direction,reverse?-1:1);
  assert.equal(result.boxes.length,1);
 }
});

test('mouse selection rejects ambiguous offsets, split graphemes and invalid geometry',()=>{
 const anchor={box:'20, 50, 0, 20',pageBox:'0, 0, 1000, 1000'};
 const cursor={...anchor,box:'90, 50, 0, 20',selection:'20, 50, 70, 20'};
 for(const [text,value] of [['aaaa','aaa'],['Wien Wien','Wien'],['Ort',''],['Öl','Wien'],
  ['a\nb','a\nb'],['a\tb','a\tb'],['A\u0308','A'],['x'.repeat(501),'x'.repeat(501)]]){
  assert.equal(dragRange(text,0,{text:value,anchor,cursor}),null);
 }
 for(const change of [{selection:''},{box:anchor.box},{pageBox:'0, 0, 500, 500'},{box:'invalid'}]){
  assert.equal(dragRange('A',0,{text:'A',anchor,cursor:{...cursor,...change}}),null);
 }
});

test('verified native boundaries locate repeated and overlapping selections',()=>{
 const box=x=>({box:x+', 50, 0, 20',pageBox:'0, 0, 1000, 1000',selection:'20, 50, 50, 20'});
 const hit={text:'Wien',anchor:box(20),cursor:box(70)};
 const text='Graz\nWien Wien';
 assert.equal(dragRange(text,0,hit,5).range.offset,9);
 assert.equal(dragRange(text,0,hit,10).range.offset,14);
 assert.equal(dragRange(text,0,{...hit,anchor:box(70),cursor:box(20)},14).range.offset,10);
 assert.equal(dragRange('aaaa',0,{...hit,text:'aa'},1).range.start,1);
 for(const offset of [null,NaN,0,3,-2,4.5,6,9,11,14,100])assert.equal(dragRange(text,0,hit,offset),null);
 assert.equal(dragRange('A\u0308A\u0308',0,{...hit,text:'A'},2),null);
});

test('first cursor key requires a matching native selection next to the click',()=>{
 const box=x=>({box:x+', 50, 0, 20',pageBox:'0, 0, 1000, 1000',selection:'20, 50, 10, 20'});
 assert.deepEqual(clickOrigin([0,.021,.055],box(30),1),{point:[0,.02,.06],height:.02});
 assert.deepEqual(clickOrigin([0,.029,.065],box(20),-1),{point:[0,.03,.06],height:.02});
 for(const point of [[0,.22,.06],[0,.02,.1],[0,NaN,.06],null]){
  assert.equal(clickOrigin(point,box(30),1),null);
 }
 for(const cursor of [null,box(20),box(31),{...box(30),selection:'20, 50, 10, 20;40, 50, 10, 20'}]){
  assert.equal(clickOrigin([0,.02,.06],cursor,1),null);
 }
});

test('whole text selection requires every paragraph to belong to the simple document body',()=>{
 const body={ownerDocument:{getElementsByTagNameNS:()=>[]}};
 const para=()=>({parentElement:body,localName:'p',namespaceURI:'urn:oasis:names:tc:opendocument:xmlns:text:1.0',
  children:[],getAttributeNS:()=>null});
 const a=para(),b=para();
 assert.equal(simpleBodySelection(body,[],[]),false);
 assert.equal(simpleBodySelection(body,[a],['Wien']),true);
 assert.equal(simpleBodySelection(body,[a],['A\tB']),false);
 assert.equal(simpleBodySelection(body,[a,b],['Wien','Graz']),true);
 b.parentElement={localName:'table-cell'};
 assert.equal(simpleBodySelection(body,[a,b],['Wien','Graz']),false);
 assert.equal(simpleBodySelection(body,[b],['Graz']),false);
 a.children=[{localName:'frame'}];
 assert.equal(simpleBodySelection(body,[a],['Foto']),false);
});

test('only consecutive plain body paragraphs allow crossing in both directions',()=>{
 const ns='urn:oasis:names:tc:opendocument:xmlns:text:1.0';
 const body={ownerDocument:{getElementsByTagNameNS:()=>[]}};
 const para=()=>({parentElement:body,localName:'p',namespaceURI:ns,children:[],getAttributeNS:()=>null});
 const a=para(),b=para(),c=para();
 a.nextElementSibling=b;b.nextElementSibling=c;
 const lines=['Ö','', 'Graz'],text=lines.join('\n');
 const allowed=()=>bodyBreaks(body,[a,b,c],lines);
 assert.deepEqual([...allowed()],[1,2]);
 assert.equal(adjacentText(text,1,1,allowed()).offset,2);
 assert.equal(adjacentText(text,3,-1,allowed()).offset,2);
 assert.equal(selectionRange(text,4,0,allowed()).value,'Ö\n\nG');
 assert.equal(selectionRange(text,0,4,new Set([1])),null);
 assert.equal(selectionRange(text,0,4),null);
 for(const value of ['soft\nbreak','a\tb']){
  assert.equal(bodyBreaks(body,[a,b,c],['Ö',value,'Graz']).size,0);
 }
 b.parentElement={};
 assert.equal(allowed().size,0);
 b.parentElement=body;
 b.getAttributeNS=()=>'Heading';
 assert.equal(allowed().size,0);
 b.getAttributeNS=()=>null;
 a.nextElementSibling={};
 assert.deepEqual([...allowed()],[2]);
 b.children=[{namespaceURI:ns,localName:'line-break'}];
 assert.equal(allowed().size,0);
});

test('DOCX joins reject lists, explicit page breaks, styled runs and fields',()=>{
 const body={},namespaceURI='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const node=(localName,...children)=>({parentElement:body,localName,namespaceURI,children,getAttributeNS:()=>null});
 const a=node('p',node('r',node('t'))),b=node('p');
 a.nextElementSibling=b;
 const allowed=()=>bodyBreaks(body,[a,b],['Wien','Graz']);
 assert.deepEqual([...allowed()],[4]);
 for(const child of [node('pPr',node('numPr')),node('r',node('br')),node('r',node('rPr',node('b'))),node('fldSimple')]){
  b.children=[child];
  assert.equal(allowed().size,0);
 }
});

test('zero spacing permits DOCX navigation while protected boundaries stay read-only',()=>{
 const body={},namespaceURI='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const node=(localName,...children)=>({parentElement:body,localName,namespaceURI,children});
 const spacing=node('spacing');
 spacing.attributes=['before','after'].map(localName=>({namespaceURI,localName,value:'0'}));
 const a=node('p'),b=node('p',node('pPr',spacing));
 a.nextElementSibling=b;
 const breaks=navigationOnly=>bodyBreaks(body,[a,b],['Wien','Graz'],{navigationOnly});
 assert.deepEqual([...breaks(true)],[4]);
 assert.equal(breaks(false).size,0);
 spacing.attributes[0].value='100';
 assert.equal(breaks(true).size,0);
});

test('insertions shift only subsequent manual page starts at verified paragraph offsets',()=>{
 const prior=['A\nB','Wien','Graz','Ende'];
 const actual=['A\nB','Wi','Neu','en','Graz','Ende'];
 assert.equal(insertionStarts('1,2,3',prior,actual,11,'\nNeu\n'),'1,4,5');
 assert.equal(insertionStarts('1,2,3',prior,actual,null,'\nNeu\n'),null);
 assert.equal(insertionStarts('1,2,3',prior,actual,10,'\nNeu\n'),null);
 assert.equal(insertionStarts('1,2,3',prior,['A','B','Wi','Neu\nen','Graz','Ende'],11,'\nNeu\n'),null);
 assert.equal(insertionStarts('1',['Wien','Graz'],['Wien','Zusatz','Graz'],11,'\nZusatz'),'2');
});

test('only terminal DOCX page breaks directly between body paragraphs match pageBreakBefore',()=>{
 const namespaceURI='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 function node(localName,...children){
  const n={localName,namespaceURI,children,lastElementChild:children.at(-1),getAttributeNS:()=>null};
  children.forEach((child,i)=>{child.parentElement=n;child.nextElementSibling=children[i+1];});
  return n;
 }
 const before=node('pageBreakBefore'),lead=node('p'),start=node('p',node('pPr',before));
 const original=manualStarts(node('body',lead,start),[lead,start]);
 assert.equal(original,'1');
 const br=node('br'),run=node('r',br),p=node('p',run),next=node('p');
 br.getAttributeNS=(_,key)=>key==='type'?'page':null;
 const body=node('body',p,next);
 assert.ok(terminalPageBreak(br));
 assert.equal(replacementPlan({body,paragraphs:[p,next]},['Wien','Graz'],4,'\n',''),null);
 assert.equal(manualStarts(body,[p,next]),original);
 assert.equal(bodyBreaks(body,[p,next],['Wien','Graz']).size,0);
 assert.deepEqual([...bodyBreaks(body,[p,next],['Wien','Graz'],{navigationOnly:true})],[4]);
 for(const n of [br,run,p]){
  const old=n.nextElementSibling;
  n.nextElementSibling=node('t');
  assert.equal(terminalPageBreak(br),false);
  assert.notEqual(manualStarts(body,[p,next]),original);
  n.nextElementSibling=old;
 }
 br.getAttributeNS=()=>null;
 assert.equal(terminalPageBreak(br),false);
 assert.equal(manualStarts(body,[p,next]),'');
});

test('manual page starts allow navigation without allowing selection edits or joins',()=>{
 const word='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const text='urn:oasis:names:tc:opendocument:xmlns:text:1.0';
 const style='urn:oasis:names:tc:opendocument:xmlns:style:1.0';
 const lines=['Wien','Graz'];
 const page={namespaceURI:style,localName:'paragraph-properties',children:[],attributes:[{}],
  getAttributeNS:(_,key)=>key==='break-before'?'page':null};
 const automatic={attributes:[{},{},{}],children:[page],getAttributeNS:(_,key)=>
  ({family:'paragraph',name:'NewPage','parent-style-name':'Standard'})[key]};
 const body={ownerDocument:{getElementsByTagNameNS:()=>[automatic]}};
 for(const namespaceURI of [word,text]){
  const node=(localName,...children)=>({parentElement:body,localName,namespaceURI,children,getAttributeNS:()=>null});
  const a=node('p'),b=node('p');
  a.nextElementSibling=b;
  if(namespaceURI===word)b.children=[node('pPr',node('pageBreakBefore'))];
  else b.getAttributeNS=()=> 'NewPage';
  const paragraphs=[a,b],navigate=()=>bodyBreaks(body,paragraphs,lines,{navigationOnly:true});
  assert.deepEqual([...navigate()],[4]);
  assert.equal(bodyBreaks(body,paragraphs,lines).size,0);
  assert.equal(replacementPlan({body,paragraphs},lines,4,'\n',''),null);
  if(namespaceURI===word)b.children[0].children.push(node('numPr'));
  else page.attributes.push({});
  assert.equal(navigate().size,0);
 }
});

test('replacements adjust later page starts and never consume a protected separator',()=>{
 const body={},namespaceURI='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const lines=['A\nB','Wien','Zusatz','Graz','Ende'];
 const paragraphs=lines.map(()=>({parentElement:body,localName:'p',namespaceURI,children:[]}));
 paragraphs.forEach((p,i)=>{p.nextElementSibling=paragraphs[i+1];});
 const pkg={body,paragraphs,starts:'1,3,4'};
 const plan=value=>replacementPlan(pkg,lines,8,'\n',value);
 assert.deepEqual(plan(''),{lines:['A\nB','WienZusatz','Graz','Ende'],starts:'1,2,3'});
 assert.deepEqual(plan('\nNeu\n'),{lines:['A\nB','Wien','Neu','Zusatz','Graz','Ende'],starts:'1,4,5'});
 assert.deepEqual(plan('\n'),{lines,starts:pkg.starts});
 assert.equal(replacementPlan(pkg,lines,15,'\n',''),null);
 assert.equal(replacementPlan(pkg,lines,8,'\nZusatz\n','\nNeu\n'),null);
});

test('replacement preserves untouched paragraph boundaries and empty inserted lines',()=>{
 const body={},namespaceURI='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const p=()=>({parentElement:body,localName:'p',namespaceURI,children:[]});
 const paragraphs=[p(),p(),p(),p()];
 paragraphs[1].nextElementSibling=paragraphs[2];
 const lines=['A\nB','Wien','Graz','Ende'];
 const plan=(at,value,replacement)=>replacementPlan({body,paragraphs},lines,at,value,replacement)?.lines??null;
 assert.deepEqual(plan(7,'n\nG','X\n\nÖ'),['A\nB','WieX','','Öraz','Ende']);
 assert.deepEqual(plan(6,'en','\nTirol\n'),['A\nB','Wi','Tirol','','Graz','Ende']);
 assert.deepEqual(plan(7,'n\nG','\n'),['A\nB','Wie','raz','Ende']);
 assert.equal(plan(1,'\n','X'),null);
 assert.equal(plan(5,'en','A\nB'),null);
 paragraphs[1].nextElementSibling={};
 assert.equal(plan(7,'n\nG','x\ny'),null);
 paragraphs[1].parentElement={};
 assert.equal(plan(6,'en','x\ny'),null);
 assert.deepEqual(plan(6,'en','rt'),['A\nB','Wirt','Graz','Ende']);
 assert.deepEqual(lines,['A\nB','Wien','Graz','Ende']);
});

test('converter source pack rejects missing inputs and an altered patch digest',async()=>{
 const {writeSources}=await import('./converter-sources.mjs');
 const {readFile}=await import('node:fs/promises');
 const manifest=JSON.parse(await readFile(new URL('engine-sources.json',import.meta.url)));
 const root=new URL('node_modules/@matbee/libreoffice-converter',import.meta.url).pathname;
 const build=()=>writeSources(root,'missing-output',manifest,'browser.worker.global.js');
 const patch='build/patches/wasm-build-fixes.patch';
 manifest.upstreamBuildSha256[patch]='0'.repeat(64);
 await assert.rejects(build,{message:'Review build source '+patch});
 delete manifest.upstreamBuildSha256[patch];
 await assert.rejects(build,{message:'Incomplete build sources'});
});

test('converter refuses incomplete runtime notices and altered licence or Core digests',async()=>{
 const {writeSources}=await import('./converter-sources.mjs');
 const {readFile}=await import('node:fs/promises');
 const manifest=JSON.parse(await readFile(new URL('engine-sources.json',import.meta.url)));
 const root=new URL('node_modules/@matbee/libreoffice-converter',import.meta.url).pathname;
 const build=()=>writeSources(root,'missing-output',manifest,'browser.worker.global.js');
 const notices=manifest.runtimeNotices;
 const grant=notices['libwebp-PATENTS.txt'];
 delete notices['libwebp-PATENTS.txt'];
 await assert.rejects(build,{message:'Incomplete runtime notices'});
 notices['libwebp-PATENTS.txt']=grant;
 const name='libxml2-dict.c.txt';
 const header=notices[name];
 notices[name]={...header,source:''};
 await assert.rejects(build,{message:'Review notice link '+name});
 notices[name]={...header,sha256:notices['libxml2-list.c.txt'].sha256};
 await assert.rejects(build,{message:'Review runtime source '+name});
 delete notices[name];
 notices['download.lst']=header;
 await assert.rejects(build,{message:'Incomplete runtime notices'});
 delete notices['download.lst'];
 notices[name]=header;
 const unicode=manifest.runtimeNotices['cldr-unicode-license.txt'];
 const original=unicode.sha256;
 unicode.sha256='0'.repeat(64);
 await assert.rejects(build,{message:'Review runtime source cldr-unicode-license.txt'});
 unicode.sha256=original;
 const license='libpng-LICENSE.txt';
 manifest.coreDownloadsSha256='0'.repeat(64);
 await assert.rejects(build,{message:'Review runtime source download.lst'});
 manifest.runtimeNotices[license].sha256='0'.repeat(64);
 await assert.rejects(build,{message:'Review runtime source '+license});
 delete manifest.runtimeNotices[license];
 await assert.rejects(build,{message:'Incomplete runtime notices'});
});

test('unknown converter reply cannot outlive the worker deadline',async()=>{
 const {WorkerBrowserConverter}=await import('@matbee/libreoffice-converter/browser');
 const engine=new WorkerBrowserConverter({browserWorkerJs:'http://localhost/test'});
 let stops=0;
 engine.worker=Object.assign(new EventTarget(),{
  postMessage({id}){
   queueMicrotask(()=>engine.handleWorkerMessage({data:{id,type:'unsupported-reply'}}));
  },
  terminate(){stops++;}
 });
 guardWorker(engine,()=>{},20);
 await assert.rejects(engine.sendMessage('test'),{name:'TimeoutError'});
 assert.equal(engine.pendingRequests.size,0);
 assert.equal(stops,1);
});

test('manual stop covers overlapping requests, ignores stale cancellation and prevents late success',async()=>{
 let cancel,hidden=0,stops=0;
 const engine={
  worker:Object.assign(new EventTarget(),{terminate(){stops++;}}),
  pendingRequests:new Map(),
  sendMessage(type){
   if(type==='ready')return Promise.resolve(42);
   return new Promise((resolve,reject)=>this.pendingRequests.set(type,{resolve,reject}));
  }
 };
 guardWorker(engine,()=>{},2000,2000,stop=>{
  cancel=stop;
  return ()=>hidden++;
 });
 assert.equal(await engine.sendMessage('ready'),42);
 const stale=cancel;
 const one=engine.sendMessage('load'),two=engine.sendMessage('render');
 stale();
 assert.equal(stops,0);
 assert.equal(hidden,1);
 engine.pendingRequests.get('load').resolve(123);
 engine.pendingRequests.delete('load');
 cancel();cancel();
 await Promise.all([one,two].map(p=>assert.rejects(p,{name:'AbortError'})));
 assert.equal(hidden,2);
 assert.equal(stops,1);
 assert.equal(engine.pendingRequests.size,0);
 await assert.rejects(engine.sendMessage('init'),{name:'AbortError'});
});

test('draft recovery binds a replacement to the exact word and page, never a selection or insertion',async()=>{
 const {wordNote,matchesDraft}=await import('./pending.mjs');
 const word={kind:'word',page:2,word:'Grüße'},insert={kind:'insert'};
 const draft={text:'Grüße aus Wien',note:'Seite 2 – Wort ersetzen\nBisheriges Wort: Grüße'};
 assert.equal(wordNote(2,'Grüße'),draft.note);
 assert.ok(matchesDraft(draft,word));
 assert.ok(!matchesDraft(draft,insert));
 for(const patch of [{page:1},{word:'Grüsse'},{word:'grüße'},{kind:'selection'}])
  assert.ok(!matchesDraft(draft,{...word,...patch}));
 for(const text of ['','Grüße','Zwei\nZeilen','Zwei\rZeilen','A\tB'])
  assert.ok(!matchesDraft({...draft,text},word));
 const selection={...draft,note:'Seite 2 – Auswahl ersetzen · Grüße'};
 assert.ok(!matchesDraft(selection,word)&&!matchesDraft(selection,insert));
 const plain={...draft,note:'Seite 2 – Text einfügen'};
 assert.ok(matchesDraft(plain,insert)&&!matchesDraft(plain,word));
});

test('ODT word edit accepts only one truly empty paragraph after a final table',()=>{
 const table={namespaceURI:'urn:oasis:names:tc:opendocument:xmlns:table:1.0',localName:'table'};
 const p={namespaceURI:'urn:oasis:names:tc:opendocument:xmlns:text:1.0',localName:'p',previousElementSibling:table};
 const doc=(last,...paragraphs)=>({body:{lastElementChild:last},paragraphs});
 const check=(end=p,actual='Bergbüro\n',format='odt',original=table)=>
  matchesReplacement(doc(original,p),doc(end,p,end),format,'Bergbüro',actual);
 assert.ok(check());
 assert.ok(!check(p,'Bergbüro\n','docx'));
 assert.ok(!check(p,'Bergbüro\n','odt',p));
 assert.ok(!check({...p,firstChild:{}}));
 assert.ok(!check({...p,previousElementSibling:p}));
 assert.ok(!check({...p,localName:'h'}));
 for(const text of ['Bergbüro','Bergbüro\n\n','Bergbüro\nx','Falsch\n'])assert.ok(!check(p,text));
 assert.ok(!matchesReplacement(doc(table,p),doc(p,p,p,p),'odt','a','a\n'));
});

test('selection drafts require the same UTF-16 range, page and content in either direction',async()=>{
 const {selectionNote,matchesDraft}=await import('./pending.mjs');
 const target=(a,b,value='B🌲\nA',page=3)=>({kind:'selection',page,
  point:{offset:b,selection:{anchor:{offset:a},value}}});
 const right=target(0,5),left=target(5,0);
 const draft={text:'Österreich\nSüd',note:selectionNote(3,right.point)};
 assert.ok(matchesDraft(draft,right)&&matchesDraft(draft,left));
 for(const other of [target(6,11),target(0,5,'B🌲\nB'),target(0,5,undefined,4),{kind:'insert'},{kind:'word',word:'A',page:3}])
  assert.ok(!matchesDraft(draft,other));
 for(const text of ['','B🌲\nA','A\rB','A\tB'])assert.ok(!matchesDraft({...draft,text},right));
 assert.ok(!matchesDraft({...draft,note:'Seite 3 – Auswahl ersetzen · B🌲\nA'},right));
 for(const a of [-1,0.5,undefined,1,5])assert.throws(()=>selectionNote(3,target(a,5).point));
});

test('caret checks account for intended paragraph changes without mutating the saved ODT',()=>{
 const table={namespaceURI:'urn:oasis:names:tc:opendocument:xmlns:table:1.0',localName:'table'};
 const empty={namespaceURI:'urn:oasis:names:tc:opendocument:xmlns:text:1.0',localName:'p',previousElementSibling:table};
 const before={body:{lastElementChild:table},paragraphs:[{},{}]};
 const after={body:{lastElementChild:empty},paragraphs:[{},{},{},empty]};
 assert.deepEqual(comparableParagraphs(before,after,'odt',3),after.paragraphs.slice(0,3));
 assert.equal(after.paragraphs.length,4);
 assert.equal(comparableParagraphs(before,after,'odt',4),after.paragraphs);
 for(const count of [2,5])assert.equal(comparableParagraphs(before,after,'odt',count),null);
 assert.equal(comparableParagraphs(after,after,'odt',3),null);
 assert.equal(comparableParagraphs(before,after,'docx',3),null);
 for(const patch of [{namespaceURI:'foreign'},{firstChild:{}},{previousElementSibling:{...table,namespaceURI:'foreign'}}]){
  const end={...empty,...patch};
  assert.equal(comparableParagraphs(before,{body:{lastElementChild:end},paragraphs:[{},{},{},end]},'odt',3),null);
 }
});

for(const scenario of ['advancing','stale','absolute limit','edit','cancel']){
 test('startup download deadline: '+scenario,async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let cancel,stops=0;
  const worker=Object.assign(new EventTarget(),{terminate(){stops++;}});
  const engine={worker,messageId:0,pendingRequests:new Map(),sendMessage(){
   return new Promise((resolve,reject)=>this.pendingRequests.set(++this.messageId,{resolve,reject}));
  }};
  guardWorker(engine,()=>{},40,45,stop=>{cancel=stop;},140);
  const pending=engine.sendMessage(scenario==='edit'?'render':'init');
  const advance=ms=>t.mock.timers.tick(ms);
  const report=(bytesLoaded,id=1,phase='download-data')=>worker.dispatchEvent(new MessageEvent('message',{
   data:{type:'progress',id,progress:{phase,bytesLoaded,bytesTotal:100}}
  }));
  advance(30);report(10);
  if(scenario==='edit')advance(11);
  else if(scenario==='cancel')cancel();
  else{
   advance(30);assert.equal(stops,0);
   if(scenario==='advancing'){
    engine.pendingRequests.get(1).resolve(true);
    assert.equal(await pending,true);
    report(20);advance(200);
    assert.equal(stops,0);
    return;
   }
   if(scenario==='stale'){
    report(10);report(20,2);report(101);report(40,1,'converting');
    advance(16);
   }else{
    report(20);advance(30);report(30);advance(30);report(40);
    assert.equal(stops,0);advance(21);
   }
  }
  await assert.rejects(pending,{name:scenario==='cancel'?'AbortError':'TimeoutError'});
  assert.equal(stops,1);
 });
}

test('paragraph jumps cross only a verified boundary and include the separator in the budget',()=>{
 const text='ÖWien\nGraz\n\nLinz',breaks=new Set([5,10,11]);
 assert.deepEqual(paragraphTarget(text,6,-1,breaks),{value:'ÖWien\n',offset:0,steps:6});
 assert.deepEqual(paragraphTarget(text,5,1,breaks),{value:'\nGraz',offset:10,steps:5});
 assert.deepEqual(paragraphTarget(text,10,1,breaks),{value:'\n',offset:11,steps:1});
 assert.deepEqual(paragraphTarget(text,12,-1,breaks),{value:'\n',offset:11,steps:1});
 assert.deepEqual(paragraphTarget('\nA',1,-1,new Set([0])),{value:'\n',offset:0,steps:1});
 assert.deepEqual(paragraphTarget('A\n',1,1,new Set([1])),{value:'\n',offset:2,steps:1});
 assert.equal(paragraphTarget(text,5,1,new Set([10])),null);
 assert.equal(paragraphTarget('a\nb\tc',1,1,new Set([1])),null);
 assert.equal(paragraphTarget('a\n'+'w'.repeat(500),1,1,new Set([1])),null);
 assert.equal(paragraphTarget('a\n'+'w'.repeat(499),1,1,new Set([1])).steps,500);
});

test('block insertion resolves multiple page breaks without guessing overlapping destinations',()=>{
 const first='200, 300, 1000, 2000',second='200, 2500, 1000, 2000',third='200, 4700, 1000, 2000';
 const cursor={pageBox:first,following:[second,third],box:'700,4800,0,200'};
 assert.deepEqual(insertionPosition(cursor,4),{point:[6,.5,.1],height:.1});
 assert.deepEqual(insertionPosition({...cursor,box:'700,400,0,200'},4),{point:[4,.5,.1],height:.1});
 assert.equal(insertionPosition({...cursor,following:[third,third]},0),null);
 assert.equal(insertionPosition({...cursor,pageBox:third},0),null);
 assert.equal(insertionPosition({...cursor,box:'700,4600,0,200'},0),null);
 assert.equal(insertionPosition({...cursor,following:Array(13).fill(first)},0),null);
 assert.equal(insertionPosition(null,0),null);
});

test('cursor navigation uses only the requested adjacent page and rejects ambiguous rectangles',()=>{
 const first='200, 300, 1000, 2000',second='200, 2500, 1000, 2000';
 const cursor={pageBox:first,neighbor:second,box:'700, 2600, 0, 200'};
 assert.deepEqual(stepPosition(cursor,0,2,1),{point:[1,.5,.1],height:.1});
 assert.deepEqual(stepPosition({...cursor,pageBox:second,neighbor:first,box:'700,400,0,200'},1,2,-1),
  {point:[0,.5,.1],height:.1});
 assert.equal(stepPosition(cursor,0,1,1),null);
 assert.equal(stepPosition(cursor,0,2,-1),null);
 assert.equal(stepPosition({...cursor,neighbor:undefined},0,2,1),null);
 assert.equal(stepPosition({...cursor,pageBox:second},0,2,1),null);
 assert.equal(stepPosition({...cursor,box:'700, 2400, 0, 200'},0,2,1),null);
 assert.equal(stepPosition({...cursor,box:'700, 4700, 0, 200'},0,3,1),null);
});

test('inline formatting permits navigation only, without fields or hidden runs',()=>{
 const body={ownerDocument:{getElementsByTagNameNS:()=>[]}};
 for(const word of [true,false]){
  const namespaceURI=word?'http://schemas.openxmlformats.org/wordprocessingml/2006/main':'urn:oasis:names:tc:opendocument:xmlns:text:1.0';
  const node=(localName,...children)=>({parentElement:body,localName,namespaceURI,children,getAttributeNS:()=>null});
  const run=word?node('rPr',node('b'),node('i'),node('u')):node('span',node('s'));
  const a=node('p',word?node('r',run,node('t')):run),b=node('p');
  a.nextElementSibling=b;
  const breaks=navigationOnly=>bodyBreaks(body,[a,b],['Wien','Graz'],{navigationOnly});
  assert.deepEqual([...breaks(true)],[4]);
  assert.equal(breaks(false).size,0);
  run.children.push(node(word?'vanish':'page-number'));
  assert.equal(breaks(true).size,0);
 }
});

test('search guards every grapheme boundary and counts native cursor steps',()=>{
 assert.equal(searchSteps('Ä🇦🇹👍🏽👩‍💻 Ziel','Ziel'),5);
 assert.equal(searchSteps('🇦🇹🇦🇹🇦🇹','🇦🇹'),0);
 assert.equal(searchSteps('ä ä','ä'),0);
 assert.throws(()=>searchSteps('abc',''),/Zeichengrenzen/);
 assert.throws(()=>searchSteps('abc','z'),/nicht gefunden/);
 for(const [text,part] of [['A Ä','A'],['Ä','̈'],['👩‍💻','💻'],['👍🏽','👍'],['🇦🇹','🇦'],['🇦🇹','🇹']])
  assert.throws(()=>searchSteps(text,part),/Teil eines Zeichens/);
});

test('drag across paragraphs needs a verified body break at every separator',()=>{
 const box=y=>({box:'20, '+y+', 0, 20',pageBox:'0, 0, 1000, 1000',selection:'20, 50, 50, 20;20, 90, 50, 20'});
 const text='AB\nCD\nEF',value='B\nCD\nE';
 for(const reverse of [false,true]){
  const hit={text:value,anchor:box(reverse?90:50),cursor:box(reverse?50:90)};
  const result=dragRange(text,0,hit,undefined,new Set([2,5]));
  assert.equal(result.range.value,value);
  assert.equal(result.anchor.offset,reverse?7:1);
  assert.equal(result.range.offset,reverse?1:7);
  for(const breaks of [undefined,new Set([2]),new Set([5]),new Set([1,4])])
   assert.equal(dragRange(text,0,hit,undefined,breaks),null);
  assert.equal(dragRange(text+'\n'+text,0,hit,undefined,new Set([2,5])),null);
 }
});

test('a repeated paragraph selection cannot borrow a valid break from another occurrence',()=>{
 const box=y=>({box:'20, '+y+', 0, 20',pageBox:'0, 0, 1000, 1000',selection:'20, 50, 50, 20;20, 90, 50, 20'});
 const text='Wien\nGraz\nWien\nGraz';
 for(const reverse of [false,true]){
  const hit={text:'Wien\nGraz',anchor:box(reverse?90:50),cursor:box(reverse?50:90)};
  for(const start of [0,10]){
   const anchor=reverse?start+9:start;
   const breaks=new Set([start+4]);
   const selected=dragRange(text,0,hit,anchor,breaks);
   assert.equal(selected.range.start,start);
   assert.equal(selected.range.offset,reverse?start:start+9);
   assert.equal(dragRange(text,0,hit,anchor,new Set([14-start])),null);
   assert.equal(dragRange(text,0,hit,anchor+1,breaks),null);
   assert.equal(dragRange(text,0,hit,null,breaks),null);
  }
 }
});

test('multi-paragraph character formatting skips separators when setting and clearing',()=>{
 const initial=Uint8Array.of(7,0,0,0,2,7);
 const selection='A\n\nB';
 const bold=toggledFlags(initial,1,4,'bold',selection);
 assert.deepEqual(bold,Uint8Array.of(7,1,0,0,3,7));
 assert.deepEqual(toggledFlags(bold,1,4,'bold',selection),initial);
 assert.deepEqual(toggledFlags(initial,1,4,'italic',selection),Uint8Array.of(7,2,0,0,2,7));
 assert.equal(toggledFlags(initial,2,2,'underline','\n\n'),null);
 assert.equal(toggledFlags(initial,1,3,'underline',selection),null);
});

test('selection can cross direct DOCX styles without permitting destructive edits',()=>{
 const body={},namespaceURI='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const node=(localName,...children)=>({parentElement:body,localName,namespaceURI,children});
 const line=node('u');
 line.attributes=[{namespaceURI,localName:'val',value:'single'}];
 const a=node('p',node('r',node('rPr',node('b')),node('t')));
 const b=node('p',node('pPr',node('rPr',line)),node('r',node('t')));
 a.nextElementSibling=b;
 const lines=['Wien','Graz'],paragraphs=[a,b];
 const selectable=()=>bodyBreaks(body,paragraphs,lines,{selectionOnly:true});
 assert.deepEqual([...selectable()],[4]);
 assert.equal(bodyBreaks(body,paragraphs,lines).size,0);
 assert.equal(replacementPlan({body,paragraphs},lines,3,'n\nG','X'),null);
 line.attributes[0].value='double';
 assert.equal(selectable().size,0);
 line.attributes[0].value='single';
 b.children.push(node('pPr',node('pageBreakBefore')));
 assert.equal(selectable().size,0);
});

test('only empty ODT automatic page hints allow selection and never authorize a join',()=>{
 const namespaceURI='urn:oasis:names:tc:opendocument:xmlns:text:1.0';
 const body={ownerDocument:{getElementsByTagNameNS:()=>[]}};
 const hint={namespaceURI,localName:'soft-page-break',attributes:[],hasChildNodes:()=>false};
 const a={namespaceURI,parentElement:body,localName:'p',children:[],getAttributeNS:()=>null};
 const b={...a,children:[hint]};
 a.nextElementSibling=b;
 const breaks=options=>bodyBreaks(body,[a,b],['Ende','Anfang'],options);
 assert.deepEqual([...breaks({selectionOnly:true})],[4]);
 assert.deepEqual([...breaks({navigationOnly:true})],[4]);
 assert.equal(breaks().size,0);
 hint.attributes.push({});
 assert.equal(breaks({selectionOnly:true}).size,0);
 hint.attributes=[];
 hint.hasChildNodes=()=>true;
 assert.equal(breaks({selectionOnly:true}).size,0);
});

test('cross-page draft identity follows both page boundaries in either selection direction',async()=>{
 const {selectionNote,matchesDraft}=await import('./pending.mjs');
 const target=(a,b,start,end,value='A\nB')=>({kind:'selection',page:b,point:{
  point:[b-1,.2,.3],offset:end,selection:{anchor:{point:[a-1,.2,.3],offset:start},value}
 }});
 const forward=target(1,2,24,27),reverse=target(2,1,27,24);
 const record={text:'Neu\nText',note:selectionNote(forward.page,forward.point)};
 assert.equal(record.note,selectionNote(reverse.page,reverse.point));
 assert.match(record.note,/^Seiten 1 und 2 – Auswahl ersetzen/);
 assert.ok(matchesDraft(record,reverse));
 for(const other of [target(2,3,24,27),target(2,2,24,27),target(1,2,28,31),target(1,2,24,27,'X\nY')])
  assert.ok(!matchesDraft(record,other));
 assert.ok(!matchesDraft({...record,note:record.note+'\nFolgetext'},forward));
 const legacy={...record,note:record.note.replace('Seiten 1 und 2','Seite 2')};
 assert.ok(matchesDraft(legacy,forward));
 assert.ok(!matchesDraft(legacy,reverse));
 assert.throws(()=>selectionNote(1,forward.point));
 assert.throws(()=>selectionNote(2,target(0,2,24,27).point));
});

test('word navigation crosses a verified paragraph once, word deletion stays local',()=>{
 const text='Vor Äpfel!\n  neu\n\nEnde';
 const i=text.indexOf('\n'),j=text.indexOf('\n',i+1),breaks=new Set([i,j,j+1]);
 assert.deepEqual(wordTarget(text,i,1,breaks),{value:'\n  ',offset:i+3,steps:3});
 assert.deepEqual(wordTarget(text,i+1,-1,breaks),{value:'Äpfel!\n',offset:4,steps:7});
 assert.equal(wordTarget(text,i,1),null);
 assert.equal(wordTarget(text,i+1,-1),null);
 assert.equal(wordTarget(text,i,1,new Set([j])),null);
 assert.equal(wordTarget(text,j,1,breaks).offset,j+1);
 assert.equal(wordTarget(text,j+2,-1,breaks).offset,j+1);
 assert.equal(wordTarget('\na',1,-1,new Set([0])).offset,0);
 assert.equal(wordTarget('a\n',1,1,new Set([1])).offset,2);
 assert.equal(wordTarget('a\n\tb',1,1,new Set([1])).offset,2);
 assert.equal(wordTarget('x'.repeat(64)+'\n',65,-1,new Set([64])),null);
});

test('draft from an unresolved cursor operation is ZIP only',async()=>{
 const {matchesDraft,unconfirmedPosition}=await import('./pending.mjs');
 const record={text:'Offener Text',note:unconfirmedPosition};
 const point={offset:3,selection:{anchor:{offset:0},value:'Alt'}};
 for(const target of [{kind:'insert'},{kind:'word',page:1,word:'Alt'},{kind:'selection',page:1,point}])
  assert.equal(matchesDraft(record,target),false);
});

test('blank DOCX accepts empty default formatting but never treats objects as a typing target',()=>{
 const namespaceURI='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const node=(localName,...children)=>({localName,namespaceURI,children,textContent:'',getAttributeNS:()=>'Normal'});
 const p=node('p',node('pPr',node('pStyle'),node('bidi'),node('jc'),node('rPr')),node('r',node('rPr')));
 const body=node('body',p,node('sectPr'));
 assert.ok(blankDocxBody(body,p));
 assert.ok(!blankDocxBody(node('body',p,node('tbl')),p));
 assert.ok(!blankDocxBody(node('body',p,node('p')),p));
 for(const item of [node('fldSimple'),node('bookmarkStart'),node('pPr',node('numPr')),
   node('r',node('drawing')),node('r',node('tab')),node('r',node('br')),node('r',node('fldChar')),
   node('r',{...node('t'),textContent:' '}),{...node('r'),namespaceURI:'other'}]){
  const other=node('p',item);
  assert.ok(!blankDocxBody(node('body',other),other));
 }
});

test('blank paragraph requires a local cursor and an exact marker in an ordinary body paragraph',()=>{
 const body={},namespaceURI='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const node=(localName,...children)=>({localName,namespaceURI,parentElement:body,children});
 const paragraphs=[node('p'),node('p'),node('p')];
 const cursor={pageBox:'100, 100, 10000, 20000',box:'1100, 4000, 0, 200'};
 const point=[0,.101,.201];
 const check=(offset,click=point,hit=cursor)=>emptyParagraphOrigin({body,paragraphs},['Berg','','Berg'],offset,click,hit);
 assert.deepEqual(check(5),{point:[0,.1,.2],offset:5,height:.01});
 for(const offset of [null,undefined,-1,0,4,6,9,10])assert.equal(check(offset),null);
 for(const click of [[0,.5,.2],[0,.1,.21],[0,.1,.19],[0,NaN,.2]])assert.equal(check(5,click),null);
 assert.equal(check(5,point,null),null);
 for(const child of [node('r',node('drawing')),node('fldSimple'),node('pPr',node('numPr'))]){
  paragraphs[1]=node('p',child);
  assert.equal(check(5),null);
 }
 paragraphs[1]={...node('p'),parentElement:node('tc')};
 assert.equal(check(5),null);
});

test('rescue ZIP binds the draft and operation to the working copy, preserves a leading BOM',async()=>{
 const {readRescue,rescueHints}=await import('./pending.mjs');
 const value='\uFEFFÄnderung\n日本語 👩‍💻';
 const text=new TextEncoder().encode(value);
 const bytes=Uint8Array.of(9,8,7);
 const note='Seite 1 – Text einfügen';
 for(const format of ['odt','docx']){
  const name='Arbeitskopie.'+format;
  const hints=await rescueHints(format,bytes,text,note);
  const pack=(changes={},compression='STORE')=>{
   const zip=new JSZip();
   const files={[name]:bytes,'Entwurf.txt':text,'Hinweise.txt':hints,...changes};
   for(const [key,data] of Object.entries(files))zip.file(key,data);
   return zip.generateAsync({type:'blob',compression});
  };
  const result=await readRescue(await pack(),JSZip);
  assert.deepEqual(result,{bytes,format,text:value,note});
  // Repacking gives every modified entry a valid ZIP CRC.
  for(const change of [{[name]:Uint8Array.of(8,9,7)},{'Entwurf.txt':'Unbekannt'},
    {'Hinweise.txt':hints.replace('Seite 1','Seite 2')},
    {'Hinweise.txt':hints.split('\nSHA-256 Hinweise bis hier ')[0]},
    {'Hinweise.txt':hints+'x'},{'Extra.txt':'test'}])
   await assert.rejects(readRescue(await pack(change),JSZip));
  await assert.rejects(readRescue(await pack({},'DEFLATE'),JSZip));
  const file=await pack();
  await assert.rejects(readRescue(file.slice(0,-1),JSZip));
 }
 await assert.rejects(readRescue({size:30*1024*1024+1},JSZip),/30 MB/);
});

test('insertion drafts bind a verified UTF-16 position, including zero, to its page',async()=>{
 const {insertionNote,insertionTarget,matchesDraft}=await import('./pending.mjs');
 for(const offset of [0,1,'Grüße 🌲'.length,100000]){
  const target={kind:'insert',page:2,offset};
  const record={text:'Alpin',note:insertionNote(2,offset)};
  assert.deepEqual(insertionTarget(record.note),{page:2,offset});
  assert.ok(matchesDraft(record,target));
  for(const patch of [{page:1},{offset:offset+1},{offset:undefined},{kind:'word',word:'Ort'}])
   assert.ok(!matchesDraft(record,{...target,...patch}));
  for(const suffix of ['\nFolgetext nach vorgemerkter Cursorbewegung',' ','0'])
   assert.ok(!matchesDraft({...record,note:record.note+suffix},target));
 }
 for(const offset of [-1,0.5,null,Number.MAX_SAFE_INTEGER+1])
  assert.throws(()=>insertionNote(1,offset));
 for(const invalid of ['01','-1','9007199254740992','1.1',''])
  assert.equal(insertionTarget('Seite 1 – Text einfügen (UTF-16-Position '+invalid+')'),undefined);
 const legacy={text:'Klick',note:insertionNote(1)};
 assert.equal(legacy.note,'Seite 1 – Text einfügen');
 assert.ok(matchesDraft(legacy,{kind:'insert',page:2,offset:8}));
});
