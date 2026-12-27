import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,command,request,validatedPermissions,commandWait,configure,action} from '../engine.mjs';
const actor=(user,role='viewer')=>({user,role,uid:user});
const host=actor('skyrastyles','host'),rav=actor('ravinity_'),mod=actor('helper','mod'),viewer=actor('skyfan');
test('help lists the sender’s commands and keeps !commands free',()=>{
 const s=fresh(),help=w=>command(s,w,'!SongCommands');
 assert.equal(command(s,viewer,'!commands'),'');
 assert.equal(help(viewer),command(s,viewer,'!srhelp'));
 for(const role of ['viewer','sub','vip']){
  const text=help(actor('fan',role));
  for(const x of ['!ssr title','!ssr status','!song (','!queue','!position','!next','!remove (your last request)','!skip (your song)','!songs','!songcommands','!srhelp'])assert.ok(text.includes(x),x);
  assert.doesNotMatch(text,/!ssr on|!ssr off|!save|!like|!addtolibrary|@name/);
 }
 assert.match(help(rav),/!ssr on .* !ssr off/);assert.doesNotMatch(help(rav),/!save/);
 assert.doesNotMatch(help(mod),/!ssr on|!ssr off/);
 assert.match(help(mod),/!remove \[@name\].*!skip \(any song\).*!save.*!like.*!addtolibrary/);
 assert.match(help(host),/!ssr on.*!ssr off.*!save/);
 const rights={...s.cfg.permissions.other,open:true,skip:false,save:false,remove:false,next:false,status:false,request:false};
 s.cfg.permissions.people.push({login:mod.user,rights});
 assert.match(help(mod),/!skip \(your song\).*!ssr on/);
 assert.doesNotMatch(help(mod),/!ssr title|!save|!next|!ssr off|@name|!ssr status/);
 rights.srhelp=false;
 for(const name of ['!songcommands','!srhelp'])assert.equal(command(s,mod,name),'Command unavailable.');
 assert.match(help(viewer),/!ssr status/);
});
test('help respects channel switches, a custom alias, closed requests and the Twitch reply budget',()=>{
 const s=fresh(),c=s.cfg;
 assert.throws(()=>configure(s,{...c,alias:'!SongCommands'}),/unique/);
 c.alias='!'+'s'.repeat(18);c.open=false;
 const text=command(s,host,'!songcommands');
 assert.ok(Buffer.byteLength('@'+'u'.repeat(25)+' '+text)<=420);
 assert.ok(text.includes(c.alias+' title or Spotify track link (closed)'));
 c.features.linksOnly=true;c.features.song=c.features.queue=false;
 const help=command(s,viewer,'!songcommands',[],undefined,true);
 assert.ok(help.startsWith(c.alias+' Spotify track link'));
 assert.doesNotMatch(help,/!song |!queue|!next|!position/);
 c.features.commands=false;
 for(const cmd of ['!srhelp','!songcommands'])assert.equal(command(s,viewer,cmd),'');
});
test('v1.8 permissions migrate without losing rights and invalid timers fail validation',()=>{
 const p=fresh().cfg.permissions;
 delete p.otherTimers;delete p.delays;delete p.people[0].timers;p.people[0].rights.open=false;
 const q=validatedPermissions(p);
 assert.deepEqual(q.otherTimers,{});assert.deepEqual(q.people[0].timers,{});assert.equal(q.people[0].rights.open,false);
 for(const timers of [{save:-1},{save:1.1},{save:86401},{save:'3'},{unknown:1},null]){
  assert.throws(()=>validatedPermissions({...p,delays:timers}));
 }
});
test('help and aliases share timers per person, with moderator overrides, expiry and reset',()=>{
 const s=fresh(),p=s.cfg.permissions;
 p.delays.srhelp=12;p.otherTimers.srhelp=8;
 p.people[0].timers.srhelp=0;
 assert.match(command(s,viewer,'!songcommands'),/!ssr status/);
 assert.match(command(s,viewer,'!srhelp'),/Try again/);
 assert.match(command(s,actor('new'),'!srhelp'),/!ssr status/);
 for(const w of [host,actor('ravinity_','mod')])for(let i=0;i<2;i++)assert.match(command(s,w,'!srhelp'),/!ssr status/);
 assert.equal(commandWait(s,mod,'!srhelp','',1000),'');
 assert.equal(commandWait(s,mod,'!songcommands','',2000),'Try again in 7s.');
 assert.equal(commandWait(s,mod,'!songcommands','',9000),'');
 action(s,{type:'reset'});assert.match(command(s,viewer,'!srhelp'),/!ssr status/);
});
test('moderator request timer overrides role, blank inherits, 0 removes delay',()=>{
 const s=fresh(),p=s.cfg.permissions;
 s.cfg.rules.mod.seconds=20;
 const timers={request:3};p.people.push({login:mod.user,rights:{...p.other},timers});
 request(s,mod,'Plum',[],100000);
 assert.throws(()=>request(s,mod,'Rose',[],101000),/2s/);
 request(s,mod,'Rose',[],103000);
 delete timers.request;assert.throws(()=>request(s,mod,'Bud',[],104000),/19s/);
 timers.request=0;request(s,mod,'Bud',[],104000);
});
