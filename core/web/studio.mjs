import {defaultLook,applyLook,cosmic} from './palette.mjs';
import {emblem,sky} from './sky.mjs';
import {mountGuide} from './guide.mjs';
import {readOverlay,renderOverlay,meter} from './overlay.mjs';
const $=id=>document.getElementById(id),one=s=>document.querySelector(s);
const desk=!!$('desk'),modules=!!$('boards'),dock=desk&&new URLSearchParams(location.search).has('dock');
const root=document.documentElement,main=one('main');
const symbols={
 menu:'M3 5h18M3 12h18M3 19h18',desk:'M3 3h7v10H3zM14 3h7v6h-7zM3 17h7v4H3zM14 13h7v8h-7z',
 local:'M3 6h10M3 11h7M3 16h4M16 17V5l5 1v4l-5-1m0 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 log:'M3 12a9 9 0 1 0 3-6.7L3 9m0-6v6h6m3-2v5l4 3',
 obs:'M2 4h20v13H2zM8 21h8m-4-4v4m-3-10h1l1-3 2 6 1-3h1',
 practice:'M8 3h8M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 14h8',
 rules:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h3m4 0h11M7 4h4v4H7zM13 10h4v4h-4zM6 16h4v4H6z',
 permissions:'M12 2 3 6v6q1 7 9 10 8-3 9-10V6zM8 12l3 3 5-6',
 extrasForm:'M3 4h18v13H9l-6 4zM7 9h10M7 13h6',connect:'M4 3h18v12l-6 5h-4l-3 3v-3H4zM10 8v5m6-5v5',
 account:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 6 0 0 1 16 0',
 modules:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 17h7m-3.5-3.5v7',
 theme:'M12 2a10 10 0 0 0 0 20c5 0-1-7 4-7h2c7 0 4-13-6-13M7 12v.4M10 7v.4M15 7v.4M18 11v.4',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 .6-1 2M12 17v.3',
 close:'M6 6l12 12m0-12L6 18',arrow:'M9 5l7 7-7 7',radio:'M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
 drag:'M9 6v.4M15 6v.4M9 12v.4M15 12v.4M9 18v.4M15 18v.4',
 star:'M12 2q1 9 10 10-9 1-10 10-1-9-10-10Q11 11 12 2'
};
const icon=n=>'<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+symbols[n]+'"/></svg>';
const labels={desk:'Request desk',local:'Local queue',log:'History',practice:'Simulator',obs:'OBS & music',rules:'Limits & filters',permissions:'Mod permissions',extrasForm:'Chat features',connect:'Twitch chat'};
const names={song:'Now playing',queue:'Spotify requests',chat:'Chat activity',device:'Player controls'};
const savedKey='skyrastyles.studio.rail';
const shell=desk?'desk':modules?'modules':'accounts';
document.body.classList.add('studio',shell+'Page');if(dock)root.classList.add('dock');
applyLook(defaultLook);
const head=one('header'),toggle=$('toggle'),update=$('newVersion'),badge=$('badge');
head.replaceChildren();if(badge){badge.hidden=true;head.append(badge)}
const tools=one('.findSettings');if(tools)head.append(tools);
head.insertAdjacentHTML('afterbegin','<button id="collapse" title="Toggle navigation" aria-label="Toggle navigation">'+icon('menu')+'</button><b class="mobileName">SkySuite</b>');
head.insertAdjacentHTML('beforeend','<div class="topTools"><span id="broadcast"></span><button id="themeButton" title="Theme editor" aria-label="Theme editor">'+icon('theme')+'<span>Theme editor</span></button><button id="guideButton" title="Help guide" aria-label="Help guide">'+icon('help')+'<span>Help</span></button></div>');
if(update)one('.topTools').prepend(update);
const rail=$('tabs')||document.createElement('nav');
rail.id='tabs';rail.setAttribute('aria-label','Main navigation');
const oldButtons=[...rail.querySelectorAll('button')];
rail.innerHTML='<a class="identity" href="/">'+emblem+'<b>SkySuite</b></a><div class="navList"></div><div class="owner"><div class="avatar">'+emblem+'</div><div><strong>SkyraStyles</strong><small>v1.9</small></div></div>';
one('.mast').before(rail);
const list=one('.navList');
function group(name){const title=document.createElement('small');title.textContent=name;list.append(title)}
function nav(id,target,caption,current){
 const a=oldButtons.find(x=>x.dataset.tab===id)||document.createElement('a');
 if(a.tagName==='A')a.href=target;
 a.innerHTML=icon(id)+'<span>'+caption+'</span>';a.title=caption;a.setAttribute('aria-label',caption);if(current)a.classList.add('selected');list.append(a);
}
group('Workspace');
for(const id of ['desk','local','log','obs','practice'])nav(id,'/#'+id,labels[id]);
group('Manage');
nav('modules','/suite.html','Modules',modules);
for(const id of ['rules','permissions','extrasForm','connect'])nav(id,'/#'+id,labels[id]);
nav('account','/welcome.html','Accounts',!desk&&!modules);
const small=matchMedia('(max-width:880px)');
try{if(localStorage.getItem(savedKey)==='mini')root.classList.add('mini')}catch{}
function collapse(){
 if(small.matches)root.classList.toggle('drawer');
 else{root.classList.toggle('mini');try{localStorage.setItem(savedKey,root.classList.contains('mini')?'mini':'full')}catch{}}
}
$('collapse').onclick=collapse;
document.addEventListener('click',e=>{if(!e.target.closest('#collapse')&&(!rail.contains(e.target)||e.target.closest('button,a')))root.classList.remove('drawer')});
document.addEventListener('keydown',e=>{if(e.key==='Escape')root.classList.remove('drawer')});
small.onchange=()=>root.classList.remove('drawer');
let saved={...defaultLook},draft,state,deskState,loaded=false,lastNotice=null,writing=false;
const widgets=[...document.querySelectorAll('[data-widget]')];
function apply(v){
 applyLook(v);
 if(desk){
  for(const el of widgets)el.style.order=v.order.indexOf(el.dataset.widget);
  const pair=Math.abs(v.order.indexOf('queue')-v.order.indexOf('chat'))===1;
  $('desk').classList.toggle('paired',pair);
  $('desk').classList.toggle('reverse',v.order.indexOf('chat')<v.order.indexOf('queue'));
  art();if(!$('obs').hidden)preview();
 }
}
function art(){
 const a=$('cover');if(!a)return;
 const now=deskState?.auto?.now,show=(draft||saved).art&&now?.cover&&now?.link;
 if(show&&a.href!==now.link){a.href=now.link;a.firstChild.src=now.cover;a.firstChild.alt='Open '+now.song+' on Spotify'}
 if(!show&&a.hasAttribute('href')){a.removeAttribute('href');a.firstChild.removeAttribute('src')}
 a.hidden=!show||a.firstChild.complete&&!a.firstChild.naturalWidth;
 one('.vinyl').hidden=!a.hidden;
}
function title(){
 const tab=oldButtons.find(b=>b.classList.contains('selected'))?.dataset.tab||'desk';
 $('deskTitle').textContent=labels[tab];
 if(tab==='obs')preview();
}
if(desk){
 main.insertAdjacentHTML('afterbegin','<div class="workspace spread"><h1 id="deskTitle">Request desk</h1><div class="row deskActions"></div></div><div class="signals"><a id="chatSignal" href="/welcome.html"></a><a id="musicSignal" href="/welcome.html"></a><a id="raidSignal" href="/suite.html#find-raidEnd"></a><a id="queueSignal" href="/#local"></a></div>');
 one('.deskActions').append(toggle);
 $('desk').before($('controlStatus'));one('.showGrid').replaceWith(...one('.showGrid').children);
 $('spotHero').insertAdjacentHTML('afterbegin',sky('hero')+'<a id="cover" target="_blank" rel="noreferrer" hidden><img alt=""></a>');
 $('cover').firstChild.onload=()=>{if((draft||saved).art){$('cover').hidden=false;one('.vinyl').hidden=true}};
 $('cover').firstChild.onerror=()=>{$('cover').hidden=true;one('.vinyl').hidden=false};
 one('.vinyl>div').innerHTML=emblem;
 one('.hero .disc').innerHTML='<div id="localMeter">'+emblem+'</div>';
 $('previewMode').onchange=preview;
 one('.requestList h2').insertAdjacentHTML('afterbegin',icon('local'));
 one('.requestFeed h2').insertAdjacentHTML('afterbegin',icon('extrasForm'));
 one('.deviceBar strong').parentElement.insertAdjacentHTML('afterbegin',icon('radio'));
 window.addEventListener('deskstate',e=>{
  deskState=e.detail;art();
  const levels=deskState.player?.levels;
  if(levels?.length&&!deskState.paused&&deskState.current?.file&&!saved.eco)meter($('localMeter'),levels);
  else if(one('#localMeter .bars'))$('localMeter').innerHTML=emblem;
  $('queueSignal').textContent='Local queue · '+deskState.ready.length;
 });
 document.addEventListener('click',e=>{if(e.target.dataset.tab){history.replaceState(null,'','#'+e.target.dataset.tab);title()}});
 title();
}
async function preview(){
 if(!desk||$('obs').hidden)return;
 const mode=$('previewMode').value,box=$('previewBox');
 try{
  const s=await readOverlay();if($('previewMode').value!==mode)return;
  const {accent,...style}=draft||saved;
  renderOverlay(box,s,mode,style);
  $('previewNote').textContent=s.disabled?'Turn Music on to show overlays.':box.hidden?'Nothing to show yet. This source stays hidden until there’s activity.':'Live preview · Uses your saved OBS accent.';
 }catch{$('previewNote').textContent='Preview unavailable.'}
}
async function api(type,values){
 const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Sky':'1'},body:JSON.stringify({type,values})});
 const data=await res.json();if(!res.ok)throw Error(data.error||'Could not save.');return data;
}
function signal(id,text,active){$(id).textContent=text;$(id).classList.toggle('on',!!active)}
async function poll(){
 try{
  const s=await api('studio');state=s;
  if(!writing&&(!loaded||s.look.version>saved.version)){saved=s.look;if(!draft)apply(saved);else if(saved.version!==draft.version)$('themeStatus').textContent='Theme changed in another window. Reopen the editor.'}
  loaded=true;$('themeButton').disabled=false;
  const since=Date.parse(s.since),live=Number.isFinite(since);
  const minutes=live?Math.max(0,Math.floor((Date.now()-since)/60000)):0;
  signal('broadcast',live?'LIVE · '+Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0'):s.since===false?'Offline':s.chat?'Checking stream':'Offline',live);
  if(desk){
   signal('chatSignal',s.chat?'Twitch connected':'Twitch offline',s.chat);
   signal('musicSignal',s.spotify?'Spotify connected':'Spotify offline',s.spotify);
   signal('raidSignal',s.raid?'Raid armed':'Raid unarmed',s.raid);
   if(s.notice&&lastNotice!==s.notice&&saved.alerts){
    lastNotice=s.notice;const el=$('songNotice');el.hidden=false;setTimeout(()=>{if(lastNotice===s.notice)el.hidden=true},4200);
   }
   await preview();
  }
 }catch{signal('broadcast','Disconnected',false);if(desk)for(const id of ['chatSignal','musicSignal','raidSignal'])signal(id,'Unavailable',false)}
 setTimeout(poll,saved.eco?5000:2300);
}
document.body.insertAdjacentHTML('beforeend',`
<div id="songNotice" role="status" hidden>${icon('local')} Song added to the queue</div>
<dialog id="helpPanel" class="sidePanel" aria-labelledby="helpTitle">
<div class="panelTop"><div class="spread"><h2 id="helpTitle">Help guide</h2><button aria-label="Close help" data-dismiss>${icon('close')}</button></div>
<input type="search" aria-label="Search help" placeholder="Search help, e.g. song, raid, OBS"><small role="status"></small></div><div class="articles"></div></dialog>
<dialog id="appearance" class="sidePanel" aria-labelledby="themeTitle">
<div class="panelTop spread"><h2 id="themeTitle">Theme editor</h2><button aria-label="Close theme editor" data-dismiss>${icon('close')}</button></div>
<div class="options">
<div class="sampleSky">${sky('swatch')}<b>${cosmic?'Violet orbit':'Rose clouds'}</b><small>SkyraStyles</small></div>
<h3>Display</h3><div class="modes">${['dark','light','oled'].map((k,i)=>'<button data-mode-choice="'+k+'">'+['Dark','Light','OLED'][i]+'</button>').join('')}</div>
<div class="spread"><h3>Accent color</h3><code id="hex"></code></div>
<div class="swatches">${[defaultLook.accent,'#eb9b99','#c5adff','#91c3ff','#80e0d4','#ffd593'].map(x=>'<button aria-label="Accent '+x+'" style="--paint:'+x+'" data-paint="'+x+'"></button>').join('')}<input id="tonePicker" type="color" aria-label="Custom accent"></div>
<label>Corner radius <output id="rOut"></output><input type="range" min="0" max="32" id="radius"></label>
<label>Glow <output id="gOut"></output><input type="range" min="0" max="100" id="glow"></label>
<h3>Desk layout</h3><small>Drag rows or use the arrows to reorder.</small><div id="arrange"></div>
<h3>Effects</h3>${[['art','Show Spotify artwork'],['alerts','Request alerts'],['quiet','Reduce motion'],['eco','Low resource mode']].map(([key,label])=>'<label class="setting">'+label+'<input id="look-'+key+'" type="checkbox" role="switch"></label>').join('')}
<small>Low resource mode also disables motion, glow and blur. Set your separate OBS accent in Limits &amp; filters.</small>
</div><div class="panelBottom"><small id="themeStatus" role="status"></small><div class="spread"><button id="resetLook">Reset</button><div class="row"><button data-dismiss>Cancel</button><button class="primary" id="saveLook">Save theme</button></div></div></div></dialog>`);
const panel=$('appearance'),help=$('helpPanel');
for(const d of [panel,help])for(const button of d.querySelectorAll('[data-dismiss]'))button.onclick=()=>{if(!writing)d.close()};
$('guideButton').onclick=()=>{mountGuide(help,state?.alias||'!ssr');help.showModal();help.scrollTop=0;help.querySelector('input').focus()};
let drag;
function arrange(){
 const el=$('arrange');el.replaceChildren();
 for(const [i,id] of draft.order.entries()){
  const row=document.createElement('div');row.draggable=true;
  row.innerHTML=icon('drag')+'<span>'+names[id]+'</span><button aria-label="Move '+names[id]+' up" '+(i===0?'disabled':'')+'>↑</button><button aria-label="Move '+names[id]+' down" '+(i===3?'disabled':'')+'>↓</button>';
  row.ondragstart=e=>{drag=i;e.dataTransfer.setData('text/plain',id);row.classList.add('dragging')};
  row.ondragend=()=>{row.classList.remove('dragging');drag=undefined};
  row.ondragover=e=>{if(drag!=null)e.preventDefault()};
  row.ondrop=e=>{e.preventDefault();if(drag!=null)move(drag,i);drag=undefined};
  row.querySelectorAll('button').forEach((b,k)=>b.onclick=()=>move(i,i+(k?1:-1)));
  el.append(row);
 }
}
function move(i,j){
 draft.order.splice(j,0,draft.order.splice(i,1)[0]);arrange();apply(draft);
 $('arrange').children[j].querySelector('button:enabled').focus({preventScroll:true});
}
function reflect(){
 apply(draft);
 panel.querySelectorAll('[data-mode-choice]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.modeChoice===draft.mode));
 panel.querySelectorAll('[data-paint]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.paint===draft.accent));
 $('tonePicker').value=draft.accent;$('hex').textContent=draft.accent.toUpperCase();
 for(const key of ['radius','glow'])$(key).value=draft[key];
 $('rOut').value=draft.radius+' px';$('gOut').value=draft.glow+'%';$('glow').disabled=draft.eco;
 for(const key of ['art','alerts','quiet','eco'])$('look-'+key).checked=draft[key];
}
panel.querySelectorAll('[data-mode-choice]').forEach(x=>x.onclick=()=>{draft.mode=x.dataset.modeChoice;reflect()});
panel.querySelectorAll('[data-paint]').forEach(x=>x.onclick=()=>{draft.accent=x.dataset.paint;reflect()});
$('tonePicker').oninput=e=>{draft.accent=e.target.value;reflect()};
for(const key of ['radius','glow'])$(key).oninput=e=>{draft[key]=e.target.valueAsNumber;reflect()};
for(const key of ['art','alerts','quiet','eco'])$('look-'+key).onchange=e=>{draft[key]=e.target.checked;reflect()};
$('resetLook').onclick=()=>{draft={...structuredClone(defaultLook),version:draft.version};reflect();arrange()};
$('themeButton').onclick=async()=>{
 if(!loaded)return;
 draft=structuredClone(saved);$('themeStatus').textContent='Previewing changes';reflect();arrange();panel.showModal();panel.scrollTop=0;
};
panel.oncancel=e=>{if(writing)e.preventDefault()};
panel.onclose=()=>{draft=null;apply(saved)};
$('saveLook').onclick=async()=>{
 if(writing)return;
 writing=true;$('saveLook').disabled=true;
 try{saved=await api('appearance',draft);panel.close()}
 catch(e){$('themeStatus').textContent=e.message}
 finally{writing=false;$('saveLook').disabled=false}
};
$('themeButton').disabled=true;
await poll();
root.dataset.studio='ready';
window.dispatchEvent(new Event('studioReady'));
