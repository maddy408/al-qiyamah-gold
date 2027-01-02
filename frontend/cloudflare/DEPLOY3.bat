@echo off
setlocal
title Al Qiyamah billing - deploy to billing-dev
set WRANGLER_SEND_METRICS=false
cd /d "%~dp0"
if not exist "..\package.json" goto wrongplace
if not exist "..\vite.config.js" goto wrongplace

echo.
if /i "%~1"=="rebuild" goto build
if not exist "..\dist\index.html" goto build
echo [1 of 4] The screens are already built.
goto built
:build
echo [1 of 4] Building the screens...
pushd ..
set VITE_API_URL=/api
if not exist "node_modules" call npm ci
call npm run build
if errorlevel 1 goto buildfail
popd
if not exist "..\dist\index.html" goto failed
:built
findstr /s /m /c:"127.0.0.1:8899" "..\dist\*.js" >nul 2>&1
if not errorlevel 1 goto wrongaddress

for /f %%v in ('node -v') do echo Node %%v
set TRY=0
:login
set /a TRY+=1
echo.
echo [2 of 4] Cloudflare login, try %TRY% of 8. Google Chrome opens.
echo Sign in with the Cloudflare account that owns alqiyamah.com and press Allow.
call node login.mjs
if not errorlevel 1 goto loggedin
if %TRY% LSS 8 goto login
goto failed
:loggedin

echo.
echo [3 of 4] Creating the tables in the TEST database...
call npx --yes wrangler@4.45 d1 migrations apply alqiyamah-billing-dev --remote <nul
if errorlevel 1 goto failed

echo.
echo [4 of 4] Uploading the app to billing-dev.alqiyamah.com...
call npx --yes wrangler@4.45 deploy
if errorlevel 1 goto failed

echo.
echo ============================================
echo  DONE. Go back to Claude and type: deployed
echo ============================================
pause
exit /b 0

:wrongplace
echo The cloudflare folder must be INSIDE your frontend folder. Nothing was changed.
pause
exit /b 1
:wrongaddress
echo The screens still point to the old PHP address. Nothing was uploaded.
pause
exit /b 1
:buildfail
popd
:failed
echo.
echo It stopped because of an error. Send Claude a screenshot of this window.
pause
exit /b 1
