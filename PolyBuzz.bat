@echo off
title PolyBuzz - AI Character Chat
color 5F
echo.
echo  ========================================
echo       PolyBuzz - AI Character Chat
echo     Free Forever - No Filters - Fast
echo  ========================================
echo.

:: Check if Ollama is running
tasklist /FI "IMAGENAME eq ollama.exe" 2>NUL | find /I "ollama.exe" >NUL
if errorlevel 1 (
    echo  Starting Ollama AI...
    start "" /min "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" serve
    timeout /t 3 /nobreak >NUL
    echo  Ollama started.
) else (
    echo  Ollama already running.
)

:: Get the directory of this batch file
cd /d "%~dp0"

:: Check if node_modules exist
if not exist "node_modules" (
    echo  Installing dependencies...
    call npm install
    echo  Done.
)

echo.
echo  Starting PolyBuzz server...
echo.

:: Auto-open browser
start "" http://localhost:3000

echo  ========================================
echo   PC:    http://localhost:3000  (auto-opened)
echo  ========================================
echo.
echo   iPHONE / iPAD:
echo   1. Connect to same WiFi as this PC
echo   2. Open Safari on your phone
echo   3. Go to the Network URL shown below
echo   4. Tap Share button, then "Add to Home Screen"
echo   5. It becomes an app on your home screen!
echo.
echo   ANDROID:
echo   1. Connect to same WiFi as this PC
echo   2. Open Chrome on your phone
echo   3. Go to the Network URL shown below
echo   4. Tap "Install" or "Add to Home Screen"
echo.
echo  Press Ctrl+C to stop the server.
echo  ========================================
echo.

node server.js
pause
