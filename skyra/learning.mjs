// Skyra's public Shorts snapshot. Only reviewed examples describe an edit.
// Unlabelled uploads are still important as comparisons for the view counts.
import {readFileSync} from 'node:fs';
const data=JSON.parse(readFileSync(new URL('./profiles/shorts.json',import.meta.url)));
if(data.creator!=='skyrastyles')throw Error('Wrong Shorts profile.');
const cutoff=Date.parse(data.asOf)-7*86400000;
const entries=data.rows.map(([id,video,date,seconds,views])=>({id,video,time:Date.parse(date),seconds,views}));
// S92 appears to repeat S134. Keep one example of the same moment.
const mature=entries.filter(x=>x.id!=='S92'&&x.time<=cutoff&&Number.isSafeInteger(x.views)&&x.views>=0);
const byVideo=new Map(mature.map(x=>[x.video,x]));
const examples={
 S134:['reversal','Apparent victory gives way to a second threat'],
 S131:['reversal','An easy route turns dangerous'],
 S130:['reversal','Confidence disappears during the boss fight'],
 S52:['reveal','A sudden game screen change lands before the facecam reaction'],
 S51:['reveal','An unexpected visual detail becomes the joke'],
 S04:['reveal','A small customization detail gets a big response'],
 S80:['reveal','First diamonds appear before the celebration'],
 S49:['contrast','A map gives a sense of scale'],
 S101:['contrast','Two game maps show the difference'],
 S187:['question','A hypothetical matchup leads into footage for the audience to judge'],
 S249:['defeat','The fight ends on the squad elimination screen'],
 S246:['defeat','The escape attempt ends in a knockout and a reaction'],
 S252:['defeat','A firefight leads to a team wipe and laughter'],
 S226:['mishap','A platform glitch interrupts the climb and the attempt ends'],
 S225:['mishap','An encounter with a dragon leads to a long fall'],
 S19:['mishap','An NPC collision sets off a sequence of crashes'],
 S158:['finish','The puzzle intensifies just before the final outcome'],
 S211:['finish','The fight stays on screen through the boss defeat'],
 S213:['finish','The parachute approach leads to the landing and result screen'],
 S100:['question','A console question plays over relevant footage'],
 S25:['anticipation','A countdown reaches the first playable moment'],
 S82:['anticipation','Waiting out the first night'],
 S79:['mishap','A first death interrupts the action'],
 S135:['mishap','A boss ends the attempt in seconds'],
 S20:['mishap','A driving incident escalates'],
 S11:['mishap','An attempted rescue backfires twice'],
 S21:['demonstration','A location tip leads from map to rare car']
};
const guidance={
 reversal:'Keep the apparent win and the pause before the twist. End after she realizes what changed.',
 reveal:'Show the discovery or unexpected screen change before the reaction.',
 contrast:'Establish both sides, show the difference at a readable scale, then keep her response.',
 question:'Keep the actual question with visual evidence. Never invent an answer.',
 anticipation:'Show a specific countdown or wait, then what actually arrives.',
 defeat:'Keep the decisive move, visible loss and response. A near miss alone is insufficient.',
 finish:'Show the last obstacle, how it was overcome and clear evidence of success.',
 mishap:'Keep the triggering action and the last consequence before cutting away.',
 demonstration:'Connect the tip or location to a visible result.'
};
export const patterns=[...Object.keys(guidance),'other'];
function median(values){
 const a=values.sort((x,y)=>x-y),mid=Math.floor(a.length/2);
 return a.length%2?a[mid]:(a[mid-1]+a[mid])/2;
}
const clamp=x=>Math.max(0,Math.min(1,x));
// Compare against other uploads near the publication date. Avoid comparing raw totals
// across years. A logarithmic cap limits the influence of a single blockbuster.
function publicExamples(){
 const refs=[];
 for(const r of mature){
  if(!examples[r.id])continue;
  const peers=mature.filter(x=>x!==r).sort((a,b)=>Math.abs(a.time-r.time)-Math.abs(b.time-r.time)).slice(0,20);
  if(peers.length<10)continue;
  const lift=r.views/Math.max(1,median(peers.map(x=>x.views)));
  if(lift<3)continue;
  const [pattern,reason]=examples[r.id];
  refs.push({id:r.id,video:r.video,seconds:r.seconds,pattern,reason,weight:clamp(Math.log2(lift)/8)});
 }
 return refs;
}
const anchors=publicExamples();
export const snapshot={asOf:data.asOf,total:entries.length,eligible:mature.length,references:anchors.length};

