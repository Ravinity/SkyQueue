import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {dashboard} from '../build/phone/server.mjs';
import {Moderator} from '../build/phone/moderator.mjs';
const sky='skyrastyles',xano='xanomalee';
test('one moderator login, two distinct broadcaster IDs, partial revocation and command allowlist',async t=>{
 const bot=new Moderator([sky,xano]);
 t.after(()=>bot.stop());
 bot.auth={access_token:'mock'};bot.uid='101';bot.view={login:'testmod'};
 let both=true;const sent=[];
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  if(url.includes('/moderation/channels?')){
   if(!url.includes('after=next'))return Response.json({data:[{broadcaster_login:sky,broadcaster_id:'11'}],pagination:{cursor:'next'}});
   return Response.json({data:both?[{broadcaster_login:xano,broadcaster_id:'22'}]:[]});
  }
  assert.equal(url,'https://api.twitch.tv/helix/chat/messages');
  sent.push(JSON.parse(init.body));return Response.json({data:[{is_sent:true}]});
 });
 await bot.join(bot.run);assert.deepEqual(bot.view.channels,[sky,xano]);
 for(const [channel,id] of [[sky,'11'],[xano,'22']]){
  for(const command of ['!skip','!save','!remove','!highlight start','!highlight stop']){
   bot.last=0;await bot.send(command,channel);
   assert.deepEqual(sent.at(-1),{broadcaster_id:id,sender_id:'101',message:command});
  }
 }
 await assert.rejects(bot.send('!save',sky),/two seconds/);
 bot.last=0;both=false;
 await assert.rejects(bot.send('!skip',xano),/moderators/);
 assert.deepEqual(bot.view.channels,[sky]);
 await assert.rejects(bot.send('!skip','other'),/unavailable/);
 await assert.rejects(bot.send('!skyupdate force',sky),/unavailable/);
 assert.equal(sent.length,10);
 await bot.send('!skip',sky);assert.equal(sent.at(-1).broadcaster_id,'11');
});
async function setup(t){
 let now=100,identity='iphone';const calls=[];
 const bot={view:{},start(){this.view={login:'mod',status:'Verified',channels:[sky],access_token:'secret'}},
  stop(){this.view={}},send(command,channel){calls.push({command,channel});return {message:'Sent'}}};
 const peer={ip:'127.0.0.1',id:'iphone'};
 const server=dashboard({origin:'http://127.0.0.1',peer,identify:async()=>identity,bot,clock:()=>now});
 // Bind locally on a free port. Use a real loopback Host for end-to-end requests.
 const handler=server.listeners('request')[0];server.removeAllListeners('request');
 server.on('request',(req,res)=>{if(req.headers.host==='127.0.0.1:'+server.address().port)req.headers.host='127.0.0.1';handler(req,res)});
 server.listen(0,peer.ip);await once(server,'listening');
 t.after(()=>{server.closeAllConnections();server.close()});
 const url='http://127.0.0.1:'+server.address().port;
 const post=(body,cookie='',headers={})=>fetch(url+'/control',{method:'POST',headers:{Origin:'http://127.0.0.1','Content-Type':'application/json','X-Suite':'phone',cookie,...headers},body:JSON.stringify(body)});
 return {url,post,calls,peer,swap:()=>identity='newDevice',expire:()=>now+=43200000};
}
test('server denies other devices, changed identity, spoofed headers, private files and cross-site commands',async t=>{
 const {url,post,swap,peer}=await setup(t);assert.equal((await fetch(url)).status,200);
 for(const path of ['/paired.json','/server.mjs','/api','/auto','/moderator.mjs'])assert.equal((await fetch(url+path)).status,403);
 for(const wrong of [{Origin:'https://elsewhere.example'},{'X-Suite':'desktop'},{'Content-Type':'text/plain'}])assert.equal((await post({action:'state'},'',wrong)).status,403);
 peer.ip='100.64.0.1';assert.equal((await fetch(url,{headers:{'X-Forwarded-For':peer.ip}})).status,403);
 peer.ip='127.0.0.1';swap();assert.equal((await fetch(url)).status,403);
});
test('session is private, rotates, expires and logs out without leaking tokens',async t=>{
 const {post,calls,expire}=await setup(t);
 const connect=async()=>{const r=await post({action:'connect',client:'a'.repeat(24)});
  assert.doesNotMatch(await r.text(),/secret/);const raw=r.headers.get('set-cookie');
  assert.match(raw,/HttpOnly; SameSite=Strict/);return raw.split(';')[0]};
 const send={action:'send',channel:sky,command:'!save'};
 const cookie=await connect();
 assert.equal((await post(send)).status,403);
 assert.equal((await post({...send,channel:xano},cookie)).status,403);
 assert.equal((await post(send,cookie)).status,200);
 const next=await connect();assert.equal((await post(send,cookie)).status,403);
 await post({action:'logout'},next);assert.equal((await post(send,next)).status,403);
 const last=await connect();expire();assert.equal((await post(send,last)).status,403);
 assert.deepEqual(calls,[{channel:sky,command:'!save'}]);
});
