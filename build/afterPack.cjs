const fs = require('fs')
const path = require('path')

/**
 * Electron-builder afterPack hook.
 * Embeds build/icon.ico and Chrono version metadata into Chrono.exe using rcedit,
 * without triggering winCodeSign extraction (which fails on non-admin Windows due to macOS symlinks).
 */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return

  const appInfo = context.packager.appInfo
  const exePath = path.join(context.appOutDir, `${appInfo.productFilename}.exe`)
  const iconPath = path.resolve(context.packager.projectDir, 'build', 'icon.ico')

  if (!fs.existsSync(exePath)) {
    throw new Error(`[afterPack] Executable not found: ${exePath}`)
  }
  if (!fs.existsSync(iconPath)) {
    throw new Error(`[afterPack] Icon file not found: ${iconPath}`)
  }

  const { rcedit } = await import('rcedit')
  const version = appInfo.version || '1.0.0'
  const productName = appInfo.productName || 'Chrono'
  const description = appInfo.description || productName
  const companyName = appInfo.companyName || 'Chrono'

  await rcedit(exePath, {
    icon: iconPath,
    'file-version': version,
    'product-version': version,
    'version-string': {
      ProductName: productName,
      FileDescription: description,
      CompanyName: companyName,
      OriginalFilename: `${appInfo.productFilename}.exe`,
      LegalCopyright: appInfo.copyright || `Copyright © ${new Date().getFullYear()} ${companyName}`
    }
  })

  console.log(`[afterPack] Embedded custom icon and metadata into ${path.basename(exePath)}`)
}
