export const cosmic='skyrastyles'.startsWith('x');
export const defaultLook={mode:'dark',accent:'#ffb5d6',glow:65,radius:18,quiet:false,eco:false,art:true,alerts:true,
 order:['song','queue','chat','device'],version:0};
export function checkedLook(v,version){
 const bad=()=>{throw Error('Check your theme settings.')};
 if(v?.version!==version)throw Error('The theme changed in another window. Reopen the editor.');
 if(!['dark','light','oled'].includes(v.mode)||typeof v.accent!=='string'||!/^#[a-f0-9]{6}$/i.test(v.accent))bad();
 for(const [key,max] of [['glow',100],['radius',32]])if(!Number.isInteger(v[key])||v[key]<0||v[key]>max)bad();
 for(const key of ['quiet','eco','art','alerts'])if(typeof v[key]!=='boolean')bad();
 if(!Array.isArray(v.order)||v.order.length!==4||!defaultLook.order.every(id=>v.order.includes(id)))bad();
 return {...Object.fromEntries(Object.keys(defaultLook).map(k=>[k,v[k]])),version:version+1};
}
export function applyLook(v,root=document.documentElement){
 root.dataset.mode=v.mode;root.dataset.sky=cosmic?'orbit':'rose';
 root.dataset.quiet=String(v.quiet||v.eco);root.dataset.eco=String(v.eco);
 root.style.setProperty('--tone',v.accent);
 root.style.setProperty('--shine',String(v.glow/100));
 root.style.setProperty('--curve',v.radius+'px');
 const luma=Number.parseInt(v.accent.slice(1,3),16)*.299+Number.parseInt(v.accent.slice(3,5),16)*.587+Number.parseInt(v.accent.slice(5),16)*.114;
 root.style.setProperty('--onTone',luma>145?'#1b1025':'#fff');
 root.style.setProperty('--readable',v.mode==='light'?(luma>110?'color-mix(in srgb,var(--tone) 49%,#160d25)':'var(--tone)'):(luma<150?'color-mix(in srgb,var(--tone) 48%,white)':'var(--tone)'));
}
