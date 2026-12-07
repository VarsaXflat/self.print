# SELF PRINTV — Platform Cetak Mandiri Online (Multi-Stand)

Aplikasi web layanan cetak dokumen mandiri berbasis **Next.js 14 (App Router)**, **TypeScript**, **Supabase (PostgreSQL + Private Storage)**, dan **Windows Print Agent** yang mendukung banyak stand sekaligus secara online 24/7.

---

## Arsitektur Sistem

```text
Konsumen (HP / Browser) ──┐
Server Utama (/admin)     ├──► Next.js (Vercel) ──► Supabase (PostgreSQL + Storage "print-files")
Operator Stand (/admin) ──┘           ▲
                                      │ HTTPS polling + heartbeat
                          Windows Print Agent (Background di Laptop Stand)
                                      │
                             Printer Fisik Windows (EPSON / Canon / HP / dll.)
```

---

## Fitur Utama

### 1. Aplikasi Konsumen (`/`, `/queue`, `/chat`)
- **Mode Gelap Otomatis** mengikuti tema perangkat (Light/Dark) + tombol toggle manual.
- **Pemilih Stand Tujuan**: menampilkan status stand (*Siap Cetak*, *Dijeda Sementara*, *Tutup*, *Stand Offline*), otomatis menyesuaikan **Media**, **Ukuran Kertas**, dan **Metode Pembayaran** milik stand yang dipilih.
- **Upload Dokumen hingga 50 MB** (via Supabase Signed Upload URL agar lolos batas payload serverless Vercel): mendukung **PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, JPG, PNG, WebP (auto-convert ke PNG), dan TXT**.
- **Deteksi Halaman & Perhitungan Harga di Server** (anti-manipulasi dari browser).
- **Metode Pembayaran**: **COD / Tunai**, **Transfer Bank** (dengan tombol salin rekening), dan **QRIS** (gambar QRIS per-stand).
- **Pembatalan Mandiri oleh Konsumen**: konsumen dapat membatalkan pesanannya sendiri selama status masih `queued` atau `claimed`.
- **Antrean Real-Time (`/queue`)** & **Chat Pribadi dengan Admin/Stand (`/chat`)** terautentikasi token perangkat + chat token (riwayat aktif 48 jam).

### 2. Dashboard Server Utama & Operator Stand (`/admin`)
Semua login di `/admin` yang sama, dengan 3 tab:
- **Server Utama (`ADMIN_PIN`) — Kontrol Penuh**:
  - Kelola semua Stand/Agent: tambah stand baru + **Kode Unik 1× pakai** (tanpa batas waktu), pantau status koneksi (`ONLINE/OFFLINE`), status `Stand: BUKA/TUTUP`, `Printer: ON/OFF`, aktivitas cetak per-stand, jeda/hidupkan, reset kode & PIN, serta hapus/cabut akses stand.
  - Kelola pengaturan global: **Tarif** (HVS B&W, HVS Warna, Matte, Kertas Lain), **Default Media & Ukuran**, **Pengumuman Konsumen**, **Mode Maintenance**, dan **Pembersihan Antrean**.
- **Aktivasi Stand Baru**:
  - Stand baru memasukkan **Kode Unik** dari Server Utama + membuat **Username** dan **PIN/Password** sendiri (disimpan dalam bentuk hash `scrypt`). Kode unik otomatis hangus setelah 1× pakai.
- **Login Stand (Username + PIN) — Fokus Operasional Stand**:
  - Saklar **`Stand: BUKA / TUTUP`** & tombol **`Printer = ON / OFF`** langsung dari web (bahkan dari HP, tanpa browser harus standby).
  - **Preview Antrean Cetak** ringkas, **Alarm Verifikasi Kertas** (suara + notifikasi browser + judul tab berkedip), **Proses Manual** (ukuran Custom), **Cetak Ulang**, **Batal**, dan **Chat Konsumen** (terisolasi khusus pesanan milik stand-nya sendiri).
  - Pengaturan mandiri: **Username**, **Media & Ukuran Tersedia**, serta **Metode Pembayaran** (**COD**, **Transfer Bank**, & **Upload Gambar QRIS**).
  - Tombol **1-Klik Download Setup Laptop Stand (`.zip`)**.

