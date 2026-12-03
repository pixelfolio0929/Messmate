import { format, parse, startOfMonth, addMonths, subMonths, isValid, isToday, isYesterday } from 'date-fns'

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const ALLOWED_RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB per file
export const MAX_GROCERY_PHOTOS = 8
export const MAX_RECEIPTS = 5

export function formatCurrency(amount, currency = 'SAR') {
  const num = Number(amount || 0)
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num)
  return `${formatted} ${currency}`
}

export function formatCurrencyExact(amount, currency = 'SAR') {
  const num = Number(amount || 0)
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)
  return `${formatted} ${currency}`
}

export function getCurrentMonthKey() {
  return format(new Date(), 'yyyy-MM')
}

export function toMonthKey(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (!isValid(d)) return getCurrentMonthKey()
  return format(d, 'yyyy-MM')
}

export function formatMonthLabel(monthKey) {
  try {
    const parsed = parse(monthKey, 'yyyy-MM', new Date())
    if (!isValid(parsed)) return monthKey
    return format(parsed, 'MMMM yyyy')
  } catch {
    return monthKey
  }
}

export function shiftMonthKey(monthKey, delta) {
  const parsed = parse(monthKey, 'yyyy-MM', startOfMonth(new Date()))
  const next = delta >= 0 ? addMonths(parsed, delta) : subMonths(parsed, Math.abs(delta))
  return format(next, 'yyyy-MM')
}

export function formatDateTime(dateInput) {
  const d = new Date(dateInput)
  if (!isValid(d)) return ''
  return format(d, 'MMMM d, yyyy • h:mm a')
}

export function formatFriendlyDate(dateInput) {
  const d = new Date(dateInput)
  if (!isValid(d)) return ''
  const timeStr = format(d, 'h:mm a')
  if (isToday(d)) return `Today · ${timeStr}`
  if (isYesterday(d)) return `Yesterday · ${timeStr}`
  return `${format(d, 'MMM d')} · ${timeStr}`
}

export function formatDateLong(dateInput) {
  const d = new Date(dateInput)
  if (!isValid(d)) return ''
  return format(d, 'MMMM d, yyyy')
}

export function formatDayHeader(dateInput) {
  const d = new Date(dateInput)
  if (!isValid(d)) return ''
  return format(d, 'EEE, MMM d, yyyy')
}

export function toLocalDateTimeInputValue(date = new Date()) {
  const d = new Date(date)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function validateFiles(files, allowedTypes, maxCount, existingCount = 0) {
  const valid = []
  const errors = []
  const list = Array.from(files || [])

  if (existingCount + list.length > maxCount) {
    errors.push(`Maximum ${maxCount} files allowed.`)
    return { valid, errors }
  }

  for (const file of list) {
    if (!allowedTypes.includes(file.type)) {
      errors.push(`"${file.name}" has unsupported format (${file.type || 'unknown'}).`)
      continue
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      errors.push(`"${file.name}" exceeds the 5 MB limit.`)
      continue
    }
    valid.push(file)
  }

  return { valid, errors }
}

export function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'RM'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function extractInviteToken(input = '') {
  const trimmed = String(input).trim()
  if (!trimmed) return ''
  if (trimmed.includes('/join/')) {
    const afterJoin = trimmed.split('/join/').pop() || ''
    return afterJoin.split(/[?#]/)[0].replace(/\/+$/, '').trim()
  }
  return trimmed
}
