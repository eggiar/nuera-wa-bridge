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
- Backend server tujuan sudah diperbarui (deploy) dan migrasi database sudah dijalankan.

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

## Pengujian Awal (Sekali Saja)

1. Jalankan `start-bridge.bat` (klik dua kali) untuk membuka jendela troubleshooting yang terlihat.
2. Pastikan muncul pesan `[API] Tersambung ke server ...` sebelum menautkan WhatsApp.
3. Setelah yakin koneksi ke server berhasil, tutup jendela tersebut (tekan `Ctrl+C` lalu tutup) agar Anda bisa beralih ke mode latar belakang.

## Menautkan Nomor WhatsApp

1. Buka **Portal Admin > Gateway Notifikasi > Gateway WhatsApp**.
2. Pilih penyedia gateway **NUERA Bridge (PC kiosk sekolah, gratis)** lalu simpan.
3. Kode QR akan muncul otomatis di panel status NUERA WA Bridge.
4. Buka WhatsApp di HP sekolah > **Perangkat tertaut** > **Tautkan perangkat** > pindai kode QR tersebut.

## Penggunaan Harian (Latar Belakang & Autostart Windows)

- **Pasang Autostart & Jalankan Tersembunyi**: Klik dua kali `install-autostart.bat`. Bridge akan langsung berjalan di latar belakang tanpa jendela CMD yang mengganggu dan otomatis menyala setiap kali Windows dimulai. Jendela installer boleh langsung ditutup setelah selesai.
- **Cek Status & Log**: Klik dua kali `status-bridge.bat` untuk melihat apakah bridge sedang berjalan beserta 20 baris terakhir dari `logs/bridge.log`.
- **Hentikan Bridge**: Klik dua kali `stop-bridge.bat` untuk menghentikan proses bridge yang berjalan di latar belakang.
- **Hapus Autostart**: Klik dua kali `uninstall-autostart.bat` untuk menghapus shortcut Startup Windows sekaligus menghentikan bridge.
- **Mode Troubleshooting**: Jika perlu melihat log secara langsung saat debugging, hentikan bridge terlebih dahulu dengan `stop-bridge.bat`, lalu jalankan `start-bridge.bat`.

## Pemecahan Masalah: QR Tidak Muncul di Portal Admin

Jika kode QR tidak muncul di Portal Admin, periksa hal-hal berikut:

1. **Periksa `apiUrl` di `config.json`**: Alamat harus sama persis dengan alamat API backend Laravel yang dipakai oleh Portal Admin (diakhiri `/api/v1`), bukan alamat frontend Next.js. Anda dapat melihat dan menyalin alamat yang benar langsung dari panel **Status NUERA WA Bridge** di Portal Admin.
2. **Periksa `kioskToken` di `config.json`**: Pastikan token berasal dari perangkat kiosk yang aktif milik sekolah yang sama di menu **Pengaturan > Perangkat Kiosk**.
3. **Pastikan Backend Sudah Diperbarui**: Bridge membutuhkan endpoint `/kiosk/wa-bridge/*` pada backend Laravel. Pastikan kode backend terbaru sudah di-deploy ke server tujuan dan migrasi database sudah dijalankan.
4. **Cek Log Bridge**: Jalankan `status-bridge.bat` atau buka `logs/bridge.log` untuk melihat pesan error spesifik dari server (`[API] ...`).
