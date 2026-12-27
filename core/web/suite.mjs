const el=id=>document.getElementById(id);
let obsSaved=false,raidStatus='',cfg,delegated=false,working=false,dirty=false,paused=false;
const switches=['music','review','clips','fx','voice','raidEnd'];
for(const name of ['voiceAudience','clipAudience']){
 for(const [k,v] of [['all','Everyone'],['regulars','Subs, VIPs + mods'],['mods','Mods + owner'],['owner','Owner only']])el(name).add(new Option(v,k));
}
async function call(type,args={}){
 const response=await fetch('/api',{method:'POST',headers:{'X-Sky':'1','Content-Type':'application/json'},body:JSON.stringify({type,...args})});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Reconnect the desk.');return data;
}
function note(message,error=false){el('notice').textContent=message;el('notice').className=error?'error':''}
function buttons(){
 el('save').disabled=el('delegate').disabled=el('boards').disabled=working||!cfg;
 el('blocked').disabled=working;
 el('test').disabled=!cfg?.fx;el('pause').disabled=!cfg?.fx||paused;el('restore').disabled=!cfg?.fx||!paused;
 el('armRaid').disabled=!cfg?.raidEnd;el('forgetOBS').disabled=!obsSaved;
 el('secret').placeholder=obsSaved?'Saved • Enter a new password to replace':'Enter the OBS WebSocket password';
 el('raidStatus').textContent=!cfg?.raidEnd?'Off':raidStatus||'Connect Twitch and save the OBS password once.';
 el('voiceTest').disabled=el('voiceStop').disabled=!cfg?.voice;
 el('delegate').textContent=delegated?'Revoke Ravinity_':'Allow Ravinity_';
 el('grant').textContent=delegated?'Allowed':'Off';
 el('saved').textContent=dirty?'Unsaved fields • Switches save separately.':'Switches save immediately. Save field edits below.';
}
async function refresh(){
 const s=await call('state');if(working)return;
 if(!cfg){
  cfg=s.cfg.suite;
  for(const [key,v] of Object.entries(cfg))if(el(key)){
   if(switches.includes(key))el(key).checked=v;else el(key).value=v;
  }
  note('');
 }else if(cfg.revision!==s.cfg.suite.revision)note('Another window changed settings. Reload to continue.',true);
 obsSaved=s.modules.obsSaved;raidStatus=s.modules.raidStatus;
 delegated=s.delegated;paused=s.fxRestore;
 el('account').textContent=s.twitch.status+' · '+(s.twitch.login||'Twitch');
 el('clipState').textContent=!cfg.clips?'Off':!s.modules.clipReady?'Reconnect Twitch in Accounts to allow clips.':s.modules.clips||'Ready for !clip while live.';
 el('voiceState').textContent=cfg.voice?s.modules.voice||'Ready for !tts.':'Off';
 el('fxState').textContent=paused?'Saved placements pending restore. Check OBS if a switch failed.':'';
 const fmt=n=>[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':');
 const current=s.activeHighlight;
 el('markerState').textContent=!cfg.clips?'Off':!s.modules.clipReady?'Connect Twitch to mark highlights.':current?'Last open marker • '+fmt(current.at)+' • '+current.title:'Ready while live.';
 const markers=el('markerLog');markers.replaceChildren();
 for(const h of s.highlights||[]){
  const row=document.createElement('p');row.textContent=fmt(h.at)+'–'+fmt(h.end)+' • '+h.title+' • @'+h.user+' • Stream '+h.stream;markers.append(row);
 }
 if(!markers.childElementCount)markers.textContent='No marked segments yet.';
 const log=el('clipLog');log.replaceChildren();
 for(const clip of s.clipLog||[]){
  if(!/^https:\/\/clips\.twitch\.tv\/[\w-]+$/.test(clip.url))continue;
  const a=document.createElement('a');a.href=clip.url;a.target='_blank';a.rel='noreferrer';a.textContent=clip.title+' · @'+clip.user+' · '+Math.round(clip.duration)+'s';log.append(a);
 }
 if(!log.childElementCount)log.textContent='No confirmed clips yet.';
 buttons();
}
async function run(task){
 if(working)return;working=true;buttons();note('Working…');
 try{note(await task())}catch(e){note(e.message,true)}
 finally{working=false;for(const key of switches)el(key).checked=cfg[key];buttons();await refresh().catch(e=>note(e.message,true))}
}
for(const key of switches)el(key).onchange=()=>{
 const enabled=el(key).checked;
 if(key==='music'&&!enabled&&!confirm('Disconnect music and clear Spotify tracking? Already queued songs may still play.')){el(key).checked=true;return}
 run(async()=>{
  cfg=(await call('suite',{values:{...cfg,[key]:enabled}})).values;
  if(!cfg.fx&&!cfg.raidEnd)el('secret').value='';
  return key==='clips'&&enabled?'SkyClips on. Reconnect Twitch in Accounts to grant clip access.':'Switch saved.';
 });
};
el('options').oninput=e=>{if(!switches.includes(e.target.id)&&e.target.id!=='secret'){dirty=true;buttons()}};
el('options').onsubmit=e=>{
 e.preventDefault();
 const values={...cfg};
 for(const key of Object.keys(cfg))if(el(key)&&!switches.includes(key))values[key]=typeof cfg[key]==='number'?el(key).valueAsNumber:el(key).value;
 run(async()=>{
  const old=cfg.playlist;
  cfg=(await call('suite',{values})).values;dirty=false;el('playlist').value=cfg.playlist;
  return cfg.playlist&&old!==cfg.playlist?'Saved. Reconnect Spotify in Accounts to allow playlist saves.':'Settings saved.';
 });
};
for(const action of ['pause','test','restore'])el(action).onclick=()=>run(async()=>{
 if(dirty)throw Error('Save settings before connecting to OBS.');
 const password=el('secret').value;el('secret').value='';
 return (await call('effects',{action,password})).message;
});
el('armRaid').onclick=()=>run(async()=>{
 if(dirty)throw Error('Save your settings before arming.');
 if(!confirm('Save this OBS password under your Windows login and automatically stop this OBS stream after confirmed outgoing raids, including Raid Now, on future broadcasts? Check that this OBS instance streams to your channel.'))return 'No changes made.';
 const password=el('secret').value;el('secret').value='';
 return (await call('armRaid',{confirm:true,password})).message;
});
el('forgetOBS').onclick=()=>run(async()=>{
 if(!confirm('Forget this OBS password and disarm outgoing raid detection?'))return 'No changes made.';
 el('secret').value='';
 await call('forgetOBS',{confirm:true});return 'Password removed. Auto-arm is inactive until you save a password.';
});
for(const type of ['voiceTest','voiceStop'])el(type).onclick=()=>run(async()=>{await call(type);return type==='voiceTest'?'Voice test requested. Check Windows audio.':'Voice stopped.'});
el('delegate').onclick=()=>{
 if(!delegated&&!confirm('Allow the verified Ravinity_ Twitch account to install newer releases and restart this app from chat, including while live?'))return;
 run(async()=>{delegated=(await call('delegate',{enabled:!delegated,confirm:true})).enabled;return delegated?'Update access granted to Ravinity_.':'Remote update access revoked.'});
};
await refresh().catch(e=>note(e.message,true));
setInterval(()=>{if(!working&&!document.hidden)refresh().catch(e=>note(e.message,true))},3000);
