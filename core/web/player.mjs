const key=crypto.randomUUID(),btn=document.querySelector('button');
let current='',audio=new Audio(),end='',error='';
let context,meter,source;
function watch(){
 try{
  context??=new AudioContext();
  if(context.state!=='running'||source)return;
  source=context.createMediaElementSource(audio);
  source.connect(context.destination);
  meter=context.createAnalyser();meter.fftSize=128;source.connect(meter);
 }catch{meter=null}
}
function spectrum(){
 if(!meter||audio.paused)return [];
 const bytes=new Uint8Array(64);meter.getByteFrequencyData(bytes);
 return Array.from({length:16},(_,i)=>Math.max(...bytes.slice(i*3,i*3+3)));
}
function clear(){source?.disconnect();source=null;meter=null;audio.pause();audio.onended=audio.onerror=null;audio.removeAttribute('src');audio.load();current='';error='';end='';btn.hidden=true}
btn.onclick=()=>{audio.play().then(()=>{btn.hidden=true;error=''}).catch(()=>{})};
async function tick(){
 try{
  const res=await fetch('/api',{method:'POST',headers:{'X-Sky':'1','Content-Type':'application/json'},body:JSON.stringify({type:'player',key,end,error,levels:spectrum(),position:audio.currentTime,duration:audio.duration}),signal:AbortSignal.timeout(3000)});
  if(!res.ok)throw Error();
  const {track,paused,volume}=await res.json();
  if(!track){if(current)clear()}
  else{
   if(track.id!==current){
    clear();current=track.id;audio=new Audio('/audio?file='+encodeURIComponent(track.file));
    watch();audio.onplaying=()=>watch();audio.onended=()=>{end=track.id};audio.onerror=()=>{error='Cannot decode this file. Skip or replace it.'};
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
