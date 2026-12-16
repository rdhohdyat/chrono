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

const parseSlotTime = (slot: string): { hours: number; minutes: number } | null => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(slot.trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return { hours, minutes }
}

export const normalizeSlots = (slots: string[]): string[] => {
  const valid = slots
    .map((s) => parseSlotTime(s))
    .filter((t): t is { hours: number; minutes: number } => Boolean(t))
    .map((t) => `${String(t.hours).padStart(2, '0')}:${String(t.minutes).padStart(2, '0')}`)
  const unique = Array.from(new Set(valid)).sort()
  return unique.length > 0 ? unique : ['14:00', '18:00']
}

const isSlotOccupied = (candidateMs: number, occupiedTimestamps: number[]): boolean => {
  // Treat a slot as taken if another post sits within 30 minutes of it
  const thresholdMs = 30 * 60 * 1000
  return occupiedTimestamps.some((ts) => Math.abs(ts - candidateMs) < thresholdMs)
}

export const findNextAvailableSlots = (
  existingPosts: ContentPost[],
  slots: string[],
  count = 1,
  fromDate: Date = new Date()
): Date[] => {
  const sortedSlots = normalizeSlots(slots)
  const occupied = existingPosts
    .map((p) => new Date(p.scheduledAt).getTime())
    .filter((ms) => !Number.isNaN(ms))

  const minMs = fromDate.getTime() + 5 * 60 * 1000
  const results: Date[] = []

  const cursorDay = new Date(fromDate)
  cursorDay.setHours(0, 0, 0, 0)

  // Search up to 365 days ahead
  for (let dayOffset = 0; dayOffset < 365 && results.length < count; dayOffset++) {
    const day = new Date(cursorDay)
    day.setDate(cursorDay.getDate() + dayOffset)

    for (const slot of sortedSlots) {
      if (results.length >= count) break
      const parsed = parseSlotTime(slot)
      if (!parsed) continue

      const candidate = new Date(day)
      candidate.setHours(parsed.hours, parsed.minutes, 0, 0)
      const candidateMs = candidate.getTime()

      if (candidateMs < minMs) continue
      if (isSlotOccupied(candidateMs, occupied)) continue

      results.push(candidate)
      occupied.push(candidateMs)
    }
  }

  return results
}

export const findBestSlotOnDate = (
  targetDate: Date,
  existingPosts: ContentPost[],
  slots: string[]
): Date => {
  const sortedSlots = normalizeSlots(slots)
  const occupied = existingPosts
    .map((p) => new Date(p.scheduledAt).getTime())
    .filter((ms) => !Number.isNaN(ms))

  const nowMs = Date.now()

  for (const slot of sortedSlots) {
    const parsed = parseSlotTime(slot)
    if (!parsed) continue
    const candidate = new Date(targetDate)
    candidate.setHours(parsed.hours, parsed.minutes, 0, 0)
    const candidateMs = candidate.getTime()

    // If clicking today, prefer future slots first
    if (isSameDay(candidate, new Date()) && candidateMs < nowMs) continue
    if (!isSlotOccupied(candidateMs, occupied)) {
      return candidate
    }
  }

  // Fallback to first configured slot on that date
  const fallback = parseSlotTime(sortedSlots[0]) || { hours: 14, minutes: 0 }
  const result = new Date(targetDate)
  result.setHours(fallback.hours, fallback.minutes, 0, 0)
  return result
}
