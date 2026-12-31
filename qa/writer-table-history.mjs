// Exercise overlapping insertions and removals, including transitions between
// row groups. Compare actual nodes as well as serialized content and widths.
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.goto(url.href);
 const chooser=page.waitForEvent('filechooser');
 await page.getByRole('button',{name:/Öffnen/}).first().click();
 await (await chooser).setFiles(fileURLToPath(new URL('../suite-030/results/rich-writer.docx',import.meta.url)));
 const cell=page.locator('article.paper[contenteditable] table').first().locator('td,th').nth(2);
 await cell.click();await page.keyboard.press('End');
 await page.keyboard.insertText(' Überprüfung');
 const edited='Innsbruck Überprüfung';
 assert.equal(await cell.textContent(),edited);
 for(const options of [{isComposing:true},{keyCode:229},{altKey:true}]){
  const skip=await cell.evaluate((td,options)=>td.dispatchEvent(new KeyboardEvent('keydown',{
   key:'z',ctrlKey:true,cancelable:true,bubbles:true,...options
  })),options);
  assert.equal(skip,true);assert.equal(await cell.textContent(),edited);
 }
 for(const combo of ['Control+y','Control+Shift+z','Meta+Shift+z']){
  await page.keyboard.press('Control+z');assert.equal(await cell.textContent(),'Innsbruck');
  await page.keyboard.press(combo);assert.equal(await cell.textContent(),edited);
 }
 console.log('PASS native Writer cell undo and three redo combinations, composition and Alt guards');
 // Exercise an engine that acknowledges undo without editing any text.
 await page.evaluate(()=>{
  const native=document.execCommand.bind(document);
  document.execCommand=(command,...args)=>['undo','redo'].includes(command)||native(command,...args);
 });
 await page.keyboard.press('End');
 await page.keyboard.type(' Stadt');
 await page.keyboard.press('Control+z');
 assert.equal(await cell.textContent(),edited);
 await page.keyboard.press('Control+y');
 assert.equal(await cell.textContent(),edited+' Stadt');
 await cell.evaluate(td=>td.append('!'));
 await page.keyboard.press('Control+z');
 assert.equal(await cell.textContent(),edited+' Stadt!');
 console.log('PASS inert native undo, retained cell, redo and stale edit guard');
 await page.goto(url.href);
 const result=await page.evaluate(async()=>{
  const {editTableAxis}=await import('./assets/word-table.js');
  const paper=document.createElement('article');
  paper.contentEditable='true';
  document.body.append(paper);
  const oldConfirm=window.confirm;
  window.confirm=()=>true;
  const counts={};
  try{
   for(let seed=1;seed<=25;seed++){
    let state=seed;
    const random=n=>{
     state=(Math.imul(state,1664525)+1013904223)>>>0;
     return Math.floor(state*n/4294967296);
    };
    paper.innerHTML='<table><thead><tr><th>A</th><th>B</th></tr></thead>'+
     '<tbody><tr><td><strong>C</strong></td><td>D</td></tr></tbody>'+
     '<tfoot><tr><td>E</td><td>F</td></tr></tfoot></table>';
    const table=paper.firstChild;
    for(const row of table.rows){
     row.cells[0].style.width='4cm';
     row.cells[1].style.width='11cm';
    }
    const cells=()=>[...table.querySelectorAll('th,td')];
    const record=()=>({html:table.innerHTML,cells:cells()});
    const states=[record()];
    const run=action=>{
     const row=table.rows[random(table.rows.length)];
     const range=document.createRange();
     range.selectNodeContents(row.cells[random(row.cells.length)]);
     editTableAxis({notice:()=>{}},paper,action,range);
     counts[action]=(counts[action]||0)+1;
    };
    for(let i=1;i<=20;i++){
     const actions=['row-add','row-before','col-add','col-before'];
     if(table.rows.length>1)actions.push('row-remove','row-remove');
     if(table.rows[0].cells.length>1)actions.push('col-remove','col-remove');
     run(actions[random(actions.length)]);
     const next=record();
     if(next.html===states.at(-1).html)throw Error('No change at '+seed+'/'+i);
     states.push(next);
    }
    for(const action of ['undo','redo']){
     for(let i=1;i<=20;i++){
      run(action);
      const expected=states[action==='undo'?20-i:i],actual=record();
      if(actual.html!==expected.html||actual.cells.some((cell,j)=>cell!==expected.cells[j]))
       throw Error(action+' failed at seed '+seed+', step '+i);
     }
    }
   }
   return counts;
  }finally{window.confirm=oldConfirm;paper.remove();}
 });
 assert.equal(result.undo,500);
 assert.equal(result.redo,500);
 console.log('PASS Writer mixed table histories',result);
}finally{await browser.close();}
