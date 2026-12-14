@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "DEST=%LOCALAPPDATA%\PocochaReview"
set "PYTHONUTF8=1"
for %%T in (git gh codex claude) do (
  where %%T >nul 2>nul || (echo Missing %%T. See README.md & goto fail)
)
if not exist "%DEST%" mkdir "%DEST%" || goto fail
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
"%PY%" -m pip install --disable-pip-version-check playwright==1.62.0 || goto fail
"%PY%" -B test_bridge.py > "%DEST%\test.log" 2>&1 || goto fail
if exist "%DEST%\bridge.py" (
  echo An existing worker is installed. Its current operation may need time to finish.
  choice /C YN /M "Pause the previous worker and update chat control"
  if errorlevel 2 exit /b
  if not errorlevel 1 exit /b
  echo paused>"%DEST%\PAUSE"
  echo stopped>"%DEST%\STOP"
)
"%PY%" -B bridge.py || goto fail
echo.
echo Checks passed. This starts the review worker at sign-in.
echo Public PR comments: reviewer, verdict, SHA only.
echo Eligible PRs can be fixed and squash-merged automatically. Chat stop keeps the listener running.
echo Claude Code and Codex usage counts against your plans.
choice /C YN /M "Start now and at sign-in"
if errorlevel 2 exit /b
if errorlevel 1 goto start
goto fail
:start
if /I not "%CD%"=="%DEST%" for %%F in (bridge.py test_bridge.py README.md START.cmd STOP.cmd) do (
  copy /Y "%%F" "%DEST%\%%F" >nul || goto fail
)
if exist "%DEST%\STOP" del "%DEST%\STOP"
if exist "%DEST%\PAUSE" del "%DEST%\PAUSE"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $dir=$env:DEST; $link=Join-Path ([Environment]::GetFolderPath('Startup')) 'PocochaReview.lnk'; $s=(New-Object -ComObject WScript.Shell).CreateShortcut($link); $s.TargetPath=Join-Path $dir 'venv\Scripts\pythonw.exe'; $s.Arguments='-B bridge.py --watch'; $s.WorkingDirectory=$dir; $s.Save(); Start-Process -FilePath $link" || goto fail
echo Listener launched. Check activity.log for the current mode. Use STOP.cmd to stop and disable startup.
start "" explorer.exe "%DEST%"
pause
exit /b 0
:fail
echo Setup failed. Check Python 3.10+, Edge, gh auth login, codex login, claude auth login and README.md.
pause
exit /b 1
