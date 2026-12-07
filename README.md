# NUERA WA Bridge

NUERA WA Bridge adalah program Node.js ringan yang berjalan di PC kiosk sekolah untuk mengirim notifikasi WhatsApp langsung dari nomor WhatsApp sekolah tanpa memerlukan gateway pihak ketiga berbayar.

Program ini bekerja dengan cara menarik (pull) antrean pesan dari server NUERA secara berkala sehingga tetap berjalan normal meskipun PC kiosk berada di balik router/NAT sekolah tanpa IP publik.

## Peringatan & Risiko

- Bridge ini menggunakan protokol WhatsApp Web tidak resmi (`@whiskeysockets/baileys`).
- **Gunakan nomor WhatsApp khusus sekolah** (bukan nomor pribadi kepala sekolah atau admin), karena pengiriman massal berisiko menyebabkan nomor dibatasi atau diblokir oleh WhatsApp.
- Bridge memberi jeda acak antar pesan (`minDelayMs` sampai `maxDelayMs`) untuk menurunkan risiko blokir.

## Persyaratan

- PC Kiosk dengan Windows 10/11 (berjalan lancar di PC spesifikasi rendah seperti Celeron / RAM 2-4 GB, tanpa browser Chromium).
- **Node.js LTS** versi 20 atau lebih baru ([https://nodejs.org](https://nodejs.org)).

## Langkah Instalasi

1. Pasang **Node.js LTS** di PC kiosk sekolah.
2. Salin folder `wa-bridge` ini ke PC kiosk (misalnya `C:\nuera-wa-bridge`).
3. Buka Command Prompt / PowerShell di dalam folder `wa-bridge`, lalu pasang dependensi:
   ```cmd
   npm install
   ```
4. Salin file `config.example.json` menjadi `config.json`.
5. Buka **Portal Admin > Pengaturan > Perangkat Kiosk**, lalu salin **Device Token** milik PC kiosk tersebut.
6. Edit `config.json`:
   ```json
   {
     "apiUrl": "https://presensi.nueradigital.my.id/api/v1",
     "kioskToken": "TEMPEL_TOKEN_KIOSK_DI_SINI",
     "pollSeconds": 5,
     "heartbeatSeconds": 15,
     "minDelayMs": 1500,
     "maxDelayMs": 4000
   }
   ```
7. Jalankan `start-bridge.bat` (klik dua kali).

## Menautkan Nomor WhatsApp

1. Buka **Portal Admin > Gateway Notifikasi > Gateway WhatsApp**.
2. Pilih penyedia gateway **NUERA Bridge (PC kiosk sekolah, gratis)** lalu simpan.
3. Kode QR akan muncul otomatis di panel status NUERA WA Bridge.
4. Buka WhatsApp di HP sekolah > **Perangkat tertaut** > **Tautkan perangkat** > pindai kode QR tersebut.

## Menjalankan Otomatis Saat Windows Menyala

1. Klik kanan file `start-bridge.bat` lalu pilih **Create shortcut**.
2. Tekan `Win + R`, ketik `shell:startup`, lalu tekan Enter.
3. Pindahkan shortcut `start-bridge.bat` ke folder Startup tersebut.
