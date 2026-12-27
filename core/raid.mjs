import {connect} from './effects.mjs';
import {setTimeout as sleep} from 'node:timers/promises';
const endpoint='wss://eventsub.wss.twitch.tv/ws';
const api='https://api.twitch.tv/helix/eventsub/subscriptions';
const fresh=(time,now)=>Number.isFinite(time)&&now-time>=-3000&&now-time<=15000;
const matches=(s,uid)=>s?.type==='channel.raid'&&s.version==='1'&&s.status==='enabled'&&
 s.condition?.from_broadcaster_user_id===uid&&!s.condition.to_broadcaster_user_id;
export class RaidWatcher{
 constructor(bot,{Socket=WebSocket,fetcher=fetch,open=connect,now=Date.now,wait=sleep}={}){
  Object.assign(this,{bot,Socket,fetcher,open,now,wait});
  this.status='';this.session=null;
 }
 valid(s){
  const b=this.bot;
  return this.session===s&&b.run===s.run&&b.uid===s.uid&&b.view.login===b.owner&&!!b.auth?.access_token;
 }
 disarm(message=''){
  const s=this.session;this.session=null;this.status=message;
  if(!s)return;
  clearTimeout(s.retry);clearInterval(s.watch);
  s.active?.close();s.pending?.close();s.obs?.close();s.password='';
 }
 async arm(port,password,consumed){
  const b=this.bot;
  if(!b.auth?.access_token||!b.uid||b.view.status!=='Connected'||b.view.login!==b.owner)throw Error('Connect the broadcaster in Accounts first.');
  this.disarm('Checking OBS…');
  const s=this.session={port,password,consumed,uid:b.uid,run:b.run,delay:2000,armedAt:this.now(),seen:new Set()};
  let obs;
  try{
   obs=await this.open(port,password);
   const state=await obs.call('GetStreamStatus');
   if(typeof state.outputActive!=='boolean'||!this.valid(s)||consumed&&(!obs.authenticated||!state.outputActive||state.outputReconnecting))throw Error();
   s.watch=setInterval(()=>{if(!this.valid(s)&&this.session===s)this.disarm('Twitch disconnected. Reconnect Twitch.')},1500);
   s.watch.unref?.();
   this.listen(s);
  }catch{
   if(this.session===s)this.disarm('Could not arm. Check Twitch and the OBS port and password.');
   throw Error('Could not arm. Check Twitch and the OBS port and password.');
  }finally{obs?.close()}
 }
 retry(s){
  if(!this.valid(s)||s.retry||s.stopping)return;
  this.status='Raid detection offline. Reconnecting to Twitch…';
  s.retry=setTimeout(()=>{s.retry=null;if(this.valid(s))this.listen(s)},s.delay);
  s.delay=Math.min(s.delay*2,60000);s.retry.unref?.();
 }
 listen(s,url=endpoint,transfer=false){
  if(!this.valid(s))return;
  this.status=transfer?'Transferring Twitch connection…':'Waiting for Twitch raid confirmation service…';
  let ws;
  try{ws=new this.Socket(url)}catch{this.retry(s);return}
  s.pending=ws;
  let timer,welcome=false,timeout=15000;
  const current=()=>this.valid(s)&&(s.active===ws||s.pending===ws);
  const deadline=()=>{clearTimeout(timer);timer=setTimeout(()=>ws.close(),timeout);timer.unref?.()};
  deadline();
  ws.onerror=()=>ws.close();
  ws.onclose=()=>{
   clearTimeout(timer);
   if(!current())return;
   if(s.active===ws)s.active=null;
   if(s.pending===ws)s.pending=null;
   if(!s.active&&!s.pending)this.retry(s);
   else if(s.active&&!s.pending)this.status='Armed for the next outgoing raid.';
  };
  ws.onmessage=async({data})=>{
   if(!current())return;
   try{
    const {metadata:m,payload:p}=JSON.parse(data);
    deadline();
    if(m.message_type==='session_welcome'){
     if(welcome||s.pending!==ws||!p.session?.id)return;
     welcome=true;
     timeout=1000*(Math.max(5,Number(p.session.keepalive_timeout_seconds)||10)+3);
     deadline();
     if(!transfer){
      const request={type:'channel.raid',version:'1',condition:{from_broadcaster_user_id:s.uid},
       transport:{method:'websocket',session_id:p.session.id}};
      const res=await this.fetcher(api,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
       headers:{'Client-Id':this.bot.client,Authorization:'Bearer '+this.bot.auth.access_token,'Content-Type':'application/json'},
       body:JSON.stringify(request)});
      if(!current())return;
      if([400,401,403].includes(res.status))return this.disarm('Raid access failed. Check Twitch authorization.');
      if(!res.ok)throw Error();
      const sub=(await res.json()).data?.[0];
      if(!current())return;
      if(!matches(sub,s.uid)||!sub.id||sub.transport?.session_id!==p.session.id)throw Error();
      s.sub=sub.id;
     }
     if(!current()||!s.sub)return;
     const old=s.active;s.active=ws;s.pending=null;s.delay=2000;old?.close();
     if(!s.stopping)this.status='Armed for the next outgoing raid.';
     return;
    }
    if(s.active!==ws)return;
    if(m.message_type==='session_reconnect'&&!s.pending){
     const u=new URL(p.session.reconnect_url);
     if(u.origin!==new URL(endpoint).origin||u.username||u.password)throw Error();
     this.listen(s,u.href,true);return;
    }
    if(m.message_type==='revocation'&&p.subscription?.id===s.sub)return this.disarm('Raid access revoked. Check Twitch authorization.');
    if(m.message_type==='notification')await this.notification(s,m,p);
   }catch{if(current())ws.close()}
  };
 }
 async notification(s,m,p){
  const e=p.event,sub=p.subscription,time=Date.parse(m.message_timestamp);
  if(!this.valid(s)||s.stopping||!s.sub||sub?.id!==s.sub||!matches(sub,s.uid)||
     !m.message_id||s.seen.has(m.message_id)||!fresh(time,this.now())||time<s.armedAt||
     e?.from_broadcaster_user_id!==s.uid||e.from_broadcaster_user_login!==this.bot.owner||
     !/^\d+$/.test(e.to_broadcaster_user_id||'')||e.to_broadcaster_user_id===s.uid)return;
  s.stopping=true;s.seen.add(m.message_id);s.consumed?.();
  this.status='Outgoing raid confirmed. Checking OBS…';
  let obs,finish='Raid detected. Check OBS and stop streaming manually if needed.';
  try{
   obs=await this.open(s.port,s.password);
   if(!this.valid(s))return;
   s.obs=obs;
   const before=await obs.call('GetStreamStatus');
   if(!this.valid(s))return;
   if(before.outputActive===false){finish='Raid detected. OBS was already offline.';return}
   const now=this.now();
   if(s.consumed&&!obs.authenticated||before.outputActive!==true||before.outputReconnecting||!fresh(time,now)||
      !Number.isFinite(before.outputDuration)||before.outputDuration<Math.max(0,now-time))return;
   await obs.call('StopStream');
   for(let i=0;i<8&&this.valid(s);i++){
    if((await obs.call('GetStreamStatus')).outputActive===false){
     finish='Outgoing raid confirmed. OBS streaming stopped.';break;
    }
    await this.wait(500);
   }
  }catch{}finally{
   obs?.close();
   if(this.session===s)this.disarm(finish);
  }
 }
}
