// Work on the actual DOM cells of one table. A nested table owns its own
// rows and must never add columns to the containing table.
function selectedCell(paper,range){
 if(!range||!paper.contains(range.commonAncestorContainer))return;
 const cellOf=node=>(node.nodeType===1?node:node.parentElement)?.closest('td,th');
 const cell=cellOf(range.startContainer);
 if(cell&&paper.contains(cell)&&cell===cellOf(range.endContainer))return cell;
}

function placeCaret(paper,cell){
 paper.focus({preventScroll:true});
 const first=cell.firstElementChild;
 const target=cell.firstChild===first&&first?.matches('p,div,h1,h2,h3,h4,h5,h6')?first:cell;
 getSelection().collapse(target,0);
 cell.scrollIntoView({block:'nearest',inline:'nearest'});
}

// Some WebKit builds accept undo without changing the editable content.
// Retain one contiguous typing run in a small text-only cell. Keep DOM
// snapshots private, never parse editor markup or replace the cell itself.
const typing=new WeakMap();
function activeCell(paper){
 const selection=getSelection();
 return selection?.rangeCount?selectedCell(paper,selection.getRangeAt(0)):null;
}
function simple(cell){
 return cell?.isContentEditable&&cell.textContent.length<=8192&&
  !cell.querySelector('table,img,video,audio,svg,canvas,object,iframe,input,textarea,select,[contenteditable]')&&
  cell.childElementCount<=64&&cell.innerHTML.length<=16384;
}

// Store both endpoints as paths into the cell snapshot. A plain text
// offset cannot distinguish adjacent spans, empty paragraphs or breaks.
// activeCell() already checked that both ends belong to this cell.
function typingSnapshot(cell){
 const selection=getSelection();
 function point(node,offset){
  const path=[];
  while(node!==cell){
   const parent=node.parentNode;
   path.push(Array.prototype.indexOf.call(parent.childNodes,node));
   node=parent;
  }
  return {path:path.reverse(),offset};
 }
 return {node:cell.cloneNode(true),anchor:point(selection.anchorNode,selection.anchorOffset),
  focus:point(selection.focusNode,selection.focusOffset)};
}

function restoreTyping(cell,snapshot){
 cell.replaceChildren(...snapshot.node.cloneNode(true).childNodes);
 const resolve=point=>point.path.reduce((node,i)=>node.childNodes[i],cell);
 const {anchor,focus}=snapshot;
 getSelection().setBaseAndExtent(resolve(anchor),anchor.offset,resolve(focus),focus.offset);
}

export function watchCellTyping(paper){
 let pending;
 paper.addEventListener('beforeinput',event=>{
  pending=null;
  if(event.defaultPrevented||event.isComposing||event.inputType!=='insertText')return;
  const cell=activeCell(paper);
  if(!simple(cell))return;
  const last=typing.get(paper);
  const before=last?.cell===cell&&!last.undone&&last.after.node.isEqualNode(cell)&&
   last.end===getSelection().anchorNode&&last.offset===getSelection().anchorOffset&&getSelection().isCollapsed
   ?last.before:typingSnapshot(cell);
  pending={cell,before};
 });
 paper.addEventListener('input',event=>{
  const run=pending;
  pending=null;
  typing.delete(paper);
  if(!run||event.isComposing||event.inputType!=='insertText'||activeCell(paper)!==run.cell||
     !simple(run.cell)||run.cell.textContent===run.before.node.textContent)return;
  const {anchorNode:end,anchorOffset:offset}=getSelection();
  typing.set(paper,{...run,after:typingSnapshot(run.cell),end,offset,undone:false});
 });
}

