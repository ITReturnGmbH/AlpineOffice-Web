import {build} from 'esbuild';
import {copyFile,readFile,realpath,readdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,relative} from 'node:path';
import assert from 'node:assert/strict';

const here=fileURLToPath(new URL('.',import.meta.url));
const original=await realpath(resolve(process.argv[2],'pdf-local-tools'));
const output=resolve(process.argv[3],'assets/pdf-tools');
const metadata=JSON.parse(await readFile(resolve(here,'node_modules/node-forge/package.json'),'utf8'));
assert.equal(metadata.version,'1.7.0');
const included=new Map();
for(const worker of ['sign-0191','sign-0197','verify-0192','verify-0197']){
 const result=await build({
  absWorkingDir:here,
  entryPoints:[resolve(original,'pdf-'+worker+'-entry.js')],
  // @signpdf uses the CommonJS pdf-lib. Both entry paths must share PDF classes.
  mainFields:['browser','main','module'],
  bundle:true,platform:'browser',format:'esm',metafile:true,write:false,
  inject:[resolve(original,'pdf-buffer-0191-shim.js')],
  outfile:resolve(output,'pdf-'+worker+'-worker.js'),
  plugins:[{
   name:'locked-local-packages',
   setup(builder){
    builder.onResolve({filter:/^[^./]/},async args=>{
     if(args.pluginData?.locked||!args.importer.startsWith(original+"/"))return;
     // Resolve bare imports from the reviewed lockfile even for archived entries.
     return builder.resolve(args.path,{kind:args.kind,resolveDir:here,pluginData:{locked:true}});
    });
   }
  }]
 });
 // Only include packages contributing bytes to the actual worker. Build
 // tools, tree-shaken inputs and Node-only dependencies are not shipped.
 const [bundle]=Object.values(result.metafile.outputs);
 for(const [path,{bytesInOutput}] of Object.entries(bundle.inputs)){
  if(!bytesInOutput||!path.startsWith('node_modules/'))continue;
  const match=path.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)\//);
  assert.ok(match&&!path.slice(match[0].length).includes('node_modules/'),path);
  const pkg=match[1];
  if(!included.has(pkg))included.set(pkg,new Set());
  included.get(pkg).add(worker);
 }
 const sources=Object.keys(result.metafile.inputs);
 assert.ok(!sources.some(name=>name.startsWith('node_modules/pdf-lib/es/')));

 assert.ok(sources.some(name=>name.startsWith('node_modules/node-forge/')));
 const [outputFile]=result.outputFiles;
 let workerText=outputFile.text;
 for(const name of sources){
  if(name.startsWith('node_modules/')||name.startsWith('(disabled):'))continue;
  const local=relative(original,resolve(here,name));
  assert.match(local,/^pdf-[a-z]+-\d{4}(?:-(?:entry|core|shim))?\.js$/);
  // esbuild uses the temporary archive directory in section comments and
  // the shim initializer name. Keep the emitted names stable across roots.
  workerText=workerText.replaceAll('// '+name+'\n','// pdf-local-tools/'+local+'\n')
   .replaceAll(JSON.stringify(name)+'() {',JSON.stringify('pdf-local-tools/'+local)+'() {');
  assert.ok(!workerText.includes(name),'Unexpected archived path in '+worker);
 }
 await writeFile(outputFile.path,workerText);
}
await copyFile(resolve(here,'node_modules/node-forge/LICENSE'),resolve(output,'node-forge-license.txt'));

const notices=['AlpineOffice Web — PDF signature workers'];
for(const name of [...included.keys()].sort()){
 const folder=resolve(here,'node_modules',name);
 const pkg=JSON.parse(await readFile(resolve(folder,'package.json'),'utf8'));
 assert.equal(pkg.name,name);
 const texts=(await readdir(folder)).filter(f=>/^(?:licen[cs]e|copying|notice|copyright)/i.test(f)).sort();
 assert.ok(texts.some(file=>/^(?:licen[cs]e|copying)/i.test(file)),name+' requires license review');
 notices.push(name+' '+pkg.version+' ('+pkg.license+')',[...included.get(name)].join(', '));
 if(name==='pako')texts.push('lib/zlib/README');
 for(const file of texts){
  const text=await readFile(resolve(folder,file),'utf8');
  assert.ok(text.trim().length>0&&!text.includes('\uFFFD'),name+' invalid notice');
  notices.push(file,text);
 }
}
assert.ok(included.has('ieee754')&&included.has('node-forge'));
await copyFile(resolve(here,'node_modules/ieee754/LICENSE'),resolve(output,'ieee754-license.txt'));
await writeFile(resolve(output,'signature-notices.txt'),notices.join('\n\n')+'\n');

