import { contextBridge, ipcRenderer } from 'electron'
import { AppSettings, ContentPost, FileCheckResult, ScannedFolderData } from '../../src/types'

export const api = {
  // Posts
  getPosts: (): Promise<ContentPost[]> => ipcRenderer.invoke('posts:getAll'),
  savePost: (post: ContentPost): Promise<ContentPost> => ipcRenderer.invoke('posts:save', post),
  deletePost: (id: string): Promise<boolean> => ipcRenderer.invoke('posts:delete', id),
  syncPostCaptions: (postId: string): Promise<ContentPost | null> =>
    ipcRenderer.invoke('posts:syncCaptions', postId),
  writePlatformCaption: (payload: {
    postId: string
    platformId: string
    caption: string
  }): Promise<ContentPost | null> => ipcRenderer.invoke('posts:writeCaption', payload),
  checkPostFiles: (post: ContentPost): Promise<FileCheckResult> =>
    ipcRenderer.invoke('posts:checkFiles', post),
  archivePostFolder: (
    postId: string
  ): Promise<{ post: ContentPost | null; archived: boolean; error?: string }> =>
    ipcRenderer.invoke('posts:archiveFolder', postId),

  // Settings
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings: AppSettings): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:save', settings),
  testNotification: (): Promise<boolean> => ipcRenderer.invoke('settings:testNotification'),

  // Dialogs & Folder Scanning
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog:pickFolder'),
  pickVideo: (): Promise<string | null> => ipcRenderer.invoke('dialog:pickVideo'),
  pickImage: (): Promise<string | null> => ipcRenderer.invoke('dialog:pickImage'),
  scanSingleFolder: (folderPath: string): Promise<ScannedFolderData | null> =>
    ipcRenderer.invoke('folder:scanSingle', folderPath),
  scanInbox: (): Promise<ScannedFolderData[]> => ipcRenderer.invoke('folder:scanInbox'),

  // Shell & Clipboard
  openInExplorer: (targetPath?: string, fallbackFolder?: string): Promise<boolean> =>
    ipcRenderer.invoke('shell:openInExplorer', targetPath, fallbackFolder),
  openExternalPlayer: (videoPath: string): Promise<boolean> =>
    ipcRenderer.invoke('shell:openExternalPlayer', videoPath),
  copyText: (text: string): Promise<boolean> => ipcRenderer.invoke('shell:copyText', text),
  saveThumbnailFromDataUrl: (payload: {
    postId: string
    folderPath?: string
    dataUrl: string
  }): Promise<string | null> => ipcRenderer.invoke('media:saveThumbnailFromDataUrl', payload),

  // Events from Main
  onOpenPostFromReminder: (callback: (postId: string) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, postId: string): void => {
      callback(postId)
    }
    ipcRenderer.on('reminder:open-post', listener)
    return () => {
      ipcRenderer.removeListener('reminder:open-post', listener)
    }
  },
  onInboxUpdated: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('inbox:updated', listener)
    return () => {
      ipcRenderer.removeListener('inbox:updated', listener)
    }
  },
  onPostsUpdated: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('posts:updated', listener)
    return () => {
      ipcRenderer.removeListener('posts:updated', listener)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
