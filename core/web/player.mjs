const key=crypto.randomUUID(),btn=document.querySelector('button');
let current='',audio=new Audio(),end='',error='';
function clear(){audio.pause();audio.onended=audio.onerror=null;audio.removeAttribute('src');audio.load();current='';error='';end='';btn.hidden=true}
btn.onclick=()=>{audio.play().then(()=>{btn.hidden=true;error=''}).catch(()=>{})};
async function tick(){
 try{
  const res=await fetch('/api',{method:'POST',headers:{'X-Sky':'1','Content-Type':'application/json'},body:JSON.stringify({type:'player',key,end,error,position:audio.currentTime,duration:audio.duration}),signal:AbortSignal.timeout(3000)});
  if(!res.ok)throw Error();
  const {track,paused,volume}=await res.json();
  if(!track){if(current)clear()}
  else{
   if(track.id!==current){
    clear();current=track.id;audio=new Audio('/audio?file='+encodeURIComponent(track.file));
    audio.onended=()=>{end=track.id};audio.onerror=()=>{error='Cannot decode this file. Skip or replace it.'};
   }
   audio.volume=volume/100;
   if(paused)audio.pause();
   else if(audio.paused&&!end&&!error)audio.play().catch(e=>{
    if(current===track.id){error='Playback blocked. Enable audio or check file.';btn.hidden=e.name!=='NotAllowedError'}
   });
  }
 }catch{audio.pause()}
 setTimeout(tick,650);
}
tick();
