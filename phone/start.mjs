import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {isIPv4} from 'node:net';
import {readFileSync,writeFileSync} from 'node:fs';
import {dashboard} from './server.mjs';
import {Moderator} from './moderator.mjs';
const execute=promisify(execFile);
async function tailscale(...args){
 const {stdout}=await execute('tailscale',args,{timeout:5000,maxBuffer:4194304,windowsHide:true});
 return JSON.parse(stdout);
}
const valid=ip=>typeof ip==='string'&&isIPv4(ip)&&ip.startsWith('100.')&&+ip.split('.')[1]>=64&&+ip.split('.')[1]<=127;
const identify=async ip=>(await tailscale('whois','--json',ip)).Node?.StableID;
async function start(){
 const config=new URL('paired.json',import.meta.url);
 const status=await tailscale('status','--json');
 const ip=status.Self?.TailscaleIPs?.find(valid);
 if(status.BackendState!=='Running'||!ip)throw Error('Connect this computer to Tailscale.');
 if(process.argv[2]==='--pair'){
  const address=process.argv[3];
  const device=Object.values(status.Peer||{}).find(x=>x.TailscaleIPs?.includes(address));
  if(!valid(address)||!device?.ID||device.OS!=='iOS'||await identify(address)!==device.ID)
   throw Error('Use the Tailscale IPv4 address of an iPhone on this network.');
  writeFileSync(config,JSON.stringify({ip:address,id:device.ID}),{mode:0o600,flag:'wx'});
  console.log('Paired. Run node start.mjs to start the dashboard.');return;
 }
 const peer=JSON.parse(readFileSync(config,'utf8'));
 if(!valid(peer.ip)||!peer.id)throw Error('Pair your iPhone first.');
 const origin='http://'+ip+':17844';
 const bot=new Moderator(['skyrastyles','xanomalee']);
 const server=dashboard({origin,peer,identify,bot});
 server.on('error',e=>{console.error('Private listener unavailable.',e.code);process.exit(1)});
 server.listen(17844,ip,()=>console.log('On the paired iPhone, connect Tailscale and open '+origin+'/'));
}
start().catch(e=>{console.error(e.code==='ENOENT'?'Check Tailscale and run node start.mjs --pair PHONE_IP first.':e.message);process.exitCode=1});
