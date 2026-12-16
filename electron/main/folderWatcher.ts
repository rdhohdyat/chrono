import fs from 'fs'
import path from 'path'
import { ContentPost } from '../../src/types'
import {
  buildPostFromScannedFolderMain,
  normalizeWinPath,
  scanRootFolderInbox
} from './folderScanner'
import { sendNativeNotification } from './reminderEngine'
import { getPosts, getSettings, upsertPost } from './store'

interface SizeTracker {
  size: number
  lastChangedMs: number
}

const STABILITY_WINDOW_MS = 3000
const ZERO_BYTE_GRACE_MS = 20000

let watcher: fs.FSWatcher | null = null
let pollTimer: NodeJS.Timeout | null = null
let debounceTimer: NodeJS.Timeout | null = null
let currentRootPath = ''
let lastInboxSignature = ''

const fileTrackers = new Map<string, SizeTracker>()
const renderingFolders = new Set<string>()
const autoScheduledSessionFolders = new Set<string>()

let callbacks: {
  onInboxChanged: () => void
  onPostsChanged: () => void
  onOpenPost: (postId: string) => void
} | null = null

const parseSlotTime = (slot: string): { hours: number; minutes: number } | null => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(slot.trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return { hours, minutes }
}

const toLocalDayKeyMain = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const resolveActiveSlotsMain = (
  allSlots: string[],
  activeSlots: string[] | undefined,
  perDay: 1 | 2
): string[] => {
  const normalize = (list: string[]): string[] =>
    Array.from(
      new Set(
        list
          .map(parseSlotTime)
          .filter((t): t is { hours: number; minutes: number } => Boolean(t))
          .map((t) => `${String(t.hours).padStart(2, '0')}:${String(t.minutes).padStart(2, '0')}`)
      )
    ).sort()

  const preset = normalize(allSlots)
  const fallbackPreset = preset.length > 0 ? preset : ['14:00', '18:00']
  const active = normalize(activeSlots || [])

  if (perDay === 1) {
    return [active[0] || fallbackPreset[0] || '14:00']
  }

  const picked = [...active.slice(0, 2)]
  for (const candidate of [...fallbackPreset, '14:00', '18:00']) {
    if (picked.length >= 2) break
    if (!picked.includes(candidate)) {
      picked.push(candidate)
    }
  }
  return picked.sort()
}

const findNextFreeSlotMain = (
  existingPosts: ContentPost[],
  allSlots: string[],
  activeSlots: string[] | undefined,
  perDay: 1 | 2
): Date | null => {
  const effectiveSlots = resolveActiveSlotsMain(allSlots, activeSlots, perDay)
  const dailyLimit = perDay === 2 ? 2 : 1

  const occupied: number[] = []
  const countByDay = new Map<string, number>()

  for (const post of existingPosts) {
    const d = new Date(post.scheduledAt)
    const ms = d.getTime()
    if (Number.isNaN(ms)) continue
    occupied.push(ms)
    const key = toLocalDayKeyMain(d)
    countByDay.set(key, (countByDay.get(key) || 0) + 1)
  }

  const now = new Date()
  const minMs = now.getTime() + 5 * 60 * 1000
  const thresholdMs = 30 * 60 * 1000

  const cursor = new Date(now)
  cursor.setHours(0, 0, 0, 0)

  for (let dayOffset = 0; dayOffset < 365; dayOffset++) {
    const day = new Date(cursor)
    day.setDate(cursor.getDate() + dayOffset)
    const dayKey = toLocalDayKeyMain(day)
    if ((countByDay.get(dayKey) || 0) >= dailyLimit) continue

    for (const slot of effectiveSlots) {
      const parsed = parseSlotTime(slot)
      if (!parsed) continue
      const candidate = new Date(day)
      candidate.setHours(parsed.hours, parsed.minutes, 0, 0)
      const ms = candidate.getTime()

      if (ms < minMs) continue
      if (occupied.some((ts) => Math.abs(ts - ms) < thresholdMs)) continue
      return candidate
    }
  }

  return null
}

const formatSlotLabel = (d: Date): string => {
  return d.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
}

export const getRenderingFolderSet = (): Set<string> => {
  return new Set(renderingFolders)
}

