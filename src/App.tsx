import { useCallback, useEffect, useMemo, useState } from 'react'
import { ContentCalendar } from './components/Calendar/ContentCalendar'
import { PostFormModal } from './components/Modals/PostFormModal'
import { Sidebar } from './components/Sidebar/Sidebar'
import { ToastContainer, ToastMessage } from './components/ui/Toast'
import { AppSettings, ContentPost, DEFAULT_SETTINGS, PostStatus } from './types'
import { formatDateTimeID } from './utils/media'

export default function App() {
  const [posts, setPosts] = useState<ContentPost[]>([])
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)

  // Filters
  const [statusFilter, setStatusFilter] = useState<PostStatus | 'all'>('all')
  const [platformFilter, setPlatformFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')

  // Modal state
  const [isPostModalOpen, setIsPostModalOpen] = useState(false)
  const [editingPost, setEditingPost] = useState<ContentPost | null>(null)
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

  const handleOpenCreateModal = (date?: Date): void => {
    setEditingPost(null)
    setDefaultModalDate(date || null)
    setIsPostModalOpen(true)
  }

  const handleOpenEditModal = (post: ContentPost): void => {
    setEditingPost(post)
    setDefaultModalDate(null)
    setIsPostModalOpen(true)
  }

  const handleSavePost = async (post: ContentPost): Promise<void> => {
    const isUpdate = posts.some((p) => p.id === post.id)
    const saved = window.api ? await window.api.savePost(post) : post

    setPosts((prev) => {
      const exists = prev.some((p) => p.id === saved.id)
      if (exists) {
        return prev.map((p) => (p.id === saved.id ? saved : p))
      }
      return [...prev, saved]
    })

    pushToast(isUpdate ? 'Jadwal berhasil diperbarui' : 'Jadwal baru ditambahkan')
  }

  const handleDeletePost = async (postId: string): Promise<void> => {
    if (window.api) {
      await window.api.deletePost(postId)
    }
    setPosts((prev) => prev.filter((p) => p.id !== postId))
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
        onSelectPost={handleOpenEditModal}
      />

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <ContentCalendar
          posts={filteredPosts}
          platforms={settings.platforms}
          onSelectPost={handleOpenEditModal}
          onDateClick={(date) => handleOpenCreateModal(date)}
          onMovePost={handleMovePost}
        />
      </main>

      <PostFormModal
        isOpen={isPostModalOpen}
        editingPost={editingPost}
        defaultDate={defaultModalDate}
        platforms={settings.platforms}
        onClose={() => setIsPostModalOpen(false)}
        onSave={handleSavePost}
        onDelete={handleDeletePost}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
