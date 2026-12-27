const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('alpineDesktop',Object.freeze({
 takeFiles:()=>ipcRenderer.invoke('alp:take-files'),
 onFiles:callback=>{if(typeof callback!=='function')return;ipcRenderer.on('alp:files',()=>callback())}
}));
