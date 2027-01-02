// Exercise every grouped tab at touch and desktop widths. The next and
// previous buttons must expose every control, not just the group labels.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const expected={Calc:[9,7,17,4],Slides:[10,15],Notes:[7,9,6],Draw:[9,16]};
 for(const [width,theme] of [[320,'dark'],[1366,'light']]){
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width,height:width===320?640:900},
   hasTouch:width===320,colorScheme:theme});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  for(const [kind,counts] of Object.entries(expected)){
   await page.goto(process.env.SUITE_URL||'http://127.0.0.1:4181/');
   await page.getByRole('button',{name:new RegExp('^Alpine'+kind)}).first().click();
   await page.locator('.office-strip').waitFor();
   const tabs=await page.locator('.ribbon-tabs button').all();
   assert.equal(tabs.length,counts.length,kind);
   for(const [index,tab] of tabs.entries()){
    await tab.click();
    const label=kind+' '+await tab.innerText()+' '+width;
    const result=await page.locator('.office-strip').evaluate(async strip=>{
     const [prev,row,next]=strip.children;
     const controls=Array.from(row.querySelectorAll('input,button,select'));
     const seen=new Set(),frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
     await frame();await frame();
     for(const edge of [next,prev]){
      for(let i=0;i<=controls.length+2;i++){
       const bounds=row.getBoundingClientRect();
       for(const control of controls){
        const box=control.getBoundingClientRect();
        if(box.width>0&&box.left>=bounds.left-1&&box.right<=bounds.right+1&&
           box.top>=bounds.top-1&&box.bottom<=bounds.bottom+1)seen.add(control);
       }
       if(edge.hidden||edge.disabled)break;
       edge.click();await frame();await frame();
      }
     }
     return {count:controls.length,missing:controls.filter(c=>!seen.has(c)).map(c=>c.textContent||c.outerHTML),
      named:Array.from(row.children).every(g=>g.getAttribute('role')==='group'&&g.getAttribute('aria-label')==='Werkzeuge · '+g.lastElementChild.textContent),
      start:row.scrollLeft<1,overflow:document.documentElement.scrollWidth>innerWidth+1,
      icons:controls.every(c=>c.querySelectorAll('.office-icon').length<=1)};
    });
    assert.deepEqual(result,{count:counts[index],missing:[],named:true,start:true,overflow:false,icons:true},label);
   }
   // Switch and focus in the same task, before ResizeObserver can
   // introduce the two scroll buttons and shrink the visible width.
   await tabs[0].click();
   const focused=await tabs[1].evaluate(async tab=>{
    tab.click();
    const row=document.querySelector('.office-groups');
    const control=Array.from(row.querySelectorAll(':is(button,input,select):enabled')).at(-1);
    control.focus();
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const box=control.getBoundingClientRect(),bounds=row.getBoundingClientRect();
    return {active:document.activeElement===control,left:box.left-bounds.left,right:bounds.right-box.right};
   });
   assert.ok(focused.active&&focused.left>=-1&&focused.right>=-1,kind+' '+width+' '+JSON.stringify(focused));
   console.log('PASS',kind,theme,width,'all commands visible via scrolling and focus');
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close();}
