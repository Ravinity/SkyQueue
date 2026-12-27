import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import {Editor} from '../editor.mjs';
import {forEdit,tally} from '../feedback.mjs';
import {fit} from '../learning.mjs';
import {selectShorts,profile,direct} from '../director.mjs';
const owner='skyrastyles',id='a'.repeat(24);
const cut={start:3,payoff:9,end:13,pattern:'reveal',score:8,short:true,story:true,change:'A cave opens',hook:'A secret passage',reaction:'A double take',premise:'Digging',event:'cave',focus:'game'};
function setup(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'skyra-feedback-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const open=()=>new Editor({view:{}},root);
 const e=open(),folder=path.join(e.home,'Drafts',owner,id);
 fs.mkdirSync(folder,{recursive:true});
 const items=[{file:'short-1.mp4',kind:'short',title:'Draft',cuts:[{...cut}]},{file:'story.mp4',kind:'story',title:'Story',cuts:[{...cut}]}];
 const doc={schema:'creator.draft.v1',creator:owner,id,items};
 function write(){fs.writeFileSync(path.join(folder,'review.json'),JSON.stringify(doc))}
 write();
 fs.writeFileSync(path.join(folder,'short-1.mp4'),'0123456789');
 const job={kind:'clip',id:'TheClip',key:'shorts:clip:TheClip',vod:'203',offset:35,quick:true,focus:[],duration:30,result:{id,count:2},state:'done'};
 e.db.jobs.push(job);e.save();
 const inspect=()=>e.handle({op:'inspect',key:job.key});
 const save=(choices,revision=e.view().decisions.revision)=>e.handle({op:'rate',choices,key:job.key,result:id,revision});
 return {open,e,doc,write,job,folder,inspect,save};
}
test('one decision follows the same moment across quick, full and linked Twitch sources',async t=>{
 const {open,e,job,inspect,save}=setup(t);
 assert.equal((await inspect()).panel.items[0].choice,'Unreviewed');
 const state=await save(['Reject','Keep']);
 assert.deepEqual(state.decisions.counts,[1,0,1]);
 assert.equal(state.panel.items[1].choice,'Keep');
 const fresh=open();
 assert.equal(fresh.view().prefs.useReviews,true);
 assert.equal(fresh.db.picks.length,2);
 const ctx=forEdit(fresh.db.picks,{kind:'vod',id:'203',duration:180});
 assert.deepEqual(ctx,{weights:{},skip:[{start:38,payoff:44,end:48}]});
 assert.ok(!JSON.stringify(ctx).includes('TheClip'));
 assert.equal(forEdit(fresh.db.picks,{kind:'vod',id:'204',duration:180}),null);
 const settings={shortLimit:3,minScore:7,feedback:forEdit(fresh.db.picks,job)};
 assert.deepEqual(selectShorts([cut],settings),[]);
 assert.equal(selectShorts([{...cut,payoff:12}],settings).length,0);
 assert.equal(selectShorts([{...cut,start:14,payoff:22,end:27}],settings).length,1);
 await save(['Unreviewed','Revise']);
 assert.equal(forEdit(e.db.picks,job),null);
 assert.deepEqual(open().view().decisions.counts,[0,1,0]);
 await e.handle({op:'clearPicks',confirm:true,revision:e.view().decisions.revision});
 assert.deepEqual(open().db.picks,[]);
 assert.equal(open().db.jobs[0].result.id,id);
});
test('stale ratings, invalid inputs, file errors and foreign jobs preserve decisions',async t=>{
 const {e,save,inspect,doc,write,job}=setup(t);
 await save(['Keep','Unreviewed']);
 const before=fs.readFileSync(e.store,'utf8');
 await assert.rejects(save(['Reject','Reject'],''),/changed/);
 await assert.rejects(save(['Reject','other']),/Invalid decision/);
 await assert.rejects(save(['Reject']),/count/);
 await assert.rejects(e.handle({op:'clearPicks',revision:e.view().decisions.revision}),/Confirm/);
 const disk=e.save;e.save=()=>{throw Error('disk full')};
 await assert.rejects(save(['Revise','Keep']),/disk full/);
 e.save=disk;assert.equal(e.db.picks[0].decision,'Keep');
 doc.creator='other';write();await assert.rejects(inspect(),/match/);
 doc.creator=owner;doc.items[0].file='../secret.mp4';write();
 await assert.rejects(inspect(),/Invalid draft/);
 assert.equal(fs.readFileSync(e.store,'utf8'),before);
 job.result.id='b'.repeat(24);await assert.rejects(save(['Reject','Keep']),/changed/);
});
test('patterns need three separate sources and can only reorder qualifying Shorts',()=>{
 const rows=Array.from({length:20},()=>({kind:'short',source:'vod:1',decision:'Keep',pattern:'reveal'}));
 assert.deepEqual(tally(rows),{});
 rows.push({...rows[0],source:'vod:2'},{...rows[0],source:'vod:3',decision:'Revise'});
 assert.deepEqual(tally(rows),{});
 rows.at(-1).decision='Keep';
 assert.deepEqual(tally(rows),{reveal:.21});
 const a={...cut,pattern:'contrast'},b={...cut,start:21,payoff:27,end:31,event:'second',hook:'Another secret'};
 const p={shortLimit:1,minScore:7,references:fit(),feedback:{weights:tally(rows)}};
 assert.equal(selectShorts([a,b],p)[0],b);
 assert.equal(selectShorts([a,{...b,score:6}],p)[0],a);
 const negative=tally(rows.map(r=>({...r,decision:'Reject'})));
 assert.equal(selectShorts([a,b],{...p,feedback:{weights:negative}})[0],a);
 assert.equal(selectShorts([a,b],{...p,references:null})[0],a);
});
test('a rejected Short cannot reappear during refinement or erase a long-form story',async()=>{
 const p={...profile(owner),references:fit(),feedback:{skip:[{start:6,payoff:12,end:13}],weights:{}},story:'series'};
 const next={...cut,start:20,payoff:25,end:28,event:'turn',hook:'A new room'};
 const result=await direct({p,duration:30,cues:[],sheet:()=>null,ask:async(_,q,schema)=>{
  assert.ok(!q.includes('feedback'));
  if(schema.properties.ids)return {ids:[0,1],title:'Mining',goal:'Find cave',result:'Found'};
  if(q.includes('Recheck this single candidate')){
   assert.ok(!q.includes('"event":"cave"'));
   return {scenes:[next]};
  }
  return {scenes:[cut,next]};
 }});
 assert.equal(result.shorts.length,1);assert.equal(result.shorts[0].event,'turn');
 assert.equal(result.story.cuts.length,2);
});
test('local video seeking is tied to the current editor session and its manifest',async t=>{
 const {e,inspect,job}=setup(t);
 const server=http.createServer((req,res)=>e.preview(req,res,req.url));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const root='http://127.0.0.1:'+server.address().port;
 const url=root+(await inspect()).panel.items[0].url;
 assert.doesNotMatch(url,/TheClip|mp4/);
 const segment=await fetch(url,{headers:{range:'bytes=2-5'}});
 assert.equal(segment.status,206);assert.equal(segment.headers.get('content-range'),'bytes 2-5/10');
 assert.equal(await segment.text(),'2345');
 assert.equal(await (await fetch(url,{headers:{range:'bytes=-2'}})).text(),'89');
 assert.equal((await fetch(url,{method:'HEAD'})).headers.get('content-length'),'10');
 assert.equal((await fetch(url,{headers:{range:'bytes=15-30'}})).status,416);
 assert.equal((await fetch(url.replace(e.previewKey,'b'.repeat(36)))).status,404);
 assert.equal((await fetch(url+'/extra')).status,404);
 job.result.id='b'.repeat(24);
 assert.equal((await fetch(url)).status,404);
});
