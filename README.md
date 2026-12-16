# Chrono

Aplikasi desktop pribadi (Windows) berbasis **Electron + React + TypeScript + Tailwind CSS (Light Mode)** untuk menjadwalkan konten, memutar preview video & thumbnail langsung dari folder lokal, menyinkronkan caption per platform (`.txt`), serta mengirim notifikasi pengingat jadwal posting.

## Fitur Utama
- **Kalender Interaktif (Light Mode):** Tampilan Bulan, Minggu, Hari, dan Agenda (locale Indonesia), klik tanggal untuk tambah jadwal, serta *drag & drop* geser jadwal.
- **Preview Media Lokal (`media://`):** Putar video lokal ukuran besar secara langsung tanpa duplikasi file (HTTP Range Request), otomatis menyesuaikan rasio **9:16 vertikal** maupun **16:9 horizontal**, preview thumbnail penuh, tombol **Buka di Explorer**, dan fallback **Player Windows**.
- **Caption per Platform & 2-Way Sync (`.txt`):** Mendukung tab caption terpisah per platform (`tiktok.txt`, `ig.txt`, `yt.txt`, dan platform custom). Edit di Chrono langsung tersimpan ke file `.txt`, dan edit dari Notepad otomatis terbaca ulang di Chrono. Dilengkapi tombol **Copy Caption**, **Salin dari Platform Lain**, dan checklist **Sudah Dipost** per platform.
- **Root Folder Auto-Scan & Inbox Drag-to-Calendar:** Subfolder baru di Root Folder otomatis masuk ke tab **Inbox** sidebar dan bisa langsung di-drag ke tanggal di kalender.
- **Notifikasi Windows & System Tray:** Pengingat default 15 menit sebelum + tepat waktu, klik notifikasi/menu tray langsung membuka detail konten, minimize ke System Tray, dan opsi auto-start saat Windows menyala.

## Contoh Struktur Folder Konten
```text
D:\Konten\Siap-Post\
└── 2026-12-16_Tips-Editing\
    ├── video.mp4
    ├── thumbnail.jpg
    ├── tiktok.txt
    ├── ig.txt
    └── yt.txt
```

## Menjalankan di Mode Development
```bash
npm install
npm run dev
```

## Build Aplikasi Desktop Windows (`.exe`)
```bash
npm run build:win
```
Hasil installer (NSIS) dan versi portable `.exe` akan tersimpan di folder `dist/`.
