import { BrowserWindow, app, clipboard, dialog, ipcMain, shell } from 'electron'
import fs from 'fs'
import path from 'path'
import { AppSettings, ContentPost } from '../../src/types'
import {
  archivePostFolderOnDisk,
  checkPostFiles,
  scanRootFolderInbox,
  scanSingleFolder,
  syncPostCaptionsFromDisk,
  writePlatformCaptionToDisk
} from './folderScanner'
import { getRenderingFolderSet, restartRootFolderWatcher } from './folderWatcher'
import { sendNativeNotification } from './reminderEngine'
import { deletePostById, getPosts, getSettings, saveSettings, upsertPost } from './store'

export const applyAutoStartSetting = (enabled: boolean): void => {
  // Only register Windows login item for packaged app so dev mode doesn't register electron.exe
  if (!app.isPackaged) return
  try {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      args: ['--hidden']
    })
  } catch (err) {
    console.error('[ipc] Failed to apply auto-start setting:', err)
  }
}

export const registerIpcHandlers = (
  getMainWindow: () => BrowserWindow | null,
  onPostsChanged?: () => void
): void => {
  // --- Posts CRUD ---
  ipcMain.handle('posts:getAll', () => {
    return getPosts()
  })

  ipcMain.handle('posts:save', (_event, post: ContentPost) => {
    const saved = upsertPost(post)
    onPostsChanged?.()
    return saved
  })

  ipcMain.handle('posts:delete', (_event, id: string) => {
    const ok = deletePostById(id)
    if (ok) onPostsChanged?.()
    return ok
  })

  ipcMain.handle('posts:syncCaptions', (_event, postId: string) => {
    const posts = getPosts()
    const target = posts.find((p) => p.id === postId)
    if (!target) return null

    const settings = getSettings()
    const { post: synced, changed } = syncPostCaptionsFromDisk(target, settings.platforms)
    if (changed) {
      return upsertPost(synced)
    }
    return synced
  })

  ipcMain.handle(
    'posts:writeCaption',
    (_event, payload: { postId: string; platformId: string; caption: string }) => {
      const posts = getPosts()
      const target = posts.find((p) => p.id === payload.postId)
      if (!target) return null

      const settings = getSettings()
      const writtenPath = writePlatformCaptionToDisk(
        target,
        payload.platformId,
        payload.caption,
        settings.platforms
      )

      const existingEntry = target.platforms[payload.platformId] || {
        enabled: true,
        posted: false,
        caption: ''
      }

      const updated: ContentPost = {
        ...target,
        platforms: {
          ...target.platforms,
          [payload.platformId]: {
            ...existingEntry,
            caption: payload.caption,
            captionFilePath: writtenPath || existingEntry.captionFilePath
          }
        }
      }

      return upsertPost(updated)
    }
  )

  ipcMain.handle('posts:checkFiles', (_event, post: ContentPost) => {
    return checkPostFiles(post)
  })

  ipcMain.handle('posts:archiveFolder', (_event, postId: string) => {
    const posts = getPosts()
    const target = posts.find((p) => p.id === postId)
    if (!target) {
      return { post: null, archived: false, error: 'Jadwal tidak ditemukan.' }
    }
    const settings = getSettings()
    const result = archivePostFolderOnDisk(target, settings.rootFolderPath)
    if (result.archived) {
      const saved = upsertPost(result.post)
      onPostsChanged?.()
      return { post: saved, archived: true }
    }
    return { post: target, archived: false, error: result.error }
  })

  // --- Settings ---
  ipcMain.handle('settings:get', () => {
    return getSettings()
  })

  ipcMain.handle('settings:save', (_event, nextSettings: AppSettings) => {
    const saved = saveSettings(nextSettings)
    applyAutoStartSetting(saved.autoStartWindows)
    restartRootFolderWatcher()
    return saved
  })

  ipcMain.handle('settings:testNotification', () => {
    sendNativeNotification(
      'Tes Notifikasi: Chrono',
      'Pengingat jadwal posting kamu aktif dan siap bekerja!',
      () => {
        const win = getMainWindow()
        if (win) {
          if (win.isMinimized()) win.restore()
          win.show()
          win.focus()
        }
      }
    )
    return true
  })

  // --- Dialogs & Folder Scanning ---
  ipcMain.handle('dialog:pickFolder', async () => {
    const win = getMainWindow()
    const options: Electron.OpenDialogOptions = {
      properties: ['openDirectory'],
      title: 'Pilih Folder Konten'
    }
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    return result.canceled ? null : result.filePaths[0] || null
  })

  ipcMain.handle('dialog:pickVideo', async () => {
    const win = getMainWindow()
    const options: Electron.OpenDialogOptions = {
      properties: ['openFile'],
      title: 'Pilih File Video',
      filters: [{ name: 'Video', extensions: ['mp4', 'mov', 'webm', 'mkv', 'm4v', 'avi'] }]
    }
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    return result.canceled ? null : result.filePaths[0] || null
  })

  ipcMain.handle('dialog:pickImage', async () => {
    const win = getMainWindow()
    const options: Electron.OpenDialogOptions = {
      properties: ['openFile'],
      title: 'Pilih File Thumbnail',
      filters: [{ name: 'Gambar', extensions: ['jpg', 'jpeg', 'png', 'webp', 'avif'] }]
    }
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    return result.canceled ? null : result.filePaths[0] || null
  })

  ipcMain.handle('folder:scanSingle', (_event, folderPath: string) => {
    const settings = getSettings()
    return scanSingleFolder(folderPath, settings.platforms)
  })

  ipcMain.handle('folder:scanInbox', () => {
    const settings = getSettings()
    const posts = getPosts()
    return scanRootFolderInbox(
      settings.rootFolderPath,
      settings.platforms,
      posts,
      getRenderingFolderSet()
    )
  })

  // --- OS Shell & Clipboard ---
  ipcMain.handle('shell:openInExplorer', async (_event, targetPath?: string, fallbackFolder?: string) => {
    if (targetPath && fs.existsSync(targetPath)) {
      shell.showItemInFolder(targetPath)
      return true
    }
    if (fallbackFolder && fs.existsSync(fallbackFolder)) {
      await shell.openPath(fallbackFolder)
      return true
    }
    return false
  })

  ipcMain.handle('shell:openExternalPlayer', async (_event, videoPath: string) => {
    if (!videoPath || !fs.existsSync(videoPath)) return false
    const err = await shell.openPath(videoPath)
    return err === ''
  })

  ipcMain.handle('shell:copyText', (_event, text: string) => {
    clipboard.writeText(text || '')
    return true
  })

  ipcMain.handle(
    'media:saveThumbnailFromDataUrl',
    (_event, payload: { postId: string; folderPath?: string; dataUrl: string }) => {
      const match = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/.exec(payload.dataUrl)
      if (!match) return null

      const ext = match[1] === 'png' ? 'png' : match[1] === 'webp' ? 'webp' : 'jpg'
      const buffer = Buffer.from(match[2], 'base64')

      let targetDir = payload.folderPath
      let fileName = `thumbnail.${ext}`

      if (!targetDir || !fs.existsSync(targetDir)) {
        targetDir = path.join(app.getPath('userData'), 'data', 'thumbnails')
        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true })
        }
        fileName = `${payload.postId}.${ext}`
      }

      const targetPath = path.join(targetDir, fileName)
      fs.writeFileSync(targetPath, buffer)
      return targetPath
    }
  )
}
