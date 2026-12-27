import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,request,advance} from '../engine.mjs';
import {settings,suiteDefaults,Modules} from '../modules.mjs';
import {connect,control} from '../effects.mjs';
import {remoteHandler,resolveDelegate} from '../remote.mjs';
const viewer={user:'fan',role:'viewer',uid:'13'},mod={user:'ravinity_',role:'mod',uid:'20'};
function fixture(options={}){
 const bot={client:'fake-client',view:{status:'Connected',login:'skyrastyles'},owner:'skyrastyles',auth:{access_token:'token'},scopes:'chat:read clips:edit',run:1,uid:'1'};
 const s=fresh(),m=s.cfg.suite=suiteDefaults(),calls=[];
 const modules=new Modules(s,bot,{sleep:async()=>{},fetcher:async(url,p)=>{
  calls.push({url:new URL(url),...p});
  return Response.json({data:[{id:'clip-1',broadcaster_id:'1',title:'Perfect landing',duration:45,edit_url:'private'}]});
 },...options});
 return {bot,s,m,modules,calls};
}
test('music and clips start enabled, validation and conflict handling preserve settings',()=>{
 const m=suiteDefaults();
 assert.deepEqual([m.music,m.voice,m.clips,m.fx],[true,false,true,false]);
 const next=settings(m,{...m,voice:true,playlist:'https://open.spotify.com/playlist/'+'a'.repeat(22)+'?si=ok'});
 assert.equal(next.playlist,'a'.repeat(22));assert.equal(next.voice,true);assert.equal(next.clips,true);
 assert.throws(()=>settings(next,m),/Reload/);
 for(const values of [{fx:1},{voiceAudience:'visitor'},{playlist:'https://bad.example/'},{gap:-1},{volume:110},{source:''},{obsPort:1}])assert.throws(()=>settings(m,{...m,...values}));
});
test('no clips when off, untitled, blocked, outside bounds or simulated',()=>{
 const {m,modules,calls,s}=fixture();
 m.clips=false;assert.equal(modules.route(viewer,'!clip Example'),'');m.clips=true;
 for(const msg of ['!clip','!clip 45s','!clip 0s Bad','!clip 61s Bad','!clip 6.5s Test','!clip -5s Title','!clip https://a.com'])assert.match(modules.route(viewer,msg),/Use|blocked/);
 assert.match(modules.route(viewer,'!clip Title',true),/30-second/);
 m.clipAudience='mods';assert.match(modules.route(viewer,'!clip Test'),/restricted/);
 m.blocked='blocked';assert.match(modules.route(mod,'!clip blocked'),/blocked/);
 s.cfg.users='ravinity_';assert.equal(modules.route(mod,'!clip Text'),'');
 assert.equal(calls.length,0);
});
test('live clip request sends exact duration and encoded title, confirms public link once',async()=>{
 for(const [token,duration] of [['','30'],['45s','45'],['5S','5'],['60s','60']]){
  const {m,modules,calls,s}=fixture();m.clips=true;
  const msg='!CLIP '+token+' Fish & chips?';
  const result=await modules.route(viewer,msg);
  assert.equal(result,'Clip ready • https://clips.twitch.tv/clip-1 • 45s • Perfect landing');
  assert.deepEqual(Object.fromEntries(calls[0].url.searchParams),{duration,title:'Fish & chips?',broadcaster_id:'1'});
  assert.equal(calls[0].method,'POST');assert.equal(calls[1].method,'GET');assert.equal(s.clipLog.length,1);
  assert.doesNotMatch(JSON.stringify(s),/private|token/);
  assert.match(modules.route(mod,msg),/Try again/);assert.equal(calls.length,2);
 }
});
test('clip permissions, offline status and disabled mid-flight never publish false success',async()=>{
 const x=fixture({fetcher:async()=>new Response(null,{status:404})});x.m.clips=true;
 x.bot.scopes='chat:read';assert.match(x.modules.route(viewer,'!clip Test'),/Reconnect/);
 x.bot.scopes='clips:edit';assert.match(await x.modules.route(viewer,'!clip Test'),/live broadcast/);
 const y=fixture();y.m.clips=true;const result=y.modules.route(viewer,'!clip Test');y.modules.cancel();
 assert.equal(await result,'');assert.equal(y.calls.length,1);assert.equal(y.s.clipLog,undefined);
});
test('voice is opt in, plain text, audience limited, cancellable and throttled across users',async()=>{
 let spoken,resolve;
 const x=fixture({speak:text=>{spoken=text;return {done:new Promise(r=>resolve=r),cancel:()=>resolve()}}});
 assert.equal(x.modules.route(mod,'!tts Hello'),'');x.m.voice=true;
 assert.match(x.modules.route(viewer,'!tts Hello'),/restricted/);
 assert.match(x.modules.route(mod,'!tts <tag>'),/blocked/);
 assert.match(x.modules.route(mod,'!tts Hi',true),/Preview/);assert.equal(spoken,undefined);
 const out=x.modules.route(mod,'!tts Hi there');assert.equal(spoken,'Hi there');
 assert.match(x.modules.route(mod,'!tts Again'),/Try again/);
 x.modules.stopVoice();await out;assert.equal(x.modules.speech,null);
});
test('remote update grant requires exact Twitch user ID, login and channel, no arbitrary targets',async()=>{
 const {s,bot}=fixture();let run=0,checks=0;
 const remote=remoteHandler({bot,state:s,installed:true,updates:{check:async()=>{checks++},available:{version:'3.0'}},apply:async(v,allowed)=>{assert.equal(v,'3.0');assert.ok(allowed());run++}});
 const force='!skyupdate force';
 assert.equal(await remote(mod,force),'');
 s.delegateId=await resolveDelegate(bot,async()=>Response.json({data:[{id:'20',login:'ravinity_'}]}));
 for(const w of [viewer,{...mod,uid:'21'},{...mod,user:'spoof'},{...mod,role:'host',user:'spoof'}])assert.equal(await remote(w,force),'');
 await remote(mod,force+' http://example.org');assert.equal(checks,0);
 await remote(mod,force);assert.equal(run,1);
 s.delegateId=null;await remote(mod,force);assert.equal(run,1);
 await remote({role:'host',uid:'1',user:bot.owner},force);assert.equal(run,2);
 bot.view.login='other';await remote(mod,force);assert.equal(run,2);
});
test('OBS authentication handshake, request matching and close',async()=>{
 class Socket{
  constructor(url){assert.equal(url,'ws://127.0.0.1:4455');queueMicrotask(()=>this.emit(0,{authentication:{salt:'salt',challenge:'challenge'}}))}
  emit(op,d){this.onmessage({data:JSON.stringify({op,d})})}
  send(raw){assert.ok(!raw.includes('secret'));const {op,d}=JSON.parse(raw);if(op===1){assert.ok(d.authentication);this.emit(2,{})}else this.emit(7,{...d,requestStatus:{result:true},responseData:{ok:1}})}
  close(){this.onclose()}
 }
 const obs=await connect(4455,'secret',Socket);assert.deepEqual(await obs.call('GetSceneList'),{ok:1});obs.close();
});
test('OBS pause restores only previous visible placements including groups and requires shutdown',async()=>{
 const visible=[true,false,true],source='Effects';let saved,shutdown=false;
 const obs={call:async(op,d={})=>{
  if(op==='GetInputSettings')return {inputKind:'browser_source',inputSettings:{shutdown}};
  if(op==='GetSceneCollectionList')return {currentSceneCollectionName:'Group 1'};
  if(op==='GetSceneList')return {scenes:[{sceneName:'one'}]};
  if(op==='GetSceneItemSource')return {sourceName:source};
  if(op==='SetSceneItemEnabled'){visible[d.sceneItemId]=d.sceneItemEnabled;return {}}
  const item=i=>({sceneItemId:i,sourceName:source,sceneItemEnabled:visible[i]});
  return {sceneItems:op==='GetSceneItemList'?[item(0),item(1),{sourceName:'group',isGroup:true}]:[item(2)]};
 }};
 const go=a=>control(obs,source,a,saved,x=>saved=x);
 await assert.rejects(go('pause'),/Shutdown/);shutdown=true;
 await go('pause');assert.deepEqual(visible,[false,false,false]);assert.ok(saved);
 await go('restore');assert.deepEqual(visible,[true,false,true]);assert.equal(saved,null);
});
test('local count replaces timer and respects the requested number of intervening starts',()=>{
 const s=fresh();s.cfg.suite={...suiteDefaults(),gap:2};
 const host={role:'host',user:'skyrastyles',uid:'3'};
 const q=title=>request(s,host,title,[{title,name:title+'.wav'}]);
 q('North');advance(s);q('East');advance(s);assert.throws(()=>q('North'),/more songs/);
 q('West');advance(s);assert.doesNotThrow(()=>q('North'));
});

