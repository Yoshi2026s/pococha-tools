@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0" || goto fail
set "DEST=%LOCALAPPDATA%\PocochaReview"
set "PYTHONUTF8=1"
if not exist "%DEST%\" (
  mkdir "%DEST%" || goto fail
)
call :stage P01
if not exist "bridge.py" (
  echo Extract the entire ZIP before running START.cmd.
  goto fail
)
for %%T in (git gh codex claude) do (
  where %%T >nul 2>nul || (echo Missing %%T. See README.md & goto fail)
)
call :stage P02
if not exist "%DEST%\venv\Scripts\python.exe" (
  where py >nul 2>nul
  if errorlevel 1 (
    python -m venv "%DEST%\venv" || goto fail
  ) else (
    py -3 -m venv "%DEST%\venv" || goto fail
  )
)
set "PY=%DEST%\venv\Scripts\python.exe"
"%PY%" -c "import sys; assert sys.version_info >= (3,10)" || goto fail
call :stage P03
"%PY%" -m pip install --disable-pip-version-check playwright==1.62.0 || goto fail
call :stage P04
"%PY%" -B test_bridge.py > "%DEST%\test.log" 2>&1 || goto fail
"%PY%" -B bridge.py --check-login || goto fail
call :stage P05
if exist "%DEST%\bridge.py" (
  echo An existing worker is installed. Its current operation may need time to finish.
  if /I not "%~1"=="--restore" (
  choice /C YN /M "Pause the previous worker and update chat control"
  if errorlevel 2 exit /b
  if not errorlevel 1 exit /b
  )
  echo paused>"%DEST%\PAUSE"
  echo stopped>"%DEST%\STOP"
)
call :stage P06
"%PY%" -B bridge.py || goto fail
echo.
call :stage P11
echo Checks passed. This starts the review worker at sign-in.
echo Public PR comments: reviewer, verdict, SHA only.
echo Eligible PRs can be fixed and squash-merged automatically. Chat stop keeps the listener running.
echo Claude Code and Codex usage counts against your plans.
if /I "%~1"=="--restore" goto start
choice /C YN /M "Start now and at sign-in"
if errorlevel 2 exit /b
if errorlevel 1 goto start
goto fail
:start
call :stage P12
if /I not "%CD%"=="%DEST%" for %%F in (bridge.py test_bridge.py README.md START.cmd STOP.cmd CHECK.cmd RESTORE.cmd) do (
  copy /Y "%%F" "%DEST%\%%F" >nul || goto fail
)
if exist "%DEST%\STOP" del "%DEST%\STOP"
if exist "%DEST%\PAUSE" del "%DEST%\PAUSE"
call :stage P13
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $dir=$env:DEST; $link=Join-Path ([Environment]::GetFolderPath('Startup')) 'PocochaReview.lnk'; $s=(New-Object -ComObject WScript.Shell).CreateShortcut($link); $s.TargetPath=Join-Path $dir 'venv\Scripts\pythonw.exe'; $s.Arguments='-B bridge.py --watch'; $s.WorkingDirectory=$dir; $s.Save(); Start-Process -FilePath $link" || goto fail
call :stage P14
timeout /t 5 /nobreak >nul
"%PY%" -B "%DEST%\bridge.py" --status
echo Listener launched. Check activity.log for the current mode. Use STOP.cmd to stop and disable startup.
start "" explorer.exe "%DEST%"
pause
exit /b 0
:stage
>"%DEST%\setup-stage.txt" echo %~1
exit /b 0
:fail
echo Run CHECK.cmd to see the setup stage. Do not share account details.
echo Setup failed. Check Python 3.10+, Edge, gh auth login, codex login, claude auth login and README.md.
pause
exit /b 1
