import test from 'node:test';
import assert from 'node:assert/strict';
import {AutoQueue} from '../spotify.mjs';
import {fresh,command} from '../engine.mjs';
const one='a'.repeat(22),two='b'.repeat(22);
const song=(id,name='Plum')=>({id,name,artists:[{name:'Fiction'}],duration_ms:180000,explicit:false});
const viewer={uid:'1234',role:'viewer',user:'tom'},mod={uid:'4321',role:'mod',user:'ada'};
const opts={auth:{client_id:'d'.repeat(32),access:'fake-access',refresh:'fake-refresh',expiry:Date.now()+3600000},device:'device-id',minutes:4,clean:true};
function fixture(){
 const x={account:'skyrastyles',s:fresh(),device:'device-id',current:null,queue:[],items:[song(one)],writes:[],calls:[]};
 const fetcher=async (url,params)=>{
  const u=new URL(url);x.calls.push(u.pathname);
  if(u.pathname==='/api/token')return Response.json({access_token:'new',expires_in:3600});
  if(params.method==='POST'){
   x.writes.push(u);
   if(x.fail)throw Error('request timeout');
   if(x.reject)return new Response(null,{status:x.reject,headers:{'retry-after':'15'}});
   return new Response(null,{status:204});
  }
  if(u.pathname.endsWith('/me/player'))return Response.json({device:{id:x.device,name:'Headphones'}});
  if(u.pathname.endsWith('/me/player/queue'))return Response.json({currently_playing:x.current,queue:x.queue});
  if(u.pathname.endsWith('/search')){await x.beforeSearch?.();return Response.json({tracks:{items:x.items}})}
  if(u.pathname.includes('/tracks/'))return Response.json(x.items[0]);
  assert.fail('Unexpected '+url);
 };
 x.auto=new AutoQueue(x.s,{fetcher,channel:()=>x.account,delay:0});return x;
}
test('enable requires the intended channel and selected non-restricted device',async()=>{
 const x=fixture();x.account='someone';await assert.rejects(x.auto.enable(opts),/SkyraStyles/);
 x.account='skyrastyles';x.device='different';await assert.rejects(x.auto.enable(opts),/Device/);
 assert.equal(x.auto.route(viewer,'!ssr X'),null);assert.equal(x.writes.length,0);
});
test('new live title goes directly to the selected device with no approval',async()=>{
 const x=fixture();command(x.s,mod,'!ssr Old',[]);x.s.cfg.suite={review:false};
 const enabled=await x.auto.enable(opts);assert.equal(enabled.active,true);
 assert.doesNotMatch(JSON.stringify(enabled),/fake-/);
 x.items=[song(two,'Plum remix'),song(one)];
 assert.match(await x.auto.route(viewer,'!ssr Fiction - Plum'),/has been added to the queue\./);
 assert.equal(x.writes[0].searchParams.get('device_id'),'device-id');
 assert.equal(x.writes[0].searchParams.get('uri'),'spotify:track:'+one);
 assert.equal(x.s.pending.length,1);assert.equal(x.s.pending[0].raw,'Old');assert.equal(x.s.ready.length,0);
 assert.equal(x.s.usage.u1234.count,1);
 assert.doesNotMatch(JSON.stringify(x.s),/fake-|Headphones/);
});
test('track links bypass search, and status/off/on remain local commands',async()=>{
 const x=fixture();await x.auto.enable(opts);
 for(const text of ['!ssr status','!ssr off','!ssr on','!sr test'])assert.equal(x.auto.route(mod,text),null);
 assert.equal(command(x.s,mod,'!ssr off',[]),'Control unavailable.');assert.ok(x.s.cfg.open);command(x.s,host,'!ssr off',[]);assert.match(await x.auto.route(viewer,'!ssr test'),/closed/);
 assert.equal(command(x.s,mod,'!ssr on',[]),'Control unavailable.');assert.ok(!x.s.cfg.open);command(x.s,host,'!ssr on',[]);
 await x.auto.route(viewer,'!ssr https://open.spotify.com/track/'+one+'?si=x');
 assert.ok(x.calls.includes('/v1/tracks/'+one));assert.ok(!x.calls.includes('/v1/search'));
 assert.equal(x.writes.length,1);
});
test('explicit, long, missing, blocked and unavailable matches do not consume limits',async()=>{
 const x=fixture();await x.auto.enable(opts);
 for(const props of [{explicit:true},{duration_ms:500000},{is_playable:false},{explicit:undefined}]){
  x.items=[{...song(one),...props}];assert.doesNotMatch(await x.auto.route(viewer,'!ssr Test'),/has been added to the queue\./);
 }
 x.s.cfg.block='fiction';x.items=[song(one)];
 assert.match(await x.auto.route(viewer,'!ssr spotify:track:'+one),/Blocked/);
 x.items=[];assert.match(await x.auto.route(viewer,'!ssr none'),/No playable/);
 assert.equal(x.writes.length,0);assert.deepEqual(x.s.usage,{});
});
test('duplicate IDs, current playback, waiting caps, release on play, cooldowns and session limits',async()=>{
 const x=fixture();await x.auto.enable(opts);
 x.queue=[song(one)];assert.match(await x.auto.route(viewer,'!ssr X'),/Already/);
 x.queue=[];x.current=song(one);assert.match(await x.auto.route(viewer,'!ssr X'),/Already/);
 x.s.cfg.rules.viewer.total=2;
 x.current=null;await x.auto.route(viewer,'!ssr X');
 x.items=[song(two)];assert.match(await x.auto.route(viewer,'!ssr Y'),/queue limit/);
 x.current=song(one);assert.match(await x.auto.route(viewer,'!ssr Y'),/Try again/);
 x.s.cfg.rules.viewer.seconds=0;assert.match(await x.auto.route(viewer,'!ssr Y'),/has been added to the queue\./);
 x.current=song(two);assert.match(await x.auto.route(viewer,'!ssr Z'),/session limit/);
 assert.equal(x.writes.length,2);
});
test('simultaneous aliases resolve to only one write',async()=>{
 const x=fixture();await x.auto.enable(opts);
 const answers=await Promise.all(['Plum','Fiction Plum','spotify:track:'+one].map(q=>x.auto.route(mod,'!ssr '+q)));
 assert.equal(answers.filter(a=>a.includes('has been added to the queue.')).length,1);assert.equal(x.writes.length,1);
});
test('in-flight moderation, device change and shutdown prevent writes',async()=>{
 const x=fixture();await x.auto.enable(opts);
 x.device='other';assert.match(await x.auto.route(mod,'!ssr A'),/Device/);
 x.device='device-id';x.beforeSearch=()=>x.auto.cancel();
 assert.match(await x.auto.route(mod,'!ssr B'),/cancelled/);
 x.beforeSearch=()=>x.auto.stop();assert.match(await x.auto.route(mod,'!ssr C'),/cancelled/);
 assert.equal(x.writes.length,0);
});
test('uncertain write never retries and a 429 blocks additional writes',async()=>{
 const x=fixture();await x.auto.enable(opts);x.fail=true;
 assert.match(await x.auto.route(viewer,'!ssr Test'),/unknown/);assert.equal(x.writes.length,1);
 x.fail=false;x.reject=429;
 assert.match(await x.auto.route(viewer,'!ssr Two'),/rate limited/);
 assert.match(await x.auto.route(viewer,'!ssr Three'),/rate limited/);
 assert.equal(x.writes.length,2);assert.deepEqual(x.s.usage,{});
});
test('refreshes credentials in memory',async()=>{
 const x=fixture();await x.auto.enable({...opts,auth:{...opts.auth,expiry:0}});
 assert.equal(x.auto.session.auth.access,'new');
 assert.match(await x.auto.route(mod,'!ssr Tune'),/has been added to the queue\./);
});

