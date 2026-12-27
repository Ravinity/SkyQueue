// Local, opt-in control of a single personal Spotify device. No audio or streams.
import {commandWait,staffFor,modCommandAllowed,clean,validateRequest,norm,parsePick,credit,label,described} from './engine.mjs';
import {setTimeout as wait} from 'node:timers/promises';
const endpoint='https://api.spotify.com/v1/';
const key=id=>'id:'+id;
const error=message=>{throw new QueueError(message)};
class QueueError extends Error{}
const timeout=()=>AbortSignal.timeout(12000);
const idOf=t=>t?.id;
const trackTitle=t=>{
 const artists=t.artists?.map(x=>x?.name).filter(Boolean).join(', ');
 return label([artists&&label(artists,110),t.name].filter(Boolean).join(' - '))||'Spotify track';
};
function details(t){
 return {song:label(t?.name||'Untitled'),artist:label(t?.artists?.map(x=>x?.name).filter(Boolean).join(', ')||'Unknown artist',160),
   duration:Number.isFinite(t?.duration_ms)?Math.max(0,t.duration_ms):0};
}
const validTrack=t=>/^[A-Za-z0-9]{22}$/.test(t?.id)&&(!t.type||t.type==='track')&&!t.is_local;
const filterWords=s=>s.split(/[,\n]/).map(x=>x.trim().toLowerCase()).filter(Boolean);
// Compare recording IDs and the main artist plus a title stripped of common edition labels.
function trackKeys(t){
 const artist=t?.artists?.[0];
 const artistId=artist?.id||norm(artist?.name);
 const original=clean(t?.name);
 const edition=/\b(?:re-?master(?:ed)?|remix|mix|edit|clean|explicit|radio version|live|acoustic|instrumental|sped up|slowed|deluxe|mono|stereo|feat\.?|ft\.?)\b/i;
 let title=original;
 while(title){
  const m=title.match(/\s*(?:\(([^()]*)\)|\[([^\[\]]*)\]|\s[-–—]\s([^-–—]+))\s*$/);
  if(!m||!edition.test(m[1]||m[2]||m[3]||''))break;
  title=title.slice(0,m.index).trim();
 }
 const base=norm(title)||norm(original),result=[];
 const isrc=t?.external_ids?.isrc;
 if(/^[a-z0-9]{12}$/i.test(isrc||''))result.push('isrc:'+isrc.toUpperCase());
 if(artistId&&base)result.push('version:'+JSON.stringify([artistId,base]));
 return {artist:artistId?'artist:'+artistId:null,versions:result};
}
function checkRepeat(s,track,visible,waiting,now){
 const {artist,versions}=trackKeys(track),c=s.cfg;
 if(c.matchVersions&&versions.length){
  const overlaps=other=>other.some(k=>versions.includes(k));
  if(visible.some(t=>overlaps(trackKeys(t).versions))||waiting.some(p=>overlaps(p.versions||[])))
   error('Another version of this song is already playing or queued.');
  if(!c.suite?.gap&&c.repeat&&versions.some(k=>s.recent[k]&&now-s.recent[k]<c.repeat*60000))error('Another version of this song was queued recently.');
 }
 if(artist&&c.artistMinutes&&s.recent[artist]){
   const left=Math.ceil((s.recent[artist]+c.artistMinutes*60000-now)/1000);
   if(left>0)error('Artist cooldown. Try again in '+left+'s.');
 }
}

