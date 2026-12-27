// Highlights describe just one local recording. No accounts, stream identifiers or external database.
import path from 'node:path';
import {check,tidy} from './director.mjs';

export function parseHighlights(doc,creator,[file,bytes,mtime],duration){
 check(doc?.schema==='creator.highlights.v1'&&doc.creator===creator,'Choose highlights for this creator.');
 check(doc.file===path.basename(file)&&doc.bytes===bytes&&Math.abs(doc.modified-mtime)<2&&
   Number.isFinite(doc.modified)&&Number.isFinite(doc.duration)&&Math.abs(doc.duration-duration)<.5,
   'Recording name, size, date or duration changed. Recreate highlights on this file.');
 check(['all','only'].includes(doc.scope)&&Array.isArray(doc.ranges)&&doc.ranges.length>0&&doc.ranges.length<=100,'Expected 1–100 highlight ranges.');
 const ranges=doc.ranges.map(r=>{
  check(r&&['focus','skip'].includes(r.type)&&[r.start,r.end].every(Number.isFinite)&&
   r.start>=0&&r.end<=duration+.5&&Math.min(duration,r.end)-r.start>=(r.type==='focus'?3:.1),'Invalid highlight times.');
  return {start:r.start,end:Math.min(r.end,duration),type:r.type,title:r.type==='focus'?tidy(r.title,72):''};
 }).sort((a,b)=>a.start-b.start);
 const marks=ranges.filter(r=>r.type==='focus');
 check(doc.scope!=='only'||marks.length>0,'Select at least one focus range.');
 // Split before sampling. A cut or refinement must stay in a single allowed span.
 let spans=doc.scope==='only'?marks.map(m=>[m.start,m.end]):[[0,duration]];
 for(const {start,end} of ranges.filter(r=>r.type==='skip')){
  spans=spans.flatMap(([a,b])=>[[a,Math.min(b,start)],[Math.max(a,end),b]]).filter(([a,b])=>b-a>=3);
 }
 const allowed=[];
 for(const [a,b] of spans){
  const prev=allowed.at(-1);
  if(prev&&prev[1]>=a)prev[1]=Math.max(b,prev[1]);
  else allowed.push([a,b]);
 }
 check(allowed.length,'No allowed range of three seconds or longer remains.');
 return {scope:doc.scope,spans:allowed,marks,skipped:ranges.length-marks.length};
}
export function verifyCuts(plan,spans){
 for(const v of [...plan.shorts,...(plan.story?.cuts||[])])
  check(spans.some(([a,b])=>a<=v.start&&b>=v.end),'Draft crossed a highlight boundary.');
}
