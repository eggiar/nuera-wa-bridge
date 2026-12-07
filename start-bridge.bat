@echo off
cd /d %~dp0
:loop
echo [%date% %time%] Menjalankan NUERA WA Bridge...
node src/index.js
echo [%date% %time%] Bridge berhenti. Memulai ulang dalam 10 detik...
timeout /t 10 /nobreak > nul
goto loop
