@echo off
cd /d "%~dp0"
set "SHORTCUT_PATH=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\NUERA WA Bridge.lnk"
if exist "%SHORTCUT_PATH%" (
    del /f /q "%SHORTCUT_PATH%"
    echo [NUERA WA Bridge] Shortcut autostart berhasil dihapus.
) else (
    echo [NUERA WA Bridge] Shortcut autostart tidak ditemukan.
)
call "%~dp0stop-bridge.bat"
pause
