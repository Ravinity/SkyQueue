import tempfile,os,subprocess
from playwright.sync_api import sync_playwright
with sync_playwright() as play:
 browser=play.chromium.launch(channel='chrome',headless=True)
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
    suite.fill('#findSetting','raid timer')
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
    assert not errors,errors
    ctx.close()
   finally:
    p.terminate();p.wait(timeout=5)
 browser.close()
