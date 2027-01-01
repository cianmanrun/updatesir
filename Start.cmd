@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1 || (echo Please install Node.js 22 or newer from nodejs.org & pause & exit /b 1)
set SIR_PORT=
echo Open http://127.0.0.1:45328/#/
echo Keep this window open while browsing. Press Ctrl+C to stop.
node server.cjs 
if errorlevel 1 pause
