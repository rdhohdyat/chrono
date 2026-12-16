import fs from 'fs'
import path from 'path'
import {
  ContentPost,
  DetectedPlatformCaption,
  FileCheckResult,
  PlatformConfig,
  ScannedFolderData
} from '../../src/types'

const VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm', '.mkv', '.m4v', '.avi'])
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif'])
const CAPTION_EXTS = new Set(['.txt', '.md'])

const normalizeWinPath = (p: string): string => path.resolve(p).toLowerCase()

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

export const scanSingleFolder = (
  folderPath: string,
  platforms: PlatformConfig[]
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

    // If no per-platform files exist but a general caption.txt exists, seed first default platform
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

    return {
      folderPath,
      folderName: path.basename(folderPath),
      videoPath,
      thumbnailPath,
      detectedCaptions,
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
  existingPosts: ContentPost[]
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
      if (entry.name.startsWith('.')) continue

      const subPath = path.join(rootFolderPath, entry.name)
      if (linkedFolders.has(normalizeWinPath(subPath))) {
        continue
      }

      const scanned = scanSingleFolder(subPath, platforms)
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

export const syncPostCaptionsFromDisk = (
  post: ContentPost,
  platforms: PlatformConfig[]
): { post: ContentPost; changed: boolean } => {
  let changed = false
  const nextPlatforms = { ...post.platforms }

  // Also check if new platform caption files appeared in post.folderPath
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