function undoTyping(paper,command){
 const run=typing.get(paper);
 const redo=command==='redo';
 if(!run||run.undone!==redo||activeCell(paper)!==run.cell)return false;
 const {cell,before,after}=run;
 const current=redo?before:after,target=redo?after:before;
 if(!cell.isContentEditable||!current.node.isEqualNode(cell))return false;
 if(!redo){
  document.execCommand('undo');
  if(!paper.contains(cell)||!current.node.isEqualNode(cell)||typing.get(paper)!==run)return true;
 }
 restoreTyping(cell,target);
 paper.dispatchEvent(new Event('input'));
 typing.set(paper,{...run,undone:!redo,end:null});
 return true;
}

export function tableKey(event,paper){
 if(event.key==='Tab')return tableTab(event,paper);
 if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||
    !(event.ctrlKey||event.metaKey)||!paper.isContentEditable)return;
 const key=event.key.toLowerCase();
 if(key!=='z'&&key!=='y')return;
 const command=key==='y'||event.shiftKey?'redo':'undo';
 if(tableShortcut(paper,command)){
  event.preventDefault();
  return;
 }
 // Linux WebKit may leave Ctrl+Z unbound inside editable table cells.
 // Use the browser's own text history, just like the Start ribbon.
 const selection=getSelection();
 if(selection?.rangeCount&&selectedCell(paper,selection.getRangeAt(0))?.isContentEditable&&
    document.execCommand(command))event.preventDefault();
}

export function tableTab(event,paper){
 if(event.key!=='Tab'||event.defaultPrevented||event.isComposing||event.keyCode===229||
    event.altKey||event.ctrlKey||event.metaKey||!paper.isContentEditable)return;
 const selection=getSelection();
 const cell=selectedCell(paper,selection?.rangeCount?selection.getRangeAt(0):null);
 if(!cell)return;
 const table=cell.closest('table');
 if(!table)return;
 const cells=Array.from(table.rows).flatMap(row=>Array.from(row.cells));
 const index=cells.indexOf(cell);
 const next=cells[index+(event.shiftKey?-1:1)];
 // Preserve keyboard access to the rest of the interface at both ends.
 if(index<0||!next?.isContentEditable)return;
 event.preventDefault();
 placeCaret(paper,next);
}

// DOCX and ODT export explicit centimetre widths. Preserve the row total
// and relative widths when every cell has a measured width.
function resizeRow(row,added,removed){
 const cells=Array.from(row.cells);
 const widths=cells.map(c=>c.style.width);
 if(!widths.every(w=>w.endsWith('cm')&&parseFloat(w)>0))return;
 const total=widths.reduce((sum,w)=>sum+parseFloat(w),0);
 const share=total/(cells.length+1);
 const scale=added?cells.length/(cells.length+1):total/(total-parseFloat(removed.style.width));
 for(const [index,cell] of cells.entries()){
  if(cell!==removed)cell.style.width=(parseFloat(widths[index])*scale).toFixed(5)+'cm';
 }
 if(added)added.style.width=share.toFixed(5)+'cm';
}

function blank(tag){
 const cell=document.createElement(tag);
 cell.append(document.createElement('br'));
 return cell;
}

// Retain the actual row or cells, not a copy of the table's HTML. Edits to
// surviving cells must still be there after the structural step is reversed.
const histories=new WeakMap(),immediate=new WeakMap();
function snapshot(table,focus){
 return {focus,rows:Array.from(table.rows,row=>({
  row,parent:row.parentElement,cells:Array.from(row.cells,cell=>[cell,cell.style.width])
 }))};
}
function matches(table,state){
 return table.rows.length===state.rows.length&&state.rows.every(({row,parent,cells},y)=>
  table.rows[y]===row&&row.parentElement===parent&&row.cells.length===cells.length&&
  cells.every(([cell,width],x)=>row.cells[x]===cell&&cell.rowSpan===1&&cell.colSpan===1&&
   cell.isContentEditable&&cell.style.width===width));
}

