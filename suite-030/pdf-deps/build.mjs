import {build} from 'esbuild';
import {copyFile,readFile,realpath} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,relative} from 'node:path';
import assert from 'node:assert/strict';

const here=fileURLToPath(new URL('.',import.meta.url));
const original=await realpath(resolve(process.argv[2],'pdf-local-tools'));
const output=resolve(process.argv[3],'assets/pdf-tools');
const metadata=JSON.parse(await readFile(resolve(here,'node_modules/node-forge/package.json'),'utf8'));
assert.equal(metadata.version,'1.7.0');
for(const worker of ['sign-0191','sign-0197','verify-0192','verify-0197']){
 const result=await build({
  absWorkingDir:here,
  entryPoints:[resolve(original,'pdf-'+worker+'-entry.js')],
  // @signpdf uses the CommonJS pdf-lib. Both entry paths must share PDF classes.
  mainFields:['browser','main','module'],
  bundle:true,platform:'browser',format:'esm',metafile:true,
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
 const sources=Object.keys(result.metafile.inputs);
 assert.ok(!sources.some(name=>name.startsWith('node_modules/pdf-lib/es/')));

 assert.ok(sources.some(name=>name.startsWith('node_modules/node-forge/')));
 for(const name of sources){
  if(name.startsWith('node_modules/')||name.startsWith('(disabled):'))continue;
  const local=relative(original,resolve(here,name));
  assert.match(local,/^pdf-[a-z]+-\d{4}(?:-(?:entry|core|shim))?\.js$/);
 }
}
await copyFile(resolve(here,'node_modules/node-forge/LICENSE'),resolve(output,'node-forge-license.txt'));
