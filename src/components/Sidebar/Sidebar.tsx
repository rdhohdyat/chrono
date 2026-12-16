import {
  CalendarDays,
  Check,
  Clock,
  Filter,
  FolderPlus,
  Plus,
  Search,
  X
} from 'lucide-react'
import { ContentPost, PlatformConfig, PostStatus } from '../../types'
import { formatTimeID, getStatusMeta, isTodayIso, toMediaUrl } from '../../utils/media'

interface SidebarProps {
  posts: ContentPost[]
  platforms: PlatformConfig[]
  statusFilter: PostStatus | 'all'
  platformFilter: string
  searchQuery: string
  onStatusFilterChange: (status: PostStatus | 'all') => void
  onPlatformFilterChange: (platformId: string) => void
  onSearchQueryChange: (query: string) => void
  onCreatePost: () => void
  onImportFolder: () => void
  onSelectPost: (post: ContentPost) => void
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
  statusFilter,
  platformFilter,
  searchQuery,
  onStatusFilterChange,
  onPlatformFilterChange,
  onSearchQueryChange,
  onCreatePost,
  onImportFolder,
  onSelectPost
}: SidebarProps) {
  const todayPosts = posts
    .filter((p) => isTodayIso(p.scheduledAt))
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())

  const readyCount = posts.filter((p) => p.status === 'ready').length
  const postedCount = posts.filter((p) => p.status === 'posted').length
  const draftCount = posts.filter((p) => p.status === 'draft').length

  const hasActiveFilters =
    statusFilter !== 'all' || platformFilter !== 'all' || searchQuery.trim().length > 0

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-r border-slate-200 bg-white">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight tracking-tight text-slate-900">
              Chrono
            </h1>
            <p className="text-[11px] font-medium text-slate-500">Content Scheduler</p>
          </div>
        </div>
      </div>

      {/* Primary Actions */}
      <div className="border-b border-slate-100 p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCreatePost}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 active:scale-[0.99]"
          >
            <Plus className="h-4 w-4" />
            <span>Jadwal Baru</span>
          </button>
          <button
            type="button"
            onClick={onImportFolder}
            title="Import langsung dari 1 folder konten lokal"
            className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2.5 text-slate-700 shadow-soft transition hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-700"
          >
            <FolderPlus className="h-4 w-4" />
          </button>
        </div>

        {/* Compact Summary Stats */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-2 text-center">
            <div className="text-base font-bold tabular-nums text-amber-600">{draftCount}</div>
            <div className="text-[10.5px] font-medium text-slate-500">Draft</div>
          </div>
          <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-2 text-center">
            <div className="text-base font-bold tabular-nums text-indigo-600">{readyCount}</div>
            <div className="text-[10.5px] font-medium text-slate-500">Ready</div>
          </div>
          <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-2 text-center">
            <div className="text-base font-bold tabular-nums text-emerald-600">{postedCount}</div>
            <div className="text-[10.5px] font-medium text-slate-500">Posted</div>
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {/* Search */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Cari judul konten..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Today's Schedule Widget */}
        <section className="mt-5">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Clock className="h-3.5 w-3.5 text-indigo-500" />
              <span>Jadwal Hari Ini</span>
            </div>
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-indigo-700">
              {todayPosts.length}
            </span>
          </div>

          {todayPosts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-4 text-center">
              <p className="text-xs font-medium text-slate-500">Belum ada jadwal hari ini</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Klik tanggal di kalender untuk menambah jadwal.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {todayPosts.map((post) => {
                const statusMeta = getStatusMeta(post.status)
                const enabledPlatforms = platforms.filter((p) => post.platforms[p.id]?.enabled)
                const thumbUrl = post.thumbnailPath ? toMediaUrl(post.thumbnailPath) : ''
                return (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => onSelectPost(post)}
                    className="group flex w-full items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition hover:border-indigo-300 hover:bg-indigo-50/30 hover:shadow-soft"
                  >
                    {thumbUrl && (
                      <img
                        src={thumbUrl}
                        alt=""
                        className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold tabular-nums text-indigo-600">
                          {formatTimeID(post.scheduledAt)}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.bg} ${statusMeta.text} ${statusMeta.border}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs font-semibold text-slate-800 group-hover:text-indigo-900">
                        {post.title}
                      </p>
                      {enabledPlatforms.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {enabledPlatforms.map((platform) => {
                            const isPosted = post.platforms[platform.id]?.posted
                            return (
                              <span
                                key={platform.id}
                                className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                              >
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: platform.color }}
                                />
                                {platform.name}
                                {isPosted && <Check className="h-2.5 w-2.5 text-emerald-600" />}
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
        <section className="mt-6">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <span>Filter Kalender</span>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  onStatusFilterChange('all')
                  onPlatformFilterChange('all')
                  onSearchQueryChange('')
                }}
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Reset
              </button>
            )}
          </div>

          {/* Status Filter */}
          <div>
            <p className="mb-1.5 text-[11px] font-medium text-slate-500">Status</p>
            <div className="grid grid-cols-2 gap-1.5">
              {STATUS_OPTIONS.map((opt) => {
                const active = statusFilter === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onStatusFilterChange(opt.value)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Platform Filter */}
          <div className="mt-4">
            <p className="mb-1.5 text-[11px] font-medium text-slate-500">Platform</p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onPlatformFilterChange('all')}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  platformFilter === 'all'
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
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
                    onClick={() => onPlatformFilterChange(platform.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: active ? '#ffffff' : platform.color }}
                    />
                    <span>{platform.name}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </section>
      </div>
    </aside>
  )
}
