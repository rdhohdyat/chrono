import { Check, ClipboardCheck, Clock, Copy, Plus, Send, Trash2, X } from 'lucide-react'
import React, { useEffect, useRef, useState } from 'react'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { AppSettings, AutoSchedulePerDay, PlatformConfig } from '../../types'
import {
  buildAiFolderSpecPrompt,
  getSlotPeriodHint,
  normalizeSlots,
  resolveEffectiveAutoScheduleSlots
} from '../../utils/media'

interface SettingsModalProps {
  isOpen: boolean
  settings: AppSettings
  onClose: () => void
  onSave: (settings: AppSettings) => Promise<void>
  onTestNotification: () => Promise<void>
}

const COLOR_PRESETS = [
  { hex: '#1C1917', name: 'Charcoal' },
  { hex: '#B53820', name: 'Vermilion' },
  { hex: '#1E3A5F', name: 'Navy' },
  { hex: '#166534', name: 'Forest' },
  { hex: '#854D0E', name: 'Ochre' },
  { hex: '#9D174D', name: 'Berry' },
  { hex: '#0F766E', name: 'Teal' },
  { hex: '#5B21B6', name: 'Plum' }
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

  const [newPlatformName, setNewPlatformName] = useState('')
  const [newCaptionFile, setNewCaptionFile] = useState('')
  const [newPlatformColor, setNewPlatformColor] = useState('#1E3A5F')
  const [platformError, setPlatformError] = useState('')

  const [newSlotTime, setNewSlotTime] = useState('20:00')
  const [slotError, setSlotError] = useState('')
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const modalRef = useRef<HTMLDivElement | null>(null)

  useFocusTrap(modalRef, isOpen, onClose)

  useEffect(() => {
    if (!isOpen) return
    const normalizedPresets = normalizeSlots(settings.autoScheduleSlots || ['14:00', '18:00'])
    const perDay: AutoSchedulePerDay = settings.autoSchedulePerDay === 2 ? 2 : 1
    const activeSlots = resolveEffectiveAutoScheduleSlots(
      normalizedPresets,
      settings.autoScheduleActiveSlots,
      perDay
    )
    setDraft({
      ...settings,
      platforms: settings.platforms.map((p) => ({ ...p })),
      autoScheduleSlots: normalizedPresets,
      autoSchedulePerDay: perDay,
      autoScheduleActiveSlots: activeSlots
    })
    setNewPlatformName('')
    setNewCaptionFile('')
    setNewPlatformColor('#1E3A5F')
    setPlatformError('')
    setNewSlotTime('20:00')
    setSlotError('')
    setCopiedPrompt(false)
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

  const handleCopyAiSpecPrompt = async (): Promise<void> => {
    const promptText = buildAiFolderSpecPrompt(draft.rootFolderPath, draft.platforms)
    if (window.api) {
      await window.api.copyText(promptText)
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(promptText)
    }
    setCopiedPrompt(true)
    setTimeout(() => setCopiedPrompt(false), 2000)
  }

  const handleNewNameChange = (name: string): void => {
    setNewPlatformName(name)
    setPlatformError('')
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    setNewCaptionFile(slug ? `${slug}.txt` : '')
  }

  const handleAddCustomPlatform = (): void => {
    const trimmedName = newPlatformName.trim()
    if (!trimmedName) {
      setPlatformError('Nama platform wajib diisi.')
      return
    }

    const baseId = trimmedName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')

    const id = baseId || `custom_${Date.now()}`
    if (draft.platforms.some((p) => p.id === id)) {
      setPlatformError('Platform dengan nama serupa sudah ada.')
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

  const handleChangePerDay = (perDay: AutoSchedulePerDay): void => {
    setDraft((prev) => {
      const nextActive = resolveEffectiveAutoScheduleSlots(
        prev.autoScheduleSlots,
        prev.autoScheduleActiveSlots,
        perDay
      )
      const nextSlots = normalizeSlots([...prev.autoScheduleSlots, ...nextActive])
      return {
        ...prev,
        autoSchedulePerDay: perDay,
        autoScheduleSlots: nextSlots,
        autoScheduleActiveSlots: nextActive
      }
    })
    setSlotError('')
  }

  const handleSelectActiveSlot = (slot: string): void => {
    setDraft((prev) => {
      if (prev.autoSchedulePerDay === 1) {
        return {
          ...prev,
          autoScheduleActiveSlots: [slot]
        }
      }
      const current = resolveEffectiveAutoScheduleSlots(
        prev.autoScheduleSlots,
        prev.autoScheduleActiveSlots,
        2
      )
      if (current.includes(slot)) {
        return prev
      }
      const nextActive = [current[current.length - 1], slot].sort()
      return {
        ...prev,
        autoScheduleActiveSlots: nextActive
      }
    })
    setSlotError('')
  }

  const handleAddSlot = (): void => {
    if (!newSlotTime) {
      setSlotError('Pilih jam terlebih dahulu.')
      return
    }
    if (draft.autoScheduleSlots.includes(newSlotTime)) {
      setSlotError(`Slot jam ${newSlotTime} sudah ada.`)
      return
    }
    setDraft((prev) => {
      const nextSlots = normalizeSlots([...prev.autoScheduleSlots, newSlotTime])
      const nextActive =
        prev.autoSchedulePerDay === 1
          ? [newSlotTime]
          : [prev.autoScheduleActiveSlots[prev.autoScheduleActiveSlots.length - 1] || nextSlots[0], newSlotTime]
              .filter((v, i, arr) => arr.indexOf(v) === i)
              .sort()
      return {
        ...prev,
        autoScheduleSlots: nextSlots,
        autoScheduleActiveSlots: resolveEffectiveAutoScheduleSlots(
          nextSlots,
          nextActive,
          prev.autoSchedulePerDay
        )
      }
    })
    setSlotError('')
  }

  const handleRemoveSlot = (slot: string): void => {
    const minRequired = draft.autoSchedulePerDay === 2 ? 2 : 1
    if (draft.autoScheduleSlots.length <= minRequired) {
      setSlotError(
        draft.autoSchedulePerDay === 2
          ? 'Mode 2 video/hari membutuhkan minimal 2 slot jam.'
          : 'Minimal harus ada 1 slot jam jadwal otomatis.'
      )
      return
    }
    setDraft((prev) => {
      const nextSlots = prev.autoScheduleSlots.filter((s) => s !== slot)
      const remainingActive = prev.autoScheduleActiveSlots.filter((s) => s !== slot)
      return {
        ...prev,
        autoScheduleSlots: nextSlots,
        autoScheduleActiveSlots: resolveEffectiveAutoScheduleSlots(
          nextSlots,
          remainingActive,
          prev.autoSchedulePerDay
        )
      }
    })
    setSlotError('')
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/35 p-4"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-control bg-ivory shadow-floating"
      >
        {/* Header */}
        <header className="flex items-center justify-between border-b border-rule px-6 py-4">
          <div>
            <h2 id="settings-modal-title" className="font-display text-lg font-bold text-ink">
              Pengaturan Chrono
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Root folder auto-scan, platform custom, notifikasi, dan system tray.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog pengaturan"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-control bg-ivory text-ink transition hover:bg-linen"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Form (flattened with hairline section rules) */}
        <form onSubmit={handleSubmit} className="flex-1 divide-y divide-rule overflow-y-auto px-6">
          {/* 1. Root Folder */}
          <section className="py-5" aria-labelledby="settings-root-heading">
            <h3 id="settings-root-heading" className="text-xs font-bold tracking-wide text-ink">
              Root Folder Konten (Inbox Auto-Scan)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Subfolder di dalam folder ini yang belum dijadwalkan akan otomatis muncul di tab Inbox
              dan bisa langsung diseret ke kalender.
            </p>

            <div className="mt-3 flex items-center gap-2">
              <div className="min-w-0 flex-1 rounded-md border border-control bg-paper px-3 py-2 font-mono text-xs text-ink">
                <span className="block truncate">
                  {draft.rootFolderPath || 'Belum memilih root folder'}
                </span>
              </div>
              <button
                type="button"
                onClick={handlePickRootFolder}
                className="shrink-0 rounded-md bg-ink px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-ink-secondary"
              >
                Pilih Folder
              </button>
              {draft.rootFolderPath && (
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, rootFolderPath: '' }))}
                  className="shrink-0 rounded-md border border-control bg-ivory px-3 py-2 text-xs font-semibold text-[#991B1B] transition hover:bg-[#FEF2F2]"
                >
                  Hapus
                </button>
              )}
            </div>

            {/* AI Pipeline Prompt Copy + Automation Toggles */}
            <div className="mt-4 divide-y divide-rule border-y border-rule">
              <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <div className="text-xs font-semibold text-ink">
                    Instruksi Struktur Folder untuk AI Renderer
                  </div>
                  <div className="text-xs text-ink-secondary">
                    Salin format folder, file caption (.txt), dan meta.json opsional untuk prompt AI
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyAiSpecPrompt}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                    copiedPrompt
                      ? 'border-[#9AD0AC] bg-[#EAF7EE] text-[#166534]'
                      : 'border-control bg-ivory text-ink hover:bg-linen'
                  }`}
                >
                  {copiedPrompt ? (
                    <>
                      <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Prompt AI</span>
                    </>
                  )}
                </button>
              </div>

              <label
                htmlFor="setting-auto-schedule-new"
                className="flex items-center justify-between gap-4 py-3"
              >
                <div>
                  <div className="text-xs font-semibold text-ink">
                    Jadwalkan otomatis folder baru setelah selesai render
                  </div>
                  <div className="text-xs text-ink-secondary">
                    Folder baru di Root Folder langsung masuk slot kosong terdekat saat ukuran video
                    sudah stabil
                  </div>
                </div>
                <input
                  id="setting-auto-schedule-new"
                  type="checkbox"
                  checked={draft.autoScheduleNewFolders}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, autoScheduleNewFolders: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-control accent-vermilion"
                />
              </label>

              <label
                htmlFor="setting-auto-archive-posted"
                className="flex items-center justify-between gap-4 py-3"
              >
                <div>
                  <div className="text-xs font-semibold text-ink">
                    Arsipkan otomatis ke folder _posted saat status Posted
                  </div>
                  <div className="text-xs text-ink-secondary">
                    Memindahkan folder konten selesai ke _posted/ dan memperbarui semua path agar
                    preview tetap aktif
                  </div>
                </div>
                <input
                  id="setting-auto-archive-posted"
                  type="checkbox"
                  checked={draft.autoArchiveOnPosted}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, autoArchiveOnPosted: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-control accent-vermilion"
                />
              </label>
            </div>
          </section>

          {/* 2. Auto-Schedule Time Slots */}
          <section className="py-5" aria-labelledby="settings-slots-heading">
            <h3 id="settings-slots-heading" className="text-xs font-bold tracking-wide text-ink">
              Frekuensi &amp; Slot Jam Jadwal Otomatis
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Pilih mau post 1 video/hari atau 2 video/hari serta jam tayangnya. Berlaku untuk
              tombol Auto di Inbox, auto-schedule folder baru, Form Jadwal, dan drag ke kalender.
            </p>

            {/* Posts per day selector */}
            <div className="mt-3">
              <p className="mb-1.5 text-[11px] font-semibold text-ink-secondary">
                Target Post Harian
              </p>
              <div
                className="grid max-w-sm grid-cols-2 gap-2"
                role="group"
                aria-label="Frekuensi auto-schedule per hari"
              >
                <button
                  type="button"
                  aria-pressed={draft.autoSchedulePerDay === 1}
                  onClick={() => handleChangePerDay(1)}
                  className={`rounded-md border px-3 py-2 text-left transition ${
                    draft.autoSchedulePerDay === 1
                      ? 'border-ink bg-ink text-white'
                      : 'border-control bg-ivory text-ink hover:bg-linen'
                  }`}
                >
                  <div className="text-xs font-bold">1 Video / Hari</div>
                  <div
                    className={`mt-0.5 text-[11px] ${
                      draft.autoSchedulePerDay === 1 ? 'text-white/80' : 'text-ink-secondary'
                    }`}
                  >
                    1 post di jam pilihan
                  </div>
                </button>
                <button
                  type="button"
                  aria-pressed={draft.autoSchedulePerDay === 2}
                  onClick={() => handleChangePerDay(2)}
                  className={`rounded-md border px-3 py-2 text-left transition ${
                    draft.autoSchedulePerDay === 2
                      ? 'border-ink bg-ink text-white'
                      : 'border-control bg-ivory text-ink hover:bg-linen'
                  }`}
                >
                  <div className="text-xs font-bold">2 Video / Hari</div>
                  <div
                    className={`mt-0.5 text-[11px] ${
                      draft.autoSchedulePerDay === 2 ? 'text-white/80' : 'text-ink-secondary'
                    }`}
                  >
                    2 slot jam berbeda per hari
                  </div>
                </button>
              </div>
            </div>

            {/* Preset & Active Slots */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-ink-secondary">
                  {draft.autoSchedulePerDay === 1
                    ? 'Pilih 1 jam aktif untuk auto-schedule'
                    : 'Pilih 2 jam aktif untuk auto-schedule'}
                </span>
                <span className="font-mono text-[11px] font-semibold text-vermilion-text">
                  Aktif: {draft.autoScheduleActiveSlots.join(' & ')}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {draft.autoScheduleSlots.map((slot) => {
                  const isActive = draft.autoScheduleActiveSlots.includes(slot)
                  const period = getSlotPeriodHint(slot)
                  return (
                    <div
                      key={slot}
                      className={`inline-flex items-center rounded-md border transition ${
                        isActive
                          ? 'border-vermilion bg-vermilion-soft text-vermilion-text'
                          : 'border-control bg-paper text-ink'
                      }`}
                    >
                      <button
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => handleSelectActiveSlot(slot)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-xs font-bold"
                      >
                        {isActive ? (
                          <Check className="h-3.5 w-3.5 text-vermilion-text" aria-hidden="true" />
                        ) : (
                          <Clock className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                        )}
                        <span>{slot}</span>
                        {period && (
                          <span className="font-sans text-[10.5px] font-medium opacity-80">
                            {period}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSlot(slot)}
                        aria-label={`Hapus slot jam ${slot}`}
                        className="mr-1 rounded p-0.5 text-ink-secondary transition hover:bg-linen hover:text-[#991B1B]"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-end gap-2">
              <div>
                <label
                  htmlFor="new-auto-slot-time"
                  className="mb-1 block text-[11px] font-semibold text-ink-secondary"
                >
                  Tambah jam custom
                </label>
                <input
                  id="new-auto-slot-time"
                  type="time"
                  value={newSlotTime}
                  onChange={(e) => {
                    setNewSlotTime(e.target.value)
                    setSlotError('')
                  }}
                  className="rounded-md border border-control bg-ivory px-3 py-1.5 font-mono text-xs text-ink focus:border-ink"
                />
              </div>
              <button
                type="button"
                onClick={handleAddSlot}
                className="inline-flex items-center gap-1 rounded-md bg-ink px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-ink-secondary"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tambah &amp; Pilih</span>
              </button>
            </div>

            {slotError && (
              <p role="alert" className="mt-2 text-xs font-semibold text-[#991B1B]">
                {slotError}
              </p>
            )}
          </section>

          {/* 3. Platform Management */}
          <section className="py-5" aria-labelledby="settings-platforms-heading">
            <h3
              id="settings-platforms-heading"
              className="text-xs font-bold tracking-wide text-ink"
            >
              Daftar Platform &amp; File Caption (.txt)
            </h3>
            <p className="mt-1 text-xs text-ink-secondary">
              Chrono mencocokkan nama file <code className="font-mono">.txt</code> di folder konten
              ke masing-masing platform di bawah ini.
            </p>

            {/* Hairline-divided Platform List */}
            <div className="mt-3 divide-y divide-rule border-y border-rule">
              {draft.platforms.map((platform) => (
                <div
                  key={platform.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: platform.color }}
                    />
                    <span className="text-xs font-semibold text-ink">{platform.name}</span>
                    {platform.isDefault && (
                      <span className="rounded border border-rule bg-paper px-1.5 py-0.5 text-[10.5px] font-medium text-ink-secondary">
                        Default
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-rule bg-paper px-2 py-0.5 font-mono text-[11px] text-ink">
                      {platform.captionFileName}
                    </span>
                    {!platform.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleRemovePlatform(platform.id)}
                        aria-label={`Hapus platform ${platform.name}`}
                        className="rounded p-1 text-[#991B1B] transition hover:bg-[#FEF2F2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Add Custom Platform */}
            <div className="mt-4 rounded-md border border-dashed border-control bg-paper/60 p-3.5">
              <div className="text-xs font-bold text-ink">Tambah Platform Custom</div>
              <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="custom-platform-name"
                    className="mb-1 block text-[11px] font-semibold text-ink-secondary"
                  >
                    Nama platform
                  </label>
                  <input
                    id="custom-platform-name"
                    type="text"
                    value={newPlatformName}
                    onChange={(e) => handleNewNameChange(e.target.value)}
                    placeholder="Contoh: Facebook"
                    className="w-full rounded-md border border-control bg-ivory px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-ink"
                  />
                </div>
                <div>
                  <label
                    htmlFor="custom-platform-file"
                    className="mb-1 block text-[11px] font-semibold text-ink-secondary"
                  >
                    Nama file caption
                  </label>
                  <input
                    id="custom-platform-file"
                    type="text"
                    value={newCaptionFile}
                    onChange={(e) => setNewCaptionFile(e.target.value)}
                    placeholder="Contoh: fb.txt"
                    className="w-full rounded-md border border-control bg-ivory px-3 py-1.5 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-ink"
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5" role="group" aria-label="Pilih warna platform">
                  <span className="mr-1 text-xs font-medium text-ink-secondary">Warna:</span>
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      aria-pressed={newPlatformColor === preset.hex}
                      aria-label={`Warna ${preset.name}`}
                      onClick={() => setNewPlatformColor(preset.hex)}
                      className={`h-5 w-5 rounded-full transition ${
                        newPlatformColor === preset.hex
                          ? 'ring-2 ring-ink ring-offset-2 ring-offset-paper'
                          : 'hover:opacity-85'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleAddCustomPlatform}
                  className="inline-flex items-center gap-1 rounded-md bg-ink px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-ink-secondary"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tambah</span>
                </button>
              </div>

              {platformError && (
                <p role="alert" className="mt-2 text-xs font-semibold text-[#991B1B]">
                  {platformError}
                </p>
              )}
            </div>
          </section>

          {/* 3. Notifications & Windows Background */}
          <section className="py-5" aria-labelledby="settings-notif-heading">
            <div className="flex items-center justify-between gap-2">
              <h3 id="settings-notif-heading" className="text-xs font-bold tracking-wide text-ink">
                Pengingat &amp; Background Windows
              </h3>
              <button
                type="button"
                onClick={onTestNotification}
                className="inline-flex items-center gap-1.5 rounded-md border border-control bg-ivory px-2.5 py-1 text-xs font-semibold text-ink transition hover:bg-linen"
              >
                <Send className="h-3 w-3" aria-hidden="true" />
                <span>Tes Notifikasi</span>
              </button>
            </div>

            <div className="mt-3.5 space-y-4">
              <div>
                <p className="mb-1.5 text-xs font-semibold text-ink">Ingatkan Sebelum Jam Posting</p>
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Waktu pengingat sebelum jadwal"
                >
                  {REMINDER_OPTIONS.map((opt) => {
                    const active = draft.reminderMinutesBefore === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, reminderMinutesBefore: opt.value }))
                        }
                        className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'border-ink bg-ink text-white'
                            : 'border-control bg-ivory text-ink hover:bg-linen'
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="divide-y divide-rule border-y border-rule">
                <label
                  htmlFor="setting-remind-ontime"
                  className="flex items-center justify-between gap-4 py-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-ink">
                      Ingatkan tepat saat jam posting tiba
                    </div>
                    <div className="text-xs text-ink-secondary">
                      Notifikasi Windows muncul saat waktu tayang dimulai
                    </div>
                  </div>
                  <input
                    id="setting-remind-ontime"
                    type="checkbox"
                    checked={draft.remindOnTime}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, remindOnTime: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-control accent-vermilion"
                  />
                </label>

                <label
                  htmlFor="setting-minimize-tray"
                  className="flex items-center justify-between gap-4 py-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-ink">
                      Minimize ke System Tray saat jendela ditutup
                    </div>
                    <div className="text-xs text-ink-secondary">
                      Chrono tetap aktif di background agar pengingat jadwal terus berjalan
                    </div>
                  </div>
                  <input
                    id="setting-minimize-tray"
                    type="checkbox"
                    checked={draft.minimizeToTray}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, minimizeToTray: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-control accent-vermilion"
                  />
                </label>

                <label
                  htmlFor="setting-autostart-win"
                  className="flex items-center justify-between gap-4 py-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-ink">
                      Jalankan otomatis saat Windows menyala
                    </div>
                    <div className="text-xs text-ink-secondary">
                      Aktif pada versi aplikasi terpasang (.exe) dan langsung masuk ke tray
                    </div>
                  </div>
                  <input
                    id="setting-autostart-win"
                    type="checkbox"
                    checked={draft.autoStartWindows}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, autoStartWindows: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-control accent-vermilion"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Footer */}
          <footer className="flex items-center justify-end gap-2 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-control bg-ivory px-4 py-2 text-xs font-semibold text-ink transition hover:bg-linen"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-vermilion px-5 py-2 text-xs font-semibold text-white transition hover:bg-vermilion-hover disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  )
}
