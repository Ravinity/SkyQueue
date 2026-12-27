import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {fresh} from '../engine.mjs';
import {Onboard,callback,validId} from '../onboard.mjs';
import {AutoQueue} from '../spotify.mjs';
const client='b'.repeat(32);
const setup=()=>{
 const state=fresh(),bot={view:{login:'skyrastyles',status:'Connected'}};
 let delta=0;
 const calls=[],r={device:null,scope:'user-library-modify user-read-playback-state user-modify-playback-state'};
 const fetcher=async(url,init)=>{
  calls.push([url,init]);
  if(url==='https://accounts.spotify.com/api/token')return Response.json({scope:r.scope,access_token:'mockaccess',refresh_token:'mockrefresh',expires_in:3600});
  assert.equal(url,'https://api.spotify.com/v1/me/player');assert.equal(init.headers.Authorization,'Bearer mockaccess');
  return r.device?Response.json({device:r.device}):new Response(null,{status:204});
 };
 const auto=new AutoQueue(state,{channel:()=>bot.view.login,fetcher});
 const flow=new Onboard({bot,state,auto,fetcher,clock:()=>Date.now()+delta,save(){}});
 return {state,bot,r,calls,auto,flow,tick:ms=>delta+=ms};
};
test('registration fields reject URLs and wrong types, only connected SkyraStyles can start',()=>{
 assert.throws(()=>validId('twitch','https://twitch.tv/test'));
 assert.throws(()=>validId('spotify','xyz'));assert.throws(()=>validId('spotify',[client]));
 const {bot,flow,state}=setup();
 bot.view.login='other';assert.throws(()=>flow.begin(client),/SkyraStyles/);
 bot.view.login='skyrastyles';state.cfg.onlyLocal=true;assert.throws(()=>flow.begin(client),/local/);
});
test('PKCE callback verifies state, uses one-time verifier, stores public ID and detects device on retry',async()=>{
 const {flow,auto,r,calls,state}=setup();
 const url=new URL(flow.begin(client).url),params=url.searchParams;
 assert.equal(url.origin,'https://accounts.spotify.com');assert.equal(params.get('redirect_uri'),callback);
 assert.equal(params.get('code_challenge_method'),'S256');
 const q={code:'fake',state:params.get('state')};
 await assert.rejects(flow.finish({...q,state:'bad'}),/expired/);
 assert.equal(calls.length,0);assert.deepEqual(await flow.finish(q),{retry:true});
 const form=calls[0][1].body;
 assert.equal(params.get('code_challenge'),createHash('sha256').update(form.get('code_verifier')).digest('base64url'));
 assert.equal(form.get('client_id'),client);assert.equal(form.has('client_secret'),false);
 assert.equal(state.cfg.spotify,client);assert.equal(flow.view().retry,true);
 await assert.rejects(flow.finish(q),/expired/);
 r.device={id:'123',name:'Private device'};
 assert.deepEqual(await flow.retry(),{active:true,device:r.device.name});
 assert.equal(auto.view().undo,15);assert.equal(auto.view().clean,true);assert.equal(flow.view().retry,false);
 assert.doesNotMatch(JSON.stringify([state,flow.view(),auto.view()]),/mockaccess|mockrefresh|verifier/);
 auto.stop();
});
test('cancellation, expiration, lost Twitch and declined permissions all fail closed',async()=>{
 const {bot,flow,tick,r,auto}=setup(),start=()=>({state:new URL(flow.begin(client).url).searchParams.get('state'),code:'test'});
 let q=start();flow.clear();await assert.rejects(flow.finish(q),/expired/);
 q=start();tick(610000);await assert.rejects(flow.finish(q),/expired/);
 q=start();await assert.rejects(flow.finish({...q,code:null}),/authorize/);
 q=start();bot.view.status='Offline';await assert.rejects(flow.finish(q),/SkyraStyles/);
 bot.view.status='Connected';r.scope='user-modify-playback-state';await assert.rejects(flow.finish(start()),/library/);
 assert.equal(auto.view().active,false);
});
test('restricted device can retry, expired access requires reconnect',async()=>{
 const {flow,tick,r}=setup();r.device={id:'A',is_restricted:true};
 assert.deepEqual(await flow.finish({state:new URL(flow.begin(client).url).searchParams.get('state'),code:'test'}),{retry:true});
 tick(3600000);assert.equal(flow.view().retry,false);await assert.rejects(flow.retry(),/sign in/);
});
test('returning user gets sign-ins, correct device activation and automatic queue status',async t=>{
 const html=fs.readFileSync(new URL('../web/welcome.html',import.meta.url),'utf8');
 const el=Object.fromEntries([...html.matchAll(/id="(.*?)"/g)].map(m=>[m[1],{dataset:{},querySelector(){return {}},focus(){}}]));
 const v={client:'t'.repeat(30),spotify:client,twitch:{status:'Offline'},alias:'!ssr',open:true};
 let target,activated;
 globalThis.document={getElementById:k=>el[k],querySelectorAll:()=>[]};
 globalThis.window={open:()=>({document:{body:{}},location:{replace:u=>activated=u}}),addEventListener(){}};
 globalThis.location={assign:u=>target=u};
 t.mock.method(globalThis,'setInterval',()=>0);
 t.mock.method(globalThis,'fetch',async(path,opts)=>{
  assert.equal(path,'/api');assert.equal(opts.headers['X-Sky'],'1');
  const q=JSON.parse(opts.body);
  if(q.type==='welcome')return Response.json(v);
  if(q.type==='connect'){assert.equal(q.client,v.client);v.twitch={status:'Waiting for Twitch',code:'A1',url:'https://www.twitch.tv/activate?device-code=A1'}}
  if(q.type==='spotifyStart'){assert.equal(q.client,client);return Response.json({url:'https://accounts.spotify.com/authorize'})}
  if(q.type==='retryDevice'){v.active=true;v.retry=false;v.device='Personal'}
  return Response.json({ok:true});
 });
 await import('../web/welcome.mjs');
 assert.equal(el.tinfo.open,false);assert.equal(el.sinfo.open,false);assert.equal(el.twitch.hidden,false);
 await el.tf.onsubmit({preventDefault(){}});assert.equal(activated,v.twitch.url);
 v.ready=true;v.twitch={status:'Connected'};await el.extras.onclick();
 assert.equal(el.spotify.hidden,false);await el.sf.onsubmit({preventDefault(){}});assert.equal(target,'https://accounts.spotify.com/authorize');
 v.retry=true;await el.extras.onclick();assert.equal(el.again.hidden,false);
 await el.retry.onclick();assert.equal(el.ready.hidden,false);assert.match(el.hint.textContent,/!ssr/);
});
