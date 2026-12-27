import test from 'node:test';
import assert from 'node:assert/strict';
import {Twitch} from '../twitch.mjs';
import {Updates,version} from '../updates.mjs';
import {remoteHandler,completionNotice,isUpdate} from '../remote.mjs';
const owner='skyrastyles',cmd='!skyupdate',label='SkySuite v'+version;
const other=owner==='skyra'+'styles'?'!xanoupdate':'!sky'+'update';
const viewer={user:'ravinity_',uid:'42',role:'viewer'};
function fixture(t){
 const bot=new Twitch(()=>{}),sent=[],state={delegateId:'42',cfg:{replies:true}};
 bot.owner=owner;bot.uid='19';bot.view={status:'Connected',login:owner};bot.muted=()=>!state.cfg.replies;
 bot.ws={readyState:1,send:text=>sent.push(text),close(){}};
 t.after(()=>bot.stop());
 const target={version:'5.1.2',digest:'example'};
 const steps=[];
 const updates=new Updates({query:async()=>target,get:async()=>steps.push('download'),stage:async()=>'/test',
  start:async(dir,resume,ticket)=>steps.push({dir,resume,ticket})});
 const remote=remoteHandler({bot,state,updates,installed:true,
  apply:(next,allowed,onStart)=>updates.apply(next,()=>{assert.ok(allowed());return 'encrypted'},onStart,next+':'+owner+':19')});
 return {bot,sent,state,updates,remote,steps};
}
test('only this edition’s update command reports current and available versions',async t=>{
 const {remote,sent,steps}=fixture(t);
 assert.equal(isUpdate(other+' force'),false);
 assert.equal(isUpdate(cmd+'r'),false);
 assert.equal(await remote(viewer,other+' force'),'');
 assert.equal(await remote({...viewer,uid:'wrong'},cmd+' force'),'');
 assert.equal(await remote(viewer,cmd.toUpperCase()),label+' is running • v5.1.2 is available.');
 assert.deepEqual(steps,[]);assert.deepEqual(sent,[]);
});
test('up-to-date and failed checks report running version without starting',async t=>{
 const {remote,sent,updates,steps}=fixture(t);
 updates.query=async()=>null;
 assert.equal(await remote(viewer,cmd+' force'),label+' is up to date.');
 updates.query=async()=>{throw Error('offline')};
 assert.ok((await remote(viewer,cmd+' force')).startsWith(label+' • Update check unavailable'));
 assert.deepEqual(steps,[]);assert.deepEqual(sent,[]);
});
test('start notice takes priority, leaves the queue before download and is distinct from completion',async t=>{
 const {remote,bot,sent,steps}=fixture(t);
 bot.say('before');bot.say('waiting',true);
 const run=remote(viewer,cmd+' FORCE');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(steps.length,0);assert.equal(sent.length,1);
 clearTimeout(bot.postTimer);bot.postTimer=null;bot.lastPost=0;bot.flush();
 assert.equal(await run,'');
 assert.deepEqual(steps,['download',{dir:'/test',resume:'encrypted',ticket:'5.1.2:'+owner+':19'}]);
 assert.ok(sent[1].includes('@ravinity_ Update starting • '+label+' → v5.1.2'));
 assert.doesNotMatch(sent.join(''),/complete|encrypted/);
});
test('download error retains the current version and never claims completion',async t=>{
 const {remote,sent,updates,steps}=fixture(t);
 updates.get=async()=>{throw Error('sensitive detail')};
 assert.equal(await remote(viewer,cmd+' force'),'Update failed • Still running '+label+'. Check Accounts.');
 assert.equal(sent.length,1);assert.doesNotMatch(sent[0],/complete/);assert.deepEqual(steps,[]);
});
test('revoke permission while announcement is queued to cancel download',async t=>{
 const {remote,state,bot,steps}=fixture(t);
 bot.say('previous');
 const run=remote(viewer,cmd+' force');
 await new Promise(resolve=>setImmediate(resolve));
 state.delegateId=null;bot.clearReplies();
 assert.equal(await run,'');assert.deepEqual(steps,[]);
});
test('new process announces its own version once after joining the verified channel',async t=>{
 const {bot,sent}=fixture(t);
 const env={SKY_UPDATE_NOTICE:version+':'+owner+':19'};
 bot.onConnected=completionNotice(env,bot);
 assert.deepEqual(env,{});
 const original=globalThis.WebSocket;
 globalThis.WebSocket=class {readyState=1;send(text){sent.push(text)}close(){this.onclose?.()}};
 t.after(()=>{globalThis.WebSocket=original});
 bot.join(bot.run);
 const receive=data=>bot.ws.onmessage({data});
 receive(':tmi.twitch.tv ROOMSTATE #another');assert.equal(sent.length,0);
 receive(':tmi.twitch.tv 366 '+owner+' #'+owner+' :End of /NAMES list');
 receive('@room-id=19 :tmi.twitch.tv ROOMSTATE #'+owner);bot.onConnected();
 assert.equal(sent.length,1);assert.equal(bot.outbox.length,0);
 assert.ok(sent[0].includes('#'+owner+' :Update complete • '+label+' is running.'));
});
test('invalid launch data, normal launches, muted replies and mismatched accounts stay silent',async t=>{
 const {bot,sent,state,remote}=fixture(t);
 for(const ticket of [undefined,'0.0:'+owner+':19',version+':other:19',version+':'+owner+':88']){
  completionNotice({SKY_UPDATE_NOTICE:ticket},bot)?.();
 }
 state.cfg.replies=false;
 await remote(viewer,cmd+' force');
 completionNotice({SKY_UPDATE_NOTICE:version+':'+owner+':19'},bot)();
 assert.deepEqual(sent,[]);
});
test('validated 2.1.0 session handoff supports first completion after manual reconnect',t=>{
 const {bot,sent}=fixture(t);
 const done=completionNotice({},bot,{owner,uid:'19',version});
 bot.view.status='Offline';done();assert.deepEqual(sent,[]);
 bot.view.status='Connected';done();done();
 assert.equal(sent.length,1);assert.ok(sent[0].includes(label));
});
