import { Draggable } from '@fullcalendar/interaction'
import {
  AlertCircle,
  AlertTriangle,
  CalendarArrowUp,
  CalendarCheck,
  Check,
  Clock,
  FileText,
  Film,
  FolderOpen,
  FolderPlus,
  GripVertical,
  Inbox,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings,
  X
} from 'lucide-react'
import React, { RefObject, useEffect, useRef, useState } from 'react'
import { ContentPost, PlatformConfig, PostStatus, ScannedFolderData } from '../../types'
import { formatTimeID, getFileName, getStatusMeta, isTodayIso, toMediaUrl } from '../../utils/media'

interface SidebarProps {
  posts: ContentPost[]
  platforms: PlatformConfig[]
  rootFolderPath: string
  inboxItems: ScannedFolderData[]
  inboxLoading: boolean
  statusFilter: PostStatus | 'all'
  platformFilter: string
  searchQuery: string
  searchInputRef?: RefObject<HTMLInputElement>
  collapsed: boolean
  onToggleCollapse: () => void
  onStatusFilterChange: (status: PostStatus | 'all') => void
  onPlatformFilterChange: (platformId: string) => void
  onSearchQueryChange: (query: string) => void
  onCreatePost: () => void
  onImportFolder: () => void
  onSelectPost: (post: ContentPost) => void
  onMoveOverdueToToday: (post: ContentPost) => void
  onScheduleInboxItem: (folder: ScannedFolderData) => void
  onAutoScheduleInboxItem: (folder: ScannedFolderData) => void
  onAutoScheduleAllInbox: () => void
  onRefreshInbox: () => void
  onOpenSettings: () => void
}

const STATUS_OPTIONS: Array<{ value: PostStatus | 'all'; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'draft', label: 'Draft' },
  { value: 'ready', label: 'Ready' },
  { value: 'posted', label: 'Posted' }
]