import {action,parsePick} from '../engine.mjs';
const host={uid:'9',role:'host',user:'skyrastyles'};
const setFilters=(x,explicitAccess,unratedAccess)=>action(x.s,{type:'ratings',explicitAccess,unratedAccess},[]);
const full='https://open.spotify.com/track/'+one;
test('title and share link have the same rating outcome and an owner change takes effect mid-session',async()=>{
 const x=fixture();await x.auto.enable(opts);x.items[0].explicit=true;
 for(const query of ['Fiction Plum',full+'?si=9a0']){
  assert.match(await x.auto.route(host,'!ssr '+query),/Explicit track blocked/);
 }
 setFilters(x,'host','none');
 for(const who of [mod,viewer])assert.match(await x.auto.route(who,'!ssr '+full),/Explicit track blocked/);
 assert.equal(x.writes.length,0);assert.deepEqual(x.s.usage,{});
 assert.match(await x.auto.route(host,'!ssr '+full),/has been added/);
 assert.equal(x.writes.length,1);x.auto.stop();
});
test('access by role is independent for explicit, missing and false flags, checks do not enqueue',async()=>{
 const x=fixture();await x.auto.enable(opts);
 const choices={none:[],host:['host'],mods:['host','mod'],all:['host','mod','sub','vip','viewer']};
 for(const [key,list] of Object.entries(choices)){
  for(const explicit of [true,undefined,false]){
   x.items[0].explicit=explicit;setFilters(x,explicit===true?key:'none',explicit===undefined?key:'none');
   for(const role of choices.all){
    const result=await x.auto.inspect('!ssr Fiction Plum',role);
    assert.match(result,/Fiction - Plum/);
    assert.match(result,explicit===true?/• Explicit •/:explicit===false?/• Not marked explicit •/:/• Unrated •/);
    assert.equal(result.includes('Passes track filters'),explicit===false||list.includes(role),result);
   }
  }
 }
 assert.equal(x.writes.length,0);assert.deepEqual(x.s.usage,{});assert.equal(x.auto.waiting.length,0);
 assert.throws(()=>setFilters(x,'all','unknown'),/Invalid/);assert.equal(x.s.cfg.explicitAccess,'none');x.auto.stop();
});
test('missing flag denial is distinct, mod exception does not allow explicit',async()=>{
 const x=fixture();await x.auto.enable(opts);setFilters(x,'none','mods');
 delete x.items[0].explicit;
 assert.match(await x.auto.route(viewer,'!ssr Fiction Plum'),/Unrated track blocked/);
 x.items[0].explicit=true;assert.match(await x.auto.route(mod,'!ssr Fiction Plum'),/Explicit track blocked/);
 delete x.items[0].explicit;
 assert.match(await x.auto.route(mod,'!ssr Fiction Plum'),/has been added/);
 assert.equal(x.writes.length,1);assert.equal(x.s.usage.u4321.count,1);x.auto.stop();
});
test('share parameters, locale paths, embed, Unicode spaces, URI and punctuation converge on one track',()=>{
 for(const input of [full+'/?si=123',full+'#x','<'+full+'>',full+'.','spotify:track:'+one,'open.spotify.com/track/'+one,'https://open.spotify.com/intl-de/embed/track/'+one,'\u200b'+full+'\u200b']){
  assert.deepEqual(parsePick(input),{link:true,raw:full,key:'id:'+one});
 }
 for(const kind of ['album','playlist','episode','artist','show'])assert.throws(()=>parsePick(full.replace('track',kind)),/Albums/);
 assert.throws(()=>parsePick('https://example.org/'+one),/full Spotify/);
});
test('short redirects never send credentials or fetch an unapproved target',async()=>{
 const x=fixture();await x.auto.enable(opts);const old=x.auto.fetch;let dest='https://unknown.example/test',seen=[];
 x.auto.fetch=async (url,init)=>{
   if(url.startsWith('https://api.spotify.com/'))return old(url,init);
   seen.push([url,init.method,init.redirect,init.headers,init.credentials]);return new Response(null,{status:302,headers:{location:dest}});
 };
 const short='https://spotify.link/AbcD';
 assert.match(await x.auto.route(host,'!ssr '+short),/Could not expand/);
 assert.deepEqual(seen,[[short,'HEAD','manual',undefined,'omit']]);
 dest=full+'?si=sample';assert.match(await x.auto.route(host,'!ssr '+short),/has been added/);
 assert.equal(seen.length,2);assert.equal(x.writes.length,1);assert.equal(x.writes[0].searchParams.get('uri'),'spotify:track:'+one);x.auto.stop();
});
test('keyword ranking and separator cleanup pick the matching artist/title',async()=>{
 const x=fixture();await x.auto.enable(opts);const old=x.auto.fetch,queries=[];
 x.auto.fetch=async (url,init)=>{
  if(!url.includes('/search?'))return old(url,init);
  const q=new URL(url).searchParams.get('q');queries.push(q);
  return Response.json({tracks:{items:q.includes('—')?[]:[song(two,'Another'),song(one,'Plum Blue')]}});
 };
 assert.match(await x.auto.inspect('!SSR Blue — Fiction Plum','host'),/Fiction - Plum Blue/);
 assert.deepEqual(queries,['Blue Fiction Plum']);x.auto.stop();
});
test('links check IDs, track names and artists without applying partial keyword blocks to the URL',async()=>{
 const x=fixture();await x.auto.enable(opts);
 for(const block of ['fiction','plum',one,'spotify:track:'+one,full]){
   x.s.cfg.block=block;
   assert.match(await x.auto.route(host,'!ssr '+full+'?si=33'),/Blocked/);
   assert.match(await x.auto.inspect(full,'host'),/Blocked/);
 }
 assert.equal(x.writes.length,0);
 x.s.cfg.block='open, spotify, aaa';
 assert.match(await x.auto.route(host,'!ssr '+full),/has been added/);x.auto.stop();
});
test('auto-queue leaves help to chat, with no Spotify lookup or write',async t=>{
 const x=fixture();await x.auto.enable(opts);t.after(()=>x.auto.stop());
 const count=x.calls.length;x.s.cfg.features.linksOnly=true;
 assert.equal(x.auto.route(viewer,'!songcommands'),null);
 assert.match(command(x.s,viewer,'!songcommands',[],undefined,true),/^!ssr Spotify track link/);
 assert.equal(x.calls.length,count);assert.equal(x.writes.length,0);
});
test('optional alternate-version check covers active, queued and tracked versions, allowing another artist',async t=>{
 const x=fixture();await x.auto.enable(opts);t.after(()=>x.auto.stop());
 x.s.cfg.matchVersions=true;x.s.cfg.repeat=0;
 x.current=song(two,'Plum (Live)');assert.match(await x.auto.route(mod,'!ssr '+full),/Another version/);
 x.current=null;
 for(const title of ['Plum - 2019 Remaster','Plum [Clean]','Plum (Club Remix)']){
  x.queue=[song(two,title)];assert.match(await x.auto.route(mod,'!ssr '+full),/Another version/);
 }
 x.queue=[{...song(two),artists:[{name:'New Artist'}]}];
 assert.match(await x.auto.route(mod,'!ssr '+full),/has been added/);
 x.queue=[];x.items=[song(two,'Plum (Acoustic)')];
 assert.match(await x.auto.route(mod,'!ssr spotify:track:'+two),/Another version/);
 assert.equal(x.writes.length,1);
});
test('matching recording codes cover renamed tracks and honor repeat expiry',async t=>{
 const x=fixture();await x.auto.enable(opts);t.after(()=>x.auto.stop());
 const external_ids={isrc:'USAAA0000001'};
 x.s.cfg.matchVersions=true;x.items=[{...song(one),external_ids}];
 assert.match(await x.auto.route(mod,'!ssr '+full),/has been added/);
 x.auto.waiting=[];x.items=[{...song(two,'Different name'),external_ids}];
 assert.match(await x.auto.route(mod,'!ssr spotify:track:'+two),/version.*recently/);
 x.s.cfg.repeat=0;
 assert.match(await x.auto.route(mod,'!ssr spotify:track:'+two),/has been added/);
});
test('artist delay starts only on acceptance, spans users and expires',async t=>{
 const x=fixture();await x.auto.enable(opts);t.after(()=>x.auto.stop());
 assert.equal(x.s.cfg.matchVersions,false);assert.equal(x.s.cfg.artistMinutes,0);
 x.s.cfg.artistMinutes=5;x.items[0].explicit=true;
 assert.match(await x.auto.route(viewer,'!ssr '+full),/blocked/i);
 x.items[0].explicit=false;
 assert.match(await x.auto.route(viewer,'!ssr '+full),/has been added/);
 x.items=[song(two,'Apple')];
 assert.match(await x.auto.route(mod,'!ssr spotify:track:'+two),/Artist cooldown/);
 assert.equal(x.s.usage.u4321,undefined);
 x.s.recent['artist:fiction']-=301000;
 assert.match(await x.auto.route(mod,'!ssr spotify:track:'+two),/has been added/);
 assert.equal(x.writes.length,2);
});
test('mobile dashes, reversed order and embedded hyphens select the intended recording',async t=>{
 const x=fixture();t.after(()=>x.auto.stop());await x.auto.enable(opts);
 const hit={...song(one,'Northern Lights'),artists:[{name:'Luma'}]};
 x.items=[{...hit,id:two,name:'Northern Lights Remix'},hit];
 for(const d of [' - ','  –  ','—','−','--','-', '‑',' -','– ']){
  for(const input of ['Luma'+d+'Northern Lights','Northern Lights'+d+'Luma']){
   assert.match(await x.auto.inspect(input,'host'),/Luma - Northern Lights •/);
  }
 }
 assert.equal(x.writes.length,0);
 const old=x.auto.fetch,queries=[];
 x.auto.fetch=async(url,o)=>{
  if(!url.includes('/search?'))return old(url,o);
  const q=new URL(url).searchParams.get('q');queries.push(q);
  const correct={...hit,artists:[{name:'Lu-Ma'}]};
  return Response.json({tracks:{items:q.includes('-')?[song(two,'Unrelated')]:[correct]}});
 };
 assert.match(await x.auto.route(viewer,'!ssr Lu-Ma — Northern Lights'),/Lu-Ma - Northern Lights/);
 assert.deepEqual(queries,['Lu-Ma Northern Lights','lu ma northern lights']);
 assert.equal(x.writes.length,1);assert.equal(x.writes[0].searchParams.get('uri'),'spotify:track:'+one);
});
test('dash separated requests never enqueue unrelated search results or charge the viewer',async t=>{
 const x=fixture();t.after(()=>x.auto.stop());await x.auto.enable(opts);
 assert.match(await x.auto.route(viewer,'!ssr Luma - Northern Lights'),/No close match/);
 assert.equal(x.writes.length,0);assert.deepEqual(x.s.usage,{});
});
