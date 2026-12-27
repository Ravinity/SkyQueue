import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {check,tidy,parseSrt} from './director.mjs';
export const run=(app,args,cwd)=>execFileSync(app,args,{cwd,windowsHide:true,maxBuffer:16e6,timeout:14400000,stdio:['ignore','pipe','pipe']});
const ff=(args,cwd)=>run('ffmpeg',['-nostdin','-loglevel','error','-hide_banner','-n',...args],cwd);
export function probe(file){
 const info=JSON.parse(run('ffprobe',['-v','error','-of','json','-show_streams','-show_format','-protocol_whitelist','file,pipe',file]));
 let video=info.streams.find(x=>x.codec_type==='video'&&!x.disposition?.attached_pic);
 const duration=Number(info.format.duration);
 check(video&&duration>=3&&duration<86400,'Expected a completed video between 3 seconds and 24 hours.');
 const [n,d]=video.avg_frame_rate.split('/').map(Number);
 return {duration,audio:info.streams.some(x=>x.codec_type==='audio'),fps:n/d>45?60:30,width:video.width,height:video.height};
}
const input=(source,start,end)=>['-ss',String(start),'-t',String(end-start),'-protocol_whitelist','file,pipe','-i',source];
export function contact(source,lo,hi,step){
 // Round the last partial interval up, then pad to at most 30 frames.
 const filter='fps=fps=1/'+step+':round=up:start_time=0,scale=320:180:force_original_aspect_ratio=decrease,pad=320:180:(ow-iw)/2:(oh-ih)/2,setsar=1,tile=6x5';
 const bytes=ff([...input(source,lo,hi),'-vf',filter,'-frames:v','1','-c:v','mjpeg','-q:v','3','-f','image2pipe','pipe:1']);
 check(bytes.length>100,'No video frames in the sampled window.');return bytes;
}
export function cameraSheet(file,lo,hi){
 const vf='fps=1:round=up:start_time=0,scale=640:360,setsar=1,tile=2x2';
 const bytes=ff([...input(file,lo,hi),'-vf',vf,'-frames:v','1','-c:v','mjpeg','-q:v','3','-f','image2pipe','pipe:1']);
 check(bytes.length>100,'No frames for camera detection.');return bytes;
}
export function transcript(file,subtitle,p,info,work){
 if(subtitle)return parseSrt(fs.readFileSync(subtitle,'utf8'));
 if(!p.transcription||!info.audio)return [];
 const model=path.resolve(p.transcription.directory);
 check(fs.statSync(model).isDirectory(),'Expected a local faster-whisper model directory.');
 const track=p.transcription.track??0;
 check(Number.isInteger(track)&&track>=0&&track<=15,'Invalid speech track.');
 try{
  ff(['-protocol_whitelist','file,pipe','-i',file,'-map','0:a:'+track,'-vn','-ac','1','-ar','16000','-c:a','pcm_s16le','-rf64','auto','speech.wav'],work);
  run(process.platform==='win32'?'python':'python3',[fileURLToPath(new URL('speech.py',import.meta.url)),model,p.transcription.device==='cuda'?'cuda':'cpu'],work);
  return parseSrt(fs.readFileSync(path.join(work,'speech.srt'),'utf8'));
 }finally{for(const f of ['speech.wav','speech.srt'])fs.rmSync(path.join(work,f),{force:true})}
}
function t(n){const cs=Math.round(n*100);return Math.floor(cs/360000)+':'+[Math.floor(cs/6000)%60,Math.floor(cs/100)%60].map(n=>String(n).padStart(2,'0')).join(':')+'.'+String(cs%100).padStart(2,'0')}
function line(text){
 const words=tidy(text,70).split(' ');const lines=[''];
 for(const w of words){
  if((lines.at(-1)+' '+w).length>25&&lines.at(-1))lines.push(w);else lines[lines.length-1]=(lines.at(-1)+' '+w).trim();
 }return lines.join('\\N');
}
export function captions(v,cues,p){
 const dur=v.end-v.start;
 let doc='[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\nWrapStyle: 0\nScaledBorderAndShadow: yes\n[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\n';
 doc+='Style: Top,Arial,68,&H00FFFFFF,&H00FFFFFF,&H00100E14,&H60000000,-1,0,0,0,100,100,0,0,1,6,1,8,72,96,'+(v.tracking?.runs?.length||p.camera?535:360)+',1\n';
 doc+='Style: Phrase,Arial,64,&H00FFFFFF,&H00FFFFFF,&H00161024,&H70000000,-1,0,0,0,100,100,0,0,1,6,1,2,70,115,245,1\n';
 doc+='[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n';
 const add=(a,b,name,s)=>{if(b-a>.15&&s)doc+='Dialogue: 0,'+t(a)+','+t(b)+','+name+',,0,0,0,,'+line(s)+'\n'};
 // Small preview frames show a persistent premise through much of the bear
 // sequence. A readable title may also clear before the final turn.
 const stop=Math.min(dur,Math.max(2.5,Math.min(18,v.payoff-v.start)));
 if(p.textMode!=='none')add(0,stop,'Top',v.hook);
 if(p.textMode!=='dialogue')return doc;
 let last=0;
 for(const c of cues.filter(x=>x.start>=v.start&&x.end<=v.end)){
  const start=Math.max(last,c.start-v.start,0),end=Math.min(dur,c.end-v.start);
  if(end-start<.25)continue;
  const words=c.text.split(/\s+/),n=Math.ceil(words.length/7),count=Math.ceil(words.length/n);
  for(let j=0;j<words.length;j+=count){
   const from=start+(end-start)*j/words.length,to=start+(end-start)*Math.min(words.length,j+count)/words.length;
   add(from,to,'Phrase',words.slice(j,j+count).join(' '));
  }
  last=end;
 }
 return doc;
}
const common=['-map','[out]','-map','0:a:0?','-map_metadata','-1','-map_chapters','-1','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart'];
export function vertical(p,v,h){
 const w=h*9/16;
 const end='setsar=1,ass=title.ass,scale='+w+':'+h+',format=yuv420p[out]';
 const runs=v.tracking?.runs??(p.camera?[{start:0,end:v.end-v.start,box:p.camera}]:[]);
 const base='[bg]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=15:2,eq=brightness=-0.18,scale=1080:1920[b];';
 if(!runs.length)return '[0:v]split[bg][g];'+base+'[g]scale=1080:1920:force_original_aspect_ratio=decrease[fg];[b][fg]overlay=(W-w)/2:(H-h)/2,'+end;
 // Keep the entire gameplay canvas in view. During camera moves the inset
 // disappears instead of sweeping across the game or covering another region.
 const pop=v.focus==='camera'&&p.reactionCut===true&&v.end-v.payoff>.55;
 const after=+(v.payoff-v.start+.20).toFixed(3),until=+Math.min(v.end-v.start,v.payoff-v.start+1.55).toFixed(3);
 const groups=new Map();
 function addLayer(l){
  if(l.stop<=l.start)return;
  const key=l.box.join(',')+(l.large?'L':'S');
  if(!groups.has(key))groups.set(key,{box:l.box,large:l.large,intervals:[]});
  groups.get(key).intervals.push('gte(t,'+l.start.toFixed(3)+')*lt(t,'+l.stop.toFixed(3)+')');
 }
 for(const {start,end:stop,box} of runs){
  if(pop&&start<until&&stop>after){
   if(start<after)addLayer({start,stop:after,box});
   addLayer({start:Math.max(start,after),stop:Math.min(stop,until),box,large:true});
   if(stop>until)addLayer({start:until,stop,box});
  }else addLayer({start,stop,box});
 }
 const layers=Array.from(groups.values());
 const taps=layers.map((_,i)=>'[c'+i+']').join('');
 let graph='[0:v]split='+(layers.length+2)+'[bg][g]'+taps+';'+base+
  '[g]scale=1080:720:force_original_aspect_ratio=decrease[fg];[b][fg]overlay=(W-w)/2:795+(720-h)/2[g0];';
 for(const [i,l] of layers.entries()){
  const [x,y,cw,ch]=l.box.map(n=>Number(n.toFixed(6)));
  const crop='crop=trunc(iw*'+cw+'/2)*2:trunc(ih*'+ch+'/2)*2:iw*'+x+':ih*'+y;
  const place=l.large?'(W-w)/2':x>.5?'W-w-40':'40';
  const enabled=l.intervals.join('+');
  graph+='[c'+i+']'+crop+',scale='+(l.large?'970:505':'520:375')+':force_original_aspect_ratio=decrease[m'+i+'];';
  graph+='[g'+i+'][m'+i+']overlay='+place+":(535-h)/2:enable='"+enabled+"'"+(i===layers.length-1?','+end:'[g'+(i+1)+'];');
 }
 return graph;
}
export function render(file,dir,p,plan,cues,info,preview=false){
 const out=[];let n=0;
 function validate(name,seconds,vertical){
  const stat=probe(path.join(dir,name));
  check(Math.abs(stat.duration-seconds)<1.0&&stat.audio===info.audio&&Math.abs(stat.width/stat.height-(vertical?9/16:16/9))<.01,'Unexpected duration, audio or layout in '+name);
 }
 for(const v of plan.shorts){
  const name='short-'+(++n)+'.mp4';
  fs.writeFileSync(path.join(dir,'title.ass'),captions(v,cues,p));
  ff([...input(file,v.start,v.end),'-filter_complex',vertical(p,v,preview?640:1920),...common,'-r',String(info.fps),name],dir);
  validate(name,v.end-v.start,true);
  out.push({file:name,title:v.hook,cuts:[v],kind:'short'});
 }
 fs.rmSync(path.join(dir,'title.ass'),{force:true});
 if(plan.story){
  const size=preview?'640:360':'1920:1080';
  const clips=plan.story.cuts.map((v,i)=>{
   const name='scene'+i+'.mp4';
   ff([...input(file,v.start,v.end),'-filter_complex','[0:v]scale='+size+':force_original_aspect_ratio=decrease,pad='+size+':(ow-iw)/2:(oh-ih)/2,setsar=1[out]',...common,'-r',String(info.fps),name],dir);return name;
  });
  fs.writeFileSync(path.join(dir,'list.txt'),clips.map(x=>'file '+x+'\n').join(''));
  ff(['-f','concat','-safe','1','-i','list.txt','-c','copy','-movflags','+faststart','story.mp4'],dir);
  validate('story.mp4',plan.story.cuts.reduce((a,v)=>a+v.end-v.start,0),false);
  for(const f of [...clips,'list.txt'])fs.unlinkSync(path.join(dir,f));
  out.push({file:'story.mp4',kind:'story',...plan.story});
 }
 return out;
}

