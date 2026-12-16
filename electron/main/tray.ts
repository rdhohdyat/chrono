import { Menu, NativeImage, Tray, app, nativeImage } from 'electron'
import zlib from 'zlib'

let tray: Tray | null = null

// Generates a crisp 32x32 indigo calendar icon PNG buffer without external asset dependencies
const createTrayIconImage = (): NativeImage => {
  const width = 32
  const height = 32
  const raw = Buffer.alloc((width * 4 + 1) * height)

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1)
    raw[rowStart] = 0 // PNG filter type: None
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 4
      const inOuter = x >= 2 && x <= 29 && y >= 4 && y <= 29
      const isCornerCut =
        (x === 2 || x === 29) && (y === 4 || y === 29)
      const isPin = (x >= 8 && x <= 11 && y >= 1 && y <= 6) || (x >= 20 && x <= 23 && y >= 1 && y <= 6)
      const isHeader = inOuter && !isCornerCut && y >= 4 && y <= 11
      const isInnerWhite = x >= 5 && x <= 26 && y >= 13 && y <= 26
      const isDot =
        (x >= 8 && x <= 12 && y >= 16 && y <= 20) ||
        (x >= 14 && x <= 18 && y >= 16 && y <= 20) ||
        (x >= 20 && x <= 24 && y >= 16 && y <= 20) ||
        (x >= 8 && x <= 12 && y >= 22 && y <= 24)

      if (isPin || isHeader) {
        // Indigo-600 (#4F46E5)
        raw[idx] = 79
        raw[idx + 1] = 70
        raw[idx + 2] = 229
        raw[idx + 3] = 255
      } else if (isInnerWhite) {
        if (isDot) {
          // Indigo-500 (#6366F1)
          raw[idx] = 99
          raw[idx + 1] = 102
          raw[idx + 2] = 241
          raw[idx + 3] = 255
        } else {
          // Pure white
          raw[idx] = 255
          raw[idx + 1] = 255
          raw[idx + 2] = 255
          raw[idx + 3] = 255
        }
      } else if (inOuter && !isCornerCut) {
        // Indigo border
        raw[idx] = 79
        raw[idx + 1] = 70
        raw[idx + 2] = 229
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
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const idat = zlib.deflateSync(raw)
  const png = Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0))
  ])

  return nativeImage.createFromBuffer(png)
}

export const getAppIcon = (): NativeImage => createTrayIconImage()

export const setupSystemTray = (onShowWindow: () => void, onQuit: () => void): Tray => {
  if (tray) return tray

  const icon = createTrayIconImage().resize({ width: 16, height: 16 })
  tray = new Tray(icon)
  tray.setToolTip('Chrono — Pengingat Jadwal Konten')

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Buka Chrono',
      click: onShowWindow
    },
    { type: 'separator' },
    {
      label: 'Keluar Aplikasi',
      click: () => {
        onQuit()
        app.quit()
      }
    }
  ])

  tray.setContextMenu(contextMenu)
  tray.on('click', onShowWindow)
  tray.on('double-click', onShowWindow)

  return tray
}

export const destroySystemTray = (): void => {
  if (tray) {
    tray.destroy()
    tray = null
  }
}
