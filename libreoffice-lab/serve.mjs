import http from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const root=resolve('dist'),port=Number(process.env.PORT||4173);
const mime={'.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.wasm':'application/wasm','.data':'application/octet-stream','.webmanifest':'application/manifest+json','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.mjs':'text/javascript','.woff2':'font/woff2'};
http.createServer(async(req,res)=>{
  res.setHeader('Cross-Origin-Opener-Policy','same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy','require-corp');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  try{const u=new URL(req.url,'http://localhost');const name=decodeURIComponent(u.pathname);const f=resolve(root,'.'+(name==='/'?'/index.html':name));
    if(!f.startsWith(root+sep)||(await stat(f)).isFile()===false)throw Error();
    res.setHeader('Content-Type',mime[extname(f)]||'application/octet-stream');if(req.method==='HEAD')return res.end();
    const stream=createReadStream(f);
    res.on('close',()=>stream.destroy());
    stream.on('error',()=>res.destroy());
    stream.pipe(res);
  }catch{res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log('AlpineOffice Lab http://127.0.0.1:'+port));
