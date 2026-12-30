// Re-run after inventory.py on the Linux development build. This covers
// direct build inputs and exact files, not nested vendors in prebuilt code.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(process.argv[2]||fileURLToPath(new URL('../',import.meta.url)));
const writer=join(root,'libreoffice-lab'),suite=join(root,'suite-030');
const pdf=join(suite,'pdf-deps'),web=join(suite,'dist');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const report=JSON.parse(await readFile(join(suite,'results/inventory.json'),'utf8'));
const hashes=new Set(report.webFiles.map(item=>item.sha256));
const installed=(group,name)=>report.packages.find(pkg=>pkg.group===group&&pkg.name===name);
const {build}=createRequire(join(writer,'package.json'))('esbuild');
const result=await build({absWorkingDir:writer,entryPoints:['app.mjs'],bundle:true,
 format:'esm',platform:'browser',outfile:'dist/app.js',metafile:true,write:false});
assert.deepEqual(Buffer.from(result.outputFiles[0].contents),await readFile(join(web,'writer/app.js')));
const [bundle]=Object.values(result.metafile.outputs);
const inputs=Object.entries(bundle.inputs).filter(([path,meta])=>path.startsWith('node_modules/')&&meta.bytesInOutput>0);
assert.ok(inputs.some(([path])=>path==='node_modules/jszip/dist/jszip.min.js'));
assert.ok(inputs.some(([path])=>path.startsWith('node_modules/@matbee/libreoffice-converter/')));
for(const [path] of inputs){
 assert.match(path,/^node_modules\/(jszip|@matbee\/libreoffice-converter)\/(?!.*node_modules\/)/);
 console.log('Writer input',path);
}
for(const [group,dir] of [['writer',writer],['pdf',pdf]]){
 const tool=installed(group,'@esbuild/linux-x64');
 assert.equal(tool.dev,true);
 assert.equal(tool.version,installed(group,'esbuild').version);
 assert.equal(hashes.has(hash(await readFile(join(dir,'node_modules/@esbuild/linux-x64/bin/esbuild')))),false);
}
assert.deepEqual(await readdir(join(pdf,'node_modules/https')),['package.json']);
const types=await readdir(join(pdf,'node_modules/undici-types'));
assert.ok(types.some(path=>path.endsWith('.d.ts')));
assert.ok(types.every(path=>['package.json','README.md'].includes(path)||path.endsWith('.d.ts')));
const readmes=await Promise.all([writer,join(root,'office-modules-lab'),pdf].map(dir=>
 readFile(join(dir,'node_modules/isarray/README.md'))));
assert.equal(new Set(readmes.map(hash)).size,1);
assert.equal(hash(readmes[0]),'ff138e683771b187f3629c383db72ee7d632009010a36d08e18e8d2a34222ec7');
assert.match(readmes[0].toString(),/## License[\s\S]*Copyright \(c\) 2013 Julian Gruber[\s\S]*Permission is hereby granted/);
for(const path of ['tr46/index.js','tr46/lib/mappingTable.json','isarray/index.js'])
 assert.equal(hashes.has(hash(await readFile(join(pdf,'node_modules',path)))),false,path);
const scripts=report.webFiles.filter(item=>/\.[cm]?js$/i.test(item.file));
assert.ok(scripts.length>0);
for(const {file,sha256} of scripts){
 const data=await readFile(join(web,file));
 assert.equal(hash(data),sha256,file);
 assert.ok(!data.includes('disallowed_STD3_valid'),file+' contains a TR46 table marker, inspect provenance');
}
console.log('PASS byte-identical Writer bundle, Linux build tools, https, undici-types, isarray and TR46 checks across',scripts.length,'scripts');
