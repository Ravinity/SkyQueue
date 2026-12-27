import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {execFile,fork} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {catalogue,connected,canDownload,scope,owner,downloadClip,downloadVod,focusRanges,day,sourceLinks,resolveLinks} from './twitch-source.mjs';
import {fit,snapshot,importAnalytics,timingGuide,validateTiming,reelRow,reelWeights} from './learning.mjs';
import {validHistory,inspect,preview,summary,update,forEdit} from './feedback.mjs';
import {check,tidy} from './director.mjs';
const run=promisify(execFile),base=path.dirname(fileURLToPath(import.meta.url));
const regular=f=>fs.existsSync(f)&&fs.lstatSync(f).isFile();
const defaults={publicReels:true,useReviews:true,prioritize:true,outside:true,access:false,watchClips:false,watchVods:false,shortLimit:4,minScore:7,story:'series',textMode:'premise',speech:false};
const episodeID=k=>createHash('sha256').update(k).digest('hex').slice(0,14);
const gig=1024**3;
const jobKey=(row,quick=false)=>(quick?'shorts:':'')+row.kind+':'+row.id;
function sameMoment(a,b){
 if(!a.vod||a.vod!==b.vod||!Number.isFinite(a.offset)||!Number.isFinite(b.offset))return false;
 const shared=Math.min(a.offset+a.duration,b.offset+b.duration)-Math.max(a.offset,b.offset);
 return shared>=.7*Math.min(a.duration,b.duration);
}
const usable=dir=>{const s=fs.statfsSync(dir);return s.bavail*s.bsize};
function checked(p){
 if(p&&p.prioritize===undefined)p={...p,prioritize:true};
 if(p&&p.outside===undefined)p={...p,outside:true};
 if(p&&p.useReviews===undefined)p={...p,useReviews:true};
 if(p&&p.publicReels===undefined)p={...p,publicReels:true};
 check(p&&['publicReels','useReviews','prioritize','outside','access','watchClips','watchVods','speech'].every(k=>typeof p[k]==='boolean')&&
 Number.isInteger(p.shortLimit)&&p.shortLimit>=0&&p.shortLimit<=15&&Number.isInteger(p.minScore)&&p.minScore>=1&&p.minScore<=10&&
 ['series','ranking','discovery','off'].includes(p.story)&&['premise','dialogue','none'].includes(p.textMode),'Check the editor settings.');
 check(p.shortLimit>0||p.story!=='off','Select at least one draft format.');
 check(!p.watchClips||p.access&&p.shortLimit,'Enable clip access and at least one Short.');
 return Object.fromEntries(Object.keys(defaults).map(k=>[k,p[k]]));
}
export async function diagnostics(){
 const available=async(exe,args,match)=>{try{const r=await run(exe,args,{windowsHide:true,timeout:12000});return match(r.stdout)}catch{return false}};
 const [ffmpeg,ffprobe,ytdlp,model]=await Promise.all([
  available('ffmpeg',['-hide_banner','-filters'],s=>/\bass\s+V->V/.test(s)&&s.includes('tile ')),
  available('ffprobe',['-version'],s=>s.includes('ffprobe')),
  available('yt-dlp',['--ignore-config','--no-plugin-dirs','--version'],s=>!!s.trim()),
  fetch('http://127.0.0.1:11434/api/tags',{signal:AbortSignal.timeout(5000),redirect:'error'}).then(r=>r.json()).then(r=>r.models.some(m=>m.name==='qwen3-vl:4b')).catch(()=>false)
 ]);
 return {ffmpeg,ffprobe,ytdlp,model};
}
async function checkMedia(file,duration){
 let meta;
 try{const r=await run('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-show_streams','-show_format','-of','json',file],{timeout:45000,windowsHide:true});meta=JSON.parse(r.stdout)}catch{}
 const d=Number(meta?.format.duration);
 check(meta?.streams.some(x=>x.codec_type==='video'&&!x.disposition?.attached_pic)&&Number.isFinite(d)&&d>=3&&Math.abs(d-duration)<=Math.max(2,Math.min(15,duration*.01)),'Incomplete media. Check FFprobe or retry with a finished recording.');
 return d;
}
function renderJob(input,signal,report){
 return new Promise((resolve,reject)=>{
  const child=fork(path.join(base,'worker.mjs'),[],{silent:true,windowsHide:true,signal,execArgv:[]});
  child.stdout.resume();child.stderr.resume();
  let end;
  child.on('message',m=>{if(m.progress)report(m.progress);else end=m});
  child.on('error',()=>reject(Error('Worker stopped.')));
  child.on('close',()=>end?.result?resolve(end.result):reject(Error(end?.error||'Worker interrupted. Try again.')));
  child.send(input);
 });
}
export class Editor{
 constructor(bot,data,{fetcher=fetch,clock=Date.now,scan=catalogue,clip=downloadClip,vod=downloadVod,render=renderJob,tools=diagnostics,verify=checkMedia,free=usable,background=false,open=()=>{}}={}){
  Object.assign(this,{bot,fetcher,clock,scan,clip,vod,render,tools,verify,free,open,background});
  this.previewKey=randomUUID();
  this.home=path.join(data,'SkyraStudio');this.sources=path.join(this.home,'Sources');
  this.store=path.join(this.home,'editor.json');
  this.rows=[];this.status='';this.progress='';this.next=0;
  this.db={owner,prefs:{...defaults},jobs:[],since:{vod:0,clip:0},paused:false};
  try{
   if(fs.existsSync(this.store)){
    const j=JSON.parse(fs.readFileSync(this.store,'utf8'));
    check(j.owner===owner&&Array.isArray(j.jobs)&&j.since,'Invalid local history.');
    j.prefs=checked(j.prefs);
    check(validHistory(j.picks??[])&&(j.reviewRevision===undefined||typeof j.reviewRevision==='string'),'Invalid decision history.');
    if(j.reels){
     check(Array.isArray(j.reels)&&j.reels.length<=50,'Invalid Reel history.');
     j.reels=j.reels.map(r=>reelRow({...r,owner,url:'https://www.instagram.com/reel/'+r.code+'/'}));
     check(new Set(j.reels.map(r=>r.code)).size===j.reels.length,'Duplicate Reel.');
    }
    if(j.timing){
     check(Array.isArray(j.timing)&&j.timing.length<=20,'Invalid timing history.');
     j.timing=j.timing.map(validateTiming);
    }
    for(const job of j.jobs){
     check(['clip','vod'].includes(job.kind)&&job.key===jobKey(job,job.quick===true)&&/^[a-zA-Z0-9_-]{1,160}$/.test(job.id)&&(!job.result||/^[0-9a-f]{24}$/.test(job.result.id)),'Invalid stored job.');
     if(job.state==='working')job.state='queued';
    }
    this.db=j;
   }
  }catch{this.readonly=true;this.status='Editor history needs review. No files were replaced.'}
  if(background)this.timer=setInterval(()=>void this.tick().catch(()=>{this.status='Check editor storage.'}),12000).unref();
 }
 save(){
  check(!this.readonly,'Editor history unavailable.');
  fs.mkdirSync(this.sources,{recursive:true});
  const tmp=this.store+'.'+randomUUID();
  fs.writeFileSync(tmp,JSON.stringify(this.db),{flag:'wx',mode:0o600});
  fs.renameSync(tmp,this.store);
 }
 get permission(){return this.db.prefs.access?' '+scope:''}
 get busy(){return !!this.current}
 close(){clearInterval(this.timer);this.closed=true;this.cancel?.abort()}
 file(row){return path.join(this.sources,row.kind+'-'+(row.kind==='vod'?row.id:episodeID(jobKey(row)))+'.mp4')}
 preview(req,res,p){return preview(this,req,res,p)}
 view(){
  const {bot,db}=this;
  const reels=(db.reels||[]).map(({code,pattern,seconds,payoff})=>({code,pattern,seconds,payoff}));
  const learning={...snapshot,reels,activeReels:reelWeights(db.reels).length,timingGuide,timing:db.timing||[],imported:Object.keys(db.analytics?.metrics||{}).length,source:db.analytics?.source};
  return {learning,decisions:summary(db),connected:connected(bot),authorized:canDownload(bot),prefs:db.prefs,paused:db.paused,checking:!!this.scanning,
   status:this.status,progress:this.progress,tools:this.health||null,items:this.rows.slice(0,3000),
   jobs:db.jobs.map(j=>({key:j.key,title:j.title,kind:j.kind,quick:!!j.quick,hintWarning:!!j.hintWarning,state:j.state,error:j.error,count:j.result?.count,review:!!j.result,source:path.basename(this.file(j))})).reverse()};
 }
 async sync(days,until,automatic=false){
  if(this.scanning)return;
  this.scanning=true;
  try{
   const result=await this.scan(this.bot,days,until,this.fetcher);
   if(this.closed)return;
   const items=result.items;
   if(!automatic||!this.rows.length)this.rows=items;
   const held=new Set(this.db.jobs.map(j=>j.key));
   const p=this.db.prefs;
   if(automatic&&!this.db.paused){
    for(const v of items.slice().reverse()){
     const active=v.kind==='clip'?p.watchClips&&p.access&&canDownload(this.bot):p.watchVods;
     const ended=v.at+(v.kind==='vod'?v.duration*1000:0);
     if(!active||ended<this.db.since[v.kind]||held.has(v.key)||v.kind==='vod'&&ended>this.clock()-180000)continue;
     this.add(v,items);held.add(v.key);
    }
    this.db.last=this.clock();this.save();
   }
   this.status=(automatic?'Automatic check complete. ':items.length+' found. ')+(result.capped||items.length>3000?'Use a shorter date range for the rest.':'');
  }finally{this.scanning=false}
 }
 add(row,items){
  if(this.db.jobs.some(j=>j.key===row.key))return;
  this.db.jobs.push({...row,state:'queued',focus:focusRanges(row,items,row.duration)});
 }
 async fromLinks(text){
  check(!this.resolving,'Already checking links. Please wait.');
  check(connected(this.bot),'Sign in as SkyraStyles in Accounts first.');
  const links=sourceLinks(text);
  const approved=()=>links[0].kind!=='clip'||this.db.prefs.access&&canDownload(this.bot);
  check(approved(),'Turn on Allow clip downloads, save and sign in again in Accounts.');
  const generation=this.bot.run,uid=this.bot.uid;
  this.resolving=true;
  try{
   const rows=await resolveLinks(this.bot,links,this.fetcher);
   check(!this.closed&&connected(this.bot)&&this.bot.uid===uid&&this.bot.run===generation&&approved(),'Session changed. Sign in and paste again.');
   // Resolve the entire group before writing anything. A single bad link never starts a partial batch.
   const next=[],seen=new Set(this.db.jobs.map(j=>j.key));
   let overlap=0;
   for(const row of rows){
    const key=jobKey(row,true);
    if(seen.has(key))continue;
    if(next.some(a=>sameMoment(a,row))){overlap++;continue}
    next.push({...row,key,quick:true,state:'queued'});seen.add(key);
   }
   if(next.length){
    this.db.jobs.push(...next);
    try{this.save()}catch(e){this.db.jobs.splice(-next.length);throw e}
   }
   return {added:next.length,existing:rows.length-next.length-overlap,overlap};
  }finally{this.resolving=false}
 }
 async tick(){
  if(this.readonly||this.closed||this.db.paused||!connected(this.bot))return;
  const p=this.db.prefs;
  if(!this.scanning&&(p.watchClips||p.watchVods)&&this.clock()>=this.next){
   this.next=this.clock()+300000;
   const elapsed=this.clock()-(this.db.last||this.clock());
   try{await this.sync(elapsed>7*day?30:7,this.clock(),true)}
   catch(e){this.status='Automatic check failed. '+(e.code?'Check storage.':e.message)}
  }
  await this.process();
 }
 async process(){
  if(this.current||this.db.paused||this.closed||!connected(this.bot))return;
  const job=this.db.jobs.find(j=>j.state==='queued');
  if(!job)return;
  const prefs=job.quick?{...this.db.prefs,shortLimit:job.kind==='vod'?10:1,story:'off'}:this.db.prefs;
  const runID=this.bot.run,uid=this.bot.uid;
  const controller=new AbortController(),signal=controller.signal;
  const active=()=>check(!signal.aborted&&connected(this.bot)&&this.bot.run===runID&&this.bot.uid===uid,'Session changed. Retry after signing in.');
  this.current=job;this.cancel=controller;
  job.state='working';this.progress='Checking local tools';
  let staging;
  try{
   this.save();this.health=await this.tools();active();
   const file=this.file(job);
   check(this.health.model&&this.health.ffmpeg&&this.health.ffprobe,'Run Check tools and finish setup.');
   const speech=prefs.speech?path.join(this.home,'Speech'):null;
   check(!speech||regular(path.join(speech,'model.bin')),'Set up the local speech model or turn speech off.');
   check(job.kind!=='clip'||prefs.shortLimit>0,'Enable at least one Short.');
   check(this.free(this.home)>5*gig,'Leave at least 5 GB free for editing.');
   if(!regular(file)){
    check(!fs.existsSync(file),'Source is not a regular file.');
    check(this.free(this.home)>5*gig+job.duration*1500000,'Not enough free space for the estimated download plus 5 GB for editing.');
    staging=fs.mkdtempSync(path.join(this.sources,'.incoming-'));
    const tmp=path.join(staging,'media.mp4');
    this.progress='Downloading from Twitch';
    if(job.kind==='clip'){
     check(prefs.access&&canDownload(this.bot),'Enable clip downloads and reconnect Twitch first.');
     await this.clip(this.bot,job,tmp,signal,this.fetcher);
    }else{
     check(this.health.ytdlp,'Install yt-dlp for public VODs.');
     await this.vod(this.bot,job,staging,signal,this.fetcher);
    }
    active();
    check(regular(tmp),'No usable public media. Retry or use a creator download.');
    await this.verify(tmp,job.duration);active();
    fs.linkSync(tmp,file);
   }
   const duration=await this.verify(file,job.duration);active();
   check(this.free(this.home)>5*gig,'Leave at least 5 GB free for editing.');
   this.progress='Preparing local edit';
   const focus=job.focus.map(m=>({...m,end:Math.min(duration,m.end)})).filter(m=>m.end-m.start>=3);
   const feedback=prefs.useReviews&&prefs.shortLimit?forEdit(this.db.picks,job):null;
   const result=await this.render({home:this.home,file,focus,options:{feedback,publicReels:prefs.prioritize&&prefs.publicReels&&prefs.shortLimit>0,reels:prefs.prioritize&&prefs.shortLimit?reelWeights(this.db.reels):[],timing:prefs.prioritize&&prefs.outside&&prefs.shortLimit?(this.db.timing||[]):null,references:prefs.prioritize&&prefs.shortLimit?fit(this.db.analytics):null,kind:job.kind,quick:!!job.quick,shortLimit:prefs.shortLimit,story:prefs.story,minScore:prefs.minScore,textMode:prefs.textMode,speech}},signal,s=>this.progress=tidy(s,120));
   check(/^[a-f0-9]{24}$/.test(result.id)&&Number.isInteger(result.count),'Invalid draft result.');
   job.result=result;job.state='done';job.error='';
  }catch(e){
   job.state='failed';job.error=signal.aborted?'Stopped. Retry when ready.':e.code?'Local file unavailable. Check free space and permissions.':tidy(e.message,160);
  }finally{
   if(staging)try{fs.rmSync(staging,{recursive:true,force:true})}catch{}
   this.progress='';this.current=null;this.cancel=null;this.save();
  }
 }
 async handle(a){
  check(!this.readonly||a.op==='view','Editor history is unavailable.');
  const db=this.db;
  if(a.op==='view')return this.view();
  if(a.op==='inspect'||a.op==='rate'||a.op==='clearPicks'){
   const job=db.jobs.find(j=>j.key===a.key);
   if(a.op!=='inspect')update(this,job,a);
   return a.op==='clearPicks'?this.view():{...this.view(),panel:inspect(this,job)};
  }
  if(a.op==='links'){
   const receipt=await this.fromLinks(a.links);
   if(this.background&&receipt.added)void this.process().catch(()=>{this.status='Check editor storage.'});
   return {...this.view(),receipt};
  }
  if(['analytics','forgetAnalytics','addTiming','removeTiming','saveReel','removeReel'].includes(a.op)){
   const previous=this.db;
   const next={...db};
   if(a.op==='analytics')next.analytics=importAnalytics(a.csv);
   else if(a.op==='forgetAnalytics')delete next.analytics;
   else if(a.op==='saveReel'||a.op==='removeReel'){
    const rows=[...(db.reels||[])];
    if(a.op==='saveReel'){
     const row=reelRow(a.row);
     const pos=rows.findIndex(r=>r.code===row.code);
     if(pos===-1)rows.push(row);else rows[pos]=row;
     check(rows.length<=50,'Remove a Reel before adding another.');
    }else{
     const pos=rows.findIndex(r=>r.code===a.code);
     check(pos>=0,'Reel already removed.');
     rows.splice(pos,1);
    }
    next.reels=rows;
   }
   else{
    const row=validateTiming(a.row);
    const timing=[...(db.timing||[])];
    const pos=timing.findIndex(x=>x.pattern===row.pattern&&x.seconds===row.seconds&&x.payoff===row.payoff);
    if(a.op==='addTiming'){
     check(pos===-1,'This timing is already saved.');
     check(timing.length<20,'Remove an example before adding another.');
     timing.push(row);
    }else{
     check(pos!==-1,'This timing is no longer saved.');
     timing.splice(pos,1);
    }
    next.timing=timing;
   }
   this.db=next;
   try{this.save()}catch(error){this.db=previous;throw error}
   return this.view();
  }
  if(a.op==='settings'){
   const p=checked(a.prefs);
   if(p.watchClips&&!db.prefs.watchClips)db.since.clip=this.clock();
   if(p.watchVods&&!db.prefs.watchVods)db.since.vod=this.clock();
   db.prefs=p;this.next=0;this.save();
  }else if(a.op==='tools')this.health=await this.tools();
  else if(a.op==='sync'){
   const end=a.end?Date.parse(a.end+'T23:59:59.999Z'):this.clock();
   check(!a.end||/^\d{4}-\d\d-\d\d$/.test(a.end),'Choose a date.');
   await this.sync(a.days,Math.min(end,this.clock()));
  }else if(a.op==='queue'){
   check(connected(this.bot)&&Array.isArray(a.keys)&&a.keys.length>0&&a.keys.length<=50,'Sign in and select 1 to 50 items.');
   const selected=[...new Set(a.keys)].map(k=>this.rows.find(v=>v.key===k));
   check(selected.every(Boolean),'Refresh the list first.');
   check(!selected.some(v=>v.kind==='clip')||db.prefs.access&&canDownload(this.bot)&&db.prefs.shortLimit>0,'Enable clip downloads, sign in again and select at least one Short.');
   for(const row of selected)this.add(row,this.rows);
   this.save();
  }else if(a.op==='pause'){
   check(typeof a.value==='boolean','Choose Pause or Resume.');
   db.paused=a.value;this.save();
  }else if(a.op==='stop'){this.cancel?.abort()}
  else if(a.op==='sources'||a.op==='highlights'||a.op==='shorts'){
   fs.mkdirSync(this.sources,{recursive:true});
   this.open(a.op==='sources'?this.sources:path.join(base,a.op==='shorts'?'Shorts.html':'Studio.html'));
  }else{
   const job=db.jobs.find(j=>j.key===a.key);check(job,'Unknown edit.');
   if(a.op==='review'&&job.result){
    const file=path.join(this.home,'Drafts',owner,job.result.id,'Review.html');
    check(regular(file),'The review file is missing.');this.open(file);
   }else if(a.op==='retry'&&['done','failed','cancelled'].includes(job.state)){
    job.state='queued';job.error='';this.save();
   }else if(a.op==='cancel'&&job.state==='queued'){
    job.state='cancelled';this.save();
   }else throw Error('Unavailable action.');
  }
  if(this.background&&['queue','retry','pause','settings'].includes(a.op))void this.tick().catch(()=>{this.status='Check editor storage.'});
  return this.view();
 }
}
