import { CalendarDays, CheckCircle2 } from 'lucide-react'

export default function App() {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-soft">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <CalendarDays className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Chrono</h1>
            <p className="text-xs text-slate-500">Personal Local Content Scheduler</p>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>Tahap 0 — Setup Project Berhasil</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-emerald-700">
            Electron, React, TypeScript, Tailwind CSS (Light Mode), dan IPC Bridge sudah siap.
            Lanjut ke Tahap 1 untuk membangun Kalender &amp; CRUD Jadwal.
          </p>
        </div>
      </div>
    </div>
  )
}
