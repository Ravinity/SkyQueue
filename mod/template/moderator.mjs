import {Twitch} from './twitch.mjs';
const channel='skyrastyles';
export class Moderator extends Twitch{
 constructor(){super(null,'user:read:moderated_channels user:write:chat')}
 join(run){
   if(run!==this.run)return;
   this.view.status='Checking channel…';
   this.channelId(run).then(()=>{
     if(run!==this.run)return;
     this.view.status='Verified';this.view.allowed=true;
   }).catch(e=>this.fail(run,e.message));
 }
 async api(path,run,body){
   if(this.run!==run||!this.auth||!this.uid)throw Error('Connect your Twitch account.');
   const response=await fetch('https://api.twitch.tv/helix/'+path,{
     method:body?'POST':'GET',headers:{'Client-Id':this.client,Authorization:'Bearer '+this.auth.access_token,'Content-Type':'application/json'},
     body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)});
   if(this.run!==run||!response.ok)throw Error('Twitch could not verify this action. Reconnect.');
   return response.json();
 }
 async channelId(run){
   if(this.view.login===channel)return this.uid;
   let cursor;
   do{
     const query=new URLSearchParams({user_id:this.uid,first:'100'});
     if(cursor)query.set('after',cursor);
     const reply=await this.api('moderation/channels?'+query,run);
     const match=reply.data?.find(x=>x.broadcaster_login?.toLowerCase()===channel);
     if(match?.broadcaster_id)return match.broadcaster_id;
     cursor=reply.pagination?.cursor;
   }while(cursor);
   throw Error('SkyraStyles moderators only.');
 }
 async send(cmd){
   const run=this.run;
   if(!this.view.allowed||!['!save','!skip','!remove','!highlight start','!highlight stop'].includes(cmd))throw Error('Control unavailable.');
   if(this.sending||Date.now()-(this.last||0)<2000)throw Error('Wait two seconds before another command.');
   this.sending=true;
   try{
     let id;
     try{id=await this.channelId(run)}
     catch(e){this.fail(run,e.message);throw e}
     this.last=Date.now();
     const result=await this.api('chat/messages',run,{broadcaster_id:id,sender_id:this.uid,message:cmd});
     if(!result.data?.[0]?.is_sent)throw Error('Twitch did not send the command.');
     return {message:'Sent '+cmd+' in chat. Check the bot reply for the result.'};
   }finally{this.sending=false}
 }
}
