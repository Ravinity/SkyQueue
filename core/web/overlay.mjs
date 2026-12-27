const box=document.querySelector('main'),q=new URLSearchParams(location.search);
const mark=box.querySelector('svg');
function add(tag,text){let e=document.createElement(tag);e.textContent=text;box.append(e)}
async function poll(){
 try{
  const s=await (await fetch('/overlay.json',{signal:AbortSignal.timeout(2500)})).json();
  if(s.disabled){box.hidden=true;return}
  box.style.setProperty('--c',s.color);box.replaceChildren(mark);
  if(q.has('status')){add('b','SKYRASTYLES   /   '+(s.open?'Requests open':'Requests closed'));add('div',s.alias+'  ·  Song requests')}
  else if(q.has('queue')){
   if(s.ready.length)add('b','SKYRASTYLES   /   Up next');
   s.ready.forEach((x,i)=>{add('div',(i+1)+'   '+x.title);if(x.user)add('small','@'+x.user)});
  }else if(s.current){
    const x=s.current;add('b','SKYRASTYLES   /   '+(x.local?s.paused?'Paused':'Now playing':'Chat pick'));add('div',x.title);if(x.user)add('small','Requested by @'+x.user);
  }
  box.hidden=box.childNodes.length===1;
 }catch{box.hidden=true}
 setTimeout(poll,1100);
}
poll();