test('revocation between remote check and installation cancels the restart',async()=>{
 const {s,bot}=fixture();s.delegateId=mod.uid;let launched=false;
 const remote=remoteHandler({bot,state:s,installed:true,updates:{available:{version:'3.0'},check:async()=>{s.delegateId=null}},apply:async()=>{launched=true}});
 await remote(mod,'!skyupdate force');assert.equal(launched,false);
});

test('clip acknowledgement precedes delayed verified result and never includes private edit URL',async()=>{
 let polls=0;const replies=[];
 const x=fixture({fetcher:async(url,p)=>p.method==='POST'?Response.json({data:[{id:'safe',edit_url:'secret'}]}):
  Response.json({data:[{id:'safe',broadcaster_id:++polls<10?'2':'1',title:'Landing',duration:35}]})});
 const done=await x.modules.route(viewer,'!clip 35s Landing',false,t=>replies.push(t));
 assert.deepEqual(replies,['Creating your 35s clip • Landing']);assert.equal(polls,10);
 assert.equal(done,'Clip ready • https://clips.twitch.tv/safe • 35s • Landing');
 assert.doesNotMatch(JSON.stringify([x.s,replies,done]),/secret/);
});
test('unconfirmed clip does not post a link or create a history entry',async()=>{
 let calls=0;
 const x=fixture({fetcher:async()=>Response.json({data:++calls===1?[{id:'unconfirmed'}]:[]})});
 assert.match(await x.modules.route(viewer,'!clip Landing'),/not confirmed/);
 assert.equal(calls,25);assert.equal(x.s.clipLog,undefined);
});
function markers(){
 const requests=[];
 const testState={stream:'abc',fail:false};
 const x=fixture({fetcher:async(url,p)=>{
  if(p.method==='GET')return Response.json({data:[{type:'live',id:testState.stream,user_id:'1'}]});
  assert.ok(url.endsWith('/streams/markers'));
  const data=JSON.parse(p.body);requests.push(data);
  if(testState.fail)return new Response(null,{status:404});
  return Response.json({data:[{id:String(requests.length),position_seconds:data.description.startsWith('START')?12:97}]});
 }});
 x.bot.scopes+=' channel:manage:broadcast';
 return {...x,requests,testState};
}
test('moderators mark one segment, refuse duplicate starts and preserve start if stop fails',async()=>{
 const {modules,s,requests,testState}=markers();
 assert.match(await modules.route(mod,'!highlight stop'),/No active/);
 const started=modules.route(mod,'!highlight start Boss fight');
 assert.match(await modules.route(mod,'!starthighlight'),/Wait/);
 assert.match(await started,/00:00:12/);
 assert.match(await modules.route(mod,'!highlight start'),/already/);
 assert.deepEqual(requests,[{user_id:'1',description:'START • Boss fight'}]);
 testState.fail=true;assert.match(await modules.route(mod,'!stophighlight'),/failed/);
 assert.ok(s.activeHighlight);
 testState.fail=false;
 assert.match(await modules.route({...mod,user:'other'},'!highlight stop'),/00:00:12–00:01:37 \(00:01:25\)/);
 assert.equal(s.activeHighlight,undefined);assert.equal(s.highlights[0].stoppedBy,'other');
 assert.equal(requests.at(-1).description,'STOP • Boss fight');
});
test('marker permissions, simulation, channel filters and separate broadcasts',async()=>{
 const {modules,bot,s,m,requests,testState}=markers();
 for(const role of ['viewer','sub','vip'])assert.match(modules.route({...mod,role},'!highlight start'),/moderators/);
 assert.match(modules.route(mod,'!highlight start',true),/Preview/);
 m.blocked='bad';assert.match(modules.route(mod,'!highlight start bad'),/permitted/);
 m.clips=false;assert.equal(modules.route(mod,'!highlight start'),'');m.clips=true;
 s.cfg.users=mod.user;assert.equal(modules.route(mod,'!highlight start'),'');s.cfg.users='';
 const valid=bot.scopes;bot.scopes='clips:edit';assert.match(modules.route(mod,'!highlight start'),/Reconnect/);
 assert.equal(requests.length,0);bot.scopes=valid;
 await modules.route({...mod,role:'host',user:bot.owner,uid:'1'},'!starthighlight');
 testState.stream='def';assert.match(await modules.route(mod,'!highlight stop'),/No highlight/);
 assert.equal(requests.length,1);assert.equal(s.highlights,undefined);
});
