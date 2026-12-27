import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
class Element{
 constructor(){this.children=[];this.value='';this.disabled=false}
 append(...xs){this.children.push(...xs)}
 replaceChildren(...xs){this.children=xs}
 add(x){this.children.push(x);if(!this.value)this.value=String(x.value)}
 setAttribute(){}
}
test('mock Spotify PKCE, manual selection, length/explicit filters, pinned device queue and revoked access',async t=>{
 const markup=fs.readFileSync(new URL('../private/index.html',import.meta.url),'utf8');
 const dom=Object.fromEntries([...markup.matchAll(/id="(.*?)"/g)].map(m=>[m[1],new Element()]));
 globalThis.document={getElementById:id=>dom[id],createElement:()=>new Element()};
 globalThis.Option=class{constructor(text,value){Object.assign(this,{text,value})}};
 globalThis.sessionStorage={removeItem(k){delete this[k]}};globalThis.localStorage={};globalThis.history={replaceState(){}};
 let target,queued;
 globalThis.location={origin:'http://127.0.0.1:17842',pathname:'/',assign:x=>target=new URL(x)};
 const song={name:'Test',artists:[{name:'Sample'}],duration_ms:120000,explicit:false,id:'a'.repeat(22)};
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url.endsWith('/api/token')){
    assert.equal(options.body.get('code'),'testcode');assert.ok(options.body.get('code_verifier'));
    return Response.json({access_token:'fake',expires_in:3600,refresh_token:'fake-refresh'});
  }
  assert.equal(options.headers.Authorization,'Bearer fake');
  if(url.endsWith('/me/player'))return Response.json({device:{name:'Headset',id:'device01'},item:song});
  if(url.includes('/search?'))return Response.json({tracks:{items:[{...song,explicit:true},{...song,duration_ms:600000},song]}});
  if(url.includes('/me/player/queue?')){queued=new URL(url);assert.equal(options.method,'POST');return new Response(null,{status:204})}
  return new Response(null,{status:401});
 });
 await import('../private/listen.mjs?initial');
 dom.client.value='c'.repeat(32);await dom.connect.onclick();
 assert.equal(target.host,'accounts.spotify.com');assert.equal(target.searchParams.get('code_challenge_method'),'S256');
 assert.equal(target.searchParams.get('redirect_uri'),location.origin+'/callback');
 location.pathname='/callback';location.search='?code=testcode&state='+target.searchParams.get('state');
 await import('../private/listen.mjs?callback');
 assert.equal(dom.device.textContent,'Headset');
 dom.clean.checked=true;dom.minutes.value='4';dom.list.value='test title';
 await dom.lookup.onclick();
 const [,select,actions]=dom.matches.children[0].children;
 assert.equal(select.children.length,1);assert.equal(queued,undefined);
 const btn=actions.children[0];await btn.onclick();
 assert.equal(queued.searchParams.get('uri'),'spotify:track:'+song.id);
 assert.equal(queued.searchParams.get('device_id'),'device01');assert.equal(btn.disabled,true);
 dom.list.value='spotify:track:'+song.id;await dom.lookup.onclick();
 assert.match(dom.message.textContent,/Reconnect/);
});
test('private player enables with a checked device and releases browser credentials',async t=>{
 const markup=fs.readFileSync(new URL('../private/index.html',import.meta.url),'utf8');
 const dom=Object.fromEntries([...markup.matchAll(/id="(.*?)"/g)].map(m=>[m[1],new Element()]));
 globalThis.document={getElementById:id=>dom[id],createElement:()=>new Element()};
 const auth={access:'access',refresh:'refresh',expiry:Date.now()+3600000};
 globalThis.sessionStorage={auth:JSON.stringify(auth),removeItem(k){delete this[k]}};
 globalThis.localStorage={};
 globalThis.location={origin:'http://127.0.0.1:17842',pathname:'/'};
 let request;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url.endsWith('/me/player'))return Response.json({device:{name:'Headset',id:'device01'}});
  assert.equal(url,'/auto');request=JSON.parse(options.body);
  return Response.json({active:request.type==='enable',name:'Headset',sent:0,processing:0,message:'Ready',clean:true,minutes:6});
 });
 await import('../private/listen.mjs?auto');
 dom.limit.value='6';dom.undo.value='15';
 await dom.arm.onclick();assert.equal(request,undefined);
 await dom.check.onclick();await dom.arm.onclick();
 assert.deepEqual(request,{type:'enable',auth,device:'device01',minutes:6,undo:15});
 assert.equal(sessionStorage.auth,undefined);assert.equal(dom.manual.hidden,true);
 assert.equal(dom.disarm.hidden,false);assert.equal(dom.status.textContent,'Auto-queue on');
 await dom.disarm.onclick();assert.equal(request.type,'stop');assert.equal(dom.manual.hidden,false);
});
