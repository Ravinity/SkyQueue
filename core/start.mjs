import {checkedLook,defaultLook} from './web/palette.mjs';
import {remoteHandler,resolveDelegate,isUpdate,completionNotice} from './remote.mjs';
import {Modules,suiteDefaults,settings} from './modules.mjs';
import {ObsVault,AutoArm} from './obsauto.mjs';
import {RaidWatcher} from './raid.mjs';
import {control,connect} from './effects.mjs';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {defaultPermissions,validatedPermissions,fresh,command,action,advance,roles,described,features,announcement} from './engine.mjs';
import {handoff,consume,reconnect} from './resume.mjs';
import {Updates,version} from './updates.mjs';
import {AutoQueue} from './spotify.mjs';
import {Onboard,validId} from './onboard.mjs';
import {Twitch} from './twitch.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const installed=fs.existsSync(path.join(root,'installed.json'));
const data=process.env.SKY_TEST_DIR||(installed?path.resolve(root,'../Data'):root);
const setup=installed?JSON.parse(fs.readFileSync(path.join(root,'installed.json'),'utf8').replace(/^\uFEFF/,'')):{};
const music=path.join(data,'music'),store=path.join(data,'session.json');
fs.mkdirSync(music,{recursive:true});
const s=fs.existsSync(store)?JSON.parse(fs.readFileSync(store,'utf8')):fresh();
if(s.current?.file)s.paused=true;
s.cfg.control='custom';
s.cfg.permissions=s.cfg.permissions===undefined?defaultPermissions():validatedPermissions(s.cfg.permissions);
const migrateModDefaults=false;
if(migrateModDefaults&&s.cfg.permissions.version===0&&!s.cfg.suite){
 const rav=s.cfg.permissions.people.find(x=>x.login==='ravinity_');
 if(rav)Object.assign(rav.rights,{open:true,close:true});
}
s.cfg.explicitAccess??='none';s.cfg.unratedAccess??='none';
if(!s.cfg.client&&setup.twitch)s.cfg.client=validId('twitch',setup.twitch);
if(!s.cfg.spotify&&setup.spotify)s.cfg.spotify=validId('spotify',setup.spotify);
s.cfg.features={...features,...s.cfg.features};s.cfg.votes=0;s.votes=[];
s.cfg.artistMinutes??=0;s.cfg.matchVersions??=false;
s.cfg.suite={...suiteDefaults(),...s.cfg.suite};
if(!s.cfg.suite.clipsMigrated21){
 s.cfg.suite.clips=true;
 s.cfg.suite.clipsMigrated21=true;
}
if(['!highlight','!starthighlight','!stophighlight','!skyupdate','!clip','!tts','!songcommands','!save','!like','!addtolibrary'].includes(s.cfg.alias))s.cfg.alias='!ssr';
s.look??={...defaultLook};
let notice=null,stream=null,checking=false;
let files=[],events=[],warning='',timer,player={};
const scan=()=>{files=fs.readdirSync(music,{withFileTypes:true}).filter(d=>d.isFile()&&/\.(mp3|wav|ogg|flac)$/i.test(d.name)).map(({name})=>({name,title:path.parse(name).name})).sort((a,b)=>a.name.localeCompare(b.name))};
scan();
function save(){
  clearTimeout(timer);timer=null;
  try{fs.writeFileSync(store+'.tmp',JSON.stringify(s),{mode:0o600});fs.renameSync(store+'.tmp',store);warning=''}
  catch{warning='Cannot save. Move this folder somewhere writable.';console.error(warning)}
}
const dirty=()=>{if(!timer)timer=setTimeout(save,150)};
process.on('SIGINT',()=>{save();process.exit()});
process.on('SIGTERM',()=>{save();process.exit()});
function record(w,result){
  if(result){
    events.unshift({user:w.user,role:w.role,result});events.length=Math.min(events.length,12);dirty();
  }
  return result;
}
function chat(w,text,report){
  const open=s.cfg.open;
  const result=command(s,w,text,files,report,!!auto.session);
  if(open&&!s.cfg.open)auto.cancel();
  return record(w,result);
}
function announce(text,kind,requester){
 if(kind==='added'&&s.look.alerts)notice={time:Date.now(),user:requester||''};
 const body=announcement(s.cfg,text,kind);
 if(body)bot.say(body,true);
 return text;
}
const auto=new AutoQueue(s,{save:dirty,channel:()=>bot.view.status==='Connected'?bot.view.login:'',
 announce:(message,kind)=>{record({user:'skyrastyles',role:'host'},message);announce(message,kind)}});