function matchTrack(p,items){
  const tracks=items.filter(t=>t&&/^[a-zA-Z0-9]{22}$/.test(t.id)&&t.name&&t.artists?.length&&!t.is_local&&t.is_playable!==false&&!t.restrictions?.reason);
  const q=norm(p.raw);
  const exact=t=>[t.name,...t.artists.flatMap(a=>[a.name+' '+t.name,t.name+' '+a.name])].some(x=>norm(x)===q);
  const keywords=q.split(' ');
  const allWords=t=>{
   const words=new Set(norm([t.name,...t.artists.map(a=>a.name)].join(' ')).split(' '));
   return keywords.every(word=>words.has(word));
  };
  const t=p.link?tracks[0]:tracks.find(exact)||tracks.find(allWords)||tracks[0];
  if(!t)error(p.link?'That track is unavailable on this account or device.':'No playable match. Try a full Spotify track link.');
  return t;
}
function allowed(access,role){
 return access==='all'||role==='host'&&(access==='host'||access==='mods')||role==='mod'&&access==='mods';
}
function rating(t){return t.explicit===true?'Explicit':t.explicit===false?'Not marked explicit':'Unrated'}
function verifyTrack(p,t,cfg,settings){
  const names=[t.name,...t.artists.map(a=>a.name)].join(' ').toLowerCase(),id=t.id.toLowerCase();
  const blocked=filterWords(cfg.block);
  if(blocked.some(x=>x===id||x==='spotify:track:'+id||x==='https://open.spotify.com/track/'+id))error('Blocked by the channel track filter.');
  if(blocked.some(x=>names.includes(x)))error('Blocked by the channel keyword or artist filter.');
  if(t.explicit===true&&!allowed(cfg.explicitAccess,p.role))error('Explicit track blocked for this role. Try a clean version.');
  if(t.explicit!==true&&t.explicit!==false&&!allowed(cfg.unratedAccess,p.role))error('Unrated track blocked for this role. Spotify did not provide a rating.');
  if(settings.minutes&&!(t.duration_ms>0&&t.duration_ms<=settings.minutes*60000))error('Track exceeds the length limit.');
  return t;
}
export function selectTrack(p,items,cfg,settings){
 return verifyTrack(p,matchTrack(p,items),cfg,settings);
}
export class AutoQueue {
 constructor(state,{fetcher=fetch,save=()=>{},channel=()=>'',delay=650,announce=()=>{}}={}){
  this.s=state;this.fetch=fetcher;this.save=save;this.channel=channel;this.delay=delay;this.announce=announce;
  this.session=null;this.jobs=[];this.inFlight=null;this.waiting=[];this.timer=null;
  this.holds=new Set();this.seq=0;this.playing=null;this.lastSkip=0;
  this.message='Off';this.serial=0;this.until=0;this.sent=0;this.epoch=0;
 }
 observeDesk(){
  const refresh=!this.deskUntil||this.deskUntil<Date.now();
  this.deskUntil=Date.now()+6500;
  if(refresh&&this.session&&!this.checking)this.scheduleCheck(150);
 }
 capture(a,status){
  if(a!==this.session)return;
  const t=status?.item;
  a.now=null;
  if(!status?.device||status.device.id!==a.device||status.device.is_restricted){a.note='Device unavailable. Resume Spotify on '+a.name+'.';return}
  if(status.device.is_private_session){a.note='Private session • Song details hidden';return}
  if(!validTrack(t)||!t.name){a.note='Waiting for a song on '+a.name;return}
  if(this.s.cfg.suite?.gap&&status.is_playing!==false){
   const list=this.s.observed??=[];
   if(list[0]?.id!==t.id){
    list.unshift({id:t.id,versions:trackKeys(t).versions});list.length=Math.min(100,list.length);this.save();
   }
  }
  a.note='';
  const cover=t.album?.images?.find(x=>/^https:\/\/i\.scdn\.co\/image\/[a-zA-Z0-9]+$/.test(x?.url)&&x.width>=200&&x.width<=500);
  a.now={...details(t),...(cover&&/^[a-zA-Z0-9]{22}$/.test(t.id)?{cover:cover.url,link:'https://open.spotify.com/track/'+t.id}:{}),track:t.id,progress:Math.max(0,Number(status.progress_ms)||0),paused:status.is_playing===false,at:Date.now()};
 }
 snapshot(){
  const a=this.session, x=a?.now;
  if(!x||Date.now()-x.at>45000)return null;
  const elapsed=x.paused?0:Math.max(0,Date.now()-x.at);
  const {track,at,...fields}=x;
  return {...fields,progress:Math.min(x.duration||Infinity,x.progress+elapsed),
    requester:this.playing?.track===track?(this.playing.display||this.playing.user):''};
 }
 view(){
  const a=this.session;
  const order=a?.order||new Map();
  const picks=this.waiting.map(p=>({song:p.song||p.title,artist:p.artist,duration:p.duration,requester:p.display||p.user,
    removed:!!p.removed,position:order.get(p.track)??null})).sort((x,y)=>(x.position??Infinity)-(y.position??Infinity));
  return {active:!!a,name:a?.name||'',clean:this.s.cfg.explicitAccess==='none'&&this.s.cfg.unratedAccess==='none',minutes:a?.minutes,waiting:this.waiting.length,
    now:this.snapshot(),note:a?.note||'',tracked:picks,
    undo:a?.undo,held:this.holds.size,marked:this.waiting.filter(p=>p.removed).length,processing:this.jobs.length+(this.inFlight?1:0),sent:this.sent,message:this.message};
 }
 stop(){
  clearTimeout(this.timer);this.serial++;this.cancel();this.session=null;this.waiting=[];this.playing=null;this.message='Off';
 }
 cancel(){
  this.epoch++;
  for(const job of this.holds){clearTimeout(job.timer);job.resolve('Request cancelled.')}
  this.holds.clear();
  for(const job of this.jobs.splice(0))job.resolve('Request cancelled.');
 }
 reset(){this.stop();this.sent=0;this.waiting=[]}
 async enable({auth,device,minutes,undo=0}){
  if(this.s.cfg.suite?.music===false)error('Turn on Music in SkySuite.');
  if(this.channel()!=='skyrastyles')error('Connect Twitch as SkyraStyles first.');
  if(this.s.cfg.onlyLocal)error('Turn off local-files-only mode in Limits & filters first.');
  if(this.session)error('Auto-queue is already on.');
  if(!auth?.access||!auth.refresh||!/^[a-f0-9]{32}$/i.test(auth.client_id)||!Number.isFinite(auth.expiry)||!device)error('Sign in and check the Spotify device first.');
  if(!Number.isInteger(minutes)||minutes<0||minutes>1440)error('Choose 0 to 1440 whole minutes.');
  if(!Number.isInteger(undo)||undo<0||undo>120)error('Choose an undo window of 0 to 120 seconds.');
  const serial=++this.serial;
  const a={auth:{...auth},device,minutes,undo};
  const state=await this.call(a,'me/player');
  this.verify(state,a);
  if(serial!==this.serial||this.channel()!=='skyrastyles')error('Connection changed. Try again.');
  a.name=state.device.name||'Private device';this.session=a;this.message='Ready for new requests.';this.capture(a,state);this.scheduleCheck(10000);
  return this.view();
 }
 verify(state,a){
  if(!state?.device?.id||state.device.is_restricted||state.device.id!==a.device)error('Device changed or unavailable. Return to the selected Spotify device.');
 }
 async call(a,path,method='GET',beforeSend=()=>{}){
  if(Date.now()<this.until)error('Spotify is rate limited. Try again later.');
  const auth=a.auth;
  if(auth.expiry<=Date.now()+60000){
   const r=await this.fetch('https://accounts.spotify.com/api/token',{method:'POST',redirect:'error',signal:timeout(),
    body:new URLSearchParams({client_id:auth.client_id,grant_type:'refresh_token',refresh_token:auth.refresh})});
   if(!r.ok)error('Reconnect Spotify.');
   const t=await r.json();if(!t.access_token)error('Reconnect Spotify.');
   Object.assign(auth,{access:t.access_token,refresh:t.refresh_token||auth.refresh,expiry:Date.now()+t.expires_in*1000});
  }
  beforeSend();
  let res;
  try{res=await this.fetch(endpoint+path,{method,headers:{Authorization:'Bearer '+auth.access},signal:timeout()})}
  catch{error(method==='PUT'?'Save result unknown. Check Liked Songs.':method==='POST'?'Queue result unknown. Check Spotify before retrying.':'Spotify unavailable. Try again.')}
  if(res.status===429){
   this.until=Date.now()+1000*Math.max(1,Number(res.headers.get('retry-after'))||60);
   error('Spotify is rate limited. Try again later.');
  }
  if(res.status===401)error('Reconnect Spotify.');
  if(path.startsWith('playlists/')&&!res.ok)error('Check playlist access and reconnect Spotify in Accounts.');
  if(res.status===403)error(method==='PUT'?'Reconnect Spotify and grant library access.':'Check Spotify Premium, app access and device permissions.');
  if(res.status===404)error('Track or Spotify device unavailable.');
  if(!res.ok)error(method==='POST'?'Queue result unknown. Check Spotify before retrying.':'Spotify lookup failed.');
  return method!=='GET'||res.status===204?null:res.json();
 }
 scheduleCheck(ms=5000){
  clearTimeout(this.timer);
  if(!this.session||(!this.s.cfg.suite?.gap&&!this.waiting.length&&!this.playing&&!(this.deskUntil>Date.now())))return;
  this.timer=setTimeout(async()=>{
    const a=this.session;
    if(!a)return;
    if(this.inFlight||this.checking)return this.scheduleCheck(1250);
    if(this.until>Date.now())return this.scheduleCheck(this.until-Date.now()+500);
    this.checking=this.reconcile(a).catch(e=>{
      if(this.session===a){a.now=null;a.note=e instanceof QueueError?e.message:'Cannot verify playback.'}
    }).finally(()=>{this.checking=null});
    await this.checking;
    if(a===this.session){
      let next=this.s.cfg.suite?.gap?7000:this.s.cfg.features?.now&&this.waiting.length?9000:30000;
      if(this.deskUntil>Date.now()){
        next=Math.min(next,10000);
        if(a.now?.duration&&!a.now.paused)next=Math.min(next,Math.max(2000,a.now.duration-a.now.progress+350));
      }
      if(this.playing?.removed||this.waiting.some(x=>x.removed))next=2000;
      this.scheduleCheck(next);
    }
  },ms);
  this.timer.unref?.();
 }
 async reconcile(a,readOnly=false,lookup=''){
  const status=await this.call(a,'me/player');
  if(a!==this.session)error('Auto-queue stopped.');
  this.capture(a,status);
  if(readOnly&&!status)error('No active Spotify playback.');
  this.verify(status,a);
  if(lookup==='!song'&&(!validTrack(status.item)||!status.item.name))error('No Spotify track is playing.');
  if(lookup==='!song'&&status.device.is_private_session)error('Playback is private.');
  if(!readOnly&&!this.waiting.length&&!this.playing&&!this.inFlight)return {current:idOf(status.item),queued:new Set(),status};
  const data=await this.call(a,'me/player/queue');
  if(!Array.isArray(data?.queue))error('Cannot check the Spotify queue.');
  if(a!==this.session)error('Auto-queue stopped.');
  const current=idOf(data.currently_playing)||idOf(status.item);
  const queued=new Set(data.queue.map(idOf));
  const visible=[status.item,data.currently_playing,...data.queue].filter(Boolean);
  // Player and queue can briefly disagree as the track changes. Preserve ownership until they agree.
  if(status.item?.id&&data.currently_playing?.id&&status.item.id!==data.currently_playing.id)error('Song changed. Try again in a moment.');
  a.order=new Map([...queued].map((id,i)=>[id,i+1]));
  const time=Date.now();
  if(this.playing&&(this.playing.track!==current||time>this.playing.until||status.progress_ms+2500<this.playing.progress))this.playing=null;
  if(this.playing)this.playing.progress=status.progress_ms||0;
  const match=this.waiting.find(p=>p.track===current);
  if(match&&current===status.item?.id&&!queued.has(current)&&time-match.sentAt<6*3600000){
   this.playing={...match,until:time+(status.item.duration_ms||600000)+60000,progress:status.progress_ms||0,announced:lookup==='!song'};
  }
  if(this.playing&&!this.playing.announced&&!this.playing.removed&&status.item?.id===current&&status.is_playing!==false){
    this.playing.announced=true;
    if(this.s.cfg.features?.now&&this.s.cfg.replies&&!status.device?.is_private_session&&lookup!=='!song'&&this.channel()==='skyrastyles'){
      this.announce('Now playing • '+described(this.playing)+'.','now');
    }
  }
  // A long queue may be truncated. Keep unseen requests until they become visible.
  this.waiting=this.waiting.filter(p=>{
   if(p.track===current)return false;
   if(queued.has(p.track))p.seen=true;
   else if(p.seen||(queued.size<15&&Date.now()-p.sentAt>60000))return false;
   return true;
  });
  if(!readOnly&&this.playing?.removed){
   if(Date.now()-this.lastSkip<3000){
    this.scheduleCheck(1500);
    return {current:null,queued,status,visible};
   }
   const removed=this.playing;
   await this.skip(a,current);
   this.message='Skipped '+described(removed)+' after removal.';
   if(this.session===a)this.announce(this.message,'skipped');
   return {current:null,queued,status,visible};
  }
  return {current,queued,status,visible};
 }
 admission(w,input){
  const s=this.s;
  const copy={...s,usage:{...s.usage},pending:s.pending.concat(this.waiting.filter(x=>!x.removed)),ready:s.ready.slice()};
  // Reserve nothing on a failed search. The serialized writer commits usage on success.
  return validateRequest(copy,w,input);
 }
 permitted(a){
  if(this.session!==a||this.channel()!=='skyrastyles')error('Check the connected channel and device.');
 }
 addJob(job){
  const index=this.jobs.findIndex(other=>other.priority<job.priority);
  this.jobs.splice(index<0?this.jobs.length:index,0,job);
  this.drain();
 }
 async control(job){
  if(this.checking)await this.checking;
  const {a,w,op,target,report}=job;
  this.permitted(a);
  if(Date.now()-job.time>15000)error('Control expired. Check playback before trying again.');
  const lookup=['!song','!queue','!position','!next'].includes(op);
  const {current,status,queued}=await this.reconcile(a,lookup,op);
  this.permitted(a);
  if(!modCommandAllowed(this.s.cfg,w,op))error('Command unavailable.');
  // Never expand authority after enqueue, and recheck it after every asynchronous lookup.
  const authorized=()=>job.staff&&staffFor(this.s.cfg,w,op);
  const staff=authorized();
  if(target&&!staff)error('Only authorized mods may target a requester.');
  const owner=p=>staff?(!target||p.user===target):p.uid===w.uid;
  if(op==='!song'){
    const match=this.playing?.track===current?this.playing:null;
    if(!match&&this.s.cfg.features?.hideOther)return report('No tracked request is playing.','song');
    const who=credit(match)||' • No tracked requester';
    return report((status.is_playing===false?'Paused • ':'Now playing • ')+trackTitle(status.item)+who+'.','song');
  }
  if(lookup){
    const all=this.waiting.filter(x=>!x.removed);
    const requests=new Map(all.map(x=>[x.track,x]));
    const visible=[...queued].map(id=>requests.get(id)).filter(Boolean);
    if(op==='!position'){
      const position=visible.findIndex(p=>p.uid===w.uid);
      if(position!==-1)return 'Your next visible request is #'+(position+1)+' among chat requests.';
      if(this.playing?.uid===w.uid)return 'Your request is on the player now.';
      if(all.some(p=>p.uid===w.uid))return 'Your request is queued. Its position is not visible yet.';
      if([...this.holds,...this.jobs,this.inFlight].some(j=>j&&!j.op&&j.w.uid===w.uid&&!j.cancelled))return 'Your request is still processing.';
      return 'You have no waiting requests.';
    }
    if(!visible.length)return report(all.length?'Waiting for Spotify to show the next request.':'No confirmed chat requests waiting.','queue');
    const picks=visible.slice(0,op==='!next'?1:3).map(p=>label(p.title,72)+credit(p));
    return report((op==='!next'?'Next chat request':'Upcoming chat requests')+' • '+picks.join(' / '),'queue');
  }
  if(op==='!remove'){
    const p=this.waiting.filter(p=>p.seq<=job.seq&&!p.removed&&owner(p)).sort((a,b)=>b.seq-a.seq)[0];
    if(!p)return 'No matching waiting request. For a current request use !skip.';
    p.removed=true;this.scheduleCheck(500);
    return report('Marked '+described(p)+' to skip when it starts. Already in Spotify.','removed');
  }
  if(!current||!status.item?.id||status.item.id!==current||!validTrack(status.item))error('No confirmed Spotify song on this device.');
  if(op==='!skip'){
    if(!staff&&(!this.playing||this.playing.track!==current||!owner(this.playing)))error('Only the requester, SkyraStyles or an authorized mod can skip.');
    const what=(!this.playing&&this.s.cfg.features?.hideOther)||status.device.is_private_session?'the current song':trackTitle(status.item)+credit(this.playing);
    await this.skip(a,current,()=>{
      if(!authorized()&&!(this.playing?.track===current&&this.playing.uid===w.uid))error('Skip permission changed.');
    });
    return report('Skipped '+what+'.','skipped');
  }
  if(!staff)error('Only SkyraStyles and authorized mods can save songs.');
  const playlist=this.s.cfg.suite?.playlist;
  if(playlist){
   if(!/^[A-Za-z0-9]{22}$/.test(playlist))error('Check your playlist in SkySuite.');
   await this.call(a,'playlists/'+playlist+'/items?'+new URLSearchParams({uris:'spotify:track:'+current}),'POST',()=>{
    this.permitted(a);if(!authorized()||playlist!==this.s.cfg.suite?.playlist)error('Save permission or destination changed.');
   });
   return report('Saved the current song to the selected Spotify playlist.','saveNotice');
  }
  await this.call(a,'me/library?'+new URLSearchParams({uris:'spotify:track:'+current}),'PUT',()=>{this.permitted(a);if(!authorized())error('Save permission changed.')});
  return report('Saved the current song to the Spotify library.','saveNotice');
 }
 async skip(a,id,checkAccess=()=>{}){
  this.permitted(a);
  if(Date.now()-this.lastSkip<3000)error('A skip was just sent. Check playback.');
  const state=await this.call(a,'me/player');
  this.verify(state,a);this.permitted(a);
  if(!validTrack(state.item)||state.item.id!==id)error('Song changed. Skip cancelled.');
  if(state.actions?.disallows?.skipping_next)error('Spotify cannot skip this track.');
  await this.call(a,'me/player/next?'+new URLSearchParams({device_id:a.device}),'POST',()=>{
    this.permitted(a);checkAccess();this.lastSkip=Date.now();this.playing=null;a.now=null;a.note='Switching tracks…';this.scheduleCheck(850);
  });
 }
 handleControl(w,op,arg,report){
  const staff=staffFor(this.s.cfg,w,op);
  if(op==='!voteskip')return Promise.resolve('Only the requester, SkyraStyles or an authorized mod can skip.');
  if(!staff&&!['!skip','!remove','!song','!queue','!next','!position'].includes(op))return Promise.resolve('Only SkyraStyles and authorized mods can save songs.');
  if(arg&&(op!=='!remove'||!staff||!/^@\w{1,25}$/.test(arg)))return Promise.resolve('Only authorized mods may target a requester with !remove @name.');
  const target=arg.slice(1).toLowerCase();
  if(!staff&&!w.uid)return Promise.resolve('No verified requester.');
  if(op==='!skip'&&!staff&&this.playing?.uid!==w.uid&&!this.waiting.some(p=>p.uid===w.uid))return Promise.resolve('Only the requester, SkyraStyles or an authorized mod can skip.');
  if(op==='!remove'){
    const candidate=[...this.holds,...this.jobs,this.inFlight].filter(j=>j&&!j.op&&!j.cancelled&&!j.committed&&!j.finished&&j.a===this.session&&
      (staff?(!target||j.w.user===target):w.uid===j.w.uid)).sort((a,b)=>b.seq-a.seq)[0];
    const newestSent=this.waiting.filter(p=>!p.removed&&(staff?(!target||p.user===target):p.uid===w.uid)).reduce((n,p)=>Math.max(n,p.seq),0);
    if(candidate&&candidate.seq>newestSent){
     candidate.cancelled=true;clearTimeout(candidate.timer);this.holds.delete(candidate);
     this.jobs=this.jobs.filter(j=>j!==candidate);
     candidate.resolve('Request cancelled.');
     const pick={...parsePick(candidate.input),...candidate.w};
     return Promise.resolve(report('Removed '+described(pick)+' before Spotify delivery.','removed'));
    }
  }
  return new Promise(resolve=>this.addJob({op,w,target,report,staff,seq:this.seq,time:Date.now(),a:this.session,priority:10,epoch:this.epoch,resolve}));
 }
 route(w,text,notify=()=>{},report=x=>x){
  if(!this.session)return null;
  const [op,...rest]=clean(text).split(' '),input=rest.join(' ');
  if(filterWords(this.s.cfg.users).some(u=>u.replace(/^@/,'')===w.user)&&w.role!=='host')return Promise.resolve('');
  const cmd=op.toLowerCase(),features=this.s.cfg.features;
  if(['!songcommands','!srhelp'].includes(cmd))return null;
  if(['!song','!queue','!next','!position'].includes(cmd)&&(features?.[cmd==='!song'?'song':'queue']===false||!this.s.cfg.replies))return Promise.resolve('');
  if(!modCommandAllowed(this.s.cfg,w,cmd))return Promise.resolve('Command unavailable.');
  if(['!song','!queue','!next','!position','!remove','!skip','!save','!like','!addtolibrary'].includes(cmd)){
   const delay=commandWait(this.s,w,cmd,input);if(delay)return Promise.resolve(delay);
  }
  if(['!song','!queue','!next','!position'].includes(cmd)){
   // One public answer covers a burst of simultaneous lookups.
   const a=this.session,keys=a.reads??=new Map(),now=Date.now();
   for(const [key,until] of keys)if(until<=now)keys.delete(key);
   const key=cmd==='!position'?cmd+w.uid:cmd;
   if(keys.has(key)||keys.size>=8)return Promise.resolve('');
   keys.set(key,Infinity);
   return this.handleControl(w,cmd,'',report).finally(()=>keys.set(key,Date.now()+2500));
  }
  if(['!remove','!skip','!save','!like','!addtolibrary','!voteskip'].includes(op.toLowerCase()))return this.handleControl(w,op.toLowerCase(),input,report);
  if(op.toLowerCase()!==this.s.cfg.alias||!input||['on','off','status'].includes(input.toLowerCase()))return null;
  if(!this.s.cfg.open)return Promise.resolve('Requests are closed.');
  if(this.channel()!=='skyrastyles')return Promise.resolve('Check the connected Twitch channel.');
  if(this.s.cfg.onlyLocal)return Promise.resolve('Local files only. Disable Spotify auto-queue first.');
  try{if(!parsePick(input).link&&features?.linksOnly&&w.role!=='host')return Promise.resolve('Use a full Spotify track link.')}catch(e){return Promise.resolve(e.message)}
  const job={w,input,report,seq:++this.seq,a:this.session,epoch:this.epoch,time:Date.now(),priority:this.s.cfg.rules[w.role]?.priority||0};
  return new Promise(resolve=>{
    job.resolve=resolve;
    if(!job.a.undo)return this.addJob(job);
    try{this.admission(w,input)}catch(e){
     if(!this.waiting.length||!['Already requested.','Queue is full.','Your queue limit is reached.'].includes(e.message))return resolve(e.message);
    }
    this.holds.add(job);if(features?.undoTip)notify('Received. Use !remove within '+job.a.undo+'s to cancel.');
    job.timer=setTimeout(()=>{this.holds.delete(job);this.addJob(job)},job.a.undo*1000);
  });
 }
 async drain(){
  if(this.inFlight)return;
  while(this.jobs.length){
   const job=this.inFlight=this.jobs.shift();
   let result;
   try{result=job.op?await this.control(job):await this.deliver(job)}
   catch(e){result=e instanceof QueueError?e.message:'Spotify unavailable. Check the private player.'}
   if(job.a===this.session)this.message=result;
   job.finished=true;job.resolve(result);
   if(this.delay&&job.epoch===this.epoch)await wait(this.delay);
   this.inFlight=null;
  }
 }
 guard(job){
  if(job.cancelled||job.a!==this.session||this.epoch!==job.epoch||this.channel()!=='skyrastyles'||!this.s.cfg.open||this.s.cfg.onlyLocal)error('Request cancelled. Check intake status.');
  if(Date.now()-job.time>120000+job.a.undo*1000)error('Request timed out. Please try again.');
 }
 async expand(p){
  // Only ask approved short-link hosts for redirect headers. Never forward credentials or fetch a target page.
  const help='Could not expand this short link. Use Share → Copy song link in Spotify or paste the full open.spotify.com/track link.';
  const signal=AbortSignal.timeout(5500);
  for(let n=0;p.short&&n<3;n++){
    let response;
    try{response=await this.fetch(p.raw,{method:'HEAD',redirect:'manual',credentials:'omit',signal})}
    catch{error(help)}
    const href=response.headers?.get('location');
    if(!href||![301,302,303,307,308].includes(response.status))error(help);
    try{p=parsePick(href)}catch{error(help)}
    if(!p.link)error(help);
  }
  if(p.short)error(help);
  return p;
 }
 async lookup(a,p){
  if(p.link)return [await this.call(a,'tracks/'+p.key.slice(3))];
  const search=async q=>(await this.call(a,'search?'+new URLSearchParams({q,type:'track',limit:'10'})))?.tracks?.items||[];
  const matches=await search(p.raw);
  const simple=norm(p.raw);
  if(!matches.length&&simple&&simple!==p.raw.toLowerCase()&&a===this.session)return search(simple);
  return matches;
 }
 async inspect(text,role){
  const a=this.session;
  if(!a)error('Connect Spotify and enable auto-queue first.');
  if(this.inspecting)error('A check is already running.');
  this.inspecting=true;
  try{
    const s=clean(text),alias=this.s.cfg.alias;
    const input=s.toLowerCase().startsWith(alias+' ')?s.slice(alias.length+1):s;
    const p={...await this.expand(parsePick(input)),role};
    if(!p.link&&this.s.cfg.features?.linksOnly&&role!=='host')error('Links only is on. Use a full Spotify track link.');
    if(!p.link&&filterWords(this.s.cfg.block).some(x=>p.raw.toLowerCase().includes(x)))error('Blocked by the channel keyword filter.');
    if(a!==this.session)error('Session changed. Try again.');
    const t=matchTrack(p,await this.lookup(a,p));
    if(a!==this.session)error('Session changed. Try again.');
    const summary=trackTitle(t)+' • '+rating(t)+' • ';
    try{verifyTrack(p,t,this.s.cfg,a)}catch(e){if(e instanceof QueueError)return summary+e.message;throw e}
    return summary+'Passes track filters for this role.';
  }finally{this.inspecting=false}
 }
 async deliver(job){
  if(this.checking)await this.checking;
  this.guard(job);
  const {a,w}=job;
  let input=job.input;
  // Reject invalid or blocked input and active cooldowns before any network calls.
  let p;
  try{p=this.admission(w,input)}
  catch(e){
   if(!this.waiting.length||!['Already requested.','Queue is full.','Your queue limit is reached.'].includes(e.message))error(e.message);
  }
  if(parsePick(input).short){
    input=(await this.expand(parsePick(input))).raw;this.guard(job);
  }
  const {current,queued,visible=[]}=await this.reconcile(a);
  this.guard(job);
  try{p=this.admission(w,input)}catch(e){error(e.message)}
  const results=await this.lookup(a,p);
  let t;
  const verify=()=>{
   this.guard(job);
   try{this.admission(w,input)}catch(e){error(e.message)}
   const cfg=this.s.cfg;
   t=selectTrack(p,results,cfg,a);
   if(current===t.id||queued.has(t.id)||this.waiting.some(x=>x.track===t.id))error('Already playing or queued.');
   checkRepeat(this.s,t,visible,this.waiting,Date.now());
   const last=this.s.recent[key(t.id)];
   if(cfg.suite?.gap){
    const versions=trackKeys(t).versions;
    if((this.s.observed||[]).slice(0,cfg.suite.gap).some(x=>x.id===t.id||cfg.matchVersions&&x.versions.some(k=>versions.includes(k))))
     error('Wait for more songs before repeating this track.');
   }else if(cfg.repeat&&last&&Date.now()-last<cfg.repeat*60000)error('That track was queued recently.');
  };
  verify();
  await this.call(a,'me/player/queue?'+new URLSearchParams({uri:'spotify:track:'+t.id,device_id:a.device}),'POST',()=>{verify();job.committed=true});
  if(this.session!==a)return 'Spotify accepted the request before disconnect.';
  const time=Date.now();
  const {artist,versions}=trackKeys(t);
  if(artist&&this.s.cfg.artistMinutes)this.s.recent[artist]=time;
  if(this.s.cfg.matchVersions)for(const k of versions)this.s.recent[k]=time;
  const entry={...p,versions,...details(t),title:trackTitle(t),seq:job.seq,track:t.id,seen:false,sentAt:time};
  this.waiting.push(entry);this.scheduleCheck(this.waiting.some(x=>x.removed)?1500:5000);
  this.sent++;this.s.recent[key(t.id)]=time;this.s.recent[p.key]=time;
  if(w.role!=='host'){
    const u='u'+w.uid;this.s.usage[u]={count:(this.s.usage[u]?.count||0)+1,last:time};
  }
  this.save();return job.report(described(entry)+' has been added to the queue.','added');
 }
}
