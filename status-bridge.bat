@echo off
cd /d "%~dp0"
if not exist "bridge.pid" (
    echo [Status] NUERA WA Bridge TIDAK berjalan ^(bridge.pid tidak ditemukan^).
    goto :showlog
)
set "BRIDGE_PID="
set /p BRIDGE_PID=<"bridge.pid"
if "%BRIDGE_PID%"=="" (
    echo [Status] NUERA WA Bridge TIDAK berjalan ^(bridge.pid kosong^).
    goto :showlog
)
tasklist /FI "PID eq %BRIDGE_PID%" 2>nul | find /I "%BRIDGE_PID%" >nul
if %errorlevel% equ 0 (
    echo [Status] NUERA WA Bridge SEDANG BERJALAN ^(PID %BRIDGE_PID%^).
) else (
    echo [Status] NUERA WA Bridge TIDAK berjalan ^(PID %BRIDGE_PID% sudah tidak aktif^).
)
:showlog
echo.
echo --- 20 Baris Terakhir Log ^(logs\bridge.log^) ---
if exist "logs\bridge.log" (
    powershell -NoProfile -Command "Get-Content -Path 'logs\bridge.log' -Tail 20"
) else (
    echo ^(Belum ada file log^)
)
echo.
pause