### 3. Windows Print Agent (`agent/`)
- Berjalan **diam-diam di background Windows** (`start-agent-silent.vbs` + Auto-Start Windows) tanpa jendela CMD yang mengganggu layar.
- Mendukung **semua merek printer fisik Windows** (EPSON, Canon, HP, Brother, dll.) dan otomatis mengabaikan printer virtual (*Microsoft Print to PDF*, *OneNote*, dll.).
- **Konversi Office otomatis ke PDF**: memakai **LibreOffice** jika terpasang, atau otomatis **fallback ke Microsoft Office** (Word/Excel/PowerPoint) yang ada di Windows.
- **Notifikasi Ganti Kertas / Manual Native Windows**: bunyi beep + popup Windows langsung di laptop stand meskipun browser `/admin` ditutup.
- **Auto-Update**: Print Agent otomatis memeriksa & mengunduh pembaruan `agent.js` dari server.

---

## Struktur Proyek

```text
├── app/
│   ├── page.tsx                  # Halaman utama konsumen
│   ├── queue/page.tsx            # Halaman antrean publik real-time
│   ├── chat/page.tsx             # Chat pribadi konsumen ↔ admin/stand
│   ├── admin/page.tsx            # Dashboard Server Utama & Operator Stand
│   └── api/
│       ├── jobs/                 # Upload Signed URL, page-count, CRUD & cancel job
│       ├── chat/                 # Chat konsumen & operator
│       ├── qris/[id]/            # Stream gambar QRIS per-stand
│       ├── stand/                # Aktivasi, login, status/payment, upload QRIS
│       ├── admin/                # Endpoint manajemen Server Utama & bundle installer
│       └── agent/                # Endpoint Print Agent (next, file, status, printer, script)
├── components/
│   ├── print/                    # PrintStudio & landing sections
│   ├── site/                     # Navbar, Footer, ThemeProvider, ThemeToggle
│   └── ui/                       # Komponen UI dasar
├── lib/
│   ├── supabase-server.ts        # Klien Supabase + validasi konfigurasi
│   ├── agent-registry.ts         # Registry multi-stand, hash PIN, payment, ON/OFF
│   └── agent-bundle.ts           # Generator ZIP 1-klik installer laptop stand
└── agent/
    ├── agent.js                  # Windows Print Agent
    ├── package.json              # Dependensi Agent (pdf-to-printer, pdfkit)
    ├── start-agent.bat           # Launcher lokal
    └── .env.example              # Contoh konfigurasi Agent
```

---

## Variabel Environment

Salin `.env.example` menjadi `.env.local` (atau isi di Vercel Environment Variables):

```env
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT-REF.supabase.co
SUPABASE_SECRET_KEY=REPLACE_WITH_SUPABASE_SECRET_KEY
ADMIN_PIN=REPLACE_WITH_ADMIN_PIN
AGENT_API_KEY=REPLACE_WITH_AGENT_API_KEY
PUBLIC_BASE_URL=http://localhost:3000

# Opsional: notifikasi Telegram ke HP saat ada job ganti kertas / ukuran Custom
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
```

---

## Menjalankan Secara Lokal

```cmd
npm install
npx next build
npm start
```

Buka `http://localhost:3000` (konsumen) atau `http://localhost:3000/admin` (Server Utama / Stand).

---

## Pemasangan di Laptop Stand Baru

1. Dari **Server Utama** (`/admin`), klik **+ Tambah Agent & Buat Kode Unik**.
2. Di laptop stand, buka `/admin` → tab **Aktivasi Stand Baru** → masukkan **Kode Unik**, buat **Username** & **PIN**.
3. Di dalam **Dashboard Stand**, klik **Download Setup Laptop (.zip)**.
4. Ekstrak ZIP ke satu folder permanen lalu klik dua kali **`1-INSTALL-OTOMATIS.bat`**.
5. Setelah selesai, jendela CMD menutup otomatis dan Print Agent langsung berjalan di background (kontrol buka/tutup & printer ON/OFF sepenuhnya dari web).
