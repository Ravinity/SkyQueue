#!/usr/bin/env python3
"""Build verification and atomic draft -> stable publication for both editions."""
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path
from zipfile import ZipFile

ROOT=Path(__file__).resolve().parents[1]
CONFIG=json.loads((ROOT/'brands.json').read_text())
VERSION=CONFIG['version']
REPO='Ravinity/SkyQueue'
EXPECTED={'SkyraStyles':('skyrastyles','!ssr'),'xAnomaLee':('xanomalee','!sr')}
def require(ok,message):
    if not ok: raise RuntimeError(message)
def numbers(tag):
    m=re.fullmatch(r'v([1-9]\d{0,3})\.(\d{1,4})(?:\.(\d{1,4}))?',tag or '')
    return tuple(int(v or 0) for v in m.groups()) if m else None
def digest(data): return 'sha256:'+hashlib.sha256(data).hexdigest()
def validate(dist):
    require(numbers('v'+VERSION),'Invalid brands.json release version')
    require(set(CONFIG['editions'])==set(EXPECTED),'Both editions are required')
    assets={}
    phone=None
    for edition,(login,prefix) in EXPECTED.items():
        profile=CONFIG['editions'][edition]
        require((profile['login'],profile['prefix'])==(login,prefix),'Edition channel or prefix mismatch')
        content={}
        for kind,cmd in [('Setup','Install SkyQueue.cmd'),('Update','Update SkyQueue.cmd')]:
            path=dist/f'{edition}-SkyQueue-{kind}-v{VERSION}.zip'
            raw=path.read_bytes()
            require(0<len(raw)<=24*1024*1024,'Invalid asset size')
            with ZipFile(io.BytesIO(raw)) as outer:
                require(outer.testzip() is None,'Broken outer archive')
                guide=outer.read('TriggerFyre.txt')
                require(b'Shutdown source when not visible' in guide and b'Pause effects' in guide,'Incomplete TriggerFyre guide')
                mobile=outer.read('Support/Phone-Moderator.zip')
                if phone is None: phone=mobile
                require(mobile==phone,'The phone dashboard must match in both editions')
                with ZipFile(io.BytesIO(mobile)) as companion:
                    require('paired.json' not in companion.namelist() and companion.testzip() is None,'Invalid phone package')
                    require(b'new Moderator' in companion.read('start.mjs'),'Missing mobile startup')
                app=outer.read('Support/SkyQueue.zip')
                require(digest(app)[7:] in outer.read(cmd).decode(),'Launcher checksum mismatch')
            with ZipFile(io.BytesIO(app)) as inner:
                require(inner.read('Extras/Phone-Moderator.zip')==phone,'Missing installed mobile tools')
                require(inner.testzip() is None,'Broken inner archive')
                require(guide==inner.read('Extras/TriggerFyre.txt') and b'id="triggerfyre"' in inner.read('web/suite.html'),'Missing installed TriggerFyre guide')
                require(not any(Path(n).name.lower().startswith('obs-password.dpapi') or Path(n).name in ('session.json','installed.json','SkyQueue-IDs.json','.env') for n in inner.namelist()),'Private data found in archive')
                require("bot.owner='"+login+"'" in inner.read('start.mjs').decode(),'Wrong broadcaster binding')
                require("alias:'"+prefix+"'" in inner.read('engine.mjs').decode(),'Wrong command prefix')
                require("export const version='"+VERSION+"'" in inner.read('updates.mjs').decode(),'Wrong updater version')
                if numbers('v'+VERSION)>=(3,2,0):
                    sky=edition=='SkyraStyles'
                    title='SkyraStudio' if sky else 'XAnomaLee Studio'
                    require(title in inner.read('web/studio.mjs').decode(),'Wrong studio branding')
                    require((b'/editor.html' in inner.read('web/studio.mjs'))==sky,'Wrong navigation')
                    require(('web/editor.html' in inner.namelist())==sky,'Wrong editor access')
                    for file in ('skyra/learning.mjs','skyra/profiles/shorts.json'):
                        require((file in inner.namelist())==sky,'Wrong edition for Shorts references')
                    if numbers('v'+VERSION)>=(3,5,0):
                        require(('skyra/feedback.mjs' in inner.namelist())==sky,'Wrong edition for review decisions')
                        require((b'editor.preview(' in inner.read('start.mjs'))==sky,'Wrong video route')
                    require(('skyra/worker.mjs' in inner.namelist())==sky,'Wrong editor worker')
                    require((b'editor.permission' in inner.read('start.mjs'))==sky,'Wrong Twitch scopes')
                    if not sky:
                        for n in inner.namelist():
                            require(not n.startswith(('skyra/','web/editor')),'Private editing tools in wrong edition')
                            if n.endswith(('.mjs','.html','.txt','.js','.json')):
                                require(not any(token in inner.read(n).lower() for token in (b'channel:manage:clips',b'qwen3-vl',b'ollama',b'yt-dlp',b'clips/downloads',b'twitch edits')),'Unexpected editing access')
            content[kind]=digest(app)
            assets[path.name]={'path':path,'size':len(raw),'digest':digest(raw)}
        require(content['Setup']==content['Update'],'Setup/update do not contain the same app')
    require(set(f.name for f in dist.glob('*.zip'))==set(assets),'Unexpected or missing release ZIP')
    sums=dist/'SHA256SUMS.txt'
    sums.write_text(''.join(f"{x['digest'][7:]}  {n}\n" for n,x in sorted(assets.items())))
    assets[sums.name]={'path':sums,'size':sums.stat().st_size,'digest':digest(sums.read_bytes())}
    return assets
