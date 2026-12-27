import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {checkedLook,defaultLook} from '../web/palette.mjs';
import {sky} from '../web/sky.mjs';
import {searchSettings} from '../web/settings.mjs';
test('custom appearance allows only known values and rejects stale or malformed layouts',()=>{
 const edited=checkedLook({...defaultLook,mode:'oled',order:['device','chat','song','queue'],secret:'never stored'},0);
 assert.equal(edited.secret,undefined);assert.equal(edited.version,1);assert.equal(edited.mode,'oled');
 assert.throws(()=>checkedLook(defaultLook,1),/another window/);
 for(const patch of [{mode:'url'},{eco:1},{alerts:'unknown'},{art:2},{radius:33},{glow:-1},{accent:'url(x)'},{order:['chat','chat','queue','song']}]){
  assert.throws(()=>checkedLook({...defaultLook,...patch},0));
 }
});
test('artwork is deterministic and local, help and appearance are discoverable',()=>{
 assert.equal(sky('test'),sky('test'));assert.doesNotMatch(sky('test'),/https?:|<script/);
 assert.equal(searchSettings('theme editor')[0].id,'themeButton');
 assert.equal(searchSettings('help guide')[0].id,'guideButton');
 const guide=fs.readFileSync(new URL('../web/guide.mjs',import.meta.url),'utf8');
 for(const cmd of ['!ssr','!skyupdate force','!highlight start','!clip'])assert.ok(guide.includes(cmd));
});
test('search interprets hyphens and iPhone dashes as spaces in settings and help',()=>{
 for(const sep of [' ','-','–','—','‑',' − ']){
  assert.equal(searchSettings('raid'+sep+'timer')[0].id,'raidEnd');
  assert.equal(searchSettings('auto'+sep+'arm')[0].id,'armRaid');
  assert.equal(searchSettings('auto'+sep+'queue')[0].id,'moduleNote');
  assert.equal(searchSettings('mod'+sep+'dashboard')[0].id,'extras');
 }
 assert.deepEqual(searchSettings('—'),[]);
});
