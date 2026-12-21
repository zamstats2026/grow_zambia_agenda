@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo Install Node.js 22.13 or later from https://nodejs.org/
 pause
 exit /b 1
)
if not exist .env (
 copy .env.example .env >nul
 echo Set your private ADMIN_PASSWORD, save and close Notepad, then run this file again.
 notepad .env
 pause
 exit /b 0
)
npm start
pause
