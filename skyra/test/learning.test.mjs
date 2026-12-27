import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {Editor} from '../editor.mjs';
import {direct,profile,selectShorts,validScene} from '../director.mjs';
import {fit,importAnalytics,instructions,match,patterns,snapshot,instagramMatch,reelTags,reelExample,reelRow,reelWeights,reelSupport} from '../learning.mjs';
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

test('outside patterns break near ties only when a Skyra example already applies',async()=>{
 const early={...turn,payoff:4};
 const late={...turn,start:40,end:72,payoff:62,event:'last strike',hook:'A second wave'};
 const enabled={...p,timing:[]};
 assert.deepEqual(selectShorts([early,late],p),[early]);
 assert.deepEqual(selectShorts([early,late],enabled),[late]);
 assert.deepEqual(selectShorts([early,late],{...enabled,references:null}),[early]);
 assert.deepEqual(selectShorts([{...early,score:9},late],enabled).map(s=>s.score),[9]);
 assert.deepEqual(selectShorts([late],{...enabled,minScore:9}),[]);
 const v=(await run('reversal',enabled)).shorts[0];
 assert.equal(v.reference.id,'S134');
 assert.equal(v.reference.timing.video,'nKZQ514_1O0');
 assert.match(page({items:[{kind:'short',cuts:[v]}],notes:[]}),/Compare timing/);
 assert.equal((await run('reveal',enabled)).shorts[0].reference,undefined);
});
test('local timings are revocable and cannot supply text, links, scores or video IDs',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'skyra-timing-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const open=()=>new Editor({view:{}},root);
 const old=open();delete old.db.prefs.outside;old.save();
 const e=open();assert.equal(e.view().prefs.outside,true);
 const row={pattern:'mishap',seconds:23,payoff:14};
 const state=await e.handle({op:'addTiming',row:{...row,video:'LINK',text:'INJECTED',score:99}});
 assert.deepEqual(state.learning.timing,[row]);
 assert.doesNotMatch(fs.readFileSync(e.store,'utf8'),/LINK|INJECTED/);
 for(const bad of [row,{...row,pattern:'other'},{...row,seconds:61},{...row,payoff:23},{...row,payoff:0},{...row,payoff:'10'}])
  await assert.rejects(e.handle({op:'addTiming',row:bad}));
 const first={...turn,pattern:'mishap',payoff:2,end:23};
 const second={...first,start:40,payoff:54,end:63,hook:'Follow-up',event:'crash'};
 assert.deepEqual(selectShorts([first,second],{...p,timing:[]}),[first]);
 assert.deepEqual(selectShorts([first,second],{...p,timing:open().view().learning.timing}),[second]);
 await e.handle({op:'settings',prefs:{...state.prefs,outside:false}});
 assert.equal(open().view().prefs.outside,false);
 await e.handle({op:'removeTiming',row});assert.deepEqual(open().view().learning.timing,[]);
});
const reel=(i)=>({url:'https://www.instagram.com/reel/TestReel'+i+'/?igsh=tracking999',owner:'skyrastyles',pattern:'reversal',seconds:32,payoff:20,views:123456+i,shares:i,saves:i,watch:10+i});
test('Reels are local, channel scoped, sanitized and replaceable by shortcode',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'skyra-ig-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const open=()=>new Editor({view:{}},root);
 const e=open();
 for(const change of [{url:'https://www.instagram.com/other/reel/TestReel0/'},{url:'https://instagram.com.example.com/reel/TestReel0/'},{views:0},{owner:'different'},{shares:-1},{watch:'5s'}])
  await assert.rejects(e.handle({op:'saveReel',row:{...reel(0),...change}}));
 for(let i=0;i<3;i++)await e.handle({op:'saveReel',row:reel(i)});
 const again=await e.handle({op:'saveReel',row:{...reel(2),url:'https://instagram.com/skyrastyles/reel/TestReel2/',views:999999}});
 assert.equal(again.learning.reels.length,3);
 // The middle Reel now leads on shares and saves per view.
 assert.equal(again.learning.activeReels,2);
 assert.doesNotMatch(JSON.stringify(again),/999999|123456|tracking999/);
 assert.doesNotMatch(fs.readFileSync(e.store,'utf8'),/tracking999/);
 assert.equal(open().db.reels[2].views,999999);
 await e.handle({op:'removeReel',code:'TestReel2'});
 assert.equal(open().view().learning.activeReels,0);
});
test('Instagram can guide a close choice with no outside timing or raw numbers in a draft',async()=>{
 const rows=[0,1,2,3,4].map(i=>reelRow(reel(i)));
 assert.deepEqual(reelWeights(rows.slice(0,2)),[]);
 const reels=reelWeights(rows);
 assert.equal(reels.length,2);
 assert.equal(reelSupport(turn,reels),1);
 assert.equal(reelSupport({...turn,pattern:'contrast'},reels),0);
 assert.doesNotMatch(JSON.stringify(reels),/123456|TestReel|shares|saves|watch/);
 const early={...turn,payoff:4};
 const late={...turn,start:34,end:66,payoff:54,hook:'second enemy',event:'later'};
 assert.equal(selectShorts([early,late],{...p,reels})[0],late);
 assert.equal(selectShorts([early,late],p)[0],early);
 const r=await run('reversal',{...p,reels});
 assert.equal(r.shorts[0].reference.instagram,true);
 assert.doesNotMatch(JSON.stringify(r),/TestReel|123456/);
});
test('public Reel examples can break a tie once, only for the right pattern above threshold',()=>{
 const enabled={...p,publicReels:true},tags=reelTags.filter(t=>t!=='none');
 assert.equal(tags.length,5);
 assert.equal(new Set(tags.map(t=>reelExample(t).code)).size,5);
 const a={...turn,pattern:'reveal',payoff:12,end:18};
 const b={...a,start:20,payoff:32,end:38,hook:'How did it work',event:'crafting',reel:'solved'};
 assert.equal(selectShorts([a,b],enabled)[0],b);
 assert.equal(selectShorts([a,b],p)[0],a);
 assert.equal(selectShorts([a,b],{...enabled,references:null})[0],a);
 assert.equal(selectShorts([a,{...b,score:6}],enabled)[0],a);
 assert.equal(instagramMatch({...b,reel:'mapScale'},enabled).weight,0);
 assert.equal(instagramMatch({...b,reel:'madeUp'},enabled).weight,0);
 const entry={weight:1,seconds:18,payoff:12,pattern:'reveal'};
 assert.equal(instagramMatch(b,{...enabled,reels:[entry,entry]}).weight,1);
 assert.equal(instagramMatch({...b,reel:'surprise'},enabled).weight,.6);
});
test('public Reel labels require agreement across both passes and reveal only a curated link',async()=>{
 const check=async(second,enabled=true)=>{
  const item={...turn,pattern:'contrast',reel:'mapScale',payoff:12,end:20};
  const result=await direct({p:{...p,publicReels:enabled},duration:40,cues:[],sheet:()=>null,ask:async(_,text,schema)=>{
   const fields=schema.properties.scenes.items.properties;
   assert.deepEqual(fields.reel?.enum,enabled?reelTags:undefined);
   assert.equal(text.includes('mapScale'),enabled);
   assert.doesNotMatch(text,/instagram\.com|DcnAfMIKus5|plays/);
   const q=text.match(/Recheck this single candidate (\{.*?\})\. 6 columns/);
   if(!q)return {scenes:[item]};
   assert.equal(JSON.parse(q[1]).reel,undefined);
   return {scenes:[{...item,reel:second}]};
  }});
  return result.shorts[0];
 };
 const verified=await check('mapScale');
 assert.equal(verified.reference.reelTag,'mapScale');
 assert.equal(verified.reference.instagram,true);
 assert.equal(verified.end,20);
 const html=page({items:[{kind:'short',cuts:[verified]}],notes:[]});
 assert.match(html,/instagram\.com\/reel\/DcnAfMIKus5/);
 assert.equal((await check('thenNow')).reference.instagram,undefined);
 assert.equal((await check('mapScale',false)).reference.instagram,undefined);
});
