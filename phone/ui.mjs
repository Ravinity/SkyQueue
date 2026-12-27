import {sky} from './sky.mjs';
const $=id=>document.getElementById(id);
const names={skyrastyles:'SkyraStyles',xanomalee:'xAnomaLee'};
const tabs=[...document.querySelectorAll('[data-channel]')];
const actions=[...document.querySelectorAll('[data-send]')];
let state={},channel,busy=false,poll;
try{$('client').value=localStorage.getItem('public.client')||''}catch{}
function render(){
 const signed=state.status==='Verified',allowed=signed&&state.channels?.includes(channel);
 $('status').textContent=state.status==='Offline'?'Sign in':state.status||'Connecting…';
 $('status').toggleAttribute('data-ready',!!allowed);
 $('connect').hidden=signed;
 $('login').hidden=!!state.code;
 $('verify').hidden=!state.code;
 if(state.code){$('code').textContent=state.code;$('approve').href=state.url}
 $('logout').hidden=!signed&&!state.code;
 $('logout').textContent=signed?'Disconnect Twitch':'Cancel sign-in';
 $('locked').hidden=!signed||allowed;
 $('controls').hidden=!allowed;
 $('target').textContent='#'+names[channel];
 $('user').textContent='@'+(state.login||'');
 for(const b of actions)b.disabled=busy||!allowed;
 for(const b of tabs)b.disabled=busy;
 $('login').querySelector('button').disabled=$('logout').disabled=busy;
}
function choose(name){
 channel=name==='xanomalee'?name:'skyrastyles';
 document.documentElement.dataset.channel=channel;
 $('name').textContent=names[channel];
 $('art').innerHTML=sky('phone',channel==='xanomalee');
 for(const b of tabs)b.setAttribute('aria-pressed',b.dataset.channel===channel);
 $('message').textContent='';render();
}
async function update(action,values={}){
 if(busy)return;
 busy=true;clearTimeout(poll);render();
 if(action!=='state')$('message').textContent='';
 try{
  const r=await fetch('/control',{method:'POST',headers:{'Content-Type':'application/json','X-Suite':'phone'},
    body:JSON.stringify({action,...values}),signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error();
  state=await r.json();
  if(action==='send')$('message').textContent=state.message;
 }catch{
  state={status:'Connection lost'};
  $('message').textContent=action==='send'?'Check Twitch chat before trying again.':'Check Tailscale and the dashboard host, then reload.';
 }finally{
  busy=false;render();
  if(!document.hidden)poll=setTimeout(()=>update('state'),state.code||/Getting|Checking|Verifying/.test(state.status)?2000:30000);
 }
}
for(const b of tabs)b.onclick=()=>{
 choose(b.dataset.channel);
 history.replaceState(null,'','#'+channel);
};
for(const b of actions)b.onclick=()=>{
 const command=b.dataset.send;
 if(['!remove','!skip'].includes(command)&&!confirm(b.textContent.trim()+' in #'+names[channel]+'?'))return;
 update('send',{channel,command});
};
$('login').onsubmit=e=>{
 e.preventDefault();const client=$('client').value.trim();
 try{localStorage.setItem('public.client',client)}catch{}
 update('connect',{client});
};
$('logout').onclick=()=>update('logout');
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(poll);else update('state')});
window.onhashchange=()=>choose(location.hash.slice(1));
choose(location.hash.slice(1));update('state');
