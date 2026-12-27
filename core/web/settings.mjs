import {searchText} from './terms.mjs';
// Only static setting labels are searchable. Never index account values or chat.
const pages={
 '/suite.html':{
  Modules:[
   ['themeButton','Theme editor','appearance custom color colours accent dark light oled animation low resource layout dashboard reorder'],
   ['guideButton','Help guide','steps how to instructions troubleshoot getting started'],
   ['triggerfyre','TriggerFyre setup','triggerfire trigger fire fyre obs browser source effects shutdown instructions'],
   ['fx','TriggerFyre effects','triggerfire obs pause restore overlay'],
   ['source','OBS source name','triggerfire triggerfyre browser'],
   ['obsPort','OBS WebSocket port','4455 server'],
   ['secret','OBS password','websocket authentication'],
   ['raidEnd','End stream after outgoing raid','auto stop stream raid out timer countdown raid now obs'],
   ['armRaid','Save OBS & auto-arm','automatic arm raid out test connection password'],
   ['forgetOBS','Forget OBS password','remove clear saved credentials'],
   ['review','Review local requests','song approval automatic queue music manual'],
   ['music','Music requests','spotify !ssr songs'],
   ['gap','Songs before a repeat','count cooldown music'],
   ['playlist','Spotify save destination','library liked playlist !save'],
   ['clips','Twitch clips and highlights','clip !clip !highlight markers start stop'],
   ['clipAudience','Who can clip','clip permissions audience'],
   ['clipDelay','Clip delay','cooldown timer'],
   ['markerLog','Marked segments','highlight markers history'],
   ['clipLog','Recent clips','clip history links'],
   ['voice','Text to speech','voice tts !tts'],
   ['voiceAudience','Voice audience','tts permissions'],
   ['voiceDelay','Voice delay','tts timer cooldown'],
   ['volume','Voice volume','tts audio'],
   ['rate','Voice speed','tts rate'],
   ['blocked','Blocked words for clips and voice','filters moderation tts'],
   ['delegate','Remote updates','!skyupdate force ravinity_ allow revoke'],
   ['changes','Release history','version updates what’s new']
  ]},
 '/welcome.html':{
  Accounts:[['moduleNote','Connect accounts','sign in twitch spotify auto queue reconnect login client id'],
   ['updates','Check for updates','install restart version'],['autoChecks','Automatic update checks','github startup'],
   ['extras','Guides and mod tools','manual instructions iphone mobile phone remote mod dashboard tailscale moderator'],['music','Music folder','files local mp3']]},
 '/':{
  'Limits & filters':[
   ['explicitAccess','Explicit tracks','spotify clean rating'],['unratedAccess','Unrated tracks','spotify rating'],
   ['inspectText','Check a Spotify request','inspect match song'],['matrix','Role limits','priority delay caps cooldown subscriber vip viewer'],
   ['alias','Chat command','!ssr song request alias prefix'],['max','Total waiting limit','queue size'],
   ['repeat','Repeat lock','minutes song duplicate'],['artistMinutes','Artist cooldown','delay repeat'],
   ['matchVersions','Block alternate versions','remix duplicates'],['replies','Send chat replies','master chat confirmations'],
   ['onlyLocal','Local files only','music'],['block','Blocked songs and artists','track id words moderation'],
   ['users','Blocked Twitch usernames','ban filter moderation'],['accent','OBS accent color','overlay theme'],
   ['showUser','Show requester in OBS','overlay name']],
  'Mod permissions':[['accessMode','Moderator access','permissions remove skip save open close controls'],['modLogin','Add a moderator','twitch username'],['timeMode','Command cooldowns','moderator timers delays']],
  'Chat features':[['optadded','Confirm requests','song added'],['optremoved','Confirm removals','!remove'],
   ['optskipped','Confirm skips','!skip'],['optsaveNotice','Confirm library saves','!save'],
   ['optcommands','Song command list','!songcommands !srhelp'],['optsong','Current song','!song playing'],
   ['optqueue','Queue commands','!queue !next !position'],['optnames','Credit requesters','names'],
   ['opthideOther','Hide unrequested tracks','privacy'],['optnow','Announce requested tracks','playing now'],
   ['optundoTip','Undo reminder','!remove'],['optdeskStatus','Announce dashboard changes','open close'],
   ['optlinksOnly','Require Spotify links','track uri']],
  'OBS & music':[['sources','OBS browser sources','overlay URLs local audio'],['volume','Local player volume','audio']],
  Simulator:[['msg','Test a chat command','practice simulate']],History:[['export','Export session history','picks']]
 }
};
export const settingsIndex=Object.entries(pages).flatMap(([path,groups])=>Object.entries(groups).flatMap(([group,entries])=>
 entries.map(([id,title,tags])=>({path,group,id,title,terms:searchText(title+' '+tags+' '+group)}))));
