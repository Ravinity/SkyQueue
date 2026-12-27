// Exercise the real Windows user encryption and process inheritance using dummy data.
import {ObsVault} from '../core/obsauto.mjs';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {handoff,consume} from '../core/resume.mjs';
import {completionNotice} from '../core/remote.mjs';
import {version} from '../core/updates.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {join} from 'node:path';
assert.equal(process.platform,'win32');
const owner='demo',client='a'.repeat(30);
if(process.argv[2]==='child'){
 const p=consume(process.env,owner,client,version);
 assert.equal(p?.refresh,'synthetic-refresh');
 assert.ok(!process.env.SKY_RESUME);
 const sent=[];
 const chat={owner,uid:p.uid,view:{login:owner,status:'Connected'},say:text=>sent.push(text)};
 assert.equal(process.env.SKY_UPDATE_NOTICE,version+':'+owner+':17');
 const finish=completionNotice(process.env,chat,p);
 assert.ok(!process.env.SKY_UPDATE_NOTICE);
 finish();finish();
 assert.equal(sent.length,1);assert.ok(sent[0].includes('v'+version));
 console.log('Windows handoff verified.');
}else{
 const dir=fs.mkdtempSync(join(tmpdir(),'obs-test-'));
 try{
  const v=new ObsVault(dir,owner);
  v.save('17',4455,'synthetic-obs');
  assert.ok(!fs.readFileSync(v.path,'utf8').includes('synthetic-obs'));
  const restored=new ObsVault(dir,owner);
  assert.equal(restored.load('17',4455),'synthetic-obs');
  assert.equal(restored.load('18',4455),'');
  assert.equal(restored.load('17',4456),'');
  assert.equal(new ObsVault(dir,'other').load('17',4455),'');
  restored.forget();assert.equal(v.exists,false);
  console.log('Windows OBS password storage verified.');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 const bot={owner,client,view:{login:owner,status:'Connected'},uid:'17',auth:{refresh_token:'synthetic-refresh'}};
 const sealed=handoff(bot,{},version);
 assert.ok(sealed&&!sealed.includes('synthetic-refresh'));
 const env={...process.env,SKY_RESUME:sealed,SKY_UPDATE_NOTICE:version+':'+owner+':17',SQ_FILE:fileURLToPath(import.meta.url)};
 const shell=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const result=execFileSync(shell,['-NoProfile','-NonInteractive','-Command',
  "$p=Start-Process -FilePath 'node.exe' -ArgumentList (([string][char]34)+$env:SQ_FILE+([string][char]34)+' child') -NoNewWindow -Wait -PassThru;exit $p.ExitCode"],{env,encoding:'utf8'});
 assert.match(result,/Windows handoff verified/);console.log(result);
}
