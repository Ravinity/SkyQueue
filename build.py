#!/usr/bin/env python3
"""One baseline, two editions. Run from any directory. Builds both, then tests both."""
import base64, hashlib, io, json, math, re, shutil, subprocess, sys, zipfile
from pathlib import Path
from PIL import Image, ImageDraw
from editions import branded, include_editor, NAMES
ROOT=Path(__file__).resolve().parent
CONFIG=json.loads((ROOT/'brands.json').read_text())
VERSION=CONFIG['version']
OUT=ROOT/'dist'
BUILD=ROOT/'build'
BASE=ROOT/'core'
BASEHASH='54127892c130860f7692716cb6d811fa933c0d08b2781f1d2352829eeb866ff0'
def archive(folder,out):
    out.parent.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for f in sorted(folder.rglob('*')):
            if f.is_file():
                # Fixed metadata makes rebuilt release bytes repeatable across machines.
                info=zipfile.ZipInfo(f.relative_to(folder).as_posix(),(2020,1,1,0,0,0))
                info.create_system=3
                info.external_attr=0o100644<<16
                info.compress_type=zipfile.ZIP_DEFLATED
                z.writestr(info,f.read_bytes(),compresslevel=9)
    with zipfile.ZipFile(out) as z:assert z.testzip() is None
