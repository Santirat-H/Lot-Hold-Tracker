@echo off
chcp 65001 >nul
title Hold Lot Tracker

cd /d "%~dp0"

if not exist "client\dist\index.html" (
  echo [Hold Lot Tracker] Building frontend for the first time...
  call npm --prefix client run build
  if errorlevel 1 (
    echo Build frontend failed. Please check Node.js / npm.
    pause
    exit /b 1
  )
)

if not exist "server\dist\index.js" (
  echo [Hold Lot Tracker] Building server for the first time...
  call npm --prefix server run build
  if errorlevel 1 (
    echo Build server failed. Please check Node.js / npm.
    pause
    exit /b 1
  )
)

echo.
echo ====================================================
echo   Hold Lot Tracker is starting on localhost:3456
echo   Keep this window open while using the app.
echo   Close this window to stop the server.
echo ====================================================
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3456"
node --no-warnings=ExperimentalWarning server\dist\index.js
pause
