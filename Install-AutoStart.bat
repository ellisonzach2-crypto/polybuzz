@echo off
title PolyBuzz - Install Auto-Start
color 0D
echo.
echo  ========================================
echo       PolyBuzz Auto-Start Installer
echo  ========================================
echo.

set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "SCRIPT=%~dp0PolyBuzz-Background.vbs"

echo  Creating startup shortcut...
echo  From: %SCRIPT%
echo  To:   %STARTUP%
echo.

copy "%SCRIPT%" "%STARTUP%\PolyBuzz-Background.vbs" >nul 2>&1

if %errorlevel%==0 (
    color 0A
    echo  SUCCESS! PolyBuzz will now auto-start
    echo  every time you turn on your PC.
    echo.
    echo  It runs silently in the background.
    echo  No window, no popups, always on.
    echo.
    echo  To stop auto-start, delete:
    echo  %STARTUP%\PolyBuzz-Background.vbs
) else (
    color 0C
    echo  ERROR: Could not copy to Startup folder.
    echo  Try running as Administrator.
)

echo.
echo  ========================================
echo.
pause
