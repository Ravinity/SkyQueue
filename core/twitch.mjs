import {parseIRC} from './engine.mjs';
const base='https://id.twitch.tv/oauth2/',scopes='chat:read chat:edit';
const post=async(path,data)=>{
  const res=await fetch(base+path,{method:'POST',redirect:'error',body:new URLSearchParams(data),signal:AbortSignal.timeout(12000)});
  return res.json();
};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
export class Twitch{
  constructor(handler,requested=scopes){this.scopes=requested;this.handler=handler;this.run=0;this.seen=new Set();this.stop()}
  stop(){
    this.clearReplies();this.run++;clearInterval(this.timer);clearTimeout(this.retry);
    this.ws?.close();this.ws=null;this.auth=null;this.uid=null;this.view={status:'Offline'};
  }
  start(client){
    if(!/^[a-z0-9]{12,64}$/i.test(client))throw Error('Paste your public Twitch Client ID.');
    this.stop();this.client=client;this.view.status='Getting code…';
    const run=this.run;this.authorize(run).catch(()=>this.fail(run,'Could not reach Twitch. Check your network and Client ID.'));
  }
  fail(run,msg){if(run===this.run){this.stop();this.view.status=msg}}
  async authorize(run){
    const client_id=this.client,scopes=this.scopes;
    const code=await post('device',{client_id,scopes});
    if(run!==this.run)return;
    if(!code.device_code)return this.fail(run,'Check the Client ID and Public app type.');
    this.view={status:'Waiting for Twitch',code:code.user_code,url:code.verification_uri};
    const end=Date.now()+code.expires_in*1000;
    let delay=Math.max(5,code.interval||5);
    while(Date.now()<end){
      await wait(delay*1000);
      if(run!==this.run)return;
      const token=await post('token',{client_id,scopes,device_code:code.device_code,grant_type:'urn:ietf:params:oauth:grant-type:device_code'});
      if(run!==this.run)return;
      if(token.message==='authorization_pending')continue;
      if(token.message==='slow_down'){delay+=5;continue}
      if(!token.access_token)break;
      this.auth=token;this.view={status:'Verifying…'};
      if(!await this.validate(run))return;
      if(this.owner&&this.view.login!==this.owner)return this.fail(run,'Wrong Twitch account. Sign in as SkyraStyles.');
      this.backoff=2;this.join(run);
      this.timer=setInterval(()=>this.validate(run).catch(()=>this.fail(run,'Verification failed. Reconnect Twitch.')),50*60000);
      return;
    }
    this.fail(run,'Code expired or declined. Try again.');
  }
  async resume({client,uid,refresh}){
    const run=this.run;
    this.client=client;this.view={status:'Reconnecting Twitch…'};
    const token=await post('token',{client_id:client,grant_type:'refresh_token',refresh_token:refresh});
    if(run!==this.run)return;
    if(!token.access_token)return this.fail(run,'Reconnect Twitch in Accounts.');
    this.auth=token;
    if(!await this.validate(run))return;
    if(this.uid!==uid||this.view.login!==this.owner)return this.fail(run,'Account changed. Reconnect Twitch.');
    this.backoff=2;this.join(run);
    this.timer=setInterval(()=>this.validate(run).catch(()=>this.fail(run,'Verification failed. Reconnect Twitch.')),50*60000);
  }
  async validate(run){
    const auth=this.auth;
    const res=await fetch(base+'validate',{headers:{Authorization:'OAuth '+auth.access_token},signal:AbortSignal.timeout(12000)});
    const v=await res.json();
    if(run!==this.run)return false;
    if(!res.ok||v.client_id!==this.client||!v.login||!this.scopes.split(' ').every(x=>v.scopes?.includes(x))){
      this.fail(run,'Twitch authorization expired. Reconnect.');return false;
    }
    this.view.login=v.login;this.uid=v.user_id;
    if(v.expires_in&&v.expires_in<3300){
      const renewed=await post('token',{client_id:this.client,grant_type:'refresh_token',refresh_token:auth.refresh_token});
      if(run!==this.run)return false;
      if(!renewed.access_token){this.fail(run,'Reconnect Twitch to renew access.');return false}
      this.auth=renewed;
    }
    return true;
  }
  async updateNotice(text){
    // A rate-limited message must leave the outbox before restart clears it.
    const ws=this.ws;
    if(!text||this.muted?.()||this.view.status!=='Connected'||this.view.login!==this.owner||ws?.readyState!==1)return;
    const sent=await new Promise(resolve=>{
      const item={body:text,priority:true,expires:Date.now()+4500,done:resolve};
      this.outbox.unshift(item);
      const timer=setTimeout(()=>{
        this.outbox=this.outbox.filter(x=>x!==item);
        resolve(false);
      },4500);
      item.done=ok=>{clearTimeout(timer);resolve(ok)};
      this.flush();
    });
    for(let i=0;sent&&ws.bufferedAmount&&ws.readyState===1&&i<20;i++)await wait(50);
  }
  clearReplies(){
    for(const msg of this.outbox||[])msg.done?.(false);
    clearTimeout(this.postTimer);this.postTimer=null;this.outbox=[];this.lastPost=0;
  }
  say(text,priority=false){
    if(!text||this.view.status!=='Connected'||this.ws?.readyState!==1||this.owner&&this.view.login!==this.owner)return;
    let body=String(text).replace(/[\r\n\0]/g,' ').trim();
    if(!body)return;
    if(/^[!./]/.test(body))body='♫ '+body;
    let clipped='';
    for(const ch of body){if(Buffer.byteLength(clipped+ch)>420)break;clipped+=ch}
    if(!priority&&this.outbox.length>=6)return;
    if(this.outbox.length>=36){
      const i=this.outbox.findIndex(p=>!p.priority);
      this.outbox.splice(i<0?this.outbox.length-1:i,1)[0]?.done?.(false);
    }
    this.outbox.push({body:clipped,priority,expires:Date.now()+(priority?60000:12000)});
    this.flush();
  }
  flush(){
    if(this.postTimer||!this.outbox.length)return;
    if(this.ws?.readyState!==1||this.view.status!=='Connected'||this.muted?.())return this.clearReplies();
    const wait=this.lastPost+1700-Date.now();
    if(wait>0){
      this.postTimer=setTimeout(()=>{this.postTimer=null;this.flush()},wait);
      this.postTimer.unref?.();return;
    }
    this.outbox=this.outbox.filter(p=>{if(p.expires>Date.now())return true;p.done?.(false);return false});
    if(!this.outbox.length)return;
    const i=this.outbox.findIndex(p=>p.priority);
    const [next]=this.outbox.splice(i<0?0:i,1);
    try{this.ws.send('PRIVMSG #'+this.view.login+' :'+next.body+'\r\n');this.lastPost=Date.now();next.done?.(true)}
    catch{next.done?.(false);this.clearReplies();return}
    this.flush();
  }
  join(run){
    if(run!==this.run)return;
    const nick=this.view.login;
    this.view.status='Joining #'+nick;
    const ws=this.ws=new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    let last=Date.now();this.clearReplies();
    const check=setInterval(()=>{if(Date.now()-last>360000)ws.close();else if(ws.readyState===1)ws.send('PING :skyqueue\r\n')},90000);
    ws.onopen=()=>{
      if(run!==this.run)return ws.close();
      for(const x of ['CAP REQ :twitch.tv/tags twitch.tv/commands twitch.tv/membership','PASS oauth:'+this.auth.access_token,'NICK '+nick])ws.send(x+'\r\n');
    };
    ws.onmessage=event=>{
      if(run!==this.run||ws!==this.ws)return;last=Date.now();
      for(const line of event.data.split(/\r?\n/)){
        if(line.startsWith('PING ')){ws.send('PONG '+line.slice(5)+'\r\n');continue}
        if(/^:tmi\.twitch\.tv 001 /.test(line))ws.send('JOIN #'+nick+'\r\n');
        const room=line.match(/^(?:@[^ ]+ )?:tmi\.twitch\.tv (?:366 \w+ |ROOMSTATE )#(\w+)(?: |$)/i);
        if(room?.[1].toLowerCase()===nick&&this.view.status!=='Connected'){
          this.view.status='Connected';this.backoff=2;this.onConnected?.();
        }
        if(/^:tmi\.twitch\.tv RECONNECT/.test(line))return ws.close();
        if(/^:tmi\.twitch\.tv NOTICE \* :.*(authentication failed|improperly formatted auth)/i.test(line))return this.fail(run,'Sign in again.');
        const msg=parseIRC(line,nick);
        if(!msg||!msg.message.startsWith('!')||msg.id&&this.seen.has(msg.id))continue;
        if(msg.id)this.seen.add(msg.id);
        if(this.seen.size>2000)this.seen.delete(this.seen.values().next().value);
        const respond=(reply,priority=false)=>{
          if(run===this.run&&ws===this.ws&&reply)this.say('@'+msg.who.user+' '+reply,priority);
        };
        const result=this.handler(msg.who,msg.message,respond);
        if(result?.then)result.then(respond,()=>respond('Check the request desk.'));
        else respond(result);
      }
    };
    ws.onerror=()=>ws.close();
    ws.onclose=()=>{
      clearInterval(check);if(run!==this.run)return;
      this.clearReplies();this.view.status='Reconnecting…';this.retry=setTimeout(()=>this.join(run),this.backoff*1000);this.backoff=Math.min(60,this.backoff*2);
    };
  }
}
