// The encrypted handoff exists only in the forced updater's process tree.
// Never include credentials in settings, URLs, command arguments or browser state.
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
const ttl=120000;
export function protect(input,open=false){
 if(process.platform!=='win32')throw Error('Windows required.');
 const exe=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const script="$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;"+
  "$b=[Convert]::FromBase64String([Console]::In.ReadToEnd());"+
  "$out=[System.Security.Cryptography.ProtectedData]::"+(open?'Unprotect':'Protect')+
  "($b,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser);[Console]::Out.Write([Convert]::ToBase64String($out))";
 const bytes=execFileSync(exe,['-NoProfile','-NonInteractive','-Command',script],{
  input:open?input:Buffer.from(input).toString('base64'),windowsHide:true,encoding:'ascii',
  timeout:12000,stdio:['pipe','pipe','pipe']}).trim();
 if(!bytes||bytes.length>7800)throw Error('Session unavailable.');
 return open?Buffer.from(bytes,'base64').toString('utf8'):bytes;
}
export function handoff(bot,auto,version,seal=protect,now=Date.now()){
 if(!bot.auth?.refresh_token||!bot.uid||bot.view.status!=='Connected'||bot.view.login!==bot.owner)return '';
 const a=auto.session;
 const payload={version,at:now,owner:bot.owner,uid:bot.uid,client:bot.client,refresh:bot.auth.refresh_token};
 if(a?.auth?.refresh)payload.spotify={client:a.auth.client_id,refresh:a.auth.refresh,device:a.device,minutes:a.minutes,undo:a.undo};
 try{return seal(JSON.stringify(payload))}catch{return ''}
}
export function consume(env,owner,client,version,open=protect,now=Date.now()){
 const blob=env.SKY_RESUME;
 delete env.SKY_RESUME;
 if(!blob||blob.length>7800)return;
 try{
  const p=JSON.parse(open(blob,true));
  if(p.owner===owner&&p.client===client&&p.version===version&&/^\d+$/.test(p.uid)&&p.refresh&&
    Number.isSafeInteger(p.at)&&p.at<=now&&now-p.at<ttl)return p;
 }catch{}
}
export async function reconnect(p,bot,auto,cfg){
 const serial=auto.serial,run=bot.run;
 try{
  await bot.resume(p);
  if(!p.spotify)return;
  for(let i=0;i<120&&bot.run===run&&bot.view.status!=='Connected';i++)await sleep(250);
  const a=p.spotify;
  if(bot.run!==run||bot.view.status!=='Connected'||bot.uid!==p.uid||bot.view.login!==p.owner||
     !cfg.suite.music||cfg.onlyLocal||auto.serial!==serial||auto.session||!a.refresh||!a.device)return;
  // Use the existing refresh path, then verify the same Spotify device before enabling.
  await auto.enable({auth:{client_id:a.client,access:'expired',expiry:0,refresh:a.refresh},
   device:a.device,minutes:a.minutes,undo:a.undo});
 }catch{
  if(run===bot.run&&bot.view.status!=='Connected')bot.fail(run,'Reconnect Twitch in Accounts.');
  else if(run===bot.run&&auto.serial===serial+1&&!auto.session)auto.message='Resume playback on the original device and reconnect Spotify.';
 }
}
