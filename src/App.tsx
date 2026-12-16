import { AlertTriangle, BellRing, ChevronRight, Filter, RefreshCw, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ContentCalendar, ContentCalendarHandle } from './components/Calendar/ContentCalendar'
import { DetailDrawer } from './components/DetailDrawer/DetailDrawer'
import { PostFormModal } from './components/Modals/PostFormModal'
import { SettingsModal } from './components/Modals/SettingsModal'
import { Sidebar } from './components/Sidebar/Sidebar'
import { ToastContainer, ToastMessage } from './components/ui/Toast'
import {
  AppSettings,
  AutoSchedulePerDay,
  ContentPost,
  DEFAULT_SETTINGS,
  PlatformPostEntry,
  PostStatus,
  ScannedFolderData
} from './types'
import {
  createPostFromScannedFolder,
  findNextAvailableSlots,
  formatDateTimeID,
  formatTimeID,
  isPostFolderArchived,
  normalizeSlots,
  resolveEffectiveAutoScheduleSlots
} from './utils/media'

export default function App() {
  const [posts, setPosts] = useState<ContentPost[]>([])
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [inboxItems, setInboxItems] = useState<ScannedFolderData[]>([])
  const [inboxLoading, setInboxLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 960 : false
  )

  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [dismissedBannerId, setDismissedBannerId] = useState<string | null>(null)

  // Filters
  const [statusFilter, setStatusFilter] = useState<PostStatus | 'all'>('all')
  const [platformFilter, setPlatformFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')

  // Detail Drawer state
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null)

  // Modals state
  const [isPostModalOpen, setIsPostModalOpen] = useState(false)
  const [editingPost, setEditingPost] = useState<ContentPost | null>(null)
  const [initialFolderData, setInitialFolderData] = useState<ScannedFolderData | null>(null)
  const [defaultModalDate, setDefaultModalDate] = useState<Date | null>(null)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)

  // Refs for keyboard shortcuts
  const calendarRef = useRef<ContentCalendarHandle | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const pushToast = useCallback((text: string, tone: 'success' | 'info' = 'success') => {
    const id = crypto.randomUUID()
    setToasts((prev) => [...prev, { id, text, tone }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3200)
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const refreshInbox = useCallback(async () => {
    if (!window.api) return
    setInboxLoading(true)
    try {
      const scanned = await window.api.scanInbox()
      setInboxItems(scanned)
    } catch (err) {
      console.error('[App] Failed scanning inbox:', err)
    } finally {
      setInboxLoading(false)
    }
  }, [])

  const loadInitialData = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      if (window.api) {
        const [loadedPosts, loadedSettings, loadedInbox] = await Promise.all([
          window.api.getPosts(),
          window.api.getSettings(),
          window.api.scanInbox()
        ])
        setPosts(loadedPosts)
        setSettings(loadedSettings)
        setInboxItems(loadedInbox)
      }
    } catch (err) {
      console.error('[App] Failed loading data:', err)
      setLoadError('Gagal memuat data jadwal lokal. Pastikan penyimpanan lokal bisa diakses.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadInitialData()
  }, [loadInitialData])

  useEffect(() => {
    if (!window.api?.onOpenPostFromReminder) return
    const unsubscribe = window.api.onOpenPostFromReminder(async (postId: string) => {
      try {
        const freshPosts = await window.api.getPosts()
        setPosts(freshPosts)
      } catch (err) {
        console.error('[App] Failed refreshing posts from reminder click:', err)
      }
      setSelectedPostId(postId)
    })
    return unsubscribe
  }, [])

  // Subscribe to real-time live Root Folder watcher updates
  useEffect(() => {
    const unsubInbox = window.api?.onInboxUpdated?.(() => {
      refreshInbox()
    })
    const unsubPosts = window.api?.onPostsUpdated?.(async () => {
      if (!window.api) return
      try {
        const freshPosts = await window.api.getPosts()
        setPosts(freshPosts)
      } catch (err) {
        console.error('[App] Failed refreshing posts from watcher:', err)
      }
    })
    return () => {
      unsubInbox?.()
      unsubPosts?.()
    }
  }, [refreshInbox])

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 30000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    const onFocus = (): void => {
      setNowMs(Date.now())
      if (settings.rootFolderPath) {
        refreshInbox()
      }
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [settings.rootFolderPath, refreshInbox])

  const handleOpenCreateModal = useCallback((date?: Date, folderData?: ScannedFolderData) => {
    setEditingPost(null)
    setInitialFolderData(folderData || null)
    setDefaultModalDate(date || null)
    setIsPostModalOpen(true)
  }, [])

  // Global desktop keyboard shortcuts (N, /, T, [, ]) when no modal/drawer/input is active
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (isPostModalOpen || isSettingsOpen || selectedPostId) return

      const target = e.target as HTMLElement | null
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return
      }

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        handleOpenCreateModal()
      } else if (e.key === '/') {
        e.preventDefault()
        if (sidebarCollapsed) {
          setSidebarCollapsed(false)
        }
        window.setTimeout(() => searchInputRef.current?.focus(), 0)
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault()
        calendarRef.current?.goToday()
      } else if (e.key === '[') {
        e.preventDefault()
        calendarRef.current?.goPrev()
      } else if (e.key === ']') {
        e.preventDefault()
        calendarRef.current?.goNext()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isPostModalOpen, isSettingsOpen, selectedPostId, sidebarCollapsed, handleOpenCreateModal])

  const selectedPost = useMemo(
    () => posts.find((p) => p.id === selectedPostId) || null,
    [posts, selectedPostId]
  )

  const upcomingPost = useMemo(() => {
    const windowBeforeMs = Math.max(settings.reminderMinutesBefore, 30) * 60 * 1000
    const windowAfterMs = 15 * 60 * 1000
    const candidates = posts
      .filter((p) => {
        if (p.status === 'posted' || !p.reminderEnabled) return false
        const diff = new Date(p.scheduledAt).getTime() - nowMs
        return diff <= windowBeforeMs && diff >= -windowAfterMs
      })
      .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
    return candidates[0] || null
  }, [posts, settings.reminderMinutesBefore, nowMs])

  const filteredPosts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return posts.filter((post) => {
      if (statusFilter !== 'all' && post.status !== statusFilter) {
        return false
      }
      if (platformFilter !== 'all' && !post.platforms[platformFilter]?.enabled) {
        return false
      }
      if (query) {
        const titleMatch = post.title.toLowerCase().includes(query)
        const notesMatch = (post.notes || '').toLowerCase().includes(query)
        if (!titleMatch && !notesMatch) return false
      }
      return true
    })
  }, [posts, statusFilter, platformFilter, searchQuery])

  const activeFilterParts = useMemo(() => {
    const parts: string[] = []
    if (statusFilter !== 'all') {
      const label = statusFilter === 'draft' ? 'Draft' : statusFilter === 'ready' ? 'Ready' : 'Posted'
      parts.push(`Status: ${label}`)
    }
    if (platformFilter !== 'all') {
      const pName = settings.platforms.find((p) => p.id === platformFilter)?.name || platformFilter
      parts.push(`Platform: ${pName}`)
    }
    if (searchQuery.trim()) {
      parts.push(`Cari: "${searchQuery.trim()}"`)
    }
    return parts
  }, [statusFilter, platformFilter, searchQuery, settings.platforms])

  const resetAllFilters = (): void => {
    setStatusFilter('all')
    setPlatformFilter('all')
    setSearchQuery('')
  }

  const handleImportSingleFolder = async (): Promise<void> => {
    if (!window.api) return
    const picked = await window.api.pickFolder()
    if (!picked) return
    const scanned = await window.api.scanSingleFolder(picked)
    if (!scanned) {
      pushToast('Folder tidak bisa dibaca', 'info')
      return
    }
    handleOpenCreateModal(undefined, scanned)
  }

  const handleOpenEditModal = (post: ContentPost): void => {
    setEditingPost(post)
    setInitialFolderData(null)
    setDefaultModalDate(null)
    setIsPostModalOpen(true)
  }

  const handleSelectPost = (post: ContentPost): void => {
    setSelectedPostId(post.id)
  }

  const handlePostSynced = useCallback((syncedPost: ContentPost) => {
    setPosts((prev) => prev.map((p) => (p.id === syncedPost.id ? syncedPost : p)))
  }, [])

  const handleArchivePostFolder = useCallback(
    async (postId: string): Promise<void> => {
      if (!window.api) return
      const res = await window.api.archivePostFolder(postId)
      if (res.archived && res.post) {
        setPosts((prev) => prev.map((p) => (p.id === res.post!.id ? res.post! : p)))
        pushToast('Folder konten dipindahkan ke _posted/ dan semua path diperbarui')
        if (settings.rootFolderPath) {
          refreshInbox()
        }
      } else if (res.error) {
        pushToast(res.error, 'info')
      }
    },
    [pushToast, refreshInbox, settings.rootFolderPath]
  )

  const handleSavePost = async (post: ContentPost, silent = false): Promise<void> => {
    const previous = posts.find((p) => p.id === post.id)
    const isUpdate = Boolean(previous)
    let saved = window.api ? await window.api.savePost(post) : post

    const justBecamePosted =
      saved.status === 'posted' &&
      previous?.status !== 'posted' &&
      Boolean(saved.folderPath) &&
      !isPostFolderArchived(saved.folderPath)

    if (justBecamePosted && settings.autoArchiveOnPosted && window.api) {
      const archiveRes = await window.api.archivePostFolder(saved.id)
      if (archiveRes.archived && archiveRes.post) {
        saved = archiveRes.post
        pushToast('Status Posted: folder otomatis diarsipkan ke _posted/')
      } else if (archiveRes.error) {
        pushToast(archiveRes.error, 'info')
      }
    }

    setPosts((prev) => {
      const exists = prev.some((p) => p.id === saved.id)
      if (exists) {
        return prev.map((p) => (p.id === saved.id ? saved : p))
      }
      return [...prev, saved]
    })

    if (!silent) {
      pushToast(isUpdate ? 'Jadwal berhasil diperbarui' : 'Jadwal baru ditambahkan')
    }
    if (settings.rootFolderPath) {
      refreshInbox()
    }
  }

  const handleDuplicatePost = async (source: ContentPost): Promise<void> => {
    const now = new Date().toISOString()
    const nextDate = new Date(source.scheduledAt)
    nextDate.setDate(nextDate.getDate() + 1)

    const clonedPlatforms: Record<string, PlatformPostEntry> = {}
    for (const [id, entry] of Object.entries(source.platforms)) {
      clonedPlatforms[id] = {
        enabled: entry.enabled,
        posted: false,
        caption: entry.caption
      }
    }

    const duplicated: ContentPost = {
      id: crypto.randomUUID(),
      title: `${source.title} (Salinan)`,
      scheduledAt: nextDate.toISOString(),
      status: 'draft',
      platforms: clonedPlatforms,
      reminderEnabled: source.reminderEnabled,
      remindedBefore: false,
      remindedOnTime: false,
      notes: source.notes,
      createdAt: now,
      updatedAt: now
    }

    const saved = window.api ? await window.api.savePost(duplicated) : duplicated
    setPosts((prev) => [...prev, saved])
    setSelectedPostId(saved.id)
    pushToast(`Jadwal diduplikat ke ${formatDateTimeID(saved.scheduledAt)}`)
  }

  const handleMoveOverdueToToday = async (post: ContentPost): Promise<void> => {
    const original = new Date(post.scheduledAt)
    const todayTarget = new Date()
    todayTarget.setHours(original.getHours(), original.getMinutes(), 0, 0)
    // If that hour already passed today, bump to next full hour
    if (todayTarget.getTime() < Date.now()) {
      const bumped = new Date()
      bumped.setMinutes(0, 0, 0)
      bumped.setHours(bumped.getHours() + 1)
      todayTarget.setTime(bumped.getTime())
    }

    const updated: ContentPost = {
      ...post,
      scheduledAt: todayTarget.toISOString(),
      updatedAt: new Date().toISOString()
    }

    const saved = window.api ? await window.api.savePost(updated) : updated
    setPosts((prev) => prev.map((p) => (p.id === saved.id ? saved : p)))
    pushToast(`"${saved.title}" digeser ke hari ini jam ${formatTimeID(saved.scheduledAt)}`)
  }

  const handleDeletePost = async (postId: string): Promise<void> => {
    if (window.api) {
      await window.api.deletePost(postId)
    }
    setPosts((prev) => prev.filter((p) => p.id !== postId))
    if (selectedPostId === postId) {
      setSelectedPostId(null)
    }
    pushToast('Jadwal berhasil dihapus', 'info')
    if (settings.rootFolderPath) {
      refreshInbox()
    }
  }

  const handleMovePost = async (postId: string, newDate: Date): Promise<void> => {
    const target = posts.find((p) => p.id === postId)
    if (!target) return

    const updated: ContentPost = {
      ...target,
      scheduledAt: newDate.toISOString(),
      updatedAt: new Date().toISOString()
    }

    const saved = window.api ? await window.api.savePost(updated) : updated
    setPosts((prev) => prev.map((p) => (p.id === saved.id ? saved : p)))
    pushToast(`Jadwal dipindahkan ke ${formatDateTimeID(saved.scheduledAt)}`, 'info')
  }

  const handleDropInboxFolder = async (folderPath: string, dropDate: Date): Promise<void> => {
    const folder =
      inboxItems.find((item) => item.folderPath === folderPath) ||
      (window.api ? await window.api.scanSingleFolder(folderPath) : null)

    if (!folder) return

    const newPost = createPostFromScannedFolder(folder, settings.platforms, dropDate)
    const saved = window.api ? await window.api.savePost(newPost) : newPost

    setPosts((prev) => [...prev, saved])
    setInboxItems((prev) => prev.filter((item) => item.folderPath !== folderPath))
    setSelectedPostId(saved.id)
    pushToast(`"${saved.title}" dijadwalkan ke ${formatDateTimeID(saved.scheduledAt)}`)
  }

  const effectiveAutoSlots = useMemo(
    () =>
      resolveEffectiveAutoScheduleSlots(
        settings.autoScheduleSlots,
        settings.autoScheduleActiveSlots,
        settings.autoSchedulePerDay
      ),
    [settings.autoScheduleSlots, settings.autoScheduleActiveSlots, settings.autoSchedulePerDay]
  )

  const handleUpdateAutoScheduleConfig = useCallback(
    async (patch: {
      autoSchedulePerDay?: AutoSchedulePerDay
      autoScheduleActiveSlots?: string[]
      autoScheduleSlots?: string[]
    }): Promise<void> => {
      const nextSlots = normalizeSlots(patch.autoScheduleSlots ?? settings.autoScheduleSlots)
      const nextPerDay: AutoSchedulePerDay =
        patch.autoSchedulePerDay ?? settings.autoSchedulePerDay
      const nextActive = resolveEffectiveAutoScheduleSlots(
        nextSlots,
        patch.autoScheduleActiveSlots ?? settings.autoScheduleActiveSlots,
        nextPerDay
      )
      const nextSettings: AppSettings = {
        ...settings,
        autoScheduleSlots: nextSlots,
        autoSchedulePerDay: nextPerDay,
        autoScheduleActiveSlots: nextActive
      }
      setSettings(nextSettings)
      if (window.api) {
        try {
          const saved = await window.api.saveSettings(nextSettings)
          setSettings(saved)
        } catch (err) {
          console.error('[App] Failed saving auto-schedule settings:', err)
        }
      }
    },
    [settings]
  )

  const handleAutoScheduleInboxItem = async (folder: ScannedFolderData): Promise<void> => {
    const slot = findNextAvailableSlots(
      posts,
      effectiveAutoSlots,
      1,
      new Date(),
      settings.autoSchedulePerDay
    )[0]
    if (!slot) {
      pushToast('Tidak ditemukan slot kosong yang tersedia', 'info')
      return
    }

    const newPost = createPostFromScannedFolder(folder, settings.platforms, slot)
    const saved = window.api ? await window.api.savePost(newPost) : newPost

    setPosts((prev) => [...prev, saved])
    setInboxItems((prev) => prev.filter((item) => item.folderPath !== folder.folderPath))
    setSelectedPostId(saved.id)
    pushToast(`"${saved.title}" dijadwalkan otomatis ke ${formatDateTimeID(saved.scheduledAt)}`)
  }

  const handleAutoScheduleAllInbox = async (): Promise<void> => {
    const readyItems = inboxItems.filter((item) => !item.isRendering)
    if (readyItems.length === 0) {
      pushToast('Belum ada folder yang selesai render untuk dijadwalkan', 'info')
      return
    }

    const slots = findNextAvailableSlots(
      posts,
      effectiveAutoSlots,
      readyItems.length,
      new Date(),
      settings.autoSchedulePerDay
    )
    if (slots.length === 0) {
      pushToast('Tidak ditemukan slot kosong untuk menjadwalkan Inbox', 'info')
      return
    }

    const created: ContentPost[] = []
    for (let i = 0; i < readyItems.length && i < slots.length; i++) {
      const folder = readyItems[i]
      const draftPost = createPostFromScannedFolder(folder, settings.platforms, slots[i])
      const saved = window.api ? await window.api.savePost(draftPost) : draftPost
      created.push(saved)
    }

    const scheduledFolders = new Set(created.map((p) => p.folderPath))
    setPosts((prev) => [...prev, ...created])
    setInboxItems((prev) => prev.filter((item) => !scheduledFolders.has(item.folderPath)))
    pushToast(
      `${created.length} konten dijadwalkan (${settings.autoSchedulePerDay} video/hari · ${effectiveAutoSlots.join(' & ')})`
    )
  }

  const handleSaveSettings = async (nextSettings: AppSettings): Promise<void> => {
    const saved = window.api ? await window.api.saveSettings(nextSettings) : nextSettings
    setSettings(saved)
    pushToast('Pengaturan Chrono disimpan')
    if (saved.rootFolderPath) {
      await refreshInbox()
    } else {
      setInboxItems([])
    }
  }

  const handleTestNotification = async (): Promise<void> => {
    if (!window.api) return
    await window.api.testNotification()
    pushToast('Notifikasi tes dikirim ke Windows', 'info')
  }

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex h-screen w-screen flex-col items-center justify-center bg-paper px-6 text-center"
      >
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="h-3 w-3 rounded-[2px] bg-vermilion" />
          <span className="font-display text-xl font-bold text-ink">Chrono</span>
        </div>
        <p className="mt-2 text-xs font-medium text-ink-secondary">
          Memuat jadwal konten dan pengaturan lokal...
        </p>
      </div>
    )
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="flex h-screen w-screen flex-col items-center justify-center bg-paper px-6 text-center"
      >
        <div className="max-w-md rounded-lg border border-control bg-ivory p-6">
          <AlertTriangle aria-hidden="true" className="mx-auto h-7 w-7 text-[#991B1B]" />
          <h1 className="mt-3 font-display text-lg font-bold text-ink">
            Tidak dapat memuat Chrono
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">{loadError}</p>
          <button
            type="button"
            onClick={loadInitialData}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-vermilion px-4 py-2 text-xs font-semibold text-white transition hover:bg-vermilion-hover"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba Muat Ulang</span>
          </button>
        </div>
      </div>
    )
  }

  const showUpcomingBanner = upcomingPost && dismissedBannerId !== upcomingPost.id
  const minutesUntilUpcoming = upcomingPost
    ? Math.round((new Date(upcomingPost.scheduledAt).getTime() - nowMs) / 60000)
    : 0

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-paper text-ink">
      <a href="#main-calendar" className="skip-link">
        Langsung ke kalender
      </a>

      <Sidebar
        posts={posts}
        platforms={settings.platforms}
        rootFolderPath={settings.rootFolderPath}
        inboxItems={inboxItems}
        inboxLoading={inboxLoading}
        autoScheduleSlots={settings.autoScheduleSlots}
        autoSchedulePerDay={settings.autoSchedulePerDay}
        autoScheduleActiveSlots={effectiveAutoSlots}
        statusFilter={statusFilter}
        platformFilter={platformFilter}
        searchQuery={searchQuery}
        searchInputRef={searchInputRef}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onStatusFilterChange={setStatusFilter}
        onPlatformFilterChange={setPlatformFilter}
        onSearchQueryChange={setSearchQuery}
        onCreatePost={() => handleOpenCreateModal()}
        onImportFolder={handleImportSingleFolder}
        onSelectPost={handleSelectPost}
        onMoveOverdueToToday={handleMoveOverdueToToday}
        onScheduleInboxItem={(folder) => handleOpenCreateModal(undefined, folder)}
        onAutoScheduleInboxItem={handleAutoScheduleInboxItem}
        onAutoScheduleAllInbox={handleAutoScheduleAllInbox}
        onChangeAutoSchedule={handleUpdateAutoScheduleConfig}
        onRefreshInbox={refreshInbox}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Active Filter Indicator Bar (prevents hidden-schedule confusion) */}
        {activeFilterParts.length > 0 && (
          <div
            role="status"
            className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-control bg-linen px-4 py-2 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2 text-ink">
              <Filter className="h-3.5 w-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
              <span className="font-bold">Filter aktif:</span>
              <span>{activeFilterParts.join(' · ')}</span>
              <span className="font-mono text-ink-secondary">
                ({filteredPosts.length} dari {posts.length} jadwal tampil)
              </span>
            </div>
            <button
              type="button"
              onClick={resetAllFilters}
              className="rounded-md bg-ink px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-ink-secondary"
            >
              Tampilkan Semua
            </button>
          </div>
        )}

        {showUpcomingBanner && upcomingPost && (
          <div
            role="status"
            className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-md border border-vermilion-border bg-vermilion-soft px-4 py-2.5"
          >
            <button
              type="button"
              onClick={() => handleSelectPost(upcomingPost)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <BellRing
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-vermilion-text"
              />
              <div className="min-w-0 flex-1 truncate text-xs">
                <span className="font-bold text-vermilion-text">
                  {minutesUntilUpcoming > 0
                    ? `Segera tayang ${minutesUntilUpcoming} menit lagi (${formatTimeID(upcomingPost.scheduledAt)})`
                    : `Waktunya posting (${formatTimeID(upcomingPost.scheduledAt)})`}
                </span>
                <span className="mx-1.5 text-ink-secondary">:</span>
                <span className="font-semibold text-ink">{upcomingPost.title}</span>
              </div>
              <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-vermilion-text underline underline-offset-2">
                <span>Buka Detail</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDismissedBannerId(upcomingPost.id)}
              aria-label="Tutup pengingat jadwal terdekat"
              className="rounded p-1 text-vermilion-text transition hover:bg-ivory"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <ContentCalendar
          ref={calendarRef}
          posts={filteredPosts}
          platforms={settings.platforms}
          autoScheduleSlots={effectiveAutoSlots}
          onSelectPost={handleSelectPost}
          onDateClick={(date) => handleOpenCreateModal(date)}
          onMovePost={handleMovePost}
          onDropInboxFolder={handleDropInboxFolder}
        />
      </main>

      <DetailDrawer
        post={selectedPost}
        platforms={settings.platforms}
        onClose={() => setSelectedPostId(null)}
        onEdit={handleOpenEditModal}
        onDuplicate={handleDuplicatePost}
        onArchiveFolder={handleArchivePostFolder}
        onUpdatePost={handleSavePost}
        onDeletePost={handleDeletePost}
        onPostSynced={handlePostSynced}
        onToast={pushToast}
      />

      <PostFormModal
        isOpen={isPostModalOpen}
        editingPost={editingPost}
        initialFolderData={initialFolderData}
        defaultDate={defaultModalDate}
        posts={posts}
        autoScheduleSlots={settings.autoScheduleSlots}
        autoScheduleActiveSlots={effectiveAutoSlots}
        autoSchedulePerDay={settings.autoSchedulePerDay}
        platforms={settings.platforms}
        onClose={() => setIsPostModalOpen(false)}
        onSave={(post) => handleSavePost(post, false)}
        onDelete={handleDeletePost}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        onClose={() => setIsSettingsOpen(false)}
        onSave={handleSaveSettings}
        onTestNotification={handleTestNotification}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
