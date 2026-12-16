import { BrowserWindow, app } from 'electron'
import path from 'path'
import { startRootFolderWatcher, stopRootFolderWatcher } from './folderWatcher'
import { applyAutoStartSetting, registerIpcHandlers } from './ipc'
import { registerMediaScheme, setupMediaProtocolHandler } from './mediaProtocol'
import { startReminderEngine, stopReminderEngine } from './reminderEngine'
import { getSettings } from './store'
import {
  destroySystemTray,
  getAppIcon,
  refreshSystemTrayMenu,
  setupSystemTray
} from './tray'

// Must be called before app is ready
registerMediaScheme()

// Set Windows AppUserModelId so native notifications show app name cleanly
if (process.platform === 'win32') {
  app.setAppUserModelId('com.chrono.app')
}

let mainWindow: BrowserWindow | null = null
let isQuitting = false

const showMainWindow = (): void => {
  if (!mainWindow) {
    createWindow()
    return
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore()
  }
  mainWindow.show()
  mainWindow.focus()
}

const openPostFromNotification = (postId: string): void => {
  const wasCreatedNow = !mainWindow
  showMainWindow()
  if (!mainWindow) return

  if (wasCreatedNow || mainWindow.webContents.isLoading()) {
    mainWindow.webContents.once('did-finish-load', () => {
      mainWindow?.webContents.send('reminder:open-post', postId)
    })
  } else {
    mainWindow.webContents.send('reminder:open-post', postId)
  }
}

const createWindow = (): void => {
  const startHidden = process.argv.includes('--hidden')

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    title: 'Chrono',
    backgroundColor: '#F5F2EB',
    icon: getAppIcon(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.once('ready-to-show', () => {
    if (!startHidden) {
      mainWindow?.show()
    }
  })

  // Reliable zoom shortcuts on Windows (Ctrl+=, Ctrl++, Ctrl+NumpadAdd, Ctrl+-, Ctrl+0)
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) return

    const wc = mainWindow?.webContents
    if (!wc) return

    const key = input.key
    const code = input.code

    if (key === '+' || key === '=' || code === 'Equal' || code === 'NumpadAdd') {
      event.preventDefault()
      wc.setZoomLevel(Math.min(wc.getZoomLevel() + 0.5, 4))
    } else if (key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract') {
      event.preventDefault()
      wc.setZoomLevel(Math.max(wc.getZoomLevel() - 0.5, -4))
    } else if (key === '0' || code === 'Digit0' || code === 'Numpad0') {
      event.preventDefault()
      wc.setZoomLevel(0)
    }
  })

  mainWindow.on('close', (event) => {
    const settings = getSettings()
    if (!isQuitting && settings.minimizeToTray) {
      event.preventDefault()
      mainWindow?.hide()
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showMainWindow()
  })

  app.whenReady().then(() => {
    setupMediaProtocolHandler()
    registerIpcHandlers(
      () => mainWindow,
      () => refreshSystemTrayMenu()
    )

    const settings = getSettings()
    applyAutoStartSetting(settings.autoStartWindows)

    setupSystemTray(
      showMainWindow,
      openPostFromNotification,
      () => {
        isQuitting = true
      }
    )

    createWindow()
    startReminderEngine(openPostFromNotification, () => refreshSystemTrayMenu())
    startRootFolderWatcher({
      onInboxChanged: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('inbox:updated')
        }
      },
      onPostsChanged: () => {
        refreshSystemTrayMenu()
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('posts:updated')
        }
      },
      onOpenPost: openPostFromNotification
    })

    app.on('activate', () => {
      showMainWindow()
    })
  })

  app.on('before-quit', () => {
    isQuitting = true
    stopReminderEngine()
    stopRootFolderWatcher()
    destroySystemTray()
  })

  app.on('window-all-closed', () => {
    const settings = getSettings()
    if (!settings.minimizeToTray || isQuitting) {
      app.quit()
    }
  })
}
