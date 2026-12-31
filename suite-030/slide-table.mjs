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
 if(page.shape)return ctx.notice('Bitte zuerst die Folienform entfernen.');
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
 const toggle=document.createElement('button'),grid=document.createElement('table');
 toggle.type='button';toggle.textContent='Zellen bearbeiten';
 grid.hidden=true;grid.className='slide-cell-editor';
 grid.setAttribute('aria-label','Zellen der Folientabelle');
 form.append(info,toggle,field,grid,status,apply);
 const invalid='Gleich viele Spalten je Zeile, vollständige Überschriften und Größen prüfen.';
 function buildGrid(){
  if(!field.value)field.value='Spalte 1\tSpalte 2\n\t';
  const rows=tableRows(field.value.replace(/\n$/,''));
  if(!rows){status.textContent=invalid;field.focus();return;}
  grid.replaceChildren();
  rows.forEach((row,y)=>{
   const tr=grid.insertRow();
   row.forEach((value,x)=>{
    const cell=tr.insertCell(),input=document.createElement('input');
    const address=String.fromCharCode(65+x)+(y+1);
    input.value=value;input.setAttribute('aria-label','Tabellenzelle '+address);
    input.autocomplete='off';
    input.onpaste=event=>{
     if(/[\t\r\n]/.test(event.clipboardData?.getData('text/plain')??'')){
      event.preventDefault();
      status.textContent='Für mehrere Zellen bitte „Tabellendaten einfügen“ wählen.';
     }
    };
    input.oninput=()=>{
     rows[y][x]=input.value;
     field.value=rows.map(values=>values.join('\t')).join('\n');
     const bad=input.value.length>18||!y&&!input.value.trim()||/[\x00-\x1f]/.test(input.value);
     input.setAttribute('aria-invalid',String(!!bad));
     status.textContent=bad?address+' prüfen. Überschriften dürfen nicht leer sein. Höchstens 18 Zeichen je Zelle.':'';
    };
    input.onkeydown=event=>{
     if(event.isComposing||!['ArrowDown','ArrowUp','Enter'].includes(event.key))return;
     event.preventDefault();
     const step=event.key==='ArrowUp'||event.shiftKey?-1:1;
     grid.rows[y+step]?.cells[x].firstElementChild.focus();
    };
    cell.append(input);
   });
  });
  status.textContent='';field.hidden=true;grid.hidden=false;
  toggle.textContent='Tabellendaten einfügen';
  grid.querySelector('input').focus();
 }
 toggle.onclick=()=>{
  if(grid.hidden)return buildGrid();
  grid.hidden=true;field.hidden=false;status.textContent='';
  toggle.textContent='Zellen bearbeiten';field.focus();
 };
 function save(text,table){
  page.text=text;
  if(table)page.table=true;
  else delete page.table;
  ctx.close();ctx.change();refresh();
 }
 form.onsubmit=event=>{
  event.preventDefault();
  const bad=grid.hidden?null:grid.querySelector('[aria-invalid="true"]');
  if(bad){status.textContent=invalid;bad.focus();return;}
  const text=field.value.replace(/\n$/,'');
  if(!tableRows(text)){
   status.textContent=invalid;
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
