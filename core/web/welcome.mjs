const $=id=>document.getElementById(id);
const show=(id,yes)=>$(id).hidden=!yes;
const say=(id,str)=>$(id).textContent=str;
let popup,first=true,busy=false,stopped=false,timer,version=0;
say('suggest','SkyQueueStyles'+crypto.getRandomValues(new Uint32Array(1))[0].toString(36));
async function post(type,params={}){
 const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Sky':'1'},body:JSON.stringify({type,...params}),signal:AbortSignal.timeout(type==='applyUpdate'?160000:30000)});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Please reconnect.');return data;
}
let offered='';
function render(v){
 const u=v.updates;
 if(u){
   offered=u.next||'';
   $('autoChecks').checked=u.enabled;
   $('checkNow').disabled=!!u.busy;
   show('applyUpdate',!!offered);show('notes',!!offered);
   $('applyUpdate').disabled=!!u.busy;
   if(u.link)$('notes').href=u.link;
   say('releaseStatus',u.busy?'Checking release…':u.message||'No release checked yet.');
 }
 const t=v.twitch,step=!v.ready?1:v.active||v.music===false?3:2;
 say('moduleNote',(v.music===false?'Music is off. ':'Music is on. ')+(v.clips?(v.ready&&!v.clipReady?'Reconnect Twitch for SkyClips.':'SkyClips uses clip and broadcast access for !clip and highlight markers.'):'Enable SkyClips before signing in to use !clip.'));
 say('readyLabel',v.music===false?'Twitch connected':'Spotify auto-queue connected');
 show('stop',v.music!==false);
 show('loading',false);
 for(const [i,name] of ['twitch','spotify','ready'].entries()){
  show(name,step===i+1);$('st'+(i+1)).className=step===i+1?'here':step>i+1?'done':'';
 }
 show('copyModId',!!v.client);$('copyModId').dataset.client=v.client||'';
 if(first){
  $('tid').value=v.client;$('sid').value=v.spotify;
  $('tinfo').open=!v.client;$('sinfo').open=!v.spotify;
  if(v.client)$('tinfo').querySelector('summary').textContent='Change Twitch Client ID';
  if(v.spotify)$('sinfo').querySelector('summary').textContent='Change Spotify Client ID';
  first=false;
 }
 const waiting=!!t.code;
 show('verify',waiting);
 show('disconnect',t.status!=='Offline'||v.active);
 show('tf',!waiting&&!/^(Getting code|Verifying|Joining|Reconnecting)/.test(t.status));
 say('twstatus',t.status==='Offline'?'':t.status);
 if(waiting){
  say('code',t.code);
  let url=new URL('https://www.twitch.tv/activate');
  try{const u=new URL(t.url);if(['https://www.twitch.tv','https://twitch.tv'].includes(u.origin)&&u.pathname.startsWith('/activate'))url=u}catch{}
  $('activate').href=url.href;
  if(popup){try{popup.location.replace(url.href)}catch{}popup=null}
 }else if(popup&&!t.status.startsWith('Getting code')){popup.close();popup=null}
 show('local',v.onlyLocal);show('sf',!v.retry&&!v.onlyLocal);show('again',v.retry&&!v.onlyLocal);
 if(v.music===false){say('title','Ready for chat');say('device','Music is off.');say('hint','Manage chat tools in SkySuite modules.');return}
 say('title',v.open?'Requests are open':'Requests are closed');
 say('device','Connected to '+v.device+'.');
 say('hint',v.open?'Try '+v.alias+' followed by a full Spotify track link in Twitch chat. Check the Spotify queue after the undo window.':'Type '+v.alias+' on in Twitch chat to accept new requests.');
}
async function poll(){
 const current=version;
 try{
  const v=await post('welcome');if(current!==version||stopped)return;
  if($('error').dataset.offline){say('error','');delete $('error').dataset.offline}
  render(v);
 }catch(e){if(current===version&&!stopped){say('error','Cannot reach SkyQueue. Reopen the desktop shortcut.');$('error').dataset.offline='1'}}
}
async function act(fn){
 if(busy||stopped)return;busy=true;version++;clearInterval(timer);say('error','');
 try{await fn()}catch(e){if(popup){popup.close();popup=null}say('error',e.message)}
 finally{busy=false;if(!stopped){await poll();timer=setInterval(poll,1800)}}
}
for(const b of document.querySelectorAll('[data-copy]'))b.onclick=async()=>{
 const label=b.textContent;
 const str=b.id==='copyModId'?b.dataset.client:$(b.dataset.copy).textContent;
 try{await navigator.clipboard.writeText(str);b.textContent='Copied';setTimeout(()=>b.textContent=label,1500)}
 catch{prompt('Copy this value',str)}
};
$('tf').onsubmit=e=>{e.preventDefault();return act(async()=>{
 const client=$('tid').value.trim();
 if(!/^[a-z0-9]{12,64}$/i.test(client)){$('tinfo').open=true;$('tid').focus();throw Error('Enter the public Twitch Client ID.')}
 popup=window.open('about:blank','_blank');if(popup){popup.opener=null;popup.document.body.textContent='Getting your Twitch sign-in link…'}
 await post('connect',{client});
})};
$('sf').onsubmit=e=>{e.preventDefault();return act(async()=>{
 const client=$('sid').value.trim();
 if(!/^[a-f0-9]{32}$/i.test(client)){$('sinfo').open=true;$('sid').focus();throw Error('Enter the public Spotify Client ID.')}
 const {url}=await post('spotifyStart',{client});location.assign(url)
})};
$('retry').onclick=()=>act(async()=>{
 $('retry').disabled=true;
 try{if((await post('retryDevice')).retry)throw Error('No controllable device found yet. Play a song in Spotify and retry.')}
 finally{$('retry').disabled=false}
});
$('stop').onclick=()=>act(()=>post('disarm'));
$('disconnect').onclick=()=>act(()=>post('disconnect'));
for(const id of ['music','extras'])$(id).onclick=()=>act(()=>post('folder',{music:id==='music'}));
$('checkNow').onclick=()=>act(async()=>{
 $('checkNow').disabled=true;say('releaseStatus','Checking GitHub…');
 await post('checkUpdate');
});
$('autoChecks').onchange=e=>act(()=>post('updatePreference',{enabled:e.target.checked}));
$('applyUpdate').onclick=()=>act(async()=>{
 if(!offered||!confirm('Install SkyQueue '+offered+' from Ravinity/SkyQueue on GitHub? This will restart the app, end sign-ins and clear active Spotify request tracking. Wait until after your stream.'))return;
 $('applyUpdate').disabled=true;say('releaseStatus','Downloading and verifying the update…');
 try{
  await post('applyUpdate',{confirm:true,next:offered});
  stopped=true;document.querySelector('main').textContent='Update started. SkyQueue will reopen in a new tab. Sign back in there.';
 }catch(err){alert(err.message);throw err}
});
$('quit').onclick=()=>act(async()=>{
 if(confirm('Quit SkyQueue and disconnect chat and auto-queue?')){
  await post('quit');stopped=true;document.querySelector('main').textContent='SkyQueue has stopped. You can close this tab.';
 }
});
await poll();timer=setInterval(poll,1800);
window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
