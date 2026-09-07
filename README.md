# Web Print Test v2 — Windows 10/11 + Epson L120

Prototype end-to-end: HP -> Web -> Queue -> Windows Print Agent -> Epson L120.

## Prasyarat
- Windows 10/11
- Node.js LTS
- Epson L120 sudah terpasang di Windows dan bisa test print
- HP dan PC pada Wi-Fi/LAN yang sama

## 1. Jalankan Web
Ekstrak folder. Double-click `start-server.bat`.
Server berjalan di port 3000.
Di PC buka: http://localhost:3000

## 2. Akses dari HP
Di CMD PC jalankan:
    ipconfig

Cari IPv4, misalnya 192.168.1.20.
Di HP buka:
    http://192.168.1.20:3000

Jika Windows Firewall meminta akses Node.js, izinkan pada Private Network.

## 3. Jalankan Print Agent
Edit `agent/start-agent.bat` jika perlu. `PRINTER_NAME=` kosong berarti printer default Windows.
Jika ingin nama printer tertentu, isi persis nama printer Windows.
Double-click `agent/start-agent.bat`.

## 4. Tes
- Upload PDF 1 halaman dari HP.
- Pilih B&W, A4, 1 copy.
- Kirim ke antrean.
- Buka http://PC-IP:3000/admin di PC.
- Status: queued -> claimed -> printing -> completed.
- Epson L120 harus mencetak.

## 5. Admin
URL: http://PC-IP:3000/admin
PIN test: 123456

## 6. Catatan penting
Agent memakai paket `pdf-to-printer`. Untuk PDF, library tersebut memerlukan mekanisme printer PDF Windows yang kompatibel (umumnya SumatraPDF). Jika pencetakan PDF gagal, pasang SumatraPDF dan ikuti konfigurasi library.

Ini prototype LAN, bukan deployment internet. Belum ada QRIS, PostgreSQL, HTTPS publik, login produksi, antivirus scanning, dan pembayaran nyata. Jangan port-forward 3000 ke internet.
