// Exercise the real Windows user encryption and process inheritance using dummy data.
import {handoff,consume} from '../core/resume.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {join} from 'node:path';
assert.equal(process.platform,'win32');
const owner='demo',client='a'.repeat(30),version='2.1.0';
if(process.argv[2]==='child'){
 const p=consume(process.env,owner,client,version);
 assert.equal(p?.refresh,'synthetic-refresh');
 assert.ok(!process.env.SKY_RESUME);
 console.log('Windows handoff verified.');
}else{
 const bot={owner,client,view:{login:owner,status:'Connected'},uid:'17',auth:{refresh_token:'synthetic-refresh'}};
 const sealed=handoff(bot,{},version);
 assert.ok(sealed&&!sealed.includes('synthetic-refresh'));
 const env={...process.env,SKY_RESUME:sealed,SQ_FILE:fileURLToPath(import.meta.url)};
 const shell=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const result=execFileSync(shell,['-NoProfile','-NonInteractive','-Command',
  "$p=Start-Process -FilePath 'node.exe' -ArgumentList (([string][char]34)+$env:SQ_FILE+([string][char]34)+' child') -NoNewWindow -Wait -PassThru;exit $p.ExitCode"],{env,encoding:'utf8'});
 assert.match(result,/Windows handoff verified/);console.log(result);
}
