import {
  Bell,
  FolderOpen,
  Monitor,
  Plus,
  Send,
  Settings,
  Tag,
  Trash2,
  X
} from 'lucide-react'
import React, { useEffect, useState } from 'react'
import { AppSettings, PlatformConfig } from '../../types'

interface SettingsModalProps {
  isOpen: boolean
  settings: AppSettings
  onClose: () => void
  onSave: (settings: AppSettings) => Promise<void>
  onTestNotification: () => Promise<void>
}

const COLOR_PRESETS = [
  '#0F172A',
  '#4F46E5',
  '#2563EB',
  '#0284C7',
  '#0D9488',
  '#059669',
  '#D97706',
  '#EA580C',
  '#DB2777',
  '#DC2626',
  '#7C3AED'
]

const REMINDER_OPTIONS = [
  { value: 0, label: 'Nonaktif' },
  { value: 5, label: '5 menit' },
  { value: 10, label: '10 menit' },
  { value: 15, label: '15 menit' },
  { value: 30, label: '30 menit' },
  { value: 60, label: '1 jam' }
]

export function SettingsModal({
  isOpen,
  settings,
  onClose,
  onSave,
  onTestNotification
}: SettingsModalProps) {
  const [draft, setDraft] = useState<AppSettings>(settings)
  const [saving, setSaving] = useState(false)

  // Custom platform form
  const [newPlatformName, setNewPlatformName] = useState('')
  const [newCaptionFile, setNewCaptionFile] = useState('')
  const [newPlatformColor, setNewPlatformColor] = useState('#2563EB')
  const [platformError, setPlatformError] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setDraft({
      ...settings,
      platforms: settings.platforms.map((p) => ({ ...p }))
    })
    setNewPlatformName('')
    setNewCaptionFile('')
    setNewPlatformColor('#2563EB')
    setPlatformError('')
    setSaving(false)
  }, [isOpen, settings])

  if (!isOpen) return null

  const handlePickRootFolder = async (): Promise<void> => {
    if (!window.api) return
    const picked = await window.api.pickFolder()
    if (picked) {
      setDraft((prev) => ({ ...prev, rootFolderPath: picked }))
    }
  }

  const handleNewNameChange = (name: string): void => {
    setNewPlatformName(name)
    setPlatformError('')
    // Auto-suggest caption filename if user hasn't typed custom one yet
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    setNewCaptionFile(slug ? `${slug}.txt` : '')
  }

  const handleAddCustomPlatform = (): void => {
    const trimmedName = newPlatformName.trim()
    if (!trimmedName) {
      setPlatformError('Nama platform wajib diisi')
      return
    }

    const baseId = trimmedName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')

    const id = baseId || `custom_${Date.now()}`
    if (draft.platforms.some((p) => p.id === id)) {
      setPlatformError('Platform dengan nama serupa sudah ada')
      return
    }

    let fileName = newCaptionFile.trim().toLowerCase()
    if (!fileName) {
      fileName = `${id}.txt`
    } else if (!fileName.endsWith('.txt') && !fileName.endsWith('.md')) {
      fileName = `${fileName}.txt`
    }

    const nextPlatform: PlatformConfig = {
      id,
      name: trimmedName,
      color: newPlatformColor,
      captionFileName: fileName,
      isDefault: false
    }

    setDraft((prev) => ({
      ...prev,
      platforms: [...prev.platforms, nextPlatform]
    }))
    setNewPlatformName('')
    setNewCaptionFile('')
    setPlatformError('')
  }

  const handleRemovePlatform = (id: string): void => {
    setDraft((prev) => ({
      ...prev,
      platforms: prev.platforms.filter((p) => p.id !== id)
    }))
  }

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setSaving(true)
    try {
      await onSave(draft)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-modal">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Pengaturan Chrono</h2>
              <p className="text-xs text-slate-500">
                Root folder auto-scan, platform custom, notifikasi, dan system tray.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* 1. Root Folder */}
          <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
              <FolderOpen className="h-4 w-4 text-indigo-600" />
              <span>Root Folder Konten (Inbox Auto-Scan)</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Setiap subfolder di dalam folder ini yang belum dijadwalkan akan otomatis muncul di
              tab <strong>Inbox</strong> sidebar dan bisa langsung di-drag ke kalender.
            </p>

            <div className="mt-3 flex items-center gap-2">
              <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700">
                <span className="block truncate">
                  {draft.rootFolderPath || 'Belum memilih root folder'}
                </span>
              </div>
              <button
                type="button"
                onClick={handlePickRootFolder}
                className="shrink-0 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                Pilih Folder
              </button>
              {draft.rootFolderPath && (
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, rootFolderPath: '' }))}
                  className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                >
                  Hapus
                </button>
              )}
            </div>
          </section>

          {/* 2. Platform Management */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
              <Tag className="h-4 w-4 text-indigo-600" />
              <span>Daftar Platform &amp; File Caption (.txt)</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Chrono otomatis mencocokkan nama file <code className="font-mono">.txt</code> di
              folder konten ke masing-masing platform di bawah ini.
            </p>

            {/* Existing Platforms */}
            <div className="mt-3 space-y-2">
              {draft.platforms.map((platform) => (
                <div
                  key={platform.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: platform.color }}
                    />
                    <span className="text-xs font-semibold text-slate-800">{platform.name}</span>
                    {platform.isDefault && (
                      <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        Default
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600">
                      {platform.captionFileName}
                    </span>
                    {!platform.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleRemovePlatform(platform.id)}
                        title="Hapus platform custom"
                        className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Add Custom Platform */}
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-3.5">
              <div className="text-xs font-semibold text-slate-700">Tambah Platform Custom</div>
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={newPlatformName}
                  onChange={(e) => handleNewNameChange(e.target.value)}
                  placeholder="Nama platform (misal: Facebook)"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
                <input
                  type="text"
                  value={newCaptionFile}
                  onChange={(e) => setNewCaptionFile(e.target.value)}
                  placeholder="File caption (misal: fb.txt)"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="mr-1 text-[11px] font-medium text-slate-500">Warna:</span>
                  {COLOR_PRESETS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setNewPlatformColor(color)}
                      className={`h-5 w-5 rounded-full transition ${
                        newPlatformColor === color
                          ? 'scale-110 ring-2 ring-indigo-500 ring-offset-2'
                          : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: color }}
                      aria-label={`Pilih warna ${color}`}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleAddCustomPlatform}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah</span>
                </button>
              </div>

              {platformError && (
                <p className="mt-2 text-[11px] font-medium text-rose-600">{platformError}</p>
              )}
            </div>
          </section>

          {/* 3. Notifications & Windows Background */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                <Bell className="h-4 w-4 text-indigo-600" />
                <span>Pengingat &amp; Background Windows</span>
              </div>
              <button
                type="button"
                onClick={onTestNotification}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
              >
                <Send className="h-3 w-3" />
                <span>Tes Notifikasi</span>
              </button>
            </div>

            <div className="mt-3.5 space-y-3">
              {/* Reminder minutes before */}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-700">
                  Ingatkan Sebelum Jam Posting
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {REMINDER_OPTIONS.map((opt) => {
                    const active = draft.reminderMinutesBefore === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, reminderMinutesBefore: opt.value }))
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2 pt-1">
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      Ingatkan tepat saat jam posting tiba
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Notifikasi Windows muncul saat waktu tayang dimulai
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.remindOnTime}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, remindOnTime: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Monitor className="h-4 w-4 text-slate-500" />
                    <div>
                      <div className="text-xs font-semibold text-slate-800">
                        Minimize ke System Tray saat ditutup
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Chrono tetap berjalan ringan di background agar pengingat tetap aktif
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.minimizeToTray}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, minimizeToTray: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      Jalankan otomatis saat Windows menyala
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Aktif di versi installer/portable (.exe) dan langsung masuk ke tray
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.autoStartWindows}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, autoStartWindows: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