function remember(ctx,paper,table,step){
 let history=histories.get(table);
 if(!history){
  history={past:[],future:[]};
  histories.set(table,history);
 }
 history.future.length=0;
 const {past}=history;
 past.push(step);
 // Bound the number of row/cell references as well as the number of steps.
 let budget=40000;
 for(let i=past.length-1;i>=0;i--){
  const {before,after}=past[i];
  budget-=before.rows.length*before.rows[0].cells.length+after.rows.length*after.rows[0].cells.length;
  if(i<past.length-1&&(budget<0||past.length-i>20)){past.splice(0,i+1);break;}
 }
 if(!immediate.has(paper)){
  paper.addEventListener('input',()=>immediate.set(paper,null));
 }
 publish(ctx,paper,table,step.after.focus);
}
function publish(ctx,paper,table,focus){
 placeCaret(paper,focus);
 paper.dispatchEvent(new Event('input'));
 immediate.set(paper,{ctx,table});
}

// Called by both the Start ribbon and keyboard. Subsequent input gives
// undo back to the browser. The explicit table commands remain available.
export function tableShortcut(paper,command){
 if(command!=='undo'&&command!=='redo')return false;
 const last=immediate.get(paper);
 if(!last||!paper.contains(last.table))return undoTyping(paper,command);
 const history=histories.get(last.table);
 if(!(command==='undo'?history.past:history.future).length)return false;
 travel(last.ctx,paper,last.table,command==='redo');
 return true;
}

// Each pair consists of adjacent siblings. A move keeps the real cells,
// including edits made between the initial move and undo or redo.
function swapPairs(pairs,reverse=false){
 for(const [first,second] of pairs){
  if(reverse)second.before(first);
  else first.before(second);
 }
}

function travel(ctx,paper,table,redo){
 const history=histories.get(table);
 const from=redo?history?.future:history?.past;
 const step=from?.at(-1);
 if(!step)return ctx.notice('Kein weiterer Tabellenschritt verfügbar.');
 const current=redo?step.before:step.after,next=redo?step.after:step.before;
 const insert=redo===step.added;
 if(!matches(table,current)||step.nodes.some(({node,parent,anchor})=>
    (insert?node.parentNode!==null:node.parentNode!==parent)||
    (anchor&&anchor.parentNode!==parent)||!table.contains(parent))){
  immediate.set(paper,null);
  return ctx.notice('Tabellenstruktur geändert. Der Schritt kann nicht sicher ausgeführt werden.');
 }
 if(step.pairs)swapPairs(step.pairs,!redo);
 if(!insert&&step.nodes.some(({node})=>node.textContent||node.querySelector('img,table,hr'))&&
    !confirm(step.name+' mit allen Inhalten entfernen?'))return;
 for(const {node,parent,anchor} of step.nodes){
  if(insert)parent.insertBefore(node,anchor);
  else node.remove();
 }
 for(const {cells} of next.rows)for(const [cell,width] of cells){
  if(cell.style.width!==width)cell.style.width=width;
 }
 from.pop();
 (redo?history.past:history.future).push(step);
 publish(ctx,paper,table,next.focus);
 ctx.notice(redo?'Tabellenschritt wiederholt.':'Tabellenschritt zurückgenommen.');
}

