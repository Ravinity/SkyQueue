@echo off
setlocal
title Moderator - keep open while using the desk
cd /d "%~dp0"
set "PATH=%ProgramFiles%\nodejs;%PATH%"
node.exe -e "process.exit(Number(process.versions.node.split('.')[0])>=22 ? 0 : 1)" >nul 2>&1
if not errorlevel 1 goto launch
echo SkyQueue needs Node.js 22 or newer. No npm packages are needed.
choice /C YN /M "Install the free Node.js LTS from Microsoft WinGet now"
if errorlevel 2 goto manual
winget install --id OpenJS.NodeJS.LTS -e --source winget
if errorlevel 1 goto manual
set "PATH=%ProgramFiles%\nodejs;%PATH%"
node.exe -e "process.exit(Number(process.versions.node.split('.')[0])>=22 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto manual
:launch
node.exe panel.mjs
pause
exit /b
:manual
echo Install the Windows LTS version from https://nodejs.org/en/download
echo Then close this window and double-click Start Moderator again.
pause
