import tempfile,os,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as play:
 browser=play.chromium.launch(headless=True,**({'executable_path':os.environ['TEST_CHROME']} if os.environ.get('TEST_CHROME') else {'channel':'chrome'}))
 for channel,width in [('SkyraStyles',1280),('xAnomaLee',390)]:
  with tempfile.TemporaryDirectory() as temp:
   p=subprocess.Popen(['node','start.mjs'],cwd='build/'+channel+'/app',env={**os.environ,'SKY_TEST_DIR':temp},stdout=subprocess.PIPE)
   try:
    while b'SkyQueue dashboard' not in p.stdout.readline():
     assert p.poll() is None
    ctx=browser.new_context(viewport={'width':width,'height':844})
    tab=ctx.new_page()
    tab.set_default_timeout(10000)
    errors=[]
    ctx.on('page',lambda page:page.on('pageerror',lambda e:errors.append(str(e))))
    tab.on('pageerror',lambda e:errors.append(str(e)))
    tab.goto('http://127.0.0.1:17841/welcome.html')
    tab.wait_for_selector('html[data-studio=ready]')
    sky=channel=='SkyraStyles'
    assert tab.locator('.identity b').text_content()==('SkyraStudio' if sky else 'XAnomaLee Studio')
    assert bool(tab.locator('a[href="/editor.html"]').count())==sky
    assert tab.request.get('http://127.0.0.1:17841/editor.html').status==(200 if sky else 404)
    assert tab.evaluate('''async()=>{const r=await fetch('/api',{method:'POST',headers:{'X-Sky':'1'},body:JSON.stringify({type:'editor',op:'view'})});return r.ok}''')==sky
    tab.fill('#findSetting','triggerfire')
    with ctx.expect_page() as nexttab:
     tab.press('#findSetting','Enter')
    suite=nexttab.value
    suite.wait_for_selector('#triggerfyre[open]')
    suite.wait_for_selector('#boards:enabled')
    suite.locator('#triggerfyre summary').click()
    suite.fill('#findSetting','song review')
    suite.press('#findSetting','Enter')
    assert not suite.locator('#review').is_checked()
    assert suite.locator('#forgetOBS').is_disabled()
    suite.fill('#playlist','unfinished draft')
    suite.fill('#findSetting','raid—timer')
    suite.locator('#settingMatches a').first.click()
    assert suite.input_value('#playlist')=='unfinished draft'
    assert suite.locator('#raidEnd').is_checked()==False
    suite.locator('#raidEnd').click()
    suite.wait_for_selector('#armRaid:enabled')
    assert not suite.locator('#fx').is_checked()
    assert suite.input_value('#playlist')=='unfinished draft'
    suite.fill('#findSetting','moderator access')
    with ctx.expect_page() as deskpage:
     suite.press('#findSetting','Enter')
    desk=deskpage.value
    desk.wait_for_selector('#permissions:visible')
    desk.fill('#findSetting','replies')
    desk.press('#findSetting','ArrowDown')
    desk.keyboard.press('Enter')
    desk.wait_for_selector('#rules:visible')
    assert suite.input_value('#playlist')=='unfinished draft'
    suite.fill('#findSetting','nothing matches this query')
    assert 'No matching' in suite.inner_text('#settingMatches')
    suite.press('#findSetting','Escape')
    for page in [tab,suite,desk]:
     print(channel,page.url,page.evaluate('document.documentElement.scrollWidth'),width,flush=True)
    assert suite.evaluate('document.documentElement.scrollWidth')<=width+1
    desk.wait_for_selector('#themeButton:enabled')
    desk.click('#guideButton')
    desk.fill('#helpPanel input','update')
    cmd='!skyupdate' if channel=='SkyraStyles' else '!xanoupdate'
    assert cmd+' force' in desk.inner_text('.articles')
    desk.fill('#helpPanel input','auto–arm')
    assert 'auto-arm' in desk.inner_text('.articles')
    desk.keyboard.press('Escape')
    desk.goto('http://127.0.0.1:17841/')
    desk.click('#themeButton')
    desk.click('[data-mode-choice=light]')
    desk.click('[aria-label="Move Spotify requests up"]')
    desk.click('#look-eco')
    desk.click('#saveLook')
    desk.wait_for_selector('#appearance',state='hidden')
    desk.reload()
    desk.wait_for_selector('html[data-mode=light][data-eco=true]')
    assert desk.locator('[data-widget=queue]').evaluate('x=>x.style.order')=='0'
    desk.click('#themeButton')
    desk.click('[data-mode-choice=oled]')
    desk.keyboard.press('Escape')
    desk.wait_for_selector('html[data-mode=light]')
    desk.goto('http://127.0.0.1:17841/#obs')
    desk.wait_for_selector('#previewBox .title')
    desk.goto('http://127.0.0.1:17841/?dock')
    desk.wait_for_selector('.dock #toggle')
    assert not desk.is_visible('#tabs')
    assert desk.evaluate('document.documentElement.scrollWidth')<=width+1
    desk.goto(Path('dist/'+channel+'-Preview.html').resolve().as_uri())
    desk.wait_for_selector('#themeButton:enabled')
    assert desk.inner_text('#songName')=='Northern Lights'
    desk.fill('#findSetting','mod-permissions')
    desk.press('#findSetting','Enter')
    desk.wait_for_selector('#permissions:visible')
    desk.fill('#findSetting','theme—editor')
    assert 'Theme editor' in desk.inner_text('#settingMatches')
    desk.press('#findSetting','Escape')
    assert desk.evaluate('document.documentElement.scrollWidth')<=width+1
    desk.click('#guideButton')
    desk.fill('#helpPanel input','request or cancel')
    assert ('!ssr ' if channel=='SkyraStyles' else '!sr ') in desk.inner_text('.articles')
    desk.keyboard.press('Escape')
    assert not errors,errors
    ctx.close()
   finally:
    p.terminate();p.wait(timeout=5)

 # Capture only the offline demo, never a user's session or OAuth screens.
 for name in ['SkyraStyles','xAnomaLee']:
  page=browser.new_page(viewport={'width':1440,'height':950},reduced_motion='reduce')
  page.goto(Path('dist/'+name+'-Preview.html').resolve().as_uri())
  page.wait_for_selector('#themeButton:enabled')
  for view in ['Desk','Theme','Guide']:
   if view=='Theme':page.click('#themeButton')
   if view=='Guide':
    page.keyboard.press('Escape')
    page.click('#guideButton')
   page.screenshot(path='dist/'+name+'-'+view+'.png')
  page.close()
 host=subprocess.Popen(['node','--input-type=module','-e',"""
 import {dashboard} from './server.mjs';
 const bot={view:{},stop(){this.view={}},start(){this.view={status:'Verified',login:'sample_mod',channels:['skyrastyles','xanomalee']}},
  async send(cmd,channel){return {message:'Sample · '+cmd+' in '+channel}}};
 const s=dashboard({origin:'http://127.0.0.1:17844',peer:{ip:'127.0.0.1',id:'simulated'},identify:async()=>'simulated',bot});
 s.listen(17844,'127.0.0.1',()=>console.log('ready'));
 """],cwd='build/phone',stdout=subprocess.PIPE)
 try:
  assert b'ready' in host.stdout.readline()
  for w in (390,320,430):
   page=browser.new_page(viewport={'width':w,'height':844},is_mobile=True,has_touch=True)
   errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('dialog',lambda d:d.accept())
   page.set_default_timeout(4000)
   page.goto('http://127.0.0.1:17844/#xanomalee')
   page.wait_for_function('document.querySelector("#status").textContent==="Sign in"')
   assert page.inner_text('#name')=='xAnomaLee'
   page.fill('#client','d'*32)
   page.tap('button.main')
   page.wait_for_selector('#controls:visible')
   for target in ('xanomalee','skyrastyles'):
    page.tap('nav button[data-channel='+target+']')
    assert page.evaluate('document.documentElement.scrollWidth')==w
    for b in page.locator('[data-send]').all():
     cmd=b.get_attribute('data-send')
     b.tap()
     page.wait_for_function('s=>document.querySelector("#message").textContent===s',arg='Sample · '+cmd+' in '+target)
   page.reload()
   page.wait_for_selector('#controls:visible')
   page.tap('#logout')
   page.wait_for_selector('#login:visible')
   assert not errors,errors
   print(w,'passed',flush=True)
   page.close()
 finally:
  host.terminate();host.wait(timeout=5)
 browser.close()
