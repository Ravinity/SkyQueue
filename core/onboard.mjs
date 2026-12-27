// Onboarding for the installed app. Tokens and PKCE login attempts never go to disk.
import {randomBytes,createHash} from 'node:crypto';
export const callback='http://127.0.0.1:17842/callback';
const scopes='user-read-playback-state user-modify-playback-state user-library-modify';
const rnd=()=>randomBytes(42).toString('base64url');
export function validId(service,s){
 if(typeof s!=='string'||!(service==='spotify'?/^[a-f0-9]{32}$/i:/^[a-z0-9]{12,64}$/i).test(s))throw Error('Paste only the public '+(service==='spotify'?'Spotify':'Twitch')+' Client ID.');
 return s;
}
export class Onboard{
 constructor({bot,auto,state,save,fetcher=fetch,clock=Date.now}){
  Object.assign(this,{bot,auto,state,save,fetcher,clock});this.pending=null;this.auth=null;this.gen=0;
 }
 clear(){this.gen++;this.pending=null;this.auth=null}
 get ready(){return this.bot.view.login==='skyrastyles'&&this.bot.view.status==='Connected'}
 checkOwner(){
  if(!this.ready)throw Error('Return to SkyQueue and connect Twitch as SkyraStyles.');
 }
 view(){
  if(this.pending&&this.clock()>this.pending.expires)this.pending=null;
  if(this.auth&&this.clock()>=this.auth.expiry-30000)this.auth=null;
  const v=this.bot.view,c=this.state.cfg;
  return {client:c.client||'',spotify:c.spotify||'',twitch:{status:v.status,login:v.login,code:v.code,url:v.url},
   ready:this.ready,active:this.auto.view().active,device:this.auto.view().name,open:c.open,onlyLocal:c.onlyLocal,alias:c.alias,
   retry:!!this.auth&&this.clock()<this.auth.expiry-30000};
 }
 begin(client){
  this.checkOwner();
  if(this.auto.session)throw Error('Auto-queue is already connected.');
  if(this.state.cfg.onlyLocal)throw Error('Turn off local-files-only mode on the desk under Limits & filters.');
  const client_id=validId('spotify',client);
  this.clear();const verifier=rnd(),state='sky_'+rnd();
  const requested=scopes+(this.state.cfg.suite?.playlist?' playlist-modify-private playlist-modify-public':'');
  this.pending={requested,state,verifier,client_id,expires:this.clock()+600000};
  const code_challenge=createHash('sha256').update(verifier).digest('base64url');
  const params=new URLSearchParams({client_id,response_type:'code',scope:requested,state,redirect_uri:callback,code_challenge_method:'S256',code_challenge});
  return {url:'https://accounts.spotify.com/authorize?'+params};
 }
 async finish({state,code}){
  const p=this.pending,gen=this.gen;
  if(!p||!state||p.state!==state||this.clock()>p.expires)throw Error('This sign-in link expired. Start again in SkyQueue.');
  this.pending=null;
  if(!code||typeof code!=='string')throw Error('Spotify did not authorize the app. Try signing in again.');
  this.checkOwner();
  const res=await this.fetcher('https://accounts.spotify.com/api/token',{method:'POST',signal:AbortSignal.timeout(16000),
   body:new URLSearchParams({client_id:p.client_id,code,grant_type:'authorization_code',redirect_uri:callback,code_verifier:p.verifier})});
  if(!res.ok)throw Error('Spotify could not connect. Check the Client ID and exact redirect address.');
  const tok=await res.json();
  if(gen!==this.gen)throw Error('Connection changed. Please sign in again.');
  if(!tok.access_token||!tok.refresh_token||!Number.isFinite(tok.expires_in)||!p.requested.split(' ').every(s=>tok.scope?.split(' ').includes(s)))throw Error('Approve playback and library access when signing in to Spotify.');
  this.checkOwner();
  this.auth={client_id:p.client_id,access:tok.access_token,refresh:tok.refresh_token,expiry:this.clock()+tok.expires_in*1000};
  this.state.cfg.spotify=p.client_id;this.save();
  return this.retry();
 }
 async retry(){
  const auth=this.auth;
  if(!auth||this.clock()>=auth.expiry-30000){this.clear();throw Error('Please sign in to Spotify again.')}
  this.checkOwner();
  let state;
  try{state=await this.auto.call({auth},'me/player')}
  catch(e){if(e.message==='Track or Spotify device unavailable.'&&auth===this.auth)return {retry:true};throw e}
  if(!auth||auth!==this.auth)throw Error('Session changed. Sign in again.');
  if(!state?.device?.id||state.device.is_restricted)return {retry:true};
  const v=await this.auto.enable({auth,device:state.device.id,minutes:0,undo:15});
  this.auth=null;return {active:true,device:v.name};
 }
}
