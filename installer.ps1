$ErrorActionPreference='Stop';
try{
$base=Join-Path $env:LOCALAPPDATA 'SkyraStyles\SkyQueue';
$zip=Join-Path $env:SQ_ROOT 'Support\SkyQueue.zip';
if(-not [Environment]::Is64BitOperatingSystem){throw 'This installer needs 64-bit Windows.'};
if(-not [IO.File]::Exists($zip)){throw 'Choose Extract All on the original ZIP first. Keep the Support folder next to the installer.'};
Write-Host '  1 / 3    Checking SkyQueue files...';
if((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne 'a164c5c3883798b4492fd30eb9c8c8b782944d212e734eb73b93fefc5c3852a5'){throw 'Package check failed. Extract the original ZIP again.'};
[void][IO.Directory]::CreateDirectory($base);
$stage=Join-Path $base ([Guid]::NewGuid().ToString('N'));
[void][IO.Directory]::CreateDirectory($stage);
try{
$arch='x64';
$sha='48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e';
if($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64'){
$arch='arm64';
$sha='d195496fd982b3eb399836039a4e94a110c887aa500d33ac3e4c0a4f347de096';
};
$exe=Join-Path $base ('node-v24.24.0-'+$arch+'.exe');
if(-not [IO.File]::Exists($exe)){
Write-Host '  2 / 3    Downloading the Node.js runtime from nodejs.org. Please wait...';
$bin=Join-Path $stage 'node.exe';
[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;
$wc=New-Object Net.WebClient;
try{$wc.DownloadFile(('https://nodejs.org/dist/v24.24.0/win-'+$arch+'/node.exe'),$bin)}finally{$wc.Dispose()};
if((Get-FileHash -LiteralPath $bin -Algorithm SHA256).Hash -ne $sha){throw 'Runtime verification failed. Nothing was launched.'};
[IO.File]::Move($bin,$exe);
}else{Write-Host '  2 / 3    Checking existing runtime...'};
if((Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash -ne $sha){throw 'Runtime verification failed. See READ FIRST.txt.'};
$ids=@{twitch='';spotify=''};
$preset=Join-Path $env:SQ_ROOT 'SkyQueue-IDs.json';
if([IO.File]::Exists($preset)){
$j=([IO.File]::ReadAllText($preset)|ConvertFrom-Json);
if($j.twitch -notmatch '^[a-z0-9]{12,64}$' -or $j.spotify -notmatch '^[a-f0-9]{32}$'){throw 'Invalid optional IDs. Remove SkyQueue-IDs.json and try again.'};
$ids=@{twitch=[string]$j.twitch;spotify=[string]$j.spotify};
};
Write-Host '  3 / 3    Installing SkyQueue and creating shortcuts...';
$dest=Join-Path $base 'App-1.5-a164c5c388';
$app=Join-Path $stage 'App';
Add-Type -AssemblyName System.IO.Compression.FileSystem;
[IO.Compression.ZipFile]::ExtractToDirectory($zip,$app);
$entry=Join-Path $app 'start.mjs';
& $exe --check $entry;
if($LASTEXITCODE -ne 0){throw 'SkyQueue did not pass its startup check.'};
if(-not [IO.Directory]::Exists($dest)){
[IO.File]::WriteAllText((Join-Path $app 'installed.json'),($ids|ConvertTo-Json -Compress));
[IO.Directory]::Move($app,$dest);
};
if([IO.File]::Exists($preset)){[IO.File]::WriteAllText((Join-Path $dest 'installed.json'),($ids|ConvertTo-Json -Compress))};
$ws=New-Object -ComObject WScript.Shell;
$q=[string][char]34;
$arg=$q+(Join-Path $dest 'start.mjs')+$q;
$icon=(Join-Path $dest 'web\skyqueue.ico')+',0';
$count=0;
foreach($folder in @('DesktopDirectory','Programs')){
try{
$dir=[Environment]::GetFolderPath($folder);
if($dir){
$link=$ws.CreateShortcut((Join-Path $dir 'SkyQueue - SkyraStyles.lnk'));
$link.TargetPath=$exe;
$link.Arguments=$arg;
$link.WorkingDirectory=$dest;
$link.Description='SkyraStyles song request desk';
$link.IconLocation=$icon;
$link.WindowStyle=7;
$link.Save();
$count++;
}
}catch{Write-Warning $_.Exception.Message};
};
if($count -eq 0){throw 'Could not save either shortcut. Check your Desktop and Start menu permissions.'};
Write-Host '  Opening SkyQueue in your browser...';
Start-Process -FilePath $exe -ArgumentList $arg -WorkingDirectory $dest -WindowStyle Minimized;
}finally{if([IO.Directory]::Exists($stage)){[IO.Directory]::Delete($stage,$true)}};
}catch{Write-Host $_.Exception.Message -ForegroundColor Yellow;exit 1};
exit 0
