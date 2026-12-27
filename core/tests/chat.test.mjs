import test from 'node:test';
import assert from 'node:assert/strict';
import {announcement,applyFeatures,command,features,fresh,parseIRC} from '../engine.mjs';
import {Twitch} from '../twitch.mjs';
test('chat output, named credits and confirmation toggles are independent',()=>{
 const s=fresh(),notice='Sample - A requested by @Requester_ has been added to the queue.';
 assert.equal(announcement(s.cfg,notice,'added'),notice);
 applyFeatures(s,{...features,added:false,names:false});
 assert.equal(announcement(s.cfg,notice,'added'),'');
 for(const kind of ['skipped','removed','song','queue'])assert.equal(announcement(s.cfg,notice,kind),'Sample - A has been added to the queue.');
 assert.equal(announcement(s.cfg,notice,'saveNotice'),'');
 assert.equal(announcement(s.cfg,notice,'deskStatus'),'');
 s.cfg.replies=false;assert.equal(announcement(s.cfg,notice,'song'),'');
 assert.throws(()=>applyFeatures(s,{added:true}));
});
test('local chat announces matching titles and rejects unrelated display names',()=>{
 const msg=d=>parseIRC('@display-name='+d+';user-id=8 :ravinity_!x@irc PRIVMSG #skyrastyles :!ssr Test','skyrastyles').who;
 assert.equal(msg('somebody').display,undefined);
 const s=fresh(),w=msg('Ravinity_');s.cfg.rules.viewer.auto=true;
 const result=command(s,w,'!ssr Test',[{title:'Test',name:'Test.mp3'}]);
 assert.equal(result,'Test requested by @Ravinity_ has been added to the queue.');
 s.current=s.ready.shift();assert.equal(command(s,w,'!song',[]),'Now playing • Test requested by @Ravinity_.');
 assert.equal(command(s,w,'!skip',[]),'Skipped Test requested by @Ravinity_.');
});
test('Twitch confirmation bursts queue, respect mute and never send as a different user',t=>{
 const bot=new Twitch(()=>{});t.after(()=>bot.stop());
 const sent=[];bot.owner='skyrastyles';bot.view={login:'other',status:'Connected'};
 bot.ws={readyState:1,send:x=>sent.push(x),close(){}};
 bot.say('Wrong account');assert.equal(sent.length,0);
 bot.view.login='skyrastyles';
 bot.say('A requested by @Test has been added to the queue.',true);bot.say('Removed B.',true);
 assert.deepEqual(sent,['PRIVMSG #skyrastyles :A requested by @Test has been added to the queue.\r\n']);
 assert.equal(bot.outbox.length,1);
 clearTimeout(bot.postTimer);bot.postTimer=null;bot.lastPost=0;bot.flush();assert.match(sent[1],/Removed B/);
 bot.say('Obsolete');bot.muted=()=>true;
 clearTimeout(bot.postTimer);bot.postTimer=null;bot.flush();
 assert.equal(bot.outbox.length,0);assert.equal(sent.length,2);
});