// Parse comma-separated YouTube Studio table data. Discard titles, totals, arbitrary
// text and unknown IDs before persisting anything. Do not evaluate spreadsheet cells.
function table(csv){
 if(typeof csv!=='string'||!csv.length||JSON.stringify(csv).length>98000)throw Error('Choose a smaller Shorts table CSV.');
 const rows=[];let row=[],cell='',quoted=false,closed=false;
 csv=csv.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n';
 for(let i=0;i<csv.length;i++){
  const c=csv[i];
  if(quoted){
   if(c!=='"')cell+=c;
   else if(csv[i+1]==='"'){cell+='"';i++}
   else {quoted=false;closed=true}
  }else if(c===','||c==='\n'){
   row.push(cell.trim());cell='';closed=false;
   if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
  }else if(closed||c==='"'&&cell)throw Error('Invalid quoted CSV field.');
  else if(c==='"')quoted=true;
  else cell+=c;
 }
 if(quoted||rows.length<2)throw Error('Choose the unzipped table CSV.');
 return rows;
}
function value(text,limit,integer=false){
 if(!text||text==='-'||text==='—')return null;
 const raw=integer?text:text.replace(/%$/,'');
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw))throw Error('Use English numbers in the Shorts CSV.');
 const n=Number(raw.replaceAll(',',''));
 if(n>limit||integer&&!Number.isSafeInteger(n))throw Error('Check the numbers in the Shorts CSV.');
 return n;
}
export function importAnalytics(csv){
 const [header,...rows]=table(csv),keys=header.map(s=>s.toLowerCase());
 const col=(...names)=>{
  const found=keys.flatMap((k,i)=>names.includes(k)?[i]:[]);
  if(found.length>1)throw Error('Use one column for each metric.');
  return found[0]??-1;
 };
 const id=col('content','video id'),engaged=col('engaged views'),views=engaged>=0?engaged:col('views');
 if(id<0||views<0)throw Error('Include Content or Video ID and Engaged views or Views.');
 const av=col('average percentage viewed (%)','average percentage viewed'),stay=col('stayed to watch (%)','stayed to watch'),shares=col('shares');
 const metrics={},seen=new Set();
 for(const row of rows){
  const r=byVideo.get(row[id]);if(!r)continue;
  if(seen.has(r.id)||row.length!==keys.length)throw Error('Use one complete row per Short.');
  seen.add(r.id);
  const n=value(row[views],1e12,true);
  if(!n)continue;
  metrics[r.id]={views:n,watch:value(row[av],10000),stay:value(row[stay],100),shares:value(row[shares],1e12,true)};
 }
 if(Object.keys(metrics).length<5||!anchors.some(r=>metrics[r.id]))throw Error('Include at least five eligible Skyra Shorts with views, including a reference hit. Try a longer date range.');
 return {source:engaged>=0?'engaged views':'views',metrics};
}

