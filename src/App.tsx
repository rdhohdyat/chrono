import { BellRing, ChevronRight, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ContentCalendar } from './components/Calendar/ContentCalendar'
import { DetailDrawer } from './components/DetailDrawer/DetailDrawer'
import { PostFormModal } from './components/Modals/PostFormModal'
import { SettingsModal } from './components/Modals/SettingsModal'
import { Sidebar } from './components/Sidebar/Sidebar'
import { ToastContainer, ToastMessage } from './components/ui/Toast'
import { AppSettings, ContentPost, DEFAULT_SETTINGS, PostStatus, ScannedFolderData } from './types'
import { createPostFromScannedFolder, formatDateTimeID, formatTimeID } from './utils/media'

export default function App() {
  const [posts, setPosts] = useState<ContentPost[]>([])
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [inboxItems, setInboxItems] = useState<ScannedFolderData[]>([])
  const [inboxLoading, setInboxLoading] = useState(false)
  const [loading, setLoading] = useState(true)

  // Live clock tick (every 30s) for upcoming reminder banner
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

  useEffect(() => {
    const loadInitialData = async (): Promise<void> => {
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
      } finally {
        setLoading(false)
      }
    }

    loadInitialData()
  }, [])

  // Subscribe to Windows Notification / System Tray click -> open post Detail Drawer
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

  // Periodic tick to keep upcoming reminder banner accurate
  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 30000)
    return () => clearInterval(interval)
  }, [])

  // Auto-refresh Inbox whenever the window regains focus (e.g. after adding a folder in Explorer)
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

  const selectedPost = useMemo(
    () => posts.find((p) => p.id === selectedPostId) || null,
    [posts, selectedPostId]
  )

  // Find next non-posted post due within 30 minutes (or up to 15 minutes past due)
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

  const handleOpenCreateModal = (date?: Date, folderData?: ScannedFolderData): void => {
    setEditingPost(null)
    setInitialFolderData(folderData || null)
    setDefaultModalDate(date || null)
    setIsPostModalOpen(true)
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

  const handleSavePost = async (post: ContentPost, silent = false): Promise<void> => {
    const isUpdate = posts.some((p) => p.id === post.id)
    const saved = window.api ? await window.api.savePost(post) : post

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
      <div className="flex h-screen w-screen items-center justify-center bg-slate-50">
        <div className="text-sm font-medium text-slate-500">Memuat Chrono...</div>
      </div>
    )
  }

  const showUpcomingBanner = upcomingPost && dismissedBannerId !== upcomingPost.id
  const minutesUntilUpcoming = upcomingPost
    ? Math.round((new Date(upcomingPost.scheduledAt).getTime() - nowMs) / 60000)
    : 0

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar
        posts={posts}
        platforms={settings.platforms}
        rootFolderPath={settings.rootFolderPath}
        inboxItems={inboxItems}
        inboxLoading={inboxLoading}
        statusFilter={statusFilter}
        platformFilter={platformFilter}
        searchQuery={searchQuery}
        onStatusFilterChange={setStatusFilter}
        onPlatformFilterChange={setPlatformFilter}
        onSearchQueryChange={setSearchQuery}
        onCreatePost={() => handleOpenCreateModal()}
        onImportFolder={handleImportSingleFolder}
        onSelectPost={handleSelectPost}
        onScheduleInboxItem={(folder) => handleOpenCreateModal(undefined, folder)}
        onRefreshInbox={refreshInbox}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {showUpcomingBanner && upcomingPost && (
          <div className="mx-5 mt-4 flex items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 shadow-soft">
            <button
              type="button"
              onClick={() => handleSelectPost(upcomingPost)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <BellRing className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <span className="text-xs font-bold text-indigo-950">
                  {minutesUntilUpcoming > 0
                    ? `Segera tayang ${minutesUntilUpcoming} menit lagi (${formatTimeID(upcomingPost.scheduledAt)})`
                    : `Waktunya posting (${formatTimeID(upcomingPost.scheduledAt)})`}
                </span>
                <span className="mx-1.5 text-indigo-300">•</span>
                <span className="truncate text-xs font-semibold text-indigo-700">
                  {upcomingPost.title}
                </span>
              </div>
              <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-indigo-700">
                Buka Detail
                <ChevronRight className="h-3.5 w-3.5" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDismissedBannerId(upcomingPost.id)}
              aria-label="Tutup pengingat"
              className="rounded-lg p-1 text-indigo-400 transition hover:bg-indigo-100 hover:text-indigo-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <ContentCalendar
          posts={filteredPosts}
          platforms={settings.platforms}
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
