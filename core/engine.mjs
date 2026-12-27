import {randomUUID} from 'node:crypto';
export const roles=['mod','vip','sub','viewer'];
export const features=Object.freeze({added:true,removed:true,skipped:true,names:true,song:true,queue:true,now:false,
 hideOther:false,commands:true,linksOnly:false,undoTip:false,deskStatus:false,saveNotice:false});
export function applyFeatures(s,values){
 const next={};
 for(const key of Object.keys(features)){
  if(typeof values?.[key]!=='boolean')throw Error('Invalid chat option. Refresh and try again.');
  next[key]=values[key];
 }
 s.cfg.features=next;
}
export function announcement(cfg,text,kind){
 if(!cfg.replies||cfg.features?.[kind]===false)return '';
 return cfg.features?.names===false?text.replace(/ requested by @[a-zA-Z0-9_]+/g,''):text;
}
// Only chat senders with the Twitch mod role use moderator privileges.
// The two v1.7 queue controls for Ravinity_ are the sole badge exception.
const allowUnbadgedDelegate=true;
const permissionKeys=['open','close','skip','remove','save','request','status','song','queue','next','position','songs','srhelp'];
export function defaultPermissions(){
 const other=Object.fromEntries(permissionKeys.map(k=>[k,!['open','close'].includes(k)]));
 return {version:0,other,delays:{},otherTimers:{},people:[{login:'ravinity_',timers:{},rights:{...other,open:true,close:true}}]};
}
export function validatedPermissions(input){
 const timers=(obj={})=>{
  check(obj&&typeof obj==='object'&&!Array.isArray(obj),'Invalid command delays.');
  const out={};
  for(const [key,n] of Object.entries(obj)){
   check(permissionKeys.includes(key)&&Number.isSafeInteger(n)&&n>=0&&n<=86400,'Use 0 to 86400 whole seconds.');
   out[key]=n;
  }
  return out;
 };
 const rightSet=values=>{
  check(values&&typeof values==='object'&&!Array.isArray(values)&&Object.keys(values).length===permissionKeys.length&&
    permissionKeys.every(k=>Object.hasOwn(values,k)&&typeof values[k]==='boolean'),'Invalid command permissions.');
  return Object.fromEntries(permissionKeys.map(k=>[k,values[k]]));
 };
 check(Number.isSafeInteger(input?.version)&&input.version>=0&&Array.isArray(input.people),'Invalid permissions.');
 const seen=new Set();
 const people=input.people.map(row=>{
  check(typeof row?.login==='string'&&/^[a-zA-Z0-9_]{1,25}$/.test(row.login),'Use an exact Twitch username.');
  const login=row.login.toLowerCase();
  check(!seen.has(login)&&login!=='skyrastyles','Duplicate login or broadcaster.');
  seen.add(login);
  return {login,rights:rightSet(row.rights),timers:timers(row.timers)};
 });
 check(seen.has('ravinity_'),'Keep the Ravinity_ column. Turn off any unwanted permissions.');
 return {version:input.version,other:rightSet(input.other),people,delays:timers(input.delays),otherTimers:timers(input.otherTimers)};
}
export function canControl(c,w,key){
 if(!w.uid)return false;
 const gate=key==='open'||key==='close';
 if(w.role==='host')return !gate||w.user==='skyrastyles';
 if(w.role!=='mod'&&!(allowUnbadgedDelegate&&gate&&w.user==='ravinity_'))return false;
 const permissions=c.permissions??defaultPermissions();
 const specific=permissions.people.find(p=>p.login===w.user);
 return (specific?specific.rights:permissions.other)[key]===true;
}
export function modCommandAllowed(c,w,cmd){
 if(w.role!=='mod')return true;
 const key=cmd==='!songcommands'?'srhelp':cmd.slice(1);
 return !['song','queue','next','position','songs','srhelp'].includes(key)||canControl(c,w,key);
}
export function staffFor(c,w,cmd){
 return canControl(c,w,cmd==='!remove'?'remove':cmd==='!skip'?'skip':'save');
}

