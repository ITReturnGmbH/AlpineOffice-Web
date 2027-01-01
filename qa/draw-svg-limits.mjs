// Exercise the built Draw reader with local synthetic SVG data only.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.goto('http://127.0.0.1:4181/');
 const counts=await page.evaluate(async()=>{
  const {importDrawing}=await import('./assets/draw.js');
  const {checkImportSize030}=await import('./assets/project-storage.js');
  const start='<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600">';
  const stroke='stroke="#1e4f80" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" fill="none"';
  const line='<line '+stroke+' x1="0" y1="0" x2="900" y2="600"/>';
  const text='<text x="0" y="12" font-family="sans-serif" font-size="12" fill="#000000" xml:space="preserve">Ä &amp; B</text>';
  const pen=n=>'<polyline '+stroke+' points="'+'1,1 '.repeat(n-1)+'2,2"/>';
  const file=content=>new File([start,content,'</svg>'],'Beispiel.svg',{type:'image/svg+xml'});
  const read=async input=>{
   checkImportSize030(input,null);
   return importDrawing(input);
  };
  const full=file(line+' '.repeat(4*1024*1024-file(line).size));
  const result=[];
  for(const [ok,tooMuch] of [
   [full,new File([full,' '],'Beispiel.svg')],
   [file(line.repeat(2500)),file(line.repeat(2501))],
   [file(text.repeat(500)),file(text.repeat(501))],
   [file(pen(5000)),file(pen(5001))],
   [file(pen(5000).repeat(20)),file(pen(5000).repeat(20)+line)]
  ]){
   const {shapes,captions}=await read(ok);
   result.push([shapes.length,captions?.length??0,shapes.reduce((sum,s)=>sum+s.points.length,0)]);
   try{await read(tooMuch);}
   catch(error){if(/^SVG (nicht unterstützt|überschreitet)/.test(error.message))continue;throw error;}
   throw Error('Drawing over limit was accepted');
  }
  return result;
 });
 assert.deepEqual(counts,[[1,0,2],[2500,0,5000],[0,500,0],[1,0,5000],[20,0,100000]]);
 console.log('PASS Draw SVG byte, object, caption, stroke and total point limits');
}finally{await browser.close();}
