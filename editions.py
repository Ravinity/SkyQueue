"""Assemble two brands without ever copying the editor into the shared tree."""
from pathlib import Path
from shutil import copyfile
ROOT=Path(__file__).resolve().parent
NAMES={'SkyraStyles':'SkyraStudio','xAnomaLee':'XAnomaLee Studio'}

def once(s,a,b):
    if s.count(a)!=1: raise RuntimeError('Missing or ambiguous integration anchor '+a)
    return s.replace(a,b)

def branded(s,rel,display):
    title=NAMES[display]
    for label in ['SkySuite','xAnomaSuite']:
        s=s.replace(label,title).replace(label.upper(),title.upper())
    if rel=='web/studio.css' and display=='xAnomaLee':
        s+="""
#tabs .identity b{font-size:15px;line-height:1.08;letter-spacing:-.55px}
.mobileName{font-size:14px;line-height:1.05;max-width:120px}
"""
    if rel=='web/suite.html':
        extra=' Open <a href="/editor.html">Twitch edits</a> for local drafts from your clips and public broadcasts.' if display=='SkyraStyles' else ''
        s=once(s,'<dl><dt>3.1.0','<dl><dt>3.2.0</dt><dd>Your desktop shortcut is now '+title+'. Existing streaming controls and saved settings carry over.'+extra+'</dd><dt>3.1.0')
    if rel=='web/welcome.html':
        s=once(s,'>Check for updates</button>','>Check for updates privately</button>').replace('Only public release information is requested','This check sends no Twitch chat messages. Only public release information is requested')
    if rel.endswith('.txt'):
        s=s.replace('SkyQueue - '+display,title).replace('Quit SkyQueue','Quit '+title).replace('quit SkyQueue','quit '+title).replace('Use the old SkyQueue shortcut.', 'Use the new '+title+' shortcut.').replace('the two SkyQueue shortcuts','the two '+title+' shortcuts').replace('SKYQUEUE 1.5',title.upper()+' 1.5').replace('SKYQUEUE 3.2.0',title.upper()+' 3.2.0')
    if rel.startswith('web/'): 
        for old in ['Quit SkyQueue','Install SkyQueue ','SkyQueue will reopen','SkyQueue has stopped','closing SkyQueue','Closing the browser leaves SkyQueue','Cannot reach SkyQueue','Register SkyQueue with','SkyQueue remembers','SkyQueue only needs']:
            s=s.replace(old,old.replace('SkyQueue',title))
    if rel in ('installer.ps1','updater.ps1'):
        link=title+'.lnk'
        old='SkyQueue - '+display+'.lnk'
        for part in ('Opening SkyQueue','Installing SkyQueue','reopening SkyQueue','Quit SkyQueue','SkyQueue is already up to date'):
            s=s.replace(part,part.replace('SkyQueue',title))
        s=s.replace(display+' song request desk',title+' streaming desk')
        if rel=='installer.ps1':
            s=once(s,old,link)
        else:
            # Retain the validated legacy target, data directory, runtime, backup and rollback.
            s=once(s,'$file=Join-Path $dir $name;',"""$newPath=Join-Path $dir '"""+link+"""';
$file=Join-Path $dir $name;
if([IO.File]::Exists($newPath)){$file=$newPath};""")
            s=once(s,'link=$l;path=$file;label=$folder','link=$l;path=$file;label=$folder;newPath=$newPath')
            s=once(s,'$l.Save();',"""$l.Description='"""+title+""" streaming desk';
$l.Save();
if($x.path -ne $x.newPath){[IO.File]::Move($x.path,$x.newPath);$x.renamed=$true};""")
            s=once(s,'[IO.File]::Copy($x.backupPath,$x.path,$true)',"""if($x.renamed){[IO.File]::Move($x.newPath,$x.path)};[IO.File]::Copy($x.backupPath,$x.path,$true)""")
    if display!='SkyraStyles':return s
    if rel=='start.mjs':
        s=once(s,"import {Twitch} from './twitch.mjs';","import {Twitch} from './twitch.mjs';\nimport {Editor} from './skyra/editor.mjs';")
        s=once(s,"const twitchScopes=()=> 'chat:read chat:edit'+",'''const editor=new Editor(bot,data,{background:installedWindows,open:file=>{
 if(installedWindows)execFile(path.join(process.env.SystemRoot,'explorer.exe'),[file],()=>{});
}});
const twitchScopes=()=> 'chat:read chat:edit'+editor.permission+''')
        s=once(s,"    if(!privateMode&&p==='/health')","    if(!privateMode&&p.startsWith('/draft/'))return editor.preview(req,res,p);\n    if(!privateMode&&p==='/health')")
        s=once(s,"function handle(a){","function handle(a){\n  if(a.type==='editor')return editor.handle(a);")
        s=once(s,"save();bot.stop();auto.stop();welcome.clear();","editor.close();save();bot.stop();auto.stop();welcome.clear();")
        s=once(s,"if(allowed&&!allowed()||fxBusy)","if(editor.busy)throw Error('Wait for the active edit or stop it first.');\n  if(allowed&&!allowed()||fxBusy)")
    if rel=='web/studio.mjs':
        s=once(s,'const symbols={',"""const symbols={
 editor:'M3 4h18v16H3zM3 9h18M8 4l-3 5m9-5-3 5m9-5-3 5M10 12v5l5-2.5z',""")
        s=once(s,"group('Manage');","const edits=!!$('editor');\nif(!dock)nav('editor','/editor.html','Twitch edits',edits);\ngroup('Manage');")
        s=once(s,"'Accounts',!desk&&!modules","'Accounts',!desk&&!modules&&!edits")
    if rel=='web/welcome.html':
        s=once(s,'<div class="steps">','<section class="spread"><div><b>Twitch edits</b><small>Turn past broadcasts and clips into private drafts.</small></div><a class="btn" href="/editor.html">Open editor →</a></section><div class="steps">')
    return s

def include_editor(app):
    folder=ROOT/'skyra'
    for name in ['director.mjs','feedback.mjs','learning.mjs','profiles/shorts.json','tracking.mjs','media.mjs','review.mjs','studio.mjs','speech.py','profiles/skyrastyles.json',
                 'council.mjs','COUNCIL.md','Shorts.html','Studio.html','highlights.mjs','editor.mjs','twitch-source.mjs','worker.mjs',
                 'web/editor.html','web/editor.mjs','web/editor.css']:
        target=(app if name.startswith('web/') else app/'skyra')/name
        target.parent.mkdir(exist_ok=True,parents=True)
        copyfile(folder/name,target)
    copyfile(ROOT/'docs'/'Twitch-Edits.md',app/'Extras'/'Twitch edits.txt')
