@echo off
setlocal
cd /d "%~dp0.."

echo ==================================================
echo   NUERA WA Bridge - Publish ke GitHub Publik
echo ==================================================
echo.

for /f "delims=" %%i in ('git status --porcelain wa-bridge') do (
    echo [PERINGATAN] Masih ada perubahan di folder wa-bridge yang belum di-commit:
    git status -s wa-bridge
    echo.
    echo Silakan commit perubahan terlebih dahulu sebelum publish.
    pause
    exit /b 1
)

echo Mengirim folder wa-bridge ke repo publik (wa-bridge main)...
git subtree push --prefix=wa-bridge wa-bridge main

if errorlevel 1 (
    echo.
    echo [GAGAL] Publish ke GitHub gagal. Periksa koneksi internet atau status git.
    pause
    exit /b 1
)

echo.
echo [SUKSES] Update wa-bridge berhasil dikirim ke https://github.com/eggiar/nuera-wa-bridge
echo STB sekolah akan mengambil update otomatis pukul 02:00 WIB,
echo atau jalankan /opt/nuera-wa-bridge/update-linux.sh di STB untuk update langsung.
echo.
pause
