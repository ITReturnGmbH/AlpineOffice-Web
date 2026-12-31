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

export function editTableAxis(ctx,paper,action,range){
 const cell=selectedCell(paper,range);
 if(!cell?.isContentEditable)return ctx.notice('Bitte genau eine Tabellenzelle wählen.');
 const table=cell.closest('table'),row=cell.parentElement;
 const rows=Array.from(table?.rows??[]),y=rows.indexOf(row),x=cell.cellIndex;
 if(y<0||x<0||!rows.every(r=>r.cells.length===row.cells.length&&
    Array.from(r.cells).every(c=>c.rowSpan===1&&c.colSpan===1&&c.isContentEditable)))
  return ctx.notice('Diese Aktion benötigt eine gleichmäßige Tabelle ohne verbundene Zellen.');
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
  target=added.cells[x];
 }else if(action==='col-add'||action==='col-before'){
  if(row.cells.length>=250)return ctx.notice('Der ODT-Export unterstützt bis zu 250 Spalten.');
  for(const r of rows){
   const current=r.cells[x],added=blank(current.localName);
   resizeRow(r,added,null);
   if(action==='col-before')current.before(added);
   else current.after(added);
   if(r===row)target=added;
  }
 }else if(action==='row-remove'||action==='col-remove'){
  const horizontal=action==='row-remove';
  if((horizontal?rows.length:row.cells.length)===1)
   return ctx.notice('Die Tabelle muss mindestens eine Zeile und eine Spalte enthalten.');
  const name=horizontal?'Zeile '+(y+1):'Spalte '+(x+1);
  if(!confirm(name+' mit allen Inhalten löschen?'))return;
  if(horizontal){
   target=(rows[y+1]??rows[y-1]).cells[x];
   row.remove();
  }else{
   target=row.cells[x+1]??row.cells[x-1];
   for(const r of rows){
    resizeRow(r,null,r.cells[x]);
    r.cells[x].remove();
   }
  }
 }else return;
 placeCaret(paper,target);
 paper.dispatchEvent(new Event('input'));
}

// Resolve only direct ODT column styles on rectangular, unmerged tables.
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
  for(let n=0;n<count;n++)widths.push(width+'cm');
 }
 if(!widths.length)return;
 const rows=Array.from(table.rows);
 if(rows.some(row=>row.cells.length!==widths.length||
    Array.from(row.cells).some(cell=>cell.rowSpan!==1||cell.colSpan!==1)))return;
 for(const row of rows)for(const cell of row.cells)cell.style.width=widths[cell.cellIndex];
}
