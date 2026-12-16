import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import {
  ContentPost,
  DetectedPlatformCaption,
  FileCheckResult,
  FolderMetaJson,
  PlatformConfig,
  PlatformPostEntry,
  ScannedFolderData
} from '../../src/types'

const VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm', '.mkv', '.m4v', '.avi'])
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif'])
const CAPTION_EXTS = new Set(['.txt', '.md'])
const MAX_SAFE_CAPTION_LENGTH = 2200

export const normalizeWinPath = (p: string): string => path.resolve(p).toLowerCase()

const matchPlatformByFileName = (
  fileName: string,
  platforms: PlatformConfig[]
): PlatformConfig | undefined => {
  const lower = fileName.toLowerCase()
  const stem = path.basename(lower, path.extname(lower))

  for (const platform of platforms) {
    const candidates = [platform.captionFileName, ...(platform.aliases || [])].map((c) =>
      c.toLowerCase()
    )

    if (candidates.includes(lower)) {
      return platform
    }

    const candidateStems = candidates.map((c) => path.basename(c, path.extname(c)))
    if (candidateStems.includes(stem)) {
      return platform
    }
  }

  return undefined
}

const parseMetaJson = (
  folderPath: string
): { meta?: FolderMetaJson; invalid: boolean } => {
  const metaPath = path.join(folderPath, 'meta.json')
  if (!fs.existsSync(metaPath)) return { invalid: false }

  try {
    const raw = fs.readFileSync(metaPath, 'utf-8')
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { invalid: true }
    }
    const meta: FolderMetaJson = {}
    if (typeof parsed.title === 'string' && parsed.title.trim()) {
      meta.title = parsed.title.trim()
    }
    if (typeof parsed.notes === 'string' && parsed.notes.trim()) {
      meta.notes = parsed.notes.trim()
    }
    if (Array.isArray(parsed.platforms)) {
      meta.platforms = parsed.platforms
        .filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x: string) => x.trim().toLowerCase())
    }
    return { meta, invalid: false }
  } catch (err) {
    console.error('[folderScanner] Invalid meta.json in:', folderPath, err)
    return { invalid: true }
  }
}