export function defaults(){
  const rule=(cap,seconds)=>({enabled:true,cap,seconds,total:0,auto:false,priority:0});
  return {explicitAccess:'none',unratedAccess:'none',features:{...features},rules:{mod:rule(0,0),vip:rule(5,30),sub:rule(3,60),viewer:rule(1,120)},
    max:0,repeat:20,artistMinutes:0,matchVersions:false,votes:0,block:'',users:'',alias:'!ssr',control:'custom',permissions:defaultPermissions(),replies:true,accent:'#ffb5d6',
    showUser:true,open:true,volume:40,onlyLocal:false,client:'',mappings:{}};
}
export const fresh=()=>({observed:[],cfg:defaults(),pending:[],ready:[],current:null,paused:false,history:[],usage:{},votes:[],recent:{}});
export const clean=s=>String(s??'').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
export const norm=s=>clean(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const track=/^(?:(?:https?:\/\/)?open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?track\/|spotify:track:)([a-zA-Z0-9]{22})\/?(?:[?#]\S*)?$/i;
const short=/^(?:https?:\/\/)?(spotify\.link|spoti\.fi|spotify\.app\.link)\/([a-zA-Z0-9_-]{2,96})\/?(?:[?#]\S*)?$/i;
export function parsePick(input){
  const s=clean(input).replace(/[\u200b\ufeff]/g,'').trim();
  const candidate=s.replace(/^<(.+)>$/,'$1').replace(/[.,;!)]*$/,'');
  const id=candidate.match(track)?.[1];
  if(id)return {raw:'https://open.spotify.com/track/'+id,key:'id:'+id,link:true};
  const redirect=candidate.match(short);
  if(redirect){
    const raw='https://'+redirect[1].toLowerCase()+'/'+redirect[2];
    return {raw,key:'short:'+raw,link:true,short:true};
  }
  if(/(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?|spotify:)(?:album|playlist|episode|artist|show)[/:]/i.test(s))throw Error('Use a Spotify song link. Albums, playlists, artists and podcasts are not supported.');
  if(s.length>140||!norm(s)||/(:\/\/|www\.|spotify:|spotify\.com|spotify\.link|spoti\.fi|spotify\.app\.link)/i.test(s))throw Error('Use the song name or paste one full Spotify track link by itself.');
  return {raw:s,key:'text:'+norm(s),link:false};
}
const lines=s=>s.split(/[\n,]/).map(x=>x.trim().toLowerCase()).filter(Boolean);
const banned=(cfg,text)=>lines(cfg.block).some(w=>text.toLowerCase().includes(w));
function check(ok,msg){if(!ok)throw Error(msg)}
const number=(n,max=999999)=>{check(Number.isInteger(n)&&n>=0&&n<=max,'Check numeric limits.');return n};
export function configure(s,c){
  const cfg={...s.cfg,rules:{}};
  for(const name of roles){
    const r=c.rules[name];
    cfg.rules[name]={enabled:!!r.enabled,cap:number(r.cap),seconds:number(r.seconds),total:number(r.total),auto:!!r.auto,priority:number(r.priority,9)};
  }
  for(const k of ['max','votes','repeat'])cfg[k]=number(c[k]);
  for(const k of ['block','users'])cfg[k]=String(c[k]).slice(0,20000);
  for(const k of ['showUser','onlyLocal','replies'])cfg[k]=!!c[k];
  check(/^#[a-f0-9]{6}$/i.test(c.accent),'Choose a valid color.');
  check(/^![a-z0-9_]{1,18}$/i.test(c.alias)&&!['!song','!next','!queue','!remove','!voteskip','!skip','!like','!save','!addtolibrary','!open','!close','!position','!songs','!songcommands','!srhelp','!highlight','!starthighlight','!stophighlight','!clip','!tts','!skyupdate'].includes(c.alias.toLowerCase()),'Use a unique command starting with !');
  cfg.artistMinutes=number(c.artistMinutes??cfg.artistMinutes??0,1440);cfg.matchVersions=!!(c.matchVersions??cfg.matchVersions);
  cfg.control='custom';cfg.alias=c.alias.toLowerCase(); cfg.accent=c.accent;s.cfg=cfg;
}
// Chat shows only a verified spelling of the Twitch login. Do not echo raw URLs or mentions.
export function label(value,limit=260){
 const title=clean(value).replace(/[\u007f-\u009f\u2028\u2029]/g,' ').replace(/(?:https?:\/\/|www\.)\S+/gi,'[link]').replace(/@/g,'＠').replace(/\s+/g,' ').trim();
 let out='',n=0;
 for(const ch of title){n+=Buffer.byteLength(ch);if(n>limit)return out+'…';out+=ch}
 return out;
}
export function credit(p){
 const login=p?.user,display=p?.display;
 if(!/^[a-z0-9_]{1,25}$/i.test(login||''))return '';
 return ' requested by @'+(display&&display.toLowerCase()===login.toLowerCase()?display:login);
}
export function described(p){
 const title=p.title||(p.link?'Spotify track':p.raw);
 return (label(title)||'Song')+credit(p);
}
export function matchFile(cfg,p,files){
  let match=files.find(f=>f.name===cfg.mappings[p.key]);
  if(match)return match;
  const hits=files.filter(f=>norm(f.title)===p.key.slice(5)&&!p.link);
  if(hits.length||p.link)return hits.length===1?hits[0]:null;
  // Local files use Artist - Title. Accept Title - Artist only when unique.
  const reverse=files.filter(f=>{
    const pair=f.title.split(/\s+\p{Dash}+\s+/u);
    return pair.length===2&&norm(pair[1]+' '+pair[0])===p.key.slice(5);
  });
  return reverse.length===1?reverse[0]:null;
}
function insert(s,p){
  const before=s.ready.findIndex(q=>q.priority<p.priority);
  s.ready.splice(before<0?s.ready.length:before,0,p);
}
function duplicate(s,p,now){
  const keys=x=>[x.key,...(x.file?['file:'+x.file]:[])];
  const k=keys(p);
  check(![...s.ready,...s.pending,s.current].some(x=>x&&x.id!==p.id&&keys(x).some(y=>k.includes(y))),'Already requested.');
  if(s.cfg.suite?.gap){
   const recent=[s.current,...s.history].filter(Boolean).slice(0,s.cfg.suite.gap);
   check(!recent.some(x=>keys(x).some(y=>k.includes(y))),'Wait for more songs before repeating this pick.');
   return;
  }
  check(!s.cfg.repeat||!k.some(y=>s.recent[y]&&now-s.recent[y]<s.cfg.repeat*60000),'That pick was featured recently.');
}
export function validateRequest(s,who,input,files=[],now=Date.now()){
  const {role,user,uid}=who,c=s.cfg,r=c.rules[role],u=s.usage['u'+uid]||{count:0};
  const host=role==='host';
  check(c.open,'Requests are closed.');
  check(role!=='mod'||canControl(c,who,'request'),'Requests disabled for this moderator.');
  check(host||r?.enabled,'Requests are disabled for this role.');
  check(host||!lines(c.users).map(v=>v.replace(/^@/,'')).includes(user),'Requests unavailable.');
  const p={...parsePick(input),user,uid,role,display:who.display,simulated:who.simulated,id:randomUUID(),time:now,priority:host?0:r.priority};
  const file=matchFile(c,p,files);
  check(host||file||!c.onlyLocal,'Please choose a song from !songs.');
  check(!banned(c,(p.link?'':p.raw)+' '+(file?.title||'')),'Blocked by the channel keyword filter.');
  if(p.link)check(!lines(c.block).some(x=>x===p.key.slice(3).toLowerCase()||x===p.raw.toLowerCase()||x==='spotify:track:'+p.key.slice(3).toLowerCase()),'Blocked by the channel track filter.');
  if(file){p.file=file.name;p.title=file.title}
  const waiting=[...s.ready,...s.pending];
  if(!host){
    check(!c.max||waiting.length<c.max,'Queue is full.');
    check(!r.cap||waiting.filter(q=>q.uid===uid).length<r.cap,'Your queue limit is reached.');
    check(!r.total||u.count<r.total,'Your session limit is reached.');
    const left=Math.ceil(((u.last||0)+secondsFor(c,who,'request')*1000-now)/1000);
    check(!u.last||left<=0,'Try again in '+left+'s.');
  }
  duplicate(s,p,now);
  return p;
}
export function request(s,who,input,files=[],now=Date.now()){
  const p=validateRequest(s,who,input,files,now);
  const {file,role,uid}=p,c=s.cfg,r=c.rules[role],host=role==='host',u=s.usage['u'+uid]||{count:0};
  const auto=c.suite?.review===false||file&&(host||r.auto);
  if(auto&&!file)p.title=p.link?'Spotify track':label(p.raw,180);
  if(auto)insert(s,p);else s.pending.push(p);
  if(!host)s.usage['u'+uid]={count:u.count+1,last:now};
  if(auto&&!file)return described(p)+' added to the local queue (display only).';
  return auto?described(p)+' has been added to the queue.':'Received for review.';
}
function take(list,id){
  const i=list.findIndex(p=>p.id===id);check(i>=0,'This request has changed. Refresh and retry.');
  return list.splice(i,1)[0];
}
export function approve(s,{id,file,title,remember},files){
  const p=s.pending.find(x=>x.id===id);check(p,'No longer pending.');
  const f=files.find(x=>x.name===file);check(!file||f,'Rescan the music folder.');
  const q={...p,file:f?.name||'',title:f?.title||clean(title).slice(0,140)};
  check(q.title&&!/https?:\/\//i.test(q.title),'Enter a display title.');
  check(!banned(s.cfg,q.title),'Blocked title.'); duplicate(s,q,Date.now());
  take(s.pending,id);insert(s,q);
  if(remember&&f)s.cfg.mappings[q.key]=f.name;
}
export function advance(s,why='Finished',stop=false){
  const p=s.current;
  if(p){
    const end=Date.now();s.history.unshift({...p,end,why});s.recent[p.key]=end;
    if(p.file)s.recent['file:'+p.file]=end;
  }
  s.current=stop?null:s.ready.shift()||null;s.votes=[];s.paused=false;
}
export function action(s,a,files){
  switch(a.type){
    case 'permissions':{
      const next=validatedPermissions(a.values);
      check(next.version===s.cfg.permissions.version,'Permissions changed in another window. Discard your edits and try again.');
      next.version++;s.cfg.permissions=next;break;
    }
    case 'settings':configure(s,a.cfg);break;
    case 'ratings':{
      const valid=['none','host','mods','all'];
      check(valid.includes(a.explicitAccess)&&valid.includes(a.unratedAccess),'Invalid track filter.');
      s.cfg.explicitAccess=a.explicitAccess;s.cfg.unratedAccess=a.unratedAccess;break;
    }
    case 'features':applyFeatures(s,a.values);break;
    case 'open':s.cfg.open=!!a.value;break;
    case 'volume':s.cfg.volume=number(a.value,100);break;
    case 'approve':approve(s,a,files);break;
    case 'remove':take(s.pending.some(x=>x.id===a.id)?s.pending:s.ready,a.id);break;
    case 'first':s.ready.unshift(take(s.ready,a.id));break;
    case 'next':case 'stop':case 'pause':
      check((s.current?.id||null)===a.id,'Current pick changed.');
      if(a.type==='pause'){check(s.current?.file,'No file playing.');s.paused=!s.paused}
      else advance(s,a.type==='stop'?'Stopped':'Finished',a.type==='stop');
      break;
    case 'reset':clocks.delete(s);Object.assign(s,fresh(),{cfg:s.cfg});break;
    case 'forget':s.cfg.mappings={};break;
    default:throw Error('Unknown action.');
  }
}
function commandList(c,w,spotify){
 const alias=c.alias,host=w.role==='host',f=c.features||{};
 const allow=k=>w.role!=='mod'||canControl(c,w,k);
 const parts=[];
 if((host||c.rules[w.role]?.enabled)&&allow('request')){
  const format=c.onlyLocal&&!host?'local title':spotify&&f.linksOnly&&!host?'Spotify track link':'title or Spotify track link';
  parts.push(alias+' '+format+(c.open?'':' (closed)'));
 }
 if(allow('status'))parts.push(alias+' status');
 if(f.song!==false&&allow('song'))parts.push('!song (now playing)');
 if(f.queue!==false){
  const queue=['queue','next','position'].filter(allow).map(x=>'!'+x);
  if(queue.length)parts.push(queue.join(' '));
 }
 if(allow('songs'))parts.push('!songs [word] (local)');
 parts.push(canControl(c,w,'remove')?'!remove [@name]':'!remove (your last request)');
 parts.push(canControl(c,w,'skip')?'!skip (any song)':'!skip (your song)');
 if(canControl(c,w,'open'))parts.push(alias+' on');
 if(canControl(c,w,'close'))parts.push(alias+' off');
 if(canControl(c,w,'save'))parts.push('!save / !like / !addtolibrary (Spotify)');
 parts.push('!songcommands / !srhelp');
 return parts.join(' • ');
}
const clocks=new WeakMap();
function secondsFor(c,w,key){
 const p=c.permissions;
 if(w.role==='mod'){
  const row=p.people.find(x=>x.login===w.user);
  const settings=row?row.timers:p.otherTimers;
  if(settings?.[key]!=null)return settings[key];
 }
 return key==='request'?c.rules[w.role]?.seconds||0:p.delays?.[key]||0;
}
export function commandWait(s,w,op,arg,now=Date.now()){
 if(w.role==='host'||!w.uid||!op.startsWith('!'))return '';
 const c=s.cfg;
 const key=op===c.alias?({on:'open',off:'close',status:'status'})[arg.toLowerCase()]:
  op==='!songcommands'?'srhelp':['!like','!addtolibrary'].includes(op)?'save':op.slice(1);
 if(!permissionKeys.includes(key)||key==='request'||(op!==c.alias&&['open','close','status'].includes(key)))return '';
 const seconds=secondsFor(c,w,key);
 if(!seconds)return '';
 let times=clocks.get(s);
 if(!times){times=new Map();clocks.set(s,times)}
 const id=w.uid+'|'+key,prev=times.get(id);
 if(prev!==undefined&&now-prev<seconds*1000)return 'Try again in '+Math.ceil((prev+seconds*1000-now)/1000)+'s.';
 if(times.size>=10000)times.delete(times.keys().next().value);
 times.set(id,now);
 return '';
}

export function command(s,w,message,files=[],report=x=>x,spotify=false){
  const [op,...tail]=clean(message).split(' '),cmd=op.toLowerCase(),arg=tail.join(' '),c=s.cfg;
  const mod=staffFor(c,w,cmd);
  if(lines(c.users).some(u=>u.replace(/^@/,'')===w.user)&&w.role!=='host')return '';
  try{
    if((cmd==='!songcommands'||cmd==='!srhelp')&&c.features?.commands===false)return '';
    if((cmd==='!song'&&c.features?.song===false)||(['!queue','!next','!position'].includes(cmd)&&c.features?.queue===false))return '';
    if(!modCommandAllowed(c,w,cmd))return 'Command unavailable.';
    const delay=commandWait(s,w,cmd,arg);if(delay)return delay;
    if(cmd===c.alias){
      const option=arg.toLowerCase();
      if(option==='on'||option==='off'){
        // Twitch supplies the login in the IRC prefix. Badges, display names and legacy settings grant no access.
        if(!canControl(c,w,option==='on'?'open':'close'))return 'Control unavailable.';
        c.open=option==='on';return c.open?'Requests open.':'Requests closed.';
      }
      if(option==='status'&&w.role==='mod'&&!canControl(c,w,'status'))return 'Command unavailable.';
      if(option==='status')return c.open?'Requests open.':'Requests closed.';
      const original=s.ready.length,result=request(s,w,arg,files);return s.ready.length>original?report(result,'added'):result;
    }
    switch(cmd){
      case '!songcommands':case '!srhelp':return commandList(c,w,spotify);
      case '!songs':return files.filter(f=>!banned(c,f.title)&&norm(f.title).includes(norm(arg))).slice(0,4).map(f=>f.title).join(' • ')||'No matching local titles.';
      case '!song':return s.current?report((s.current.file?(s.paused?'Paused • ':'Now playing • '):'Current pick • ')+described(s.current)+'.','song'):'No active pick.';
      case '!queue':case '!next':return s.ready.length+' ready • '+s.pending.length+' in review'+(s.ready.length?' • Next: '+s.ready.slice(0,3).map(p=>p.title).join(' / '):'');
      case '!position':{
        const i=s.ready.findIndex(p=>p.uid===w.uid);
        return i>=0?'First ready pick at #'+(i+1):s.pending.some(p=>p.uid===w.uid)?'Awaiting review.':'No waiting picks.';
      }
      case '!remove':{
        if(arg&&(!mod||!/^@\w{1,25}$/.test(arg)))return 'Only authorized mods can target a requester. Use !remove @name.';
        const q=[...s.pending,...s.ready].filter(x=>mod?(!arg||x.user===arg.slice(1).toLowerCase()):x.uid===w.uid).sort((a,b)=>b.time-a.time)[0];
        if(!q)return 'No waiting picks.';
        action(s,{type:'remove',id:q.id});return report('Removed '+described(q)+'.','removed');
      }
      case '!voteskip':return 'Only the requester, SkyraStyles or an authorized mod can skip.';
      case '!save':case '!like':case '!addtolibrary':return mod?'Enable Spotify auto-queue to save the current track.':w.role==='mod'?'Saving is disabled for this moderator.':'Mods only.';
      case '!skip':
        if(!s.current)return 'No active pick.';
        if(!mod&&w.uid!==s.current.uid)return 'Only the requester, SkyraStyles or an authorized mod can skip.';
        const skipped=s.current;advance(s,mod?'Mod skip':'Requester skip');return report('Skipped '+described(skipped)+'.','skipped');
      default:return '';
    }
  }catch(e){return e.message}
}
export function parseIRC(line,channel){
  const m=line.match(/^@([^ ]+) :([a-z0-9_]+)![^ ]+ PRIVMSG #([a-z0-9_]+) :(.*)$/i);
  if(!m||m[3]!==channel)return;
  const t=Object.fromEntries(m[1].split(';').map(x=>x.split('=')));
  if(!t['user-id']||t['source-room-id']&&t['source-room-id']!==t['room-id'])return;
  const has=name=>(t.badges||'').split(',').some(b=>b.startsWith(name+'/'));
  const role=m[2]===channel?'host':has('moderator')||t.mod==='1'?'mod':has('vip')||t.vip==='1'?'vip':has('subscriber')||has('founder')||t.subscriber==='1'?'sub':'viewer';
  const who={user:m[2].toLowerCase(),role,uid:t['user-id']};
  if(t['display-name']?.toLowerCase()===who.user)who.display=t['display-name'];
  return {who,message:m[4],id:t.id};
}
