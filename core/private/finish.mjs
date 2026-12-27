const query=new URLSearchParams(location.search);
history.replaceState({},'', '/finish.html');
try{
 const r=await fetch('/auto',{method:'POST',headers:{'Content-Type':'application/json','X-Sky':'1'},
  body:JSON.stringify({type:'finish',state:query.get('state'),code:query.get('code')}),signal:AbortSignal.timeout(48000)});
 const data=await r.json();
 if(!r.ok)throw Error(data.error||'Try signing in again.');
 location.replace('http://127.0.0.1:17841/welcome.html');
}catch(e){
 document.getElementById('headline').textContent='Spotify needs attention';
 document.getElementById('result').textContent=e.message;
}
