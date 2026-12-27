import {searchSongs} from './search.mjs';
const $=id=>document.getElementById(id);
const redirect_uri=location.origin+'/callback',store=sessionStorage;
const show=t=>$('message').textContent=t;
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const random=()=>b64(crypto.getRandomValues(new Uint8Array(48)));
let auth=JSON.parse(store.auth||'null'),generation=0,sending=false,until=0,device='',checked=0;
$('client').value=localStorage.client||'';
$('list').value=store.draft||'';
$('list').oninput=()=>{store.draft=$('list').value};
function status(){
 $('status').textContent=auth?'Connected':'Disconnected';$('status').className=auth?'pill':'pill off';
 $('steps').open=!auth;
}
$('connect').onclick=async()=>{
 const client_id=$('client').value.trim();
 if(!/^[a-f0-9]{32}$/i.test(client_id))return show('Check your Spotify Client ID.');
 const verifier=random(),state=random();
 const code_challenge=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
 localStorage.client=client_id;
 store.login=JSON.stringify({state,verifier,client_id});
 location.assign('https://accounts.spotify.com/authorize?'+new URLSearchParams({response_type:'code',redirect_uri,client_id,state,code_challenge,code_challenge_method:'S256',scope:'user-read-playback-state user-modify-playback-state user-library-modify playlist-modify-public playlist-modify-private'}));
};
$('exit').onclick=()=>{store.clear();location.replace('/')};
async function token(client_id,body){
 const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',body:new URLSearchParams({client_id,...body}),signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Authorization failed. Check the redirect URI and sign in again.');
 const x=await r.json();
 auth={client_id,access:x.access_token,refresh:x.refresh_token||body.refresh_token,expiry:Date.now()+x.expires_in*1000};
 store.auth=JSON.stringify(auth);status();
}
async function spotify(path,method='GET'){
 if(!auth)throw Error('Connect Spotify first.');
 if(Date.now()<until)throw Error('Rate limit. Please wait '+Math.ceil((until-Date.now())/1000)+' seconds.');
 if(auth.expiry-Date.now()<60000)await token(auth.client_id,{grant_type:'refresh_token',refresh_token:auth.refresh});
 const res=await fetch('https://api.spotify.com/v1/'+path,{method,headers:{Authorization:'Bearer '+auth.access},signal:AbortSignal.timeout(15000)});
 if(res.status===429){until=Date.now()+1000*(Number(res.headers.get('retry-after'))||60);throw Error('Spotify rate or account limit reached. Wait before retrying.')}
 if(res.status===401)throw Error('Reconnect Spotify.');
 if(res.status===403)throw Error('Check Premium, app access and device permissions.');
 if(res.status===404)throw Error('Track or device unavailable. Check Spotify.');
 if(!res.ok)throw Error('Spotify error '+res.status+'. Check before retrying.');
 return res.status===204||method==='POST'?null:res.json();
}
const describe=t=>t.name+' — '+t.artists.map(a=>a.name).join(', ');
async function check(){
 device='';checked=0;
 const state=await spotify('me/player');
 $('playing').textContent=state?.item?.artists?describe(state.item):'Your active device';
 $('device').textContent=state?.device?.name||'Start playback in Spotify and check again.';
 if(!state?.device?.id||state.device.is_restricted)throw Error('Start Spotify on a controllable device and check again.');
 device=state.device.id;checked=Date.now();
}
$('check').onclick=()=>check().then(()=>show('Device checked.')).catch(e=>show(e.message));
function allowed(t){
 return t&&t.artists&&t.id&&t.is_playable!==false&&(!$('clean').checked||t.explicit===false)&&(!+$('minutes').value||t.duration_ms<=+$('minutes').value*60000);
}
function render(query,tracks){
 const row=document.createElement('div');row.className='item stack';
 const label=document.createElement('small');label.textContent=query;row.append(label);
 if(!tracks.length){row.append('No matches within these filters.');$('matches').append(row);return}
 const select=document.createElement('select');select.setAttribute('aria-label','Match for '+query);
 tracks.forEach((t,i)=>select.add(new Option(describe(t)+' · '+Math.floor(t.duration_ms/60000)+':'+String(Math.floor(t.duration_ms/1000)%60).padStart(2,'0')+(t.explicit?' · Explicit':''),i)));
 const link=document.createElement('a');link.textContent='Open in Spotify ↗';link.target='_blank';link.rel='noreferrer';
 select.onchange=()=>link.href='https://open.spotify.com/track/'+encodeURIComponent(tracks[select.value].id);
 select.onchange();
 const btn=document.createElement('button');btn.textContent='Add to Spotify queue';btn.className='primary';
 btn.onclick=async()=>{
  if(sending)return show('Wait for the last queue command to finish.');
  if(!device||Date.now()-checked>300000)return show('Check the active device first.');
  const t=tracks[select.value];
  if(!allowed(t))return show('This track is blocked by your filters.');
  sending=true;btn.disabled=select.disabled=true;
  try{
   await spotify('me/player/queue?'+new URLSearchParams({uri:'spotify:track:'+t.id,device_id:device}),'POST');
   btn.textContent='Sent to Spotify ✓';show('Queue command accepted by Spotify.');
  }catch(e){show(e.message);btn.disabled=select.disabled=false}
  finally{sending=false}
 };
 const controls=document.createElement('div');controls.className='row';controls.append(btn,link);row.append(select,controls);$('matches').append(row);
}
$('lookup').onclick=async()=>{
 const g=++generation;
 const lines=[...new Set($('list').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))];
 if(!lines.length)return show('Paste a title or track link first.');
 $('matches').replaceChildren();
 try{
  for(const [i,x] of lines.entries()){
   if(g!==generation)return;
   show('Checking '+(i+1)+' of '+lines.length+'…');
   const id=x.match(/^(?:https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/|spotify:track:)([A-Za-z0-9]{22})(?:\?[^\s]*)?$/i)?.[1];
   if(!id&&(/:\/\//.test(x)||x.length>140)){render(x,[]);continue}
   const tracks=id?[await spotify('tracks/'+id)]:await searchSongs(x,async q=>(await spotify('search?'+new URLSearchParams({type:'track',limit:'5',q}))).tracks.items,()=>g===generation);
   if(g!==generation)return;
   render(x,tracks.filter(allowed));await new Promise(r=>setTimeout(r,400));
  }
  if(g===generation)show('Review each match before sending.');
 }catch(e){if(g===generation)show(e.message)}
};
$('paste').onclick=async()=>{
 if(!auth)return show('Connect Spotify first.');
 try{
  const value=await navigator.clipboard.readText();
  if(!value.trim())return show('Copy a title or list first.');
  if(!confirm('Replace the list and search Spotify for the copied text?'))return;
  $('list').value=value;$('list').oninput();await $('lookup').onclick();
 }catch{show('Clipboard access is unavailable. Paste the list manually.')}
};
$('cancel').onclick=()=>{generation++;show('Lookup stopped.')};
$('clear').onclick=()=>{generation++;$('list').value='';store.removeItem('draft');$('matches').replaceChildren();show('')};
status();
if(location.pathname==='/callback'){
 const params=new URLSearchParams(location.search),login=JSON.parse(store.login||'null');
 history.replaceState({},'','/');store.removeItem('login');
 try{
  if(!login||params.get('state')!==login.state||!params.get('code'))throw Error('Sign-in cancelled or expired. Try again.');
  await token(login.client_id,{grant_type:'authorization_code',code:params.get('code'),redirect_uri,code_verifier:login.verifier});
  await check();
 }catch(e){show(e.message)}
}

// Hand off the private player session only after explicit opt-in.
// Access and refresh tokens stay in process memory while armed.
async function control(type,opts={}){
 const r=await fetch('/auto',{method:'POST',headers:{'Content-Type':'application/json','X-Sky':'1'},body:JSON.stringify({type,...opts}),signal:AbortSignal.timeout(30000)});
 const v=await r.json();if(!r.ok)throw Error(v.error||'Check the local app.');return v;
}
function renderAuto(v){
 for(const id of ['manual','account','check','arm'])$(id).hidden=v.active;
 $('disarm').hidden=!v.active;$('limit').disabled=$('undo').disabled=v.active;
 if(v.active){
   $('playing').textContent='Auto-queue enabled';$('device').textContent=v.name;
   $('undo').value=v.undo;$('limit').value=v.minutes;
   $('status').textContent='Auto-queue on';$('status').className='pill';
   $('summary').textContent=v.sent+' sent · '+v.processing+' processing · '+v.message;
 }else{
   if($('playing').textContent==='Auto-queue enabled'){
    $('playing').textContent='Auto-queue stopped';$('device').textContent='Sign in again to enable.';status();
   }
   $('summary').textContent='Off · Requests stay on the desk.';
 }
}
async function sync(){
 try{renderAuto(await control('status'))}
 catch{$('summary').textContent='Cannot check auto-queue. Check the SkyQueue console.'}
}
$('arm').onclick=async()=>{
 if(!auth||!device)return show('Sign in and check the active Spotify device first.');
 if(sending)return show('Wait for the manual command to finish.');
 $('arm').disabled=true;
 try{
  generation++;
  const result=await control('enable',{auth,device,minutes:Number($('limit').value),undo:Number($('undo').value)});
  store.removeItem('auth');auth=null;device='';$('matches').replaceChildren();show('');renderAuto(result);
 }catch(e){show(e.message)}
 finally{$('arm').disabled=false}
};
$('disarm').onclick=async()=>{try{renderAuto(await control('stop'));show('Auto-queue stopped.')}catch{show('Unable to stop. Close the SkyQueue console to disconnect.')}};
$('exit').onclick=async()=>{try{await control('stop');store.clear();location.replace('/')}catch{show('Close the SkyQueue console and this tab to disconnect.')}};
if(typeof window!=='undefined'){await sync();setInterval(sync,4000)}
