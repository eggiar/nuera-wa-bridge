@echo off
cd /d "%~dp0"
set "BRIDGE_DIR=%~dp0"
if "%BRIDGE_DIR:~-1%"=="\" set "BRIDGE_DIR=%BRIDGE_DIR:~0,-1%"
set "VBS_PATH=%BRIDGE_DIR%\start-bridge-hidden.vbs"
set "SHORTCUT_PATH=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\NUERA WA Bridge.lnk"
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut($env:SHORTCUT_PATH); $sc.TargetPath = 'wscript.exe'; $sc.Arguments = '\"' + $env:VBS_PATH + '\"'; $sc.WorkingDirectory = $env:BRIDGE_DIR; $sc.Description = 'NUERA WA Bridge'; $sc.Save()"
if %errorlevel% neq 0 (
    echo [NUERA WA Bridge] Gagal membuat shortcut autostart.
    pause
    exit /b 1
)
echo [NUERA WA Bridge] Autostart berhasil dipasang di folder Startup Windows.
echo [NUERA WA Bridge] Menjalankan bridge di latar belakang...
start "" wscript.exe "%VBS_PATH%"
echo [NUERA WA Bridge] Selesai. Bridge sekarang berjalan di latar belakang. Anda boleh menutup jendela ini.
pause