const evaluateRootFolder = (): void => {
  const settings = getSettings()
  const rootPath = settings.rootFolderPath
  if (!rootPath || !fs.existsSync(rootPath)) {
    renderingFolders.clear()
    return
  }

  const nowMs = Date.now()
  const posts = getPosts()
  const inbox = scanRootFolderInbox(rootPath, settings.platforms, posts)

  const seenFolderKeys = new Set<string>()
  const nextRendering = new Set<string>()
  const newlyReadyFolders = []

  for (const item of inbox) {
    const folderKey = normalizeWinPath(item.folderPath)
    seenFolderKeys.add(folderKey)

    if (item.videoPath && fs.existsSync(item.videoPath)) {
      let size = 0
      let mtimeMs = nowMs
      try {
        const st = fs.statSync(item.videoPath)
        size = st.size
        mtimeMs = st.mtimeMs
      } catch {
        nextRendering.add(folderKey)
        continue
      }

      const prev = fileTrackers.get(folderKey)
      if (!prev) {
        fileTrackers.set(folderKey, { size, lastChangedMs: nowMs })
        // If file was modified very recently (< 4s), wait one stability cycle before declaring ready
        if (nowMs - mtimeMs < 4000 || (size === 0 && nowMs - mtimeMs < ZERO_BYTE_GRACE_MS)) {
          nextRendering.add(folderKey)
        }
      } else if (prev.size !== size) {
        fileTrackers.set(folderKey, { size, lastChangedMs: nowMs })
        nextRendering.add(folderKey)
      } else {
        const stableFor = nowMs - prev.lastChangedMs
        if (size === 0 && nowMs - mtimeMs < ZERO_BYTE_GRACE_MS) {
          nextRendering.add(folderKey)
        } else if (stableFor < STABILITY_WINDOW_MS && nowMs - mtimeMs < 5000) {
          nextRendering.add(folderKey)
        } else if (size > 0) {
          newlyReadyFolders.push(item)
        }
      }
    } else {
      // Folder exists but video not written yet: if created < 15s ago, treat as rendering
      if (nowMs - item.updatedAtMs < 15000) {
        nextRendering.add(folderKey)
      }
    }
  }

  // Cleanup stale trackers
  for (const key of fileTrackers.keys()) {
    if (!seenFolderKeys.has(key)) {
      fileTrackers.delete(key)
    }
  }

  renderingFolders.clear()
  for (const key of nextRendering) {
    renderingFolders.add(key)
  }

  // Optional: Auto-schedule newly rendered folders into the next free slot (14:00 / 18:00)
  let autoScheduledAny = false
  if (settings.autoScheduleNewFolders && newlyReadyFolders.length > 0) {
    let workingPosts = getPosts()
    for (const folder of newlyReadyFolders) {
      const key = normalizeWinPath(folder.folderPath)
      if (autoScheduledSessionFolders.has(key)) continue
      if (
        workingPosts.some(
          (p) => p.folderPath && normalizeWinPath(p.folderPath) === key
        )
      ) {
        continue
      }

      const slot = findNextFreeSlotMain(
        workingPosts,
        settings.autoScheduleSlots,
        settings.autoScheduleActiveSlots,
        settings.autoSchedulePerDay
      )
      if (!slot) continue

      const newPost = buildPostFromScannedFolderMain(folder, settings.platforms, slot)
      const saved = upsertPost(newPost)
      workingPosts = [...workingPosts, saved]
      autoScheduledSessionFolders.add(key)
      autoScheduledAny = true

      sendNativeNotification(
        'Konten AI Dijadwalkan Otomatis',
        `${saved.title} masuk slot ${formatSlotLabel(slot)}`,
        () => callbacks?.onOpenPost(saved.id)
      )
    }
  }

  if (autoScheduledAny) {
    callbacks?.onPostsChanged()
    callbacks?.onInboxChanged()
    lastInboxSignature = ''
    return
  }

  // Notify renderer only when visible Inbox signature changed
  const signature = inbox
    .map(
      (i) =>
        `${i.folderPath}|${i.videoPath || ''}|${i.videoSizeBytes || 0}|${i.thumbnailPath || ''}|${
          Object.keys(i.detectedCaptions).length
        }|${renderingFolders.has(normalizeWinPath(i.folderPath)) ? 1 : 0}`
    )
    .join(';;')

  if (signature !== lastInboxSignature) {
    lastInboxSignature = signature
    callbacks?.onInboxChanged()
  }
}

const scheduleDebouncedEval = (): void => {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debounceTimer = null
    evaluateRootFolder()
  }, 800)
}

export const stopRootFolderWatcher = (): void => {
  if (watcher) {
    watcher.close()
    watcher = null
  }
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  currentRootPath = ''
}

export const startRootFolderWatcher = (cbs: {
  onInboxChanged: () => void
  onPostsChanged: () => void
  onOpenPost: (postId: string) => void
}): void => {
  callbacks = cbs
  restartRootFolderWatcher()
}

export const restartRootFolderWatcher = (): void => {
  stopRootFolderWatcher()

  const settings = getSettings()
  const rootPath = settings.rootFolderPath
  if (!rootPath || !fs.existsSync(rootPath)) {
    renderingFolders.clear()
    return
  }

  currentRootPath = path.resolve(rootPath)
  lastInboxSignature = ''

  try {
    watcher = fs.watch(currentRootPath, { recursive: true }, () => {
      scheduleDebouncedEval()
    })
    watcher.on('error', (err) => {
      console.error('[folderWatcher] fs.watch error:', err)
    })
  } catch (err) {
    console.warn('[folderWatcher] Falling back to polling:', err)
  }

  // Initial pass + 4-second stability/polling safety net
  evaluateRootFolder()
  pollTimer = setInterval(evaluateRootFolder, 4000)
}