def star_icon():
    im=Image.new('RGBA',(256,256),(0,0,0,0));d=ImageDraw.Draw(im)
    d.rounded_rectangle((5,5,251,251),radius=65,fill='#17112e',outline='#a98cfa',width=5)
    d.ellipse((33,33,223,223),fill='#30224f',outline='#695398',width=4)
    # tilted orbit line and a luminous, four-point star
    d.arc((22,80,234,176),15,183,fill='#ad95f7',width=7)
    d.arc((22,80,234,176),195,355,fill='#8064cc',width=4)
    points=[(128,42),(145,104),(213,128),(145,148),(128,214),(111,148),(43,128),(111,104)]
    d.polygon(points,fill='#ffdb93',outline='#fff2c9')
    d.ellipse((119,119,137,137),fill='#fff7df')
    for x,y,r in [(191,50,5),(65,67,4),(204,202,4),(48,188,3)]:
        d.ellipse((x-r,y-r,x+r,y+r),fill='#e9ddff')
    buf=io.BytesIO();im.save(buf,format='PNG')
    ico=io.BytesIO();im.save(ico,format='ICO',sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
    return buf.getvalue(),ico.getvalue()
PNG,ICO=star_icon()
STAR='<svg class="sky" viewBox="0 0 94 62" fill="none" aria-hidden="true"><ellipse cx="47" cy="31" rx="39" ry="16" stroke="#b9a1ff" stroke-width="2" transform="rotate(-18 47 31)"/><path d="M47 2 54 23 76 31 54 39 47 60 40 39 18 31 40 23Z" fill="#ffdb93" stroke="#fff4d6" stroke-width="1.5"/></svg>'
SKYMARK=r'<svg class="sky" viewBox="0 0 94 62"[^>]*><path d="M91 5[^>]*\s*/></svg>'
GOLD={
 'ffb5d6':'ffdb93','ffb7dc':'ffdb93','ffbcaa':'f6b872','edb9e5':'dcc8ff','fcb6d7':'ffdb93','ffbfdf':'ffe5a7',
 'ffe1f3':'f6edff','ffcae3':'ffdb93','ffcee3':'ffe3a5','ffb9cf':'ffdb93','ffd5ea':'fff0cf','f7c9e4':'e6d5ff',
 'ffe4f3':'ffe9ba','fcc5db':'ffdb93','ffbcbf':'ffbcbf','ed9676':'aa7af2','aa386d':'5745a1','751f71':'372065','421f70':'302159',
 'a6427869':'6350a969','482253':'35255c','41215e':'3e2a70','ac3979':'7957c5','f3a07e':'ffca7e','e08279':'aa83f2','942766':'51338c',
 'eda8dc55':'b8a0f755','ed9ab48a':'c8aaff8a','865e9a':'8f76bf','3d2540':'3e315d','4c2341':'38265e',
 'ffb5d680':'ffdb9380'
}
COSMIC="""
:root{--mint:#ffdb93;--lilac:#baa6ff;--text:#f7f3ff;--dim:#c4bddc;--line:#42375e;--card:#201a35;--ink:#100d1e}
.mast{background:radial-gradient(ellipse at 24% 140%,#8e6ae4 0%,#483278 40%,transparent 72%),linear-gradient(110deg,#211631,#181c42)}
.mast:before{background-image:radial-gradient(circle at 12% 22%,#ffebbb 0 1px,transparent 2px),radial-gradient(circle at 67% 30%,#fff3d2 0 1px,transparent 2px),radial-gradient(circle at 88% 75%,#d8cbff 0 1px,transparent 2px),radial-gradient(circle at 43% 78%,#a995ff 0 1px,transparent 2px);background-size:109px 91px,173px 131px,137px 109px,211px 151px;opacity:.65}
#spotHero,.hero{background:radial-gradient(ellipse at 12% 120%,#6446a0 0%,transparent 70%),linear-gradient(112deg,#332451,#1c193b 85%);border-color:#66528e}
button.primary,.btn.primary{background:linear-gradient(105deg,#ffe3a6,#f3bf76);color:#30213b}
.vinyl>div{background:linear-gradient(145deg,#ffdb93,#a68bf4 80%)}
#elapsedFill{background:linear-gradient(90deg,#a990f5,#ffdb93)}
"""
def version(s,rel):
    if rel.endswith('updates.test.mjs'):
        next_version='.'.join(VERSION.split('.')[:-1]+[str(int(VERSION.split('.')[-1])+1)])
        s=s.replace('1.10',next_version).replace("['v1.9'",f"['v{VERSION}',"+(f"'v{VERSION}.0'," if VERSION.count('.')==1 else '')+"'v1.9'")
        return s
    return re.sub(r'(?<![\d.])1\.9(?!\d|\.\d)',VERSION,s)
def brand(s,rel,display,p):
    s=version(s,rel)
    # The original 2.0 module release note remains historical, but the header/link use the current release.
    if rel=='web/suite.html':s=s.replace(' / &nbsp; 2.0</small>',' / &nbsp; '+VERSION+'</small>')
    if rel=='web/welcome.html':s=s.replace('What’s new in 2.0','What’s new in '+VERSION)
    if display=='SkyraStyles':return branded(s,rel,display)
    s=s.replace('!skyupdate','!xanoupdate')
    s=s.replace('SkyraStyles',display).replace('SKYRASTYLES',display.upper()).replace('skyrastyles',p['login']).replace('SkyQueueStyles','SkyQueueAnoma')
    if rel.endswith('core.test.mjs'):s=s.replace('!sr Not a command','!OTHER Not a command').replace("'!sr off','!ssr off'","'!OTHER off','!ssr off'")
    if rel.endswith('auto.test.mjs'):s=s.replace('!sr test','!OTHER test')
    s=s.replace('!ssr',p['prefix']).replace('!SSR',p['prefix'].upper()).replace('!OTHER','!ssr')
    s=s.replace('There is no !sr alias by default.','There is no !ssr alias by default.')
    if not p['delegateEnabled']:s=s.replace('rights:{...other,open:true,close:true}}]','rights:{...other,open:false,close:false}}]')
    s=s.replace('const allowUnbadgedDelegate=true;', 'const allowUnbadgedDelegate=false;').replace('const migrateModDefaults=false;','const migrateModDefaults=true;')
    s=s.replace('xAnomaLee and Ravinity_ retain the two switches from 1.7 by default.','Ravinity_ has a named moderator column. Existing edited permissions carry over.')
    s=s.replace('SkySuite','xAnomaSuite').replace('SKYSUITE','XANOMASUITE').replace('SkyClips','xAnomaClips')
    s=s.replace('The two v1.7 queue controls for Ravinity_ are the sole badge exception.','Twitch moderator status is required for delegated commands.')
    s=s.replace('Ravinity_ can also use the two request switches without a mod badge when enabled here.','Ravinity_ has a named moderator column. All moderators need a Twitch mod badge.')
    s=s.replace('By default !sr on and off are for xAnomaLee and Ravinity_ only.','By default !sr on and off are for xAnomaLee and Twitch moderator Ravinity_ only.')
    s=s.replace('switches alone work for Ravinity_ even without moderator status. For other','switches require moderator status for Ravinity_. For all other')
    if rel.endswith('.test.mjs'):
        s=s.replace("rav=actor('viewer','ravinity_')","rav=actor('mod','ravinity_')").replace("rav=chatter('ravinity_','viewer')","rav=chatter('ravinity_','mod')").replace("send('Ravinity_','!SR   OFF','mod=0')","send('Ravinity_','!SR   OFF','mod=1')")
    if rel.endswith('songcommands.test.mjs'):
        s=s.replace("assert.match(help(rav),/!sr on .* !sr off/);","assert.doesNotMatch(help(rav),/!sr on|!sr off/);assert.match(help(actor('ravinity_','mod')),/!sr on .* !sr off/);")
    if rel.endswith('core.test.mjs'):
        s+="\ntest('Ravinity_ needs Twitch moderator status on xAnomaLee',()=>{const s=fresh();assert.equal(command(s,actor('viewer','ravinity_'),'!sr off'),'Control unavailable.');assert.equal(command(s,rav,'!sr off'),'Requests closed.');});\n"
    if rel.endswith('server.test.mjs'):
        s=s.replace("assert.equal((await sim('viewer','!sr off','Ravinity_')).message,'Requests closed.');","assert.equal((await sim('viewer','!sr off','Ravinity_')).message,'Control unavailable.');\n  assert.equal((await sim('host','!sr off','xAnomaLee')).message,'Requests closed.');")
    if rel.endswith('preview.test.mjs'):
        s=s.replace("elements.name.value='Ravinity_';elements.role.value='viewer';","elements.name.value='xAnomaLee';elements.role.value='host';")
    if rel.endswith(('.css','.html','.mjs')):
        s=re.sub(r'#([a-fA-F0-9]{8}|[a-fA-F0-9]{6})\b',lambda m:'#'+GOLD.get(m[1].lower(),m[1]),s)
    if rel.endswith('.html'):
        s=re.sub(SKYMARK,STAR,s)
        s=re.sub(r'data:image/png;base64,[A-Za-z0-9+/=]+','data:image/png;base64,'+base64.b64encode(PNG).decode(),s)
        if 'Preview.html' in rel:s=s.replace('</style>',COSMIC+'</style>',1)
    if rel.endswith('style.css'):s+='\n'+COSMIC
    return branded(s,rel,display)
def write(p,s):p.write_text(s,encoding='utf-8')
def convert_tree(src,dest,display,profile):
    for f in sorted(src.rglob('*')):
        if not f.is_file():continue
        rel=f.relative_to(src).as_posix()
        if f.suffix in ['.zip','.pdf'] or f.name.lower().startswith('obs-password.dpapi'):continue
        newrel=rel.replace('SkyraStyles',display);p=dest/newrel;p.parent.mkdir(parents=True,exist_ok=True)
        if f.suffix in ['.html','.mjs','.css','.txt','.cmd','.ps1']:
            write(p,brand(f.read_text(encoding='utf-8'),rel,display,profile))
        elif f.suffix=='.ico' and display!='SkyraStyles':p.write_bytes(ICO)
        else:shutil.copyfile(f,p)
def standalone(app,display):
    """A network-free preview assembled from the same controls as the installed desk."""
    web=app/'web'
    def read(name):return (web/name).read_text(encoding='utf8')
    def inline(name):
        return re.sub(r'^import .*?;$','',read(name+'.mjs'),flags=re.M).replace('export ','')
    # Reuse the isolated fixture from the original preview.
    target=app/f'{display}-Preview.html'
    legacy=target.read_text(encoding='utf8')
    fixture=legacy[legacy.index('const demo=engine.fresh()'):legacy.index("document.addEventListener('click',e=>{",legacy.index('const demo=engine.fresh()'))]
    fixture+="""demo.cfg.suite={review:false,music:true};
document.addEventListener('click',e=>{
 const a=e.target.closest('a');
 if(!a||a.closest('#settingMatches')&&a.getAttribute('href').startsWith('/#find-'))return;
 e.preventDefault();
 if(a.getAttribute('href')?.startsWith('/#')){document.querySelector('nav [data-tab="'+a.getAttribute('href').slice(2)+'"]')?.click();return}
 notify('Offline demo. Open the installed app for connected tools.');
});
document.getElementById('client').disabled=true;
document.getElementById('login').querySelector('button').disabled=true;
"""
    engine=(app/'engine.mjs').read_text().split('\n',1)[1].replace('export ','')
    script="""(async()=>{
 const engine=(()=>{let seq=0;const randomUUID=()=>String(++seq);const Buffer={byteLength:s=>new TextEncoder().encode(s).length};
"""+engine+""";return {fresh,action,command}})();
"""
    desk=inline('desk')
    script+=desk[:desk.index('async function api(')]+fixture+desk[desk.index('async function send('):]
    ui=inline('studio')
    ui=ui[:ui.index('async function api(')]+"""
 let look=structuredClone(defaultLook);
 async function api(type,values){
  if(type==='appearance'){look=checkedLook(values,look.version);return look}
  return {look,chat:true,spotify:true,open:true,raid:false,alias:demo.cfg.alias,since:false};
 }
 async function readOverlay(){return {current:null,ready:[],color:look.accent,alias:demo.cfg.alias,open:demo.cfg.open}}
"""+ui[ui.index('function signal('):]
    ui=ui.replace("signal('broadcast',live?", "signal('broadcast',true?'DEMO':live?")
    script+="\nif(typeof window!=='undefined')await (async()=>{\n"+'\n'.join([inline('terms'),inline('settings'),inline('palette'),inline('sky'),inline('guide'),inline('overlay').split('async function readOverlay')[0],ui])+"\n})();\n})();"
    html=read('index.html').split('<script type="module"')[0].replace('<link rel="icon" href="/skyqueue.ico">','')
    css='\n'.join(read(name+'.css') for name in ('style','overlay','studio'))
    html=html.replace('<link rel="stylesheet" href="/style.css">','<style>'+css+'</style>').replace('src="/skyqueue.ico"','alt=""')
    html=html.replace('<body>','<body><div style="text-align:center;padding:5px;background:#2c2141;color:white;font-size:12px">Offline preview · Sample requests · No live connections</div>')
    write(target,html+'<script>'+script+'</script></body></html>')
def phone_bundle():
    # Both editions use the same phone server. Only package the known source files.
    folder=BUILD/'phone'
    folder.mkdir()
    for name in ('index.html','phone.css','ui.mjs','start.mjs','server.mjs','READ ME.txt'):
        shutil.copyfile(ROOT/'phone'/name,folder/name)
    for name in ('engine.mjs','moderator.mjs','twitch.mjs','web/sky.mjs','web/palette.mjs'):
        shutil.copyfile(BASE/name,folder/Path(name).name)
    subprocess.run(['node','--test','scripts/phone.test.mjs'],cwd=ROOT,check=True)
    archive(folder,BUILD/'Phone-Moderator.zip')
def package(display,p):
    dest=BUILD/display;app=dest/'app';bundle=dest/'bundle';support=bundle/'Support';support.mkdir(parents=True)
    convert_tree(BASE,app,display,p)
    if display=='SkyraStyles':include_editor(app)
    standalone(app,display)
    mod=dest/'mod'/f'{display}-Mod';convert_tree(ROOT/'mod'/'template',mod,display,p)
    # Always derive moderator engine from this release's app engine.
    for name in ['engine.mjs','moderator.mjs']:shutil.copyfile(app/name,mod/name)
    archive(dest/'mod',support/f'{display}-Mod.zip')
    shutil.copyfile(support/f'{display}-Mod.zip',app/'Extras'/f'{display}-Mod.zip')
    for folder in (support,app/'Extras'):
        shutil.copyfile(BUILD/'Phone-Moderator.zip',folder/'Phone-Moderator.zip')
    shutil.copyfile(app/f'{display}-Preview.html',support/f'{display}-Preview.html')
    shutil.copyfile(app/'web'/'skyqueue.ico',support/'SkyQueue.ico')
    # Text instructions are regenerated for the edition; avoid stale PDF branding.
    guide=app/'Extras'/'READ FIRST.txt'
    updated=guide.read_text().replace('UPDATE FROM 1.6 THROUGH 1.8','UPDATE FROM 1.6 THROUGH 1.9').replace('MANUAL UPDATE FROM 1.3 THROUGH 1.8','MANUAL UPDATE FROM 1.3 THROUGH 1.9')
    updated=updated.replace('When a new stable update is available,','Both branded update ZIPs must be present in the same stable release.\nWhen a new stable update is available,')
    if display!='SkyraStyles':updated=f'{display} / SkyQueue {VERSION}\n\nFIRST INSTALL\nUse the separate Setup ZIP on a new Windows PC. The Update ZIP requires an existing {display} edition.\nDefault request command: {p["prefix"]}.\n\n'+updated
    updated=NAMES[display]+' '+VERSION+' / Update SkyQueue.cmd keeps the existing data folder.\n'+('Open Twitch edits in Accounts to configure private drafts. Read Twitch edits.txt first.\n' if display=='SkyraStyles' else '')+updated
    if display=='SkyraStyles':shutil.copyfile(app/'Extras'/'Twitch edits.txt',bundle/'Twitch edits.txt')
    write(guide,updated);shutil.copyfile(guide,bundle/'READ FIRST.txt')
    shutil.copyfile(app/'Extras'/'Controls and reference.txt',bundle/'Controls and reference.txt')
    setup_guide=brand((ROOT/'setup-readme.txt').read_text(),'setup-readme.txt',display,p)
    setup_guide=setup_guide.replace('UPGRADING FROM 1.3 OR 1.4','UPGRADING AN EXISTING INSTALL').replace('1.5',VERSION).replace('The PDF\n   walks through setup and chat commands.','The included text guides\n   walk through setup and chat commands.').replace('See guide page 4.','See Controls and reference.txt.').replace('See the PDF and Accounts','See the text guides and Accounts').replace(' (S with lavender headphones)','')
    setup_guide=NAMES[display]+' '+VERSION+' / Run Install SkyQueue.cmd. Open '+NAMES[display]+' from your desktop.\n'+('See Twitch edits.txt for optional private editing.\n' if display=='SkyraStyles' else '')+setup_guide
    write(app/'Extras'/'SETUP.txt',setup_guide)
    ref=app/'Extras'/'Controls and reference.txt'
    write(ref,ref.read_text().replace('See page 2 of the setup guide.','See SETUP.txt.'))
    # Ship a readable offline copy of the same guide as the repository.
    guide_text=(ROOT/'docs'/'TriggerFyre.md').read_text(encoding='utf-8')
    guide_text=re.sub(r'^#+ ', '',guide_text,flags=re.M).replace('**','')
    guide_text=re.sub(r'\[([^\]]+)\]\((https://[^)]+)\)',r'\1 (\2)',guide_text)
    for folder in (bundle,app/'Extras'):
        write(folder/'TriggerFyre.txt',guide_text)
    archive(app,support/'SkyQueue.zip')
    newhash=hashlib.sha256((support/'SkyQueue.zip').read_bytes()).hexdigest()
    ps=brand((ROOT/'updater.ps1').read_text(), 'updater.ps1',display,p).replace(BASEHASH,newhash).replace(BASEHASH[:10],newhash[:10])
    ps=ps.replace(r'^App-1\.[3456789]-[0-9a-f]{10}$',r'^App-[1-9]\d{0,3}\.\d{1,4}(?:\.\d{1,4})?-[0-9a-f]{10}$')
    write(support/'Updater source.txt',ps)
    cmd='@echo off\nsetlocal DisableDelayedExpansion\ntitle '+display+' - Update SkyQueue\nset "SQ_ROOT=%~dp0"\n"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoLogo -NoProfile -Command "'+' '.join(ps.splitlines())+'"\nif errorlevel 1 (\n echo Update could not finish. Check READ FIRST.txt.\n pause\n exit /b 1\n)\nexit /b 0\n'
    (bundle/'Update SkyQueue.cmd').write_bytes(cmd.replace('\n','\r\n').encode())
    asset=OUT/f'{display}-SkyQueue-Update-v{VERSION}.zip';archive(bundle,asset)
    shutil.copyfile(app/f'{display}-Preview.html',OUT/f'{display}-Preview.html')
    # Verified first-install bundle, with private per-edition Data and shortcuts.
    setup=dest/'setup';shutil.copytree(bundle,setup)
    (setup/'Update SkyQueue.cmd').unlink();(setup/'Support'/'Updater source.txt').unlink()
    install=brand((ROOT/'installer.ps1').read_text(),'installer.ps1',display,p)
    old_install_hash='a164c5c3883798b4492fd30eb9c8c8b782944d212e734eb73b93fefc5c3852a5'
    install=install.replace(old_install_hash,newhash).replace(old_install_hash[:10],newhash[:10]).replace('App-1.5-','App-'+VERSION+'-')
    # Refuse to launch over any running edition rather than sending a user to the wrong channel.
    install=install.replace("Write-Host '  1 / 3    Checking SkyQueue files...';","$ports=[Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners();\nif(($ports.Port -contains 17841) -or ($ports.Port -contains 17842)){throw 'Quit any running SkyQueue before installing.'};\nWrite-Host '  1 / 3    Checking SkyQueue files...';")
    write(setup/'Support'/'Installer source.txt',install)
    write(setup/'Support'/'Optional preset.html',brand((ROOT/'optional-preset.html').read_text(),'optional-preset.html',display,p))
    install_cmd=cmd.replace(' - Update SkyQueue',' - Install SkyQueue').replace(' '.join(ps.splitlines()),' '.join(install.splitlines())).replace('Update could not finish','Installation could not finish')
    (setup/'Install SkyQueue.cmd').write_bytes(install_cmd.replace('\n','\r\n').encode())
    write(setup/'READ FIRST.txt',setup_guide+'\n\nCURRENT FEATURES / MOD PERMISSIONS\n'+updated)
    archive(setup,OUT/f'{display}-SkyQueue-Setup-v{VERSION}.zip')
    return app
def main():
    for d in [BUILD,OUT]:
        if d.exists():shutil.rmtree(d)
        d.mkdir()
    subprocess.run(['node','--test','--test-concurrency=1',*sorted(str(f) for f in (ROOT/'skyra/test').glob('*.test.mjs'))],cwd=ROOT,check=True)
    phone_bundle()
    apps=[package(name,p) for name,p in CONFIG['editions'].items()]
    for app in apps:
        print('Testing',app.parent.name,flush=True)
        result=subprocess.run(['node','--test'],cwd=app,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
        (OUT/(app.parent.name+'-test.log')).write_text(result.stdout)
        print('\n'.join(result.stdout.splitlines()[-8:]),flush=True)
        if result.returncode:raise SystemExit(result.returncode)
    print('Both editions packaged and tested.',flush=True)
if __name__=='__main__':main()
