import {
  Bell,
  CalendarCheck,
  FileText,
  Film,
  FolderSearch,
  Image as ImageIcon,
  Trash2,
  X
} from 'lucide-react'
import React, { useEffect, useRef, useState } from 'react'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import {
  AutoSchedulePerDay,
  ContentPost,
  DetectedPlatformCaption,
  PlatformConfig,
  PlatformPostEntry,
  PostStatus,
  ScannedFolderData
} from '../../types'
import {
  findNextAvailableSlots,
  getFileName,
  normalizeSlots,
  toDateTimeLocalValue,
  toMediaUrl
} from '../../utils/media'

interface PostFormModalProps {
  isOpen: boolean
  editingPost: ContentPost | null
  initialFolderData?: ScannedFolderData | null
  defaultDate?: Date | null
  posts: ContentPost[]
  autoScheduleSlots: string[]
  autoScheduleActiveSlots: string[]
  autoSchedulePerDay: AutoSchedulePerDay
  platforms: PlatformConfig[]
  onClose: () => void
  onSave: (post: ContentPost) => Promise<void>
  onDelete?: (postId: string) => Promise<void>
}

const STATUS_CHOICES: Array<{ value: PostStatus; label: string; activeClass: string }> = [
  {
    value: 'draft',
    label: 'Draft',
    activeClass: 'border-[#E2C86B] bg-[#FEF9C3] text-[#854D0E]'
  },
  {
    value: 'ready',
    label: 'Ready',
    activeClass: 'border-[#AFC6DE] bg-[#EEF4FA] text-[#1E3A5F]'
  },
  {
    value: 'posted',
    label: 'Posted',
    activeClass: 'border-[#9AD0AC] bg-[#EAF7EE] text-[#166534]'
  }
]

