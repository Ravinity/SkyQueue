import {version} from './updates.mjs';
const current='SkySuite v'+version;
export const isUpdate=text=>/^!skyupdate(?:\s|$)/i.test(text);

// Only the replacement process can report completion. Older 2.1.0 launchers
// identify the forced restart through their validated encrypted session.
export function completionNotice(env,bot,resume){
 const ticket=env.SKY_UPDATE_NOTICE;
 delete env.SKY_UPDATE_NOTICE;
 const uid=ticket?ticket.split(':')[2]:resume?.uid;
 if(!/^\d+$/.test(uid||''))return;
 if(ticket?ticket!==version+':'+bot.owner+':'+uid:
    resume?.version!==version||resume?.owner!==bot.owner)return;
 let pending=true;
 return ()=>{
  if(!pending||bot.view.status!=='Connected'||bot.view.login!==bot.owner||bot.uid!==uid)return;
  pending=false;
  if(!bot.muted?.())bot.say('Update complete • '+current+' is running. Twitch chat reconnected.',true);
 };
}
// Opt-in delegation is pinned to Twitch's numeric identity. No arbitrary URLs or version overrides.
export async function resolveDelegate(bot,fetcher=fetch){
 const run=bot.run;
 if(!bot.auth||bot.view.status!=='Connected'||bot.view.login!==bot.owner)throw Error('Sign in to Twitch first.');
 const r=await fetcher('https://api.twitch.tv/helix/users?login=ravinity_',{
  redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+bot.auth.access_token,'Client-Id':bot.client}});
 const user=r.ok&&(await r.json()).data?.[0];
 if(run!==bot.run||user?.login!=='ravinity_'||!/^\d+$/.test(user.id))throw Error('Could not verify Ravinity_ on Twitch.');
 return user.id;
}
export function remoteHandler({bot,state,updates,installed,apply}){
 let busy=false,last=0;
 return async function(w,text){
  const run=bot.run;
  const allowed=()=>bot.run===run&&bot.view.status==='Connected'&&bot.view.login===bot.owner&&
   !!w.uid&&(w.role==='host'&&w.user===bot.owner&&w.uid===bot.uid||
   w.user==='ravinity_'&&w.uid===state.delegateId);
  if(!allowed()||!isUpdate(text))return '';
  const command=text.trim().toLowerCase().replace(/\s+/g,' ');
  if(!['!skyupdate','!skyupdate force'].includes(command))return 'Use !skyupdate to check or !skyupdate force to install and restart.';
  if(!installed)return current+' • Updates require an installed Windows edition.';
  if(busy||updates.applying)return current+' • Update already in progress.';
  if(command==='!skyupdate'&&Date.now()-last<10000)return current+' • Check again shortly.';
  busy=true;last=Date.now();
  try{
   await updates.check();
   if(!allowed())return '';
   const v=updates.available;
   if(!v)return current+(updates.message==='SkyQueue is up to date.'?' is up to date.':' • Update check unavailable. Check Accounts.');
   if(command==='!skyupdate')return current+' is running • v'+v.version+' is available.';
   await apply(v.version,allowed,async()=>{
    if(!allowed())throw Error('Access changed.');
    if(state.cfg.replies)await bot.updateNotice('@'+w.user+' Update starting • '+current+' → v'+v.version+'. Restarting shortly.');
    if(!allowed())throw Error('Access changed.');
   });
   return '';
  }catch{return allowed()?'Update failed • Still running '+current+'. Check Accounts.':''}
  finally{busy=false}
 };
}