def gh(*args):
    return subprocess.check_output(['gh',*args],text=True).strip()
def releases():
    pages=json.loads(gh('api','--paginate','--slurp',f'repos/{REPO}/releases?per_page=100'))
    return [r for page in pages for r in page]
def release_assets(r):
    return json.loads(gh('api',f"repos/{REPO}/releases/{r['id']}/assets?per_page=100"))
def valid_assets(remote,assets,exact=True):
    if len(remote)!=len(assets) or set(a['name'] for a in remote)!=set(assets):return False
    return all(a.get('state')=='uploaded' and bool(re.fullmatch(r'sha256:[a-f0-9]{64}',a.get('digest') or '')) and
               (not exact or (a['digest']==assets[a['name']]['digest'] and a['size']==assets[a['name']]['size'])) for a in remote)
def publish(assets):
    require(os.environ.get('GITHUB_REPOSITORY')==REPO,'Wrong repository')
    require(os.environ.get('GITHUB_REF')=='refs/heads/main','Only main may publish')
    commit=os.environ.get('GITHUB_SHA','')
    require(re.fullmatch(r'[a-f0-9]{40}',commit),'Invalid build commit')
    tag='v'+VERSION
    all_releases=releases()
    stable=[r for r in all_releases if not r['draft'] and not r['prerelease'] and numbers(r['tag_name'])]
    require(not any(numbers(r['tag_name'])>numbers(tag) for r in stable),'Refusing to publish an older version')
    matches=[r for r in all_releases if r['tag_name']==tag]
    require(len(matches)<=1,'Duplicate release tags')
    title=f'SkyraStudio and XAnomaLee Studio {VERSION}'
    notes=f'One shared {VERSION} release. SkyraStyles uses !ssr; xAnomaLee uses !sr. Use Setup for first installation and Update for an existing installation.'
    if VERSION=='3.5.0':
        notes+='\n\nSkyraStudio matches Twitch moments to five of your public gaming Reels. Watch drafts in Twitch edits. Keep, revise or reject a draft and save your decisions on this PC. Rejected moments are skipped in future Shorts. XAnomaLee Studio retains the shared streaming tools. [Review guide](https://github.com/Ravinity/SkyQueue/blob/v3.5.0/docs/Twitch-Edits.md#review-your-drafts)'
    if VERSION=='3.4.1':
        notes+='\n\nSkyraStudio keeps your own hits first. Add your own Instagram results in Twitch edits. Four outside gaming Shorts help break close ties using timing alone. Save additional timings under Twitch edits, or turn off Compare outside timing. Everything runs locally without an analytics subscription. [Quick start](https://github.com/Ravinity/SkyQueue/blob/v3.4.1/docs/Twitch-Edits.md#prioritize-my-top-shorts)'
    if VERSION=='3.4.0':
        notes+='\n\nSkyraStudio now gives matching Twitch moments priority using past Shorts. In Twitch edits, review each match or switch off Prioritize my top Shorts. Optional channel metrics stay on your PC. XAnomaLee Studio keeps its existing streaming tools. [Quick start](https://github.com/Ravinity/SkyQueue/blob/v3.4.0/docs/Twitch-Edits.md)'
    if VERSION=='3.3.0':
        notes+='\n\nIn SkyraStudio, open Twitch edits, paste a public VOD or up to ten clip links and choose Make Shorts. Review the private drafts on your PC. XAnomaLee Studio keeps the shared streaming tools without AI editing. [Quick start](https://github.com/Ravinity/SkyQueue/blob/v3.3.0/docs/Twitch-Edits.md)'
    if VERSION=='3.2.0':
        notes+='\n\nNew names, same channels and update filenames. SkyraStudio includes an optional local Twitch editing workspace. XAnomaLee Studio keeps the usual streaming and chat controls. [Windows guide](https://github.com/Ravinity/SkyQueue/blob/v3.2.0/README.md)'
    if VERSION=='3.1.0':
        notes+='\n\nUse one private iPhone mod desk for both channels. Pair with Tailscale using Phone-Moderator.zip in Accounts → Guides & mod tools. Improved dash handling in song requests, Settings and Help. [Phone setup](https://github.com/Ravinity/SkyQueue/blob/v3.1.0/phone/READ%20ME.txt)'
    if VERSION=='3.0.0':
        notes+='\n\nNew request desk, two illustrated channel themes, live status, reorderable panels, light / dark / OLED modes and a searchable Help guide. Open Theme editor to customize the desk. Under OBS & music, preview viewer overlays and copy the private dock URL. Keep the dock and Spotify private. Updated moderator ZIP in Accounts → Guides & mod tools. [Quick start](https://github.com/Ravinity/SkyQueue/blob/v3.0.0/README.md)'
    if VERSION=='2.3.0':
        notes+='\n\nIn Modules enable End stream after outgoing raid, then use Save OBS & auto-arm once per PC. Windows protects your password. Keep Twitch connected for automatic arming when you go live. New requests skip local review by default. Existing holds and filters stay in place. [TriggerFyre setup](https://github.com/Ravinity/SkyQueue/blob/v2.3.0/docs/TriggerFyre.md)'
    if VERSION=='2.2.0':
        notes+='\n\n[TriggerFyre setup and troubleshooting](https://github.com/Ravinity/SkyQueue/blob/v2.2.0/docs/TriggerFyre.md) is also in Accounts → Modules → TriggerFyre and TriggerFyre.txt. Pause effects hides the OBS source. Twitch rewards remain active. Search settings from Accounts, Modules or the desk. Optional auto end stops the local OBS stream after Twitch confirms an outgoing raid. Arm before each stream.'
    if VERSION=='2.1.1':
        notes+='\n\nWith chat replies enabled, forced updates announce the running and target versions and confirm the installed version after Twitch reconnects. Use !skyupdate on SkySuite and !xanoupdate on xAnomaSuite. Append force to install. Older versions still use !skyupdate force for this upgrade.'
    if VERSION=='2.1.0':
        notes+='\n\nClips are enabled on upgrade. Reconnect Twitch once for clips and broadcast permissions. Turn on clip creation and past broadcast storage on Twitch. !clip 45s Perfect landing now acknowledges the request and replies with a confirmed link. Moderators can use !highlight start [title] and !highlight stop to mark segments for Twitch Highlighter. Future forced updates from 2.1.0 try to reconnect active Twitch and Spotify sessions.'
    if matches:
        r=matches[0]
        require(not r['prerelease'],'Version collides with prerelease')
        if not r['draft']:
            require(valid_assets(release_assets(r),assets,exact=False),'Existing stable release is incomplete; bump the version to repair safely')
            print(f'{tag} already published with both editions; no assets replaced')
            return
        # A prior interrupted attempt can resume only if it is ours, has the
        # exact build target, and every existing asset matches the validated bytes.
        require(r.get('name')==title and r.get('body')==notes and r.get('target_commitish')==commit,
                'An existing draft needs review; refusing to replace or retarget it')
        existing=release_assets(r)
        require(len(existing)==len(set(a['name'] for a in existing)),'Duplicate draft asset names')
        for a in existing:
            require(a['name'] in assets and a.get('state')=='uploaded' and
                a.get('digest')==assets[a['name']]['digest'] and a.get('size')==assets[a['name']]['size'],
                'Existing draft asset differs; inspect before rerun')
        missing=[str(asset['path']) for name,asset in assets.items() if name not in {a['name'] for a in existing}]
        if missing:
            gh('release','upload',tag,*missing,'--repo',REPO)
        require(valid_assets(release_assets(r),assets),'Draft is incomplete; not published')
        gh('release','edit',tag,'--draft=false','--latest','--repo',REPO)
    else:
        # The official CLI creates a draft, uploads the complete asset list,
        # then publishes it only after the asset uploads succeed.
        # Avoid separately looking up an untagged draft after creating it.
        print(gh('release','create',tag,*(str(a['path']) for a in assets.values()),
                 '--target',commit,'--title',title,'--notes',notes,'--latest','--repo',REPO))
    for i in range(12):
        latest=json.loads(gh('api',f'repos/{REPO}/releases/latest'))
        if latest.get('tag_name')==tag:break
        time.sleep(5)
    require(latest['tag_name']==tag and not latest['draft'] and not latest['prerelease'],'Latest release mismatch')
    require(valid_assets(release_assets(latest),assets),'Published asset verification failed')
    print(f'Published both editions: https://github.com/{REPO}/releases/tag/{tag}')
if __name__=='__main__':
    assets=validate(ROOT/'dist')
    if sys.argv[1:]==['--publish']:publish(assets)
    elif sys.argv[1:]:raise SystemExit('Usage: release_pair.py [--publish]')
    else:print(f'Validated both editions for {VERSION}, four ZIPs + SHA256SUMS')
