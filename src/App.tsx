import { useCallback, useEffect, useMemo, useState } from 'react'
import { ContentCalendar } from './components/Calendar/ContentCalendar'
import { DetailDrawer } from './components/DetailDrawer/DetailDrawer'
import { PostFormModal } from './components/Modals/PostFormModal'
import { Sidebar } from './components/Sidebar/Sidebar'
import { ToastContainer, ToastMessage } from './components/ui/Toast'
import { AppSettings, ContentPost, DEFAULT_SETTINGS, PostStatus, ScannedFolderData } from './types'
import { formatDateTimeID } from './utils/media'

export default function App() {
  const [posts, setPosts] = useState<ContentPost[]>([])
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)

  // Filters
  const [statusFilter, setStatusFilter] = useState<PostStatus | 'all'>('all')
  const [platformFilter, setPlatformFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')

  // Detail Drawer state
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null)

  // Post Form Modal state
  const [isPostModalOpen, setIsPostModalOpen] = useState(false)
  const [editingPost, setEditingPost] = useState<ContentPost | null>(null)
  const [initialFolderData, setInitialFolderData] = useState<ScannedFolderData | null>(null)
  const [defaultModalDate, setDefaultModalDate] = useState<Date | null>(null)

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

  useEffect(() => {
    const loadInitialData = async (): Promise<void> => {
      try {
        if (window.api) {
          const [loadedPosts, loadedSettings] = await Promise.all([
            window.api.getPosts(),
            window.api.getSettings()
          ])
          setPosts(loadedPosts)
          setSettings(loadedSettings)
        }
      } catch (err) {
        console.error('[App] Failed loading data:', err)
      } finally {
        setLoading(false)
      }
    }

    loadInitialData()
  }, [])

  const selectedPost = useMemo(
    () => posts.find((p) => p.id === selectedPostId) || null,
    [posts, selectedPostId]
  )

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

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-50">
        <div className="text-sm font-medium text-slate-500">Memuat Chrono...</div>
      </div>
    )
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar
        posts={posts}
        platforms={settings.platforms}
        statusFilter={statusFilter}
        platformFilter={platformFilter}
        searchQuery={searchQuery}
        onStatusFilterChange={setStatusFilter}
        onPlatformFilterChange={setPlatformFilter}
        onSearchQueryChange={setSearchQuery}
        onCreatePost={() => handleOpenCreateModal()}
        onImportFolder={handleImportSingleFolder}
        onSelectPost={handleSelectPost}
      />

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <ContentCalendar
          posts={filteredPosts}
          platforms={settings.platforms}
          onSelectPost={handleSelectPost}
          onDateClick={(date) => handleOpenCreateModal(date)}
          onMovePost={handleMovePost}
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

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
