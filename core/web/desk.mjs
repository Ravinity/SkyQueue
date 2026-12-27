const $=id=>document.getElementById(id), esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const labels={mod:'Moderators',vip:'VIPs',sub:'Subscribers',viewer:'Viewers'};
let state,selected,toast,first=true,busy=false,revision=0;
const notify=s=>{$('toast').textContent=s;clearTimeout(toast);toast=setTimeout(()=>$('toast').textContent='',4000)};
const html=(id,h)=>{if($(id).lastHTML!==h){$(id).innerHTML=h;$(id).lastHTML=h}};
const empty=t=>'<div class="empty">'+t+'</div>';
async function api(data){
 const r=await fetch('/api',{method:'POST',headers:{'X-Sky':'1','Content-Type':'application/json'},body:JSON.stringify(data)});
 const v=await r.json();if(!r.ok)throw Error(v.error);return v;
}
async function send(type,data={}){
 try{const r=await api({type,...data});await refresh();return r}
 catch(e){notify(e.message)}
}
let modDraft,modDirty=false,modSaving=false,modAlias;
const modCopy=x=>JSON.parse(JSON.stringify(x));
function permissionNote(text){$('permStatus').textContent=text}
function pendingEdits(){
 modDirty=true;
 permissionNote('Unsaved changes');
 $('discardMods').disabled=$('saveMods').disabled=false;
}
let editingTimes=false;
function switchMode(times){
 if(!modDraft||modSaving)return;
 editingTimes=times;
 $('timerInfo').hidden=!times;
 $('accessMode').setAttribute('aria-pressed',String(!times));
 $('timeMode').setAttribute('aria-pressed',String(times));
 renderMods();
}
$('accessMode').onclick=()=>switchMode(false);
$('timeMode').onclick=()=>switchMode(true);
function timerValues(who){
 if(who==='@channel')return modDraft.delays;
 if(!who)return modDraft.otherTimers;
 return modDraft.people.find(p=>p.login===who).timers;
}
$('permTable').oninput=e=>{
 const {timer,key}=e.target.dataset;
 if(timer===undefined||modSaving)return;
 const values=timerValues(timer);
 if(e.target.value===''&&!e.target.validity.badInput)delete values[key];
 else values[key]=e.target.validity.valid?Number(e.target.value):-1;
 e.target.closest('td').classList.add('changed');pendingEdits();
};
function renderMods(){
 const entries=[['open',modAlias+' on','Open requests'],['close',modAlias+' off','Close requests'],
  ['skip','!skip','Skip anyone’s song'],['remove','!remove','Remove anyone’s request, including @name'],
  ['save','!save','Save to library · !like and !addtolibrary'],
  ['request',modAlias,'Request a song'],['status',modAlias+' status','Check if requests are open'],
  ['song','!song','Show the current song'],['queue','!queue','Show upcoming requests'],['next','!next','Show the next request'],
  ['position','!position','Check queue position'],['songs','!songs','Search local titles'],['srhelp','!songcommands','Show commands · !srhelp']];
 const columns=[{login:'',rights:modDraft.other},...modDraft.people];
 const name=x=>x.login==='ravinity_'?'Ravinity_':x.login;
 const heads=(editingTimes?'<th scope="col">Channel<small>Seconds</small></th>':'')+columns.map(x=>'<th scope="col">'+(x.login?'@'+esc(name(x)):'Other mods')+
   (x.login&&x.login!=='ravinity_'?'<button type="button" data-drop="'+esc(x.login)+'" aria-label="Use defaults for '+esc(x.login)+'">Use defaults</button>':
   '<small>'+(x.login?'Named access':'Default')+'</small>')+'</th>').join('');
 const rows=entries.map(([k,command,description])=>{
  const timer=(login,who)=>{
   if(k==='request'&&login==='@channel')return '<td class="defaultTime">Role delay</td>';
   const v=timerValues(login)[k];
   return '<td><input type="number" aria-label="'+esc(who)+' '+esc(command)+' seconds" min="0" max="86400" step="1" data-key="'+k+'" data-timer="'+esc(login)+'" placeholder="'+(login==='@channel'?'0':k==='request'?'Role':'Inherit')+'" value="'+(v??'')+'"></td>';
  };
  const cells=columns.map(x=>editingTimes?timer(x.login,name(x)||'Other mods'):
   '<td><input type="checkbox" data-key="'+k+'" data-login="'+esc(x.login)+'" aria-label="'+esc(name(x)||'Other mods')+' '+esc(command)+'" '+(x.rights[k]?'checked':'')+'></td>').join('');
  return '<tr><th scope="row"><code>'+esc(command)+'</code><small>'+description+'</small></th>'+(editingTimes?timer('@channel','Channel'):'')+cells+'</tr>';
 }).join('');
 $('permTable').innerHTML='<thead><tr><th scope="col">Chat command<small>'+(editingTimes?'Seconds per person':'Checked means allowed')+'</small></th>'+heads+'</tr></thead><tbody>'+rows+'</tbody>';
 $('discardMods').disabled=$('saveMods').disabled=!modDirty||modSaving;
}
function loadMods(cfg){
 modDraft=modCopy(cfg.permissions);modDirty=false;modAlias=cfg.alias;
 renderMods();permissionNote('Changes apply as soon as you save.');
}
function updatePermissions(cfg){
 if(!modSaving&&(!modDraft||(!modDirty&&modDraft.version!==cfg.permissions.version)))loadMods(cfg);
 if(!modSaving&&modDirty&&modDraft.version!==cfg.permissions.version)permissionNote('Another window saved changes. Discard edits to reload.');
 if(modAlias!==cfg.alias&&!modSaving){modAlias=cfg.alias;renderMods()}
 const recent=[...new Set(state.events.filter(x=>x.role==='mod').map(x=>x.user))];
 html('knownMods',recent.map(name=>'<option value="'+esc(name)+'"></option>').join(''));
}
$('permTable').onchange=e=>{
 const {login,key}=e.target.dataset;
 if(!key||modSaving||e.target.type!=='checkbox')return;
 const rights=login?modDraft.people.find(p=>p.login===login).rights:modDraft.other;
 rights[key]=e.target.checked;e.target.closest('td').classList.add('changed');pendingEdits();
};
$('permTable').onclick=e=>{
 const login=e.target.dataset.drop;
 if(!login||modSaving||!confirm('Remove @'+login+' from this list? After saving, the Other mods column will apply to them.'))return;
 modDraft.people=modDraft.people.filter(p=>p.login!==login);pendingEdits();renderMods();
};
$('addMod').onsubmit=e=>{
 e.preventDefault();if(modSaving||!modDraft)return;
 const login=$('modLogin').value.trim().replace(/^@/,'').toLowerCase();
 if(!/^[a-z0-9_]{1,25}$/.test(login))return permissionNote('Enter one Twitch login, without a display name or URL.');
 if(login==='skyrastyles')return permissionNote('SkyraStyles always has access.');
 if(modDraft.people.some(x=>x.login===login))return permissionNote('That login already has a column.');
 modDraft.people.push({login,rights:{...modDraft.other},timers:{...modDraft.otherTimers}});$('modLogin').value='';
 pendingEdits();renderMods();$('permissionsBox').scrollLeft=$('permissionsBox').scrollWidth;
};
$('discardMods').onclick=()=>{if(!modSaving&&state)loadMods(state.cfg)};
$('saveMods').onclick=async()=>{
 if(!modDirty||modSaving)return;
 if([modDraft.delays,modDraft.otherTimers,...modDraft.people.map(p=>p.timers)].some(t=>Object.values(t).some(n=>!Number.isInteger(n)||n<0||n>86400))){
  switchMode(true);permissionNote('Use 0 to 86400 whole seconds.');return;
 }
 modSaving=true;$('saveMods').disabled=$('discardMods').disabled=true;$('permissionsBox').inert=true;permissionNote('Saving…');
 try{
  const r=await api({type:'permissions',values:modDraft});
  if(!r.ok)throw Error('Could not save. Please try again.');
  modDirty=false;await refresh();
  modDraft=modCopy(r.permissions||state.cfg.permissions);
  permissionNote('Saved. New commands use these permissions now.');
 }catch(err){permissionNote(err.message)}
 finally{modSaving=false;$('permissionsBox').inert=false;renderMods()}
};