const bot=new Twitch((w,msg,respond)=>{
 const run=bot.run;
 if(isUpdate(msg))return remote(w,msg).then(x=>{if(x&&s.cfg.replies)respond(x,true);return ''});
 const extra=modules.route(w,msg,false,text=>{if(s.cfg.replies&&run===bot.run)respond(text,true)});
 if(extra!==null)return Promise.resolve(extra).then(text=>{
  if(!text||run!==bot.run)return '';
  record(w,text);
  if(s.cfg.replies)respond(text,/^(Clip ready|Highlight started|Highlight marked)/.test(text));
  return '';
 });
 if(!s.cfg.suite.music)return '';

 let posted=false;
 const report=(text,kind)=>{posted=true;return run===bot.run?announce(text,kind,w.user):text};
 const reply=text=>s.cfg.replies&&!posted&&text!=='Request cancelled.'?text:'';
 const live=auto.route(w,msg,text=>{if(s.cfg.replies)respond(text)},report);
 if(live)return live.then(result=>reply(record(w,result)));
 return reply(chat(w,msg,report));
});
bot.owner='skyrastyles';
const modules=new Modules(s,bot,{save:dirty});
const raids=new RaidWatcher(bot);
const vault=new ObsVault(data,bot.owner);
const arm=new AutoArm(bot,raids,vault,()=>s.cfg.suite);

