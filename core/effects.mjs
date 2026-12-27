import {createHash,randomUUID} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('base64');
export async function connect(port,password,Socket=WebSocket){
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid OBS port.');
 const socket=new Socket('ws://127.0.0.1:'+port);
 let authenticated=false;
 const pending=new Map();
 let rejectAll;
 const ready=new Promise((resolve,reject)=>{
  rejectAll=()=>{reject(Error('Check OBS WebSocket, port and password.'));for(const f of pending.values())f.reject(Error('OBS disconnected.'));pending.clear()};
  socket.onerror=socket.onclose=rejectAll;
  socket.onmessage=event=>{
   try{
    const {op,d}=JSON.parse(event.data);
    if(op===0){
     const a=d.authentication;authenticated=!!a;
     const authentication=a?hash(hash(password+a.salt)+a.challenge):undefined;
     socket.send(JSON.stringify({op:1,d:{rpcVersion:1,eventSubscriptions:0,authentication}}));
    }else if(op===2)resolve();
    else if(op===7){
     const f=pending.get(d.requestId);if(!f)return;
     pending.delete(d.requestId);
     d.requestStatus?.result?f.resolve(d.responseData||{}):f.reject(Error('OBS could not complete '+d.requestType+'. Check the selected source.'));
    }
   }catch{rejectAll();socket.close()}
  };
 });
 const timer=setTimeout(()=>{rejectAll();socket.close()},7000);
 try{await ready}catch(e){socket.close();throw e}finally{clearTimeout(timer)}
 return {
  authenticated,close:()=>socket.close(),
  call(requestType,requestData={}){
   if(socket.readyState!==undefined&&socket.readyState!==1)return Promise.reject(Error('OBS disconnected.'));
   const requestId=randomUUID();
   let timer;
   return new Promise((resolve,reject)=>{
    timer=setTimeout(()=>reject(Error('OBS timed out. Check source visibility.')),5000);
    pending.set(requestId,{resolve,reject});
    socket.send(JSON.stringify({op:6,d:{requestType,requestData,requestId}}));
   }).finally(()=>{clearTimeout(timer);pending.delete(requestId)});
  }
 };
}
export async function items(obs,source){
 const {inputKind,inputSettings}=await obs.call('GetInputSettings',{inputName:source});
 if(inputKind!=='browser_source')throw Error('Select a browser source dedicated to TriggerFyre.');
 if(!inputSettings?.shutdown)throw Error('In OBS, enable “Shutdown source when not visible” for this source.');
 const {currentSceneCollectionName:collection}=await obs.call('GetSceneCollectionList');
 const scenes=(await obs.call('GetSceneList')).scenes;
 const seen=new Set(),result=[];
 async function visit(sceneName,group){
  if(seen.has(sceneName))return;seen.add(sceneName);
  const {sceneItems}=await obs.call(group?'GetGroupSceneItemList':'GetSceneItemList',{sceneName});
  for(const item of sceneItems){
   if(item.isGroup)await visit(item.sourceName,true);
   else if(item.sourceName===source)result.push({sceneName,sceneItemId:item.sceneItemId,enabled:item.sceneItemEnabled});
  }
 }
 for(const scene of scenes)await visit(scene.sceneName,false);
 if(!result.length)throw Error('Add this browser source to an OBS scene first.');
 return {collection,source,result};
}
const same=(a,b)=>a.sceneName===b.sceneName&&a.sceneItemId===b.sceneItemId;
export async function control(obs,source,action,snapshot,persist){
 const live=await items(obs,source);
 if(action==='test')return 'Connected • '+live.result.length+' source placement(s).';
 if(action==='pause'){
  if(snapshot)throw Error('Restore the saved placements first.');
  snapshot={...live,result:live.result.filter(i=>i.enabled)};
  if(!snapshot.result.length)throw Error('Already hidden. Nothing changed.');
  persist(snapshot);
 }else if(action!=='restore'||!snapshot||snapshot.source!==source||snapshot.collection!==live.collection)throw Error('Return to the original OBS collection and source.');
 const enabled=action==='restore';
 for(const saved of snapshot.result){
  const current=live.result.find(i=>same(i,saved));
  if(!current)throw Error('Scene changed. Check the original source in OBS.');
  if(current.enabled!==enabled){
   const {sceneName,sceneItemId}=current;
   const item=await obs.call('GetSceneItemSource',{sceneName,sceneItemId});
   if(item.sourceName!==source)throw Error('Source changed. Check OBS.');
   await obs.call('SetSceneItemEnabled',{sceneName,sceneItemId,sceneItemEnabled:enabled});
  }
 }
 const after=await items(obs,source);
 if(after.collection!==live.collection||(enabled?snapshot.result.some(i=>!after.result.some(j=>same(i,j)&&j.enabled)):after.result.some(i=>i.enabled)))throw Error('Visibility not confirmed. Check OBS and restore.');
 if(enabled)persist(null);
 return enabled?'Restored the previously visible placements.':'Paused in OBS. Channel points are still live.';
}