const featureKeys=['commands', 'added', 'removed', 'skipped', 'saveNotice', 'song', 'queue', 'names', 'hideOther', 'now', 'undoTip', 'deskStatus', 'linksOnly'];
function example(){
 const on=$('optadded').checked;
 $('exampleReply').textContent=on?'Luma - Northern Lights'+($('optnames').checked?' requested by @Ravinity_':'')+' has been added to the queue.':'Queue confirmations are off.';
}
$('extrasForm').onchange=example;
$('extrasForm').onsubmit=async e=>{
 e.preventDefault();
 const values=Object.fromEntries(featureKeys.map(k=>[k,$('opt'+k).checked]));
 if(await send('features',{values}))notify('Chat features saved.');
};
function controls(c){
 for(const k of featureKeys)$('opt'+k).checked=c.features[k];
 example();
 $('matrix').innerHTML=Object.keys(labels).map(role=>'<tr><td>'+labels[role]+'</td>'+['enabled','cap','total','seconds','priority','auto'].map(k=>{
 const v=c.rules[role][k];return '<td><input aria-label="'+labels[role]+' '+k+'" id="'+role+k+'" '+(typeof v==='boolean'?'type="checkbox" '+(v?'checked':''):'required type="number" min="0" max="'+(k==='priority'?9:999999)+'" value="'+v+'"')+'></td>'}).join('')+'</tr>').join('');
 for(const key of ['max','votes','repeat','artistMinutes','alias','block','users','accent','client','volume'])$(key).value=c[key];
 for(const key of ['showUser','replies','onlyLocal','matchVersions'])$(key).checked=c[key];
 $('msg').value=c.alias+' Midnight Drive';
}
let ratingsDirty=false,checkId=0;
function clearCheck(){checkId++;$('inspectResult').textContent=''}
$('ratingForm').onchange=()=>{ratingsDirty=true;$('ratingSaved').textContent='Unsaved changes';clearCheck()};
$('ratingForm').onsubmit=async e=>{
 e.preventDefault();clearCheck();
 const fields=['explicitAccess','unratedAccess'],values=Object.fromEntries(fields.map(k=>[k,$(k).value]));
 $('saveRatings').disabled=true;
 try{
  const ok=await send('ratings',values);
  if(ok&&fields.every(k=>state.cfg[k]===values[k]&&$(k).value===values[k])){
   ratingsDirty=false;
   $('ratingSaved').textContent=state.warning||'Saved. Retry the request in chat when ready.';
  }else $('ratingSaved').textContent='Save not confirmed. Check your selections and retry.';
 }finally{$('saveRatings').disabled=false}
};
$('inspectForm').oninput=clearCheck;
$('inspectForm').onsubmit=async e=>{
 e.preventDefault();
 if($('inspectBtn').disabled)return;
 const id=++checkId;
 $('inspectBtn').disabled=true;$('inspectResult').textContent='Checking Spotify…';
 try{
  const r=await api({type:'inspectTrack',text:$('inspectText').value,role:$('inspectRole').value});
  if(id===checkId)$('inspectResult').textContent=r.message;
 }catch(err){if(id===checkId)$('inspectResult').textContent=err.message}
 finally{$('inspectBtn').disabled=false}
};
$('roleRules').onsubmit=async e=>{
 e.preventDefault();let cfg={rules:{}};
 for(const role of Object.keys(labels)){
  const r=cfg.rules[role]={};
  for(const k of ['enabled','auto','cap','total','seconds','priority']){
    const input=$(role+k);r[k]=input.type==='checkbox'?input.checked:+input.value;
  }
 }
 for(const k of ['alias','users','block','accent'])cfg[k]=$(k).value.trim();
 for(const k of ['max','votes','repeat','artistMinutes'])cfg[k]=+$(k).value;
 for(const k of ['onlyLocal','showUser','replies','matchVersions'])cfg[k]=$(k).checked;
 if(await send('settings',{cfg}))notify('Settings saved.');
};
function row(p,kind){
 const btn=(act,title,style='')=>'<button class="'+style+'" data-act="'+act+'" data-id="'+p.id+'">'+title+'</button>';
 const url=p.link?p.raw:'https://open.spotify.com/search/'+encodeURIComponent(p.raw.replace(/\p{Dash}+/gu,' ').replace(/\s+/g,' ').trim());
 return '<div class="item spread"><div class="grow"><strong>'+esc(p.title||p.raw)+'</strong><small><span class="role">'+esc(p.role.toUpperCase())+'</span> @'+esc(p.user)+' · '+(p.file?'Local file':p.link?'Spotify link':'Text')+(kind==='log'?' · '+esc(p.why)+' · '+new Date(p.end).toLocaleTimeString():'')+'</small></div><div class="row">'+
 (kind==='pending'?btn('review','Review','purple'):kind==='ready'?btn('first','To top'):'')+btn('copy','Copy')+
 '<a class="btn" target="_blank" rel="noreferrer" href="'+esc(url)+'">Spotify ↗</a>'+
 (kind==='log'?'':btn('remove','Remove','danger'))+'</div></div>';
}
const clock=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
let controlTimer;
function renderSpotify(auto,t,c){
 const active=!!auto?.active, now=active?auto.now:null;
 const ready=t.status==='Connected'&&t.login==='skyrastyles';
 const items=active?auto.tracked||[]:[];
 $('songActions').hidden=!active;
 if(!active)$('controlStatus').textContent='';
 $('spotifyLink').hidden=active;
 $('spotifyLink').textContent=ready?'Connect Spotify →':'Connect accounts →';
 $('deviceName').textContent=active?auto.name:'';
 $('nowLabel').textContent=active?'Spotify   /   '+(now?(now.paused?'Paused':'Now playing'):'Private listening'):'SkyQueue   /   Spotify';
 $('songName').textContent=now?.song||(active?'Waiting for playback':ready?'Connect Spotify':'Welcome, SkyraStyles');
 $('artistName').textContent=now?.artist||(active?auto.note||'Checking your selected device…':ready?'Play a song on your device, then enable auto-queue.':'Sign in with Twitch and Spotify to start taking requests.');
 $('requestedBy').textContent=now?(now.requester?'Requested by @'+now.requester:'No tracked requester'):'';
 $('playTime').hidden=!now?.duration;
 if(now?.duration){
   $('elapsed').textContent=clock(now.progress);
   $('duration').textContent=clock(now.duration);
   $('elapsedFill').style.width=Math.min(100,100*now.progress/now.duration)+'%';
 }
 $('saveSong').disabled=$('skipSong').disabled=!now||!ready||controlBusy;
 $('removeSong').hidden=$('disarm').hidden=!active;
 $('removeSong').disabled=!ready||controlBusy||!(items.some(p=>!p.removed)||auto?.held||auto?.processing);
 $('waitingCount').textContent=String(items.filter(p=>!p.removed).length);
 $('openState').textContent=c.open?'Requests open':'Requests closed';
 $('openState').className=c.open?'accepting':'';
 $('commandLabel').textContent=c.alias;
 $('queueTitle').textContent=active?'Spotify auto-queue is on':'Spotify auto-queue is off';
 $('autostatus').textContent=active?[auto.sent+' sent',auto.held+' in undo window',auto.processing+' processing',auto.marked+' marked to skip'].join('   ·   '):'Manual requests and local music are under Local queue.';
 $('queueNote').textContent=active?'Chat requests only. Unconfirmed positions appear last.':'Connect Spotify to see automatic requests.';
 let visible=0;
 html('liveRequests',items.map(p=>{
    const rank=p.removed?'—':p.position==null?'…':String(++visible).padStart(2,'0');
    return '<div class="requestRow"><span class="rank">'+rank+'</span><div class="songCell"><b>'+esc(p.song)+'</b><small>'+esc(p.artist||'')+'</small></div><span class="credit">'+(p.removed?'Marked to skip':'@'+esc(p.requester))+'</span><span class="length">'+(p.duration?clock(p.duration):'—')+'</span></div>';
 }).join('')||empty(active?(auto.held?'Waiting for the undo window to close.':c.open?'No requests waiting. Send '+esc(c.alias)+(c.features.linksOnly?' and a track link in chat.':' and a song title or track link in chat.'):'Requests are closed.'):'Your Spotify requests will appear here.'));
}

