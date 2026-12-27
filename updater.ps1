$ErrorActionPreference='Stop';
try{
$base=Join-Path $env:LOCALAPPDATA 'SkyraStyles\SkyQueue';
$zip=Join-Path $env:SQ_ROOT 'Support\SkyQueue.zip';
if(-not [IO.File]::Exists($zip)){throw 'Extract All first. Keep Support next to Update SkyQueue.cmd.'};
if((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne '54127892c130860f7692716cb6d811fa933c0d08b2781f1d2352829eeb866ff0'){throw 'Update package check failed. Extract the ZIP again.'};
if(-not [IO.Directory]::Exists($base)){throw 'This update needs an existing Windows installation of SkyQueue.'};
if($env:SKY_WAIT -eq '1'){Start-Sleep -Seconds 2;Remove-Item Env:SKY_WAIT};
$ports=[Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners();
if(($ports.Port -contains 17841) -or ($ports.Port -contains 17842)){throw 'SkyQueue ports are busy. Choose Accounts > Quit SkyQueue, wait a few seconds, then run Update again.'};
Write-Host '  1 / 3   Checking the installed app and runtime...';
$ws=New-Object -ComObject WScript.Shell;
$links=@();
$name='SkyQueue - SkyraStyles.lnk';
foreach($folder in @('DesktopDirectory','Programs')){
$dir=[Environment]::GetFolderPath($folder);
if(-not $dir){continue};
$file=Join-Path $dir $name;
if(-not [IO.File]::Exists($file)){continue};
$l=$ws.CreateShortcut($file);
$wd=$l.WorkingDirectory;
if((-not $wd) -or ([IO.Path]::GetDirectoryName($wd) -ne $base) -or ([IO.Path]::GetFileName($wd) -notmatch '^App-1\.[3456789]-[0-9a-f]{10}$')){throw 'Unexpected shortcut. Check the installed version. No shortcuts changed.'};
if($links.Count -and ($old -ne $wd -or $exe -ne $l.TargetPath)){throw 'Your shortcuts point to different versions. No shortcuts changed.'};
$old=$wd;
$exe=$l.TargetPath;
$links+=@{link=$l;path=$file;label=$folder};
};
if(-not $links.Count){throw 'No installed SkyQueue shortcut found. Use the same Windows account as before.'};
if($exe -eq (Join-Path $base 'node-v24.24.0-x64.exe')){$sha='48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e'}elseif($exe -eq (Join-Path $base 'node-v24.24.0-arm64.exe')){$sha='d195496fd982b3eb399836039a4e94a110c887aa500d33ac3e4c0a4f347de096'}else{throw 'Unsupported runtime. No changes made.'};
if((Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash -ne $sha){throw 'Installed runtime check failed. No changes made.'};
if(-not [IO.File]::Exists((Join-Path $old 'start.mjs'))){throw 'The existing application is missing.'};
$dest=Join-Path $base 'App-1.9-54127892c1';
if($old -eq $dest){Write-Host '  SkyQueue is already up to date.';exit 0};
if([IO.Directory]::Exists($dest)){throw 'This version already exists. Check your SkyQueue shortcut and Backups folder.'};
$stamp=(Get-Date -Format 'yyyyMMdd-HHmmss');
$backup=Join-Path $base ('Backups\Before-1.9-'+$stamp);
[void][IO.Directory]::CreateDirectory($backup);
Write-Host '  2 / 3   Saving a backup and verifying the update...';
$session=Join-Path $base 'Data\session.json';
if([IO.File]::Exists($session)){

[IO.File]::Copy($session,(Join-Path $backup 'session.json'));
};
foreach($x in $links){
$x['backupPath']=Join-Path $backup ($x.label+' - Previous SkyQueue.lnk');
[IO.File]::Copy($x.path,$x.backupPath);
};
$stage=Join-Path $base ([Guid]::NewGuid().ToString('N'));
try{
Add-Type -AssemblyName System.IO.Compression.FileSystem;
[IO.Compression.ZipFile]::ExtractToDirectory($zip,$stage);
[IO.File]::Copy((Join-Path $old 'installed.json'),(Join-Path $stage 'installed.json'));
& $exe --check (Join-Path $stage 'start.mjs');
if($LASTEXITCODE -ne 0){throw 'Code check failed. Previous version unchanged.'};
[IO.Directory]::Move($stage,$dest);
}finally{if([IO.Directory]::Exists($stage)){[IO.Directory]::Delete($stage,$true)}};
$q=[string][char]34;
$arg=$q+(Join-Path $dest 'start.mjs')+$q;
Write-Host '  3 / 3   Updating your shortcuts and reopening SkyQueue...';
try{
foreach($x in $links){
$l=$x.link;
$l.WorkingDirectory=$dest;
$l.Arguments=$arg;
$l.IconLocation=(Join-Path $dest 'web\skyqueue.ico')+',0';
$l.Save();
};
Start-Process -FilePath $exe -ArgumentList $arg -WorkingDirectory $dest -WindowStyle Minimized;
}catch{
foreach($x in $links){[IO.File]::Copy($x.backupPath,$x.path,$true)};
throw 'Could not launch the update. Previous shortcuts restored. Check the Backups folder.';
};
Write-Host '  Updated to 1.9. Check connection status in Accounts.';
}catch{Write-Host $_.Exception.Message -ForegroundColor Yellow;exit 1};
exit 0
