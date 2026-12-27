import test from 'node:test';
import assert from 'node:assert/strict';
import {AutoQueue} from '../spotify.mjs';
import {Moderator} from '../moderator.mjs';
import {fresh,command,advance,approve} from '../engine.mjs';
const a='a'.repeat(22),b='b'.repeat(22);
const track=id=>({type:'track',id,name:id[0],artists:[{name:'Sample'}],duration_ms:120000,explicit:false});
const w=(uid,role='viewer')=>({uid,user:'name'+uid,role});
const alice=w('1'),bob=w('2','vip'),sub=w('3','sub'),mod=w('4','mod'),host=w('5','host');
async function setup(undo=0){
 const x={queue:[],current:b,writes:[],dev:'dev',s:fresh()};
 const fetcher=async(url,opt)=>{
  const u=new URL(url),p=u.pathname;
  if(opt.method!=='GET'){
    x.writes.push([opt.method,p,u.searchParams]);
    if(p.endsWith('/queue'))x.queue.push(u.searchParams.get('uri').split(':').pop());
    return new Response(null,{status:204});
  }
  if(p.endsWith('/me/player'))return Response.json({device:{name:'test',id:x.dev},item:x.current?track(x.current):null,progress_ms:1000,is_playing:!x.paused});
  if(p.endsWith('/queue')){
    const now=x.current;
    x.race?.();
    return Response.json({currently_playing:track(now),queue:x.queue.map(track)});
  }
  if(p.includes('/tracks/'))return Response.json(track(p.split('/').pop()));
  throw Error('unexpected call');
 };
 x.auto=new AutoQueue(x.s,{fetcher,delay:0,channel:()=>'skyrastyles'});
 await x.auto.enable({device:x.dev,minutes:0,undo,auth:{access:'a',refresh:'b',client_id:'d'.repeat(32),expiry:Date.now()+360000}});
 x.send=(who,text)=>x.auto.route(who,text);
 x.play=()=>{x.current=x.queue.shift()};
 return x;
}
test('only the current requester can skip among viewers, including a subscriber with no special badge',async()=>{
 const x=await setup();await x.send(alice,'!ssr spotify:track:'+a);
 assert.match(await x.send(alice,'!skip'),/Only/);
 x.play();for(const z of [bob,sub])assert.match(await x.send(z,'!skip'),/Only/);
 assert.match(await x.send(alice,'!skip'),/Skipped/);assert.equal(x.writes.length,2);
 assert.equal(x.writes[1][1],'/v1/me/player/next');assert.equal(x.writes[1][2].get('device_id'),'dev');
 assert.match(await x.send(alice,'!skip'),/Only/);
});
test('mods and owner skip any song, device mismatch and track race fail closed',async()=>{
 for(const who of [mod,host]){
  const x=await setup();x.dev='other';assert.match(await x.send(who,'!skip'),/Device/);
  x.dev='dev';x.race=()=>{x.current=a};assert.match(await x.send(who,'!skip'),/changed/);
  assert.equal(x.writes.length,0);assert.match(await x.send(who,'!skip'),/Skipped/);
 }
});
test('moderators and owner can save current track with PUT, requester cannot save or vote',async()=>{
 const x=await setup();await x.send(alice,'!ssr spotify:track:'+a);x.play();
 for(const who of [alice,bob,sub]){
  for(const c of ['!save','!like','!addtolibrary','!voteskip'])assert.match(await x.send(who,c),/Only/);
 }
 assert.equal(x.writes.length,1);
 for(const who of [mod,host]){
  assert.match(await x.send(who,'!save'),/Saved/);
  const [method,path,params]=x.writes.at(-1);assert.equal(method,'PUT');assert.equal(path,'/v1/me/library');assert.equal(params.get('uris'),'spotify:track:'+a);
 }
});
test('undo window supports own, latest overall and targeted removal before handoff',async()=>{
 const x=await setup(15);
 const p=x.send(alice,'!ssr song one'),q=x.send(bob,'!ssr song two');
 assert.match(await x.send(sub,'!remove @name1'),/Only/);
 assert.match(await x.send(sub,'!remove'),/No matching/);
 assert.match(await x.send(alice,'!remove'),/before Spotify/);
 assert.equal(await p,'Request cancelled.');
 assert.match(await x.send(mod,'!remove'),/before Spotify/);await q;
 const other=x.send(bob,'!ssr song three');assert.match(await x.send(host,'!remove @name2'),/before Spotify/);await other;
 assert.equal(x.auto.holds.size,0);assert.equal(x.writes.length,0);
});
test('marked request skips on playback only once, not the prior or following song',async()=>{
 const x=await setup();await x.send(alice,'!ssr spotify:track:'+a);
 assert.match(await x.send(bob,'!remove'),/No matching/);
 assert.match(await x.send(alice,'!remove'),/Marked/);
 assert.equal(x.writes.length,1);assert.equal(x.auto.view().marked,1);
 x.play();await x.auto.reconcile(x.auto.session);await x.auto.reconcile(x.auto.session);
 assert.equal(x.writes.length,2);assert.equal(x.writes[1][1],'/v1/me/player/next');
 x.current=b;await x.auto.reconcile(x.auto.session);assert.equal(x.writes.length,2);
});
test('stop and !ssr off cancel held jobs, votes cannot force local skip',async()=>{
 const x=await setup(15);const p=x.send(bob,'!ssr waiting');x.auto.cancel();assert.match(await p,/cancelled/);
 const q=x.send(alice,'!ssr waiting');x.auto.stop();assert.match(await q,/cancelled/);
 const s=x.s;s.cfg.votes=1;command(s,alice,'!ssr A',[]);approve(s,{id:s.pending[0].id,title:'A'},[]);advance(s);
 command(s,bob,'!voteskip');command(s,sub,'!skip');assert.equal(s.current.uid,'1');
 command(s,alice,'!skip');assert.equal(s.current,null);
 command(s,bob,'!ssr B',[]);command(s,mod,'!remove @name2');assert.equal(s.pending.length,0);
});
test('mod panel rechecks channel membership and posts only allowed commands with own Twitch ID',async t=>{
 const m=new Moderator();m.uid='88';m.auth={access_token:'mock'};m.view={allowed:true,login:'modname'};let sent,member=true;
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  if(url.includes('moderation/channels'))return Response.json({data:member?[{broadcaster_login:'skyrastyles',broadcaster_id:'42'}]:[]});
  assert.equal(url,'https://api.twitch.tv/helix/chat/messages');sent=JSON.parse(o.body);return Response.json({data:[{is_sent:true}]});
 });
 await assert.rejects(m.send('!other'),/unavailable/);await m.send('!save');
 assert.deepEqual(sent,{broadcaster_id:'42',sender_id:'88',message:'!save'});
 sent=null;member=false;m.last=0;await assert.rejects(m.send('!skip'),/moderators/);assert.equal(sent,null);assert.equal(m.auth,null);
});
test('public confirmation matches the requested style and !song credits the verified chat requester',async()=>{
 const x=await setup();
 const artist={...alice,display:'Name1'};
 assert.equal(await x.send(artist,'!ssr spotify:track:'+a),'Sample - a requested by @Name1 has been added to the queue.');
 x.play();x.s.cfg.open=false;
 assert.equal(await x.send(sub,'!song'),'Now playing • Sample - a requested by @Name1.');
 assert.equal(await x.send(mod,'!skip'),'Skipped Sample - a requested by @Name1.');
 assert.equal(x.writes.length,2);
});
test('!song on untracked playback, privacy mode, disabled toggle and device changes',async()=>{
 const x=await setup();
 assert.equal(await x.send(alice,'!song'),'Now playing • Sample - b • No tracked requester.');
 x.auto.session.reads.clear();x.s.cfg.features.hideOther=true;
 assert.equal(await x.send(bob,'!song'),'No tracked request is playing.');
 x.auto.session.reads.clear();x.s.cfg.features.song=false;assert.equal(await x.send(bob,'!song'),'');
 x.s.cfg.features.song=true;x.dev='wrong';assert.match(await x.send(bob,'!song'),/Device/);
 assert.equal(x.writes.length,0);
});
test('!queue, !next and !position count only visible tracked requests in actual order',async()=>{
 const x=await setup(),c='c'.repeat(22);
 await x.send(alice,'!ssr spotify:track:'+a);await x.send(bob,'!ssr spotify:track:'+c);
 x.queue=['z'.repeat(22),c,a];
 assert.equal(await x.send(sub,'!queue'),'Upcoming chat requests • Sample - c requested by @name2 / Sample - a requested by @name1');
 assert.equal(await x.send(sub,'!next'),'Next chat request • Sample - c requested by @name2');
 assert.match(await x.send(alice,'!position'),/#2/);assert.match(await x.send(bob,'!position'),/#1/);
 assert.doesNotMatch(await x.send(sub,'!position'),/#/);x.s.cfg.features.queue=false;
 for(const cmd of ['!queue','!next','!position'])assert.equal(await x.send(mod,cmd),'');
 x.auto.stop();
});
test('marked and completed removal announcements differ and skip happens only once',async()=>{
 const x=await setup(),notices=[];x.auto.announce=(text,kind)=>notices.push([text,kind]);
 x.s.cfg.features.now=true;await x.send(alice,'!ssr spotify:track:'+a);
 assert.match(await x.send(mod,'!remove'),/Marked Sample - a requested by @name1 to skip/);
 x.play();await x.auto.reconcile(x.auto.session);await x.auto.reconcile(x.auto.session);
 assert.deepEqual(notices,[['Skipped Sample - a requested by @name1 after removal.','skipped']]);
 x.auto.stop();
});
test('now playing opt-in posts once per detected request and omits other songs',async()=>{
 const x=await setup(),notices=[];x.auto.announce=(text,kind)=>notices.push([text,kind]);
 x.s.cfg.features.now=true;await x.send(alice,'!ssr spotify:track:'+a);assert.equal(notices.length,0);
 x.play();await x.auto.reconcile(x.auto.session);await x.auto.reconcile(x.auto.session);
 assert.deepEqual(notices,[['Now playing • Sample - a requested by @name1.','now']]);
 x.auto.stop();
});
test('links-only rule, optional undo tip and cancellation report original requester',async()=>{
 const x=await setup(15),tips=[];x.s.cfg.features.linksOnly=true;
 assert.match(await x.send(alice,'!ssr sample'),/link/);
 x.s.cfg.features.undoTip=true;
 const held=x.auto.route(alice,'!ssr spotify:track:'+a,t=>tips.push(t));
 assert.equal(tips.length,1);
 assert.equal(await x.send(mod,'!remove'),'Removed Spotify track requested by @name1 before Spotify delivery.');
 assert.equal(await held,'Request cancelled.');assert.equal(x.writes.length,0);
});

test('desk shows live player data, pauses, associates only a matching request and clears after a skip',async()=>{
 const x=await setup(),a1=x.auto.session;
 let v=x.auto.view();
 assert.equal(v.now.song,'b');assert.equal(v.now.artist,'Sample');assert.equal(v.now.duration,120000);
 assert.equal(v.now.requester,'');assert.equal(v.now.paused,false);
 await x.send({...alice,display:'Name1'},'!ssr spotify:track:'+a);
 assert.equal(x.auto.view().tracked[0].position,null);
 x.play();x.paused=true;await x.auto.reconcile(a1);
 v=x.auto.view();assert.equal(v.now.song,'a');assert.equal(v.now.requester,'Name1');
 assert.equal(v.now.paused,true);assert.equal(v.now.progress,1000);assert.deepEqual(v.tracked,[]);
 await x.send(alice,'!skip');assert.equal(x.auto.view().now,null);
 x.auto.stop();assert.equal(x.auto.view().now,null);
});
test('desk shows Spotify order, and a device switch or private session hides playback',async()=>{
 const x=await setup(),c='c'.repeat(22);
 await x.send(alice,'!ssr spotify:track:'+a);await x.send(bob,'!ssr spotify:track:'+c);
 x.queue=[c,a];await x.auto.reconcile(x.auto.session);
 assert.deepEqual(x.auto.view().tracked.map(p=>p.requester),['name2','name1']);
 x.auto.capture(x.auto.session,{device:{id:'dev',is_private_session:true},item:track(b)});
 assert.equal(x.auto.view().now,null);
 x.dev='wrong';await assert.rejects(x.auto.reconcile(x.auto.session),/Device/);
 assert.equal(x.auto.view().now,null);x.auto.stop();
});
test('visible desk follows non-requested songs, idle polling does not read the queue',async()=>{
 const x=await setup();x.auto.observeDesk();x.current=a;
 const old=x.auto.fetch;
 x.auto.fetch=async(u,o)=>{assert.ok(!u.endsWith('/queue'));return old(u,o)};
 await x.auto.reconcile(x.auto.session);
 assert.equal(x.auto.view().now.song,'a');assert.equal(x.auto.view().now.requester,'');
 x.current=null;await x.auto.reconcile(x.auto.session);assert.equal(x.auto.view().now,null);x.auto.stop();
});
test('Spotify protects all save aliases, mod queries, held requests, requester rights and targeted removals',async()=>{
 const x=await setup(15),rules=x.s.cfg.permissions.other;
 rules.save=rules.remove=rules.skip=rules.song=rules.request=false;
 for(const op of ['!save','!like','!addtolibrary','!skip'])assert.match(await x.send(mod,op),/Only/);
 assert.match(await x.send(mod,'!song'),/unavailable/);
 assert.match(await x.send(mod,'!ssr spotify:track:'+a),/disabled/);
 const q=x.send(alice,'!ssr spotify:track:'+a);
 assert.match(await x.send(mod,'!remove @name1'),/Only/);
 assert.match(await x.send(mod,'!remove'),/No matching/);
 assert.equal(x.auto.holds.size,1);
 rules.remove=true;assert.match(await x.send(mod,'!remove @name1'),/Removed/);
 assert.match(await q,/cancelled/);assert.equal(x.writes.length,0);
 rules.save=true;assert.match(await x.send(mod,'!like'),/Saved/);x.auto.stop();
});
test('restricted mod retains own Spotify skip but cannot skip the next unrelated song',async()=>{
 const x=await setup();x.s.cfg.permissions.other.skip=false;
 await x.send(mod,'!ssr spotify:track:'+a);x.play();
 assert.match(await x.send(mod,'!skip'),/Skipped/);assert.equal(x.writes.length,2);
 x.current=b;assert.match(await x.send(mod,'!skip'),/Only/);x.auto.stop();
});
test('Spotify rechecks permissions when revoked during an in-flight lookup',async()=>{
 for(const [op,key] of [['!skip','skip'],['!save','save']]){
  const x=await setup();x.race=()=>{x.s.cfg.permissions.other[key]=false};
  assert.match(await x.send(mod,op),/Only|permission/);assert.equal(x.writes.length,0);x.auto.stop();
 }
});
test('save aliases share a single live timer before Spotify writes',async t=>{
 const x=await setup();t.after(()=>x.auto.stop());x.s.cfg.permissions.delays.save=30;
 await x.send(mod,'!save');
 for(const alias of ['!like','!addtolibrary'])assert.match(await x.send(mod,alias),/Try again/);
 assert.equal(x.writes.length,1);
});
test('playlist saves use the configured destination and preserve permissions',async t=>{
 const x=await setup();t.after(()=>x.auto.stop());x.s.cfg.suite={playlist:'c'.repeat(22)};
 assert.match(await x.send(alice,'!save'),/Only/);
 assert.match(await x.send(mod,'!like'),/playlist/);
 assert.deepEqual(x.writes[0].slice(0,2),['POST','/v1/playlists/'+'c'.repeat(22)+'/items']);
 assert.equal(x.writes[0][2].get('uris'),'spotify:track:'+b);
});
test('song gap counts observed tracks once and catches repeats after skip',async t=>{
 const x=await setup();t.after(()=>x.auto.stop());x.s.cfg.suite={gap:2};
 const observe=()=>x.auto.reconcile(x.auto.session,true,'!song');
 await observe();await observe();assert.equal(x.s.observed.length,1);
 x.current=a;await observe();
 assert.match(await x.send(mod,'!ssr spotify:track:'+b),/more songs/);
 x.current='c'.repeat(22);await observe();
 assert.match(await x.send(mod,'!ssr spotify:track:'+b),/has been added/);
});