function draw(){
 const {cfg:c,pending,ready,current:p,twitch:t,player,files,history}=state;
 if(first){controls(c);first=false}
 updatePermissions(c);
 if(!ratingsDirty)for(const k of ['explicitAccess','unratedAccess'])if($(k).value!==c[k])$(k).value=c[k];
 $('newVersion').hidden=!state.updates?.next;
 $('newVersion').textContent=state.updates?.next?'Update to '+state.updates.next:'';
 const auto=state.auto;
 $('chatMode').textContent=c.replies?'Chat replies are on. SkyraStyles will send the messages you enable.':'Chat replies are off. Turn on the master switch to publish messages.';
 renderSpotify(auto,t,c);
 $('destination').textContent=c.suite?.playlist?'Add to playlist':'Add to Library';
 $('toggle').disabled=c.suite?.music===false;
 $('warning').textContent=state.warning||(c.suite?.music===false?'Music is off. Turn it back on in Modules.':'')||(t.login&&t.login.toLowerCase()!=='skyrastyles'?'Signed into #'+t.login+'. Disconnect if you meant to use SkyraStyles.':'');
 $('badge').textContent=t.login?'#'+t.login+' · '+t.status:'Twitch · '+t.status;
 $('badge').className=t.status==='Connected'?'pill':'pill off';

 $('toggle').textContent=c.suite?.music===false?'Music off':c.open?'Close requests':'Open requests';
 $('toggle').className=c.open?'':'primary';
 html('current','<div class="kicker">'+(p?(p.file?state.paused?'Paused':'Local track':'Chat pick'):'Local queue')+' &nbsp; / &nbsp; '+(c.open?'Open':'Closed')+'</div><h1>'+esc(p?.title|| (ready.length?'Ready to start':'No local pick'))+'</h1><p>'+(p?'@'+esc(p.user)+(p.file&&!player?' · OBS player offline':'')+(p.file&&player?.error?' · '+esc(player.error):''):'<code>'+esc(c.alias)+'</code> · '+(pending.length+ready.length)+' waiting · '+(c.max?'Limit '+c.max:'Unlimited queue'))+'</p>');
 $('next').textContent=p?'Next pick':'Start queue';$('next').disabled=!p&&!ready.length;
 $('pause').hidden=!p?.file;$('pause').textContent=state.paused?'Resume':'Pause';$('stop').hidden=!p;
 $('reviewQueue').hidden=!pending.length&&c.suite?.review===false;
 $('pc').textContent=pending.length;$('rc').textContent=ready.length;$('copyReady').disabled=!ready.length;
 html('pending',pending.map(q=>row(q,'pending')).join('')||empty('New requests will appear here for approval.'));
 html('ready',ready.map(q=>row(q,'ready')).join('')||empty(c.suite?.review?'Approve a request to put it in line.':'Eligible requests will appear here automatically.'));
 html('events',state.events.map(x=>'<div class="event"><div><strong>@'+esc(x.user)+'</strong><span class="tier">'+esc(x.role)+'</span></div><p>'+esc(x.result)+'</p></div>').join('')||empty('Waiting for commands'));
 html('auth','<strong>'+esc(t.status)+'</strong>'+(t.code?'<p>Code <b>'+esc(t.code)+'</b></p><a target="_blank" rel="noreferrer" href="'+esc(t.url)+'">Activate on Twitch ↗</a>':''));
 html('commands',[[c.alias+' title / link','Submit a request'],[c.alias+' on / off','SkyraStyles and permitted mods'],[c.alias+' status','Check availability'],['!song','Current song and requester'],['!queue / !next','Upcoming requests'],['!position','Find your request'],['!remove','Latest waiting request • permitted mods can use !remove @name'],['!skip','Current requester, SkyraStyles or permitted mods'],['!save / !like / !addtolibrary','Save current Spotify song • SkyraStyles and permitted mods'],['!songs [word]','Search local titles'],['!songcommands / !srhelp','List your available commands']].map(([k,v])=>'<div class="item"><code>'+esc(k)+'</code><p>'+v+'</p></div>').join(''));
 $('library').textContent=files.length+' files · '+Object.keys(c.mappings).length+' saved matches';
 $('player').textContent=player?player.error||'Player connected · '+Math.floor(player.position||0)+'s / '+Math.floor(player.duration||0)+'s':'OBS player offline';
 $('summary').textContent=state.historyCount+' finished · Showing the last 60. Export includes finished, current and ready picks.';
 html('history',history.map(q=>row(q,'log')).join('')||empty('No finished picks yet.'));
}
async function refresh(){
 const version=++revision;
 try{const r=await api({type:'state',deskVisible:!document.hidden&&!$('desk').hidden});if(version===revision){state=r;draw();if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('deskstate',{detail:r}))}}
 catch(e){$('warning').textContent='Desk unavailable. Check the SkyQueue window. '+e.message}
}
const copy=async s=>{try{await navigator.clipboard.writeText(s);notify('Copied.')}catch{prompt('Copy this text',s)}};
$('sim').onsubmit=async e=>{
 e.preventDefault();const r=await send('simulate',{text:$('msg').value,role:$('role').value,name:$('name').value});
 $('result').textContent=r?.message||'';
 if(r?.message){
  practiceLog.unshift({name:$('name').value,role:$('role').value,input:$('msg').value,result:r.message});
  practiceLog.length=Math.min(15,practiceLog.length);showPractice();
 }
};
const practiceLog=[];
function showPractice(){
 html('practiceLog',practiceLog.map(x=>'<div class="item"><small>@'+esc(x.name)+' · '+esc(x.role)+'</small><div>'+esc(x.input)+'</div><div class="accent">'+esc(x.result)+'</div></div>').join('')||empty('Run a command to see a test reply.'));
}
showPractice();
$('clearPractice').onclick=async()=>{if(await send('clearPractice')){practiceLog.length=0;showPractice();$('result').textContent=''}};
let controlBusy=false;
for(const [id,cmd] of [['saveSong','!save'],['skipSong','!skip'],['removeSong','!remove']]){
 $(id).onclick=async()=>{
   if(controlBusy)return;
   controlBusy=true;draw();
   try{const response=await send('songControl',{cmd});$('controlStatus').textContent=response?.message||'Check the active device.';
     clearTimeout(controlTimer);controlTimer=setTimeout(()=>$('controlStatus').textContent='',6500)}
   finally{controlBusy=false;draw()}
 };
}
$('disarm').onclick=()=>send('disarm');
$('toggle').onclick=()=>send('open',{value:!state.cfg.open});
for(const type of ['pause','stop','next'])$(type).onclick=()=>send(type,{id:state.current?.id||null});
$('login').onsubmit=e=>{e.preventDefault();send('connect',{client:$('client').value.trim()})};
$('logout').onclick=()=>send('disconnect');
$('volume').onchange=e=>send('volume',{value:+e.target.value});
$('scan').onclick=async()=>{if(await send('scan'))notify('Music folder rescanned.')};
$('forget').onclick=()=>{if(confirm('Forget all saved file matches?'))send('forget')};
$('reset').onclick=async()=>{if(confirm('Stop playback and clear all requests, history, votes and limits used? Settings and file matches stay.')){await send('reset');$('result').textContent=''}};
$('copyReady').onclick=()=>copy(state.ready.map(q=>q.raw).join('\n'));
$('export').onclick=async()=>{
 const data=await send('export');if(!data)return;
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data.join('\r\n')],{type:'text/plain'}));a.download='SkyQueue-picks.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
const sources=[['Current pick','640 × 130','overlay.html'],['Up next','640 × 240','overlay.html?queue'],['Request status','640 × 100','overlay.html?status'],['Request alerts','640 × 130','overlay.html?alert'],['Local audio only','320 × 100','player.html']];
$('sources').innerHTML=sources.map(([name,size,path])=>'<div class="item"><div class="spread"><strong>'+name+'</strong><small>'+size+'</small><button data-source="'+path+'">Copy URL</button></div><code>'+location.origin+'/'+path+'</code></div>').join('');
document.addEventListener('click',e=>{
 const {act,id,tab,source}=e.target.dataset;
 if(tab){
  document.querySelectorAll('.page').forEach(p=>p.hidden=p.id!==tab);
  document.querySelectorAll('nav button[data-tab]').forEach(b=>b.classList.toggle('selected',b.dataset.tab===tab));scrollTo(0,0);
 }
 if(source)copy(location.origin+'/'+source);
 if(!act)return;
 const q=[...state.pending,...state.ready,...state.history].find(q=>q.id===id);
 if(!q)return;
 if(act==='copy')return copy(q.raw);
 if(act!=='review')return send(act,{id});
 selected=q.id;$('by').textContent='@'+q.user;$('raw').textContent=q.raw;
 $('title').value=q.link?'':q.raw;
 $('file').replaceChildren(new Option('No audio · feature text only',''),...state.files.map(f=>new Option(f.title,f.name)));
 $('file').value=q.file||'';$('remember').checked=false;$('file').onchange();$('editerr').textContent='';$('review').showModal();
});
$('file').onchange=()=>{$('rem').hidden=!$('file').value;$('title').disabled=!!$('file').value};
$('cancel').onclick=()=>$('review').close();
$('edit').onsubmit=async e=>{
 e.preventDefault();
 try{await api({type:'approve',id:selected,title:$('title').value,file:$('file').value,remember:$('remember').checked});$('review').close();await refresh()}
 catch(e){$('editerr').textContent=e.message}
};
await refresh();
if(typeof window!=='undefined'){
 const jump=()=>{const id=location.hash.slice(1);if(!id||id.startsWith('find-'))return;
  for(const b of document.querySelectorAll('nav [data-tab]'))if(b.dataset.tab===id)b.click()};
 jump();window.addEventListener('hashchange',jump);
}
setInterval(async()=>{if(!busy){busy=true;await refresh();busy=false}},1600);
