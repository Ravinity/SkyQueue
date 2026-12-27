// Only the connected creator can import Twitch results. Never forward pasted URLs, cookies or chat.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {tidy,check} from './director.mjs';
export const scope='channel:manage:clips';
export const owner='skyrastyles';
export const day=86400000;
const run=promisify(execFile);
const number=x=>typeof x==='string'&&/^\d{1,24}$/.test(x);
const clipID=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(x);
export function connected(b){
 return b.owner===owner&&b.view?.status==='Connected'&&b.view.login===owner&&number(b.uid)&&!!b.auth?.access_token;
}
export function canDownload(b){return connected(b)&&b.scopes.split(' ').includes(scope)}
export function helix(bot,transport=fetch){
 check(connected(bot),'Sign in as SkyraStyles in Accounts.');
 const uid=bot.uid,generation=bot.run;
 const current=()=>connected(bot)&&bot.run===generation&&bot.uid===uid;
 return async(route,params={})=>{
  check(current(),'Twitch connection changed. Refresh the list.');
  const url=new URL('https://api.twitch.tv/helix/'+route);
  url.search=new URLSearchParams(params);
  let r;
  try{r=await transport(url.href,{signal:AbortSignal.timeout(20000),redirect:'error',
   headers:{Authorization:'Bearer '+bot.auth.access_token,'Client-Id':bot.client}})}
  catch{throw Error('Twitch is unavailable. Check the connection and try again.')}
  check(r.ok,r.status===429?'Twitch rate limit. Try again later.':r.status===401||r.status===403?'Reconnect SkyraStyles in Accounts and approve the requested access.':'Twitch could not return the requested items.');
  const j=await r.json().catch(()=>null);
  check(current()&&Array.isArray(j?.data),'Twitch response or connection changed. Refresh again.');
  return j;
 };
}
function vodDuration(s){
 const m=/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(s);
 return m?(+m[1]||0)*3600+(+m[2]||0)*60+(+m[3]||0):0;
}
export function parseItem(kind,v,uid,live=''){
 if(!v||!number(uid)||!['clip','vod'].includes(kind))return;
 const isClip=kind==='clip',id=v.id,at=Date.parse(v.created_at),title=tidy(v.title,110)||'Untitled';
 if(!Number.isFinite(at))return;
 if(isClip){
  if(v.broadcaster_id!==uid||v.broadcaster_name?.toLowerCase()!==owner||!clipID(id))return;
 }else if(v.user_id!==uid||v.user_login!==owner||v.type!=='archive'||v.viewable!=='public'||!number(id)||live&&(!v.stream_id||v.stream_id===live))return;
 const duration=isClip?v.duration:vodDuration(v.duration);
 if(!Number.isFinite(duration)||duration<3||duration>=86400)return;
 return {key:kind+':'+id,id,kind,at,title,duration,
  ...(isClip?{vod:number(v.video_id)?v.video_id:null,offset:Number.isFinite(v.vod_offset)&&v.vod_offset>=0?v.vod_offset:null}:{}),
  views:Number.isSafeInteger(v.view_count)?v.view_count:0};
}
async function liveId(api,uid){
 const {data}=await api('streams',{user_id:uid});
 if(!data.length)return '';
 check(data.length===1&&data[0].user_id===uid&&number(data[0].id),'Could not confirm which broadcast is live.');
 return data[0].id;
}
export async function catalogue(bot,days,until=Date.now(),transport=fetch){
 check([1,7,30,90,365].includes(days)&&Number.isFinite(until)&&until>0&&until<=Date.now()+60000,'Choose a valid date range.');
 const api=helix(bot,transport),uid=bot.uid,from=until-days*day,found=new Map();
 const live=await liveId(api,uid);
 let capped=false;
 function add(kind,v){
  const row=parseItem(kind,v,uid,live);
  if(row&&row.at>=from&&row.at<=until)found.set(row.key,row);
 }
 let cursor='';
 for(let i=0;i<25;i++){
  const {data,pagination}=await api('videos',{user_id:uid,type:'archive',sort:'time',first:100,...(cursor?{after:cursor}:{})});
  for(const v of data)add('vod',v);
  cursor=pagination?.cursor;
  if(!cursor||Date.parse(data.at(-1)?.created_at)<from)break;
  if(i===24)capped=true;
 }
 // Twitch orders clips by views, rounds filters to the minute and caps pagination.
 // Split dense windows rather than silently omitting quieter moments.
 let budget=115;
 async function window(lo,hi){
  let after='',n=0;
  do{
   if(--budget<0){capped=true;return}
   const q={broadcaster_id:uid,first:100,started_at:new Date(lo).toISOString(),ended_at:new Date(hi).toISOString()};
   const {data,pagination}=await api('clips',after?{...q,after}:q);
   for(const c of data)add('clip',c);
   n+=data.length;after=pagination?.cursor;
   if(n>=1000){
    if(hi-lo<=120000){capped=true;return}
    const mid=Math.floor((lo+hi)/120000)*60000;
    await window(mid,hi);await window(lo,mid);return;
   }
  }while(after);
 }
 for(let end=until;end>from&&budget>0;end-=7*day)await window(Math.max(from,end-7*day),end);
 return {items:[...found.values()].sort((a,b)=>b.at-a.at),capped:capped||budget<=0};
}
export function focusRanges(v,items,duration){
 if(v.kind!=='vod')return [];
 return items.filter(c=>c.kind==='clip'&&c.vod===v.id&&Number.isFinite(c.offset)&&c.offset>=0&&c.offset<duration)
  .sort((a,b)=>b.views-a.views).flatMap(c=>{
   const start=Math.max(0,c.offset-6),end=Math.min(duration,c.offset+c.duration+5,start+60);
   return end-start>=3?[{start,end,title:tidy(c.title,72),type:'focus'}]:[];
  }).slice(0,100).sort((a,b)=>a.start-b.start);
}
export function mediaURL(raw){
 let u;try{u=new URL(raw)}catch{}
 check(u?.protocol==='https:'&&!u.port&&!u.username&&!u.password&&
  ['twitchcdn.net','ttvnw.net','twitch.tv'].some(h=>u.hostname.endsWith('.'+h)),'Twitch has no supported clip file for this item.');
 return u.href;
}
export async function downloadClip(bot,row,out,signal,transport=fetch){
 check(canDownload(bot)&&clipID(row.id),'Enable clip downloads and reconnect Twitch in Accounts.');
 const api=helix(bot,transport),uid=bot.uid;
 const {data}=await api('clips/downloads',{broadcaster_id:uid,editor_id:uid,clip_id:row.id});
 const file=data.find(x=>x.clip_id===row.id);
 check(file,'This clip is unavailable or no longer accessible.');
 const url=mediaURL(file.landscape_download_url||file.portrait_download_url);
 try{
  const r=await transport(url,{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(300000)])});
  if(!r.ok||!r.body)throw Error();
  await pipeline(r.body,async function*(input){
   let total=0;
   for await(const piece of input){total+=piece.length;if(total>1024**3)throw Error();yield piece}
   if(!total||r.headers.get('content-length')&&total!==Number(r.headers.get('content-length')))throw Error();
  },createWriteStream(out,{flags:'wx',mode:0o600}),{signal});
 }catch{throw Error('Clip transfer failed or was interrupted. Try again.')}
}
export function vodArgs(id){
 check(number(id),'Invalid Twitch broadcast.');
 return ['--ignore-config','--no-plugin-dirs','--no-playlist','--no-progress','--no-overwrites',
  '--abort-on-unavailable-fragments','--retries','3','--fragment-retries','3','--socket-timeout','30',
  '--match-filter','uploader_id = skyrastyles & !is_live','-f','best[height<=1080]/best','--remux-video','mp4',
  '-o','media.%(ext)s','--','https://www.twitch.tv/videos/'+id];
}
export async function downloadVod(bot,row,cwd,signal,transport=fetch,exec=run){
 const api=helix(bot,transport),uid=bot.uid;
 const live=await liveId(api,uid),{data}=await api('videos',{id:row.id});
 const current=parseItem('vod',data[0],uid,live);
 check(current&&current.id===row.id&&Math.abs(current.duration-row.duration)<=3,'This broadcast changed, is live or is unavailable. Refresh Twitch.');
 try{await exec('yt-dlp',vodArgs(row.id),{windowsHide:true,timeout:21600000,signal,cwd,maxBuffer:1024**2})}
 catch{throw Error('Could not import this public VOD. Check yt-dlp, access and free space. You can use a creator download from Video Producer.')}
}