export const scanSingleFolder = (
  folderPath: string,
  platforms: PlatformConfig[],
  isRendering = false
): ScannedFolderData | null => {
  if (!folderPath || !fs.existsSync(folderPath)) {
    return null
  }

  try {
    const stat = fs.statSync(folderPath)
    if (!stat.isDirectory()) return null

    const entries = fs.readdirSync(folderPath, { withFileTypes: true })
    const files = entries.filter((e) => e.isFile()).map((e) => e.name)

    // Pick video (prefer .mp4 if multiple)
    const videoFiles = files.filter((f) => VIDEO_EXTS.has(path.extname(f).toLowerCase()))
    videoFiles.sort((a, b) => {
      const aMp4 = path.extname(a).toLowerCase() === '.mp4' ? 0 : 1
      const bMp4 = path.extname(b).toLowerCase() === '.mp4' ? 0 : 1
      return aMp4 - bMp4 || a.localeCompare(b)
    })
    const videoPath = videoFiles[0] ? path.join(folderPath, videoFiles[0]) : undefined
    let videoSizeBytes: number | undefined
    if (videoPath && fs.existsSync(videoPath)) {
      try {
        videoSizeBytes = fs.statSync(videoPath).size
      } catch {
        videoSizeBytes = undefined
      }
    }

    // Pick thumbnail (prefer filename containing thumb/cover)
    const imageFiles = files.filter((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()))
    imageFiles.sort((a, b) => {
      const score = (name: string): number => {
        const lower = name.toLowerCase()
        if (lower.includes('thumb') || lower.includes('cover')) return 0
        return 1
      }
      return score(a) - score(b) || a.localeCompare(b)
    })
    const thumbnailPath = imageFiles[0] ? path.join(folderPath, imageFiles[0]) : undefined

    // Parse optional meta.json
    const { meta, invalid: metaInvalid } = parseMetaJson(folderPath)

    // Match per-platform caption files (.txt / .md)
    const detectedCaptions: Record<string, DetectedPlatformCaption> = {}
    let generalCaptionFile: string | undefined

    for (const fileName of files) {
      const ext = path.extname(fileName).toLowerCase()
      if (!CAPTION_EXTS.has(ext)) continue

      const fullPath = path.join(folderPath, fileName)
      const matched = matchPlatformByFileName(fileName, platforms)

      if (matched && !detectedCaptions[matched.id]) {
        try {
          const content = fs.readFileSync(fullPath, 'utf-8')
          detectedCaptions[matched.id] = {
            caption: content,
            captionFilePath: fullPath
          }
        } catch (err) {
          console.error('[folderScanner] Failed reading caption file:', fullPath, err)
        }
      } else if (
        fileName.toLowerCase() === 'caption.txt' ||
        fileName.toLowerCase() === 'caption.md'
      ) {
        generalCaptionFile = fullPath
      }
    }

    if (Object.keys(detectedCaptions).length === 0 && generalCaptionFile && platforms[0]) {
      try {
        const content = fs.readFileSync(generalCaptionFile, 'utf-8')
        detectedCaptions[platforms[0].id] = {
          caption: content,
          captionFilePath: generalCaptionFile
        }
      } catch (err) {
        console.error('[folderScanner] Failed reading general caption:', err)
      }
    }

    // Build honest pre-flight QA warnings
    const qaWarnings: string[] = []
    if (!videoPath) {
      qaWarnings.push('Video belum ada')
    } else if (videoSizeBytes === 0 && !isRendering) {
      qaWarnings.push('File video 0 KB (render gagal atau kosong)')
    }

    if (!thumbnailPath) {
      qaWarnings.push('Thumbnail belum ada')
    }

    const captionEntries = Object.entries(detectedCaptions)
    if (captionEntries.length === 0) {
      qaWarnings.push('Belum ada file caption (.txt)')
    } else {
      for (const [, cap] of captionEntries) {
        const fileLabel = path.basename(cap.captionFilePath)
        if (!cap.caption.trim()) {
          qaWarnings.push(`File ${fileLabel} masih kosong`)
        } else if (cap.caption.length > MAX_SAFE_CAPTION_LENGTH) {
          qaWarnings.push(`${fileLabel} melebihi 2.200 karakter`)
        }
      }
    }

    if (metaInvalid) {
      qaWarnings.push('Format meta.json tidak valid')
    }

    return {
      folderPath,
      folderName: path.basename(folderPath),
      videoPath,
      videoSizeBytes,
      thumbnailPath,
      detectedCaptions,
      meta,
      isRendering,
      qaWarnings,
      updatedAtMs: stat.mtimeMs
    }
  } catch (err) {
    console.error('[folderScanner] Error scanning folder:', folderPath, err)
    return null
  }
}

export const scanRootFolderInbox = (
  rootFolderPath: string,
  platforms: PlatformConfig[],
  existingPosts: ContentPost[],
  renderingFolders?: Set<string>
): ScannedFolderData[] => {
  if (!rootFolderPath || !fs.existsSync(rootFolderPath)) {
    return []
  }

  const linkedFolders = new Set(
    existingPosts
      .map((p) => p.folderPath)
      .filter((fp): fp is string => Boolean(fp))
      .map(normalizeWinPath)
  )

  try {
    const entries = fs.readdirSync(rootFolderPath, { withFileTypes: true })
    const results: ScannedFolderData[] = []

    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      // Skip hidden folders and system/archive folders like _posted
      if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue

      const subPath = path.join(rootFolderPath, entry.name)
      const norm = normalizeWinPath(subPath)
      if (linkedFolders.has(norm)) {
        continue
      }

      const isRendering = renderingFolders ? renderingFolders.has(norm) : false
      const scanned = scanSingleFolder(subPath, platforms, isRendering)
      if (scanned) {
        results.push(scanned)
      }
    }

    results.sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    return results
  } catch (err) {
    console.error('[folderScanner] Error scanning root folder:', rootFolderPath, err)
    return []
  }
}

