// Local arithmetic probe. Each generated workbook exceeds the web grid
// and is used only as an independent calculation oracle for the helper.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {directedRound030} from '../suite-030/references.mjs';

const cwd=await mkdtemp(join(tmpdir(),'calc-rounding-'));
try{
 const options={cwd,timeout:240000,env:{...process.env,LC_ALL:'C',XDG_CACHE_HOME:join(cwd,'cache')}};
 execFileSync('python3',['-c',`
from openpyxl import Workbook
book=Workbook(write_only=True)
sheet=book.create_sheet()
for a in range(1001):
    for b in range(1001):
        if abs(a-b)%10==5:
            sheet.append([a,b,f'=ROUND({a}/100-{b}/100,1)',f'=ROUND({a}/1000-{b}/1000,2)'])
book.save('ties.xlsx')
`],options);
 execFileSync('soffice',['-env:UserInstallation='+pathToFileURL(join(cwd,'profile')).href,
  '--headless','--convert-to','csv','--outdir',cwd,'ties.xlsx'],options);
 const rows=(await readFile(join(cwd,'ties.csv'),'utf8')).trim().split(/\r?\n/);
 assert.equal(rows.length,100200);
 const deviations=[0,0];
 let index=0;
 for(let a=0;a<=1000;a++)for(let b=0;b<=1000;b++){
  if(Math.abs(a-b)%10!==5)continue;
  const row=rows[index++].split(',');
  assert.equal(row.length,4);
  assert.equal(row[0],String(a));assert.equal(row[1],String(b));
  for(const places of [1,2]){
   const divisor=10**(places+1);
   const value=directedRound030(a/divisor-b/divisor,places);
   assert.match(row[places+1],/^-?\d+(?:\.\d+)?$/);
   assert.equal(value,Number(row[places+1]),JSON.stringify({a,b,places,value,desktop:row[places+1]}));
   // Compatibility and decimal accuracy are separate measurements.
   const exact=Math.sign(a-b)*Math.trunc((Math.abs(a-b)+5)/10)/10**places;
   if(value!==exact)deviations[places-1]++;
  }
 }
 console.log('PASS',index*2,'ROUND comparisons with desktop Calc. Differences from integer arithmetic by precision:',deviations);
}finally{await rm(cwd,{recursive:true,force:true});}