export function editTableAxis(ctx,paper,action,range){
 const cell=selectedCell(paper,range);
 if(!cell?.isContentEditable)return ctx.notice('Bitte genau eine Tabellenzelle wählen.');
 const table=cell.closest('table'),row=cell.parentElement;
 if(action==='undo'||action==='redo')return travel(ctx,paper,table,action==='redo');
 const rows=Array.from(table?.rows??[]),y=rows.indexOf(row),x=cell.cellIndex;
 if(y<0||x<0||!rows.every(r=>r.cells.length===row.cells.length&&
    Array.from(r.cells).every(c=>c.rowSpan===1&&c.colSpan===1&&c.isContentEditable)))
  return ctx.notice('Diese Aktion benötigt eine gleichmäßige Tabelle ohne verbundene Zellen.');
 const before=snapshot(table,cell),nodes=[];
 const track=node=>nodes.push({node,parent:node.parentNode,anchor:node.nextSibling});
 const vertical=action==='row-up'||action==='row-down';
 if(vertical||action==='col-left'||action==='col-right'){
  const index=vertical?y:x;
  const left=index-(action==='row-up'||action==='col-left'?1:0);
  if(left<0||left+1>=(vertical?rows.length:row.cells.length))
   return ctx.notice('Der Tabellenrand ist erreicht.');
  if(vertical&&rows[left].parentElement!==rows[left+1].parentElement)
   return ctx.notice('Die Zeile kann diesen Tabellenabschnitt nicht verlassen.');
  const pairs=vertical?[[rows[left],rows[left+1]]]:rows.map(r=>[r.cells[left],r.cells[left+1]]);
  swapPairs(pairs);
  remember(ctx,paper,table,{before,after:snapshot(table,cell),nodes,pairs});
  return;
 }
 let target;
 if(action==='row-add'||action==='row-before'){
  const added=document.createElement('tr');
  for(const c of row.cells){
   const next=blank(action==='row-before'?c.localName:'td');
   next.style.width=c.style.width;
   added.append(next);
  }
  if(action==='row-before')row.before(added);
  else row.after(added);
  track(added);target=added.cells[x];
 }else if(action==='col-add'||action==='col-before'){
  if(row.cells.length>=250)return ctx.notice('Der ODT-Export unterstützt bis zu 250 Spalten.');
  for(const r of rows){
   const current=r.cells[x],added=blank(current.localName);
   resizeRow(r,added,null);
   if(action==='col-before')current.before(added);
   else current.after(added);
   track(added);if(r===row)target=added;
  }
 }else if(action==='row-remove'||action==='col-remove'){
  const horizontal=action==='row-remove';
  if((horizontal?rows.length:row.cells.length)===1)
   return ctx.notice('Die Tabelle muss mindestens eine Zeile und eine Spalte enthalten.');
  const name=horizontal?'Zeile '+(y+1):'Spalte '+(x+1);
  if(!confirm(name+' mit allen Inhalten löschen?'))return;
  if(horizontal){
   target=(rows[y+1]??rows[y-1]).cells[x];
   track(row);row.remove();
  }else{
   target=row.cells[x+1]??row.cells[x-1];
   for(const r of rows){
    resizeRow(r,null,r.cells[x]);
    track(r.cells[x]);r.cells[x].remove();
   }
  }
 }else return;
 const added=!action.endsWith('-remove');
 const position=added?target:cell;
 const name=action.startsWith('row')?'Zeile '+(added?position.parentElement.rowIndex+1:y+1):
  'Spalte '+(added?position.cellIndex+1:x+1);
 remember(ctx,paper,table,{before,after:snapshot(table,target),nodes,added,name});
}

// Word includes vertical continuations as physical cells. HTML omits them.
// Only transfer styles if all surviving cells match the imported spans.
export function wordRow(nodes,row,grid,child,val){
 const result=[];
 let x=0;
 for(const [ci,node] of nodes.entries()){
  const pr=child(node,"tcPr");
  const span=Number(val(pr,"gridSpan","val")||1);
  if(!Number.isInteger(span)||span<1||span>250)return [];
  const merge=child(pr,"vMerge");
  if(!merge||val(pr,"vMerge","val")==="restart"){
   const cell=row.cells[result.length];
   if(cell?.colSpan!==span)return [];
   const width=x+span<=grid.length?grid.slice(x,x+span).reduce((a,b)=>a+b,0):0;
   result.push({ci,cell,pr,tw:Number(val(pr,"tcW","w"))||width});
  }
  x+=span;
 }
 return result.length===row.cells.length?result:[];
}

