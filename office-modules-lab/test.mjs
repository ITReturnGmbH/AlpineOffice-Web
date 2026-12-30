import assert from 'node:assert/strict';import{blankSheet,readCell,csvRead,csvWrite,newSlides,slidesRead,slidesWrite}from './core.mjs';
let g=blankSheet();g[0][0]='5';g[0][1]='7';g[0][2]='=SUM(A1:B1)';assert.equal(readCell(g,0,2),12);g[1][0]='=A1+B1';assert.equal(readCell(g,1,0),12);g[1][1]='=B2+A1';assert.throws(()=>readCell(g,1,1),/Zirkelbezug/);assert.deepEqual(csvRead('Text,Zahl\r\n"Hallo, ""Welt""",42\r\n'),[['Text','Zahl'],['Hallo, "Welt"','42']]);assert.equal(csvRead(csvWrite([['a,b','x"y']]))[0][1],'x"y');let slides=newSlides();slides[0].title='Alpine AG';slides.push({title:'Zweite Folie',body:'Österreich'});assert.deepEqual(slidesRead(slidesWrite(slides)),slides);assert.throws(()=>slidesRead('{}'),/Kein AlpineOffice-Entwurf/);console.log('PASS Calc CSV/Formeln und Slides Entwurf');
// A repeated dependency must not double the work at each level.
const chain=blankSheet();
chain[0][0]='1';
for(let n=1;n<80;n++){
 const previous=String.fromCharCode(65+(n-1)%8)+(Math.floor((n-1)/8)+1);
 chain[Math.floor(n/8)][n%8]='='+previous+'+'+previous;
}
assert.equal(readCell(chain,9,7),2**79);
chain[0][0]='2';
assert.equal(readCell(chain,9,7),2**80);
console.log('PASS repeated dependencies and fresh recalculation');
