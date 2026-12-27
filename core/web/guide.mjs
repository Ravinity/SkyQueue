import {searchText} from './terms.mjs';
// Written for the person running the stream. Channel and command names come from the build.
export function mountGuide(dialog,alias){
 const items=[
 ['Start here','How do I get ready for my first stream?','setup connect login first time authorize twitch spotify accounts',
 ['Open Accounts on the streaming PC. Keep this window off stream.',
 'Select Sign in with Twitch. For a first setup, open the registration steps there. Paste only the public Client ID. Sign in as SkyraStyles on Twitch.',
 'For Spotify, start a song on your private device and select Sign in with Spotify. For local songs, skip Spotify and open OBS & music.',
 'Open Request desk. Look for Twitch connected. If you see Open requests, press it. If you see Close requests, you’re ready.',
 'Leave the app running. An ordinary restart can require signing in again.'], '/welcome.html','Open Accounts'],
 ['Start here','Can I practice without sending anything?','demo test simulator',
 ['Open Simulator. Choose Viewer, then enter !ssr Midnight Drive.','Press Run locally. The reply appears under Test replies. Choose Clear tests to start over.','Practice never posts to Twitch or queues a song on Spotify.'], '/#practice','Try Simulator'],
 ['Music','How do viewers request or cancel a song?','queue skip song commands position !remove !song !queue !next !position',
 ['Send !ssr followed by a song title or Spotify track link in Twitch chat. Use a full link if the channel requires links.',
 'Try !ssr Luma - Northern Lights or !ssr Northern Lights — Luma. A hyphen, a longer dash or a space works between artist and title.',
 'Use !position to check your place, !queue to see what’s next or !song to see what’s playing.',
 'Use !remove quickly to cancel. After Spotify receives a track, the app can mark it to skip when it starts. Send !songcommands for the commands you can use.'], '/#desk','Request desk'],
 ['Music','Why did my song go to Local queue?','no music spotify silent audio playback device review approval',
 ['Check that Spotify auto-queue is on. If it is off, a request goes to Local queue. A pick without a matching file is text only.',
 'For Spotify, start playback on your Premium device, then reconnect it in Accounts. Keep private Spotify playback out of OBS.',
 'For local music, put cleared files in the Music folder from Accounts, rescan under OBS & music and choose Start queue in Local queue. Add the Local audio only source in OBS.',
 'New eligible picks skip review. Older held songs still need approval. Search settings for Review local requests to change this.'], '/#local','Open Local queue'],
 ['Music','Why was a request rejected?','blocked cooldown delay duplicate explicit filter limits',
 ['Check Music in Modules, then look at the request status on the desk.',
 'Check the role limits, blocked terms and repeat timer. For Spotify, check the rating rules and try a full track link.',
 'Use Check a Spotify request in Limits & filters to test a match privately.'], '/#rules','Check filters'],
 ['Stream tools','How do I make a clip or mark a highlight?','!clip !highlight markers start stop vod',
 ['Enable SkyClips under Modules. Reconnect Twitch if asked. Allow clips on Twitch and enable past broadcasts for highlight markers.',
 'While live, send !clip Great play for 30 seconds or !clip 45s Great play. Include a title. Wait for the clip link before trying again.',
 'The broadcaster or a moderator can use !highlight start Great play and then !highlight stop. These mark two times. Open Twitch Highlighter to finish and publish.'], '/suite.html#find-clips','Open clips'],
 ['Stream tools','How do I stop OBS after a raid?','auto arm end timer password outgoing raid now',
 ['On the streaming PC, open OBS → Tools → WebSocket Server Settings. Enable the server and authentication. Keep the password private.',
 'Sign in to Twitch. In Modules, enable End stream after outgoing raid. Check the port and save any edits. Enter the password once and choose Save OBS & auto-arm.',
 'Keep the app connected. After OBS and Twitch go live, check for Armed. Windows remembers the password for this login, channel and port.',
 'When Twitch confirms the outgoing raid, including Raid Now, check that streaming stopped. If the event is missed, stop OBS manually. Incoming and canceled raids do nothing.',
 'Turn off the switch to disarm. Forget password also clears the saved password.'], '/suite.html#find-raidEnd','Set up raid protection'],
 ['Stream tools','How do I pause TriggerFyre effects?','triggerfire rewards effects restore',
 ['In OBS, add the overlay as a Browser source. Enable Shutdown source when not visible.',
 'Enable TriggerFyre in Modules. Save the exact source name and port. Select Test, then Pause effects. Use Restore before changing scenes or collections.',
 'Viewers can still spend points. Pause the rewards separately on Twitch.'], '/suite.html#find-triggerfyre','Show setup steps'],
 ['Stream tools','How do I control speech and moderator access?','tts !tts voice permission moderation',
 ['Open Modules and enable Text to speech. Choose who can speak, set the volume, then save and test the voice before going live.',
 'To change music permissions, open Mod permissions. Add the moderator’s exact Twitch login, choose their controls and save.',
 'Find the separate moderator ZIP under Accounts → Guides & mod tools. Mods use their own accounts. Buttons send public chat commands.'], '/#permissions','Mod permissions'],
 ['Appearance','How do I change the colors and layout?','theme editor dark light OLED animation reduce motion eco low resource drag order',
 ['Open Theme editor at the top. Pick a mode and accent. Changes preview immediately.',
 'Drag the desk rows or use their arrows to change the order. Select Save theme to keep it. Cancel discards the preview.',
 'Low resource mode turns off motion, glow and blur. The OBS accent is separate under Limits & filters.'], '/#desk','Open desk'],
 ['Appearance','How do I add overlays and a private OBS dock?','browser source URL stream preview alert',
 ['Open OBS & music and choose an overlay to preview. A blank live preview means that nothing is playing or waiting.',
 'For viewers, copy the matching overlay URL. In OBS, use Sources → + → Browser. Turn Local file off, paste the URL and use the suggested size.',
 'For your own controls, copy the dock URL instead. Use Docks → Custom Browser Docks on the same PC. Never add the dock as a public source.',
 'Request alerts briefly show a new request. Turn them off in Theme editor. Show requester in OBS controls names.'], '/#obs','Preview overlays'],
 ['Moderators','How do I use my iPhone as a mod dashboard?','mobile phone remote mod tools tailscale client id',
 ['If your phone is already paired, turn on Tailscale and open the private address in Safari. Otherwise, extract Phone-Moderator.zip from Accounts → Guides & mod tools on your own computer. Follow READ ME to pair your phone.',
 'Ask the streamer to use Copy Twitch ID in Accounts. Paste that public ID, select Get Twitch code and approve on Twitch with your moderator account. Return to Safari.',
 'Choose the channel at the top. Check the name above the buttons before you tap. Commands appear in public chat. The streamer’s suite must be connected.',
 'To save the page, use Share → Add to Home Screen. Choose Disconnect Twitch when finished.'], '/welcome.html#find-extras','Open mod tools'],
 ['Troubleshooting','How do I update or reconnect?','restart version force error !skyupdate offline',
 ['Send !skyupdate in this channel to check the installed version. The broadcaster or an authorized updater can send !skyupdate force to install the latest release. Update between streams when possible.',
 'With chat replies enabled, look for the start message and the new version after Twitch reconnects. Request tracking resets during restart.',
 'If chat stays offline, open Accounts, sign back into Twitch, start Spotify playback and reconnect. If the dashboard is unreachable, reopen the Windows shortcut.'], '/welcome.html#updates','Check for updates']
 ];
 const field=dialog.querySelector('input'),results=dialog.querySelector('.articles'),summary=dialog.querySelector('[role=status]');
 const command=s=>s.replaceAll('!ssr',()=>alias);
 function show(){
  const terms=searchText(field.value).split(/\s+/).filter(Boolean);
  results.replaceChildren();let category='',count=0;
  for(const [group,title,keywords,steps,url,label] of items){
   const text=searchText(command([group,title,keywords,...steps].join(' ')));
   if(!terms.every(w=>text.includes(w)))continue;
   if(category!==group){const h=document.createElement('h3');h.textContent=category=group;results.append(h)}
   const article=document.createElement('details'),q=document.createElement('summary'),ol=document.createElement('ol');
   q.textContent=title;article.open=!!terms.length||count===0;
   for(const step of steps){const li=document.createElement('li');li.textContent=command(step);ol.append(li)}
   const link=document.createElement('a');link.href=url;link.textContent=label+' →';link.target='_blank';link.rel='noopener';
   article.append(q,ol,link);results.append(article);count++;
  }
  summary.textContent=!count?'No matches. Try “raid”, “song” or “OBS”.':terms.length?count+(count===1?' answer':' answers'):'';
 }
 field.oninput=show;field.value='';show();
}
