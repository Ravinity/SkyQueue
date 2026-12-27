const el=id=>document.getElementById(id);
const txt=(id,v)=>el(id).textContent=v;
const make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
const chosen=new Set();
let state,busy=false,limit=30,initialized=false,lastList='',lastJobs='';
function updateLinks(){
 const lines=el('links').value.trim().split(/\s+/).filter(Boolean);
 const enabled=!!state?.connected;
 el('make').disabled=!enabled||busy||lines.length===0||lines.length>10;
 txt('linkHint',!enabled?'Sign in through Accounts first.':lines.length>10?'Use up to 10 links.':
  state.paused?'Queue paused. Resume when ready.':lines.length>1?lines.length+' links · clips only':'Only strong moments make the cut.');
}
function updateCount(){
 updateLinks();
 const sum=state.items.filter(x=>chosen.has(x.key)).reduce((n,x)=>n+x.duration,0);
 txt('selection',chosen.size+' selected · '+Math.ceil(sum/60)+' min of footage');
 el('queue').disabled=busy||!state.connected||!chosen.size;
}
function drawList(){
 const {items,jobs}=state;
 const known=new Set(jobs.map(x=>x.key));
 el('filters').hidden=el('picked').hidden=!items.length;
 const kind=el('kind').value,q=el('query').value.toLowerCase().trim();
 const view=items.filter(x=>(kind==='all'||kind===x.kind)&&x.title.toLowerCase().includes(q));
 const picks=el('picks');picks.replaceChildren();
 if(!view.length){
  const hint=make('p',!state.connected?'Connect SkyraStyles in Accounts to load Twitch.':!items.length?'Choose a date range and look for past broadcasts and clips.':'No matching titles.');
  hint.className='note';picks.append(hint);
 }
 for(const x of view.slice(0,limit)){
  const r=make('label'),b=make('input'),body=make('div');
  r.className='record';b.type='checkbox';b.disabled=known.has(x.key)||!state.connected||x.kind==='clip'&&(!state.authorized||!state.prefs.access);
  if(b.disabled)chosen.delete(x.key);
  b.checked=chosen.has(x.key);
  b.onchange=()=>{
   if(b.checked&&chosen.size>=50){b.checked=false;txt('message','Select up to 50 at a time.');return}
   b.checked?chosen.add(x.key):chosen.delete(x.key);updateCount();
  };
  const length=x.duration<90?Math.round(x.duration)+' s':Math.round(x.duration/60)+' min';
  const suffix=known.has(x.key)?' · In queue history':b.disabled&&x.kind==='clip'?' · Connect clip access':'';
  body.append(make('b',x.title),make('small',[x.kind==='clip'?'Clip':'VOD',new Date(x.at).toLocaleDateString(),length,x.views+' views'].join(' · ')+suffix));
  r.append(b,body);picks.append(r);
 }
 el('more').hidden=view.length<=limit;updateCount();
}
function drawJobs(){
 const box=el('jobs');box.replaceChildren();
 if(!state.jobs.length)box.append(make('p','Your first edit will appear here.'));
 for(const j of state.jobs){
  const row=make('div'),body=make('div'),buttons=make('div');
  row.className='record';buttons.className='row';
  const status=j.state==='done'?j.count?j.count+' draft'+(j.count===1?'':'s'):'No strong moment found':j.state;
  const type=j.quick?(j.kind==='vod'?'Quick scan · up to 10 Shorts':'Clip → Short'):'Full scan';
  body.append(make('b',j.title),make('small',type+' · '+status+' · '+j.source));
  if(j.hintWarning)body.append(make('small','Twitch clip hints were unavailable. Other scan signals still apply.'));
  if(j.error){const err=make('small',j.error);err.className='problem';body.append(err)}
  function action(op,title){
   const button=make('button',title);button.onclick=()=>send(op,{key:j.key});buttons.append(button);
  }
  if(j.review)action('review','Review');
  if(j.state==='working')action('stop','Stop');
  else if(j.state==='queued')action('cancel','Cancel');
  else action('retry',j.state==='done'?'Edit again':'Retry');
  row.append(body,buttons);box.append(row);
 }
}
const labels={reversal:'Apparent win turns around',reveal:'Surprise or discovery',contrast:'Side-by-side comparison',question:'Question',anticipation:'Countdown or wait',defeat:'Loss',finish:'Close win',mishap:'Accident or mistake',demonstration:'Tip with a result'};
let shownReels='';
function drawReels({timingGuide,reels=[],activeReels=0}){
 if(!timingGuide)return;
 const options=el('reelPattern');
 if(!options.options.length)for(const pattern of timingGuide.patterns)options.add(new Option(labels[pattern],pattern));
 const key=JSON.stringify([reels,activeReels]);
 if(shownReels===key)return;
 shownReels=key;
 txt('reelCount',reels.length+' of 50 saved · '+(reels.length<3?'Add at least three Reels to compare results.':activeReels+' above average. Only your Reels are compared here.'));
 const list=el('reelList');list.replaceChildren();
 for(const r of reels){
  const line=make('div'),link=make('a',labels[r.pattern]+' · '+r.payoff+'s into '+r.seconds+'s · '+r.code);
  line.className='record spread';link.target='_blank';link.rel='noopener noreferrer';
  link.href='https://www.instagram.com/reel/'+r.code+'/';
  const button=make('button','Remove');button.setAttribute('aria-label','Remove Reel '+r.code);
  button.onclick=()=>send('removeReel',{code:r.code});
  line.append(link,button);list.append(line);
 }
}
let shownTimings='';
function drawTimings({timingGuide,timing=[]}){
 if(!timingGuide)return;
 const options=el('pattern');
 if(!options.options.length)for(const pattern of timingGuide.patterns)options.add(new Option(labels[pattern],pattern));
 const key=JSON.stringify(timing);
 if(key===shownTimings)return;
 shownTimings=key;
 txt('exampleCount',timingGuide.count+' built in · '+timing.length+' of 20 saved on this PC');
 const box=el('timings');box.replaceChildren();
 for(const row of timing){
  const line=make('div'),button=make('button','Remove');
  line.className='record spread';
  const desc=labels[row.pattern]+' · '+row.payoff+'s into '+row.seconds+'s';
  button.setAttribute('aria-label','Remove '+desc);
  button.onclick=()=>send('removeTiming',{row});
  line.append(make('span',desc),button);box.append(line);
 }
}
function draw(){
 const s=state;
 if(!initialized){
  for(const [k,v] of Object.entries(s.prefs))if(typeof v==='boolean')el(k).checked=v;else el(k).value=v;
  initialized=true;
 }
 if(s.learning){
  drawTimings(s.learning);drawReels(s.learning);
  el('outside').disabled=!el('prioritize').checked;
  const {total,asOf,eligible,references,imported,source}=s.learning;
  txt('priorityState',s.prefs.prioritize?'Top Shorts priority on · '+references+' reference hits'+(s.prefs.outside?' · outside timing on':' · my examples only')+(imported?' · local metrics applied':'')+(s.learning.activeReels?' · Instagram on':''):'Top Shorts priority off');
  txt('snapshot',total+' public Shorts as of '+asOf+' · '+eligible+' compared · '+references+' reviewed hits. '+(imported?imported+' local rows using '+source+'.':'Using public views.'));
  el('clearMetrics').hidden=!imported;
  el('loadMetrics').disabled=busy||!el('tableFile').files.length;
 }
 if(s.prefs.access&&!s.authorized&&!el('saved').textContent)txt('saved','Connect in Accounts to approve downloads.');
 txt('connection',s.connected?'SkyraStyles · Accounts':'Sign in with Twitch →');
 txt('syncState',s.checking?'Looking on Twitch…':s.status);
 const watching=s.prefs.watchClips||s.prefs.watchVods;
 txt('mode',s.paused?'Paused':!watching?'Manual':!s.connected||s.prefs.watchClips&&!s.authorized?'Sign in needed':'Watching');
 txt('progress',s.progress||(!s.connected?'Sign in to run the queue.':s.paused?'Queue paused.':''));
 txt('pause',s.paused?'Resume queue':'Pause queue');
 el('sync').disabled=!s.connected||busy||s.checking;
 if(s.tools)txt('tools',[['ffmpeg','FFmpeg'],['ffprobe','FFprobe'],['ytdlp','yt-dlp for VODs'],['model','Ollama + Qwen']].map(([k,n])=>(s.tools[k]?'✓ ':'Missing ')+n).join('  ·  '));
 const jobs=JSON.stringify(s.jobs),list=JSON.stringify([s.connected,s.authorized,s.prefs.access,s.items,s.jobs.map(j=>j.key)]);
 if(list!==lastList){drawList();lastList=list}
 if(jobs!==lastJobs){drawJobs();lastJobs=jobs}
 updateCount();
}
let order=0;
async function send(op,values={}){
 if(busy)return;
 const id=++order;
 if(op==='links'){
  busy=true;updateLinks();el('links').readOnly=true;
  txt('make','Checking…');txt('receipt','Checking the links on Twitch…');
 }
 if(op!=='view'){busy=true;txt('message','');if(op==='sync')txt('syncState','Looking on Twitch…')}
 try{
  const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Sky':'1'},body:JSON.stringify({type:'editor',op,...values})});
  const v=await r.json();if(id!==order)return;
  if(!r.ok)throw Error(v.error||'Try again.');
  state=v;
  if(op==='links'){
   const {added,existing,overlap}=state.receipt;
   const parts=[];
   if(added)parts.push(added+(added===1?' source added.':' sources added.'));
   if(existing)parts.push(existing+' already in the queue or history.');
   if(overlap)parts.push(overlap+' overlapping clips skipped.');
   parts.push(state.paused?'Select Resume queue to start.':'Check Draft queue below. Choose Review when ready.');
   txt('receipt',parts.join(' '));el('links').value='';
  }
  if(op==='saveReel'||op==='removeReel'){
   txt('reelStatus',op==='saveReel'?'Saved on this PC.'+(state.prefs.prioritize?'':' Enable top Shorts priority to use Reels.'):'Reel removed.');
   if(op==='saveReel')el('reelForm').reset();
  }
  if(op==='addTiming'||op==='removeTiming'){
   txt('timingStatus',op==='removeTiming'?'Timing removed.':'Timing saved on this PC.'+(state.prefs.prioritize&&state.prefs.outside?'':' Enable both priority and outside timing to use it.'));
   if(op==='addTiming')el('timingForm').reset();
  }
  if(op==='analytics'||op==='forgetAnalytics'){
   txt('metricStatus',op==='analytics'?state.learning.imported+' matching Shorts saved on this PC.':'Imported numbers removed.');
   el('tableFile').value='';
  }
  if(op==='queue'||op==='sync'){chosen.clear();limit=30;lastList=''}
  if(op==='settings')txt('saved',state.prefs.access&&!state.authorized?'Saved. Sign in again in Accounts to allow downloads.':'Saved');
 }catch(e){if(id===order){if(op==='links')txt('receipt','');txt(['saveReel','removeReel'].includes(op)?'reelStatus':['addTiming','removeTiming'].includes(op)?'timingStatus':['analytics','forgetAnalytics'].includes(op)?'metricStatus':'message',e.message)}}
 finally{if(id===order){busy=false;if(op==='links'){el('links').readOnly=false;txt('make','Make Shorts')}if(state)draw()}}
}
el('links').oninput=()=>{txt('receipt','');txt('message','');updateLinks()};
el('batch').onsubmit=e=>{e.preventDefault();if(!el('make').disabled)send('links',{links:el('links').value.trim()})};
el('preferences').onsubmit=e=>{
 e.preventDefault();if(!state)return;
 const prefs={};for(const [k,v] of Object.entries(state.prefs))prefs[k]=typeof v==='boolean'?el(k).checked:typeof v==='number'?el(k).valueAsNumber:el(k).value;
 send('settings',{prefs});
};
el('preferences').oninput=()=>{el('outside').disabled=!el('prioritize').checked;txt('saved','Unsaved changes')};
el('reelForm').onsubmit=e=>{
 e.preventDefault();
 const number=id=>el(id).value===''?null:el(id).valueAsNumber;
 send('saveReel',{row:{owner:el('reelOwner').checked?'skyrastyles':'',url:el('reelUrl').value,pattern:el('reelPattern').value,
  seconds:number('reelLength'),payoff:number('reelPayoff'),views:number('reelViews'),
  shares:number('reelShares'),saves:number('reelSaves'),watch:number('reelWatch')}});
};
el('timingForm').onsubmit=e=>{
 e.preventDefault();
 send('addTiming',{row:{pattern:el('pattern').value,seconds:el('lengthSec').valueAsNumber,payoff:el('payoffSec').valueAsNumber}});
};
el('tableFile').onchange=()=>{txt('metricStatus','');el('loadMetrics').disabled=!el('tableFile').files.length};
el('loadMetrics').onclick=async()=>{
 const file=el('tableFile').files[0];
 if(!file||busy)return;
 try{
  if(file.size>200000)throw Error();
  const csv=await file.text();
  if(JSON.stringify(csv).length>98000)throw Error();
  await send('analytics',{csv});
 }catch{txt('metricStatus','Choose a smaller CSV. Keep only the Shorts rows and the columns listed above.')}
};
el('clearMetrics').onclick=()=>send('forgetAnalytics');
el('until').max=new Date().toISOString().slice(0,10);
el('sync').onclick=()=>send('sync',{days:Number(el('days').value),end:el('until').value});
for(const k of ['kind','query'])el(k).oninput=()=>{limit=30;if(state)drawList()};
el('more').onclick=()=>{limit+=30;drawList()};
el('queue').onclick=()=>send('queue',{keys:[...chosen]});
el('pause').onclick=()=>{if(state)send('pause',{value:!state.paused})};
for(const b of document.querySelectorAll('[data-op]'))b.onclick=()=>send(b.dataset.op);
await send('view');
setInterval(()=>{if(!document.hidden)void send('view')},3500);
