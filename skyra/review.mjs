import {reelExample} from './learning.mjs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,Math.floor(t)%60].map(n=>String(n).padStart(2,'0')).join(':');
function cameraInfo(c){
 const track=c.tracking;if(!track)return '';
 const src=({obs:'OBS',vision:'Local vision',fixed:'Fixed',full:'Full frame'})[track.method]||'Full frame';
 const list=track.runs.map(r=>'<br>'+r.start.toFixed(1)+'–'+r.end.toFixed(1)+'s · '+(r.box[0]+r.box[2]/2<.5?'left':'right')+' inset').join('');
 return '<br><b>Camera · '+src+'</b>'+(list||' · No extra crop')+'<br>Times relative to this Short.';
}
function reference(c){
 const r=c?.reference;
 if(!r||!/^[-a-zA-Z0-9_]{11}$/.test(r.video))return '';
 const t=r.timing;
 const link=t&&/^[-a-zA-Z0-9_]{11}$/.test(t.video)?' · <a style="color:var(--accent)" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/shorts/'+t.video+'">Compare timing</a>':'';
 const example=r.instagram&&reelExample(r.reelTag);
 const instagram=example?'<p>Instagram · '+esc(example.reason)+' · <a style="color:var(--accent)" target="_blank" rel="noopener noreferrer" href="https://www.instagram.com/reel/'+example.code+'/">Compare Reel</a></p>':
  r.instagram?'<p>Also matches a strong Instagram Reel of yours.</p>':'';
 const extra=t?'<small>Timing match · '+esc(t.reason)+link+'</small>':'';
 return '<p><b>Why this Short</b><br>'+esc(r.reason)+' · <a style="color:var(--accent)" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/shorts/'+r.video+'">Watch '+esc(r.id)+'</a></p>'+instagram+extra;
}
export function page(r){
 const accent='#a2efcd';
 const items=r.items.map((x,i)=>'<article><div class="monitor"><video controls playsinline preload="metadata" src="'+esc(x.file)+'"></video></div><section><small>'+String(i+1).padStart(2,'0')+' &nbsp; / &nbsp; '+(x.kind==='short'?'VERTICAL &nbsp; 9:16':'STORY &nbsp; 16:9')+'</small><h2>'+esc(x.title)+'</h2><p>'+esc(x.goal||x.cuts[0].premise)+'</p>'+(x.kind==='short'?reference(x.cuts[0]):'')+'<details><summary>Source timing · '+x.cuts.length+' scene'+(x.cuts.length===1?'':'s')+'</summary>'+x.cuts.map(c=>'<p><b>'+clock(c.start)+' – '+clock(c.end)+'</b><br>'+esc(c.change)+(x.kind==='short'?'<br>Payoff at '+clock(c.payoff)+' · '+esc(c.reaction)+cameraInfo(c):'')+'</p>').join('')+'</details><label>Decision<select><option>Unreviewed</option><option>Keep</option><option>Revise</option><option>Reject</option></select></label><label>What to change<textarea maxlength="400" placeholder="A cut, crop or line to fix"></textarea></label></section></article>').join('');
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src '+ "'none'; media-src 'self' file:; style-src 'unsafe-inline'; script-src 'unsafe-inline'" +'"><title>Draft review • '+esc(r.creator)+'</title><style>'+
 'body{background:#0f1020;color:#f9f6ff;font:16px/1.5 system-ui;margin:0;--accent:'+accent+'}main{max-width:1020px;margin:auto;padding:40px 5%}h1{font-size:clamp(34px,5vw,56px);letter-spacing:-.04em;line-height:1.08;margin:12px 0}small,summary,b{color:var(--accent)}small{font-weight:700;letter-spacing:.11em}p{color:#cbcbe0}article{display:grid;grid-template-columns:1.15fr 1fr;background:#1b1e33;border:1px solid #333951;border-radius:22px;margin:22px auto;overflow:hidden}section{padding:30px;min-width:0;overflow-wrap:anywhere}.monitor{background:black;display:grid;align-items:center}video{width:100%;max-height:560px}h2{line-height:1.2}summary,button,select{cursor:pointer}textarea,select,button{box-sizing:border-box;font:inherit;padding:11px;border-radius:9px;border:1px solid #46465d;color:white;background:#121528;width:100%;margin-top:6px}button{background:var(--accent);color:#181b30;font-weight:700;width:auto;padding:12px 22px}label{display:block;margin-top:18px}textarea{min-height:84px;resize:vertical}footer{padding:12px 0 35px}a{color:var(--accent)}@media(max-width:700px){article{grid-template-columns:minmax(0,1fr)}section{padding:20px}main{padding-top:22px}video{max-height:62vh}}'+
 '</style><main><small>SKYRASTUDIO &nbsp; / &nbsp; PRIVATE REVIEW</small><h1>SkyraStyles drafts</h1><p>'+r.windows+' windows scanned · '+r.candidates+' candidates · '+r.items.length+' drafts</p><p>'+esc(r.notes.join(' '))+'</p>'+
 (items||'<h2>No complete story or short passed review.</h2><p>Check the transcript, source layout and missing context before lowering the score threshold.</p>')+
 '<footer><button id="save">Save feedback file</button><p id="msg" role="status">Save before closing. Nothing is uploaded or published.</p></footer></main><script>document.getElementById("save").onclick=()=>{const drafts=Array.from(document.querySelectorAll("article"),(el,i)=>({id:i+1,decision:el.querySelector("select").value,note:el.querySelector("textarea").value}));const a=document.createElement("a");a.download="feedback-'+r.id+'.json";a.href=URL.createObjectURL(new Blob([JSON.stringify({schema:"creator.feedback.v1",creator:"'+r.creator+'",job:"'+r.id+'",drafts},null,2)],{type:"application/json"}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);document.getElementById("msg").textContent="Feedback download requested. Check your downloads before closing."}</script></html>';
}