export function PostFormModal({
  isOpen,
  editingPost,
  initialFolderData,
  defaultDate,
  posts,
  autoScheduleSlots,
  autoScheduleActiveSlots,
  autoSchedulePerDay,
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
  const [formError, setFormError] = useState('')

  const [folderPath, setFolderPath] = useState<string | undefined>(undefined)
  const [videoPath, setVideoPath] = useState<string | undefined>(undefined)
  const [thumbnailPath, setThumbnailPath] = useState<string | undefined>(undefined)
  const [detectedCaptions, setDetectedCaptions] = useState<
    Record<string, DetectedPlatformCaption>
  >({})

  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)
  const modalRef = useRef<HTMLDivElement | null>(null)

  useFocusTrap(modalRef, isOpen, onClose)

  const applyScannedFolder = (scanned: ScannedFolderData, replaceTitleIfEmpty: boolean): void => {
    setFolderPath(scanned.folderPath)
    if (scanned.videoPath) setVideoPath(scanned.videoPath)
    if (scanned.thumbnailPath) setThumbnailPath(scanned.thumbnailPath)
    setDetectedCaptions(scanned.detectedCaptions)

    const cleanTitle = scanned.folderName
      .replace(/^\d{4}-\d{2}-\d{2}[_\-\s]+/, '')
      .replace(/[_-]+/g, ' ')
      .trim()

    if (replaceTitleIfEmpty) {
      setTitle((prev) => (prev.trim() ? prev : scanned.meta?.title || cleanTitle || scanned.folderName))
    }

    if (scanned.meta?.notes) {
      setNotes((prev) => (prev.trim() ? prev : scanned.meta?.notes || ''))
    }

    const metaPlatforms = scanned.meta?.platforms || []
    const detectedIds = Object.keys(scanned.detectedCaptions)
    if (metaPlatforms.length > 0) {
      const nextMap: Record<string, boolean> = {}
      for (const p of platforms) {
        const stem = p.captionFileName.replace(/\.[^.]+$/, '').toLowerCase()
        nextMap[p.id] =
          metaPlatforms.includes(p.id.toLowerCase()) ||
          metaPlatforms.includes(p.name.toLowerCase()) ||
          metaPlatforms.includes(stem)
      }
      setSelectedPlatforms(nextMap)
    } else if (detectedIds.length > 0) {
      const nextMap: Record<string, boolean> = {}
      for (const p of platforms) {
        nextMap[p.id] = Boolean(scanned.detectedCaptions[p.id])
      }
      setSelectedPlatforms(nextMap)
    }
  }

  useEffect(() => {
    if (!isOpen) return

    setConfirmDelete(false)
    setSaving(false)
    setFormError('')
    setDetectedCaptions({})

    if (editingPost) {
      setTitle(editingPost.title)
      setScheduledAtInput(toDateTimeLocalValue(editingPost.scheduledAt))
      setStatus(editingPost.status)
      setReminderEnabled(editingPost.reminderEnabled)
      setNotes(editingPost.notes || '')
      setFolderPath(editingPost.folderPath)
      setVideoPath(editingPost.videoPath)
      setThumbnailPath(editingPost.thumbnailPath)

      const map: Record<string, boolean> = {}
      for (const p of platforms) {
        map[p.id] = Boolean(editingPost.platforms[p.id]?.enabled)
      }
      setSelectedPlatforms(map)
    } else {
      const nextAutoSlot = findNextAvailableSlots(
        posts,
        autoScheduleActiveSlots,
        1,
        new Date(),
        autoSchedulePerDay
      )[0]
      const initialDate = defaultDate ? new Date(defaultDate) : nextAutoSlot || new Date()

      setTitle('')
      setScheduledAtInput(toDateTimeLocalValue(initialDate))
      setStatus('ready')
      setReminderEnabled(true)
      setNotes('')
      setFolderPath(undefined)
      setVideoPath(undefined)
      setThumbnailPath(undefined)

      const map: Record<string, boolean> = {}
      for (const p of platforms) {
        map[p.id] = p.isDefault
      }
      setSelectedPlatforms(map)

      if (initialFolderData) {
        applyScannedFolder(initialFolderData, true)
      }
    }
    if (isOpen) {
      // Dependencies kept focused on modal open context
    }
  }, [
    isOpen,
    editingPost,
    initialFolderData,
    defaultDate,
    platforms,
    posts,
    autoScheduleActiveSlots,
    autoSchedulePerDay
  ])

  if (!isOpen) return null

  const togglePlatform = (id: string): void => {
    setSelectedPlatforms((prev) => ({
      ...prev,
      [id]: !prev[id]
    }))
  }

  const handlePickFolder = async (): Promise<void> => {
    if (!window.api) return
    const picked = await window.api.pickFolder()
    if (!picked) return
    const scanned = await window.api.scanSingleFolder(picked)
    if (scanned) {
      applyScannedFolder(scanned, !editingPost)
    }
  }

  const handlePickVideo = async (): Promise<void> => {
    if (!window.api) return
    const picked = await window.api.pickVideo()
    if (picked) setVideoPath(picked)
  }

  const handlePickThumbnail = async (): Promise<void> => {
    if (!window.api) return
    const picked = await window.api.pickImage()
    if (picked) setThumbnailPath(picked)
  }

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!title.trim()) {
      setFormError('Judul konten wajib diisi.')
      return
    }
    if (!scheduledAtInput) {
      setFormError('Tanggal dan jam posting wajib diisi.')
      return
    }
    setFormError('')

    setSaving(true)
    try {
      const now = new Date().toISOString()
      const scheduledDate = new Date(scheduledAtInput)

      const nextPlatforms: Record<string, PlatformPostEntry> = {}
      for (const p of platforms) {
        const prevEntry = editingPost?.platforms[p.id]
        const scannedCaption = detectedCaptions[p.id]
        nextPlatforms[p.id] = {
          enabled: Boolean(selectedPlatforms[p.id]),
          posted: prevEntry?.posted ?? false,
          postedAt: prevEntry?.postedAt,
          caption: scannedCaption ? scannedCaption.caption : (prevEntry?.caption ?? ''),
          captionFilePath: scannedCaption
            ? scannedCaption.captionFilePath
            : prevEntry?.captionFilePath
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
        folderPath,
        videoPath,
        thumbnailPath,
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

  const normalizedSlots = normalizeSlots([...autoScheduleSlots, ...autoScheduleActiveSlots])

  const handleApplyNextAutoSlot = (): void => {
    const otherPosts = editingPost ? posts.filter((p) => p.id !== editingPost.id) : posts
    const slot = findNextAvailableSlots(
      otherPosts,
      autoScheduleActiveSlots,
      1,
      new Date(),
      autoSchedulePerDay
    )[0]
    if (slot) {
      setScheduledAtInput(toDateTimeLocalValue(slot))
    }
  }

  const handleApplyQuickSlotHour = (slot: string): void => {
    const [h, m] = slot.split(':').map(Number)
    const base = scheduledAtInput ? new Date(scheduledAtInput) : new Date()
    if (Number.isNaN(base.getTime())) return
    base.setHours(h, m, 0, 0)
    setScheduledAtInput(toDateTimeLocalValue(base))
  }

  const detectedCaptionPlatformIds = Object.keys(detectedCaptions)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/35 p-4"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="post-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-control bg-ivory shadow-floating"
      >
        {/* Header */}
        <header className="flex items-center justify-between border-b border-rule px-6 py-4">
          <div>
            <h2 id="post-modal-title" className="font-display text-lg font-bold text-ink">
              {editingPost ? 'Edit Jadwal Konten' : 'Tambah Jadwal Baru'}
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Hubungkan folder konten lokal atau pilih file video dan thumbnail secara manual.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog jadwal"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-control bg-ivory text-ink transition hover:bg-linen"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Form Body */}
        <form onSubmit={handleSubmit} noValidate className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {formError && (
            <div
              role="alert"
              className="rounded-md border border-[#E5A3A3] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]"
            >
              {formError}
            </div>
          )}

          {/* Folder Auto-Scan Strip */}
          <div className="border-b border-rule pb-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-ink">Auto-Deteksi dari Folder Konten</div>
                <p className="mt-0.5 truncate text-xs text-ink-secondary">
                  {folderPath
                    ? folderPath
                    : 'Pilih 1 folder berisi video, thumbnail, dan file caption (.txt).'}
                </p>
              </div>
              <button
                type="button"
                onClick={handlePickFolder}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-ink bg-ink px-3 py-2 text-xs font-semibold text-white transition hover:bg-ink-secondary"
              >
                <FolderSearch className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{folderPath ? 'Ganti Folder' : 'Pilih Folder'}</span>
              </button>
            </div>

            {detectedCaptionPlatformIds.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Caption terdeteksi:
                </span>
                {detectedCaptionPlatformIds.map((id) => {
                  const cap = detectedCaptions[id]
                  return (
                    <span
                      key={id}
                      className="rounded border border-rule bg-paper px-2 py-0.5 font-mono text-[11px] font-medium text-ink"
                    >
                      {getFileName(cap.captionFilePath)}
                    </span>
                  )
                })}
              </div>
            )}
          </div>

          {/* Title */}
          <div>
            <label htmlFor="post-title-input" className="mb-1.5 block text-xs font-bold text-ink">
              Judul Konten <span className="text-vermilion-text">*</span>
            </label>
            <input
              id="post-title-input"
              type="text"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                if (formError) setFormError('')
              }}
              placeholder="Contoh: Tips Editing Cepat di CapCut"
              className="w-full rounded-md border border-control bg-ivory px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-ink"
            />
          </div>

          {/* Date & Time + Status */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="post-schedule-input"
                className="mb-1.5 block text-xs font-bold text-ink"
              >
                Tanggal &amp; Jam Post <span className="text-vermilion-text">*</span>
              </label>
              <input
                id="post-schedule-input"
                type="datetime-local"
                required
                value={scheduledAtInput}
                onChange={(e) => setScheduledAtInput(e.target.value)}
                className="w-full rounded-md border border-control bg-ivory px-3 py-2 font-mono text-sm tabular-nums text-ink focus:border-ink"
              />
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleApplyNextAutoSlot}
                  className="inline-flex items-center gap-1 rounded border border-vermilion-border bg-vermilion-soft px-2 py-0.5 text-[11px] font-semibold text-vermilion-text transition hover:bg-vermilion hover:text-white"
                >
                  <CalendarCheck className="h-3 w-3" aria-hidden="true" />
                  <span>Slot Terdekat</span>
                </button>
                {normalizedSlots.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => handleApplyQuickSlotHour(slot)}
                    className="rounded border border-rule bg-paper px-2 py-0.5 font-mono text-[11px] font-semibold text-ink transition hover:border-ink hover:bg-linen"
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-bold text-ink">Status</span>
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Pilih status">
                {STATUS_CHOICES.map((opt) => {
                  const active = status === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setStatus(opt.value)}
                      className={`rounded-md border px-2 py-2 text-xs font-semibold transition ${
                        active
                          ? opt.activeClass
                          : 'border-control bg-ivory text-ink hover:bg-linen'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Local Media File Pickers */}
          <div className="grid grid-cols-1 gap-4 border-y border-rule py-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                  <Film className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                  Video Lokal
                </span>
                {videoPath && (
                  <button
                    type="button"
                    onClick={() => setVideoPath(undefined)}
                    className="text-xs font-semibold text-[#991B1B] hover:underline"
                  >
                    Hapus
                  </button>
                )}
              </div>
              <p className="mt-1 truncate font-mono text-[11px] text-ink-secondary">
                {videoPath ? getFileName(videoPath) : 'Belum dipilih'}
              </p>
              <button
                type="button"
                onClick={handlePickVideo}
                className="mt-2 w-full rounded-md border border-control bg-ivory px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-linen"
              >
                {videoPath ? 'Ganti File Video' : 'Pilih File Video'}
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                  <ImageIcon className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                  Thumbnail
                </span>
                {thumbnailPath && (
                  <button
                    type="button"
                    onClick={() => setThumbnailPath(undefined)}
                    className="text-xs font-semibold text-[#991B1B] hover:underline"
                  >
                    Hapus
                  </button>
                )}
              </div>
              <div className="mt-1 flex items-center gap-2">
                {thumbnailPath && (
                  <img
                    src={toMediaUrl(thumbnailPath)}
                    alt="Preview thumbnail terpilih"
                    width={28}
                    height={28}
                    className="h-7 w-7 shrink-0 rounded border border-rule object-cover"
                  />
                )}
                <p className="truncate font-mono text-[11px] text-ink-secondary">
                  {thumbnailPath ? getFileName(thumbnailPath) : 'Belum dipilih'}
                </p>
              </div>
              <button
                type="button"
                onClick={handlePickThumbnail}
                className="mt-2 w-full rounded-md border border-control bg-ivory px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-linen"
              >
                {thumbnailPath ? 'Ganti Thumbnail' : 'Pilih Thumbnail'}
              </button>
            </div>
          </div>

          {/* Platforms */}
          <div>
            <span className="mb-1.5 block text-xs font-bold text-ink">Target Platform</span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Pilih target platform">
              {platforms.map((platform) => {
                const active = Boolean(selectedPlatforms[platform.id])
                return (
                  <button
                    key={platform.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => togglePlatform(platform.id)}
                    className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-ink bg-ink text-white'
                        : 'border-control bg-ivory text-ink hover:bg-linen'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: active ? '#FFFFFF' : platform.color }}
                    />
                    <span>{platform.name}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label htmlFor="post-notes-input" className="mb-1.5 block text-xs font-bold text-ink">
              Catatan Singkat <span className="font-normal text-ink-secondary">(Opsional)</span>
            </label>
            <textarea
              id="post-notes-input"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Misal: pakai sound tertentu atau pin komentar CTA"
              className="w-full resize-none rounded-md border border-control bg-ivory px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-ink"
            />
          </div>

          {/* Reminder Checkbox */}
          <label
            htmlFor="post-reminder-checkbox"
            className="flex items-center justify-between border-t border-rule pt-4"
          >
            <div className="flex items-center gap-2.5">
              <Bell className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
              <div>
                <div className="text-xs font-bold text-ink">Notifikasi Pengingat</div>
                <div className="text-xs text-ink-secondary">
                  Kirim pengingat Windows sebelum dan tepat saat jam posting
                </div>
              </div>
            </div>
            <input
              id="post-reminder-checkbox"
              type="checkbox"
              checked={reminderEnabled}
              onChange={(e) => setReminderEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-control accent-vermilion"
            />
          </label>

          {/* Footer Actions */}
          <footer className="flex items-center justify-between border-t border-rule pt-4">
            {editingPost && onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDelete}
                    className="rounded-md bg-[#991B1B] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#7F1D1D]"
                  >
                    Ya, Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-md border border-control bg-ivory px-3 py-2 text-xs font-semibold text-ink hover:bg-linen"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-[#991B1B] transition hover:bg-[#FEF2F2]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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
                className="rounded-md border border-control bg-ivory px-4 py-2 text-xs font-semibold text-ink transition hover:bg-linen"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-vermilion px-4 py-2 text-xs font-semibold text-white transition hover:bg-vermilion-hover disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : editingPost ? 'Simpan Perubahan' : 'Simpan Jadwal'}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  )
}
