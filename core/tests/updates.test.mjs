import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parseRelease,latest,download,Updates} from '../updates.mjs';
const bytes=Buffer.from('test release');
const name='SkyraStyles-SkyQueue-Update-v1.10.zip';
const url='https://github.com/Ravinity/SkyQueue/releases/download/v1.10/'+name;
const digest='sha256:'+createHash('sha256').update(bytes).digest('hex');
const asset={name,state:'uploaded',browser_download_url:url,digest,size:bytes.length};
const peerName=(name.startsWith('Skyra'+'Styles')?'xAnomaLee':'Skyra'+'Styles')+'-SkyQueue-Update-v1.10.zip';
const peer={...asset,name:peerName,browser_download_url:url.replace(name,peerName)};
const release={tag_name:'v1.10',draft:false,prerelease:false,assets:[asset,peer]};
const entry=parseRelease(release);
test('latest stable release uses numeric comparison and one exact Windows update ZIP',()=>{
 assert.equal(entry.version,'1.10');
 for(const v of ['v1.9','v1.9.0','v1.8','v1.8.0','v1.7','v1.7.0','v1.6','v1.6.0','v1.5','v1.4.99'])assert.equal(parseRelease({...release,tag_name:v}),null);
 for(const opts of [{tag_name:'1.99'},{prerelease:true},{draft:true},{assets:[]}])assert.throws(()=>parseRelease({...release,...opts}));
 assert.throws(()=>parseRelease({...release,assets:[asset]}),/Both editions/);
 assert.throws(()=>parseRelease({...release,assets:[peer]}),/Both editions/);
 for(const opts of [{name:'different'},{state:'open'},{browser_download_url:url+'?redirect'},{size:55555555555},{digest:null}])assert.throws(()=>parseRelease({...release,assets:[{...asset,...opts},peer]}));
});
test('approved project and numeric owner only, no tokens or redirects to other projects',async()=>{
 const repo={full_name:'Ravinity/SkyQueue',owner:{id:179733357},fork:false,private:false};
 const fetcher=async (u,opts)=>{
  assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,undefined);
  assert.ok(u.startsWith('https://api.github.com/repos/Ravinity/SkyQueue'));
  return Response.json(u.endsWith('/latest')?release:repo);
 };
 assert.deepEqual(await latest(fetcher),entry);
 repo.owner.id=1;await assert.rejects(latest(fetcher),/Unexpected/);
 await assert.rejects(latest(async()=>new Response(null,{status:404})),/No public/);
});
test('verification blocks substituted content, size and redirect mismatches',async()=>{
 const follow=location=>async u=>u===url?new Response(null,{status:302,headers:{location}}):new Response(bytes);
 assert.deepEqual(await download(entry,follow('https://release-assets.githubusercontent.com/files')),bytes);
 await assert.rejects(download(entry,follow('https://unknown.example/files')),/Unexpected/);
 await assert.rejects(download(entry,async()=>new Response('test releasX')),/verification failed/);
 await assert.rejects(download(entry,async()=>new Response('test release extra')),/Unexpected/);
});
test('no unattended install and changed release cannot close the app',async()=>{
 const steps=[];let current=entry;
 const u=new Updates({query:async()=>current,get:async()=>steps.push('get'),stage:async()=>steps.push('stage'),start:async()=>steps.push('start')});
 await u.check();assert.deepEqual(steps,[]);assert.equal(u.view(true).next,'1.10');
 await assert.rejects(u.apply('1.8',()=>steps.push('save')),/again/);
 current={...entry,digest:'changed'};await assert.rejects(u.apply('1.10',()=>steps.push('save')),/changed/);
 assert.deepEqual(steps,[]);current=entry;await u.apply('1.10',()=>steps.push('save'));
 assert.deepEqual(steps,['get','stage','save','start']);
});
test('download failure leaves app running and ready to retry',async()=>{
 const u=new Updates({query:async()=>entry,get:async()=>{throw Error('Download interrupted')},start:async()=>assert.fail()});
 await u.check();await assert.rejects(u.apply('1.10',()=>assert.fail()),/interrupted/);assert.equal(u.view(true).busy,false);
});
