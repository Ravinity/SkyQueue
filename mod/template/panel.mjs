import http from 'node:http';
import fs from 'node:fs';
import {execFile} from 'node:child_process';
import {Moderator} from './moderator.mjs';
const origin='http://127.0.0.1:17843',bot=new Moderator();
const files={'/':['index.html','text/html'],'/style.css':['style.css','text/css'],'/ui.mjs':['ui.mjs','text/javascript']};
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
 if(req.headers.host!==origin.slice(7)){res.writeHead(403);return res.end()}
 if(req.method==='GET'&&Object.hasOwn(files,req.url)){
  const [file,mime]=files[req.url];res.setHeader('Content-Type',mime+'; charset=utf-8');
  return res.end(fs.readFileSync(new URL(file,import.meta.url)));
 }
 if(req.method!=='POST'||req.url!=='/control'||req.headers.origin!==origin||req.headers['x-sky']!=='1'){res.writeHead(403);return res.end()}
 res.setHeader('Content-Type','application/json');
 try{
   let body='';for await(const data of req){body+=data;if(body.length>1000)throw Error('Invalid action.')}
   const {action,value}=JSON.parse(body);
   let reply;
   if(action==='connect')bot.start(value);
   else if(action==='logout')bot.stop();
   else if(action==='send')reply=await bot.send(value);
   else if(action!=='state')throw Error('Invalid action.');
   res.end(JSON.stringify({...bot.view,...reply}));
 }catch(e){res.end(JSON.stringify({message:e.message,...bot.view}))}
}).listen(17843,'127.0.0.1',()=>{
 console.log('Moderator controls  '+origin+'   Keep open. Ctrl+C to stop.');
 if(process.platform==='win32'&&!process.env.SKY_TEST_DIR)execFile('explorer.exe',[origin+'/'],()=>{});
});
