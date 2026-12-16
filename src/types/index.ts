export type PostStatus = 'draft' | 'ready' | 'posted'

export interface PlatformConfig {
  id: string
  name: string
  color: string
  captionFileName: string
  aliases?: string[]
  isDefault: boolean
}

export interface PlatformPostEntry {
  enabled: boolean
  posted: boolean
  postedAt?: string
  caption: string
  captionFilePath?: string
}

export interface ContentPost {
  id: string
  title: string
  scheduledAt: string
  status: PostStatus
  folderPath?: string
  videoPath?: string
  thumbnailPath?: string
  platforms: Record<string, PlatformPostEntry>
  reminderEnabled: boolean
  remindedBefore?: boolean
  remindedOnTime?: boolean
  archivedAt?: string
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface FolderMetaJson {
  title?: string
  notes?: string
  platforms?: string[]
}

export interface DetectedPlatformCaption {
  caption: string
  captionFilePath: string
}

export interface ScannedFolderData {
  folderPath: string
  folderName: string
  videoPath?: string
  videoSizeBytes?: number
  thumbnailPath?: string
  detectedCaptions: Record<string, DetectedPlatformCaption>
  meta?: FolderMetaJson
  isRendering?: boolean
  qaWarnings: string[]
  updatedAtMs: number
}

export interface FileCheckResult {
  folderExists: boolean
  videoExists: boolean
  thumbnailExists: boolean
}

export type AutoSchedulePerDay = 1 | 2

export interface AppSettings {
  rootFolderPath: string
  platforms: PlatformConfig[]
  autoScheduleSlots: string[]
  autoSchedulePerDay: AutoSchedulePerDay
  autoScheduleActiveSlots: string[]
  autoScheduleNewFolders: boolean
  autoArchiveOnPosted: boolean
  reminderMinutesBefore: number
  remindOnTime: boolean
  minimizeToTray: boolean
  autoStartWindows: boolean
}

export const DEFAULT_PLATFORMS: PlatformConfig[] = [
  {
    id: 'tiktok',
    name: 'TikTok',
    color: '#0F172A',
    captionFileName: 'tiktok.txt',
    aliases: ['tt.txt'],
    isDefault: true
  },
  {
    id: 'instagram',
    name: 'Instagram',
    color: '#DB2777',
    captionFileName: 'ig.txt',
    aliases: ['instagram.txt', 'reels.txt'],
    isDefault: true
  },
  {
    id: 'youtube',
    name: 'YouTube',
    color: '#DC2626',
    captionFileName: 'yt.txt',
    aliases: ['youtube.txt', 'shorts.txt', 'yt-shorts.txt'],
    isDefault: true
  }
]

export const DEFAULT_AUTO_SCHEDULE_SLOTS: string[] = ['14:00', '18:00']

export const DEFAULT_SETTINGS: AppSettings = {
  rootFolderPath: '',
  platforms: DEFAULT_PLATFORMS,
  autoScheduleSlots: DEFAULT_AUTO_SCHEDULE_SLOTS,
  autoSchedulePerDay: 1,
  autoScheduleActiveSlots: ['14:00'],
  autoScheduleNewFolders: false,
  autoArchiveOnPosted: false,
  reminderMinutesBefore: 15,
  remindOnTime: true,
  minimizeToTray: true,
  autoStartWindows: true
}
