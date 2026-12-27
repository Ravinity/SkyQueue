import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {profile,direct,assemble,validRanking} from '../director.mjs';
import {track,readCamera,obsRuns,validBox,selectPositions} from '../tracking.mjs';
import {render,probe,run,captions,cameraSheet,vertical} from '../media.mjs';
const sky=profile('skyrastyles');
const base=JSON.parse(fs.readFileSync(new URL('../example-plan.json',import.meta.url)));
const v={...base.scenes[1],start:0,end:6,payoff:2,focus:'camera'};
const left=[0,0,.25,.25],right=[.75,0,.25,.25];
const a={visible:true,confidence:95,left:0,top:0,right:250,bottom:250};
const b={...a,left:750,right:1000};
const tmp=t=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'skyra-check-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir};
test('A first reaction at 15.7 does not hide the later visible consequence at 29',async()=>{
 const lead={...v,start:12,payoff:15.7,end:19,story:false},full={...lead,start:0,end:31.68};
 const replies=[{scenes:[lead]},{scenes:[full]}],windows=[];
 const r=await direct({p:sky,duration:31.68,cues:[],sheet:(lo,hi)=>windows.push([lo,hi]),ask:async()=>replies.shift()});
 assert.deepEqual(windows[1],[0,31.68]);assert.equal(r.shorts[0].end,31.68);
});
test('An intro and recap cannot stand in for a decision or separate an explanation from its choice',()=>{
 const row=(role,subject='')=>({role,subject});
 const good=[row('intro'),row('reason','Person A'),row('choice','person a'),row('complete','Person B'),row('recap'),row('outro')];
 assert.ok(validRanking(good));
 for(const cuts of [[good[0],good.at(-2)],[good[1],row('choice','B')],[good[0],good[2]],[good[3],good[1]],[good[3],good[5]],[good[1],good[4],good[2]]])assert.equal(validRanking(cuts),false);
 assert.equal(assemble(base.scenes,base.story,{...sky,story:'ranking'}),null);
});
test('Ranking scan keeps same-subject reason and correction in order',async()=>{
 const rows=base.scenes.map((s,i)=>({...s,role:i?'choice':'reason',subject:'item',short:false}));
 const replies=[{scenes:rows},base.story];
 const r=await direct({p:{...sky,story:'ranking'},duration:12,cues:[],sheet:()=>null,ask:async(p,q,s)=>{
   if(s.properties.scenes)assert.ok(s.properties.scenes.items.properties.role);
   else assert.match(q,/reason.*choice/s);
   return replies.shift()
 }});
 assert.deepEqual(r.story.cuts.map(x=>x.role),['reason','choice']);
});
test('Full, fixed and missing-camera settings require no model call',async()=>{
 for(const [mode,n] of [['full',0],['fixed',1]]){
  const r=await track(v,{...sky,cameraMode:mode,camera:left},null,16/9,null,null);assert.equal(r.runs.length,n);
 }
 assert.equal((await track(v,sky,null,1,null,null)).runs.length,0);
});
test('OBS follows a move, stops on hide, and overrides local predictions',async()=>{
 const points=[{at:0,box:left},{at:2,box:right},{at:4,box:null}];
 const r=await track(v,sky,points,16/9,null,null);
 assert.equal(r.method,'obs');assert.equal(r.runs.length,2);assert.deepEqual(r.runs[1].box,right);
 assert.ok(r.runs[0].end<2&&r.runs[1].start===2&&r.runs[1].end<4);
 assert.deepEqual(obsRuns(points,{start:4,end:6}),[]);
});
test('Stale or malformed metadata cannot steer the new crop',t=>{
 const file=path.join(tmp(t),'sample.mkv'),side=file+'.skyra-camera.json';
 const doc={schema:'skyra.camera.v1',creator:sky.creator,file:'sample.mkv',bytes:1,modified:250,elapsed:6,points:[{at:0,box:left}]};
 const read=patch=>{fs.writeFileSync(side,JSON.stringify({...doc,...patch}));return readCamera([file,1,250],6)};
 assert.deepEqual(read({}),doc.points);
 for(const patch of [{bytes:0},{creator:'other'},{elapsed:9},{modified:3000},{points:[{at:2,box:right},{at:1,box:null}]},{points:[{at:0,box:[.99,0,.25,.25]}]}])assert.equal(read(patch),null);
 assert.equal(validBox([0,0,1,1]),false);
});
test('Two agreeing local detections are needed on each side of a move',async()=>{
 const frames=[a,a,b,b,{...a,confidence:55},a];
 const result=await track(v,sky,null,16/9,()=>null,async(_,q,s)=>({frames:frames.splice(0,s.properties.frames.maxItems)}));
 assert.deepEqual(result.runs,[{start:0,end:1,box:left},{start:2,end:3,box:right}]);
 const fail=await track(v,sky,null,16/9,()=>null,async()=>{throw Error('offline')});
 assert.equal(fail.runs.length,0);assert.ok(fail.warning);
});
test('Timestamps, title-only default, no overlay and timed speech stay distinct',()=>{
 const cues=[{start:1,end:2,text:'Keep this'},{start:5.8,end:8,text:'Partial'}];
 assert.doesNotMatch(captions(v,cues,sky),/Keep this/);
 const c=captions(v,cues,{...sky,textMode:'dialogue'});
 assert.match(c,/Keep this/);assert.doesNotMatch(c,/Partial/);
 assert.doesNotMatch(captions(v,cues,{...sky,textMode:'none'}),/Dialogue:/);
});
test('Rendered pixels show two different camera positions and full-frame fallback after hiding',t=>{
 const dir=tmp(t),src=path.join(dir,'move.mp4');
 const vf="drawbox=x=0:y=0:w=160:h=90:color=red:t=fill:enable='lt(t,2)',drawbox=x=480:y=0:w=160:h=90:color=blue:t=fill:enable='between(t,2,4)'";
 run('ffmpeg',['-v','error','-f','lavfi','-i','color=black:s=640x360:r=15:d=6','-vf',vf,'-c:v','libx264',src]);
 assert.ok(cameraSheet(src,0,4).length>100);
 const runs=obsRuns([{at:0,box:left},{at:2,box:right},{at:4,box:null}],v);
 const p={...sky,textMode:'none'};
 const output=render(src,dir,p,{shorts:[{...v,tracking:{method:'obs',runs}}]},[],probe(src),true);
 const frame=at=>run('ffmpeg',['-v','error','-ss',String(at),'-i',path.join(dir,output[0].file),'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
 const pix=(f,x)=>f.subarray((90*360+x)*3,(90*360+x)*3+3);
 const first=frame(1),later=frame(3),gone=frame(5);
 assert.ok(pix(first,90)[0]>210);assert.ok(pix(later,280)[2]>210);
 assert.ok([...pix(gone,90),...pix(gone,280)].every(c=>c<30));
});
test('Twelve switches reuse two crop filters and preserve the last return',t=>{
 const dir=tmp(t),src=path.join(dir,'back-and-forth.mp4');
 const vf="drawbox=x=0:y=0:w=160:h=90:color=red:t=fill,drawbox=x=480:y=0:w=160:h=90:color=blue:t=fill";
 run('ffmpeg',['-v','error','-f','lavfi','-i','color=black:s=640x360:r=12:d=13','-vf',vf,'-c:v','libx264',src]);
 const points=Array.from({length:13},(_,i)=>({at:i,box:i%2?[...right]:[...left]}));
 const clip={...v,end:13};
 clip.tracking=selectPositions({method:'obs',runs:obsRuns(points,clip)});
 const p={...sky,textMode:'none',reactionCut:false};
 assert.equal(clip.tracking.runs.length,13);
 assert.equal(vertical(p,clip,640).match(/\]crop=/g).length,2);
 const output=render(src,dir,p,{shorts:[clip]},[],probe(src),true);
 for(const [time,x,component] of [[11.25,280,2],[12.25,90,0]]){
  const pixels=run('ffmpeg',['-v','error','-ss',String(time),'-i',path.join(dir,output[0].file),'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1']);
  assert.ok(pixels[(90*360+x)*3+component]>210);
 }
});
test('Frequently reused camera positions outrank a single brief position',()=>{
 const run=(start,end,box)=>({start,end,box});
 const camera=selectPositions({method:'obs',runs:[run(0,1,left),run(1,2.5,right),run(3,4,[...left])]},1);
 assert.deepEqual(camera.runs.map(r=>r.start),[0,3]);
 assert.match(camera.warning,/full view/);
});
