const {app,BrowserWindow,protocol,net,ipcMain,shell}=require('electron');
const path=require('node:path'),fs=require('node:fs/promises'),{pathToFileURL}=require('node:url');
const scheme='alpineoffice',origin=scheme+'://app',start=origin+'/index.html',root=path.join(__dirname,'dist');
protocol.registerSchemesAsPrivileged([{scheme,privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,allowServiceWorkers:true,stream:true}}]);
const ext=/\.(?:awriter|acalc|aslides|anotes|apdf|adraw|alpine|pdf|docx|dotx|odt|xlsx|ods|pptx|odp|txt|csv|tsv)$/i;
let win,queue=[],ready=false;
function enqueue(args){
 for(const arg of args){if(typeof arg!=='string'||arg.startsWith('-')||!path.isAbsolute(arg)||!ext.test(arg))continue;if(queue.length<32&&!queue.includes(arg))queue.push(arg)}
 if(ready&&win&&!win.isDestroyed())win.webContents.send('alp:files');
}
function allowed(sender){return win&&!win.isDestroyed()&&sender.sender===win.webContents&&sender.senderFrame?.url.startsWith(origin+'/')}
if(!app.requestSingleInstanceLock()){app.quit()}else{
 enqueue(process.argv.slice(1));app.on('second-instance',(_,args)=>{enqueue(args.slice(1));if(win){if(win.isMinimized())win.restore();win.focus()}});
 app.on('open-file',(e,file)=>{e.preventDefault();enqueue([file])});
 app.whenReady().then(async()=>{
  protocol.handle(scheme,async req=>{try{
   const u=new URL(req.url);if(u.hostname!=='app'||req.method!=='GET')return new Response('Not found',{status:404});
   const rel=decodeURIComponent(u.pathname).replace(/^\/+/,''),full=path.resolve(root,rel||'index.html');
   if(full!==root&&!full.startsWith(root+path.sep))return new Response('Forbidden',{status:403});
   if(!(await fs.stat(full)).isFile())return new Response('Not found',{status:404});
   const response=await net.fetch(pathToFileURL(full).href,{headers:req.headers}),headers=new Headers(response.headers),mime={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.pdf':'application/pdf','.txt':'text/plain','.woff':'font/woff','.woff2':'font/woff2'}[path.extname(full)];if(mime)headers.set('Content-Type',mime);return new Response(response.body,{status:response.status,headers});
  }catch{return new Response('Not found',{status:404})}});
  ipcMain.handle('alp:take-files',async event=>{
   if(!allowed(event))return[];ready=true;const pending=queue.splice(0,queue.length),out=[];let total=0;
   for(const file of pending){const name=path.basename(file);try{
    const stat=await fs.stat(file),limit=/\.pdf$/i.test(name)?60*1048576:/\.(apdf|alpine)$/i.test(name)?85*1048576:25*1048576;
    if(!stat.isFile()||stat.size>limit||total+stat.size>120*1048576)throw Error('Datei ist zu groß oder nicht lesbar.');
    const data=await fs.readFile(file);if(data.length>limit||total+data.length>120*1048576)throw Error('Datei ist zu groß.');total+=data.length;out.push({name,data:new Uint8Array(data)})
   }catch(err){out.push({name,error:String(err.message||err)})}}return out
  });
  const create=()=>{ready=false;win=new BrowserWindow({width:1440,height:940,minWidth:640,minHeight:480,title:'AlpineOffice',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}});
   win.webContents.session.setPermissionRequestHandler((_,__,cb)=>cb(false));win.webContents.on('will-navigate',(e,url)=>{if(!url.startsWith(origin+'/'))e.preventDefault()});
   win.webContents.setWindowOpenHandler(({url})=>{if(url.startsWith('blob:'+origin+'/')||url.startsWith('blob:'+origin))return{action:'allow',overrideBrowserWindowOptions:{webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true}}};if(/^https:\/\//.test(url))shell.openExternal(url).catch(()=>{});return{action:'deny'}});
   win.on('closed',()=>{win=null;ready=false});win.loadURL(start);
  };create();app.on('activate',()=>{if(!win)create()});app.on('window-all-closed',()=>app.quit());
 }).catch(err=>{console.error(err);app.exit(1)});
}