// Downmix to one RMS value per second. These are seek hints, never evidence of a good clip.
// On silent media or a reduced FFmpeg build the normal time-spread sampler still works.
export function audioChanges(source){
 const filter='aresample=8000,aformat=channel_layouts=mono,asetnsamples=n=8000:p=0,astats=metadata=1:reset=1:measure_perchannel=none:measure_overall=RMS_level,ametadata=mode=print:key=lavfi.astats.Overall.RMS_level:file=-';
 try{
  const bytes=ff(['-protocol_whitelist','file,pipe','-i',source,'-map','0:a:0','-vn','-af',filter,'-f','null','-']);
  const values=[...bytes.toString().matchAll(/lavfi\.astats\.Overall\.RMS_level=([^\r\n]+)/g)].map(m=>Math.max(-65,Math.min(0,Number.isFinite(Number(m[1]))?Number(m[1]):-65)));
  const avg=(a,b)=>values.slice(a,b).reduce((n,x)=>n+x,0)/(b-a);
  const hints=[];
  for(let i=9;i+6<values.length;i+=2){
   const before=avg(i-9,i-2),now=avg(i,i+2),after=avg(i+3,i+6);
   if(now<-45||before<-60)continue;
   const shift=Math.min(18,now-before)+Math.min(10,now-after)/2;
   if(shift>=6)hints.push({at:i,shift});
  }
  return hints.sort((a,b)=>b.shift-a.shift||a.at-b.at);
 }catch{return []}
}
