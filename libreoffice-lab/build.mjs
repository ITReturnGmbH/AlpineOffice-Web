import {mkdir,cp,readdir,stat,writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {resolve} from 'node:path';
const root=resolve('node_modules/@matbee/libreoffice-converter'),dest=resolve('dist');
await mkdir(dest+'/wasm',{recursive:true});await mkdir(dest+'/vendor',{recursive:true});
for(const f of ['soffice.js','soffice.wasm','soffice.data','soffice.worker.js']){const p=root+'/wasm/'+f;if((await stat(p)).size<100)throw Error('Missing engine asset '+f);await cp(p,dest+'/wasm/'+f);}
const worker=(await readdir(root+'/dist')).find(f=>/^browser\.worker(?:\.global)?\.js$/.test(f));
if(!worker)throw Error('Browser worker missing');
await cp(root+'/dist/'+worker,dest+'/vendor/browser.worker.js');
for(const f of ['index.html','style.css'])await cp(f,dest+'/'+f);
await build({entryPoints:['app.mjs'],bundle:true,format:'esm',platform:'browser',outfile:dest+'/app.js'});
await writeFile(dest+'/ENGINE-NOTICE.txt','Experimental integration: LibreOffice technology, MPL-2.0 and third-party licenses; @matbee/libreoffice-converter 2.7.2 (MPL-2.0). Source: https://github.com/LibreOffice/core and https://github.com/matbeedotcom/libreoffice-document-converter. Not a distribution-ready build; full corresponding source and bundled dependency notices must be audited before release.\n');
console.log('Engine assets bundled for local test only.');
