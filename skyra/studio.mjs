import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {askLocal,check,profile,direct,validScene,selectShorts,assemble} from './director.mjs';
import {track,readCamera,selectPositions} from './tracking.mjs';
import {probe,render,transcript,contact,cameraSheet,audioChanges} from './media.mjs';
import {packet,advice} from './council.mjs';
import {parseHighlights,verifyCuts} from './highlights.mjs';
import {page} from './review.mjs';

const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
const write=(file,o)=>fs.writeFileSync(file,JSON.stringify(o,null,2)+'\n',{flag:'wx',mode:0o600});
const digest=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0,24);
const sourceTypes=/\.(mp4|mov|mkv|webm|m4v)$/i;
const fingerprint=f=>{const z=fs.statSync(f);check(z.isFile(),'Regular file required.');return [fs.realpathSync(f),z.size,z.mtimeMs]};
const version='3.5.0';
export function importPlan(plan,p,info){
 check(plan.creator===p.creator&&Array.isArray(plan.scenes)&&plan.scenes.length<=1000,'Invalid imported plan or creator.');
 const scenes=plan.scenes.map(a=>validScene(a,0,info.duration));
 check(scenes.every(Boolean),'Invalid or incomplete scene.');
 return {shorts:selectShorts(scenes,p),story:assemble(scenes,plan.story,p),windows:0,candidates:scenes.length};
}
export async function produce(creator,source,root,opts={}){
 const p=profile(creator),file=fs.realpathSync(source);
 check(sourceTypes.test(file),'Use a local video recording.');
 const stamp=fingerprint(file),info=probe(file);
 if(opts.twitch){
  const {kind,shortLimit,story,minScore,textMode}=opts.twitch;
  check(['vod','clip'].includes(kind)&&['off','series','ranking','discovery'].includes(story)&&
   Number.isInteger(shortLimit)&&shortLimit>=0&&shortLimit<=15&&Number.isInteger(minScore)&&minScore>=1&&minScore<=10&&['premise','dialogue','none'].includes(textMode),'Invalid editor settings.');
  if(opts.twitch.quick)p.quick=true;
  if(shortLimit&&opts.twitch.feedback&&!opts.plan)p.feedback=opts.twitch.feedback;
  if(shortLimit&&opts.twitch.references?.length&&!opts.plan)p.references=opts.twitch.references;
  if(p.references&&opts.twitch.publicReels===true)p.publicReels=true;
  if(p.references&&opts.twitch.reels?.length)p.reels=opts.twitch.reels;
  if(p.references&&Array.isArray(opts.twitch.timing))p.timing=opts.twitch.timing;
  p.shortLimit=kind==='clip'?Math.min(1,shortLimit):shortLimit;
  p.story=kind==='clip'?'off':story;p.minScore=minScore;p.textMode=textMode;
  if(info.height>info.width)p.cameraMode='full';
  if(opts.twitch.speech)p.transcription={directory:opts.twitch.speech,device:'cpu',track:0};
 }
 const side=file.slice(0,-path.extname(file).length)+'.srt';
 const subtitle=fs.existsSync(side)?fs.realpathSync(side):null;
 check(!subtitle||path.dirname(subtitle)===path.dirname(file),'Subtitle must be beside the recording.');
 check(!opts.session,'Use Studio.html for local highlights.');
 check(!(opts.plan&&opts.highlights),'Choose an imported plan or highlight-guided AI.');
 const selection=opts.highlights?parseHighlights(read(opts.highlights),creator,stamp,info.duration):null;
 const {marks,spans}=selection||{marks:opts.focus||[],spans:[[0,info.duration]]};
 const given=opts.plan?read(opts.plan):null;
 const points=p.cameraMode==='auto'?readCamera(stamp,info.duration):null;
 const id=digest([version,p,stamp,points,subtitle?fingerprint(subtitle):null,selection,marks,given,!!opts.preview]);
 const folder=path.resolve(root,creator),target=path.join(folder,id);
 fs.mkdirSync(folder,{recursive:true,mode:0o700});
 if(fs.existsSync(path.join(target,'review.json')))return target;
 const work=fs.mkdtempSync(path.join(folder,'.draft-'));
 try{
  if(p.transcription||subtitle)opts.progress?.('Preparing speech timing');
  const cues=transcript(file,subtitle,p,info,work);
  const cache=path.join(folder,'.scan-'+id);
  let index=0;
  async function cached(p,query,schema,bytes){
   fs.mkdirSync(cache,{recursive:true,mode:0o700});
   const step=path.join(cache,String(index++)+'-'+digest([query,schema])+'.json');
   if(fs.existsSync(step))return read(step);
   const result=await (opts.ask||askLocal)(p,query,schema,bytes);
   check((schema.properties.frames?Array.isArray(result?.frames)&&result.frames.length<=4:schema.properties.scenes?Array.isArray(result?.scenes)&&result.scenes.length<=4:Array.isArray(result?.ids)),'Malformed model response.');
   const tmp=step+'.'+randomUUID();
   write(tmp,result);fs.renameSync(tmp,step);
   return result;
  }
  let changes=[];
  if(p.quick&&!given&&!selection&&info.duration>1020&&info.audio){
   opts.progress?.('Locating changes in the stream audio');
   changes=audioChanges(file);
  }
  const plan=given?importPlan(given,p,info):await direct({p,duration:info.duration,cues,marks,spans,changes,sheet:(a,b,s)=>contact(file,a,b,s),ask:cached,progress:opts.progress});
  verifyCuts(plan,spans);
  const kept=cues.filter(c=>spans.some(([a,b])=>a<=c.start&&c.end<=b));
  for(const [i,v] of plan.shorts.entries()){
   opts.progress?.('Checking facecam for Short '+(i+1)+' of '+plan.shorts.length);
   v.tracking=await track(v,p,points,info.width/info.height,(a,b)=>cameraSheet(file,a,b),given?null:cached);
   v.tracking=selectPositions(v.tracking);
  }
  opts.progress?.('Rendering '+plan.shorts.length+' Shorts'+(plan.story?' and a long video':''));
  const items=render(file,work,p,plan,kept,info,opts.preview);
  check(digest(stamp)===digest(fingerprint(file)),'Recording changed during processing. Retry when it is closed.');
  const notes=[given?'Imported edit decisions.':'Local AI draft. Verify cuts and conclusions.',
    p.references?'Top Shorts priority was on. Matched examples appear below.':'',
    p.quick&&plan.windows<plan.totalWindows?'Quick scan sampled '+plan.windows+' of '+plan.totalWindows+' windows. Use Find VODs & clips for a full pass.':'',
    opts.twitch?'Twitch '+(opts.twitch.kind==='clip'?'clip':'broadcast')+' · '+marks.length+' focus areas.':'',
    selection?'Local highlights · '+(selection.scope==='only'?'selected ranges only':'full recording')+' · '+marks.length+' focus · '+selection.skipped+' skip.':'',
    !kept.length?'Visual pass only. Speech timing was unavailable.':'Check speech timing against the recording.',
    plan.shorts.length?'Check camera placement in each Short. Uncertain intervals keep the original view.':'',
    ...new Set(plan.shorts.map(v=>v.tracking.warning).filter(Boolean)),
    !info.audio?'The source contains no audio.':'Output uses the first audio track.',
    !plan.story&&p.story!=='off'?'No complete longer story selected.':''].filter(Boolean);
  const review={schema:'creator.draft.v1',id,creator,version,notes,windows:plan.windows,candidates:plan.candidates,hasDialogueTiming:!!kept.length,hasCameraRegion:plan.shorts.some(v=>v.tracking.runs.length>0),items};
  write(path.join(work,'review.json'),review);
  fs.writeFileSync(path.join(work,'Review.html'),page(review));
  fs.renameSync(work,target);
  if(fs.existsSync(cache))fs.rmSync(cache,{recursive:true,force:true});return target;
 }finally{if(fs.existsSync(work))fs.rmSync(work,{recursive:true,force:true})}
}
// Only read bare filenames inside the operator-selected recording directory.
export async function processInbox(creator,root,output,processOne=produce){
 profile(creator);
 root=fs.realpathSync(root);
 const queue=path.join(root,'.creator-queue',creator);
 fs.mkdirSync(queue,{recursive:true,mode:0o700});
 check(fs.realpathSync(queue)===queue,'Use a real queue directory.');
 const events=[];
 for(const f of fs.readdirSync(queue).filter(n=>/^[a-z0-9-]{1,80}\.ready\.json$/.test(n)).sort()){
  const job=path.join(queue,f);
  if(!fs.lstatSync(job).isFile())continue;
  const claim=job+'.working-'+randomUUID();
  try{fs.renameSync(job,claim)}catch{continue}
  try{
   check(fs.statSync(claim).size<4096,'Invalid queue item.');
   const j=read(claim);
   check(Object.keys(j).sort().join(',')==='creator,file,schema'&&j.creator===creator&&j.schema==='creator.recording.v1'&&typeof j.file==='string'&&!/[\\/\x00:]/.test(j.file)&&sourceTypes.test(j.file),'Invalid recording job.');
   const source=path.join(root,j.file);
   check(fs.lstatSync(source).isFile()&&path.dirname(fs.realpathSync(source))===root,'Recording must be inside the selected folder.');
   const result=await processOne(creator,source,output,{progress:console.log});
   fs.renameSync(claim,claim+'.done');
   events.push({status:'complete',result});
  }catch(e){
   fs.renameSync(claim,claim+'.failed');
   events.push({status:'failed',job:f,error:e.message.slice(0,320)});
  }
 }
 return events;
}
async function main([op,creator,source,output,...rest]){
 if(op==='council'){
  const result=read(path.join(creator,'review.json')),req=packet(result);
  check(path.basename(path.resolve(creator))===req.job&&path.basename(path.dirname(path.resolve(creator)))===req.creator,'Unexpected job folder.');
  if(source){
   const note=advice(req,read(source));
   write(path.join(creator,'advice-'+note.agent+'-'+note.draft+'-'+randomUUID()+'.json'),note);console.log('Advisory note saved. Draft unchanged.');
  }else{write(path.join(creator,'council-request.json'),req);console.log('Local request created. No transport configured.')}
  return;
 }
 if(op==='check'){
  const {run}=await import('./media.mjs');profile(creator);
  const filters=run('ffmpeg',['-hide_banner','-filters']).toString();
  check(/\bass\s+V->V/.test(filters)&&filters.includes('tile '),'FFmpeg requires libass and tile.');
  check(run('ffmpeg',['-hide_banner','-encoders']).includes('libx264'),'Need libx264.');
  run('ffprobe',['-version']);console.log('FFmpeg, FFprobe and profile OK.');
  const tags=await (await fetch('http://127.0.0.1:11434/api/tags',{redirect:'error',signal:AbortSignal.timeout(5000)})).json();
  check(tags.models.some(m=>m.name===profile(creator).model),'Selected model is not installed.');
  console.log('Local model is listed. Test a real recording to assess its output.');return;
 }
 check(['run','watch','drain'].includes(op)&&creator&&source&&output,'See START.md for the command and required arguments.');
 if(op==='run'){
  const opts={progress:console.log};
  while(rest.length){
   const flag=rest.shift();
   if(flag==='--preview')opts.preview=true;
   else if(flag==='--plan'&&rest[0])opts.plan=rest.shift();
   else if(flag==='--highlights'&&rest[0])opts.highlights=rest.shift();
   else throw Error('Unknown or incomplete option '+flag);
  }
  console.log(await produce(creator,source,output,opts));return;
 }
 check(!rest.length,'Queue jobs use the selected creator profile only.');
 do{
  for(const entry of await processInbox(creator,source,output)) {
   console.log(entry);if(entry.status==='failed'&&op==='drain')process.exitCode=1;
  }
  if(op==='watch')await wait(5000);
 }while(op==='watch');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main(process.argv.slice(2)).catch(e=>{console.error((e.message+' '+(e.cause?.message||'')).slice(0,950));process.exitCode=1});
