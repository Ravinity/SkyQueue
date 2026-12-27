import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync,existsSync,readdirSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {profile,validScene,selectShorts,assemble,scanWindows,parseSrt,direct,askLocal} from '../director.mjs';
import {produce,processInbox,importPlan} from '../studio.mjs';
import {packet,advice} from '../council.mjs';
import {probe,render,run,captions,vertical} from '../media.mjs';
import {parseHighlights,verifyCuts} from '../highlights.mjs';
import {page} from '../review.mjs';
const plan=JSON.parse(readFileSync(new URL('../example-plan.json',import.meta.url)));
const [a,b]=plan.scenes;
const sky=profile('skyrastyles');
const temp=t=>{const q=mkdtempSync(path.join(os.tmpdir(),'creator-'));t.after(()=>rmSync(q,{recursive:true,force:true}));return q};
test('Skyra is the only accepted profile for jobs, plans and Council requests',()=>{
 assert.throws(()=>profile('../data'));assert.throws(()=>profile('other'));
 assert.throws(()=>importPlan({...plan,creator:'other'},sky,{duration:15}));assert.equal(sky.briefs.length,5);
 assert.throws(()=>packet({creator:'other',id:'a'.repeat(24),items:[]}));
});
test('Scan windows cover the tail, at most thirty samples, no gaps',()=>{
 for(const n of [3,47,59.8,60,60.01,132,17281]){
  const w=scanWindows(sky,[[0,n]],[]);assert.equal(w[0].lo,0);assert.equal(w.at(-1).hi,n);
  for(const [i,q] of w.entries()){
   assert.ok((q.hi-q.lo)/q.step<=30.001);
   if(i>0)assert.ok(q.lo<w[i-1].hi);
  }
 }
});
test('SRT preserves multi-line speech timing and removes markup',()=>{
 assert.deepEqual(parseSrt('1\r\n00:00:02,345 --> 00:00:05.500\r\n<b>Here</b>\r\nwe go'),[{start:2.345,end:5.5,text:'Here we go'}]);
});
const sel={schema:'creator.highlights.v1',creator:sky.creator,file:'Demo.mp4',modified:1234,bytes:24,duration:30,scope:'only',
 ranges:[{type:'focus',start:1,end:22,title:'Reveal'},{type:'focus',start:18,end:26},{type:'skip',start:11,end:16}]};
