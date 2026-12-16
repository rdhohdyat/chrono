import { app } from 'electron'
import fs from 'fs'
import path from 'path'
import { AppSettings, ContentPost, DEFAULT_SETTINGS } from '../../src/types'

const getDataDir = (): string => {
  const dir = path.join(app.getPath('userData'), 'data')
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
  return dir
}

const getPostsFilePath = (): string => path.join(getDataDir(), 'posts.json')
const getSettingsFilePath = (): string => path.join(getDataDir(), 'settings.json')

const atomicWriteJson = (filePath: string, data: unknown): void => {
  const tempPath = `${filePath}.tmp`
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8')
  fs.renameSync(tempPath, filePath)
}

const ensureDailyBackup = (posts: ContentPost[]): void => {
  try {
    const backupDir = path.join(getDataDir(), 'backups')
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true })
    }
    const today = new Date().toISOString().slice(0, 10)
    const backupFile = path.join(backupDir, `posts-${today}.json`)
    if (!fs.existsSync(backupFile)) {
      fs.writeFileSync(backupFile, JSON.stringify(posts, null, 2), 'utf-8')
      // Keep only the 7 most recent daily backups
      const files = fs
        .readdirSync(backupDir)
        .filter((f) => f.startsWith('posts-') && f.endsWith('.json'))
        .sort()
      while (files.length > 7) {
        const oldest = files.shift()
        if (oldest) {
          fs.unlinkSync(path.join(backupDir, oldest))
        }
      }
    }
  } catch (err) {
    console.error('[store] Failed to create daily backup:', err)
  }
}

export const getPosts = (): ContentPost[] => {
  const filePath = getPostsFilePath()
  if (!fs.existsSync(filePath)) {
    return []
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf-8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as ContentPost[]) : []
  } catch (err) {
    console.error('[store] Failed to read posts.json:', err)
    return []
  }
}

export const saveAllPosts = (posts: ContentPost[]): ContentPost[] => {
  atomicWriteJson(getPostsFilePath(), posts)
  ensureDailyBackup(posts)
  return posts
}

export const upsertPost = (post: ContentPost): ContentPost => {
  const posts = getPosts()
  const now = new Date().toISOString()
  const idx = posts.findIndex((p) => p.id === post.id)
  const nextPost: ContentPost = {
    ...post,
    createdAt: idx >= 0 ? posts[idx].createdAt : post.createdAt || now,
    updatedAt: now
  }

  // Reset reminder flags if scheduledAt changed
  if (idx >= 0 && posts[idx].scheduledAt !== post.scheduledAt) {
    nextPost.remindedBefore = false
    nextPost.remindedOnTime = false
  }

  if (idx >= 0) {
    posts[idx] = nextPost
  } else {
    posts.push(nextPost)
  }

  saveAllPosts(posts)
  return nextPost
}

export const deletePostById = (id: string): boolean => {
  const posts = getPosts()
  const filtered = posts.filter((p) => p.id !== id)
  if (filtered.length === posts.length) return false
  saveAllPosts(filtered)
  return true
}

export const getSettings = (): AppSettings => {
  const filePath = getSettingsFilePath()
  if (!fs.existsSync(filePath)) {
    return {
      ...DEFAULT_SETTINGS,
      platforms: [...DEFAULT_SETTINGS.platforms],
      autoScheduleSlots: [...DEFAULT_SETTINGS.autoScheduleSlots],
      autoScheduleActiveSlots: [...DEFAULT_SETTINGS.autoScheduleActiveSlots]
    }
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf-8')
    const parsed = JSON.parse(raw) as Partial<AppSettings>
    const slots =
      Array.isArray(parsed.autoScheduleSlots) && parsed.autoScheduleSlots.length > 0
        ? parsed.autoScheduleSlots
        : [...DEFAULT_SETTINGS.autoScheduleSlots]
    const perDay: 1 | 2 = parsed.autoSchedulePerDay === 2 ? 2 : 1
    const activeSlots =
      Array.isArray(parsed.autoScheduleActiveSlots) && parsed.autoScheduleActiveSlots.length > 0
        ? parsed.autoScheduleActiveSlots
        : perDay === 2
          ? slots.slice(0, 2)
          : [slots[0] || '14:00']

    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      platforms:
        Array.isArray(parsed.platforms) && parsed.platforms.length > 0
          ? parsed.platforms
          : [...DEFAULT_SETTINGS.platforms],
      autoScheduleSlots: slots,
      autoSchedulePerDay: perDay,
      autoScheduleActiveSlots: activeSlots
    }
  } catch (err) {
    console.error('[store] Failed to read settings.json:', err)
    return {
      ...DEFAULT_SETTINGS,
      platforms: [...DEFAULT_SETTINGS.platforms],
      autoScheduleSlots: [...DEFAULT_SETTINGS.autoScheduleSlots],
      autoScheduleActiveSlots: [...DEFAULT_SETTINGS.autoScheduleActiveSlots]
    }
  }
}

export const saveSettings = (settings: AppSettings): AppSettings => {
  atomicWriteJson(getSettingsFilePath(), settings)
  return settings
}
