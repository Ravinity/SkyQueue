import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,configure,action,command,parseIRC,approve,advance} from '../engine.mjs';
const chatter=(user,role='mod')=>({user,role,uid:'id-'+user});
const one=chatter('sky_mod'),two=chatter('music_mod'),owner=chatter('skyrastyles','host'),guest=chatter('fan','viewer');
function edit(s,fn){
 const values=structuredClone(s.cfg.permissions);
 fn(values);action(s,{type:'permissions',values});
}
test('individual switches take effect live, keep owner access and revoke legacy exception',()=>{
 const s=fresh(),rav=chatter('ravinity_','viewer');
 edit(s,v=>{
  v.people[0].rights.open=false;
  v.people.push({login:'SKY_Mod',rights:{...v.other,open:true,close:false}});
  v.people.push({login:two.user,rights:{...v.other,open:false,close:true}});
 });
 assert.equal(command(s,one,'!ssr off'),'Control unavailable.');
 assert.equal(command(s,two,'!ssr off'),'Requests closed.');
 for(const w of [two,rav,chatter('sky_mod','viewer'),chatter('sky_mod','vip'),chatter('other')])
  assert.equal(command(s,w,'!ssr on'),'Control unavailable.');
 assert.equal(command(s,one,'!ssr on'),'Requests open.');
 assert.equal(command(s,rav,'!ssr off'),'Requests closed.');
 assert.equal(command(s,owner,'!ssr on'),'Requests open.');
 configure(s,{...s.cfg,alias:'!pick'});
 assert.equal(command(s,two,'!pick off'),'Requests closed.');
 assert.equal(command(s,one,'!pick on'),'Requests open.');
 const fake=parseIRC('@badges=moderator/1;display-name=SKY_Mod;user-id=440 :imposter!m@irc PRIVMSG #skyrastyles :!pick on','skyrastyles');
 assert.equal(command(s,fake.who,fake.message),'Control unavailable.');
});
test('unlisted mods share defaults and named columns retain independent permissions',()=>{
 const s=fresh();
 edit(s,v=>{v.people.push({login:one.user,rights:{...v.other}});v.other.close=true;v.other.save=false});
 assert.equal(command(s,two,'!ssr off'),'Requests closed.');
 assert.equal(command(s,one,'!ssr off'),'Control unavailable.');
 for(const op of ['!save','!addtolibrary','!like']){
  assert.match(command(s,two,op),/disabled/);
  assert.match(command(s,one,op),/Enable Spotify/);
  assert.match(command(s,owner,op),/Enable Spotify/);
 }
 edit(s,v=>v.people.pop());assert.match(command(s,one,'!save'),/disabled/);
});
test('normal commands and requests can be disabled for one mod only',()=>{
 const s=fresh();
 edit(s,v=>v.people.push({login:one.user,rights:Object.fromEntries(Object.keys(v.other).map(k=>[k,false]))}));
 for(const op of ['!song','!songs','!queue','!next','!position','!srhelp','!ssr status']){
  assert.equal(command(s,one,op,[]),'Command unavailable.');
  for(const w of [guest,two,owner])assert.notEqual(command(s,w,op,[]),'Command unavailable.');
 }
 assert.match(command(s,one,'!ssr Demo',[]),/disabled/);
 assert.equal(s.pending.length,0);assert.match(command(s,two,'!ssr Demo',[]),/review/);
});
test('restricted mods keep their own local requester rights and cannot target someone else',()=>{
 const s=fresh();
 edit(s,v=>{v.other.remove=false;v.other.skip=false});
 command(s,guest,'!ssr Song',[]);
 assert.match(command(s,one,'!remove @fan'),/Only/);assert.match(command(s,one,'!remove'),/No waiting/);
 command(s,one,'!ssr Demo',[]);assert.match(command(s,one,'!remove'),/Demo/);
 approve(s,{id:s.pending[0].id,title:'Song'},[]);advance(s);
 assert.match(command(s,one,'!skip'),/Only/);assert.match(command(s,guest,'!skip'),/Skipped/);
 command(s,one,'!ssr Other',[]);approve(s,{id:s.pending[0].id,title:'Other'},[]);advance(s);
 assert.match(command(s,one,'!skip'),/Skipped/);
});
test('incomplete, invalid, duplicate, and stale edits do not overwrite permissions',()=>{
 const s=fresh(),old=structuredClone(s.cfg.permissions);
 for(const change of [v=>delete v.other.skip,v=>v.other.open='false',v=>v.people.push({login:'bad name',rights:v.other}),
  v=>v.people.push({login:'SkyraStyles',rights:v.other}),v=>v.people.push({login:'RAVINITY_',rights:v.other}),v=>v.people.pop()]){
  assert.throws(()=>edit(s,change));assert.deepEqual(s.cfg.permissions,old);
 }
 edit(s,v=>v.other.skip=false);
 assert.throws(()=>action(s,{type:'permissions',values:old}),/another window/);assert.equal(s.cfg.permissions.other.skip,false);
});
