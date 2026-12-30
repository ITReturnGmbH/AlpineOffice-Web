// Retain the plain TSV body for older readers and for converting back.
export function tableRows(text){
 if(typeof text!=='string'||text.length>600||/[\x00-\x08\x0b-\x1f]/.test(text))return null;
 const rows=text.split('\n').map(line=>line.split('\t'));
 const columns=rows[0].length;
 if(columns<2||columns>4||rows.length<2||rows.length>6||
  rows.some(row=>row.length!==columns||row.some(cell=>cell.length>18))||
  rows[0].some(cell=>!cell.trim()))return null;
 return rows;
}

export function validTable(page){
 return page.table===undefined||(page.table===true&&!page.picture&&!!tableRows(page.text));
}

export function tableElement(page){
 const table=document.createElement('table');
 table.className='slide-table';
 tableRows(page.text).forEach((row,i)=>{
  const tr=table.insertRow();
  for(const value of row){
   const cell=document.createElement(i?'td':'th');
   if(!i)cell.scope='col';
   cell.textContent=value;
   tr.append(cell);
  }
 });
 return table;
}

export function updateTable(element,page){
 element.querySelector('.slide-table')?.remove();
 const body=element.querySelector('textarea,p');
 if(body)body.hidden=!!page.table;
 if(page.table)element.append(tableElement(page));
 return element;
}

export function editTable(ctx,page,refresh){
 if(page.picture)return ctx.notice('Bitte zuerst das Folienbild entfernen.');
 const form=document.createElement('form');
 const info=document.createElement('p'),field=document.createElement('textarea');
 info.textContent='Bereich aus Calc einfügen oder mit Tabulatoren trennen. 2 bis 4 Spalten, 2 bis 6 Zeilen mit Überschriften. Höchstens 18 Zeichen je Zelle. Die Tabelle ersetzt den Folientext.';
 field.setAttribute('aria-label','Tabellendaten');
 field.rows=7;field.value=page.text;
 const status=document.createElement('p');
 status.role='alert';
 const apply=document.createElement('button');
 apply.textContent='Tabelle übernehmen';
 form.append(info,field,status,apply);
 function save(text,table){
  page.text=text;
  if(table)page.table=true;
  else delete page.table;
  ctx.close();ctx.change();refresh();
 }
 form.onsubmit=event=>{
  event.preventDefault();
  const text=field.value.replace(/\n$/,'');
  if(!tableRows(text)){
   status.textContent='Gleich viele Spalten je Zeile, vollständige Überschriften und Größen prüfen.';
   field.focus();
   return;
  }
  save(text,true);
 };
 if(page.table){
  const plain=document.createElement('button');
  plain.type='button';plain.textContent='In Text umwandeln';
  plain.onclick=()=>save(field.value,false);
  form.append(plain);
 }
 ctx.show('Folientabelle',form);
}
