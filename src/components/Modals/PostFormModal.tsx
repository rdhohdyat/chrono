import { Bell, CalendarClock, Trash2, X } from 'lucide-react'
import React, { useEffect, useState } from 'react'
import { ContentPost, PlatformConfig, PlatformPostEntry, PostStatus } from '../../types'
import { toDateTimeLocalValue } from '../../utils/media'

interface PostFormModalProps {
  isOpen: boolean
  editingPost: ContentPost | null
  defaultDate?: Date | null
  platforms: PlatformConfig[]
  onClose: () => void
  onSave: (post: ContentPost) => Promise<void>
  onDelete?: (postId: string) => Promise<void>
}

const STATUS_CHOICES: Array<{ value: PostStatus; label: string; activeClass: string }> = [
  {
    value: 'draft',
    label: 'Draft',
    activeClass: 'border-amber-400 bg-amber-50 text-amber-800'
  },
  {
    value: 'ready',
    label: 'Ready',
    activeClass: 'border-indigo-500 bg-indigo-50 text-indigo-800'
  },
  {
    value: 'posted',
    label: 'Posted',
    activeClass: 'border-emerald-500 bg-emerald-50 text-emerald-800'
  }
]

export function PostFormModal({
  isOpen,
  editingPost,
  defaultDate,
  platforms,
  onClose,
  onSave,
  onDelete
}: PostFormModalProps) {
  const [title, setTitle] = useState('')
  const [scheduledAtInput, setScheduledAtInput] = useState('')
  const [status, setStatus] = useState<PostStatus>('ready')
  const [selectedPlatforms, setSelectedPlatforms] = useState<Record<string, boolean>>({})
  const [reminderEnabled, setReminderEnabled] = useState(true)
  const [notes, setNotes] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isOpen) return

    setConfirmDelete(false)
    setSaving(false)

    if (editingPost) {
      setTitle(editingPost.title)
      setScheduledAtInput(toDateTimeLocalValue(editingPost.scheduledAt))
      setStatus(editingPost.status)
      setReminderEnabled(editingPost.reminderEnabled)
      setNotes(editingPost.notes || '')

      const map: Record<string, boolean> = {}
      for (const p of platforms) {
        map[p.id] = Boolean(editingPost.platforms[p.id]?.enabled)
      }
      setSelectedPlatforms(map)
    } else {
      const initialDate = defaultDate ? new Date(defaultDate) : new Date()
      if (!defaultDate) {
        initialDate.setMinutes(0, 0, 0)
        initialDate.setHours(initialDate.getHours() + 1)
      }

      setTitle('')
      setScheduledAtInput(toDateTimeLocalValue(initialDate))
      setStatus('ready')
      setReminderEnabled(true)
      setNotes('')

      const map: Record<string, boolean> = {}
      for (const p of platforms) {
        map[p.id] = p.isDefault
      }
      setSelectedPlatforms(map)
    }
  }, [isOpen, editingPost, defaultDate, platforms])

  if (!isOpen) return null

  const togglePlatform = (id: string): void => {
    setSelectedPlatforms((prev) => ({
      ...prev,
      [id]: !prev[id]
    }))
  }

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!title.trim() || !scheduledAtInput) return

    setSaving(true)
    try {
      const now = new Date().toISOString()
      const scheduledDate = new Date(scheduledAtInput)

      const nextPlatforms: Record<string, PlatformPostEntry> = {}
      for (const p of platforms) {
        const prevEntry = editingPost?.platforms[p.id]
        nextPlatforms[p.id] = {
          enabled: Boolean(selectedPlatforms[p.id]),
          posted: prevEntry?.posted ?? false,
          postedAt: prevEntry?.postedAt,
          caption: prevEntry?.caption ?? '',
          captionFilePath: prevEntry?.captionFilePath
        }
      }

      const payload: ContentPost = {
        ...(editingPost || {
          id: crypto.randomUUID(),
          createdAt: now
        }),
        title: title.trim(),
        scheduledAt: scheduledDate.toISOString(),
        status,
        platforms: nextPlatforms,
        reminderEnabled,
        notes: notes.trim() || undefined,
        updatedAt: now
      }

      await onSave(payload)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (): Promise<void> => {
    if (!editingPost || !onDelete) return
    setSaving(true)
    try {
      await onDelete(editingPost.id)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-modal">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <CalendarClock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {editingPost ? 'Edit Jadwal Konten' : 'Tambah Jadwal Baru'}
              </h2>
              <p className="text-xs text-slate-500">
                Atur judul, tanggal/jam posting, status, dan target platform.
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {/* Title */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Judul Konten <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Tips Editing Cepat di CapCut"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          {/* Date & Time + Status */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Tanggal &amp; Jam Post <span className="text-rose-500">*</span>
              </label>
              <input
                type="datetime-local"
                required
                value={scheduledAtInput}
                onChange={(e) => setScheduledAtInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Status</label>
              <div className="grid grid-cols-3 gap-1.5">
                {STATUS_CHOICES.map((opt) => {
                  const active = status === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setStatus(opt.value)}
                      className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                        active
                          ? opt.activeClass
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Platforms */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Target Platform (Multi-Platform)
            </label>
            <div className="flex flex-wrap gap-2">
              {platforms.map((platform) => {
                const active = Boolean(selectedPlatforms[platform.id])
                return (
                  <button
                    key={platform.id}
                    type="button"
                    onClick={() => togglePlatform(platform.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? 'border-indigo-500 bg-indigo-50/70 text-slate-900 shadow-soft'
                        : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: platform.color }}
                    />
                    <span>{platform.name}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Catatan Singkat <span className="font-normal text-slate-400">(Opsional)</span>
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Misal: pakai sound trending X, pin komentar CTA..."
              className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          {/* Reminder Toggle */}
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <Bell className="h-4 w-4 text-indigo-600" />
              <div>
                <div className="text-xs font-semibold text-slate-800">Notifikasi Pengingat</div>
                <div className="text-[11px] text-slate-500">
                  Ingatkan 15 menit sebelum dan tepat saat jam posting
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={reminderEnabled}
              onChange={(e) => setReminderEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
          </label>

          {/* Footer Actions */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            {editingPost && onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDelete}
                    className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rose-700"
                  >
                    Ya, Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus</span>
                </button>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || !title.trim()}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : editingPost ? 'Simpan Perubahan' : 'Simpan Jadwal'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