export const buildPostFromScannedFolderMain = (
  folder: ScannedFolderData,
  platforms: PlatformConfig[],
  scheduledDate: Date
): ContentPost => {
  const now = new Date().toISOString()
  const detectedIds = Object.keys(folder.detectedCaptions)
  const metaPlatforms = folder.meta?.platforms || []
  const platformMap: Record<string, PlatformPostEntry> = {}

  for (const p of platforms) {
    const detected = folder.detectedCaptions[p.id]
    const metaMatch =
      metaPlatforms.length > 0 &&
      (metaPlatforms.includes(p.id.toLowerCase()) ||
        metaPlatforms.includes(p.name.toLowerCase()) ||
        metaPlatforms.includes(path.basename(p.captionFileName, path.extname(p.captionFileName))))

    const shouldEnable =
      metaPlatforms.length > 0
        ? metaMatch
        : detectedIds.length > 0
          ? Boolean(detected)
          : p.isDefault

    platformMap[p.id] = {
      enabled: shouldEnable,
      posted: false,
      caption: detected?.caption || '',
      captionFilePath: detected?.captionFilePath
    }
  }

  const cleanFolderTitle = folder.folderName
    .replace(/^\d{4}-\d{2}-\d{2}[_\-\s]+/, '')
    .replace(/[_-]+/g, ' ')
    .trim()

  return {
    id: crypto.randomUUID(),
    title: folder.meta?.title || cleanFolderTitle || folder.folderName,
    scheduledAt: scheduledDate.toISOString(),
    status: folder.videoPath && (folder.videoSizeBytes ?? 0) > 0 ? 'ready' : 'draft',
    folderPath: folder.folderPath,
    videoPath: folder.videoPath,
    thumbnailPath: folder.thumbnailPath,
    platforms: platformMap,
    reminderEnabled: true,
    remindedBefore: false,
    remindedOnTime: false,
    notes: folder.meta?.notes,
    createdAt: now,
    updatedAt: now
  }
}

export const syncPostCaptionsFromDisk = (
  post: ContentPost,
  platforms: PlatformConfig[]
): { post: ContentPost; changed: boolean } => {
  let changed = false
  const nextPlatforms = { ...post.platforms }

  const scanned = post.folderPath ? scanSingleFolder(post.folderPath, platforms) : null

  for (const platform of platforms) {
    const existing = nextPlatforms[platform.id]
    const diskMatch = scanned?.detectedCaptions[platform.id]
    const targetFilePath = existing?.captionFilePath || diskMatch?.captionFilePath

    if (targetFilePath && fs.existsSync(targetFilePath)) {
      try {
        const diskText = fs.readFileSync(targetFilePath, 'utf-8')
        if (existing) {
          if (existing.caption !== diskText || existing.captionFilePath !== targetFilePath) {
            nextPlatforms[platform.id] = {
              ...existing,
              caption: diskText,
              captionFilePath: targetFilePath
            }
            changed = true
          }
        } else if (diskMatch) {
          nextPlatforms[platform.id] = {
            enabled: false,
            posted: false,
            caption: diskText,
            captionFilePath: targetFilePath
          }
          changed = true
        }
      } catch (err) {
        console.error('[folderScanner] Error syncing caption from disk:', targetFilePath, err)
      }
    }
  }

  return {
    post: changed ? { ...post, platforms: nextPlatforms } : post,
    changed
  }
}

