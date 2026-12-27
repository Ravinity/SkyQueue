import {execFile} from 'node:child_process';
import {join} from 'node:path';
import {Highlights} from './highlights.mjs';
import {clean} from './engine.mjs';

export function suiteDefaults(){
 return {revision:0,music:true,review:false,clips:true,voice:false,fx:false,raidEnd:false,
  clipAudience:'all',clipDelay:30,voiceAudience:'mods',voiceDelay:15,volume:70,rate:0,
  source:'TriggerFyre',obsPort:4455,playlist:'',gap:0,blocked:''};
}
export function settings(old,input){
 const next={...old};
 if(!input||old.revision!==input.revision)throw Error('Settings changed. Reload this tab.');
 for(const key of ['music','review','clips','voice','fx','raidEnd']){
  if(typeof input[key]!=='boolean')throw Error('Invalid switch.');
  next[key]=input[key];
 }
 for(const key of ['clipAudience','voiceAudience']){
  if(!['all','regulars','mods','owner'].includes(input[key]))throw Error('Choose an audience.');
  next[key]=input[key];
 }
 for(const [key,min,max] of [['clipDelay',0,3600],['voiceDelay',0,3600],['volume',0,100],['rate',-5,5],['gap',0,100],['obsPort',1024,65535]]){
  if(!Number.isInteger(input[key])||input[key]<min||input[key]>max)throw Error('Check '+key+' ('+min+'–'+max+').');
  next[key]=input[key];
 }
 const playlist=clean(input.playlist);
 const id=playlist.match(/^(?:(?:https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?playlist\/|spotify:playlist:))?([a-zA-Z0-9]{22})(?:\?[^\s]*)?$/);
 if(playlist&&!id)throw Error('Paste a Spotify playlist link, URI or ID.');
 next.playlist=id?.[1]||'';
 next.source=clean(input.source);
 if(!next.source||next.source.length>120)throw Error('Name the TriggerFyre browser source.');
 next.blocked=String(input.blocked??'').slice(0,5000);
 next.revision++;
 return next;
}
export function speakWindows(text,cfg){
 if(process.platform!=='win32')throw Error('Windows voice output needs the installed Windows edition.');
 const command="$ErrorActionPreference='Stop';$v=New-Object -ComObject SAPI.SpVoice;$v.Volume=[int]$env:SQ_VOLUME;$v.Rate=[int]$env:SQ_RATE;[void]$v.Speak($env:SQ_MESSAGE,16)";
 let child;
 const done=new Promise((resolve,reject)=>{
  child=execFile(join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
   ['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,timeout:35000,
   env:{...process.env,SQ_VOLUME:String(cfg.volume),SQ_RATE:String(cfg.rate),SQ_MESSAGE:text}},
   err=>err?reject(Error('Check the Windows voice and default audio output.')):resolve());
 });
 return {done,cancel:()=>child.kill()};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const allowed=(w,level)=>w.role==='host'||level==='all'||level!=='owner'&&(w.role==='mod'||level==='regulars'&&['sub','vip'].includes(w.role));
export class Modules{
 constructor(state,bot,{fetcher=fetch,speak=speakWindows,sleep=wait,now=Date.now,save=()=>{}}={}){
  Object.assign(this,{state,bot,fetcher,speak,sleep,now,save});
  this.highlights=new Highlights(this);this.next={};this.status={clips:'',voice:''};this.epoch=0;
 }
 stopVoice(){this.speech?.cancel();this.speech=null;this.status.voice='Stopped.'}
 cancel(){this.highlights.cancel();this.status.clips="";this.epoch++;this.stopVoice();this.abort?.abort()}
 async say(text){
  if(this.speech)return 'Voice is busy. Try again shortly.';
  let speaking;
  try{
   speaking=this.speech=this.speak(text,this.state.cfg.suite);
   this.status.voice='Speaking…';await speaking.done;
   if(this.speech===speaking)this.status.voice='Finished on the Windows default output.';
  }catch{if(this.speech===speaking||!speaking)this.status.voice='Voice failed. Check Windows speech and audio output.'}
  finally{if(this.speech===speaking)this.speech=null}
  return '';
 }
 route(w,message,practice=false,ack=()=>{}){
  const c=this.state.cfg,m=c.suite;
  const [op,...parts]=clean(message).split(' '),key=({'!clip':'clips','!tts':'voice'})[op.toLowerCase()];
  if(['!highlight','!starthighlight','!stophighlight'].includes(op.toLowerCase()))return this.highlights.route(w,op.toLowerCase(),parts,practice);
  if(!['clips','voice'].includes(key))return null;
  const blocked=c.users.toLowerCase().split(/[,\n]/).some(u=>u.trim().replace(/^@/,'')===w.user);
  if(!m[key]||!w.uid||blocked&&w.role!=='host')return '';
  const clip=key==='clips',audience=clip?m.clipAudience:m.voiceAudience;
  if(!allowed(w,audience))return 'That command is restricted.';
  let duration=30;
  if(clip){
   const token=parts[0]||'';
   if(/^[0-9]+s$/i.test(token)){
    duration=Number(parts.shift().slice(0,-1));
    if(duration<5||duration>60)return 'Use 5s to 60s. Example: !clip 45s Perfect landing';
   }else if(/^[+-]?[0-9.]+(?:s|m|ms|sec|seconds)$/i.test(token))return 'Use whole seconds from 5s to 60s, then a title.';
  }
  const text=parts.join(' ').replace(/[\u200b-\u200f\ufeff]/gu,'').trim();
  if(!text||!/[\p{L}\p{N}]/u.test(text))return clip?'Use !clip followed by a title. Example: !clip Perfect landing':'Use !tts followed by a message.';
  if([...text].length>(clip?100:180))return 'Keep it under '+(clip?101:181)+' characters.';
  if(/https?:|www\.|[<>]/i.test(text)||m.blocked.toLowerCase().split(/[,\n]/).some(x=>x.trim()&&text.toLowerCase().includes(x.trim())))return 'Message blocked.';
  if(practice)return clip?'Preview • '+duration+'-second clip • '+text:'Preview • '+text;
  if(this.bot.view.status!=='Connected'||this.bot.view.login!==this.bot.owner)return '';
  if(clip&&(!this.bot.auth||!this.bot.scopes.includes('clips:edit')))return 'Reconnect Twitch from Accounts to enable clips.';
  const left=Math.ceil(((this.next[key]||0)-this.now())/1000);
  if(left>0)return 'Try again in '+left+'s.';
  if(clip&&this.abort||!clip&&this.speech)return 'Please wait for the previous command.';
  this.next[key]=this.now()+1000*(clip?m.clipDelay:m.voiceDelay);
  return clip?this.clip(w,text,duration,ack):this.say(text);
 }
 async clip(w,title,duration,ack){
  const bot=this.bot,run=bot.run,epoch=this.epoch;
  const ctrl=this.abort=new AbortController();
  const active=()=>epoch===this.epoch&&run===bot.run&&this.state.cfg.suite.clips&&!ctrl.signal.aborted;
  const call=(method,params)=>this.fetcher('https://api.twitch.tv/helix/clips?'+new URLSearchParams(params),{
   method,redirect:'error',headers:{'Client-Id':bot.client,Authorization:'Bearer '+bot.auth.access_token},
   signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(8000)])});
  const result=text=>active()?(this.status.clips=text):'';
  this.status.clips='Creating a '+duration+'-second clip…';
  try{
   const r=await call('POST',{broadcaster_id:bot.uid,duration:String(duration),title});
   if(!active())return '';
   if(!r.ok)return result(({400:'Twitch rejected this title.',401:'Reconnect Twitch and grant clip access.',403:'Check Twitch clip permissions.',404:'Clips need a live broadcast.',429:'Twitch is busy. Try again later.'})[r.status]||'Clip not confirmed. Check Twitch.');
   const id=(await r.json()).data?.[0]?.id;
   if(!/^[\w-]{1,180}$/.test(id||''))throw Error();
   if(!active())return '';
   ack('Creating your '+duration+'s clip • '+title);
   const deadline=this.now()+60000;
   for(let n=0;n<24&&this.now()<deadline;n++){
    await this.sleep(2500);if(!active())return '';
    const check=await call('GET',{id});
    if(!check.ok)break;
    const item=(await check.json()).data?.find(x=>x.id===id&&x.broadcaster_id===bot.uid);
    if(!active())return '';
    if(!item)continue;
    const url='https://clips.twitch.tv/'+id;
    this.state.clipLog=[{url,title:clean(item.title)||title,user:w.user,time:this.now(),duration:Number(item.duration)||0},...(this.state.clipLog||[])].slice(0,30);
    this.save();return result('Clip ready • '+url+' • '+(Number(item.duration)||duration)+'s • '+(clean(item.title)||title));
   }
   return result('Clip not confirmed yet. Check Clips Manager before retrying.');
  }catch{return result('Clip not confirmed. Check Clips Manager before retrying.')}
  finally{if(this.abort===ctrl)this.abort=null}
 }
}
