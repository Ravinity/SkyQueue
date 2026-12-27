// All labels and times come from the installed app's own draft manifest.
// The browser selects positions and decisions, never paths or model input.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {patterns,reelExample} from './learning.mjs';
import {check,tidy} from './director.mjs';

const owner='skyrastyles';
const decisions=['Keep','Revise','Reject'];
const named=p=>patterns.includes(p)&&p!=='other';
const time=x=>Number.isFinite(x)&&x>=0&&x<172800;
function origin(job){
 const linked=job.kind==='clip'&&/^\d+$/.test(job.vod)&&time(job.offset);
 return linked?{source:'vod:'+job.vod,offset:job.offset}:{source:job.kind+':'+job.id,offset:0};
}
function same(a,b){
 return a.id===b.id||a.source===b.source&&a.kind==='short'&&b.kind==='short'&&
  Math.abs(a.payoff-b.payoff)<=3&&a.start<b.end&&b.start<a.end;
}
export function validHistory(rows){
 return Array.isArray(rows)&&rows.length<=2000&&rows.every(r=>r&&/^[a-f0-9]{24}-([1-9]|1[0-6])$/.test(r.id)&&
  /^(?:clip|vod):[A-Za-z0-9_-]{1,160}$/.test(r.source)&&decisions.includes(r.decision)&&
  (r.kind==='story'||r.kind==='short'&&[r.start,r.end,r.payoff].every(time)&&r.start<r.payoff&&r.payoff<r.end&&patterns.includes(r.pattern)));
}
export function tally(rows=[]){
 const signals={};
 for(const p of patterns.filter(named)){
  const unique=new Map();
  for(const r of rows){
   if(r.kind!=='short'||r.pattern!==p||r.decision==='Revise')continue;
   const counts=unique.get(r.source)||[0,0];
   counts[0]+=r.decision==='Keep'?1:-1;counts[1]++;
   unique.set(r.source,counts);
  }
  if(unique.size<3)continue;
  // Each broadcast contributes at most one vote. Shrink small samples toward zero.
  const sum=[...unique.values()].reduce((n,[net,total])=>n+net/total,0);
  if(sum)signals[p]=Number((.35*sum/(unique.size+2)).toFixed(4));
 }
 return signals;
}
export function forEdit(rows,job){
 if(!rows?.length)return null;
 const {source,offset}=origin(job);
 const skip=rows.filter(r=>r.kind==='short'&&r.decision==='Reject'&&r.source===source&&r.end>offset&&r.start<offset+job.duration)
  .map(r=>({start:r.start-offset,end:r.end-offset,payoff:r.payoff-offset}));
 const weights=tally(rows);
 return skip.length||Object.keys(weights).length?{skip,weights}:null;
}
function fileIn(home,id,name){
 const folder=path.join(home,'Drafts',owner,id),file=path.join(folder,name);
 for(const p of [path.join(home,'Drafts'),path.join(home,'Drafts',owner),folder])
  check(fs.lstatSync(p).isDirectory(),'Invalid review folder.');
 check(fs.lstatSync(file).isFile(),'File missing from this draft.');
 return file;
}
function batch(home,job){
 const id=job?.result?.id;
 check(typeof id==='string'&&/^[0-9a-f]{24}$/.test(id),'Select a finished edit.');
 let doc;
 try{
  const f=fileIn(home,id,'review.json');
  check(fs.statSync(f).size<=4*1024*1024,'Manifest too large.');
  doc=JSON.parse(fs.readFileSync(f,'utf8'));
 }catch{throw Error('Review data is missing or unreadable. Check the draft folder.')}
 check(doc?.schema==='creator.draft.v1'&&doc.creator===owner&&doc.id===id&&Array.isArray(doc.items)&&
       doc.items.length===job.result.count&&doc.items.length<=16,'Review does not match this SkyraStudio edit.');
 const {source,offset}=origin(job);
 return doc.items.map((x,i)=>{
  const short=x?.kind==='short',cut=x?.cuts?.[0];
  const file=short?'short-'+(i+1)+'.mp4':'story.mp4';
  check(x?.file===file&&(short||x.kind==='story'&&i===doc.items.length-1)&&Array.isArray(x.cuts)&&cut&&
   x.cuts.length<=80&&x.cuts.every(c=>c&&time(c.start)&&time(c.end)&&c.end>c.start&&c.end<=job.duration+16),'Invalid draft item.');
  const moment={source,kind:x.kind,id:id+'-'+(i+1)};
  if(short){
   check(x.cuts.length===1&&time(cut.payoff)&&cut.start<cut.payoff&&cut.payoff<cut.end&&cut.end-cut.start<=60,'Invalid Short timing.');
   Object.assign(moment,{start:cut.start+offset,end:cut.end+offset,payoff:cut.payoff+offset,pattern:named(cut.pattern)?cut.pattern:'other'});
  }
  const ref=short&&cut.reference;
  const info={title:tidy(x.title),kind:x.kind,start:cut.start,end:x.cuts.at(-1).end,
   summary:tidy(short?cut.change:x.goal,160),reaction:short?tidy(cut.reaction):'',payoff:short?cut.payoff:null,
   reference:ref&&typeof ref.video==='string'&&/^[\w-]{11}$/.test(ref.video)?{video:ref.video,reason:tidy(ref.reason)}:null,
   reel:ref?.instagram?reelExample(ref.reelTag)||{reason:'Similar to one of your saved Reels'}:null,
   timing:tidy(ref?.timing?.reason),preference:short&&Number.isFinite(cut.preference)?Math.sign(cut.preference):0};
  return {moment,info,file};
 });
}
export function summary(db){
 const rows=db.picks||[];
 return {revision:db.reviewRevision||'',counts:decisions.map(d=>rows.filter(r=>r.decision===d).length),
  patterns:Object.keys(tally(rows)).length};
}
export function inspect(editor,job){
 const items=batch(editor.home,job).map(({moment,info},i)=>({
  ...info,choice:editor.db.picks?.find(r=>same(r,moment))?.decision||'Unreviewed',
  url:'/draft/'+editor.previewKey+'/'+job.result.id+'/'+(i+1)
 }));
 return {id:job.result.id,key:job.key,items,revision:editor.db.reviewRevision||''};
}
export function update(editor,job,a){
 const db=editor.db;
 check(a.revision===(db.reviewRevision||''),'Decisions changed. Close and reopen Review first.');
 let rows=[];
 if(a.op==='rate'){
  check(job?.result?.id===a.result,'The drafts have changed. Reopen Review.');
  const items=batch(editor.home,job);
  check(Array.isArray(a.choices)&&a.choices.length===items.length&&items.length>0,'Wrong draft count.');
  rows=[...(db.picks||[])];
  for(const [i,{moment}] of items.entries()){
   const choice=a.choices[i];
   check(choice==='Unreviewed'||decisions.includes(choice),'Invalid decision.');
   const old=rows.find(r=>same(r,moment));
   if((old?.decision||'Unreviewed')===choice)continue;
   rows=rows.filter(r=>!same(r,moment));
   if(choice!=='Unreviewed')rows.push({...moment,decision:choice});
  }
 }else check(a.op==='clearPicks'&&a.confirm===true,'Confirm clearing saved decisions.');
 check(validHistory(rows),'Check decisions or clear history before saving more than 2,000 decisions.');
 editor.db={...db,picks:rows,reviewRevision:randomUUID()};
 try{editor.save()}catch(e){editor.db=db;throw e}
}
// The server has already restricted the host, origin and methods. Only an editor
// session can obtain this random path. Never accept a filename from the browser.
export function preview(editor,req,res,pathname){
 const fail=()=>{res.writeHead(404);res.end()};
 const m=pathname.match(/^\/draft\/([a-f0-9-]{36})\/([a-f0-9]{24})\/([1-9]|1[0-6])$/);
 if(!m||m[1]!==editor.previewKey||editor.closed||
   req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'||
   req.headers['sec-fetch-dest']&&req.headers['sec-fetch-dest']!=='video')return fail();
 let file,size;
 try{
  const job=editor.db.jobs.find(j=>j.result?.id===m[2]);
  const item=batch(editor.home,job)[Number(m[3])-1];
  file=fileIn(editor.home,m[2],item.file);
  size=fs.statSync(file).size;
  if(!size)return fail();
 }catch{return fail()}
 const range=req.headers.range,r=range?.match(/^bytes=(\d*)-(\d*)$/);
 const start=r?(r[1]?Number(r[1]):Math.max(0,size-Number(r[2]))):0;
 const end=r?.[1]&&r[2]?Math.min(size-1,Number(r[2])):size-1;
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 res.setHeader('Accept-Ranges','bytes');
 if(range&&(!r||start>end||start>=size)){
  res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();
 }
 res.writeHead(r?206:200,{'Content-Type':'video/mp4','Content-Length':end-start+1,
  ...(r?{'Content-Range':'bytes '+start+'-'+end+'/'+size}:{})});
 if(req.method==='HEAD')return res.end();
 const stream=fs.createReadStream(file,{start,end});
 stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
}
