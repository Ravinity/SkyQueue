import {sky,emblem} from './sky.mjs';
import {applyLook,defaultLook} from './palette.mjs';
export function meter(node,levels){
 if(!levels?.length)return;
 if(!node.querySelector('.bars'))node.innerHTML='<div class="bars">'+levels.map(()=>'<i></i>').join('')+'</div>';
 node.querySelectorAll('i').forEach((bar,i)=>bar.style.setProperty('--v',Math.round((levels[i]||0)*100/255)+'%'));
}
export function renderOverlay(box,s,mode,look){
 applyLook({...defaultLook,...s.look,accent:s.color,...look},box);
 const key=JSON.stringify([mode,s.disabled,s.current,s.ready,s.paused,s.open,s.alias,mode==='alert'?s.notice:null,mode==='current'&&!!s.levels?.length]);
 if(box.last!==key){
  box.last=key;box.classList.remove('enter');box.hidden=true;
  if(s.disabled)return;
  box.innerHTML=sky('screen')+'<div class="sigil">'+emblem+'</div>';
  const add=(cls,value)=>{const e=document.createElement('div');e.className=cls;e.textContent=value;box.append(e)};
  if(mode==='status'){
   add('caption','SkyraStyles  /  '+(s.open?'Requests open':'Requests closed'));add('title',s.alias+'  ·  Song requests');
  }else if(mode==='alert'){
   if(!s.notice)return;
   add('caption','SkyraStyles  /  New request');add('title',s.notice.user?'@'+s.notice.user+' added a song':'Song added to the queue');
  }else if(mode==='queue'){
   if(!s.ready.length)return;
   add('caption','SkyraStyles  /  Up next');
   s.ready.forEach((x,i)=>{add('title',(i+1)+'   '+x.title);if(x.user)add('by','@'+x.user)});
  }else{
   const x=s.current;if(!x)return;
   add('caption','SkyraStyles  /  '+(x.local?s.paused?'Paused':'Now playing':'Chat pick'));
   add('title',x.title);if(x.user)add('by','Requested by @'+x.user);
  }
  box.hidden=false;void box.offsetWidth;box.classList.add('enter');
 }
 if(mode==='current'&&!box.hidden)meter(box.querySelector('.sigil'),s.levels);
}
export async function readOverlay(){
 const r=await fetch('/overlay.json',{signal:AbortSignal.timeout(3200)});
 if(!r.ok)throw Error();return r.json();
}
const box=document.querySelector('main.overlayCard');
if(box){
 const q=new URLSearchParams(location.search);
 const mode=['status','queue','alert'].find(k=>q.has(k))||'current';
 async function poll(){
  let delay=1050;
  try{
   const s=await readOverlay();
   renderOverlay(box,s,mode);
   if(s.look?.eco)delay=2000;
   else if(mode==='current'&&s.levels?.length)delay=550;
  }catch{box.hidden=true;box.last=null}
  setTimeout(poll,delay);
 }
 poll();
}
