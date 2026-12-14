@echo off
setlocal
set "DEST=%LOCALAPPDATA%\PocochaReview"
if not exist "%DEST%" exit /b
echo paused>"%DEST%\PAUSE"
echo stopped>"%DEST%\STOP"
powershell.exe -NoProfile -Command "$link=Join-Path ([Environment]::GetFolderPath('Startup')) 'PocochaReview.lnk'; if(Test-Path -LiteralPath $link){Remove-Item -LiteralPath $link}"
echo Stopping after current operation. Startup disabled. Local records retained.
pause
