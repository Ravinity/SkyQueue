import test from 'node:test';
import assert from 'node:assert/strict';
import {handoff,consume,reconnect} from '../resume.mjs';
import {Twitch} from '../twitch.mjs';
import {AutoQueue} from '../spotify.mjs';
import {fresh} from '../engine.mjs';
import {suiteDefaults} from '../modules.mjs';
const owner='skyrastyles',client='a'.repeat(30),version='2.1.0';
const before={owner,client,auth:{refresh_token:'test-twitch',access_token:'excluded'},uid:'8',view:{login:owner,status:'Connected'}};
const active={session:{auth:{refresh:'test-spotify',client_id:'d'.repeat(32)},device:'original',minutes:5,undo:10}};
const raw=handoff(before,active,version,x=>x,100);
const unpack=(user=owner,id=client,v=version,now=102)=>consume({SKY_RESUME:raw},user,id,v,x=>x,now);
test('restart data is transient, scoped to the same edition, client and release and expires',()=>{
 assert.equal(unpack().refresh,'test-twitch');assert.ok(!raw.includes('excluded'));
 assert.equal(unpack('other'),undefined);assert.equal(unpack(owner,'different'),undefined);
 assert.equal(unpack(owner,client,'other'),undefined);assert.equal(unpack(owner,client,version,120101),undefined);
 assert.equal(handoff({...before,auth:null},active,version),'');
 assert.equal(handoff(before,active,version,()=>{throw Error()}),'');
 const env={SKY_RESUME:raw};consume(env,owner,client,version,x=>x,102);assert.ok(!env.SKY_RESUME);
});
function restored(t,login=owner,uid='8',device='original',valid=true){
 const bot=new Twitch(()=>{},'chat:read chat:edit clips:edit channel:manage:broadcast');
 bot.owner=owner;bot.join=()=>{bot.view.status='Connected'};
 const s=fresh();s.cfg.suite=suiteDefaults();const calls=[];
 const auto=new AutoQueue(s,{channel:()=>bot.view.login,fetcher:async(url,p)=>{
  calls.push(url);
  if(url.endsWith('/token')){
   assert.equal(p.body.get('refresh_token'),'test-spotify');
   return Response.json({access_token:'next',expires_in:3600});
  }
  assert.equal(p.headers.Authorization,'Bearer next');
  return Response.json({device:{id:device,name:'test'}});
 }});
 t.mock.method(globalThis,'fetch',async(url,p)=>{
  if(url.endsWith('/token')){
   assert.equal(p.body.get('refresh_token'),'test-twitch');
   return Response.json({access_token:'new',refresh_token:'rotated'});
  }
  return Response.json({login,user_id:uid,client_id:client,scopes:valid?bot.scopes.split(' '):['chat:read'],expires_in:12000});
 });
 t.after(()=>{bot.stop();auto.stop()});
 return {bot,auto,s,calls};
}
test('force reconnect verifies Twitch before restoring the original Spotify session and limits',async t=>{
 const {bot,auto,s}=restored(t);
 await reconnect(unpack(),bot,auto,s.cfg);
 assert.equal(bot.auth.refresh_token,'rotated');assert.equal(auto.session.device,'original');
 assert.equal(auto.session.undo,10);assert.equal(auto.session.minutes,5);
 assert.doesNotMatch(JSON.stringify([s,auto.view(),bot.view]),/test-spotify|test-twitch|rotated/);
});
for(const [name,args] of [['wrong broadcaster',['other']],['wrong identity',[owner,'9']],['missing grants',[owner,'8','original',false]]]){
 test('no Spotify restoration for '+name,async t=>{
  const {bot,auto,s,calls}=restored(t,...args);
  await reconnect(unpack(),bot,auto,s.cfg);
  assert.equal(auto.session,null);assert.equal(calls.length,0);assert.equal(bot.auth,null);
 });
}
test('no fallback to another Spotify device',async t=>{
 const {bot,auto,s}=restored(t,owner,'8','another');
 await reconnect(unpack(),bot,auto,s.cfg);
 assert.equal(auto.session,null);assert.equal(bot.view.status,'Connected');
});
