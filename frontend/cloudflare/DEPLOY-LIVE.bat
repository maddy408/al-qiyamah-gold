@echo off
setlocal
title Al Qiyamah billing - LIVE deploy to billing.alqiyamah.com
set WRANGLER_SEND_METRICS=false
cd /d "%~dp0"
if not exist "..\dist\index.html" goto failed
findstr /s /m /c:"127.0.0.1:8899" "..\dist\*.js" >nul 2>&1
if not errorlevel 1 goto failed
echo [1 of 2] Creating the tables in the LIVE database...
call npx --yes wrangler@4.45 d1 migrations apply alqiyamah-billing --remote -c wrangler.live.jsonc <nul
if errorlevel 1 goto failed
echo [2 of 2] Uploading to billing.alqiyamah.com...
call npx --yes wrangler@4.45 deploy -c wrangler.live.jsonc <nul
if errorlevel 1 goto failed
echo.
echo ============================================
echo  DONE. The live billing app is uploaded.
echo ============================================
pause
exit /b 0
:failed
echo.
echo It stopped because of an error. Send Claude a screenshot of this window.
pause
exit /b 1
