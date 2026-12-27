const $=id=>document.getElementById(id),buttons=[...document.querySelectorAll('[data-cmd]')];
let busy=false;
function mode(light){
 document.documentElement.toggleAttribute('data-light',light);
 $('mode').textContent=light?'Dark mode':'Light mode';
}
mode(localStorage['skyrastyles.mod.light']==='yes');
$('mode').onclick=()=>{
 const light=!document.documentElement.hasAttribute('data-light');mode(light);
 localStorage['skyrastyles.mod.light']=light?'yes':'no';
};
$('client').value=localStorage.client||'';
async function update(action,value){
 if(busy)return;
 busy=true;
 try{
  if(action==='send')for(const b of buttons)b.disabled=true;
  const r=await fetch('/control',{method:'POST',headers:{'X-Sky':'1','Content-Type':'application/json'},body:JSON.stringify({action,value})});
  const {login,code,url,status,allowed,message}=await r.json();
  $('status').textContent=(login?'@'+login+' · ':'')+status;
  $('activate').hidden=!code;
  if(code){$('activate').href=url;$('activate').textContent='Activate on Twitch · '+code}
  if(action!=='state')$('message').textContent=message||'';
  for(const b of buttons)b.disabled=!allowed;
 }catch{$('status').textContent='Check your local console';for(const b of buttons)b.disabled=true}
 finally{busy=false}
}
$('login').onclick=()=>{localStorage.client=$('client').value.trim();update('connect',localStorage.client)};
$('logout').onclick=()=>update('logout');
for(const b of buttons)b.onclick=()=>update('send',b.dataset.cmd);
await update('state');setInterval(()=>update('state'),1800);
