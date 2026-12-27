import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,statSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {processInbox,produce} from '../studio.mjs';
import {probe,run} from '../media.mjs';
import {packet} from '../council.mjs';

const fixture=JSON.parse(readFileSync(new URL('../example-plan.json',import.meta.url)));
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const creator='skyrastyles';

test('Synthetic OBS delivery renders two drafts, then a guided run excludes the first scene',async t=>{
 const root=mkdtempSync(path.join(os.tmpdir(),'skyrastudio-e2e-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const source=path.join(root,'One run.mp4'),out=path.join(root,'Renders');
 const queue=path.join(root,'.creator-queue',creator);
 mkdirSync(queue,{recursive:true});
 run('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=s=320x180:rate=12:duration=12','-c:v','libx264','-threads','2',source]);
 writeFileSync(path.join(root,'One run.srt'),'1\n00:00:00,000 --> 00:00:02,000\nIntroduction\n\n2\n00:00:05,500 --> 00:00:08,500\nHere comes the turn\n');
 writeFileSync(path.join(queue,'e2e.ready.json'),JSON.stringify({creator,file:path.basename(source),schema:'creator.recording.v1'}));
 const responses=[{scenes:fixture.scenes},{scenes:fixture.scenes.slice(1)},fixture.story];
 const ask=async(p,q,s)=>s.properties.frames?{frames:Array(s.properties.frames.maxItems).fill({visible:false})}:responses.shift();
 const events=await processInbox(creator,root,out,(c,f,r)=>produce(c,f,r,{preview:true,ask}));
 assert.equal(events[0].status,'complete',events[0].error);
 assert.equal(responses.length,0);
 assert.ok(readdirSync(queue).some(n=>n.endsWith('.done')));
 const first=events[0].result;
 const doc=read(path.join(first,'review.json'));
 assert.equal(doc.items.length,2);assert.ok(doc.hasDialogueTiming);
 assert.doesNotMatch(JSON.stringify(packet(doc)),/Introduction|One run|parking/);
 assert.equal(readdirSync(first).some(f=>f.includes('council')),false);
 assert.deepEqual(await processInbox(creator,root,out),[]);

 const st=statSync(source),highlights=source+'.highlights.json';
 writeFileSync(highlights,JSON.stringify({
  schema:'creator.highlights.v1',creator,file:path.basename(source),bytes:st.size,
  duration:12,modified:Math.floor(st.mtimeMs),scope:'only',
  ranges:[{type:'focus',start:0,end:11,title:'Reversal'},{type:'skip',start:0,end:5}]
 }));
 let calls=0;
 const second=await produce(creator,source,out,{preview:true,highlights,ask:async(p,q,s,img)=>{
  if(s.properties.frames)return {frames:Array(s.properties.frames.maxItems).fill({visible:false})};
  calls++;assert.ok(img.length>100);assert.doesNotMatch(q,/Introduction/);assert.match(q,/Here comes the turn/);
  return {scenes:fixture.scenes.slice(1)};
 }});
 assert.notEqual(first,second);assert.equal(calls,2);
 const draft=read(path.join(second,'review.json'));
 assert.equal(draft.items.length,1);assert.equal(draft.items[0].cuts[0].start,5);
 assert.equal(draft.items[0].cuts[0].end,11);
 assert.ok(Math.abs(probe(path.join(second,'short-1.mp4')).duration-6)<.15);
 assert.equal(statSync(source).mtimeMs,st.mtimeMs);
});
