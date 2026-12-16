# Chrono

Aplikasi desktop pribadi (Windows) untuk menjadwalkan konten, memutar preview video & thumbnail langsung dari folder lokal, serta menyinkronkan caption per platform (`tiktok.txt`, `ig.txt`, `yt.txt`, dan platform custom).

## Tech Stack
- **Desktop:** Electron + `electron-vite` + `electron-builder`
- **Frontend:** React + TypeScript + Tailwind CSS (Light Mode) + Lucide Icons
- **Kalender:** FullCalendar
- **Penyimpanan:** JSON lokal (`userData`) + auto-backup harian
- **Media Lokal:** Custom protocol `media://` (HTTP Range Request)

## Pengembangan Lokal
```bash
npm install
npm run dev
```

## Build Windows (.exe)
```bash
npm run build:win
```
