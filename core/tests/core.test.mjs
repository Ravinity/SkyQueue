import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,parsePick,parseIRC,request,action,approve,advance,command,configure} from '../engine.mjs';
const actor=(role,uid=role)=>({uid,user:uid,role});
const mod=actor('mod'),host=actor('host','skyrastyles'),rav=actor('viewer','ravinity_'),viewer=actor('viewer');
const song={name:'North - Cyan.mp3',title:'North - Cyan'};
const track='https://open.spotify.com/track/abcdefghijklmnopqrstuv';
test('default !ssr and on/off access for SkyraStyles and Ravinity_ only',()=>{
 const s=fresh();
 for(const role of ['mod','vip','sub','viewer']){assert.match(command(s,actor(role),'!ssr off'),/unavailable/);assert.ok(s.cfg.open)}
 assert.equal(command(s,rav,'!SSR OFF'),'Requests closed.');
 assert.equal(command(s,host,'!ssr tune'),'Requests are closed.');
 assert.equal(command(s,viewer,'!ssr status'),'Requests closed.');
 assert.equal(command(s,host,'!ssr on'),'Requests open.');
 assert.equal(command(s,viewer,'!sr Not a command'),'');assert.equal(s.pending.length,0);
 assert.match(command(s,viewer,'!ssr Tune'),/review/);
 command(s,host,'!ssr off');assert.equal(s.pending.length,1);
 assert.equal(command(s,rav,'!ssr on'),'Requests open.');
});
test('changing prefix or saving a legacy policy cannot grant access to all mods',()=>{
 for(const control of ['mods','host','desk','pair',undefined]){
  const s=fresh();configure(s,{...s.cfg,control,alias:'!pick'});
  assert.equal(s.cfg.control,'custom');
  assert.equal(command(s,mod,'!pick off'),'Control unavailable.');
  assert.equal(command(s,host,'!pick off'),'Requests closed.');
  assert.equal(command(s,mod,'!pick on'),'Control unavailable.');
  assert.equal(command(s,rav,'!pick on'),'Requests open.');
  for(const alt of ['!open','!close','!sr off','!ssr off'])assert.equal(command(s,mod,alt),'');
  assert.ok(s.cfg.open);
  action(s,{type:'open',value:false});assert.ok(!s.cfg.open);
  assert.throws(()=>configure(s,{...s.cfg,alias:'!skip'}));
 }
});
test('IRC sender controls access. Display name, role, spelling tricks and forwarded messages do not',()=>{
 const s=fresh();
 const line=(who,cmd,tags='')=>parseIRC('@user-id=77;room-id=55;'+tags+' :'+who+'!login@irc PRIVMSG #skyrastyles :'+cmd,'skyrastyles');
 function send(user,cmd,tags){const m=line(user,cmd,tags);return command(s,m.who,m.message,[])}
 for(const badge of ['moderator','vip','subscriber','broadcaster','guest']){
  for(const login of ['ravinity','ravinity__','fake','skyra_styles','test_ravinity_']){
   const tags='badges='+badge+'/1;display-name=Ravinity_';
   assert.equal(send(login,'!ssr off',tags),'Control unavailable.');assert.ok(s.cfg.open);
   s.cfg.open=false;
   assert.equal(send(login,'!ssr on',tags),'Control unavailable.');assert.ok(!s.cfg.open);s.cfg.open=true;
  }
 }
 assert.equal(line('ravinity_','!ssr off','source-room-id=100'),undefined);
 assert.equal(send('Ravinity_','!SSR   OFF','mod=0'),'Requests closed.');
 assert.equal(send('skyrastyles','!ssr on','badges=broadcaster/1'),'Requests open.');
 assert.equal(send('skyrastyles','!ssr off','badges=broadcaster/1'),'Requests closed.');
 assert.equal(send('ravinity_','!ssr on','mod=1'),'Requests open.');
 assert.equal(send('ravinity_','!save','mod=0'),'Mods only.');
 assert.match(send('anothermod','!save','mod=1'),/Enable Spotify/);
 assert.equal(send('anothermod','!ssr status','mod=1'),'Requests open.');
});
test('Twitch tags, highest role wins and shared room isolation',()=>{
 const parse=(tags,user='guest')=>parseIRC('@user-id=8;room-id=2;'+tags+' :'+user+'!xx@irc PRIVMSG #channel :!ssr off','channel');
 assert.equal(parse('mod=1;badges=subscriber/1').who.role,'mod');
 assert.equal(parse('badges=vip/1,subscriber/2').who.role,'vip');
 assert.equal(parse('badges=founder/1').who.role,'sub');
 assert.equal(parse('subscriber=1').who.role,'sub');
 assert.equal(parse('mod=0').who.role,'viewer');
 assert.equal(parse('mod=0','channel').who.role,'host');
 assert.equal(parse('source-room-id=7;mod=1'),undefined);
});
test('unlimited queue accepts 1000 requests from one uncapped mod',()=>{
 const s=fresh();for(let i=0;i<1000;i++)request(s,mod,'Pick '+i);assert.equal(s.pending.length,1000);
});
test('separate waiting limits, review counts, disabled roles',()=>{
 for(const [role,cap] of [['sub',3],['viewer',1],['vip',5],['mod',7]]){
  const s=fresh();const w=actor(role);const r=s.cfg.rules[role];r.seconds=0;if(role==='mod')r.cap=cap;
  for(let i=0;i<cap;i++)request(s,w,'Pick '+i);
  approve(s,{id:s.pending[0].id,title:'Approved'},[]);
  assert.throws(()=>request(s,w,'Next'),/queue limit/);advance(s);request(s,w,'Next');
  r.enabled=false;assert.throws(()=>request(s,w,'Off'),/disabled/);
 }
});
test('cooldown, removal and per-session limit persist until reset',()=>{
 const s=fresh();s.cfg.rules.viewer.total=2;request(s,viewer,'One',[],1000);
 command(s,viewer,'!remove');assert.throws(()=>request(s,viewer,'Two',[],1001),/120s/);
 request(s,viewer,'Two',[],121000);command(s,viewer,'!remove');
 assert.throws(()=>request(s,viewer,'Three',[],500000),/session/);action(s,{type:'reset'});
 request(s,viewer,'Three');assert.equal(s.cfg.rules.viewer.total,2);
});
test('global caps, blocked text/user and URLs',()=>{
 const s=fresh();s.cfg.block='Bad, nasty';s.cfg.users='@viewer';
 assert.equal(command(s,viewer,'!ssr test'),'');assert.throws(()=>request(s,mod,'BAD'),/Blocked/);
 assert.throws(()=>request(s,mod,'https://example.org/track'),/Spotify/);
 s.cfg.max=1;request(s,mod,'Good');assert.throws(()=>request(s,mod,'Other'),/full/);
 assert.throws(()=>approve(s,{id:s.pending[0].id,title:'nasty'},[]),/Blocked/);
});
test('Spotify link IDs normalize and repeat lock applies',()=>{
 const s=fresh();request(s,mod,track+'?si=test');assert.equal(s.pending[0].raw,track);
 assert.throws(()=>request(s,mod,'spotify:track:abcdefghijklmnopqrstuv'),/Already/);
 assert.equal(parsePick(track.replace('/track','/intl-en/track')).raw,track);
 approve(s,{id:s.pending[0].id,title:'Test'},[]);advance(s);advance(s);
 assert.throws(()=>request(s,mod,track),/recently/);
});
test('remembered track URLs match local files only after approval',()=>{
 const s=fresh(),f=[song];s.cfg.rules.mod.auto=true;request(s,mod,track,f);
 approve(s,{id:s.pending[0].id,file:song.name,remember:true},f);
 action(s,{type:'reset'});request(s,mod,track,f);assert.equal(s.ready[0].file,song.name);
 assert.throws(()=>request(s,mod,song.title,f),/Already/);action(s,{type:'reset'});
 action(s,{type:'forget'});s.cfg.onlyLocal=true;assert.throws(()=>request(s,mod,track,f),/choose/);
 request(s,mod,'North Cyan',f);assert.equal(s.ready.length,1);
});
test('priority, own request removal, stale action protection, restricted skip',()=>{
 const s=fresh();s.cfg.rules.mod.priority=2;
 for(const a of [viewer,mod,actor('vip')]){request(s,a,a.user);approve(s,{id:s.pending[0].id,title:a.user},[])}
 assert.equal(s.ready[0].role,'mod');assert.match(command(s,viewer,'!position'),/#2/);
 command(s,viewer,'!remove');assert.deepEqual(s.ready.map(q=>q.role),['mod','vip']);
 advance(s);const id=s.current.id;
 command(s,viewer,'!skip');assert.equal(s.current.id,id);
 for(const w of [mod,mod,viewer])command(s,w,'!voteskip');
 assert.equal(s.votes.length,0);assert.equal(s.current.id,id);command(s,host,'!skip');assert.equal(s.current.role,'vip');
 assert.throws(()=>action(s,{type:'stop',id}),/changed/);
 command(s,mod,'!skip');assert.equal(s.current,null);
});
test('local matches accept reversed artist and title separated by dashes when unique',async()=>{
 const {matchFile,parsePick}=await import('../engine.mjs');
 const cfg={mappings:{}},f={name:'1.mp3',title:'Lu-Ma - Northern Lights'};
 for(const q of ['Lu-Ma—Northern Lights','Northern Lights – Lu-Ma','Lu-Ma Northern Lights']){
  assert.equal(matchFile(cfg,parsePick(q),[f]),f);
  assert.equal(matchFile(cfg,parsePick(q),[f,{...f,name:'2.mp3'}]),null);
 }
});