const parse=doc=>parseHighlights(doc,sky.creator,['Demo.mp4',24,1234.23],30);
test('Local highlights merge overlap and subtract skip ranges from both modes',()=>{
 assert.deepEqual(parse(sel).spans,[[1,11],[16,26]]);
 assert.deepEqual(parse({...sel,scope:'all'}).spans,[[0,11],[16,30]]);
 assert.throws(()=>verifyCuts({story:{cuts:[{start:10,end:17}]},shorts:[]},parse(sel).spans));
 assert.throws(()=>verifyCuts({shorts:[{start:0,end:5}]},parse(sel).spans));
});
test('Reject a wrong creator, file, duration, changed recording, invalid mode or entirely excluded highlight',()=>{
 for(const bad of [{file:'wrong.mp4'},{creator:'other'},{modified:0},{bytes:7},{duration:31},{scope:'other'},{schema:'creator.reference.v1'},{ranges:[]},{ranges:[{type:'skip',start:0,end:30}]},{ranges:[{type:'focus',start:0,end:100}]},{ranges:[{type:'focus',start:-1,end:10}]}])assert.throws(()=>parse({...sel,...bad}));
});
test('Skipped speech never reaches the planner and refined cuts stay inside allowed time',async()=>{
 const spans=[[5,11]],reads=[],queries=[];
 const r=await direct({p:sky,duration:20,cues:[{start:2,end:5.2,text:'PRIVATE'},{start:8,end:9,text:'hello'}],spans,
 sheet:(lo,hi)=>{reads.push([lo,hi])},ask:async(p,q)=>{queries.push(q);return {scenes:[b]}}});
 assert.equal(r.shorts.length,1);assert.deepEqual(reads,[[5,11],[5,11]]);
 for(const q of queries){assert.doesNotMatch(q,/PRIVATE/);assert.match(q,/hello/)}
});
test('A focus across two ordinary windows adds a dense look without removing the rest',()=>{
 const w=scanWindows(sky,[[0,100]],[{type:'focus',start:56,end:66}]);
 assert.ok(w.some(x=>x.lo===53&&x.hi===69&&x.step<.6));assert.ok(w.some(x=>x.lo===0));assert.ok(w.some(x=>x.hi===100));
});
test('Generic shout never becomes a standalone hook',()=>{
 assert.equal(validScene({...b,hook:'Oh my god!!',story:false},0,12),null);
 assert.equal(validScene({...b,hook:'OMG'},0,12).short,false);
});
test('No dangling, negative, invented or impossible timings',()=>{
 for(const patch of [{start:-1},{end:35},{payoff:2},{end:'9'},{score:NaN},{change:''}])assert.equal(validScene({...b,...patch},0,12),null);
});
test('Duplicate, overlapping and low-scoring moments suppressed',()=>{
 const second={...b,start:25,end:31,payoff:27};
 assert.deepEqual(selectShorts([b,{...b,score:10},second,{...second,hook:'Another',event:'different',score:6}],sky).map(v=>v.score),[10]);
});
test('Story rejects out-of-order, missing, overlong or overlapping scenes',()=>{
 for(const ids of [[1,0],[1,1],[0,23]])assert.throws(()=>assemble([a,b],{...plan.story,ids},sky));
 assert.equal(assemble([a,b],{...plan.story,goal:''},sky),null);
 assert.equal(assemble([a,{...b,start:3}],plan.story,sky),null);
 assert.equal(assemble([a,{...b,end:125}],plan.story,{...sky,storyMinutes:1}),null);
});
test('Vision request is confined to loopback and uses base64 plus structured output',async()=>{
 let called=0;
 const result=await askLocal(sky,'a',{type:'object'},Buffer.from('JPEG'),async(url,o)=>{
  called++;assert.equal(url,'http://127.0.0.1:11434/api/chat');assert.equal(o.redirect,'error');
  const req=JSON.parse(o.body);assert.equal(req.messages[1].images[0],'SlBFRw==');assert.equal(req.stream,false);assert.equal(req.format.type,'object');
  return Response.json({done:true,message:{content:'{"scenes":[]}'}})});
 assert.equal(called,1);assert.deepEqual(result,{scenes:[]});
});
test('Missing provider, bad data and truncation do not produce fabricated edits',async()=>{
 for(const body of [{done:false},{done:true,done_reason:'length'},{done:true,message:{content:'invalid'}}])await assert.rejects(askLocal(sky,'q',{},null,async()=>Response.json(body)));
});
test('An empty window produces no draft or forced quota',async()=>{
 const result=await direct({p:sky,duration:9,cues:[],marks:[],sheet:()=>null,ask:async()=>({scenes:[]})});
 assert.equal(result.shorts.length,0);assert.equal(result.story,null);
});
test('Recheck can veto an apparent short without rejecting a separate story',async()=>{
 const replies=[{scenes:[a,b]},{scenes:[]},plan.story];
 const result=await direct({p:sky,duration:12,cues:[],marks:[],sheet:()=>null,ask:async()=>replies.shift()});
 assert.equal(result.shorts.length,0);assert.equal(result.story.cuts.length,2);
});
test('Council export omits source paths, captions, usernames, marks and tokens',()=>{
 const req=packet({creator:sky.creator,id:'a'.repeat(24),items:[{kind:'short',cuts:[b],file:'SECRET'}],marks:'SECRET',token:'SECRET',user:'SECRET'});
 assert.doesNotMatch(JSON.stringify(req),/SECRET|parking/);
 const reply={schema:'creator.advice.v1',creator:sky.creator,job:req.job,agent:'Muninn',draft:1,flag:'inspect_order'};
 assert.equal(advice(req,reply).flag,'inspect_order');
 for(const bad of [{creator:'other'},{schema:'v2'},{agent:'__proto__'},{flag:'publish'},{job:'oops'},{draft:2},{shell:'execute'}])assert.throws(()=>advice(req,{...reply,...bad}));
});
test('Review escapes model markup and subtitles suppress ASS commands',()=>{
 const text='<img onerror=bad>{\\pos(1,2)}';
 const html=page({notes:[],items:[{kind:'short',file:'short-1.mp4',title:text,cuts:[b]}]});
 assert.doesNotMatch(html,/<img/);assert.doesNotMatch(captions({...b,hook:text},[],sky),/\\pos/);
});
test('Queue rejects cross-channel jobs, paths and unknown fields, accepts one task once',async t=>{
 const root=temp(t),queue=path.join(root,'.creator-queue',sky.creator);
 mkdirSync(queue,{recursive:true});writeFileSync(path.join(root,'in.mp4'),'sample');
 const j={schema:'creator.recording.v1',creator:sky.creator,file:'in.mp4'};
 for(const [i,v] of [{...j,creator:'other'},{...j,file:'../in.mp4'},{...j,config:'run'},j].entries())writeFileSync(path.join(queue,i+'.ready.json'),JSON.stringify(v));
 let n=0;const stub=async()=>++n;
 const results=await processInbox(sky.creator,root,root,stub);
 assert.equal(n,1);assert.equal(results.filter(x=>x.status==='failed').length,3);assert.deepEqual(await processInbox(sky.creator,root,root,stub),[]);
});
test('Real FFmpeg renders both formats using simulated model responses, repeats reuse drafts',async t=>{
 const root=temp(t),file=path.join(root,'audio and video.mp4');
 run('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=s=480x270:rate=25:duration=12','-f','lavfi','-i','anullsrc=channel_layout=stereo:sample_rate=48000','-shortest','-c:v','libx264','-threads','2','-c:a','aac',file]);
 const replies=[{scenes:[a,b]},{scenes:[b]},plan.story];
 let scans=0;const ask=async(p,q,s,bytes)=>{if(s.properties.frames)return {frames:Array(s.properties.frames.maxItems).fill({visible:false})};if(bytes){scans++;assert.equal(bytes[0],255);assert.equal(bytes[1],216)}return replies.shift()};
 const result=await produce(sky.creator,file,root,{ask,preview:true});
 assert.equal(scans,2);assert.equal(replies.length,0);
 assert.equal(await produce(sky.creator,file,root,{ask,preview:true}),result);
 for(const [f,w,h] of [['short-1.mp4',360,640],['story.mp4',640,360]]){
  const st=probe(path.join(result,f));assert.equal(st.width,w);assert.equal(st.height,h);assert.ok(st.audio)
 }
 assert.equal(existsSync(path.join(result,'council-request.json')),false);
 assert.equal(readdirSync(result).length,4);
});
test('Full resolution camera and game layouts also work on a silent recording',t=>{
 const root=temp(t),file=path.join(root,'silent.mp4');
 run('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=s=640x360:rate=24:duration=4','-c:v','libx264','-threads','2',file]);
 const shorts=['game','camera'].map(focus=>({...b,focus,start:0,payoff:2,end:3.5}));
 const out=render(file,root,{...sky,camera:[.7,.2,.25,.6]},{shorts},[],probe(file));
 for(const item of out){const st=probe(path.join(root,item.file));assert.equal(st.width,1080);assert.equal(st.height,1920);assert.equal(st.audio,false)}
});
test('A failed render can resume earlier model decisions without publishing partial results',async t=>{
 const root=temp(t),file=path.join(root,'recording.mp4');
 run('ffmpeg',['-v','error','-f','lavfi','-i','color=teal:s=320x180:r=15:d=12','-c:v','libx264',file]);
 let i=0;
 await assert.rejects(produce(sky.creator,file,root,{ask:async()=>{if(i++)throw Error('interrupted');return {scenes:[b]}}}),/interrupted/);
 assert.equal(readdirSync(path.join(root,sky.creator)).filter(n=>!n.startsWith('.')).length,0);
 let requests=0;
 const dir=await produce(sky.creator,file,root,{ask:async()=>{requests++;return {scenes:[]}}});
 assert.equal(requests,1);assert.equal(readdirSync(path.join(root,sky.creator)).length,1);
 assert.equal(JSON.parse(readFileSync(path.join(dir,'review.json'))).items.length,0);
 const marker=path.join(root,'markers.json');writeFileSync(marker,JSON.stringify({creator:sky.creator,highlights:[]}));
 await assert.rejects(produce(sky.creator,file,root,{session:marker,stream:'122',zero:'0'}),/local highlights/);
});
test('Skyra reaction enlargement starts after the reveal and can be disabled',()=>{
 const v={...b,focus:'camera'},p={...sky,reactionCut:true,camera:[0,0,.2,.25]};
 const comp=vertical(p,v,640);
 assert.match(comp,/gte\(t,3\.200\)\*lt\(t,4\.550\)/);assert.match(comp,/1080:720:force_original_aspect_ratio=decrease/);
 assert.doesNotMatch(vertical({...p,reactionCut:false},v,640),/970:505/);
 assert.doesNotMatch(vertical({...p,camera:null},v,640),/970:505/);
});
test('An invented story scene ID cannot discard a separately confirmed Short',async()=>{
 const replies=[{scenes:[a,b]},{scenes:[b]},{...plan.story,ids:[0,99]}];
 const r=await direct({p:sky,duration:12,cues:[],sheet:()=>null,ask:async()=>replies.shift()});
 assert.equal(r.shorts.length,1);assert.equal(r.story,null);
});
test('Repeated exclamations and reaction-only changes fail even with a very high score',()=>{
 for(const hook of ['OMG!','Oh. My. God. Again!','O M G','OH MY GOSH 😭','!!!']){
  assert.equal(validScene({...b,score:10,story:false,hook},0,12),null);
 }
 for(const change of ['Skyra screams','She reacts','Streamer yells loudly','Oh my god']){
  assert.equal(validScene({...b,story:false,change},0,12),null);
 }
 assert.ok(validScene({...b,change:'A truck rolls through the garage door'},0,12).short);
});
test('Long video mode chooses one appropriate brief at a time',async()=>{
 for(const story of ['ranking','discovery','series','off']){
  let prompt='';
  await direct({p:{...sky,story},duration:12,cues:[],sheet:()=>null,ask:async(p,q)=>{prompt=q;return{scenes:[]}}});
  assert.equal(prompt.includes('Ranking commentary'),story==='ranking');
  assert.equal(prompt.includes('Full reaction'),story==='discovery');
  assert.equal(prompt.includes('Series episode'),story==='series');
 }
});