// Keep unlike metrics separate. Compare each signal only within the same export.
// Ranks use midpoints for ties. Missing values add no evidence.
export function fit(analytics){
 const rows=Object.values(analytics?.metrics||{});
 const measures=[x=>x.views,x=>x.watch,x=>x.stay,x=>x.shares==null?null:x.shares/x.views];
 const weighted=anchors.map(a=>{
  const m=analytics?.metrics?.[a.id];
  if(!m||rows.length<5)return {...a};
  const ranks=[];
  for(const get of measures){
   const v=get(m),pool=rows.map(get).filter(Number.isFinite);
   if(!Number.isFinite(v)||pool.length<5)continue;
   const less=pool.filter(x=>x<v).length,greater=pool.filter(x=>x>v).length;
   if(less+greater)ranks.push(.5+.5*(less-greater)/(pool.length-1));
  }
  if(!ranks.length)return {...a};
  const strength=.5*Math.min(1,rows.length/20)*Math.min(1,m.views/100);
  const observation=ranks.reduce((sum,x)=>sum+x,0)/ranks.length;
  return {...a,weight:(1-strength)*a.weight+strength*observation};
 });
 return weighted.sort((a,b)=>b.weight-a.weight||a.id.localeCompare(b.id));
}
export function instructions(refs){
 if(!refs?.length)return '';
 const active=[...new Set(refs.map(r=>r.pattern))];
 return 'For Shorts only, label the visible structure using these examples in priority order. Use other if unclear or unrelated. Never invent a match, insert or duration. Score the event on its own merits.\n'+
  active.map(k=>k+' — '+guidance[k]).join('\n')+'\n';
}
// Weighted nearest example. Duration gently favors similar pacing within the same
// structure. A match never changes the original threshold, cut times or long edit.
export function match(v,refs){
 if(!v.short||!v.pattern||!refs?.length||v.pattern==='other')return null;
 let best=null;
 for(const r of refs){
  if(r.pattern!==v.pattern)continue;
  const ratio=Math.min(v.end-v.start,r.seconds)/Math.max(v.end-v.start,r.seconds);
  // Relative lengths keep a two-second difference more meaningful for a short gag.
  const timing=Math.exp(-.5*(Math.log(ratio)/.17)**2);
  const bonus=1.2*(.3+.7*r.weight)*(.4+.6*timing);
  if(!best||bonus>best.bonus)best={id:r.id,video:r.video,reason:r.reason,bonus};
 }
 return best;
}

// Hand-reviewed public Shorts. Only structure and approximate timing are used.
// Payoff bounds are measured in seconds from the start of the source Short.
const outside=[
 {video:'nKZQ514_1O0',pattern:'reversal',seconds:32,lo:20,hi:26,reason:'The celebration has time to land before the twist'},
 {video:'38hizHncR5A',pattern:'reversal',seconds:40,lo:28,hi:37,reason:'A quiet stretch of play sets up a late reversal'},
 {video:'T8ZRiboMT0w',pattern:'contrast',seconds:14,lo:7,hi:9,reason:'The side-by-side view leaves time for a reaction'},
 {video:'lNvRqr_X8lI',pattern:'reveal',seconds:28,lo:10,hi:17,reason:'The discovery comes before the sustained reaction'}
];
export const timingGuide={count:outside.length,patterns:Object.keys(guidance)};
export function validateTiming(row){
 const {pattern,seconds,payoff}=row||{};
 if(!timingGuide.patterns.includes(pattern)||!Number.isFinite(seconds)||seconds<3||seconds>60||
    !Number.isFinite(payoff)||payoff<=0||payoff>=seconds)
  throw Error('Choose a pattern and enter a length from 3 to 60 seconds. Place the payoff inside the Short.');
 return {pattern,seconds,payoff};
}
// A secondary comparison only. Never independently qualifies a clip or adjusts a cut.
// Use the single closest match so that repeated examples cannot stack.
export function pacing(v,primary,custom){
 if(!primary||!v.short||!Array.isArray(custom))return null;
 const length=v.end-v.start,point=(v.payoff-v.start)/length;
 if(!Number.isFinite(point)||point<=0||point>=1)return null;
 const examples=outside.concat(custom.map(({pattern,seconds,payoff})=>({
  pattern,seconds,lo:payoff,hi:payoff,reason:'Similar timing to a saved example'
 })));
 let best=null;
 for(const r of examples){
  if(v.pattern!==r.pattern)continue;
  const gap=Math.max(0,r.lo/r.seconds-point,point-r.hi/r.seconds);
  const strength=clamp(1-gap/.12)*clamp(1-Math.abs(Math.log(length/r.seconds))/Math.log(1.6));
  if(!(strength>0)||best&&strength<=best.strength)continue;
  best={strength,reason:r.reason,...(r.video?{video:r.video}:{})};
 }
 return best;
}