// The archived fontkit bundle lost upstream comments during bundling. Only
// attach notices to a build reproduced from the exact npm lockfile inputs.
const fontEntry=await readFile(resolve(original,'fontkit-0200-entry.js'),'utf8');
const fontBundle=await build({
 absWorkingDir:here,bundle:true,platform:'browser',format:'esm',write:false,
 stdin:{contents:fontEntry,sourcefile:'fontkit-0200-entry.js',resolveDir:here}
});
const archived=await readFile(resolve(output,'fontkit-0200.js'),'utf8');
const normalized=archived.replaceAll('pdf-local-tools/node_modules/','node_modules/')
 .replace('// pdf-local-tools/fontkit-0200-entry.js','// fontkit-0200-entry.js');
assert.ok(normalized===fontBundle.outputFiles[0].text,'Review changed fontkit bundle and licensing');
const npmText=path=>readFile(resolve(here,'node_modules',path),'utf8');
const font=JSON.parse(await npmText('@pdf-lib/fontkit/package.json'));
assert.equal(font.version,'1.1.1');
assert.equal(font.license,'MIT');
const source=await npmText('@pdf-lib/fontkit/dist/fontkit.es.js');
const joyent=source.match(/  \/\/ Copyright Joyent[^\n]*(?:\n  \/\/[^\n]*)+/)?.[0].replace(/^  \/\/ ?/gm,'');
assert.ok(joyent?.endsWith('THE SOFTWARE.'));
const base64=source.match(/\/\*\s+\* base64-arraybuffer[\s\S]*?\*\//)?.[0];
assert.ok(base64?.includes('2012 Niklas von Hertzen'));
const google=source.match(/Copyright 2013 Google Inc\.[\s\S]*?limitations under the License\./g);
assert.equal(google?.length,6);
assert.equal(new Set(google.map(comment=>comment.replace(/\s+/g,' '))).size,1);
const apache=await npmText('tesseract.js/LICENSE.md');
assert.ok(apache.includes('END OF TERMS AND CONDITIONS'));
const pako=JSON.parse(await npmText('pako/package.json'));
const mit=await npmText('pako/LICENSE');
assert.ok(mit.includes('Permission is hereby granted'));
await writeFile(resolve(output,'fontkit-notices.txt'),[
 'AlpineOffice Web — fontkit-0200.js',
 font.name+' '+font.version+' ('+font.license+')\n'+font.homepage,
 [font.author,...font.contributors].join('\n'),
 base64,mit.slice(mit.indexOf('Permission is hereby granted')),
 'string_decoder',joyent,
 'Brotli',google[0],apache,
 'pako '+pako.version,mit,await npmText('pako/lib/zlib/README')
].join('\n\n')+'\n');

// The prebuilt PptxGenJS 3.12.0 bundle embeds JSZip 3.5.0 independently of
// the package lock. Build the browser-only distribution with the locked ZIP
// implementation in a private scope, shared by Slides and PDF conversion.
const pptx=JSON.parse(await npmText('pptxgenjs/package.json'));
const zip=JSON.parse(await npmText('jszip/package.json'));
assert.equal(pptx.version,'3.12.0');
assert.equal(zip.version,'3.10.2');
const deck=await npmText('pptxgenjs/dist/pptxgen.min.js');
assert.ok(deck.startsWith('/* PptxGenJS '+pptx.version+' '));
assert.equal(deck.match(/\bJSZip\b/g)?.length,1);
const target=resolve(output,'pptxgen.bundle.js');
assert.equal(await readFile(target,'utf8'),await npmText('pptxgenjs/dist/pptxgen.bundle.js'));
assert.equal(await readFile(resolve(output,'pptxgenjs-license.txt'),'utf8'),await npmText('pptxgenjs/LICENSE'));
assert.equal(await readFile(resolve(output,'../../licenses/jszip-LICENSE.markdown'),'utf8'),await npmText('jszip/LICENSE.markdown'));
const slides=await build({
 absWorkingDir:here,bundle:true,write:false,platform:'browser',format:'iife',
 // Drop the package's conditional Node filesystem and HTTPS code.
 define:{require:'undefined'},minify:true,metafile:true,legalComments:'inline',
 stdin:{resolveDir:here,sourcefile:'presentation-entry.js',contents:
  'import JSZip from "jszip/dist/jszip.min.js";\n'+deck+'\nglobalThis.PptxGenJS=PptxGenJS;'}
});
assert.deepEqual(Object.keys(slides.metafile.inputs).sort(),['node_modules/jszip/dist/jszip.min.js','presentation-entry.js']);
const result=slides.outputFiles[0].text;
assert.ok(result.includes('JSZip v'+zip.version+' ')&&result.includes('globalThis.PptxGenJS='));
assert.ok(result.includes('.version="'+zip.version+'"'));
assert.ok(!result.includes('.version="3.5.0"'));
await writeFile(target,'/* PptxGenJS '+pptx.version+' (MIT), JSZip '+zip.version+' (MIT). See pptxgenjs-license.txt and ../../licenses/jszip-LICENSE.markdown. */\n'+result);
