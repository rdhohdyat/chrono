import { Menu, MenuItemConstructorOptions, NativeImage, Tray, app, nativeImage } from 'electron'
import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import { getPosts } from './store'

let tray: Tray | null = null
let storedCallbacks: {
  onShowWindow: () => void
  onOpenPost: (postId: string) => void
  onQuit: () => void
} | null = null

// Programmatic fallback 32x32 indigo calendar icon
const createFallbackIcon = (): NativeImage => {
  const width = 32
  const height = 32
  const raw = Buffer.alloc((width * 4 + 1) * height)

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1)
    raw[rowStart] = 0
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 4
      const inOuter = x >= 2 && x <= 29 && y >= 4 && y <= 29
      const isCornerCut = (x === 2 || x === 29) && (y === 4 || y === 29)
      const isPin =
        (x >= 8 && x <= 11 && y >= 1 && y <= 6) || (x >= 20 && x <= 23 && y >= 1 && y <= 6)
      const isHeader = inOuter && !isCornerCut && y >= 4 && y <= 11
      const isInnerWhite = x >= 5 && x <= 26 && y >= 13 && y <= 26
      const isDot =
        (x >= 8 && x <= 12 && y >= 16 && y <= 20) ||
        (x >= 14 && x <= 18 && y >= 16 && y <= 20) ||
        (x >= 20 && x <= 24 && y >= 16 && y <= 20) ||
        (x >= 8 && x <= 12 && y >= 22 && y <= 24)

      if (isPin || isHeader) {
        // Studio Vermilion (#B53820)
        raw[idx] = 181
        raw[idx + 1] = 56
        raw[idx + 2] = 32
        raw[idx + 3] = 255
      } else if (isInnerWhite) {
        if (isDot) {
          // Deep Charcoal (#1C1917)
          raw[idx] = 28
          raw[idx + 1] = 25
          raw[idx + 2] = 23
          raw[idx + 3] = 255
        } else {
          // Warm Ivory (#FFFDF9)
          raw[idx] = 255
          raw[idx + 1] = 253
          raw[idx + 2] = 249
          raw[idx + 3] = 255
        }
      } else if (inOuter && !isCornerCut) {
        // Studio Vermilion border (#B53820)
        raw[idx] = 181
        raw[idx + 1] = 56
        raw[idx + 2] = 32
        raw[idx + 3] = 255
      } else {
        raw[idx] = 0
        raw[idx + 1] = 0
        raw[idx + 2] = 0
        raw[idx + 3] = 0
      }
    }
  }

  const crcTable = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    crcTable[i] = c
  }

  const crc32 = (buf: Buffer): number => {
    let crc = 0xffffffff
    for (let i = 0; i < buf.length; i++) {
      crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
    }
    return (crc ^ 0xffffffff) >>> 0
  }

  const chunk = (type: string, data: Buffer): Buffer => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length, 0)
    const typeBuf = Buffer.from(type, 'ascii')
    const crcBuf = Buffer.alloc(4)
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
    return Buffer.concat([len, typeBuf, data, crcBuf])
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6

  const idat = zlib.deflateSync(raw)
  const png = Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0))
  ])

  return nativeImage.createFromBuffer(png)
}

export const getAppIcon = (): NativeImage => {
  const candidates =
    process.platform === 'win32'
      ? [
          path.join(process.resourcesPath || '', 'icon.ico'),
          path.join(app.getAppPath(), 'build', 'icon.ico'),
          path.join(process.resourcesPath || '', 'icon.png'),
          path.join(app.getAppPath(), 'build', 'icon.png')
        ]
      : [
          path.join(process.resourcesPath || '', 'icon.png'),
          path.join(app.getAppPath(), 'build', 'icon.png')
        ]
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      const img = nativeImage.createFromPath(candidate)
      if (!img.isEmpty()) return img
    }
  }
  return createFallbackIcon()
}

const isToday = (iso: string): boolean => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return false
  const now = new Date()
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  )
}

const formatTime = (iso: string): string => {
  const d = new Date(iso)
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export const refreshSystemTrayMenu = (): void => {
  if (!tray || !storedCallbacks) return
  const { onShowWindow, onOpenPost, onQuit } = storedCallbacks

  const todayPending = getPosts()
    .filter((p) => isToday(p.scheduledAt) && p.status !== 'posted')
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())

  tray.setToolTip(
    todayPending.length > 0
      ? `Chrono: ${todayPending.length} jadwal belum dipost hari ini`
      : 'Chrono: Pengingat Jadwal Konten'
  )

  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Buka Chrono',
      click: onShowWindow
    },
    { type: 'separator' }
  ]

  if (todayPending.length === 0) {
    template.push({
      label: 'Tidak ada jadwal tersisa hari ini',
      enabled: false
    })
  } else {
    template.push({
      label: `Jadwal Hari Ini (${todayPending.length})`,
      enabled: false
    })
    for (const post of todayPending.slice(0, 5)) {
      const shortTitle = post.title.length > 32 ? `${post.title.slice(0, 32)}…` : post.title
      template.push({
        label: `  ${formatTime(post.scheduledAt)} | ${shortTitle}`,
        click: () => onOpenPost(post.id)
      })
    }
  }

  template.push(
    { type: 'separator' },
    {
      label: 'Keluar Chrono',
      click: () => {
        onQuit()
        app.quit()
      }
    }
  )

  tray.setContextMenu(Menu.buildFromTemplate(template))
}

export const setupSystemTray = (
  onShowWindow: () => void,
  onOpenPost: (postId: string) => void,
  onQuit: () => void
): Tray => {
  storedCallbacks = { onShowWindow, onOpenPost, onQuit }
  if (tray) {
    refreshSystemTrayMenu()
    return tray
  }

  const icon = getAppIcon().resize({ width: 16, height: 16 })
  tray = new Tray(icon)
  tray.on('click', onShowWindow)
  tray.on('double-click', onShowWindow)

  refreshSystemTrayMenu()
  return tray
}

export const destroySystemTray = (): void => {
  if (tray) {
    tray.destroy()
    tray = null
  }
}
