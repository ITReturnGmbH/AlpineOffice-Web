import {readCell,validateSlides} from './core.mjs';

function text(value){
 if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(value)||!value.isWellFormed())
  throw Error('Ungültiges XML-Zeichen');
 return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replace(/ +/g,s=>`<text:s text:c="${s.length}"/>`)
  .replaceAll('\t','<text:tab/>').replace(/\r\n?|\n/g,'<text:line-break/>');
}
function cell(sheet,r,c){
 const raw=sheet[r][c], value=readCell(sheet,r,c);
 let attrs='office:value-type="string"';
 if(typeof value==='number'||/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(raw)&&String(Number(raw))===raw){
  if(!Number.isFinite(Number(value)))throw Error('Zahl außerhalb des gültigen Bereichs');
  attrs=`office:value-type="float" office:value="${value}"`;
 }
 if(raw.startsWith('=')){
  // readCell has validated the entire expression before serialization.
  const formula=raw.toUpperCase().replace(/\s/g,'').replace(/([A-H]\d+)(?::([A-H]\d+))?/g,
   (_,a,b)=>b?`[.${a}:.${b}]`:`[.${a}]`);
  attrs+=` table:formula="of:${formula}"`;
 }
 return `<table:table-cell ${attrs}><text:p>${text(String(value))}</text:p></table:table-cell>`;
}
function spreadsheet(sheet){
 const rows=sheet.map((row,r)=>'<table:table-row>'+row.map((_,c)=>cell(sheet,r,c)).join('')+'</table:table-row>');
 return `<table:table table:name="AlpineCalc"><table:table-column table:number-columns-repeated="8"/>${rows.join('')}</table:table>`;
}
function presentation(slides){
 function frame(content,y,h){
  return `<draw:frame svg:x="2cm" svg:y="${y}cm" svg:width="24cm" svg:height="${h}cm"><draw:text-box><text:p>${text(content)}</text:p></draw:text-box></draw:frame>`;
 }
 return validateSlides(slides).map(({title,body},i)=>
  `<draw:page draw:name="Folie ${i+1}" draw:master-page-name="Standard">${frame(title,1,2)}${frame(body,4,10)}</draw:page>`).join('');
}
export async function exportOdf(zip,kind,data){
 const mime='application/vnd.oasis.opendocument.'+kind;
 const ns='urn:oasis:names:tc:opendocument:xmlns:';
 const declarations=Object.entries({office:'office',table:'table',text:'text',draw:'drawing',svg:'svg-compatible',style:'style',fo:'xsl-fo-compatible'})
  .map(([prefix,name])=>`xmlns:${prefix}="${ns}${name}:1.0"`).join(' ');
 const body=kind==='spreadsheet'?spreadsheet(data):presentation(data);
 zip.file('mimetype',mime,{compression:'STORE'});
 zip.file('content.xml',`<office:document-content ${declarations} xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2" office:version="1.2">
 <office:body><office:${kind}>${body}</office:${kind}></office:body></office:document-content>`);
 zip.file('styles.xml',`<office:document-styles ${declarations} office:version="1.2">
 <office:automatic-styles><style:page-layout style:name="Wide"><style:page-layout-properties fo:page-width="28cm" fo:page-height="15.75cm" style:print-orientation="landscape"/></style:page-layout></office:automatic-styles>
 <office:master-styles><style:master-page style:name="Standard" style:page-layout-name="Wide"/></office:master-styles></office:document-styles>`);
 zip.file('META-INF/manifest.xml',`<manifest:manifest xmlns:manifest="${ns}manifest:1.0" manifest:version="1.2">
 <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="${mime}"/>
 <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
 <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>`);
 return zip.generateAsync({type:'blob',mimeType:mime,compression:'DEFLATE'});
}
