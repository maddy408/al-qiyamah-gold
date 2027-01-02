@echo off
title Update al-qiyamah-web from GitHub
cd /d "C:\xampp\htdocs\pos\al-qiyamah-web" || goto failed
echo Current state:
git status --short --branch
echo.
git pull --ff-only origin main
if errorlevel 1 goto failed
echo.
git log -4 --oneline
echo.
echo ============================================
echo  DONE. Your PC has the latest GitHub code.
echo ============================================
pause
exit /b 0
:failed
echo.
echo It stopped. Nothing was overwritten. Send Claude a screenshot of this window.
pause
exit /b 1
