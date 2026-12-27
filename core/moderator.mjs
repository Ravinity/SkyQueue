import {Twitch} from './twitch.mjs';
const channel='skyrastyles';
export class Moderator extends Twitch{
 constructor(channels=[channel]){
   super(null,'user:read:moderated_channels user:write:chat');
   this.channels=Object.freeze([...channels]);
 }
 async join(run){
   if(run!==this.run)return;
   this.view.status='Checking channels…';
   try{
     const ids=await this.membership(run);
     if(run!==this.run)return;
     this.view.channels=Object.keys(ids);
     if(!this.view.channels.length)throw Error(this.channels.length===1?'SkyraStyles moderators only.':'You need a moderator badge in one of these channels.');
     this.view.status='Verified';this.view.allowed=true;
   }catch(e){this.fail(run,e.message)}
 }
 async api(path,run,body){
   if(this.run!==run||!this.auth||!this.uid)throw Error('Connect your Twitch account.');
   const response=await fetch('https://api.twitch.tv/helix/'+path,{
     method:body?'POST':'GET',redirect:'error',headers:{'Client-Id':this.client,Authorization:'Bearer '+this.auth.access_token,'Content-Type':'application/json'},
     body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)});
   if(this.run!==run||!response.ok)throw Error('Twitch could not verify this action. Reconnect.');
   return response.json();
 }
 async membership(run){
   const ids=Object.create(null);
   if(this.channels.includes(this.view.login))ids[this.view.login]=this.uid;
   let cursor;
   if(Object.keys(ids).length===this.channels.length)return ids;
   do{
     const query=new URLSearchParams({user_id:this.uid,first:'100'});
     if(cursor)query.set('after',cursor);
     const reply=await this.api('moderation/channels?'+query,run);
     for(const row of reply.data||[]){
       const name=row.broadcaster_login?.toLowerCase();
       if(this.channels.includes(name)&&row.broadcaster_id)ids[name]=row.broadcaster_id;
     }
     cursor=reply.pagination?.cursor;
   }while(cursor&&Object.keys(ids).length<this.channels.length);
   return ids;
 }
 async send(cmd,target=channel){
   const run=this.run;
   if(!this.view.allowed||!this.channels.includes(target)||!['!save','!skip','!remove','!highlight start','!highlight stop'].includes(cmd))throw Error('Control unavailable.');
   if(this.sending||Date.now()-(this.last||0)<2000)throw Error('Wait two seconds before another command.');
   this.sending=true;
   try{
     let ids;
     try{ids=await this.membership(run)}
     catch(e){this.fail(run,e.message);throw e}
     if(run!==this.run)throw Error('Account changed. Reconnect.');
     this.view.channels=Object.keys(ids);
     if(!ids[target]){
       const msg='Channel moderators only. Check your Twitch badge.';
       if(!this.view.channels.length)this.fail(run,msg);
       throw Error(msg);
     }
     this.last=Date.now();
     const result=await this.api('chat/messages',run,{broadcaster_id:ids[target],sender_id:this.uid,message:cmd});
     if(!result.data?.[0]?.is_sent)throw Error('Twitch did not send the command.');
     return {message:'Sent '+cmd+' in #'+target+'. Check the bot reply for the result.'};
   }finally{this.sending=false}
 }
}
