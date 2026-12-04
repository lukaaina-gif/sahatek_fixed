@echo off
setlocal
cd /d "%~dp0"
title Sahatek

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed.
  echo Download it from https://nodejs.org , install it, then run this file again.
  pause
  exit /b 1
)

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo A .env file was created.
  echo Fill in DATABASE_URL and JWT_SECRET, save the file, then close Notepad.
  notepad ".env"
)

if not exist "node_modules" (
  echo Installing packages, please wait...
  call npm install
  if errorlevel 1 (
    echo npm install failed.
    pause
    exit /b 1
  )
)

start "" cmd /c "timeout /t 3 >nul & start http://localhost:3000"
echo.
echo Sahatek is running on http://localhost:3000
echo Close this window to stop it.
echo.
call npm start
pause
