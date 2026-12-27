import {AutoArm} from '../obsauto.mjs';
import {RaidWatcher} from '../raid.mjs';
import {suiteDefaults} from '../modules.mjs';
import {settingsIndex,searchSettings} from '../web/settings.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
test('search settings cover both spellings, enable direct navigation and never index typed values',()=>{
 for(const word of ['TriggerFire','triggerfyre','trigger fire','OBS setup']){
  assert.equal(searchSettings(word)[0].id,'triggerfyre');
 }
 assert.equal(searchSettings('raid timer')[0].id,'raidEnd');
 assert.equal(searchSettings('!skyupdate')[0].id,'delegate');
 assert.equal(searchSettings('!ssr')[0].id==='music'||searchSettings('!ssr')[0].id==='alias',true);
 assert.equal(searchSettings('my-private-password').length,0);
 for(const {path,id} of settingsIndex){
  const html=fs.readFileSync(new URL('../web'+(path==='/'?'/index.html':path),import.meta.url),'utf8');
  assert.ok(html.includes('id="'+id+'"'),id);assert.ok(html.includes('src="/settings.mjs"'));
 }
});
const owner='skyrastyles',uid='12345';
async function setup(t,automatic=false){
 const bot={owner,uid,run:2,view:{login:owner,status:'Connected'},auth:{access_token:'dummy'},client:'test'};
 const sockets=[],calls=[],requests=[];
 let sub;
 const config={now:1700000000000,live:true,duration:30000,reconnecting:false};
 class Socket{
  constructor(url){this.url=url;sockets.push(this)}
  fire(type,payload={},metadata={}){
   return this.onmessage({data:JSON.stringify({metadata:{message_type:type,message_id:'event',message_timestamp:new Date(config.now).toISOString(),...metadata},payload})});
  }
  close(){this.closed=true;this.onclose?.()}
 }
 const fetcher=async(url,params)=>{
  requests.push({url,...params});
  sub={...JSON.parse(params.body),id:'subscription',status:'enabled'};
  return Response.json({data:[sub]},{status:202});
 };
 const open=async()=>({authenticated:true,close(){},async call(op){
  calls.push(op);
  if(op==='GetStreamStatus'){
   if(config.before)await config.before();
   return {outputActive:config.live,outputDuration:config.duration,outputReconnecting:config.reconnecting};
  }
  if(op==='StopStream'){if(!config.fail)config.live=false;return {}}
  throw Error('Unexpected OBS call');
 }});
 const watcher=new RaidWatcher(bot,{Socket,open,fetcher,now:()=>config.now,wait:async()=>{}});
 t.after(()=>watcher.disarm());
 const monitor=new AutoArm(bot,watcher,{load:()=> 'dummy-password'},()=>({raidEnd:true,obsPort:4455}),
  {open,live:async()=>config.stream||'first',now:()=>config.now});
 if(automatic){await monitor.tick();t.after(()=>monitor.reset())}
 else await watcher.arm(4455,'dummy-password');
 await sockets[0].fire('session_welcome',{session:{id:'connection',keepalive_timeout_seconds:10}});
 const event={from_broadcaster_user_id:uid,from_broadcaster_user_login:owner,to_broadcaster_user_id:'678'};
 const raid=(changes={},m={},s=sub,ws=sockets.at(-1))=>ws.fire('notification',{subscription:s,event:{...event,...changes}},m);
 return {monitor,watcher,bot,sockets,requests,calls,config,sub,raid};
}
test('opt-in only, OBS preflight is read-only, confirmed outgoing raid stops stream once and verifies',async t=>{
 assert.equal(suiteDefaults().raidEnd,false);
 const {watcher,requests,calls,raid,sub}=await setup(t);
 assert.match(watcher.status,/Armed/);
 assert.deepEqual(sub.condition,{from_broadcaster_user_id:uid});assert.equal(sub.version,'1');
 assert.equal(requests[0].url,'https://api.twitch.tv/helix/eventsub/subscriptions');
 assert.deepEqual(calls,['GetStreamStatus']);
 await Promise.all([raid(),raid()]);await raid();
 assert.deepEqual(calls,['GetStreamStatus','GetStreamStatus','StopStream','GetStreamStatus']);
 assert.equal(watcher.session,null);assert.match(watcher.status,/streaming stopped/);
});
test('incoming, wrong channel, revoked, stale, duplicate and canceled raids cannot stop OBS',async t=>{
 const {watcher,raid,sockets,config,sub,calls}=await setup(t);
 const first=config.now;config.now+=35000;
 await sockets[0].fire('session_keepalive');
 await sockets[0].fire('raid_cancelled');
 await raid({from_broadcaster_user_id:'678',to_broadcaster_user_id:uid});
 await raid({from_broadcaster_user_login:'other'});
 await raid({},{message_timestamp:new Date(first+1).toISOString()});
 await raid({},{message_timestamp:'invalid'});
 await raid({},{},{...sub,id:'another'});
 await raid({},{},{...sub,status:'revoked'});
 await sockets[0].fire('revocation',{subscription:sub});
 await raid();assert.deepEqual(calls,['GetStreamStatus']);assert.equal(watcher.session,null);
});
for(const reason of ['disarm','other account','reconnecting','already ended','new stream','event expired during OBS check']){
 test('raid ignores '+reason,async t=>{
  const {watcher,config,bot,calls,raid}=await setup(t);
  const stamp=new Date(config.now).toISOString();config.now+=2000;
  if(reason==='disarm')config.before=()=>watcher.disarm();
  if(reason==='other account')bot.uid='567';
  if(reason==='reconnecting')config.reconnecting=true;
  if(reason==='already ended')config.live=false;
  if(reason==='new stream')config.duration=300;
  if(reason==='event expired during OBS check')config.before=()=>{config.now+=20000};
  await raid({},{message_timestamp:stamp});assert.ok(!calls.includes('StopStream'));
 });
}
test('transfer preserves subscription and stale socket cannot trigger stream shutdown',async t=>{
 const {sockets,requests,raid,sub,calls}=await setup(t);
 await sockets[0].fire('session_reconnect',{session:{reconnect_url:'wss://eventsub.wss.twitch.tv/ws?new=1'}});
 assert.equal(sockets.length,2);assert.ok(!sockets[0].closed);
 await sockets[1].fire('session_welcome',{session:{id:'next',keepalive_timeout_seconds:10}});
 assert.ok(sockets[0].closed);assert.equal(requests.length,1);
 await raid({},{},sub,sockets[0]);assert.ok(!calls.includes('StopStream'));
 await raid();assert.ok(calls.includes('StopStream'));
});
test('unverified OBS stop reports need for manual intervention',async t=>{
 const {config,watcher,raid}=await setup(t);config.fail=true;
 await raid();assert.match(watcher.status,/manually/);
});

test('auto-armed watcher stops once on each confirmed broadcast and ignores old events',async t=>{
 const {monitor,watcher,config,calls,sockets,raid}=await setup(t,true);
 assert.match(watcher.status,/Armed/);
 await raid();assert.equal(config.live,false);
 await monitor.tick();config.live=true;config.now+=90000;
 await monitor.tick();assert.equal(sockets.length,1);
 config.stream='second';config.now+=35000;await monitor.tick();
 assert.equal(sockets.length,2);
 await sockets[1].fire('session_welcome',{session:{id:'connection2',keepalive_timeout_seconds:10}});
 await raid({},{message_timestamp:new Date(config.now-1000).toISOString()});
 assert.equal(config.live,true);
 await raid();assert.equal(config.live,false);
 assert.equal(calls.filter(c=>c==='StopStream').length,2);
});
