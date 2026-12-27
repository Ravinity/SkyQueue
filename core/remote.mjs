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
  if(!allowed())return '';
  const command=text.trim().toLowerCase();
  if(!['!skyupdate','!skyupdate force'].includes(command))return 'Use !skyupdate to check or !skyupdate force to install and restart.';
  if(!installed)return 'Updates require an installed Windows edition.';
  if(busy||updates.applying)return 'Update already in progress.';
  if(command==='!skyupdate'&&Date.now()-last<10000)return 'Check again shortly.';
  busy=true;last=Date.now();
  try{
   await updates.check();
   if(!allowed())return '';
   const v=updates.available;
   if(!v)return updates.message==='SkyQueue is up to date.'?'SkySuite is up to date.':'Update check unavailable. Check Accounts.';
   if(command==='!skyupdate')return 'SkySuite '+v.version+' is available.';
   await apply(v.version,allowed);
   return '';
  }catch{return 'Update was not started. Check Accounts.'}
  finally{busy=false}
 };
}
