// OBS credentials are separate from the browser-visible session and updater backups.
import fs from 'node:fs';
import {join} from 'node:path';
import {protect} from './resume.mjs';
import {connect} from './effects.mjs';

export class ObsVault{
 constructor(folder,owner,crypt=protect){
  this.path=join(folder,'obs-password.dpapi');this.owner=owner;this.crypt=crypt;
 }
 get exists(){return fs.existsSync(this.path)}
 save(uid,port,password){
  if(!password||typeof password!=='string'||password.length>1024||!/^\d+$/.test(uid))throw Error('Enter the OBS password and sign in to Twitch.');
  const tmp=this.path+'.tmp';
  try{
   const data=this.crypt(JSON.stringify({owner:this.owner,uid,port,password}));
   if(!data)throw Error();
   fs.writeFileSync(tmp,data,{mode:0o600,flag:'wx'});
   fs.renameSync(tmp,this.path);
  }catch{
   try{fs.rmSync(tmp,{force:true})}catch{}
   throw Error('Windows could not save the OBS password. Check the account and try again.');
  }
 }
 load(uid,port){
  if(!this.exists)return '';
  try{
   const value=JSON.parse(this.crypt(fs.readFileSync(this.path,'ascii'),true));
   if(value.owner===this.owner&&value.uid===uid&&value.port===port&&typeof value.password==='string')return value.password;
  }catch{}
  return '';
 }
 forget(){fs.rmSync(this.path,{force:true});fs.rmSync(this.path+'.tmp',{force:true})}
}

async function liveStream(bot){
 const uid=bot.uid;
 const res=await fetch('https://api.twitch.tv/helix/streams?user_id='+encodeURIComponent(uid),{
  redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+bot.auth.access_token,'Client-Id':bot.client}});
 if(!res.ok)throw Error();
 return (await res.json()).data?.find(x=>x.user_id===uid&&x.user_login===bot.owner&&x.type==='live')?.id||'';
}

export class AutoArm{
 constructor(bot,watcher,vault,settings,{open=connect,live=liveStream,now=Date.now}={}){
  Object.assign(this,{bot,watcher,vault,settings,open,live,now});
  this.generation=0;this.done='';this.message='';
 }
 get enabled(){
  const b=this.bot;
  return this.settings().raidEnd&&b.view.status==='Connected'&&b.view.login===b.owner&&!!b.uid&&!!b.auth?.access_token;
 }
 reset(){
  this.generation++;this.obs?.close();this.obs=null;this.password='';
  this.watcher.disarm();this.message='';this.stream='';this.checked=0;this.key='';
 }
 view(){
  return {obsSaved:this.vault.exists,raidArmed:!!this.watcher.session?.active&&!this.watcher.session.stopping,raidStatus:this.watcher.status||this.message};
 }
 async configure(password){
  if(!this.enabled)throw Error('Enable auto end and connect the broadcaster on Twitch first.');
  const port=this.settings().obsPort,uid=this.bot.uid,run=this.bot.run,g=this.generation;
  if(!password||typeof password!=='string'||password.length>1024)throw Error('Enter your OBS WebSocket password.');
  let obs;
  try{
   obs=await this.open(port,password);
   const out=await obs.call('GetStreamStatus');
   if(!obs.authenticated||typeof out.outputActive!=='boolean')throw Error();
  }catch{throw Error('Check the OBS port and password. Enable WebSocket authentication.')}
  finally{obs?.close()}
  if(!this.enabled||g!==this.generation||this.bot.run!==run||this.bot.uid!==uid||this.settings().obsPort!==port)throw Error('Connection changed. Try again.');
  this.vault.save(uid,port,password);
  this.reset();this.password=password;this.key=run+':'+uid+':'+port;
  this.message='OBS saved. Checking for a live stream…';
 }
 async tick(){
  if(this.busy)return;
  this.busy=true;
  try{await this.check()}finally{this.busy=false}
 }
 async check(){
  const b=this.bot,w=this.watcher,port=this.settings().obsPort,key=b.run+':'+b.uid+':'+port;
  if(!this.enabled){
   if(this.key||w.session)this.reset();
   this.message=this.settings().raidEnd?'Connect Twitch to auto-arm.':'';
   return;
  }
  if(key!==this.key){
   this.reset();this.key=key;this.password=this.vault.load(b.uid,port);
  }
  if(!this.password){this.message='Save the OBS password once to enable auto-arm.';return}
  if(w.session?.stopping)return;
  const g=this.generation;
  const valid=()=>this.generation===g&&this.enabled&&this.key===b.run+':'+b.uid+':'+this.settings().obsPort;
  try{
   if(!this.obs){
    const connection=await this.open(port,this.password);
    if(!valid()||!connection.authenticated){connection.close();throw Error()}
    this.obs=connection;
   }
   const status=await this.obs.call('GetStreamStatus');
   if(!valid()||w.session?.stopping)return;
   if(status.outputActive!==true){
    w.disarm();
    this.stream='';this.checked=0;
    this.message='Auto-arm ready. Waiting for OBS to start streaming.';
    return;
   }
   if(status.outputReconnecting){if(w.session)w.disarm();this.message='Waiting for OBS to reconnect…';return}
   if(this.stream&&this.now()-this.checked<30000&&(w.session||this.done===this.stream))return;
   const id=await this.live(b);
   if(!valid()||w.session?.stopping)return;
   this.checked=this.now();
   if(!id){
    if(w.session)w.disarm();
    this.stream='';this.message='Waiting for Twitch to confirm the live channel.';
    return;
   }
   if(this.stream!==id){w.disarm();this.stream=id}
   if(this.done===id){this.message='Waiting for the next broadcast.';return}
   if(!w.session){
    this.message='Arming outgoing raid detection…';
    await w.arm(port,this.password,()=>{this.done=id});
   }
  }catch{
   if(!valid()||w.session?.stopping)return;
   this.obs?.close();this.obs=null;
   if(w.session)w.disarm();
   this.message='Waiting for OBS or Twitch. Retrying automatically. Check your saved password and port.';
  }
 }
}
