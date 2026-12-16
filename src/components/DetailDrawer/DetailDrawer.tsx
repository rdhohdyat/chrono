import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Maximize2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X
} from 'lucide-react'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { ContentPost, FileCheckResult, PlatformConfig, PostStatus } from '../../types'
import {
  countHashtags,
  formatDateTimeID,
  getFileName,
  getStatusMeta,
  toMediaUrl
} from '../../utils/media'

interface DetailDrawerProps {
  post: ContentPost | null
  platforms: PlatformConfig[]
  onClose: () => void
  onEdit: (post: ContentPost) => void
  onUpdatePost: (post: ContentPost, silent?: boolean) => Promise<void>
  onDeletePost: (postId: string) => Promise<void>
  onPostSynced: (post: ContentPost) => void
  onToast: (text: string, tone?: 'success' | 'info') => void
}

const STATUS_LIST: PostStatus[] = ['draft', 'ready', 'posted']

const formatDuration = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function DetailDrawer({
  post,
  platforms,
  onClose,
  onEdit,
  onUpdatePost,
  onDeletePost,
  onPostSynced,
  onToast
}: DetailDrawerProps) {
  const [activePlatformId, setActivePlatformId] = useState<string>('')
  const [captionDraft, setCaptionDraft] = useState<string>('')
  const [syncState, setSyncState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [copied, setCopied] = useState(false)
  const [showCopyFromMenu, setShowCopyFromMenu] = useState(false)
  const [showAddPlatformMenu, setShowAddPlatformMenu] = useState(false)
  const [showThumbnailLightbox, setShowThumbnailLightbox] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const [fileStatus, setFileStatus] = useState<FileCheckResult>({
    folderExists: true,
    videoExists: true,
    thumbnailExists: true
  })
  const [mediaCacheKey, setMediaCacheKey] = useState<number>(Date.now())
  const [videoMeta, setVideoMeta] = useState<{
    width: number
    height: number
    duration: number
  } | null>(null)
  const [videoError, setVideoError] = useState(false)

  const drawerRef = useRef<HTMLElement | null>(null)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestPostIdRef = useRef<string | null>(null)

  useFocusTrap(drawerRef, Boolean(post), onClose, showThumbnailLightbox)

  // Close lightbox with Escape when open
  useEffect(() => {
    if (!showThumbnailLightbox) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setShowThumbnailLightbox(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [showThumbnailLightbox])

  const persistCaptionNow = useCallback(
    async (targetPostId: string, targetPlatformId: string, text: string) => {
      if (!window.api) return
      setSyncState('saving')
      try {
        const updated = await window.api.writePlatformCaption({
          postId: targetPostId,
          platformId: targetPlatformId,
          caption: text
        })
        if (updated) {
          onPostSynced(updated)
          setSyncState('saved')
        }
      } catch (err) {
        console.error('[DetailDrawer] Failed saving caption:', err)
        setSyncState('idle')
      }
    },
    [onPostSynced]
  )

  useEffect(() => {
    if (!post) {
      latestPostIdRef.current = null
      return
    }

    const isNewPost = latestPostIdRef.current !== post.id
    latestPostIdRef.current = post.id

    if (isNewPost) {
      setConfirmDelete(false)
      setShowCopyFromMenu(false)
      setShowAddPlatformMenu(false)
      setShowThumbnailLightbox(false)
      setVideoMeta(null)
      setVideoError(false)
      setSyncState('idle')
      setMediaCacheKey(Date.now())

      const enabledList = platforms.filter((p) => post.platforms[p.id]?.enabled)
      const firstId = enabledList[0]?.id || platforms[0]?.id || ''
      setActivePlatformId(firstId)
      setCaptionDraft(post.platforms[firstId]?.caption || '')

      const hydrateFromDisk = async (): Promise<void> => {
        if (!window.api) return
        try {
          const [synced, checked] = await Promise.all([
            window.api.syncPostCaptions(post.id),
            window.api.checkPostFiles(post)
          ])
          setFileStatus(checked)
          if (synced) {
            onPostSynced(synced)
            if (firstId) {
              setCaptionDraft(synced.platforms[firstId]?.caption || '')
            }
          }
        } catch (err) {
          console.error('[DetailDrawer] Disk hydration failed:', err)
        }
      }

      hydrateFromDisk()
    }
  }, [post, platforms, onPostSynced])

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    }
  }, [])

  if (!post) return null

  const enabledPlatforms = platforms.filter((p) => post.platforms[p.id]?.enabled)
  const disabledPlatforms = platforms.filter((p) => !post.platforms[p.id]?.enabled)
  const activePlatform =
    platforms.find((p) => p.id === activePlatformId) || enabledPlatforms[0] || platforms[0]
  const activeEntry = activePlatform ? post.platforms[activePlatform.id] : undefined

  const postedCount = enabledPlatforms.filter((p) => post.platforms[p.id]?.posted).length
  const videoUrl =
    post.videoPath && fileStatus.videoExists ? toMediaUrl(post.videoPath, mediaCacheKey) : ''
  const thumbUrl =
    post.thumbnailPath && fileStatus.thumbnailExists
      ? toMediaUrl(post.thumbnailPath, mediaCacheKey)
      : ''

  const aspectBadge = (() => {
    if (!videoMeta) return null
    const { width, height } = videoMeta
    if (height > width) return `9:16 Vertikal (${width}x${height})`
    if (width > height) return `16:9 Horizontal (${width}x${height})`
    return `1:1 Persegi (${width}x${height})`
  })()

  const handleSwitchPlatformTab = async (nextId: string): Promise<void> => {
    if (nextId === activePlatformId) return
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
      if (activePlatform) {
        await persistCaptionNow(post.id, activePlatform.id, captionDraft)
      }
    }
    setActivePlatformId(nextId)
    setCaptionDraft(post.platforms[nextId]?.caption || '')
    setSyncState('idle')
    setShowCopyFromMenu(false)
  }

  const handlePlatformTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ): void => {
    if (enabledPlatforms.length <= 1) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      const delta = e.key === 'ArrowRight' ? 1 : -1
      const nextIdx = (index + delta + enabledPlatforms.length) % enabledPlatforms.length
      const nextPlatform = enabledPlatforms[nextIdx]
      if (nextPlatform) {
        handleSwitchPlatformTab(nextPlatform.id)
        const nextBtn = document.getElementById(`caption-tab-${nextPlatform.id}`)
        nextBtn?.focus()
      }
    }
  }

  const handleCaptionChange = (value: string): void => {
    setCaptionDraft(value)
    setSyncState('saving')
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    if (!activePlatform) return

    const currentPostId = post.id
    const currentPlatformId = activePlatform.id
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null
      persistCaptionNow(currentPostId, currentPlatformId, value)
    }, 500)
  }

  const handleCaptionBlur = (): void => {
    if (saveTimerRef.current && activePlatform) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
      persistCaptionNow(post.id, activePlatform.id, captionDraft)
    }
  }

  const handleCopyCaption = async (): Promise<void> => {
    if (!captionDraft) {
      onToast('Caption masih kosong', 'info')
      return
    }
    if (window.api) {
      await window.api.copyText(captionDraft)
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(captionDraft)
    }
    setCopied(true)
    onToast(`Caption ${activePlatform?.name || ''} disalin ke clipboard`)
    setTimeout(() => setCopied(false), 1800)
  }

  const handleCopyFromOtherPlatform = async (sourcePlatformId: string): Promise<void> => {
    const sourceText = post.platforms[sourcePlatformId]?.caption || ''
    setShowCopyFromMenu(false)
    if (!sourceText) {
      onToast('Caption platform sumber masih kosong', 'info')
      return
    }
    setCaptionDraft(sourceText)
    if (activePlatform) {
      await persistCaptionNow(post.id, activePlatform.id, sourceText)
      const sourceName = platforms.find((p) => p.id === sourcePlatformId)?.name || sourcePlatformId
      onToast(`Caption disalin dari ${sourceName}`)
    }
  }

  const handleManualSyncFromDisk = async (): Promise<void> => {
    if (!window.api) return
    const [synced, checked] = await Promise.all([
      window.api.syncPostCaptions(post.id),
      window.api.checkPostFiles(post)
    ])
    setFileStatus(checked)
    if (synced) {
      onPostSynced(synced)
      if (activePlatform) {
        setCaptionDraft(synced.platforms[activePlatform.id]?.caption || '')
      }
      onToast('Caption dan status file dimuat ulang dari folder lokal', 'info')
    }
  }

  const handleTogglePlatformPosted = async (platformId: string): Promise<void> => {
    const prevEntry = post.platforms[platformId]
    if (!prevEntry) return

    const nextPosted = !prevEntry.posted
    const nextPlatforms = {
      ...post.platforms,
      [platformId]: {
        ...prevEntry,
        posted: nextPosted,
        postedAt: nextPosted ? new Date().toISOString() : undefined
      }
    }

    const enabledIds = platforms.filter((p) => nextPlatforms[p.id]?.enabled).map((p) => p.id)
    const allPosted = enabledIds.length > 0 && enabledIds.every((id) => nextPlatforms[id]?.posted)

    let nextStatus: PostStatus = post.status
    if (allPosted) {
      nextStatus = 'posted'
    } else if (post.status === 'posted' && !nextPosted) {
      nextStatus = 'ready'
    }

    const updated: ContentPost = {
      ...post,
      status: nextStatus,
      platforms: nextPlatforms,
      updatedAt: new Date().toISOString()
    }

    await onUpdatePost(updated, true)
    if (allPosted && post.status !== 'posted') {
      onToast('Semua platform selesai. Status diubah ke Posted.')
    }
  }

  const handleAddPlatformToPost = async (platformId: string): Promise<void> => {
    setShowAddPlatformMenu(false)
    const prevEntry = post.platforms[platformId]
    const updated: ContentPost = {
      ...post,
      platforms: {
        ...post.platforms,
        [platformId]: {
          enabled: true,
          posted: prevEntry?.posted ?? false,
          postedAt: prevEntry?.postedAt,
          caption: prevEntry?.caption ?? '',
          captionFilePath: prevEntry?.captionFilePath
        }
      },
      updatedAt: new Date().toISOString()
    }
    await onUpdatePost(updated, true)
    setActivePlatformId(platformId)
    setCaptionDraft(prevEntry?.caption ?? '')
  }

  const handleStatusChange = async (nextStatus: PostStatus): Promise<void> => {
    if (nextStatus === post.status) return
    await onUpdatePost(
      {
        ...post,
        status: nextStatus,
        updatedAt: new Date().toISOString()
      },
      true
    )
    onToast(`Status diubah ke ${getStatusMeta(nextStatus).label}`, 'info')
  }

  const handleRelinkVideo = async (): Promise<void> => {
    if (!window.api) return
    const picked = await window.api.pickVideo()
    if (!picked) return

    const updated: ContentPost = {
      ...post,
      videoPath: picked,
      updatedAt: new Date().toISOString()
    }
    await onUpdatePost(updated, true)
    setVideoError(false)
    setVideoMeta(null)
    setMediaCacheKey(Date.now())
    setFileStatus((prev) => ({ ...prev, videoExists: true }))
    onToast('File video berhasil dihubungkan')
  }

  const handleRelinkThumbnail = async (): Promise<void> => {
    if (!window.api) return
    const picked = await window.api.pickImage()
    if (!picked) return

    const updated: ContentPost = {
      ...post,
      thumbnailPath: picked,
      updatedAt: new Date().toISOString()
    }
    await onUpdatePost(updated, true)
    setMediaCacheKey(Date.now())
    setFileStatus((prev) => ({ ...prev, thumbnailExists: true }))
    onToast('File thumbnail berhasil dihubungkan')
  }

  const handleRelinkFolder = async (): Promise<void> => {
    if (!window.api) return
    const picked = await window.api.pickFolder()
    if (!picked) return
    const scanned = await window.api.scanSingleFolder(picked)
    if (!scanned) return

    const nextPlatforms = { ...post.platforms }
    for (const p of platforms) {
      const detected = scanned.detectedCaptions[p.id]
      if (detected) {
        const prev = nextPlatforms[p.id]
        nextPlatforms[p.id] = {
          enabled: prev?.enabled ?? true,
          posted: prev?.posted ?? false,
          postedAt: prev?.postedAt,
          caption: detected.caption,
          captionFilePath: detected.captionFilePath
        }
      }
    }

    const updated: ContentPost = {
      ...post,
      folderPath: scanned.folderPath,
      videoPath: scanned.videoPath || post.videoPath,
      thumbnailPath: scanned.thumbnailPath || post.thumbnailPath,
      platforms: nextPlatforms,
      updatedAt: new Date().toISOString()
    }

    await onUpdatePost(updated, true)
    setVideoError(false)
    setVideoMeta(null)
    setMediaCacheKey(Date.now())
    const checked = await window.api.checkPostFiles(updated)
    setFileStatus(checked)
    if (activePlatform) {
      setCaptionDraft(updated.platforms[activePlatform.id]?.caption || '')
    }
    onToast('Folder konten dan semua file berhasil dihubungkan ulang')
  }

  const handleOpenExplorer = async (): Promise<void> => {
    if (!window.api) return
    const ok = await window.api.openInExplorer(post.videoPath || post.thumbnailPath, post.folderPath)
    if (!ok) {
      onToast('Folder atau file tidak ditemukan di disk', 'info')
    }
  }

  const handleOpenExternalPlayer = async (): Promise<void> => {
    if (!window.api || !post.videoPath) return
    const ok = await window.api.openExternalPlayer(post.videoPath)
    if (!ok) {
      onToast('Gagal membuka video di player Windows', 'info')
    }
  }

  const hasMissingFiles =
    (Boolean(post.folderPath) && !fileStatus.folderExists) ||
    (Boolean(post.videoPath) && !fileStatus.videoExists) ||
    (Boolean(post.thumbnailPath) && !fileStatus.thumbnailExists)

  const otherPlatformsWithCaption = enabledPlatforms.filter(
    (p) => p.id !== activePlatform?.id && Boolean(post.platforms[p.id]?.caption?.trim())
  )

  return (
    <>
      {/* Solid Scrim (no stacked blur per R-10) */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-30 bg-[#1C1917]/30"
        onClick={onClose}
      />

      {/* Floating Detail Drawer */}
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-post-title"
        className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[600px] flex-col border-l border-control bg-ivory shadow-drawer"
      >
        {/* Sticky Header */}
        <header className="flex items-start justify-between gap-3 border-b border-rule px-6 py-4">
          <div className="min-w-0 flex-1">
            <h2
              id="drawer-post-title"
              className="truncate font-display text-lg font-bold text-ink"
            >
              {post.title}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1.5 font-mono font-medium text-ink">
                <CalendarClock className="h-3.5 w-3.5 text-vermilion-text" aria-hidden="true" />
                {formatDateTimeID(post.scheduledAt)}
              </span>
              {post.reminderEnabled && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary">
                  <Bell className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                  Pengingat aktif
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onEdit(post)}
              aria-label="Edit jadwal dan file konten"
              title="Edit jadwal dan file"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-control bg-ivory text-ink transition hover:bg-linen"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel detail"
              title="Tutup (Esc)"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-control bg-ivory text-ink transition hover:bg-linen"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Status & Explorer Control Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-paper px-6 py-2.5">
          <div className="flex items-center gap-1.5" role="group" aria-label="Ubah status konten">
            {STATUS_LIST.map((st) => {
              const meta = getStatusMeta(st)
              const active = post.status === st
              return (
                <button
                  key={st}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleStatusChange(st)}
                  className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? `${meta.bg} ${meta.text} ${meta.border}`
                      : 'border-transparent text-ink-secondary hover:border-rule hover:bg-ivory hover:text-ink'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: meta.dot }}
                  />
                  <span>{meta.label}</span>
                </button>
              )
            })}
          </div>

          {(post.folderPath || post.videoPath || post.thumbnailPath) && (
            <button
              type="button"
              onClick={handleOpenExplorer}
              className="inline-flex items-center gap-1.5 rounded-md border border-control bg-ivory px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-linen"
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Buka di Explorer</span>
            </button>
          )}
        </div>

        {/* Scrollable Editorial Body (flattened, hairline-divided) */}
        <div className="flex-1 divide-y divide-rule overflow-y-auto px-6">
          {/* Missing File Alert */}
          {hasMissingFiles && (
            <div role="alert" className="py-4">
              <div className="rounded-md border border-[#E2C86B] bg-[#FEF9C3] p-3.5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#854D0E]"
                  />
                  <div className="flex-1 text-xs text-[#854D0E]">
                    <p className="font-bold">File lokal dipindah atau tidak ditemukan</p>
                    <p className="mt-0.5">
                      Hubungkan ulang file atau folder agar preview video dan sinkronisasi caption
                      tetap bekerja.
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {post.folderPath && !fileStatus.folderExists && (
                        <button
                          type="button"
                          onClick={handleRelinkFolder}
                          className="rounded-md bg-ink px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-ink-secondary"
                        >
                          Relink Folder Konten
                        </button>
                      )}
                      {post.videoPath && !fileStatus.videoExists && (
                        <button
                          type="button"
                          onClick={handleRelinkVideo}
                          className="rounded-md bg-ink px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-ink-secondary"
                        >
                          Relink Video
                        </button>
                      )}
                      {post.thumbnailPath && !fileStatus.thumbnailExists && (
                        <button
                          type="button"
                          onClick={handleRelinkThumbnail}
                          className="rounded-md border border-control bg-ivory px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-linen"
                        >
                          Relink Thumbnail
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Video Section */}
          <section className="py-5" aria-labelledby="drawer-video-heading">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 id="drawer-video-heading" className="text-xs font-bold tracking-wide text-ink">
                  Preview Video
                </h3>
                {aspectBadge && (
                  <span className="rounded border border-rule bg-paper px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink-secondary">
                    {aspectBadge}
                    {videoMeta?.duration ? `, ${formatDuration(videoMeta.duration)}` : ''}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {post.videoPath && fileStatus.videoExists && (
                  <button
                    type="button"
                    onClick={handleOpenExternalPlayer}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-ink-secondary transition hover:bg-linen hover:text-ink"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Player Windows</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRelinkVideo}
                  className="text-xs font-semibold text-vermilion-text underline underline-offset-2 hover:text-vermilion-hover"
                >
                  {post.videoPath ? 'Ganti Video' : 'Pilih Video'}
                </button>
              </div>
            </div>

            {videoUrl ? (
              <div className="overflow-hidden rounded-lg border border-rule bg-[#141210]">
                {videoError ? (
                  <div className="flex h-[240px] flex-col items-center justify-center px-6 text-center text-white">
                    <Film className="h-7 w-7 text-[#D6CFC2]" aria-hidden="true" />
                    <p className="mt-2 text-xs font-semibold">
                      Codec video ini tidak didukung langsung di player internal.
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[#D6CFC2]">
                      {getFileName(post.videoPath)}
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenExternalPlayer}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-vermilion px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-vermilion-hover"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Buka di Video Player Windows</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex h-[340px] w-full items-center justify-center bg-[#141210]">
                    <video
                      key={videoUrl}
                      src={videoUrl}
                      controls
                      preload="metadata"
                      poster={thumbUrl || undefined}
                      onLoadedMetadata={(e) => {
                        const v = e.currentTarget
                        setVideoError(false)
                        setVideoMeta({
                          width: v.videoWidth,
                          height: v.videoHeight,
                          duration: v.duration
                        })
                      }}
                      onError={() => setVideoError(true)}
                      className="h-full w-full object-contain"
                    />
                  </div>
                )}
                <div className="border-t border-[#2E2A26] bg-[#1C1917] px-3 py-1.5 font-mono text-[11px] text-[#E7E2D8]">
                  <span className="block truncate">{getFileName(post.videoPath)}</span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleRelinkVideo}
                className="flex w-full flex-col items-center justify-center rounded-md border border-dashed border-control bg-paper/60 px-4 py-7 text-center transition hover:border-ink hover:bg-linen"
              >
                <Film className="h-6 w-6 text-ink-secondary" aria-hidden="true" />
                <span className="mt-2 text-xs font-semibold text-ink">
                  Belum ada file video terhubung
                </span>
                <span className="mt-0.5 text-xs text-ink-secondary">
                  Klik untuk memilih file lokal (.mp4, .mov, .webm, .mkv)
                </span>
              </button>
            )}
          </section>

          {/* Thumbnail Section */}
          <section className="py-5" aria-labelledby="drawer-thumb-heading">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 id="drawer-thumb-heading" className="text-xs font-bold tracking-wide text-ink">
                Thumbnail
              </h3>
              <button
                type="button"
                onClick={handleRelinkThumbnail}
                className="text-xs font-semibold text-vermilion-text underline underline-offset-2 hover:text-vermilion-hover"
              >
                {post.thumbnailPath ? 'Ganti Thumbnail' : 'Pilih Thumbnail'}
              </button>
            </div>

            {thumbUrl ? (
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => setShowThumbnailLightbox(true)}
                  aria-label="Lihat thumbnail dalam ukuran penuh"
                  className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-md border border-control bg-linen"
                >
                  <img
                    src={thumbUrl}
                    alt={`Thumbnail ${post.title}`}
                    width={80}
                    height={80}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-[#1C1917]/0 transition group-hover:bg-[#1C1917]/40">
                    <Maximize2
                      aria-hidden="true"
                      className="h-4 w-4 text-white opacity-0 transition group-hover:opacity-100"
                    />
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-xs font-semibold text-ink">
                    {getFileName(post.thumbnailPath)}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-ink-secondary">{post.thumbnailPath}</p>
                  <button
                    type="button"
                    onClick={() => setShowThumbnailLightbox(true)}
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-ink underline underline-offset-2 hover:text-vermilion-text"
                  >
                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                    <span>Lihat ukuran penuh</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleRelinkThumbnail}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-control bg-paper/60 px-4 py-4 text-xs font-semibold text-ink-secondary transition hover:border-ink hover:bg-linen hover:text-ink"
              >
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                <span>Pilih file thumbnail (.jpg, .png, .webp)</span>
              </button>
            )}
          </section>

          {/* Per-Platform Caption & Checklist Section */}
          <section className="py-5" aria-labelledby="drawer-caption-heading">
            <div className="mb-3 flex items-center justify-between">
              <h3 id="drawer-caption-heading" className="text-xs font-bold tracking-wide text-ink">
                Caption &amp; Checklist Platform
              </h3>
              <span className="font-mono text-xs font-semibold tabular-nums text-ink-secondary">
                {postedCount}/{enabledPlatforms.length} Posted
              </span>
            </div>

            {/* ARIA Platform Tabs */}
            <div className="flex flex-wrap items-center gap-1 border-b border-rule pb-2">
              <div
                role="tablist"
                aria-label="Pilih platform caption"
                className="flex flex-wrap items-center gap-1"
              >
                {enabledPlatforms.map((platform, idx) => {
                  const entry = post.platforms[platform.id]
                  const isActive = activePlatform?.id === platform.id
                  const isPosted = Boolean(entry?.posted)
                  return (
                    <button
                      key={platform.id}
                      id={`caption-tab-${platform.id}`}
                      role="tab"
                      aria-selected={isActive}
                      aria-controls={`caption-panel-${platform.id}`}
                      tabIndex={isActive ? 0 : -1}
                      type="button"
                      onClick={() => handleSwitchPlatformTab(platform.id)}
                      onKeyDown={(e) => handlePlatformTabKeyDown(e, idx)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? 'border-ink bg-ink text-white'
                          : 'border-control bg-ivory text-ink hover:bg-linen'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: isActive ? '#FFFFFF' : platform.color }}
                      />
                      <span>{platform.name}</span>
                      {isPosted && (
                        <CheckCircle2
                          className={`h-3.5 w-3.5 ${isActive ? 'text-[#86EFAC]' : 'text-[#166534]'}`}
                          aria-label="Sudah dipost"
                        />
                      )}
                    </button>
                  )
                })}
              </div>

              {disabledPlatforms.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    aria-expanded={showAddPlatformMenu}
                    onClick={() => setShowAddPlatformMenu((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-md border border-dashed border-control px-2.5 py-1.5 text-xs font-semibold text-ink-secondary transition hover:border-ink hover:bg-linen hover:text-ink"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Platform</span>
                  </button>
                  {showAddPlatformMenu && (
                    <div
                      role="menu"
                      className="absolute left-0 top-full z-20 mt-1 w-44 rounded-md border border-control bg-ivory p-1 shadow-floating"
                    >
                      {disabledPlatforms.map((p) => (
                        <button
                          key={p.id}
                          role="menuitem"
                          type="button"
                          onClick={() => handleAddPlatformToPost(p.id)}
                          className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs font-medium text-ink hover:bg-linen"
                        >
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: p.color }}
                          />
                          <span>{p.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {activePlatform && enabledPlatforms.length > 0 ? (
              <div
                id={`caption-panel-${activePlatform.id}`}
                role="tabpanel"
                aria-labelledby={`caption-tab-${activePlatform.id}`}
                className="mt-3.5 space-y-3"
              >
                {/* Posted Checklist Toggle + File Indicator */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={Boolean(activeEntry?.posted)}
                    onClick={() => handleTogglePlatformPosted(activePlatform.id)}
                    className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                      activeEntry?.posted
                        ? 'border-[#9AD0AC] bg-[#EAF7EE] text-[#166534]'
                        : 'border-control bg-ivory text-ink hover:bg-linen'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-4 w-4 items-center justify-center rounded-[3px] border ${
                        activeEntry?.posted
                          ? 'border-[#166534] bg-[#166534] text-white'
                          : 'border-control bg-ivory'
                      }`}
                    >
                      {activeEntry?.posted && <Check className="h-3 w-3" />}
                    </span>
                    <span>
                      {activeEntry?.posted
                        ? `Sudah dipost di ${activePlatform.name}`
                        : `Tandai dipost di ${activePlatform.name}`}
                    </span>
                  </button>

                  <div className="flex items-center gap-2 text-xs text-ink-secondary">
                    <span className="rounded border border-rule bg-paper px-2 py-0.5 font-mono text-[11px] text-ink">
                      {activeEntry?.captionFilePath
                        ? getFileName(activeEntry.captionFilePath)
                        : post.folderPath
                          ? activePlatform.captionFileName
                          : 'Simpan lokal app'}
                    </span>
                    {syncState === 'saving' && (
                      <span className="font-semibold text-vermilion-text">Menyimpan...</span>
                    )}
                    {syncState === 'saved' && (
                      <span className="font-semibold text-[#166534]">Tersinkron</span>
                    )}
                  </div>
                </div>

                {/* Action Bar: Deliberate Vermilion Accent for Copy Caption */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyCaption}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold text-white transition ${
                        copied
                          ? 'bg-[#166534]'
                          : 'bg-vermilion hover:bg-vermilion-hover active:bg-[#7E2412]'
                      }`}
                    >
                      {copied ? (
                        <>
                          <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy Caption</span>
                        </>
                      )}
                    </button>

                    {otherPlatformsWithCaption.length > 0 && (
                      <div className="relative">
                        <button
                          type="button"
                          aria-expanded={showCopyFromMenu}
                          onClick={() => setShowCopyFromMenu((v) => !v)}
                          className="rounded-md border border-control bg-ivory px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-linen"
                        >
                          Salin dari...
                        </button>
                        {showCopyFromMenu && (
                          <div
                            role="menu"
                            className="absolute left-0 top-full z-20 mt-1 w-44 rounded-md border border-control bg-ivory p-1 shadow-floating"
                          >
                            {otherPlatformsWithCaption.map((p) => (
                              <button
                                key={p.id}
                                role="menuitem"
                                type="button"
                                onClick={() => handleCopyFromOtherPlatform(p.id)}
                                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs font-medium text-ink hover:bg-linen"
                              >
                                <span
                                  aria-hidden="true"
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: p.color }}
                                />
                                <span>Dari {p.name}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {(post.folderPath || activeEntry?.captionFilePath) && (
                    <button
                      type="button"
                      onClick={handleManualSyncFromDisk}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-ink-secondary transition hover:bg-linen hover:text-ink"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Muat ulang .txt</span>
                    </button>
                  )}
                </div>

                {/* Caption Textarea with explicit label */}
                <div>
                  <label htmlFor="drawer-caption-editor" className="sr-only">
                    Editor caption untuk {activePlatform.name}
                  </label>
                  <textarea
                    id="drawer-caption-editor"
                    rows={7}
                    value={captionDraft}
                    onChange={(e) => handleCaptionChange(e.target.value)}
                    onBlur={handleCaptionBlur}
                    placeholder={`Tulis caption khusus ${activePlatform.name} di sini.${
                      post.folderPath
                        ? `\nPerubahan otomatis tersimpan ke ${activePlatform.captionFileName}.`
                        : ''
                    }`}
                    className="w-full rounded-md border border-control bg-ivory p-3 text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:border-ink"
                  />
                </div>

                {/* Live Counter */}
                <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-ink-secondary">
                  <span>
                    {captionDraft.length} karakter, {countHashtags(captionDraft)} hashtag
                  </span>
                  <span>
                    {post.folderPath || activeEntry?.captionFilePath
                      ? 'Sinkron 2 arah ke file .txt'
                      : 'Tersimpan otomatis'}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-xs text-ink-secondary">
                Belum ada platform aktif. Pilih tombol <strong>+ Platform</strong> di atas untuk
                menambahkan target platform.
              </p>
            )}
          </section>

          {/* Notes */}
          {post.notes && (
            <section className="py-5" aria-labelledby="drawer-notes-heading">
              <h3 id="drawer-notes-heading" className="text-xs font-bold tracking-wide text-ink">
                Catatan
              </h3>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink-secondary">
                {post.notes}
              </p>
            </section>
          )}
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-between border-t border-rule bg-paper px-6 py-3">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#991B1B]">Hapus jadwal ini?</span>
              <button
                type="button"
                onClick={async () => {
                  await onDeletePost(post.id)
                  onClose()
                }}
                className="rounded-md bg-[#991B1B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#7F1D1D]"
              >
                Ya, Hapus
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-md border border-control bg-ivory px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-linen"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-[#991B1B] transition hover:bg-[#FEF2F2]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hapus Jadwal</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onEdit(post)}
            className="rounded-md border border-control bg-ivory px-3.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-linen"
          >
            Edit Detail &amp; Waktu
          </button>
        </footer>
      </aside>

      {/* Fullscreen Thumbnail Lightbox */}
      {showThumbnailLightbox && thumbUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Preview thumbnail ukuran penuh"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/85 p-6"
          onClick={() => setShowThumbnailLightbox(false)}
        >
          <button
            type="button"
            aria-label="Tutup preview thumbnail"
            onClick={() => setShowThumbnailLightbox(false)}
            className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-md border border-white/30 bg-[#1C1917] text-white transition hover:bg-white/20"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <img
            src={thumbUrl}
            alt={`Thumbnail penuh ${post.title}`}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[90vw] rounded-md object-contain shadow-floating"
          />
        </div>
      )}
    </>
  )
}
