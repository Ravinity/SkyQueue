import {parseIRC} from './engine.mjs';
const base='https://id.twitch.tv/oauth2/',scopes='chat:read chat:edit';
const post=async(path,data)=>{
  const res=await fetch(base+path,{method:'POST',body:new URLSearchParams(data),signal:AbortSignal.timeout(12000)});
  return res.json();
};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
export class Twitch{
  constructor(handler,requested=scopes){this.scopes=requested;this.handler=handler;this.run=0;this.seen=new Set();this.stop()}
  stop(){
    this.run++;clearInterval(this.timer);clearTimeout(this.retry);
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
      this.backoff=2;this.join(run);
      this.timer=setInterval(()=>this.validate(run).catch(()=>this.fail(run,'Verification failed. Reconnect Twitch.')),50*60000);
      return;
    }
    this.fail(run,'Code expired or declined. Try again.');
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
  join(run){
    if(run!==this.run)return;
    const nick=this.view.login;
    this.view.status='Joining #'+nick;
    const ws=this.ws=new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    let last=Date.now(),lastReply=0;
    const check=setInterval(()=>{if(Date.now()-last>360000)ws.close();else if(ws.readyState===1)ws.send('PING :skyqueue\r\n')},90000);
    ws.onopen=()=>{
      if(run!==this.run)return ws.close();
      for(const x of ['CAP REQ :twitch.tv/tags twitch.tv/commands twitch.tv/membership','PASS oauth:'+this.auth.access_token,'NICK '+nick])ws.send(x+'\r\n');
    };
    ws.onmessage=event=>{
      if(run!==this.run)return;last=Date.now();
      for(const line of event.data.split(/\r?\n/)){
        if(line.startsWith('PING ')){ws.send('PONG '+line.slice(5)+'\r\n');continue}
        if(/^:tmi\.twitch\.tv 001 /.test(line))ws.send('JOIN #'+nick+'\r\n');
        if(/^(?:@[^ ]+ )?:tmi\.twitch\.tv (?:366 |ROOMSTATE )/.test(line))this.view.status='Connected',this.backoff=2;
        if(/^:tmi\.twitch\.tv RECONNECT/.test(line))return ws.close();
        if(/^:tmi\.twitch\.tv NOTICE \* :.*(authentication failed|improperly formatted auth)/i.test(line))return this.fail(run,'Sign in again.');
        const msg=parseIRC(line,nick);
        if(!msg||!msg.message.startsWith('!')||msg.id&&this.seen.has(msg.id))continue;
        if(msg.id)this.seen.add(msg.id);
        if(this.seen.size>2000)this.seen.delete(this.seen.values().next().value);
        const respond=reply=>{
        if(run!==this.run||ws!==this.ws)return;
        if(reply&&Date.now()-lastReply>=1700&&ws.readyState===1){
          const body='@'+msg.who.user+' '+reply.replace(/[\r\n]/g,' ');
          let clipped=body.slice(0,380);while(Buffer.byteLength(clipped)>420)clipped=clipped.slice(0,-5);
          ws.send('PRIVMSG #'+nick+' :'+clipped+'\r\n');lastReply=Date.now();
        }
        };
        const result=this.handler(msg.who,msg.message,respond);
        if(result?.then)result.then(respond,()=>respond('Check the request desk.'));
        else respond(result);
      }
    };
    ws.onerror=()=>ws.close();
    ws.onclose=()=>{
      clearInterval(check);if(run!==this.run)return;
      this.view.status='Reconnecting…';this.retry=setTimeout(()=>this.join(run),this.backoff*1000);this.backoff=Math.min(60,this.backoff*2);
    };
  }
}
