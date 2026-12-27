import http from 'node:http';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';

const assets=new Map([
 ['/', ['index.html','text/html']],['/ui.mjs',['ui.mjs','text/javascript']],
 ['/sky.mjs',['sky.mjs','text/javascript']],['/palette.mjs',['palette.mjs','text/javascript']],
 ['/phone.css',['phone.css','text/css']]
]);
export function dashboard({origin,peer,identify,bot,clock=Date.now}){
 let session='',last=0;
 function reset(){
  session='';bot.stop();
 }
 function expire(){
  if(session&&clock()-last>=12*60*60*1000)reset();
 }
 const timer=setInterval(expire,60000).unref();
 const server=http.createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
  const reject=(status=403)=>{res.writeHead(status);res.end()};
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  // No proxy or forwarding headers. Check the pinned Tailscale device on every request.
  if(req.headers.host!==new URL(origin).host||req.socket.remoteAddress!==peer.ip)return reject();
  try{
   if(!peer.id||await identify(peer.ip)!==peer.id)return reject();
  }catch{return reject()}
  if(req.method==='GET'&&assets.has(req.url)){
   const [name,mime]=assets.get(req.url);
   res.setHeader('Content-Type',mime+'; charset=utf-8');
   try{return res.end(readFileSync(new URL(name,import.meta.url)))}catch{return reject(500)}
  }
  if(req.method!=='POST'||req.url!=='/control'||req.headers.origin!==origin||
    req.headers['x-suite']!=='phone'||req.headers['content-type']!=='application/json')return reject();
  res.setHeader('Content-Type','application/json');
  const reply=obj=>res.end(JSON.stringify(obj));
  let data;
  try{
   let body='';
   for await(const chunk of req){body+=chunk;if(body.length>512)return reject(413)}
   data=JSON.parse(body);
  }catch{return reject(400)}
  expire();
  const authorized=!!session&&req.headers.cookie?.split(/;\s*/).includes('suite_mod='+session);
  const {action,client,command,channel}=data||{};
  const view=()=>{
   const {login,status,channels,code,url}=bot.view;
   const state={login,status,channels:channels||[]};
   if(code){state.code=code;state.url='https://www.twitch.tv/activate'}
   if(code&&/^https:\/\/(?:www\.)?twitch\.tv\/activate(?:[/?#]|$)/i.test(url)){
    state.url=url;
   }
   return state;
  };
  if(action==='connect'){
   if(typeof client!=='string'||!/^[a-z0-9]{12,64}$/i.test(client))return reject(400);
   bot.start(client);
   session=randomBytes(32).toString('hex');last=clock();
   res.setHeader('Set-Cookie','suite_mod='+session+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200');
   return reply(view());
  }
  if(!authorized)return action==='state'?reply({status:'Offline',channels:[]}):reject();
  if(action==='logout'){
   reset();
   res.setHeader('Set-Cookie','suite_mod=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
   return reply({status:'Offline',channels:[]});
  }
  if(action==='state')return reply(view());
  if(action!=='send'||typeof command!=='string'||typeof channel!=='string'||!bot.view.channels?.includes(channel))return reject();
  const requestSession=session;
  let message;
  try{message=(await bot.send(command,channel)).message}
  catch(e){message=e.message||'Check Twitch chat before trying again.'}
  if(session!==requestSession)return reject();
  return reply({...view(),message});
 });
 server.on('close',()=>{clearInterval(timer);reset()});
 return server;
}