export const writePlatformCaptionToDisk = (
  post: ContentPost,
  platformId: string,
  caption: string,
  platforms: PlatformConfig[]
): string | undefined => {
  const entry = post.platforms[platformId]
  const platformCfg = platforms.find((p) => p.id === platformId)

  let targetPath = entry?.captionFilePath
  if (!targetPath && post.folderPath && fs.existsSync(post.folderPath) && platformCfg) {
    targetPath = path.join(post.folderPath, platformCfg.captionFileName)
  }

  if (!targetPath) {
    return undefined
  }

  try {
    fs.writeFileSync(targetPath, caption, 'utf-8')
    return targetPath
  } catch (err) {
    console.error('[folderScanner] Error writing caption to disk:', targetPath, err)
    return entry?.captionFilePath
  }
}

export const checkPostFiles = (post: ContentPost): FileCheckResult => {
  return {
    folderExists: post.folderPath ? fs.existsSync(post.folderPath) : true,
    videoExists: post.videoPath ? fs.existsSync(post.videoPath) : true,
    thumbnailExists: post.thumbnailPath ? fs.existsSync(post.thumbnailPath) : true
  }
}

const rewritePathPrefix = (
  filePath: string | undefined,
  oldFolder: string,
  newFolder: string
): string | undefined => {
  if (!filePath) return undefined
  const resolvedFile = path.resolve(filePath)
  const resolvedOld = path.resolve(oldFolder)
  if (resolvedFile.toLowerCase().startsWith(resolvedOld.toLowerCase() + path.sep)) {
    const rel = resolvedFile.slice(resolvedOld.length + 1)
    return path.join(newFolder, rel)
  }
  return filePath
}

export const archivePostFolderOnDisk = (
  post: ContentPost,
  rootFolderPath?: string
): { post: ContentPost; archived: boolean; error?: string } => {
  if (!post.folderPath || !fs.existsSync(post.folderPath)) {
    return { post, archived: false, error: 'Folder konten tidak ditemukan di disk.' }
  }

  const resolvedSource = path.resolve(post.folderPath)
  const parentDir = path.dirname(resolvedSource)

  // Already archived inside _posted
  if (path.basename(parentDir).toLowerCase() === '_posted') {
    return { post, archived: false, error: 'Folder sudah berada di dalam _posted.' }
  }

  const archiveBase =
    rootFolderPath && fs.existsSync(rootFolderPath)
      ? path.join(path.resolve(rootFolderPath), '_posted')
      : path.join(parentDir, '_posted')

  try {
    if (!fs.existsSync(archiveBase)) {
      fs.mkdirSync(archiveBase, { recursive: true })
    }

    const baseName = path.basename(resolvedSource)
    let destPath = path.join(archiveBase, baseName)
    if (fs.existsSync(destPath)) {
      destPath = path.join(archiveBase, `${baseName}_${Date.now()}`)
    }

    try {
      fs.renameSync(resolvedSource, destPath)
    } catch {
      // Cross-device fallback
      fs.cpSync(resolvedSource, destPath, { recursive: true })
      fs.rmSync(resolvedSource, { recursive: true, force: true })
    }

    const nextPlatforms: Record<string, PlatformPostEntry> = {}
    for (const [id, entry] of Object.entries(post.platforms)) {
      nextPlatforms[id] = {
        ...entry,
        captionFilePath: rewritePathPrefix(entry.captionFilePath, resolvedSource, destPath)
      }
    }

    const updated: ContentPost = {
      ...post,
      folderPath: destPath,
      videoPath: rewritePathPrefix(post.videoPath, resolvedSource, destPath),
      thumbnailPath: rewritePathPrefix(post.thumbnailPath, resolvedSource, destPath),
      platforms: nextPlatforms,
      archivedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }

    return { post: updated, archived: true }
  } catch (err) {
    console.error('[folderScanner] Failed archiving folder:', err)
    return {
      post,
      archived: false,
      error: 'Gagal memindahkan folder. Pastikan video tidak sedang diputar atau dibuka aplikasi lain.'
    }
  }
}