export function searchSettings(q){
 const phrase=searchText(q),words=phrase.split(/\s+/).filter(Boolean);
 if(!words.length)return [];
 return settingsIndex.filter(x=>words.every(w=>x.terms.includes(w))).sort((a,b)=>
  Number(b.terms.includes(phrase))-Number(a.terms.includes(phrase))||
  Number(searchText(b.title).startsWith(words[0]))-Number(searchText(a.title).startsWith(words[0])));
}
function mount(){
 const path=location.protocol==='file:'||location.pathname==='/index.html'?'/':location.pathname;
 const box=document.createElement('div');box.className='findSettings';box.setAttribute('role','search');
 box.innerHTML='<input id="findSetting" type="search" placeholder="Search settings" autocomplete="off" aria-label="Search settings" aria-controls="settingMatches" maxlength="90"><div id="settingMatches" hidden></div>';
 document.querySelector('main').prepend(box);
 const input=box.firstElementChild,list=box.lastElementChild;
 let marked;
 function reveal(item){
  if(['themeButton','guideButton'].includes(item.id)){
   const launch=()=>document.getElementById(item.id)?.click();
   if(document.documentElement.dataset.studio)launch();else window.addEventListener('studioReady',launch,{once:true});
   return;
  }
  const target=document.getElementById(item.id);if(!target)return;
  const tab=target.closest('.page');
  if(tab)document.querySelector('nav [data-tab="'+tab.id+'"]')?.click();
  if(['timeMode','accessMode'].includes(item.id)){
   target.click();
   if(target.getAttribute('aria-pressed')!=='true')setTimeout(()=>{if(block.classList.contains('foundSetting'))target.click()},350);
  }
  const details=target.closest('details');if(details)details.open=true;
  const block=target.closest('label')||target;
  marked?.classList.remove('foundSetting');marked=block;
  block.classList.add('foundSetting');
  if(!block.matches('input,select,textarea,button,a'))block.tabIndex=-1;
  block.focus({preventScroll:true});
  block.scrollIntoView({block:'center'});
  setTimeout(()=>block.classList.remove('foundSetting'),3500);
 }
 function render(){
  list.replaceChildren();list.hidden=!input.value.trim();if(list.hidden)return;
  const results=searchSettings(input.value);
  if(!results.length)list.textContent='No matching settings. Try a shorter search.';
  for(const item of results){
   const a=document.createElement('a'),where=document.createElement('small');
   a.href=item.path+'#find-'+item.id;a.textContent=item.title;
   where.textContent=item.group+(item.path===path?'':' ↗');a.append(where);
   if(item.path===path)a.onclick=e=>{e.preventDefault();input.value='';list.hidden=true;reveal(item)};
   else{a.target='_blank';a.rel='noopener';a.title='Open in a new tab to keep current edits'}
   list.append(a);
  }
 }
 input.oninput=render;input.onfocus=render;
 box.onkeydown=e=>{
  const links=[...list.querySelectorAll('a')],at=links.indexOf(document.activeElement);
  if(e.key==='Escape'){input.value='';input.focus();list.hidden=true}
  if(e.key==='Enter'&&e.target===input&&!list.hidden){e.preventDefault();links[0]?.click()}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();if(list.hidden){render();return}
   const i=at+(e.key==='ArrowDown'?1:-1);(links[i]||input).focus();
  }
 };
 box.onfocusout=e=>{if(!box.contains(e.relatedTarget))list.hidden=true};
 function jump(){
  const item=settingsIndex.find(x=>x.path===path&&location.hash==='#find-'+x.id);
  if(item)reveal(item);
 }
 window.addEventListener('hashchange',jump);
 if(location.hash.startsWith('#find-')){
  const ready=()=>requestAnimationFrame(jump);
  if(document.readyState==='complete')ready();else window.addEventListener('load',ready,{once:true});
 }
}
if(typeof document!=='undefined')mount();
