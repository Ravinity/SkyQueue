import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {Editor} from '../editor.mjs';
import {direct,profile,selectShorts,validScene} from '../director.mjs';
import {fit,importAnalytics,instructions,match,patterns,snapshot} from '../learning.mjs';
import {page} from '../review.mjs';

const refs=fit();
const p={...profile('skyrastyles'),story:'off',shortLimit:1,minScore:7,references:refs};
const turn={short:true,story:false,start:0,end:32,payoff:20,score:8,hook:'The second phase',premise:'An apparent win',change:'Boss comes back',reaction:'Drops controller',event:'turn',focus:'game',pattern:'reversal'};
const other={...turn,start:34,end:56,payoff:45,hook:'Across the bridge',event:'bridge',pattern:'other',score:9};
const report='\ufeffContent,Video title,Views,Engaged views,Average percentage viewed (%),Stayed to watch (%),Shares\r\nTotal,,100000,2000,80,60,40\r\n'+
 refs.slice(0,6).map((r,i)=>r.video+',"Private, ""title""\r\nhidden","2,000",'+(100+i)+','+(100+i)+'%,'+(60+i)+'%,'+i).join('\r\n');

test('one channel, one likely repeat excluded, bounded reference weights and distinct pacing',()=>{
 assert.deepEqual(snapshot,{asOf:'2026-12-27',total:222,eligible:219,references:25});
 assert.equal(new Set(refs.map(r=>r.video)).size,refs.length);
 assert.ok(refs.every(r=>r.weight>0&&r.weight<=1&&patterns.includes(r.pattern)&&!['S01','S02','S92'].includes(r.id)));
 assert.equal(refs[0].video,'yqUXSfgf7-E');
 assert.equal(match(turn,refs).bonus,1.2);
 assert.equal(match({...turn,pattern:'reveal',end:16},refs).id,'S80');
 assert.equal(match({...turn,pattern:'reveal',end:22},refs).id,'S52');
 assert.equal(match({...turn,pattern:'contrast',end:20},refs).id,'S49');
 assert.equal(match({...turn,short:false},refs),null);
 assert.equal(match(other,refs),null);
 assert.equal(instructions(null),'');
 assert.throws(()=>profile('different-channel'));
});
test('a reference can break a close contest but never rescues weak or duplicate events',()=>{
 const pair=[other,turn];
 assert.deepEqual(selectShorts(pair,p),[turn]);
 assert.equal(turn.score,8);
 assert.deepEqual(selectShorts(pair,{...p,minScore:9}),[other]);
 assert.deepEqual(selectShorts(pair,{...p,references:null}),[other]);
 assert.equal(selectShorts([{...other,score:10},turn],p)[0].event,'bridge');
 assert.deepEqual(selectShorts([{...other,event:'turn'},turn],{...p,shortLimit:2}),[turn]);
 assert.equal(validScene({...turn,hook:'Oh my god'},0,58),null);
 assert.equal(validScene({...turn,change:'She screams'},0,58),null);
 const clean=validScene({...turn,pattern:'made up',reference:{video:'injected'}},0,58);
 assert.equal(clean.reference,undefined);assert.equal(clean.pattern,undefined);
});
async function run(second,settings=p){
 return direct({p:settings,duration:58,cues:[],sheet:()=>null,ask:async(_,prompt,schema)=>{
  const tags=schema.properties.scenes.items.properties.pattern?.enum;
  assert.deepEqual(tags,settings.references?patterns:undefined);
  const recheck=prompt.match(/Recheck this single candidate (\{.*?\})\. 6 columns/);
  if(!recheck)return {scenes:[other,turn]};
  const lead=JSON.parse(recheck[1]);
  assert.equal(lead.pattern,undefined);
  return {scenes:[{...lead,pattern:lead.event==='turn'?second:'other'}]};
 }});
}
test('independent recheck, original scores and a public link with no analytics',async()=>{
 const {shorts}=await run('reversal');
 assert.deepEqual(shorts[0].reference,{id:'S134',video:refs[0].video,reason:refs[0].reason});
 assert.equal(shorts[0].score,8);
 const html=page({items:[{kind:'short',cuts:shorts}],notes:[]});
 assert.ok(html.includes('Why this Short')&&html.includes('https://www.youtube.com/shorts/'+refs[0].video));
 assert.equal((await run('reveal')).shorts[0].event,'bridge');
 assert.equal((await run(undefined)).shorts[0].event,'bridge');
 assert.equal((await run('reversal',{...p,references:null})).shorts[0].reference,undefined);
});
test('engaged views override views and optional private signals influence only matched examples',()=>{
 const a=importAnalytics(report+'\r\nnotOnFeed00,ignore,1,1,90,40,0');
 assert.equal(a.source,'engaged views');
 assert.equal(Object.keys(a.metrics).length,6);
 assert.deepEqual(a.metrics.S134,{views:100,watch:100,stay:60,shares:0});
 assert.ok(!JSON.stringify(a).includes('hidden'));
 const weight=(r)=>fit(a).find(x=>x.id===r.id).weight;
 assert.ok(weight(refs[0])<refs[0].weight);
 assert.ok(weight(refs[5])>refs[5].weight);
 assert.equal(weight(refs[6]),refs[6].weight);
 const tied=importAnalytics('Video ID,Views\n'+refs.slice(0,5).map(x=>x.video+',"1,000"').join('\n'));
 assert.deepEqual(fit(tied),refs);
 assert.doesNotMatch(instructions(fit(a)),/hidden|Private|S134|\d{3}/);
});
test('rejects broken or unrelated data and keeps the last working import',async t=>{
 for(const bad of [report.replace('60%','101%'),report.replace('60%','=99'),report.replace(refs[1].video,refs[0].video),report+'\n"','Content,Views\nnotOnFeed00,70000','x'.repeat(99000)])
  assert.throws(()=>importAnalytics(bad));
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'skyra-learn-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const open=()=>new Editor({view:{}},root);
 const old=open();delete old.db.prefs.prioritize;old.save();
 const e=open();assert.equal(e.view().prefs.prioritize,true);
 const state=await e.handle({op:'analytics',csv:report});
 assert.equal(state.learning.imported,6);
 assert.doesNotMatch(JSON.stringify(state),/S134|hidden|metrics/);
 assert.doesNotMatch(fs.readFileSync(e.store,'utf8'),/Private|hidden/);
 await assert.rejects(e.handle({op:'analytics',csv:'irrelevant'}));
 assert.equal(e.view().learning.imported,6);
 await e.handle({op:'settings',prefs:{...state.prefs,prioritize:false}});
 const saved=open();assert.equal(saved.view().prefs.prioritize,false);
 assert.equal(saved.view().learning.imported,6);
 await saved.handle({op:'forgetAnalytics'});
 assert.equal(open().db.analytics,undefined);
});