export function Sidebar({
  posts,
  platforms,
  rootFolderPath,
  inboxItems,
  inboxLoading,
  statusFilter,
  platformFilter,
  searchQuery,
  searchInputRef,
  collapsed,
  onToggleCollapse,
  onStatusFilterChange,
  onPlatformFilterChange,
  onSearchQueryChange,
  onCreatePost,
  onImportFolder,
  onSelectPost,
  onMoveOverdueToToday,
  onScheduleInboxItem,
  onAutoScheduleInboxItem,
  onAutoScheduleAllInbox,
  onRefreshInbox,
  onOpenSettings
}: SidebarProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'inbox'>('overview')
  const inboxListRef = useRef<HTMLDivElement | null>(null)
  const overviewTabRef = useRef<HTMLButtonElement | null>(null)
  const inboxTabRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (collapsed || activeTab !== 'inbox' || !inboxListRef.current) return

    const draggable = new Draggable(inboxListRef.current, {
      itemSelector: '.chrono-inbox-card'
    })

    return () => {
      draggable.destroy()
    }
  }, [collapsed, activeTab, inboxItems.length])

  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)

  const overduePosts = posts
    .filter((p) => p.status !== 'posted' && new Date(p.scheduledAt).getTime() < startOfToday.getTime())
    .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime())

  const todayPosts = posts
    .filter((p) => isTodayIso(p.scheduledAt))
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())

  const readyCount = posts.filter((p) => p.status === 'ready').length
  const postedCount = posts.filter((p) => p.status === 'posted').length
  const draftCount = posts.filter((p) => p.status === 'draft').length

  const hasActiveFilters =
    statusFilter !== 'all' || platformFilter !== 'all' || searchQuery.trim().length > 0

  const handleOpenInboxExplorer = async (item: ScannedFolderData): Promise<void> => {
    if (!window.api) return
    await window.api.openInExplorer(item.videoPath, item.folderPath)
  }

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>): void => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      const next = activeTab === 'overview' ? 'inbox' : 'overview'
      setActiveTab(next)
      if (next === 'overview') {
        overviewTabRef.current?.focus()
      } else {
        inboxTabRef.current?.focus()
      }
    }
  }

  // Collapsed compact rail with preserved active indicators and accessible names
  if (collapsed) {
    return (
      <aside
        aria-label="Navigasi samping ringkas"
        className="flex h-full w-16 shrink-0 flex-col items-center justify-between border-r border-rule bg-ivory py-3.5"
      >
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={false}
            aria-label="Buka panel samping"
            title="Buka panel samping"
            className="flex h-10 w-10 items-center justify-center rounded-md border border-control bg-ivory text-ink transition hover:bg-linen"
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="my-1 h-px w-8 bg-rule" />

          <button
            type="button"
            onClick={onCreatePost}
            aria-label="Tambah jadwal baru"
            title="Jadwal Baru"
            className="flex h-10 w-10 items-center justify-center rounded-md bg-vermilion text-white transition hover:bg-vermilion-hover"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onImportFolder}
            aria-label="Import folder konten lokal"
            title="Import Folder Konten"
            className="flex h-10 w-10 items-center justify-center rounded-md border border-control bg-ivory text-ink transition hover:bg-linen"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="my-1 h-px w-8 bg-rule" />

          <button
            type="button"
            onClick={() => {
              setActiveTab('overview')
              onToggleCollapse()
            }}
            aria-label={`Jadwal hari ini (${todayPosts.length})`}
            title={`Jadwal Hari Ini (${todayPosts.length})`}
            className={`relative flex h-10 w-10 items-center justify-center rounded-md border transition ${
              activeTab === 'overview'
                ? 'border-ink bg-ink text-white'
                : 'border-transparent text-ink-secondary hover:border-rule hover:bg-linen hover:text-ink'
            }`}
          >
            <Clock className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('inbox')
              onToggleCollapse()
            }}
            aria-label={`Inbox belum dijadwalkan (${inboxItems.length})`}
            title={`Inbox (${inboxItems.length})`}
            className={`relative flex h-10 w-10 items-center justify-center rounded-md border transition ${
              activeTab === 'inbox'
                ? 'border-ink bg-ink text-white'
                : 'border-transparent text-ink-secondary hover:border-rule hover:bg-linen hover:text-ink'
            }`}
          >
            <Inbox className="h-4 w-4" aria-hidden="true" />
            {inboxItems.length > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded bg-vermilion px-1 font-mono text-[10px] font-bold text-white">
                {inboxItems.length}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Buka pengaturan Chrono"
          title="Pengaturan"
          className="flex h-10 w-10 items-center justify-center rounded-md border border-control bg-ivory text-ink-secondary transition hover:bg-linen hover:text-ink"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
        </button>
        {/* Keyboard Shortcut Footer */}
      <div className="border-t border-rule bg-paper px-4 py-2 font-mono text-[10.5px] text-ink-secondary">
        <span>N Baru</span>
        <span className="mx-1.5 text-rule">|</span>
        <span>/ Cari</span>
        <span className="mx-1.5 text-rule">|</span>
        <span>T Hari Ini</span>
        <span className="mx-1.5 text-rule">|</span>
        <span>[ ] Bulan</span>
      </div>
    </aside>
    )
  }

  return (
    <aside
      aria-label="Navigasi dan filter jadwal"
      className="flex h-full w-80 shrink-0 flex-col border-r border-rule bg-ivory"
    >
      {/* Editorial Wordmark Header */}
      <header className="flex items-center justify-between border-b border-rule px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="h-3 w-3 shrink-0 rounded-[2px] bg-vermilion"
          />
          <div>
            <h1 className="font-display text-xl font-bold leading-none tracking-tight text-ink">
              Chrono
            </h1>
            <p className="mt-1 text-[11px] font-medium text-ink-secondary">
              Meja jadwal konten lokal
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Buka pengaturan Chrono"
            title="Pengaturan"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-control bg-ivory text-ink-secondary transition hover:bg-linen hover:text-ink"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={true}
            aria-label="Ciutkan panel samping"
            title="Ciutkan panel samping"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-control bg-ivory text-ink-secondary transition hover:bg-linen hover:text-ink"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Primary Action + Inline Editorial Count Strip (no 3 boxy stat cards) */}
      <div className="border-b border-rule px-4 py-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCreatePost}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-vermilion px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-vermilion-hover active:bg-[#7E2412]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Jadwal Baru</span>
          </button>
          <button
            type="button"
            onClick={onImportFolder}
            aria-label="Import dari 1 folder konten lokal"
            title="Import 1 folder konten lokal"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-control bg-ivory text-ink transition hover:bg-linen"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Inline Status Summary Strip */}
        <div className="mt-3 flex items-center justify-between border-y border-rule py-2 text-xs">
          <button
            type="button"
            onClick={() => onStatusFilterChange(statusFilter === 'draft' ? 'all' : 'draft')}
            className={`inline-flex items-baseline gap-1 rounded px-1.5 py-0.5 transition hover:bg-linen ${
              statusFilter === 'draft' ? 'bg-linen font-bold text-ink' : 'text-ink-secondary'
            }`}
          >
            <span className="font-mono font-bold tabular-nums text-[#854D0E]">{draftCount}</span>
            <span>Draft</span>
          </button>
          <span aria-hidden="true" className="text-rule">
            /
          </span>
          <button
            type="button"
            onClick={() => onStatusFilterChange(statusFilter === 'ready' ? 'all' : 'ready')}
            className={`inline-flex items-baseline gap-1 rounded px-1.5 py-0.5 transition hover:bg-linen ${
              statusFilter === 'ready' ? 'bg-linen font-bold text-ink' : 'text-ink-secondary'
            }`}
          >
            <span className="font-mono font-bold tabular-nums text-[#1E3A5F]">{readyCount}</span>
            <span>Ready</span>
          </button>
          <span aria-hidden="true" className="text-rule">
            /
          </span>
          <button
            type="button"
            onClick={() => onStatusFilterChange(statusFilter === 'posted' ? 'all' : 'posted')}
            className={`inline-flex items-baseline gap-1 rounded px-1.5 py-0.5 transition hover:bg-linen ${
              statusFilter === 'posted' ? 'bg-linen font-bold text-ink' : 'text-ink-secondary'
            }`}
          >
            <span className="font-mono font-bold tabular-nums text-[#166534]">{postedCount}</span>
            <span>Posted</span>
          </button>
        </div>

        {/* Accessible ARIA Tablist */}
        <div
          role="tablist"
          aria-label="Mode panel samping"
          className="mt-3 grid grid-cols-2 border-b border-rule"
        >
          <button
            ref={overviewTabRef}
            role="tab"
            id="sidebar-tab-overview"
            aria-selected={activeTab === 'overview'}
            aria-controls="sidebar-panel-overview"
            tabIndex={activeTab === 'overview' ? 0 : -1}
            type="button"
            onClick={() => setActiveTab('overview')}
            onKeyDown={handleTabKeyDown}
            className={`-mb-px border-b-2 pb-2 text-xs font-semibold transition ${
              activeTab === 'overview'
                ? 'border-ink text-ink'
                : 'border-transparent text-ink-secondary hover:text-ink'
            }`}
          >
            Hari Ini &amp; Filter
          </button>
          <button
            ref={inboxTabRef}
            role="tab"
            id="sidebar-tab-inbox"
            aria-selected={activeTab === 'inbox'}
            aria-controls="sidebar-panel-inbox"
            tabIndex={activeTab === 'inbox' ? 0 : -1}
            type="button"
            onClick={() => setActiveTab('inbox')}
            onKeyDown={handleTabKeyDown}
            className={`-mb-px inline-flex items-center justify-center gap-1.5 border-b-2 pb-2 text-xs font-semibold transition ${
              activeTab === 'inbox'
                ? 'border-ink text-ink'
                : 'border-transparent text-ink-secondary hover:text-ink'
            }`}
          >
            <span>Inbox</span>
            {inboxItems.length > 0 && (
              <span className="rounded bg-ink px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-white">
                {inboxItems.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {activeTab === 'overview' ? (
          <div
            id="sidebar-panel-overview"
            role="tabpanel"
            aria-labelledby="sidebar-tab-overview"
          >
            {/* Search with explicit accessible label */}
            <div>
              <label htmlFor="sidebar-search" className="sr-only">
                Cari judul atau catatan konten
              </label>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-secondary"
                />
                <input
                  ref={searchInputRef}
                  id="sidebar-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder="Cari judul atau catatan..."
                  className="w-full rounded-md border border-control bg-ivory py-2 pl-9 pr-8 text-xs text-ink placeholder:text-ink-muted focus:border-ink"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchQueryChange('')}
                    aria-label="Hapus kata pencarian"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-secondary hover:bg-linen hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Overdue Unposted Section (shown only when real overdue posts exist) */}
            {overduePosts.length > 0 && (
              <section className="mt-5" aria-labelledby="overdue-heading">
                <div className="mb-2 flex items-center justify-between">
                  <h2
                    id="overdue-heading"
                    className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#991B1B]"
                  >
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Terlewat (Belum Dipost)</span>
                  </h2>
                  <span className="font-mono text-xs font-bold tabular-nums text-[#991B1B]">
                    {overduePosts.length}
                  </span>
                </div>

                <div className="divide-y divide-rule border-y border-[#E5A3A3] bg-[#FEF2F2]/60">
                  {overduePosts.map((post) => {
                    const dateLabel = new Date(post.scheduledAt).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short'
                    })
                    return (
                      <div key={post.id} className="flex items-center justify-between gap-2 px-2 py-2">
                        <button
                          type="button"
                          onClick={() => onSelectPost(post)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="font-mono text-[11px] font-semibold text-[#991B1B]">
                            {dateLabel}, {formatTimeID(post.scheduledAt)}
                          </div>
                          <p className="truncate text-xs font-semibold text-ink hover:underline">
                            {post.title}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveOverdueToToday(post)}
                          title="Geser jadwal ke hari ini"
                          aria-label={`Geser ${post.title} ke hari ini`}
                          className="inline-flex shrink-0 items-center gap-1 rounded border border-control bg-ivory px-2 py-1 text-[11px] font-semibold text-ink transition hover:bg-linen"
                        >
                          <CalendarArrowUp className="h-3 w-3" aria-hidden="true" />
                          <span>Hari Ini</span>
                        </button>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}

            {/* Today's Schedule: Flattened hairline-divided editorial list */}
            <section className="mt-5" aria-labelledby="today-heading">
              <div className="mb-2 flex items-center justify-between">
                <h2
                  id="today-heading"
                  className="text-xs font-bold tracking-wide text-ink"
                >
                  Jadwal Hari Ini
                </h2>
                <span className="font-mono text-xs font-semibold tabular-nums text-ink-secondary">
                  {todayPosts.length}
                </span>
              </div>

              {todayPosts.length === 0 ? (
                <div className="border-y border-rule py-4">
                  <p className="text-xs font-medium text-ink-secondary">
                    Belum ada jadwal untuk hari ini.
                  </p>
                  <button
                    type="button"
                    onClick={onCreatePost}
                    className="mt-2 text-xs font-semibold text-vermilion-text underline underline-offset-2 hover:text-vermilion-hover"
                  >
                    Tambah jadwal pertama
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-rule border-y border-rule">
                  {todayPosts.map((post) => {
                    const statusMeta = getStatusMeta(post.status)
                    const enabledPlatforms = platforms.filter((p) => post.platforms[p.id]?.enabled)
                    const thumbUrl = post.thumbnailPath ? toMediaUrl(post.thumbnailPath) : ''
                    return (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => onSelectPost(post)}
                        className="group flex w-full items-start gap-2.5 py-2.5 text-left transition hover:bg-linen/70"
                      >
                        {thumbUrl && (
                          <img
                            src={thumbUrl}
                            alt=""
                            width={40}
                            height={40}
                            className="h-10 w-10 shrink-0 rounded border border-rule object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold tabular-nums text-vermilion-text">
                              {formatTimeID(post.scheduledAt)}
                            </span>
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10.5px] font-semibold ${statusMeta.bg} ${statusMeta.text} ${statusMeta.border}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs font-semibold text-ink group-hover:underline">
                            {post.title}
                          </p>
                          {enabledPlatforms.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-ink-secondary">
                              {enabledPlatforms.map((platform) => {
                                const isPosted = post.platforms[platform.id]?.posted
                                return (
                                  <span
                                    key={platform.id}
                                    className="inline-flex items-center gap-1"
                                  >
                                    <span
                                      aria-hidden="true"
                                      className="h-1.5 w-1.5 rounded-full"
                                      style={{ backgroundColor: platform.color }}
                                    />
                                    <span>{platform.name}</span>
                                    {isPosted && (
                                      <Check
                                        className="h-3 w-3 text-[#166534]"
                                        aria-label="Sudah dipost"
                                      />
                                    )}
                                  </span>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>

            {/* Filters */}
            <section className="mt-6" aria-labelledby="filter-heading">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="filter-heading" className="text-xs font-bold tracking-wide text-ink">
                  Filter Kalender
                </h2>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      onStatusFilterChange('all')
                      onPlatformFilterChange('all')
                      onSearchQueryChange('')
                    }}
                    className="text-xs font-semibold text-vermilion-text underline underline-offset-2 hover:text-vermilion-hover"
                  >
                    Reset filter
                  </button>
                )}
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-semibold text-ink-secondary">Status</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {STATUS_OPTIONS.map((opt) => {
                    const active = statusFilter === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onStatusFilterChange(opt.value)}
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

              <div className="mt-4">
                <p className="mb-1.5 text-[11px] font-semibold text-ink-secondary">Platform</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    aria-pressed={platformFilter === 'all'}
                    onClick={() => onPlatformFilterChange('all')}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${
                      platformFilter === 'all'
                        ? 'border-ink bg-ink text-white'
                        : 'border-control bg-ivory text-ink hover:bg-linen'
                    }`}
                  >
                    Semua
                  </button>
                  {platforms.map((platform) => {
                    const active = platformFilter === platform.id
                    return (
                      <button
                        key={platform.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onPlatformFilterChange(platform.id)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'border-ink bg-ink text-white'
                            : 'border-control bg-ivory text-ink hover:bg-linen'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: active ? '#FFFFFF' : platform.color }}
                        />
                        <span>{platform.name}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </section>
          </div>
        ) : (
          /* Inbox Tab Panel */
          <div id="sidebar-panel-inbox" role="tabpanel" aria-labelledby="sidebar-tab-inbox">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-xs font-bold tracking-wide text-ink">Belum Dijadwalkan</h2>
                {rootFolderPath && (
                  <p
                    className="truncate font-mono text-[11px] text-ink-secondary"
                    title={rootFolderPath}
                  >
                    {getFileName(rootFolderPath)}
                  </p>
                )}
              </div>
              {rootFolderPath && (
                <button
                  type="button"
                  onClick={onRefreshInbox}
                  disabled={inboxLoading}
                  aria-label="Scan ulang root folder"
                  className="inline-flex items-center gap-1 rounded-md border border-control bg-ivory px-2.5 py-1 text-xs font-semibold text-ink transition hover:bg-linen disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${inboxLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{inboxLoading ? 'Memindai...' : 'Scan'}</span>
                </button>
              )}
            </div>

            {!rootFolderPath ? (
              <div className="border-y border-rule py-5">
                <p className="text-xs font-semibold text-ink">Root folder belum diatur</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  Pilih folder induk kontenmu agar subfolder baru otomatis muncul di sini dan bisa
                  langsung diseret ke kalender.
                </p>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="mt-3 rounded-md bg-ink px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-ink-secondary"
                >
                  Atur Root Folder
                </button>
              </div>
            ) : inboxItems.length === 0 ? (
              <div className="border-y border-rule py-5">
                <p className="text-xs font-semibold text-ink">
                  Semua folder di root sudah dijadwalkan.
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  Tambahkan subfolder konten baru di Windows Explorer, lalu klik Scan.
                </p>
              </div>
            ) : (
              <>
                <div className="mb-3 space-y-2 border-b border-rule pb-3">
                  {(() => {
                    const readyInboxCount = inboxItems.filter((i) => !i.isRendering).length
                    return (
                      <button
                        type="button"
                        disabled={readyInboxCount === 0}
                        onClick={onAutoScheduleAllInbox}
                        className="flex w-full items-center justify-center gap-1.5 rounded-md bg-ink px-3 py-2 text-xs font-semibold text-white transition hover:bg-ink-secondary disabled:opacity-50"
                      >
                        <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Jadwalkan Semua Otomatis ({readyInboxCount})</span>
                      </button>
                    )
                  })()}
                  <p className="text-[11px] leading-snug text-ink-secondary">
                    Dipantau otomatis. Seret kartu ke tanggal di kalender atau klik Auto untuk slot
                    kosong terdekat.
                  </p>
                </div>

                <div ref={inboxListRef} className="space-y-2.5">
                  {inboxItems.map((item) => {
                    const thumbUrl = item.thumbnailPath ? toMediaUrl(item.thumbnailPath) : ''
                    const detectedIds = Object.keys(item.detectedCaptions)
                    const displayTitle = item.meta?.title || item.folderName
                    const rendering = Boolean(item.isRendering)
                    const qaWarnings = item.qaWarnings || []
                    return (
                      <div
                        key={item.folderPath}
                        data-folder-path={item.folderPath}
                        data-title={displayTitle}
                        className={`${
                          rendering
                            ? 'cursor-default border-rule bg-linen/70 opacity-90'
                            : 'chrono-inbox-card cursor-grab border-control/70 bg-paper/70 hover:border-ink hover:bg-paper active:cursor-grabbing'
                        } rounded-md border p-2.5 transition`}
                      >
                        <div className="flex items-start gap-2">
                          <GripVertical
                            aria-hidden="true"
                            className={`mt-1 h-4 w-4 shrink-0 ${
                              rendering ? 'text-rule' : 'text-ink-secondary'
                            }`}
                          />
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt=""
                              width={40}
                              height={40}
                              className="h-10 w-10 shrink-0 rounded border border-rule object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-rule bg-linen text-ink-secondary">
                              <Film className="h-4 w-4" aria-hidden="true" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p
                              className="truncate text-xs font-semibold text-ink"
                              title={displayTitle}
                            >
                              {displayTitle}
                            </p>
                            {rendering ? (
                              <div className="mt-1 inline-flex items-center gap-1 rounded border border-[#AFC6DE] bg-[#EEF4FA] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#1E3A5F]">
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                                <span>Sedang render...</span>
                              </div>
                            ) : (
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-ink-secondary">
                                {item.videoPath && (
                                  <span className="inline-flex items-center gap-1">
                                    <Film className="h-3 w-3" aria-hidden="true" />
                                    Video
                                  </span>
                                )}
                                {detectedIds.length > 0 && (
                                  <span className="inline-flex items-center gap-1 font-medium text-ink">
                                    <FileText className="h-3 w-3" aria-hidden="true" />
                                    {detectedIds.length} caption
                                  </span>
                                )}
                                {item.meta?.title && (
                                  <span className="rounded border border-rule bg-ivory px-1 font-mono text-[10px] text-ink-secondary">
                                    meta
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {!rendering && qaWarnings.length > 0 && (
                          <div
                            className="mt-2 rounded border border-[#E2C86B] bg-[#FEF9C3] px-2 py-1 text-[11px] text-[#854D0E]"
                            title={qaWarnings.join(' | ')}
                          >
                            <div className="flex items-start gap-1.5">
                              <AlertTriangle
                                className="mt-0.5 h-3 w-3 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="line-clamp-2 font-medium">
                                {qaWarnings.join(', ')}
                              </span>
                            </div>
                          </div>
                        )}

                        <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-rule pt-2">
                          <button
                            type="button"
                            onClick={() => handleOpenInboxExplorer(item)}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs font-medium text-ink-secondary transition hover:bg-linen hover:text-ink"
                          >
                            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Explorer</span>
                          </button>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={rendering}
                              onClick={() => onAutoScheduleInboxItem(item)}
                              title="Jadwalkan otomatis ke slot kosong terdekat"
                              className="inline-flex items-center gap-1 rounded-md bg-vermilion px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-vermilion-hover disabled:opacity-45"
                            >
                              <CalendarCheck className="h-3 w-3" aria-hidden="true" />
                              <span>Auto</span>
                            </button>
                            <button
                              type="button"
                              disabled={rendering}
                              onClick={() => onScheduleInboxItem(item)}
                              className="rounded-md border border-control bg-ivory px-2 py-1 text-xs font-semibold text-ink transition hover:bg-linen disabled:opacity-45"
                            >
                              Atur
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>
      {/* Keyboard Shortcut Footer */}
      <div className="border-t border-rule bg-paper px-4 py-2 font-mono text-[10.5px] text-ink-secondary">
        <span>N Baru</span>
        <span className="mx-1.5 text-rule">|</span>
        <span>/ Cari</span>
        <span className="mx-1.5 text-rule">|</span>
        <span>T Hari Ini</span>
        <span className="mx-1.5 text-rule">|</span>
        <span>[ ] Bulan</span>
      </div>
    </aside>
  )
}