// Index by logical column. A rowspan reserves its columns in later rows.
function tableGrid(table){
 const until=[],entries=[];
 let columns;
 for(const [y,row] of Array.from(table.rows).entries()){
  let x=0;
  for(const cell of row.cells){
   while(until[x]>y)x++;
   const end=x+cell.colSpan;
   if(end>250||!cell.rowSpan||y+cell.rowSpan>table.rows.length)return;
   entries.push({cell,x,end});
   for(;x<end;x++){
    if(until[x]>y)return;
    until[x]=y+cell.rowSpan;
   }
  }
  while(until[x]>y)x++;
  columns??=x;
  if(x!==columns)return;
 }
 if(columns)return {columns,entries};
}

// A spanning cell cannot be formatted in just one of its columns.
export function singleColumn(table,cell){
 const entries=tableGrid(table)?.entries;
 const selected=entries?.find(e=>e.cell===cell);
 if(!selected)return;
 const column=entries.filter(e=>e.x<=selected.x&&selected.x<e.end);
 if(column.every(e=>e.end===e.x+1))return column.map(e=>e.cell);
}

export function wordColumns(table){
 const grid=tableGrid(table);
 if(!grid)return;
 const widths=Array(grid.columns).fill(0);
 for(const {cell,x,end} of grid.entries){
  if(end===x+1&&!widths[x]&&cell.style.width.endsWith("cm"))
   widths[x]=Math.round(parseFloat(cell.style.width)*1440/2.54);
 }
 if(widths.every(w=>w>0))return widths;
}

// Resolve direct ODT column styles on rectangular grids, including spans.
// Grouped, relative and incomplete column definitions keep automatic layout.
export function applyOdtWidths(table,node,styles,cm){
 const ns='urn:oasis:names:tc:opendocument:xmlns:table:1.0';
 const style='urn:oasis:names:tc:opendocument:xmlns:style:1.0';
 const widths=[];
 for(const col of node.children){
  if(col.namespaceURI!==ns)continue;
  if(['table-column-group','table-header-columns','table-columns'].includes(col.localName))return;
  if(col.localName!=='table-column')continue;
  const count=Number(col.getAttributeNS(ns,'number-columns-repeated')??1);
  if(!Number.isInteger(count)||count<1||count>250-widths.length)return;
  const definition=styles.get(col.getAttributeNS(ns,'style-name'));
  if(definition?.getAttributeNS(style,'family')!=='table-column')return;
  const props=definition.getElementsByTagNameNS(style,'table-column-properties');
  if(props.length!==1||props[0].hasAttributeNS(style,'rel-column-width'))return;
  const width=cm(props[0].getAttributeNS(style,'column-width'));
  if(!Number.isFinite(width)||width<=0||width>100)return;
  for(let n=0;n<count;n++)widths.push(width);
 }
 if(!widths.length)return;
 const grid=tableGrid(table);
 if(!grid||grid.columns!==widths.length)return;
 for(const {cell,x,end} of grid.entries)
  cell.style.width=widths.slice(x,end).reduce((a,b)=>a+b,0)+'cm';
}

// Table-cell alignment belongs to the cell, independently of paragraph
// alignment and superscript/subscript. An explicit automatic or unknown
// value stops inheritance. Never copy arbitrary style values into CSS.
export function cellAlignment(value){
 return ['top','middle','bottom'].includes(value)?value:'';
}

export function odtCellAlignment(definition,styles){
 const ns='urn:oasis:names:tc:opendocument:xmlns:style:1.0';
 const seen=new Set();
 while(definition&&seen.size<20&&!seen.has(definition)){
  if(definition.getAttributeNS(ns,'family')!=='table-cell')break;
  seen.add(definition);
  const props=Array.from(definition.children).filter(el=>
   el.namespaceURI===ns&&el.localName==='table-cell-properties');
  if(props.length>1)break;
  const align=props[0]?.getAttributeNS(ns,'vertical-align');
  if(align!=null)return cellAlignment(align.trim());
  const parent=definition.getAttributeNS(ns,'parent-style-name');
  if(!parent)break;
  definition=styles.get(parent);
 }
 return '';
}
