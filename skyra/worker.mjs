// Heavy encoding is isolated from the suite's chat loop. The worker receives no tokens.
import {produce} from './studio.mjs';
import fs from 'node:fs';
import path from 'node:path';
process.once('message',async({file,home,options,focus})=>{
 try{
  const highlights=file+'.highlights.json';
  const target=await produce('skyrastyles',file,path.join(home,'Drafts'),{
   twitch:options,focus,highlights:fs.existsSync(highlights)?highlights:undefined,
   progress:s=>process.send?.({progress:s})
  });
  const review=JSON.parse(fs.readFileSync(path.join(target,'review.json'),'utf8'));
  process.send?.({result:{id:path.basename(target),count:review.items.length}});
 }catch(e){
  const text=String(e.message);
  const message=/Ollama|fetch failed|model|vision/i.test(text)?'Start Ollama and check the selected model.':
   /highlight|modified|recording name/i.test(text)?'Recreate the highlights file for this exact video.':
   /whisper|speech\.py|transcri/i.test(text)?'Check the optional speech model and Python installation.':
   'Editing stopped. Check the recording, free space and video tools, then retry.';
  process.send?.({error:message});
 }finally{process.disconnect()}
});
