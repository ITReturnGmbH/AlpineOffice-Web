import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Zip from 'jszip';

// Synthetic Writer fixtures only. Use the same input and paragraph reader
// for the cursor and process-restart tests.
export async function pageFixture(ext){
 const word=ext==='docx',path=word?'word/document.xml':'content.xml';
 const zip=await Zip.loadAsync(await readFile('qa-output/'+(word?'tabstop.docx':'fixture.odt')));
 const xml=await zip.file(path).async('string');
 const tag=word?'w:body':'office:text';
 const first=xml.indexOf('>',xml.indexOf('<'+tag))+1,last=xml.indexOf('</'+tag+'>');
 assert.ok(first>0&&last>first);
 async function makeDocument(content){
  zip.file(path,xml.slice(0,first)+content.map(line=>word?
  '<w:p><w:r><w:t>'+line+'</w:t></w:r></w:p>':'<text:p>'+line+'</text:p>').join('')+xml.slice(last));
  return zip.generateAsync({type:'nodebuffer'});
 }
 async function readParagraphs(page,edited){
  const copy=await Zip.loadAsync(edited,{checkCRC32:true});
  return page.evaluate(({xml,word})=>{
   const doc=new DOMParser().parseFromString(xml,'application/xml');
   return Array.from(doc.getElementsByTagNameNS('*','p'),p=>word?
    Array.from(p.getElementsByTagNameNS('*','t'),t=>t.textContent).join(''):p.textContent);
  },{xml:await copy.file(path).async('string'),word});
 }
 return {word,path,zip,xml,first,last,makeDocument,readParagraphs};
}

// Read the actual line geometry of a synthetic single-column text document.
export function lastRenderedLine(canvas){
 return canvas.evaluate(c=>{
   const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data,r=c.getBoundingClientRect();
   const rows=[];
   for(let y=0;y<h;y++){
    let left=0;
    while(left<w&&data[(y*w+left)*4]>=120)left++;
    if(left===w)continue;
    if(!rows.length||y>rows.at(-1).bottom+3)rows.push({top:y,left});
    const row=rows.at(-1);
    row.left=Math.min(row.left,left);row.bottom=y;
   }
   const row=rows.at(-1);
   return {x:(row.left-2)*r.width/w,y:(row.top+row.bottom)*r.height/(2*h),count:rows.length};
  });
}
