import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileText,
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
import { useCallback, useEffect, useRef, useState } from 'react'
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

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestPostIdRef = useRef<string | null>(null)

  // Flush any pending caption save before switching tabs or posts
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

  // Run 2-way sync (Disk -> App) and file existence check whenever a new post opens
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

  // Close drawer on Escape key
  useEffect(() => {
    if (!post) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        if (showThumbnailLightbox) {
          setShowThumbnailLightbox(false)
        } else {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [post, showThumbnailLightbox, onClose])

  // Cleanup debounce timer on unmount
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
  const videoUrl = post.videoPath && fileStatus.videoExists ? toMediaUrl(post.videoPath, mediaCacheKey) : ''
  const thumbUrl =
    post.thumbnailPath && fileStatus.thumbnailExists
      ? toMediaUrl(post.thumbnailPath, mediaCacheKey)
      : ''

  const aspectBadge = (() => {
    if (!videoMeta) return null
    const { width, height } = videoMeta
    if (height > width) return `9:16 Vertikal • ${width}×${height}`
    if (width > height) return `16:9 Horizontal • ${width}×${height}`
    return `1:1 Persegi • ${width}×${height}`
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
      onToast('Caption & status file disinkronkan dari folder lokal', 'info')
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
      onToast('Semua platform selesai! Status otomatis diubah ke Posted')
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
    onToast('Folder konten & semua file berhasil dihubungkan ulang')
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
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-30 bg-slate-900/20 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
      />

      {/* Slide-over Panel */}
      <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[580px] flex-col border-l border-slate-200 bg-white shadow-panel">
        {/* Top Sticky Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold text-slate-900">{post.title}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                <CalendarClock className="h-3.5 w-3.5 text-indigo-500" />
                {formatDateTimeID(post.scheduledAt)}
              </span>
              {post.reminderEnabled && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10.5px] font-medium text-indigo-700">
                  <Bell className="h-3 w-3" />
                  Pengingat aktif
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(post)}
              title="Edit jadwal & file"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Tutup (Esc)"
              className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Status & Quick Explorer Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5">
          <div className="flex items-center gap-1.5">
            {STATUS_LIST.map((st) => {
              const meta = getStatusMeta(st)
              const active = post.status === st
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleStatusChange(st)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? `${meta.bg} ${meta.text} ${meta.border} shadow-soft`
                      : 'border-transparent bg-transparent text-slate-500 hover:border-slate-200 hover:bg-white'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: meta.dot }}
                  />
                  {meta.label}
                </button>
              )
            })}
          </div>

          {(post.folderPath || post.videoPath || post.thumbnailPath) && (
            <button
              type="button"
              onClick={handleOpenExplorer}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-soft transition hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-700"
            >
              <FolderOpen className="h-3.5 w-3.5 text-indigo-600" />
              <span>Buka di Explorer</span>
            </button>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Missing File Warning */}
          {hasMissingFiles && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div className="flex-1 text-xs text-amber-900">
                  <p className="font-semibold">Ada file lokal yang dipindah atau tidak ditemukan</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {post.folderPath && !fileStatus.folderExists && (
                      <button
                        type="button"
                        onClick={handleRelinkFolder}
                        className="rounded-lg bg-amber-600 px-2.5 py-1 font-semibold text-white transition hover:bg-amber-700"
                      >
                        Relink Folder Konten
                      </button>
                    )}
                    {post.videoPath && !fileStatus.videoExists && (
                      <button
                        type="button"
                        onClick={handleRelinkVideo}
                        className="rounded-lg bg-amber-600 px-2.5 py-1 font-semibold text-white transition hover:bg-amber-700"
                      >
                        Relink Video
                      </button>
                    )}
                    {post.thumbnailPath && !fileStatus.thumbnailExists && (
                      <button
                        type="button"
                        onClick={handleRelinkThumbnail}
                        className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-800 transition hover:bg-amber-100"
                      >
                        Relink Thumbnail
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Adaptive Video Player Section */}
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Film className="h-3.5 w-3.5 text-indigo-500" />
                <span>Preview Video</span>
                {aspectBadge && (
                  <span className="ml-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-slate-600">
                    {aspectBadge}
                    {videoMeta?.duration ? ` • ${formatDuration(videoMeta.duration)}` : ''}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {post.videoPath && fileStatus.videoExists && (
                  <button
                    type="button"
                    onClick={handleOpenExternalPlayer}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                    title="Buka di Video Player bawaan Windows"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Player Windows</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRelinkVideo}
                  className="rounded-lg px-2 py-1 text-[11px] font-semibold text-indigo-600 transition hover:bg-indigo-50"
                >
                  {post.videoPath ? 'Ganti Video' : '+ Pilih Video'}
                </button>
              </div>
            </div>

            {videoUrl ? (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
                {videoError ? (
                  <div className="flex flex-col items-center justify-center px-6 py-10 text-center text-white">
                    <Film className="h-8 w-8 text-slate-400" />
                    <p className="mt-2 text-xs font-semibold">
                      Format/codec video ini tidak didukung langsung di player internal
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {getFileName(post.videoPath)}
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenExternalPlayer}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Buka di Video Player Windows</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex max-h-[400px] w-full items-center justify-center bg-slate-950">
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
                      className="max-h-[400px] w-full object-contain"
                    />
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900/90 px-3 py-1.5 text-[11px] text-slate-300">
                  <span className="truncate">{getFileName(post.videoPath)}</span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleRelinkVideo}
                className="flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30"
              >
                <Film className="h-7 w-7 text-slate-400" />
                <span className="mt-2 text-xs font-semibold text-slate-700">
                  Belum ada file video terhubung
                </span>
                <span className="mt-0.5 text-[11px] text-slate-400">
                  Klik untuk memilih video lokal (.mp4, .mov, .webm, .mkv)
                </span>
              </button>
            )}
          </section>

          {/* Thumbnail Preview Section (1 Shared Thumbnail) */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <ImageIcon className="h-3.5 w-3.5 text-indigo-500" />
                <span>Thumbnail</span>
              </div>
              <button
                type="button"
                onClick={handleRelinkThumbnail}
                className="rounded-lg px-2 py-1 text-[11px] font-semibold text-indigo-600 transition hover:bg-indigo-50"
              >
                {post.thumbnailPath ? 'Ganti Thumbnail' : '+ Pilih Thumbnail'}
              </button>
            </div>

            {thumbUrl ? (
              <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
                <button
                  type="button"
                  onClick={() => setShowThumbnailLightbox(true)}
                  className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                >
                  <img
                    src={thumbUrl}
                    alt="Thumbnail konten"
                    className="h-full w-full object-cover transition group-hover:scale-105"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-900/0 transition group-hover:bg-slate-900/35">
                    <Maximize2 className="h-4 w-4 text-white opacity-0 transition group-hover:opacity-100" />
                  </div>
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-800">
                    {getFileName(post.thumbnailPath)}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">
                    {post.thumbnailPath}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowThumbnailLightbox(true)}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    <Maximize2 className="h-3 w-3" />
                    <span>Lihat Ukuran Penuh</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleRelinkThumbnail}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-xs font-medium text-slate-500 transition hover:border-indigo-400 hover:bg-indigo-50/30 hover:text-indigo-700"
              >
                <ImageIcon className="h-4 w-4" />
                <span>Pilih file thumbnail (.jpg, .png, .webp)</span>
              </button>
            )}
          </section>

          {/* Per-Platform Caption & Checklist Section */}
          <section className="rounded-2xl border border-slate-200 bg-white">
            {/* Section Title & Progress */}
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <FileText className="h-3.5 w-3.5 text-indigo-500" />
                <span>Caption &amp; Checklist Platform</span>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600">
                {postedCount}/{enabledPlatforms.length} Posted
              </span>
            </div>

            {/* Platform Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-slate-50/60 px-3 py-2.5">
              {enabledPlatforms.map((platform) => {
                const entry = post.platforms[platform.id]
                const isActive = activePlatform?.id === platform.id
                const isPosted = Boolean(entry?.posted)
                return (
                  <button
                    key={platform.id}
                    type="button"
                    onClick={() => handleSwitchPlatformTab(platform.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                      isActive
                        ? 'border-indigo-500 bg-white text-slate-900 shadow-soft'
                        : 'border-transparent bg-transparent text-slate-600 hover:bg-white/80'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: platform.color }}
                    />
                    <span>{platform.name}</span>
                    {isPosted && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                  </button>
                )
              })}

              {disabledPlatforms.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowAddPlatformMenu((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2 py-1.5 text-[11px] font-semibold text-slate-500 transition hover:border-indigo-400 hover:bg-white hover:text-indigo-600"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Platform</span>
                  </button>
                  {showAddPlatformMenu && (
                    <div className="absolute left-0 top-full z-20 mt-1 w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-modal">
                      {disabledPlatforms.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleAddPlatformToPost(p.id)}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <span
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
              <div className="space-y-3 p-4">
                {/* Per-platform Posted Toggle + File Sync Status */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleTogglePlatformPosted(activePlatform.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      activeEntry?.posted
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/40'
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded border ${
                        activeEntry?.posted
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {activeEntry?.posted && <Check className="h-3 w-3" />}
                    </span>
                    <span>
                      {activeEntry?.posted
                        ? `Sudah Dipost di ${activePlatform.name}`
                        : `Tandai Dipost di ${activePlatform.name}`}
                    </span>
                  </button>

                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10.5px] text-slate-600">
                      {activeEntry?.captionFilePath
                        ? getFileName(activeEntry.captionFilePath)
                        : post.folderPath
                          ? activePlatform.captionFileName
                          : 'Lokal App'}
                    </span>
                    {syncState === 'saving' && (
                      <span className="font-medium text-indigo-600">Menyimpan...</span>
                    )}
                    {syncState === 'saved' && (
                      <span className="font-medium text-emerald-600">Tersinkron</span>
                    )}
                  </div>
                </div>

                {/* Caption Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyCaption}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold shadow-soft transition ${
                        copied
                          ? 'bg-emerald-600 text-white'
                          : 'bg-indigo-600 text-white hover:bg-indigo-700'
                      }`}
                    >
                      {copied ? (
                        <>
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          <span>Tersalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy Caption</span>
                        </>
                      )}
                    </button>

                    {otherPlatformsWithCaption.length > 0 && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setShowCopyFromMenu((v) => !v)}
                          className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                        >
                          Salin dari...
                        </button>
                        {showCopyFromMenu && (
                          <div className="absolute left-0 top-full z-20 mt-1 w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-modal">
                            {otherPlatformsWithCaption.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => handleCopyFromOtherPlatform(p.id)}
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <span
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
                      title="Muat ulang isi terbaru dari file .txt lokal"
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Muat dari .txt</span>
                    </button>
                  )}
                </div>

                {/* Caption Textarea */}
                <textarea
                  rows={7}
                  value={captionDraft}
                  onChange={(e) => handleCaptionChange(e.target.value)}
                  onBlur={handleCaptionBlur}
                  placeholder={`Tulis caption khusus ${activePlatform.name} di sini...${
                    post.folderPath
                      ? `\n(Otomatis tersimpan ke ${activePlatform.captionFileName})`
                      : ''
                  }`}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/40 p-3 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />

                {/* Character & Hashtag Counter */}
                <div className="flex items-center justify-between text-[11px] tabular-nums text-slate-400">
                  <span>
                    {captionDraft.length} karakter • {countHashtags(captionDraft)} hashtag
                  </span>
                  <span>
                    {post.folderPath || activeEntry?.captionFilePath
                      ? 'Auto-sync 2 arah ke file .txt'
                      : 'Tersimpan otomatis'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-5 text-center text-xs text-slate-500">
                Belum ada platform aktif. Klik tombol <strong>+ Platform</strong> di atas untuk
                menambahkan.
              </div>
            )}
          </section>

          {/* Notes */}
          {post.notes && (
            <section className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Catatan
              </div>
              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                {post.notes}
              </p>
            </section>
          )}
        </div>

        {/* Bottom Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/60 px-5 py-3">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-rose-700">Hapus jadwal ini?</span>
              <button
                type="button"
                onClick={async () => {
                  await onDeletePost(post.id)
                  onClose()
                }}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Ya, Hapus
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Hapus Jadwal</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onEdit(post)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-soft transition hover:bg-slate-50"
          >
            Edit Detail &amp; Waktu
          </button>
        </div>
      </aside>

      {/* Fullscreen Thumbnail Lightbox */}
      {showThumbnailLightbox && thumbUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-6 backdrop-blur-sm"
          onClick={() => setShowThumbnailLightbox(false)}
        >
          <button
            type="button"
            onClick={() => setShowThumbnailLightbox(false)}
            className="absolute right-5 top-5 rounded-full bg-white/15 p-2 text-white transition hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={thumbUrl}
            alt="Preview Thumbnail Penuh"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[90vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  )
}
