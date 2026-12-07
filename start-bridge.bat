@echo off
cd /d "%~dp0"
echo [NUERA WA Bridge] Mode pemecahan masalah (jendela terlihat). Tekan Ctrl+C untuk berhenti.
node "src\supervisor.js"
pause
