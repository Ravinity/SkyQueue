import {applyLook} from '/palette.mjs';
async function load(){
 try{const r=await fetch('/appearance.json');if(r.ok)applyLook(await r.json())}catch{}
}
load();window.addEventListener('focus',load);
