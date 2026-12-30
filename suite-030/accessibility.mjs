import {createRequire} from 'node:module';
import {writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const require=createRequire(new URL('../office-modules-lab/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
const results=[];
try{
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1366,height:900}});
 await page.addInitScript({path:require.resolve('axe-core/axe.min.js')});
 for(const theme of ['light','dark']){
  await page.emulateMedia({colorScheme:theme});
  for(const kind of ['Home','Writer','Calc','Slides','PDF','Notes','Draw']){
   await page.goto(process.env.SUITE_URL||'http://127.0.0.1:4181/');
   await page.getByRole('button',{name:/^AlpineWriter/}).first().waitFor();
   if(kind!=='Home'){
    await page.getByRole('button',{name:new RegExp('^Alpine'+kind)}).first().click();
    await page.locator('.toolbar').waitFor();
   }
   const scan=await page.evaluate(async()=>{
    await document.fonts.ready;
    const {violations,incomplete,testEngine}=await axe.run(document,{
     runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},
     resultTypes:['violations','incomplete']
    });
    return {testEngine,violations,incomplete};
   });
   results.push({browser:browser.version(),viewport:page.viewportSize(),theme,kind,...scan});
   console.log(theme,kind,'manual review',scan.incomplete.map(x=>x.id),'violations',scan.violations.map(v=>[v.id,v.nodes.length,v.nodes[0].target,v.nodes[0].failureSummary]));
  }
 }
 await mkdir('results',{recursive:true});
 await writeFile('results/accessibility.json',JSON.stringify(results,null,2));
 assert.equal(results.filter(r=>r.violations.length).length,0);
}finally{await browser.close();}
