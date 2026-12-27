import test from 'node:test';
import assert from 'node:assert/strict';
import {AutoArm} from '../obsauto.mjs';
import {fresh,request} from '../engine.mjs';
import {suiteDefaults,settings} from '../modules.mjs';
function fixture(){
 const cfg={...suiteDefaults(),raidEnd:true};
 const bot={owner:'skyrastyles',uid:'42',view:{login:'skyrastyles',status:'Connected'},auth:{access_token:'mock'},run:1};
 const obs={outputActive:false,outputReconnecting:false};
 const state={authenticated:true,id:'',calls:0,now:100000,arms:0};
 const vault={
  save(uid,port,password){this.saved={uid,port,password}},
  get exists(){return !!this.saved},
  load(uid,port){return this.saved?.uid===uid&&this.saved.port===port?this.saved.password:''}
 };
 const watcher={
  disarm(){this.session=null;this.status=''},
  async arm(port,pw,consumed){
   assert.equal(pw,'private-test');state.arms++;this.session={consumed};this.status='Armed';
  }
 };
 const open=async(port,pw)=>{
  state.calls++;if(state.unreachable||pw!=='private-test')throw Error();
  return {authenticated:state.authenticated,close(){},async call(type){
   assert.equal(type,'GetStreamStatus');return obs;
  }};
 };
 const create=()=>new AutoArm(bot,watcher,vault,()=>cfg,{open,live:async()=>state.id,now:()=>state.now});
 return {cfg,bot,obs,state,vault,watcher,create,a:create()};
}
test('save once while offline, reload on restart and arm only when both services are live',async()=>{
 const {a,create,state,obs,watcher}=fixture();
 await a.configure('private-test');await a.tick();
 assert.equal(a.view().obsSaved,true);assert.equal(state.arms,0);
 assert.ok(!JSON.stringify(a.view()).includes('private-test'));
 a.reset();const next=create();
 obs.outputActive=true;await next.tick();assert.equal(state.arms,0);
 state.id='first';await next.tick();await next.tick();assert.equal(state.arms,1);
 watcher.session.consumed();watcher.disarm();state.now+=40000;
 await next.tick();assert.equal(state.arms,1);
 obs.outputActive=false;await next.tick();
 obs.outputActive=true;state.id='second';await next.tick();assert.equal(state.arms,2);
 obs.outputActive=false;await next.tick();assert.equal(next.view().raidArmed,false);
});
test('reject missing credentials, unauthenticated OBS, invalid password and changed Twitch identity',async()=>{
 const {a,bot,state,vault}=fixture();
 await a.tick();assert.equal(state.calls,0);
 await assert.rejects(a.configure(''));await assert.rejects(a.configure('wrong'));
 state.authenticated=false;await assert.rejects(a.configure('private-test'));
 state.authenticated=true;
 const saving=a.configure('private-test');bot.run++;await assert.rejects(saving);
 bot.view.login='other';await assert.rejects(a.configure('private-test'));
 assert.equal(vault.exists,false);
});
test('disconnects disarm, retry restores detection, changed port and channel cannot use the saved password',async()=>{
 const {a,state,bot,obs,cfg}=fixture();
 await a.configure('private-test');obs.outputActive=true;state.id='stream';
 state.unreachable=true;await a.tick();assert.equal(state.arms,0);
 state.unreachable=false;await a.tick();assert.equal(state.arms,1);
 bot.view.status='Offline';await a.tick();assert.equal(a.view().raidArmed,false);
 bot.view.status='Connected';await a.tick();assert.equal(state.arms,2);
 cfg.obsPort++;await a.tick();assert.equal(a.view().raidArmed,false);
 cfg.obsPort--;bot.uid='999';await a.tick();assert.equal(state.arms,2);
 bot.uid='42';cfg.raidEnd=false;await a.tick();assert.equal(state.arms,2);
});
test('disabling auto end while waiting on Twitch cannot arm a stale connection',async()=>{
 const {a,cfg,obs,state}=fixture();await a.configure('private-test');obs.outputActive=true;
 a.live=async()=>{cfg.raidEnd=false;a.reset();return 'stale'};
 await a.tick();assert.equal(state.arms,0);
});
test('eligible picks go straight to ready and respect filters and waiting limits',()=>{
 const s=fresh(),user={uid:'1',user:'alice',role:'viewer'};
 s.cfg.suite=suiteDefaults();s.cfg.block='blocked';
 assert.throws(()=>request(s,user,'blocked'),/Blocked/);
 request(s,user,'Blue Sky',[{name:'blue.wav',title:'Blue Sky'}]);
 assert.equal(s.ready[0].file,'blue.wav');assert.equal(s.pending.length,0);
 assert.throws(()=>request(s,user,'another'),/limit/);
 request(s,{...user,uid:'2'},'Song @everyone');
 assert.equal(s.ready[1].title,'Song ＠everyone');assert.ok(!s.ready[1].file);
 request(s,{...user,uid:'3'},'spotify:track:'+'a'.repeat(22));
 assert.equal(s.ready[2].title,'Spotify track');
 s.cfg.suite=settings(s.cfg.suite,{...s.cfg.suite,review:true});
 request(s,{...user,uid:'4'},'Hold this');assert.equal(s.pending.length,1);
});
