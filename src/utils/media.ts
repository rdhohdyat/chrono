import { ContentPost, PlatformConfig, PlatformPostEntry, PostStatus, ScannedFolderData } from '../types'

export const toMediaUrl = (localPath?: string, cacheKey?: number): string => {
  if (!localPath) return ''
  const encoded = encodeURIComponent(localPath)
  return cacheKey ? `media://local?path=${encoded}&t=${cacheKey}` : `media://local?path=${encoded}`
}

export const getFileName = (filePath?: string): string => {
  if (!filePath) return ''
  const parts = filePath.split(/[/\\]/)
  return parts[parts.length - 1] || filePath
}

export const toDateTimeLocalValue = (isoOrDate: string | Date): string => {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export const formatTimeID = (iso: string): string => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '--:--'
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export const formatDateTimeID = (iso: string): string => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
}

export const isSameDay = (a: Date, b: Date): boolean => {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export const isTodayIso = (iso: string): boolean => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return false
  return isSameDay(d, new Date())
}

export const getStatusMeta = (
  status: PostStatus
): { label: string; short: string; bg: string; text: string; border: string; dot: string } => {
  switch (status) {
    case 'posted':
      return {
        label: 'Posted',
        short: 'Selesai',
        bg: 'bg-[#EAF7EE]',
        text: 'text-[#166534]',
        border: 'border-[#9AD0AC]',
        dot: '#166534'
      }
    case 'ready':
      return {
        label: 'Ready',
        short: 'Siap',
        bg: 'bg-[#EEF4FA]',
        text: 'text-[#1E3A5F]',
        border: 'border-[#AFC6DE]',
        dot: '#1E3A5F'
      }
    default:
      return {
        label: 'Draft',
        short: 'Draft',
        bg: 'bg-[#FEF9C3]',
        text: 'text-[#854D0E]',
        border: 'border-[#E2C86B]',
        dot: '#854D0E'
      }
  }
}

export const countHashtags = (text: string): number => {
  const matches = text.match(/#[\p{L}\p{N}_]+/gu)
  return matches ? matches.length : 0
}

export const createPostFromScannedFolder = (
  folder: ScannedFolderData,
  platforms: PlatformConfig[],
  scheduledDate: Date
): ContentPost => {
  const now = new Date().toISOString()
  const detectedIds = Object.keys(folder.detectedCaptions)
  const platformMap: Record<string, PlatformPostEntry> = {}

  for (const p of platforms) {
    const detected = folder.detectedCaptions[p.id]
    const shouldEnable =
      detectedIds.length > 0 ? Boolean(detected) : p.isDefault
    platformMap[p.id] = {
      enabled: shouldEnable,
      posted: false,
      caption: detected?.caption || '',
      captionFilePath: detected?.captionFilePath
    }
  }

  // Clean folder title (strip leading YYYY-MM-DD_ if present for nicer readability)
  const cleanTitle = folder.folderName
    .replace(/^\d{4}-\d{2}-\d{2}[_\-\s]+/, '')
    .replace(/[_-]+/g, ' ')
    .trim()

  return {
    id: crypto.randomUUID(),
    title: cleanTitle || folder.folderName,
    scheduledAt: scheduledDate.toISOString(),
    status: folder.videoPath ? 'ready' : 'draft',
    folderPath: folder.folderPath,
    videoPath: folder.videoPath,
    thumbnailPath: folder.thumbnailPath,
    platforms: platformMap,
    reminderEnabled: true,
    remindedBefore: false,
    remindedOnTime: false,
    createdAt: now,
    updatedAt: now
  }
}

export const getEnabledPlatformIds = (
  post: ContentPost,
  platforms: PlatformConfig[]
): string[] => {
  return platforms.filter((p) => post.platforms[p.id]?.enabled).map((p) => p.id)
}
