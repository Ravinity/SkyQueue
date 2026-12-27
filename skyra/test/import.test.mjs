import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {parseItem,day,focusRanges,helix,catalogue,mediaURL,downloadClip,downloadVod,scope} from '../twitch-source.mjs';
import {Editor} from '../editor.mjs';
const now=Date.now()-90000;
const at=n=>new Date(now-n).toISOString();
const bot=()=>({owner:'skyrastyles',view:{status:'Connected',login:'skyrastyles'},scopes:'chat:read '+scope,auth:{access_token:'sample-private-token'},client:'client',uid:'88',run:5});
const vod={id:'6790',stream_id:'128',user_login:'skyrastyles',user_id:'88',title:'Practice',created_at:at(2*day),type:'archive',viewable:'public',duration:'1h2m3s'};
const clip={id:'Test_ME-e',broadcaster_name:'SkyraStyles',broadcaster_id:'88',title:'Jump',created_at:at(day/2),duration:21,video_id:'6790',vod_offset:100,view_count:9};
const items=[parseItem('clip',clip,'88'),parseItem('vod',vod,'88')];
const ok=(data=[],pagination={})=>Response.json({data,pagination});
const tmp=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'skyra-sync-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d};
test('Skyra only, with no live, missing, private or foreign archives',()=>{
 assert.equal(items[1].duration,3723);
 for(const patch of [{type:'highlight'},{user_id:'77'},{user_login:'other'},{viewable:'private'},{duration:'bad'},{id:'..'}])assert.equal(parseItem('vod',{...vod,...patch},'88'),undefined);
 assert.equal(parseItem('vod',vod,'88','128'),undefined);
 for(const patch of [{broadcaster_id:'1'},{id:'evil/x'},{duration:0}])assert.equal(parseItem('clip',{...clip,...patch},'88'),undefined);
 assert.throws(()=>helix({...bot(),owner:'other'}));
});
test('Private read-only discovery uses rolling week windows, cursors and stable IDs',async()=>{
 const calls=[];
 const result=await catalogue(bot(),30,now,async(u,opts)=>{
  const url=new URL(u),q=url.searchParams;
  assert.equal(url.origin,'https://api.twitch.tv');assert.equal(opts.method,undefined);
  assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer sample-private-token');
  calls.push(url);
  if(url.pathname.endsWith('streams'))return ok([{user_id:'88',id:'55'}]);
  if(url.pathname.endsWith('videos')){
   assert.equal(q.get('type'),'archive');assert.equal(q.get('user_id'),'88');
   return q.has('after')?ok([vod]):ok([{...vod,stream_id:'55',id:'3'}],{cursor:'page2'});
  }
  assert.equal(q.get('broadcaster_id'),'88');
  assert.ok(Date.parse(q.get('ended_at'))-Date.parse(q.get('started_at'))<=7*day);
  return q.has('after')?ok([clip,{...clip,id:'foreign',broadcaster_id:'7'}]):ok([clip],{cursor:'next'});
 });
 assert.deepEqual(result.items,items);assert.equal(calls.length,13);
});
test('Missing offset does not become a phantom focus at the start',()=>{
 const [c,v]=items;
 assert.deepEqual(focusRanges(v,[c,{...c,offset:null},{...c,offset:4000},{...c,vod:'1'}],v.duration),[{start:94,end:126,type:'focus',title:'Jump'}]);
 assert.deepEqual(focusRanges(v,[{...c,offset:0}],12),[{start:0,end:12,type:'focus',title:'Jump'}]);
});
test('Credential changes and expired access interrupt catalogue reads',async()=>{
 const b=bot();
 await assert.rejects(helix(b,async()=>{b.run++;return ok()})('clips'),/changed/);
 await assert.rejects(helix(b,async()=>new Response('',{status:429}))('videos'),/rate limit/);
});
test('Allowlisted media endpoint receives no session or chat credentials',async t=>{
 const out=path.join(tmp(t),'example.mp4');
 for(const v of ['file:///music','http://clips.twitch.tv/b','https://twitch.tv.invalid/','https://me@a.twitch.tv/test','https://127.0.0.1/'])assert.throws(()=>mediaURL(v));
 const link='https://production.assets.clips.twitchcdn.net/sample.mp4';
 let n=0;
 await downloadClip(bot(),items[0],out,new AbortController().signal,async(u,o)=>{
  n++;
  if(n===1){const url=new URL(u);assert.equal(url.pathname,'/helix/clips/downloads');assert.equal(url.searchParams.get('editor_id'),'88');assert.equal(url.searchParams.get('clip_id'),clip.id);return ok([{clip_id:clip.id,landscape_download_url:link}])}
  assert.equal(u,link);assert.equal(o.headers,undefined);return new Response('sample');
 });
 assert.equal(n,2);assert.equal(fs.readFileSync(out,'utf8'),'sample');
 await assert.rejects(downloadClip({...bot(),scopes:'chat:read'},items[0],out,null),/Enable/);
});
test('Verified VODs use a canonical address with a second owner check, no credentials or shell',async t=>{
 const dir=tmp(t),signal=new AbortController().signal;
 let called=0;
 await downloadVod(bot(),items[1],dir,signal,async u=>ok(u.includes('streams')?[]:[vod]),async(exe,args,opts)=>{
  called++;assert.equal(exe,'yt-dlp');assert.equal(opts.cwd,dir);assert.ok(!opts.shell);
  assert.ok(args.includes('--ignore-config')&&args.includes('--abort-on-unavailable-fragments'));
  assert.doesNotMatch(args.join(' '),/token|cookie/);assert.equal(args.at(-1),'https://www.twitch.tv/videos/6790');
 });
 assert.equal(called,1);
 await assert.rejects(downloadVod(bot(),items[1],dir,signal,async u=>ok(u.includes('streams')?[{user_id:'88',id:'128'}]:[vod])),/live/);
});
function system(t,extra={}){
 const root=tmp(t),b=bot(),events=[];
 const opt={clock:()=>now,free:()=>2**38,scan:async()=>({items}),tools:async()=>({ffmpeg:true,ffprobe:true,ytdlp:true,model:true}),
  clip:async(_,row,f)=>{events.push(row.key);fs.writeFileSync(f,'test')},
  vod:async(_,row,d)=>{events.push(row.key);fs.writeFileSync(path.join(d,'media.mp4'),'test')},
  verify:async(f,d)=>d,render:async input=>{events.push(input);return {id:'a'.repeat(24),count:1}},...extra};
 const e=new Editor(b,root,opt);
 const call=(op,fields)=>e.handle({op,...fields});
 return {root,b,e,events,opt,call};
}
test('No background work without opt-in, duplicate imports collapse, retries reuse media',async t=>{
 const {root,b,e,events,opt,call}=system(t);
 assert.equal(e.permission,'');await e.tick();assert.deepEqual(e.rows,[]);
 await call('sync',{days:7});
 const keys=items.map(x=>x.key);
 await assert.rejects(call('queue',{keys}),/Enable/);
 await call('settings',{prefs:{...e.db.prefs,access:true}});
 assert.equal(e.permission,' '+scope);
 await assert.rejects(call('queue',{keys:['vod:123']}),/Refresh/);
 await call('queue',{keys:[...keys,...keys]});await call('queue',{keys});
 assert.equal(e.db.jobs.length,2);
 await call('pause',{value:true});await e.tick();assert.equal(events.length,0);
 await call('pause',{value:false});await Promise.all([e.tick(),e.tick()]);
 assert.equal(events.length,2);await e.tick();
 assert.equal(events[3].focus[0].start,94);assert.equal(e.db.jobs[0].state,'done');
 await call('retry',{key:keys[0]});await e.tick();
 assert.equal(events.length,5);assert.equal(events[4].options.kind,'clip');
 const reload=new Editor(b,root,opt);await reload.tick();assert.equal(events.length,5);
 assert.doesNotMatch(fs.readFileSync(e.store,'utf8')+JSON.stringify(e.view()),/sample-private-token|access_token/);
});
test('Automatic mode starts at opt-in and ignores seen items on subsequent polls',async t=>{
 let time=now;
 const {e,call,events}=system(t,{clock:()=>time,scan:async()=>({items:[...items,{...items[0],id:'new',key:'clip:new',at:now+1000}]})});
 await call('settings',{prefs:{...e.db.prefs,access:true,watchClips:true,watchVods:true}});
 time+=400000;await e.tick();time+=400000;await e.tick();
 assert.equal(events[0],'clip:new');assert.equal(events.length,2);assert.equal(e.db.jobs.length,1);
});
test('Low storage and partial downloads fail closed and can retry',async t=>{
 const {e,call,events}=system(t,{free:()=>64});
 await call('sync',{days:7});await call('queue',{keys:[items[1].key]});await e.tick();
 assert.equal(e.db.jobs[0].state,'failed');assert.equal(events.length,0);
 e.free=()=>2**38;e.verify=async()=>{throw Error('Truncated')};
 await call('retry',{key:items[1].key});await e.tick();
 assert.equal(e.db.jobs[0].state,'failed');assert.deepEqual(fs.readdirSync(e.sources),[]);
});
