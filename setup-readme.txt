SKYRASTYLES    /    SKYQUEUE 1.5    /    64-BIT WINDOWS 10 OR 11

ON THE PC RUNNING OBS
1. Right-click the downloaded ZIP and choose Extract All.
2. Open the extracted folder and double-click Install SkyQueue.cmd.
   Leave Support beside it. No admin login, npm or separate Node installation.
3. Keep the minimized window open. Use the prompts in the browser. The PDF
   walks through setup and chat commands. You can ignore the Support folder.
4. Next time, open SkyQueue - SkyraStyles (S with lavender headphones).
   If a browser does not appear, visit http://127.0.0.1:17841/welcome.html
   in Edge or Chrome on this PC. Accounts > Quit SkyQueue stops the bot.

YOUR DESK
Request desk shows the current Spotify song and confirmed requester, plus the
chat requests in Spotify order. The progress bar estimates time between checks.
An ellipsis means Spotify has not confirmed a position. Remove latest always
targets the newest submitted request, even after reordering.
Local queue is for manual picks and cleared music. The Simulator tab uses a
separate practice queue. Clear tests resets practice only. For a trial without
signing in, open Support/SkyraStyles-Preview.html in Edge or Chrome.

UPGRADING FROM 1.3 OR 1.4
Choose Accounts > Quit SkyQueue in the old app first. Run the new installer.
The new shortcut uses the same Data folder and keeps your settings and IDs.
Open Chat features to choose announcements, requester credits and privacy.
Chat replies come from the signed-in SkyraStyles Twitch account. With replies
enabled, !song can show any track on the active device. Turn on Hide
unrequested tracks to limit song titles to known requests. See guide page 4.

FIRST SIGN-IN
Each service needs a public app ID. If the sender has not prefilled the IDs,
the app includes links and copy buttons for registering each one. Do this
once on your own accounts. Type passwords only on Twitch and Spotify sites.
Never send passwords, login codes, tokens or secrets to anyone.
Use the SkyraStyles Twitch account with two-factor authentication enabled.
Use your own Premium account for the personal Spotify app. Start playing on
the device you want to use BEFORE authorizing Spotify. Keep Spotify private.
Disable Songify's !ssr first to prevent duplicate requests.
SkyQueue has no subscription and no paid queue cap. Twitch and Spotify limits
and terms still apply. No music is bundled, captured or sent to OBS by Spotify.
VOD separation does not grant music rights. Use music cleared for broadcast.

WINDOWS SETUP
An internet connection is required. The unsigned CMD uses Windows PowerShell
to verify and unpack Support\SkyQueue.zip, download a private copy of Node.js
24.24.0 from nodejs.org, check its published SHA-256 and create shortcuts.
It does not change Windows PATH, OBS, your firewall or startup programs.
If Windows blocks it, leave security protections enabled. Review the source
and any warning with a trusted person. If the runtime check fails, close the
app and move the node-v24.24.0-*.exe file out of the install folder, then
rerun setup on a trusted network. Runtime updates require a new package.
The installer source in Support is a readable copy of the built-in steps.
No need to run the source. A separate mod panel is optional and uses its
own launcher. Get it under Accounts > Guides & mod tools. Chat needs no panel.

SETTINGS, BACKUPS AND REMOVAL
The app lives in %LOCALAPPDATA%\SkyraStyles\SkyQueue
Paste that path in the File Explorer address bar. The Data folder contains
session.json (settings, public IDs, Twitch names, usage and request history)
and music. Never share Data. Back it up before upgrades. Reinstalling keeps
your data. To migrate from a portable version, quit both apps, back up Data,
and copy your old session.json and music into Data before reopening.
Guided login tokens stay in memory. Quit to disconnect. The separate advanced
private player uses browser session storage. Disconnect there too if used.
Revoke grants on your Twitch Connections and Spotify Apps pages if desired.
To uninstall, quit SkyQueue, save any music or history you want, then remove
the two SkyQueue shortcuts and the above SkyQueue folder. No system-wide
runtime was installed. Keep ports 17841 and 17842 private on this PC.
See the PDF and Accounts > Guides & mod tools for more details.

FOR THE SENDER
You can forward the original ZIP unchanged. Optional only, if you have
registered app IDs, see Support\Optional preset.html before sending.

REFERENCE
https://nodejs.org/en/blog/release/v24.24.0
https://dev.twitch.tv/docs/authentication/register-app/
https://developer.spotify.com/documentation/web-api/concepts/apps
https://developer.spotify.com/policy
