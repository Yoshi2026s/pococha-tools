@echo off
setlocal EnableExtensions DisableDelayedExpansion
title PocochaReview - CHECK
set "D=%LOCALAPPDATA%\PocochaReview"
set "SYS=%SystemRoot%\System32"
echo === PocochaReview CHECK / read only ===
echo.
for %%T in (git gh codex claude py python) do (
  "%SYS%\where.exe" /Q %%T
  if errorlevel 1 (echo %%T : NOT FOUND) else (echo %%T : found)
)
echo.
if exist "%D%\" (echo Folder : found) else (echo Folder : NOT FOUND)
for %%F in (venv\Scripts\python.exe venv\Scripts\pythonw.exe test.log activity.log STOP PAUSE) do (
  if exist "%D%\%%F" (echo %%F : yes) else (echo %%F : no)
)
set "VER=missing"
if exist "%D%\bridge.py" (
  set "VER=old or unreadable"
  "%SYS%\findstr.exe" /L /C:"def read_control(" "%D%\bridge.py" >nul 2>nul
  if not errorlevel 1 set "VER=chat control"
)
echo Worker : %VER%
if exist "%D%\test.log" (
  "%SYS%\findstr.exe" /X /C:"OK" "%D%\test.log" >nul 2>nul
  if errorlevel 1 (echo Tests : not confirmed) else (echo Tests : passed)
)
if exist "%D%\setup-stage.txt" "%SYS%\findstr.exe" /R /X "P[0-9][0-9]" "%D%\setup-stage.txt" 2>nul
"%SYS%\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; try { $link=Join-Path ([Environment]::GetFolderPath('Startup')) 'PocochaReview.lnk'; 'Startup : '+(Test-Path -LiteralPath $link); $p=Get-CimInstance Win32_Process -Filter 'Name=''pythonw.exe''' | Where-Object { $_.CommandLine -like '*bridge.py*--watch*' }; 'Worker processes : '+@($p).Count } catch { 'Process check unavailable' }" 2>nul
if exist "%D%\venv\Scripts\python.exe" if exist "%D%\bridge.py" (
  "%SYS%\findstr.exe" /L /C:"--status" "%D%\bridge.py" >nul 2>nul
  if not errorlevel 1 "%D%\venv\Scripts\python.exe" -B "%D%\bridge.py" --status 2>nul
)
echo === End of CHECK ===
pause
