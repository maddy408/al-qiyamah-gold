@echo off
setlocal
title Al Qiyamah billing - upload to billing-dev
set WRANGLER_SEND_METRICS=false
cd /d "%~dp0"
if not exist "..\dist\index.html" goto failed
findstr /s /m /c:"127.0.0.1:8899" "..\dist\*.js" >nul 2>&1
if not errorlevel 1 goto failed
echo Uploading the app to billing-dev.alqiyamah.com...
call npx --yes wrangler@4.45 deploy
if errorlevel 1 goto failed
echo.
echo ============================================
echo  DONE. Go back to Claude and type: deployed
echo ============================================
pause
exit /b 0
:failed
echo.
echo It stopped because of an error. Send Claude a screenshot of this window.
pause
exit /b 1
