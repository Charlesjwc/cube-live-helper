@echo off
rem Starts the cube live helper on Windows: double-click this file.
rem The first time, and after an update, it also installs what the app needs.

title Cube Live Helper
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 goto no_node
node -e "const [a, b] = process.versions.node.split('.').map(Number); process.exit(a > 22 || (a === 22 && b >= 12) ? 0 : 1)"
if errorlevel 1 goto old_node

rem Already running? Then only open the page.
curl -s -o nul --max-time 2 http://localhost:5173/ >nul 2>&1
if not errorlevel 1 goto already_running

rem Install again only when package-lock.json changed since the last install.
fc /b package-lock.json node_modules\.installed-lock.json >nul 2>&1
if not errorlevel 1 goto run
echo Installing what the app needs. This can take a few minutes.
echo.
call npm ci --no-audit --no-fund
if errorlevel 1 goto install_failed
copy /y package-lock.json node_modules\.installed-lock.json >nul

:run
echo.
echo The app opens in your browser at http://localhost:5173
echo Keep this window open while you use it. Close it to stop the app.
echo.
call npm start
echo.
echo The app has stopped.
pause
exit /b

:already_running
echo The app is already running. Opening it in your browser.
start "" http://localhost:5173/
exit /b

:no_node
echo Node.js is not installed. Get the LTS version from https://nodejs.org
echo Install it, then double-click this file again.
pause
exit /b 1

:old_node
echo Your Node.js is too old. Get the LTS version from https://nodejs.org
echo Install it, then double-click this file again.
pause
exit /b 1

:install_failed
echo.
echo Installing failed. Check your internet connection and double-click this file again.
echo If it keeps failing, copy the text above and ask for help.
pause
exit /b 1
