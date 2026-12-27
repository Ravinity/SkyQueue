// Local, optional, one-way request and advisory reply. No account, transport or execution authority.
import {check,channels} from './director.mjs';
export const roles={Huginn:'review_moment_coverage',Muninn:'review_continuity',Geri:'review_render_health',Freki:'review_framing'};
export function packet(review){
 check(channels.includes(review.creator)&&/^[a-f0-9]{24}$/.test(review.id),'Invalid job.');
 check(Array.isArray(review.items)&&review.items.length<=16&&review.items.every(x=>['short','story'].includes(x.kind)&&Array.isArray(x.cuts)&&x.cuts.length>0&&x.cuts.length<=80&&x.cuts.every(c=>Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.start>=0&&c.end>c.start&&c.end<86400)),'Invalid draft metrics.');
 const metric=n=>Number.isSafeInteger(n)&&n>=0?n:0;
 return {schema:'creator.review.v1',creator:review.creator,job:review.id,authority:'advice_only',roles,
   drafts:review.items.map((x,i)=>({id:i+1,kind:x.kind,seconds:Math.round(x.cuts.reduce((a,b)=>a+b.end-b.start,0)*100)/100,scenes:x.cuts.length})),
   source:{windows:metric(review.windows),candidates:metric(review.candidates),hasDialogueTiming:review.hasDialogueTiming===true,hasCameraRegion:review.hasCameraRegion===true}};
}
export function advice(request,reply){
 check(reply&&Object.keys(reply).sort().join(',')==='agent,creator,draft,flag,job,schema','Unexpected reply fields.');
 check(reply.schema==='creator.advice.v1'&&reply.creator===request.creator&&reply.job===request.job,'Reply belongs to a different job or creator.');
 check(typeof reply.agent==='string'&&Object.hasOwn(roles,reply.agent)&&request.drafts.some(x=>x.id===reply.draft),'Invalid agent or draft.');
 check(['inspect_context','inspect_order','inspect_audio','inspect_crop','inspect_captions','no_issue','insufficient_evidence'].includes(reply.flag),'Not an advisory flag.');
 return {...reply};
}