let obsPassword='',fxBusy=false;
async function effects(a){
 const m=s.cfg.suite;
 if(!m.fx||fxBusy||!['test','pause','restore'].includes(a.action))throw Error('Enable TriggerFyre and wait for any active operation.');
 fxBusy=true;
 let obs;
 try{
  const password=typeof a.password==='string'&&a.password?a.password:obsPassword||vault.load(bot.uid,m.obsPort);
  obs=await connect(m.obsPort,password);obsPassword=password;
  const message=await control(obs,m.source,a.action,s.fxRestore,snapshot=>{
   const old=s.fxRestore;s.fxRestore=snapshot;save();
   if(warning){s.fxRestore=old;throw Error('Could not save the restore list.')}
  });
  return {message};
 }finally{obs?.close();fxBusy=false}
}
bot.muted=()=>!s.cfg.replies;
const welcome=new Onboard({bot,auto,state:s,save});
const openBrowser=url=>{if(process.platform==='win32'&&!process.env.SKY_TEST_DIR)execFile('explorer.exe',[url],()=>{})};
const address=p=>'http://127.0.0.1:'+p;
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.flac':'audio/flac'};
function audio(req,res,name){
  if(!files.some(f=>f.name===name))throw Error('Unknown file');
  const file=path.join(music,name),stat=fs.lstatSync(file);
  if(!stat.isFile())throw Error('Invalid file');
  const size=stat.size;
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  const start=range?Number(range[1]):0,end=range?.[2]?Math.min(size-1,Number(range[2])):size-1;
  if(start>end||start>=size){res.writeHead(416);return res.end()}
  res.writeHead(range?206:200,{'Content-Type':types[path.extname(name).toLowerCase()],'Accept-Ranges':'bytes','Content-Length':end-start+1,...(range?{'Content-Range':'bytes '+start+'-'+end+'/'+size}:{})});
  const stream=fs.createReadStream(file,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
}
let practice;
const updates=new Updates();
const installedWindows=!!(installed&&process.platform==='win32'&&!process.env.SKY_TEST_DIR);
const twitchScopes=()=> 'chat:read chat:edit'+(s.cfg.suite.clips?' clips:edit channel:manage:broadcast':'');
const resume=consume(process.env,bot.owner,s.cfg.client,version);
const finished=completionNotice(process.env,bot,resume);
if(installedWindows){
 bot.onConnected=()=>{finished?.();void arm.tick()};
 setInterval(()=>void arm.tick(),4000).unref();
}
function installUpdate(next,allowed,onStart){
 return updates.apply(next,()=>{
  if(allowed&&!allowed()||fxBusy)throw Error('Authorization changed or OBS is busy.');
  save();if(warning)throw Error('Settings could not be backed up. Check free space.');
  return allowed?handoff(bot,auto,next):'';
 },onStart,allowed?next+':'+bot.owner+':'+bot.uid:'').then(()=>handle({type:'quit'}));
}
const remote=remoteHandler({bot,state:s,updates,installed:installedWindows,apply:installUpdate});
const updateView=()=>updates.view(s.cfg.updateChecks!==false);
function scheduledCheck(){if(installedWindows&&s.cfg.updateChecks!==false)void updates.check()}
if(installedWindows){setTimeout(scheduledCheck,1800).unref();setInterval(scheduledCheck,6*3600000).unref()}
let delegateChange=0;
// Request a live indicator only while a dashboard is open. Never infer it from chat.
async function checkLive(){
 const {run,uid}=bot;
 if(checking||bot.view.status!=='Connected'||bot.view.login!==bot.owner||!uid||
    (stream?.run===run&&Date.now()-stream.at<30000))return;
 checking=true;
 try{
  const r=await fetch('https://api.twitch.tv/helix/streams?user_id='+encodeURIComponent(uid),{
   redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+bot.auth.access_token,'Client-Id':bot.client}});
  if(!r.ok)throw Error();
  const found=(await r.json()).data.find(x=>x.user_id===uid&&x.user_login===bot.owner&&x.type==='live');
  stream={run,at:Date.now(),since:found?.started_at||false};
 }catch{stream={run,at:Date.now(),since:null}}finally{checking=false}
}
function handle(a){
  if(a.type==='studio'){
   void checkLive();
   const chat=bot.view.status==='Connected'&&bot.view.login===bot.owner;
   return {look:s.look,chat,alias:s.cfg.alias,spotify:!!auto.session,open:s.cfg.open,raid:arm.view().raidArmed,
    since:chat&&stream?.run===bot.run&&Date.now()-stream.at<50000?stream.since:null,
    obsColor:s.cfg.accent,version,notice:s.cfg.suite.music&&s.look.alerts&&Date.now()-notice?.time<6000?notice?.time:null};
  }
  if(a.type==='appearance'){
   const prev=s.look;
   s.look=checkedLook(a.values,prev.version);save();
   if(warning){s.look=prev;throw Error('Theme not saved. Check free disk space.')}
   if(!s.look.alerts)notice=null;
   return s.look;
  }
  if(a.type==='delegate'){
   if(typeof a.enabled!=='boolean'||a.confirm!==true)throw Error('Confirm update access.');
   const seq=++delegateChange;
   return (a.enabled?resolveDelegate(bot):Promise.resolve(null)).then(id=>{
    if(seq!==delegateChange)throw Error('Access changed. Refresh.');
    const old=s.delegateId;s.delegateId=id;save();
    if(warning){s.delegateId=old;throw Error('Could not save update permissions.')}
    return {ok:true,enabled:!!id};
   });
  }
  const m=s.cfg.suite;
  if(a.type==='suite'){
   const next=settings(m,a.values);
   if(fxBusy||s.fxRestore&&(!next.fx||next.source!==m.source||next.obsPort!==m.obsPort))throw Error('Restore TriggerFyre in the original OBS scene collection first.');
   s.cfg.suite=next;save();
   if(warning){s.cfg.suite=m;throw Error('Could not save settings.')}
   if(next.raidEnd!==m.raidEnd||next.obsPort!==m.obsPort){
    arm.reset();if(installedWindows)void arm.tick();
   }
   if(!next.fx||next.obsPort!==m.obsPort)obsPassword='';
   if(!next.music){auto.stop();welcome.clear();if(s.current?.file)s.paused=true}
   if(next.gap!==m.gap){s.observed=[];if(auto.session)auto.scheduleCheck(100)}
   if(!next.voice&&m.voice)modules.stopVoice();
   if(!next.clips&&m.clips){modules.highlights.cancel();modules.epoch++;modules.abort?.abort()}
   if(m.music&&!next.music||m.clips&&!next.clips||m.voice&&!next.voice)bot.clearReplies();
   save();return {ok:true,values:next};
  }
  if(a.type==='armRaid'){
   if(!m.raidEnd||a.confirm!==true)throw Error('Enable and confirm auto end stream first.');
   if(!installedWindows)throw Error('Saving an OBS password requires the installed Windows app.');
   return arm.configure(a.password||obsPassword).then(()=>{
    obsPassword='';void arm.tick();return {message:'OBS verified. Auto-arm is enabled for this channel.'};
   });
  }
  if(a.type==='forgetOBS'){
   if(a.confirm!==true||fxBusy)throw Error('Confirm removal after any OBS action finishes.');
   arm.reset();obsPassword='';vault.forget();return {ok:true};
  }
  if(a.type==='effects')return effects(a);
  if(a.type==='voiceStop'){modules.stopVoice();return {ok:true}}
  if(a.type==='voiceTest'){
   if(!m.voice)throw Error('Turn on Voice first.');
   if(modules.speech)throw Error('Voice is busy.');void modules.say('SkySuite voice check. You are ready.');return {ok:true};
  }
  if(!m.music&&['spotifyStart','retryDevice','inspectTrack','songControl','next','pause','approve','open'].includes(a.type))throw Error('Turn on Music in SkySuite.');
  if(['quit','connect','disconnect'].includes(a.type)){modules.cancel();arm.reset();obsPassword=''}

  if(a.type==='permissions'){
    const prev=s.cfg.permissions;
    action(s,a,files);save();
    if(warning){s.cfg.permissions=prev;throw Error('Could not save permissions. No changes applied.')}
    return {ok:true,permissions:s.cfg.permissions};
  }
  if(a.type==='updatePreference'){
    if(typeof a.enabled!=='boolean')throw Error('Select an update preference.');
    s.cfg.updateChecks=a.enabled;save();return {ok:true};
  }
  if(a.type==='checkUpdate')return updates.check().then(()=>updateView());
  if(a.type==='applyUpdate'){
    if(!installedWindows||a.confirm!==true)throw Error('Confirm the update on your installed PC.');
    return installUpdate(a.next);
  }
  if(a.type==='welcome')return {...welcome.view(),music:m.music,clips:m.clips,clipReady:bot.scopes.includes('clips:edit'),updates:updateView()};
  if(a.type==='spotifyStart')return welcome.begin(a.client);
  if(a.type==='retryDevice')return welcome.retry();
  if(a.type==='quit'){
    save();bot.stop();auto.stop();welcome.clear();setTimeout(()=>process.exit(0),400);return {ok:true};
  }
  if(a.type==='folder'){
    if(process.platform==='win32'&&!process.env.SKY_TEST_DIR)execFile('explorer.exe',[a.music?music:path.join(root,'Extras')],()=>{});
    return {ok:true};
  }
  if(['connect','disconnect','disarm','reset'].includes(a.type))welcome.clear();
  if(a.type==='songControl'){
    if(!auto.session||bot.view.status!=='Connected'||bot.view.login!=='skyrastyles'||!['!save','!skip','!remove'].includes(a.cmd))throw Error('Connect SkyraStyles and enable Spotify auto-queue.');
    const owner={role:'host',uid:'desk',user:'skyrastyles'};
    return auto.route(owner,a.cmd,undefined,announce).then(message=>({message:record(owner,message)}));
  }
  if(a.type==='player'&&!m.music)return {track:null,paused:true};
  if(a.type==='player'){
    const now=Date.now();
    if(player.key!==a.key&&now-player.time<4500)return {standby:true};
    player={key:a.key,time:now,error:a.error,position:a.position,duration:a.duration,levels:Array.isArray(a.levels)?a.levels.slice(0,16).map(x=>Number.isInteger(x)&&x>=0&&x<=255?x:0):[]};
    if(a.end&&a.end===s.current?.id&&s.current.file&&!s.paused){advance(s);save()}
    return {track:s.current?.file?s.current:null,paused:s.paused,volume:s.cfg.volume};
  }
  if(a.type==='state'&&a.deskVisible)auto.observeDesk();
  if(a.type==='state')return {...s,delegateId:undefined,delegated:!!s.delegateId,observed:undefined,fxRestore:!!s.fxRestore,modules:{...modules.status,...arm.view(),clipReady:bot.scopes.includes('clips:edit')&&bot.view.status==='Connected'},updates:updateView(),auto:auto.view(),usage:undefined,recent:undefined,history:s.history.slice(0,60),historyCount:s.history.length,files,warning,events,twitch:bot.view,player:Date.now()-player.time<4500?player:null};
  if(a.type==='export')return [...s.history].reverse().concat(s.current||[],s.ready).map(x=>x.raw);
  if(a.type==='clearPractice'){practice=null;return {ok:true}}
  if(a.type==='inspectTrack'){
    if(!roles.concat('host').includes(a.role)||typeof a.text!=='string'||a.text.length>500)throw Error('Choose a role and enter a song or link.');
    return auto.inspect(a.text,a.role).then(message=>({message}));
  }
  if(a.type==='simulate'){
    if(!roles.concat('host').includes(a.role)||!/^\w{1,25}$/.test(a.name))throw Error('Choose a role and a test name.');
    const user=a.name.toLowerCase();
    const extra=modules.route({role:a.role,user,uid:user},a.text,true);
    if(extra!==null)return {message:extra||'Module off or user blocked.'};
    if(!m.music)return {message:'Music is off.'};
    if(!practice)practice={...fresh(),cfg:structuredClone(s.cfg)};
    practice.cfg={...structuredClone(s.cfg),open:practice.cfg.open};
    return {message:command(practice,{role:a.role,user,uid:user,simulated:true},a.text,files)||'No matching command or permission.'};
  }
  if(a.type==='connect'){validId('twitch',a.client);auto.stop();bot.scopes=twitchScopes();bot.start(a.client);s.cfg.client=a.client}
  else if(a.type==='disconnect'){auto.stop();bot.stop()}
  else if(a.type==='disarm')auto.stop();
  else if(a.type==='scan')scan();
  else {
    if(a.type==='settings'&&a.cfg.onlyLocal&&auto.session)throw Error('Stop Spotify auto-queue before switching to local files only.');
    const removed=a.type==='remove'?[...s.pending,...s.ready].find(x=>x.id===a.id):null;
    const skipped=a.type==='next'?s.current:null;
    const wasOpen=s.cfg.open;
    action(s,a,files);
    if(a.type==='features'||a.type==='reset')bot.clearReplies();
    if(a.type==='features'&&auto.session)auto.scheduleCheck(1000);
    if(a.type==='open'&&wasOpen!==s.cfg.open)announce(s.cfg.open?'Requests are open • '+s.cfg.alias+' to request a song.':'Requests are closed.','deskStatus');
    const approved=a.type==='approve'?s.ready.find(x=>x.id===a.id):null;
    if(approved&&!approved.simulated)announce(described(approved)+' has been added to the queue.','added',approved.user);
    if(removed&&!removed.simulated)announce('Removed '+described(removed)+'.','removed');
    if(skipped&&!skipped.simulated)announce('Skipped '+described(skipped)+'.','skipped');
    if(a.type==='settings'&&!s.cfg.replies)bot.clearReplies();
    if(a.type==='reset'){events=[];auto.reset()}
    if(a.type==='open'&&!s.cfg.open)auto.cancel();
  }
  save();return {ok:true};
}
function serve(port,privateMode){
 const origin=address(port);
 const app=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; img-src 'self' https://i.scdn.co; style-src 'self' 'unsafe-inline'; connect-src 'self'"+(privateMode?" https://accounts.spotify.com https://api.spotify.com":""));
  const json=value=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value))};
  if(req.headers.host!==origin.slice(7)||req.headers.origin&&req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site'&&req.headers['sec-fetch-mode']!=='navigate'){res.writeHead(403);return res.end()}
  try{
    const u=new URL(req.url,origin),p=u.pathname;
    if(p===(privateMode?'/auto':'/api')&&req.method==='POST'&&req.headers['x-sky']==='1'&&req.headers.origin===origin){
      let body='';req.setEncoding('utf8');
      for await(const part of req){body+=part;if(body.length>100000)throw Error('Too large')}
      const a=JSON.parse(body);
      if(!privateMode)return json(await handle(a));
      if(!s.cfg.suite.music&&['finish','enable'].includes(a.type))throw Error('Turn on Music in SkySuite.');
      if(a.type==='finish')return json(await welcome.finish(a));
      if(a.type==='enable'){welcome.clear();return json(await auto.enable(a))}
      if(a.type==='stop'){welcome.clear();auto.stop()}
      else if(a.type!=='status')throw Error('Unknown control.');
      return json(auto.view());
    }
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(403);return res.end()}
    if(privateMode&&p==='/appearance.json')return json(s.look);
    if(!privateMode&&p==='/health')return json({app:'SkyQueue',version:'1.9'});
    if(!privateMode&&p==='/overlay.json'){
      if(!s.cfg.suite.music)return json({disabled:true,current:null,ready:[],color:s.cfg.accent,paused:true,open:false,alias:s.cfg.alias});
      const pick=x=>x?{title:x.title,user:s.cfg.showUser?x.user:'',local:!!x.file}:null;
      return json({look:{mode:s.look.mode,radius:s.look.radius,eco:s.look.eco,quiet:s.look.quiet,glow:s.look.glow},
       levels:s.current?.file&&!s.paused&&Date.now()-player.time<2000&&!s.look.eco?player.levels:[],
       notice:s.look.alerts&&Date.now()-notice?.time<6000?{time:notice.time,user:s.cfg.showUser?notice.user:''}:null,
       current:pick(s.current),ready:s.ready.slice(0,3).map(pick),color:s.cfg.accent,paused:s.paused,open:s.cfg.open,alias:s.cfg.alias});
    }
    if(!privateMode&&p==='/audio'&&s.cfg.suite.music)return audio(req,res,u.searchParams.get('file'));
    let file=p==='/'||privateMode&&p==='/callback'?'index.html':p.slice(1);
    if(privateMode&&p==='/callback'&&u.searchParams.get('state')?.startsWith('sky_'))file='finish.html';
    if(file==='skyqueue.ico'){
      res.setHeader('Content-Type','image/x-icon');return res.end(fs.readFileSync(path.join(root,'web',file)));
    }
    if(!/^[a-z]+\.(html|mjs|css)$/.test(file)){res.writeHead(404);return res.end()}
    const dir=['style.css','studio.css','palette.mjs'].includes(file)?'web':privateMode?'private':'web';
    const location=path.join(root,dir,file);
    if(!fs.existsSync(location)){res.writeHead(404);return res.end()}
    res.setHeader('Content-Type',types[path.extname(file)]);res.end(fs.readFileSync(location));
  }catch(e){if(res.headersSent)return res.destroy();res.statusCode=400;json({error:e.code?'File unavailable. Rescan music.':e.message})}
 });
 app.on('error',async()=>{
  try{
    const r=await fetch(address(17841)+'/health',{signal:AbortSignal.timeout(1800),redirect:'error'});
    if((await r.json()).app==='SkyQueue'){openBrowser(address(17841)+'/welcome.html');return setTimeout(()=>process.exit(0),700)}
  }catch{}
  console.error('Port '+port+' is busy. Close the other copy and try again.');process.exit(1)
 });
 app.listen(port,'127.0.0.1',()=>{
  console.log((privateMode?'Private listening   ':'SkyQueue dashboard  ')+origin+'/');
  if(privateMode)serve(17841,false);
  else {
   if(installedWindows&&resume){bot.scopes=twitchScopes();void reconnect(resume,bot,auto,s.cfg)}
   openBrowser(origin+'/welcome.html');
  }
 });
}
serve(17842,true);
console.log('SkyQueue   /   Leave this window open. Press Ctrl+C to quit.');
