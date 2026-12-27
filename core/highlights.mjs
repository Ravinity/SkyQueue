import {clean} from './engine.mjs';

export const stamp=n=>[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':');
export class Highlights{
 constructor(modules){this.m=modules}
 cancel(){this.ctrl?.abort()}
 route(w,op,args,practice){
  const {state,bot}=this.m,c=state.cfg;
  if(!c.suite.clips||!w.uid||c.users.toLowerCase().split(/[,\n]/).some(x=>x.trim().replace(/^@/,'')===w.user)&&w.role!=='host')return '';
  if(!['mod','host'].includes(w.role))return 'Highlights are for moderators and the broadcaster.';
  const action=op==='!highlight'?args.shift()?.toLowerCase():op==='!starthighlight'?'start':'stop';
  if(!['start','stop'].includes(action)||action==='stop'&&args.length)return 'Use !highlight start [title] or !highlight stop.';
  const title=clean(args.join(' ')).replace(/[\u200b-\u200f\ufeff]/gu,'').trim()||'Highlight';
  if([...title].length>100||/https?:|www\.|[<>]/i.test(title)||c.suite.blocked.toLowerCase().split(/[,\n]/).some(x=>x.trim()&&title.toLowerCase().includes(x.trim())))return 'Choose a permitted highlight title up to 100 characters.';
  if(practice)return 'Preview • Highlight '+action+' marker';
  if(bot.view.status!=='Connected'||bot.view.login!==bot.owner||!bot.auth)return '';
  if(!bot.scopes.split(' ').includes('channel:manage:broadcast'))return 'Reconnect Twitch in Accounts to allow highlight markers.';
  if(this.ctrl)return 'Wait for the current highlight marker.';
  if(action==='stop'&&!state.activeHighlight)return 'No active highlight. Use !highlight start [title].';
  return this.mark(w,action,title);
 }
 async mark(w,action,title){
  const {bot,state,fetcher,save}=this.m,run=bot.run,ctrl=this.ctrl=new AbortController();
  const active=()=>!ctrl.signal.aborted&&run===bot.run&&state.cfg.suite.clips;
  const api=(path,body)=>fetcher('https://api.twitch.tv/helix/'+path,{
   method:body?'POST':'GET',redirect:'error',signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(9000)]),
   headers:{Authorization:'Bearer '+bot.auth.access_token,'Client-Id':bot.client,'Content-Type':'application/json'},
   body:body?JSON.stringify(body):undefined});
  try{
   const lookup=await api('streams?user_id='+encodeURIComponent(bot.uid));
   if(!active())return '';
   if(!lookup.ok)return 'Could not check the live stream. Try again.';
   const stream=(await lookup.json()).data?.find(x=>x.user_id===bot.uid&&x.type==='live');
   if(!active())return '';
   if(!stream?.id)return 'Highlights require a live stream with VOD storage enabled.';
   const old=state.activeHighlight;
   if(old&&old.stream!==stream.id){delete state.activeHighlight;save()}
   const start=state.activeHighlight;
   if(action==='start'&&start)return 'Highlight already started at '+stamp(start.at)+'. Use !highlight stop.';
   if(action==='stop'&&!start)return 'No highlight started on this broadcast.';
   const name=start?.title||title;
   const result=await api('streams/markers',{user_id:bot.uid,description:action.toUpperCase()+' • '+name});
   if(!active())return '';
   if(!result.ok)return [401,403].includes(result.status)?'Reconnect Twitch and grant broadcast access.':'Marker failed. Check that you are live and storing past broadcasts.';
   const marker=(await result.json()).data?.[0],at=marker?.position_seconds;
   if(!active())return '';
   if(!marker?.id||!Number.isSafeInteger(at)||at<0||start&&at<start.at)throw Error();
   const entry={stream:stream.id,at,id:marker.id,title:name,user:w.user};
   if(!start){
    state.activeHighlight=entry;save();
    return 'Highlight started • '+stamp(at)+' • '+name;
   }
   delete state.activeHighlight;
   state.highlights=[{...start,end:at,stopId:marker.id,stoppedBy:w.user},...(state.highlights||[])].slice(0,30);
   save();
   return 'Highlight marked • '+stamp(start.at)+'–'+stamp(at)+' ('+stamp(at-start.at)+') • '+name;
  }catch{return active()?'Marker unconfirmed. Check Twitch Highlighter before retrying.':''}
  finally{this.ctrl=null}
 }
}
