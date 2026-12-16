import { Notification } from 'electron'
import { getPosts, getSettings, saveAllPosts } from './store'

let timer: NodeJS.Timeout | null = null

const formatTime = (iso: string): string => {
  const d = new Date(iso)
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
}

export const sendNativeNotification = (
  title: string,
  body: string,
  onClick?: () => void
): void => {
  if (!Notification.isSupported()) return
  const notif = new Notification({
    title,
    body,
    silent: false
  })
  if (onClick) {
    notif.on('click', onClick)
  }
  notif.show()
}

export const startReminderEngine = (
  onOpenPost: (postId: string) => void,
  onTick?: () => void
): void => {
  if (timer) {
    clearInterval(timer)
  }

  const checkReminders = (): void => {
    const settings = getSettings()
    const posts = getPosts()
    const nowMs = Date.now()
    let modified = false

    for (const post of posts) {
      if (post.status === 'posted' || !post.reminderEnabled) continue

      const scheduledMs = new Date(post.scheduledAt).getTime()
      if (Number.isNaN(scheduledMs)) continue

      const activePlatforms = settings.platforms
        .filter((p) => post.platforms[p.id]?.enabled && !post.platforms[p.id]?.posted)
        .map((p) => p.name)
      const platformLabel = activePlatforms.length > 0 ? activePlatforms.join(', ') : 'Konten'

      // 1. Reminder N minutes before
      if (settings.reminderMinutesBefore > 0 && !post.remindedBefore) {
        const beforeMs = scheduledMs - settings.reminderMinutesBefore * 60 * 1000
        if (nowMs >= beforeMs && nowMs < scheduledMs) {
          sendNativeNotification(
            `Pengingat ${settings.reminderMinutesBefore} Menit Lagi`,
            `${post.title} (${platformLabel}), jam ${formatTime(post.scheduledAt)}`,
            () => onOpenPost(post.id)
          )
          post.remindedBefore = true
          modified = true
        }
      }

      // 2. Reminder on time (within 5-minute window so missed ticks still trigger)
      if (settings.remindOnTime && !post.remindedOnTime) {
        const windowEndMs = scheduledMs + 5 * 60 * 1000
        if (nowMs >= scheduledMs && nowMs <= windowEndMs) {
          sendNativeNotification(
            'Waktunya Posting Sekarang!',
            `${post.title} (${platformLabel}). Klik untuk buka video dan salin caption.`,
            () => onOpenPost(post.id)
          )
          post.remindedOnTime = true
          modified = true
        }
      }
    }

    if (modified) {
      saveAllPosts(posts)
    }
    onTick?.()
  }

  // Run once shortly after startup, then every 20 seconds
  setTimeout(checkReminders, 5000)
  timer = setInterval(checkReminders, 20000)
}

export const stopReminderEngine = (): void => {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}