// Public gaming examples, reviewed from vidIQ's Reel and breakout reports.
// The three known lengths are whole-video durations. Never infer a payoff
// timestamp or copy a title, view count or IG identifier into a model request.
const publicReels=[
 {tag:'solved',pattern:'reveal',seconds:18,code:'Db6MyTNq3mg',reason:'An attempt fails, then the solution becomes visible'},
 {tag:'thenNow',pattern:'contrast',seconds:15,code:'DhYsKu0KUeA',reason:'An old and a new experience differ in a specific way'},
 {tag:'mapScale',pattern:'contrast',seconds:20,code:'DcnAfMIKus5',reason:'Maps or landmarks make the difference in scale clear'},
 {tag:'collision',pattern:'mishap',code:'DgArzTzK-CP',reason:'Another driver interrupts a maneuver and causes a crash'},
 {tag:'surprise',pattern:'reveal',code:'Dd6-EXCKGU2',reason:'A routine task produces a surprising visible result'}
];
export const reelTags=[...publicReels.map(r=>r.tag),'none'];
export function reelExample(tag){
 return publicReels.find(r=>r.tag===tag);
}
export const reelGuide='For a Short, choose a reel tag only if the footage supports the entire sequence. Use none otherwise. Start with the action or the line that explains it. Show the cause before the reaction. Keep comparisons readable. Use a brief, static setup that leaves the ending open. Never claim a first attempt without evidence.\n'+
 publicReels.map(r=>r.tag+' ('+r.pattern+') — '+r.reason).join('\n')+'\n';
export function instagramMatch(v,p){
 const example=p.publicReels&&reelExample(v.reel);
 const paired=example&&example.pattern===v.pattern;
 // Length is secondary. Two posts of the same moment, or a manual entry
 // matching a built-in example, can never supply two bonuses.
 const length=paired&&example.seconds;
 const publicWeight=paired?(length ? .6+.4*Math.min((v.end-v.start)/length,length/(v.end-v.start)):.6):0;
 const personal=reelSupport(v,p.reels);
 return {weight:Math.max(publicWeight,personal),example:paired?example:null};
}

// Additional Instagram data is provided locally. A link does not authenticate
// an account. Keep only the post code, structural labels and allowed numbers.
export function reelRow(row){
 const time=validateTiming(row);
 const m=typeof row.url==='string'&&row.url.trim().match(/^https:\/\/(?:www\.)?instagram\.com\/(?:skyrastyles\/)?reel\/([A-Za-z0-9_-]{6,24})\/?(?:[?#].*)?$/i);
 if(!m||row.owner!=='skyrastyles')throw Error('Use a Reel link from @skyrastyles and confirm the account.');
 const {views,shares=null,saves=null,watch=null}=row;
 const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12;
 if(!count(views)||!views||shares!=null&&!count(shares)||saves!=null&&!count(saves)||
    watch!=null&&(!Number.isFinite(watch)||watch<0||watch>3600))
  throw Error('Enter views above zero. Leave unknown Instagram numbers blank.');
 return {code:m[1],...time,views,shares,saves,watch};
}
export function reelWeights(rows=[]){
 // Compare only with this creator's other Reels. Missing data is neutral. Raw
 // metrics and identifiers never enter a worker, vision request or draft.
 if(rows.length<3)return [];
 const signals=[r=>r.views,r=>r.shares==null?null:r.shares/r.views,
  r=>r.saves==null?null:r.saves/r.views,r=>r.watch==null?null:r.watch/r.seconds];
 const weighted=[];
 for(const r of rows){
  const ranks=[];
  for(const get of signals){
   const pool=rows.map(get).filter(Number.isFinite),v=get(r);
   if(!Number.isFinite(v)||pool.length<3)continue;
   const less=pool.filter(x=>x<v).length,more=pool.filter(x=>x>v).length;
   if(less+more)ranks.push((less-more)/(pool.length-1));
  }
  const weight=ranks.reduce((s,x)=>s+x,0)/Math.max(1,ranks.length)*Math.min(1,r.views/100)*Math.min(1,rows.length/5);
  if(weight>0)weighted.push({pattern:r.pattern,seconds:r.seconds,payoff:r.payoff,weight});
 }
 return weighted;
}
export function reelSupport(v,reels){
 let best=0;
 for(const r of reels||[]){
  if(!v.short||r.pattern!==v.pattern)continue;
  const duration=v.end-v.start;
  const gap=Math.abs((v.payoff-v.start)/duration-r.payoff/r.seconds);
  const similarity=clamp(1-gap/.2)*clamp(1-Math.abs(Math.log(duration/r.seconds))/Math.log(2));
  best=Math.max(best,similarity*r.weight);
 }
 return best;
}
