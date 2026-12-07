@echo off
cd /d "%~dp0"
if not exist "bridge.pid" (
    echo [NUERA WA Bridge] File bridge.pid tidak ditemukan. Bridge mungkin tidak sedang berjalan.
    goto :end
)
set "BRIDGE_PID="
set /p BRIDGE_PID=<"bridge.pid"
if "%BRIDGE_PID%"=="" (
    echo [NUERA WA Bridge] File bridge.pid kosong. Menghapus file...
    del /f /q "bridge.pid" >nul 2>&1
    goto :end
)
taskkill /PID %BRIDGE_PID% /T /F >nul 2>&1
if %errorlevel% equ 0 (
    echo [NUERA WA Bridge] Bridge berhasil dihentikan ^(PID %BRIDGE_PID%^).
) else (
    echo [NUERA WA Bridge] Proses dengan PID %BRIDGE_PID% sudah tidak aktif. Membersihkan bridge.pid...
)
del /f /q "bridge.pid" >nul 2>&1
:end
