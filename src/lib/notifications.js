let swRegistrationPromise = null

export function isBrowserNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window
}

export function getNotificationPermission() {
  if (!isBrowserNotificationSupported()) return 'unsupported'
  return window.Notification.permission
}

export async function registerMessMateServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/sw.js')
      .catch((err) => {
        console.warn('Service worker registration skipped:', err?.message)
        return null
      })
  }
  return swRegistrationPromise
}

export async function requestNotificationPermission() {
  if (!isBrowserNotificationSupported()) return 'unsupported'
  await registerMessMateServiceWorker()
  const result = await window.Notification.requestPermission()
  return result
}

export async function showLocalSystemNotification({
  title,
  body,
  tag = 'messmate-notification',
  url = '/',
}) {
  if (!isBrowserNotificationSupported()) return false
  if (window.Notification.permission !== 'granted') return false

  try {
    const reg = await registerMessMateServiceWorker()
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(title, {
        body,
        icon: '/icon.svg',
        badge: '/icon.svg',
        tag,
        renotify: true,
        data: { url },
      })
      return true
    }

    const n = new window.Notification(title, {
      body,
      icon: '/icon.svg',
      tag,
    })
    n.onclick = () => {
      window.focus()
      if (url && window.location.pathname + window.location.search !== url) {
        window.location.href = url
      }
      n.close()
    }
    return true
  } catch (err) {
    console.warn('Could not show system notification:', err?.message)
    return false
  }
}
