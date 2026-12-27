// Used by both the private picker and automatic requests. Never pass links here.
const fold=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const dashed=s=>/\p{Dash}/u.test(s);
export function score(query,t){
 if(!t?.name||!t.artists?.length)return 0;
 const q=fold(query),title=fold(t.name),names=t.artists.map(a=>fold(a.name||''));
 if(!q)return 0;
 if(names.some(name=>q===name+' '+title||q===title+' '+name))return 3;
 if(q===title)return 2;
 const words=new Set([title,...names].join(' ').split(' '));
 return q.split(' ').every(word=>words.has(word))?1:0;
}
export async function searchSongs(raw,search,active){
 // A dash beside whitespace is a separator. Keep embedded hyphens in names
 // on the first pass, then try plain words if the best hit is still weak.
 const query=raw.replace(/\s\p{Dash}+|\p{Dash}+\s|[–—−]+|\p{Dash}{2,}/gu,' ').replace(/\s+/g,' ').trim();
 if(!query)return [];
 const hits=await search(query);
 const simple=fold(raw);
 const rerun=dashed(raw)?!hits.some(t=>t?.is_playable!==false&&!t?.restrictions?.reason&&!t?.is_local&&score(raw,t)>=2):!hits.length;
 if(rerun&&simple&&simple!==query.toLowerCase()&&active()){
  const other=await search(simple);
  const seen=new Set(hits.map(t=>t?.id));
  hits.push(...other.filter(t=>!seen.has(t?.id)));
 }
 return hits.sort((a,b)=>score(raw,b)-score(raw,a));
}