// Read the ID locally. Never visit a pasted link or pass its query to a downloader.
export function twitchLink(input){
 const fail='Paste a Twitch video or clip link from SkyraStyles.';
 check(typeof input==='string'&&input.length<=2048,fail);
 const raw=input.trim();
 const pattern=/^https:\/\/(www\.twitch\.tv|twitch\.tv|m\.twitch\.tv|clips\.twitch\.tv)(\/[a-z0-9_/-]+)(?:[?#][^\s\\]*)?$/i;
 const m=pattern.exec(raw);check(m,fail);
 const host=m[1].toLowerCase(),parts=m[2].slice(1).replace(/\/$/,'').split('/');
 if(host==='clips.twitch.tv'){
  check(parts.length===1&&clipID(parts[0])&&parts[0]!=='embed',fail);
  return {kind:'clip',id:parts[0]};
 }
 if(parts.length===3&&parts[0].toLowerCase()===owner&&parts[1]==='clip'&&clipID(parts[2]))
  return {kind:'clip',id:parts[2]};
 check(parts.length===2&&parts[0]==='videos'&&number(parts[1]),fail);
 const time=new URL(raw).searchParams.get('t');
 let offset=null;
 if(time!==null){
  offset=/^\d{1,5}$/.test(time)?Number(time):vodDuration(time);
  check(time.length>0&&/^(?:(?:\d{1,5}h)?(?:\d{1,5}m)?(?:\d{1,5}s)?|\d{1,5})$/.test(time),'Check the Twitch timestamp or remove it.');
  check(Number.isSafeInteger(offset)&&offset>=0&&offset<86400,'Check the Twitch timestamp or remove it.');
 }
 return {kind:'vod',id:parts[1],offset};
}
export function sourceLinks(text){
 check(typeof text==='string'&&text.length<=21000,'Paste a VOD or up to 10 clip links.');
 const lines=text.trim().split(/\s+/);
 check(lines.length<=10&&lines[0],'Paste a VOD or up to 10 clip links.');
 const links=lines.map(twitchLink);
 check(links.length===1||links.every(x=>x.kind==='clip'),'Use one VOD at a time or paste a group of clips.');
 return [...new Map(links.map(x=>[x.kind+':'+x.id,x])).values()];
}
export async function resolveLinks(bot,links,transport=fetch){
 const api=helix(bot,transport),uid=bot.uid;
 const results=[];
 for(const {kind,id,offset} of links){
  const live=kind==='vod'?await liveId(api,uid):'';
  const {data}=await api(kind==='vod'?'videos':'clips',{id});
  const row=parseItem(kind,data[0],uid,live);
  check(data.length===1&&row?.id===id,kind==='vod'?
    'Use a finished, public SkyraStyles past broadcast. Live, missing and restricted videos cannot be edited.':
    'One of these clips is unavailable or does not belong to SkyraStyles.');
  if(kind==='clip'){results.push({...row,focus:[]});continue}
  check(offset===null||offset<row.duration,'The timestamp is past the end of the VOD.');
  const found=[];
  // Clips are hints. The broadcast can still be sampled when a hint request is throttled.
  let hintWarning=false;
  try{
   const q={broadcaster_id:uid,first:100,started_at:new Date(row.at-120000).toISOString(),
    ended_at:new Date(row.at+row.duration*1000+600000).toISOString()};
   for(let page=0;page<3;page++){
    const reply=await api('clips',q);
    for(const c of reply.data){
     const item=parseItem('clip',c,uid);
     if(item&&item.vod===id)found.push(item);
    }
    q.after=reply.pagination?.cursor;
    if(!q.after)break;
   }
  }catch(e){
   if(!/rate limit|Twitch is unavailable|requested items/.test(e.message))throw e;
   hintWarning=true;
  }
  const focus=focusRanges(row,found,row.duration);
  if(offset!==null){
   const start=Math.max(0,Math.min(row.duration-60,offset-22));
   focus.unshift({start,end:Math.min(start+60,row.duration),type:'focus',title:'Shared timestamp'});
  }
  results.push({...row,focus,hintWarning});
 }
 return results;
}
