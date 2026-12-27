import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {Editor} from '../editor.mjs';
import {twitchLink,sourceLinks,scope} from '../twitch-source.mjs';
import {scanWindows,batchWindows,direct,profile} from '../director.mjs';
import {audioChanges,run} from '../media.mjs';

const url='https://www.twitch.tv/videos/9876';
const clip=id=>'https://clips.twitch.tv/'+id;
const now=new Date(Date.now()-86400000).toISOString();
const vod={id:'9876',stream_id:'123',user_id:'44',user_login:'skyrastyles',viewable:'public',type:'archive',duration:'3h',created_at:now,title:'A long broadcast'};
const moment=id=>({id,broadcaster_name:'SkyraStyles',broadcaster_id:'44',title:'Jump',video_id:'9876',vod_offset:200,created_at:now,duration:25,view_count:36});
const ok=data=>Response.json({data});
function folder(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'twitch-batch-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 return root;
}
function fixture(t,{reply,access=true}={}){
 const root=folder(t),bot={uid:'44',owner:'skyrastyles',auth:{access_token:'private-example'},scopes:scope,view:{status:'Connected',login:'skyrastyles'},run:4};
 const calls=[],renders=[],downloads=[];
 const options={fetcher:async(raw,opts)=>{
  const u=new URL(raw),route=u.pathname.split('/').at(-1),id=u.searchParams.get('id');
  calls.push(route);assert.equal(u.origin,'https://api.twitch.tv');assert.equal(opts.method,undefined);
  assert.equal(opts.redirect,'error');assert.doesNotMatch(raw,/secret/);
  return reply?.(route,id,bot)??ok(route==='streams'?[]:route==='videos'?[vod]:[moment(id||'Game_Point')]);
 },tools:async()=>({ffmpeg:true,ffprobe:true,ytdlp:true,model:true}),free:()=>2**39,
 clip:async(b,r,f)=>{downloads.push(r.id);fs.writeFileSync(f,'fixture')},
 vod:async(b,r,d)=>{downloads.push(r.id);fs.writeFileSync(path.join(d,'media.mp4'),'fixture')},
 verify:async(f,duration)=>duration,
 render:async input=>{renders.push(input);return {id:'1'.repeat(24),count:input.options.shortLimit}}};
 const app=new Editor(bot,root,options);app.db.prefs.access=access;
 return {app,bot,root,options,calls,renders,downloads,post:links=>app.handle({op:'links',links})};
}
test('Supported copy/share links reduce to IDs and timestamps only',()=>{
 assert.deepEqual(twitchLink(url+'?t=1h2m9s&utm=secret'),{kind:'vod',id:'9876',offset:3729});
 for(const x of [clip('ABC-d_E'), 'https://m.twitch.tv/SkyraStyles/clip/ABC-d_E/?tt_content=secret','https://twitch.tv/skyrastyles/clip/ABC-d_E'])
  assert.deepEqual(twitchLink(x),{kind:'clip',id:'ABC-d_E'});
 assert.equal(sourceLinks(clip('Test')+'\n'+clip('Test')+'?a=secret').length,1);
});
test('Reject unsupported URLs, mixed inputs and ambiguous links before network activity',async t=>{
 const {post,calls}=fixture(t);
 for(const raw of ['',false,'http://clips.twitch.tv/x','https://clips.twitch.tv.edge.local/x',clip('x/../y'),clip('x%2Fy'),
  'https://anything@www.twitch.tv/videos/9876',url+'?t=-3','https://www.twitch.tv/xanomalee/clip/ABC',
  url+' '+clip('ABC'),Array.from({length:11},(_,i)=>clip('C'+i)).join('\n'),url+'?t=1.5m']){
  await assert.rejects(post(raw));
 }
 assert.deepEqual(calls,[]);
});
test('Owner, availability, completed archive, account and clip grants are mandatory',async t=>{
 for(const patch of [{id:'1212'},{user_login:'other'},{user_id:'22'},{type:'highlight'},{viewable:'private'}]){
  const {app,post}=fixture(t,{reply:r=>r==='videos'?ok([{...vod,...patch}]):undefined});
  await assert.rejects(post(url));assert.equal(app.db.jobs.length,0);
 }
 const live=fixture(t,{reply:r=>r==='streams'?ok([{user_id:'44',id:'123'}]):undefined});
 await assert.rejects(live.post(url),/finished/);
 const off=fixture(t,{access:false});
 await assert.rejects(off.post(clip('A')),/Allow clip downloads/);
 off.bot.view.login='xanomalee';await assert.rejects(off.post(url),/SkyraStyles/);assert.equal(off.calls.length,0);
 const changed=fixture(t,{reply:(r,id,bot)=>{if(r==='clips')bot.run++}});
 await assert.rejects(changed.post(url),/changed/);assert.equal(changed.app.db.jobs.length,0);
});
test('A foreign clip aborts the whole list, overlap and repeated clicks do not duplicate work',async t=>{
 const x=fixture(t,{reply:(r,id)=>id==='Wrong'?ok([{...moment(id),broadcaster_id:'88'}]):undefined});
 await assert.rejects(x.post([clip('One'),clip('Wrong')].join(' ')),/does not belong/);
 assert.equal(x.app.db.jobs.length,0);
 const result=await x.post([clip('One'),clip('One'),clip('Two')].join(' '));
 assert.deepEqual(result.receipt,{added:1,overlap:1,existing:0});
 assert.equal((await x.post(clip('One'))).receipt.existing,1);
 await x.app.tick();assert.equal(x.renders[0].options.shortLimit,1);assert.equal(x.renders[0].options.story,'off');
});
test('A batch of ten distinct clips stays separate and each produces at most one Short',async t=>{
 const x=fixture(t,{reply:(r,id)=>ok([{...moment(id),vod_offset:Number(id)*45}])});
 const links=Array.from({length:10},(_,i)=>clip(String(i+1))).join('\n');
 const submitted=x.post(links);
 await assert.rejects(x.post(links),/Already checking/);
 assert.equal((await submitted).receipt.added,10);
 for(let i=0;i<10;i++)await x.app.tick();
 assert.equal(x.renders.length,10);assert.ok(x.renders.every(r=>r.options.shortLimit===1));
});
test('Timestamp and Twitch clips guide the quick pass. Separate full scan reuses media and settings',async t=>{
 const {app,post,downloads,renders,bot,root,options}=fixture(t,{access:false});
 const prefs={...app.db.prefs};
 await assert.rejects(post(url+'?t=4h'),/past the end/);
 const result=await post(url+'?t=90s&ref=secret');
 assert.equal(result.receipt.added,1);assert.ok(result.jobs[0].quick);
 assert.doesNotMatch(fs.readFileSync(app.store,'utf8'),/secret|private-example|https:/);
 await app.tick();assert.equal(renders[0].options.story,'off');
 assert.equal(renders[0].options.shortLimit,10);assert.equal(renders[0].focus.length,2);
 assert.equal(renders[0].focus[0].start,68);assert.deepEqual(app.db.prefs,prefs);
 const restored=new Editor(bot,root,options);assert.equal(restored.db.jobs[0].quick,true);
 restored.rows=[{...restored.db.jobs[0],key:'vod:9876',quick:false}];
 await restored.handle({op:'queue',keys:['vod:9876']});await restored.tick();
 assert.deepEqual(downloads,['9876']);assert.equal(renders[1].options.story,prefs.story);
 assert.equal(renders[1].options.shortLimit,prefs.shortLimit);
});
test('Quick scans reserve coverage across a long broadcast and respect skipped gaps',()=>{
 const marks=[{start:952,end:987,title:'Shared timestamp'}];
 const all=scanWindows({},[[0,6000],[9000,14500]],marks);
 const q=batchWindows(all,marks,[{at:12103,shift:18}]);
 assert.ok(all.length>350);assert.equal(q.length,32);
 assert.ok(q.some(w=>w.lo<=969&&w.hi>=969));
 assert.ok(q.some(w=>w.lo<=12103&&w.hi>=12103));
 assert.equal(q[0].lo,0);assert.equal(q.at(-1).hi,14500);
 assert.ok(q.every(w=>w.hi<=6000||w.lo>=9000));
});
test('A quick scan can deliver ten distinct verified scenes and refuses filler',async()=>{
 const p={...profile('skyrastyles'),quick:true,shortLimit:10,story:'off'};
 async function simulate(valid){
  let i=0;
  const ask=async(p,prompt)=>{
   const check=prompt.match(/Recheck this single candidate (\{.*?\})\. 6 columns/);
   if(check)return {scenes:[JSON.parse(check[1])]};
   const a=Number(prompt.match(/First image is at ([\d.]+) seconds/)[1]);i++;
   if(i>valid)return {scenes:[]};
   return {scenes:[{start:a+2,payoff:a+10,end:a+14,short:true,story:false,score:9,premise:'Landing',change:'A different outcome '+i,reaction:'Pause',hook:'A landing '+i,event:'event '+i,focus:'game'}]};
  };
  return direct({p,duration:7200,cues:[],sheet:()=>Buffer.from('test'),ask});
 }
 const full=await simulate(25);
 assert.equal(full.windows,32);assert.equal(full.shorts.length,10);assert.equal(full.story,null);
 assert.equal((await simulate(2)).shorts.length,2);
 assert.equal((await simulate(0)).shorts.length,0);
});
test('Audio hint detector locates a brief change in synthetic noise',t=>{
 const out=path.join(folder(t),'signal.wav');
 run('ffmpeg',['-v','error','-f','lavfi','-i','anoisesrc=d=35:r=8000:a=0.5:seed=11','-af',"volume=if(between(t\\,18\\,22)\\,1\\,0.12):eval=frame",out]);
 assert.ok(audioChanges(out).some(c=>c.at>=17&&c.at<=21));
});
