// The only release source is the public SkyQueue project. No account tokens or user data.
import {createHash} from 'node:crypto';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const run=promisify(execFile);
export const version='1.9';
const project='Ravinity/SkyQueue',owner=179733357;
const api='https://api.github.com/repos/'+project;
const releases='https://github.com/'+project+'/releases';
const max=24*1024*1024;
const headers={'User-Agent':'SkyQueue-Windows','Accept':'application/vnd.github+json'};
function requireThat(test,message='Unexpected GitHub release data. No update applied.'){if(!test)throw Error(message)}
const parts=s=>s.split('.').map(Number);
function newer(v){
 const a=parts(v),b=parts(version);
 for(let i=0;i<3;i++){const d=(a[i]||0)-(b[i]||0);if(d)return d>0}
 return false;
}
export function parseRelease(r){
 requireThat(r?.draft===false&&r.prerelease===false&&/^v[1-9]\d{0,3}\.\d{1,4}(?:\.\d{1,4})?$/.test(r.tag_name));
 const tag=r.tag_name,v=tag.slice(1);
 if(!newer(v))return null;
 // Both branded archives must exist with verified GitHub checksums before either edition offers the release.
 const edition='SkyraStyles';
 const editions=['Skyra'+'Styles','xAnomaLee'];
 const assets=new Map();
 for(const brand of editions){
  const name=brand+'-SkyQueue-Update-'+tag+'.zip';
  const a=r.assets?.find(a=>a.name===name);
  requireThat(r.assets?.filter(a=>a.name===name).length===1&&a&&a.state==='uploaded'&&a.browser_download_url===releases+'/download/'+tag+'/'+name&&
    Number.isSafeInteger(a.size)&&a.size>0&&a.size<=max&&/^sha256:[a-f0-9]{64}$/.test(a.digest),
    'Both editions must have their expected update ZIP and checksum. Try again later.');
  assets.set(brand,a);
 }
 const a=assets.get(edition);
 return {version:v,link:releases+'/tag/'+tag,url:a.browser_download_url,digest:a.digest,size:a.size};
}
export async function latest(fetcher=fetch){
 const signal=AbortSignal.timeout(14000);
 const read=async path=>{
  const res=await fetcher(api+path,{headers,redirect:'error',signal});
  requireThat(res.ok,res.status===404?'No public release found yet.':'Could not check GitHub. Try again later.');
  return res.json();
 };
 const repo=await read('');
 requireThat(repo.owner?.id===owner&&repo.full_name===project&&!repo.fork&&!repo.private);
 return parseRelease(await read('/releases/latest'));
}
export async function download(release,fetcher=fetch){
 const signal=AbortSignal.timeout(90000);
 let url=release.url;
 for(let i=0;i<3;i++){
  const res=await fetcher(url,{redirect:'manual',signal,headers:{'User-Agent':headers['User-Agent']}});
  if([301,302,303,307,308].includes(res.status)){
    const dest=new URL(res.headers.get('location'));
    requireThat(dest.protocol==='https:'&&!dest.port&&!dest.username&&!dest.password&&['release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(dest.hostname));
    url=dest.href;continue;
  }
  requireThat(res.ok&&res.body,'Update download failed. Please try later.');
  const list=[];let size=0;
  for await(const chunk of res.body){
   size+=chunk.length;requireThat(size<=release.size&&size<=max);list.push(chunk);
  }
  const bytes=Buffer.concat(list);
  requireThat(size===release.size&&'sha256:'+createHash('sha256').update(bytes).digest('hex')===release.digest,'File verification failed. No update applied.');
  return bytes;
 }
 throw Error('Unexpected download redirect. No update applied.');
}
// Extract only the two required entries, into fresh, fixed local paths.
const unpack=String.raw`$ErrorActionPreference='Stop';
Add-Type -AssemblyName System.IO.Compression.FileSystem;
$zip=[IO.Compression.ZipFile]::OpenRead((Join-Path $env:SKY_STAGE 'release.zip'));
try{
foreach($name in @('Update SkyQueue.cmd','Support/SkyQueue.zip')){
 $entry=$zip.GetEntry($name);
 if(($null -eq $entry) -or ($entry.Length -gt 33554432)){throw 'Invalid update archive'};
 [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,(Join-Path $env:SKY_STAGE $name))
}
}finally{$zip.Dispose()}`;
export async function prepare(bytes){
 requireThat(process.platform==='win32','Updates require the installed Windows app.');
 const dir=await mkdtemp(join(tmpdir(),'SkyQueue-'));
 const system=join(process.env.SystemRoot,'System32');
 try{
  const {mkdir}=await import('node:fs/promises');
  await mkdir(join(dir,'Support'));await writeFile(join(dir,'release.zip'),bytes,{flag:'wx'});
  await run(join(system,'WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',unpack],
   {windowsHide:true,env:{...process.env,SKY_STAGE:dir},timeout:30000});
  return dir;
 }catch{await rm(dir,{recursive:true,force:true});throw Error('Could not unpack the update. SkyQueue is still running.')}
}
export function launch(dir,resume='',notice=''){
 // The fixed launcher runs only after confirmation and waits for the desk to release its ports.
 const shell=join(process.env.SystemRoot,'System32','cmd.exe');
 return new Promise((resolve,reject)=>{
  const cp=spawn(shell,['/d','/c','call "Update SkyQueue.cmd"'],{cwd:dir,windowsVerbatimArguments:true,detached:true,stdio:'ignore',env:{...process.env,SKY_WAIT:'1',SKY_RESUME:resume||'',SKY_UPDATE_NOTICE:notice}});
  cp.once('error',reject);cp.once('spawn',()=>{cp.unref();resolve()});
 });
}
export class Updates{
 constructor({query=latest,get=download,stage=prepare,start=launch}={}){
  Object.assign(this,{query,get,stage,start,message:'',available:null,checking:null,applying:false});
 }
 view(enabled){return {enabled,version,message:this.message,next:this.available?.version,link:this.available?.link,busy:!!this.checking||this.applying}}
 async check(){
  if(this.applying||this.checking)return this.checking;
  this.checking=(async()=>{
   try{this.available=await this.query();this.message=this.available?'Update '+this.available.version+' is available.':'SkyQueue is up to date.'}
   catch(e){this.available=null;this.message=e.name==='Error'?e.message:'GitHub unavailable. Check your connection and try again.'}
  })();
  try{await this.checking}finally{this.checking=null}
 }
 async apply(next,canQuit,onStart,notice=''){
  const v=this.available;
  requireThat(v&&v.version===next&&!this.checking&&!this.applying,'Check for updates again first.');
  this.applying=true;
  try{
   const current=await this.query();
   requireThat(current&&current.version===next&&current.digest===v.digest,'The release changed. Check for updates again.');
   if(onStart)await onStart();
   const bytes=await this.get(current);
   const dir=await this.stage(bytes);
   const resume=canQuit();await this.start(dir,resume,notice);
  }catch(e){this.applying=false;throw e}
 }
}
