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
                app=outer.read('Support/SkyQueue.zip')
                require(digest(app)[7:] in outer.read(cmd).decode(),'Launcher checksum mismatch')
            with ZipFile(io.BytesIO(app)) as inner:
                require(inner.testzip() is None,'Broken inner archive')
                require(not any(Path(n).name in ('session.json','installed.json','SkyQueue-IDs.json','.env') for n in inner.namelist()),'Private data found in archive')
                require("bot.owner='"+login+"'" in inner.read('start.mjs').decode(),'Wrong broadcaster binding')
                require("alias:'"+prefix+"'" in inner.read('engine.mjs').decode(),'Wrong command prefix')
                require("export const version='"+VERSION+"'" in inner.read('updates.mjs').decode(),'Wrong updater version')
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
    if matches:
        r=matches[0]
        require(not r['prerelease'],'Version collides with prerelease')
        if not r['draft']:
            require(valid_assets(release_assets(r),assets,exact=False),'Existing stable release is incomplete; bump the version to repair safely')
            print(f'{tag} already published with both editions; no assets replaced')
            return
        require(r['target_commitish']==commit,'Existing draft belongs to a different commit; inspect it before publishing')
    else:
        gh('release','create',tag,'--repo',REPO,'--draft','--target',commit,
           '--title',f'SkySuite and xAnomaSuite {VERSION}',
           '--notes',f'One shared {VERSION} release. SkyraStyles uses !ssr; xAnomaLee uses !sr. Use Setup for first installation and Update for an existing installation.')
        r=next(r for r in releases() if r['tag_name']==tag and r['draft'])
    existing=release_assets(r)
    require(len(existing)==len(set(a['name'] for a in existing)),'Duplicate draft asset names')
    for a in existing:
        require(a['name'] in assets and a.get('state')=='uploaded' and
            a.get('digest')==assets[a['name']]['digest'] and a.get('size')==assets[a['name']]['size'],
            'Existing draft asset differs; inspect the draft before rerun')
    missing=[str(x['path']) for n,x in assets.items() if n not in {a['name'] for a in existing}]
    if missing:gh('release','upload',tag,*missing,'--repo',REPO)
    for i in range(12):
        if valid_assets(release_assets(r),assets):break
        time.sleep(5)
    else:raise RuntimeError('Draft did not contain both verified edition pairs; not published')
    gh('release','edit',tag,'--repo',REPO,'--draft=false','--latest')
    latest=json.loads(gh('api',f'repos/{REPO}/releases/latest'))
    require(latest['tag_name']==tag and not latest['draft'] and not latest['prerelease'],'Latest release mismatch')
    require(valid_assets(release_assets(latest),assets),'Published asset verification failed')
    print(f'Published both editions: https://github.com/{REPO}/releases/tag/{tag}')
if __name__=='__main__':
    assets=validate(ROOT/'dist')
    if sys.argv[1:]==['--publish']:publish(assets)
    elif sys.argv[1:]:raise SystemExit('Usage: release_pair.py [--publish]')
    else:print(f'Validated both editions for {VERSION}, four ZIPs + SHA256SUMS')
