@echo off
setlocal
title Al Qiyamah billing - build and update billing-dev
set WRANGLER_SEND_METRICS=false
cd /d "%~dp0"
if not exist "..\package.json" goto failed
echo [1 of 2] Building the screens...
pushd ..
set VITE_API_URL=/api
call npm run build
if errorlevel 1 goto buildfail
popd
findstr /s /m /c:"127.0.0.1:8899" "..\dist\*.js" >nul 2>&1
if not errorlevel 1 goto failed
echo [2 of 2] Uploading to billing-dev.alqiyamah.com...
call npx --yes wrangler@4.45 deploy <nul
if errorlevel 1 goto failed
echo.
echo ============================================
echo  DONE. billing-dev is updated.
echo ============================================
pause
exit /b 0
:buildfail
popd
:failed
echo.
echo It stopped because of an error. Send Claude a screenshot of this window.
pause
exit /b 1
