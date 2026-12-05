export function formatDateTime(value, timeZone) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: timeZone || undefined,
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date)
  } catch {
    return date.toLocaleString()
  }
}

export function formatDate(value) {
  if (!value) return '—'
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

export function formatDuration(days) {
  if (!Number.isFinite(Number(days))) return '—'
  const value = Number(days)
  return `${value} ${value === 1 ? 'day' : 'days'}`
}

export function formatInterval(value, unit) {
  const amount = Number(value) || 0
  const labels = { minutes: 'minute', hours: 'hour', days: 'day', months: 'month' }
  const label = labels[unit] || unit || ''
  return `${amount} ${amount === 1 ? label : `${label}s`}`.trim()
}

export function isIntervalAutomation(automation) {
  return automation?.scheduleMode === 'interval'
}

export function formatCadence(automation) {
  if (!automation) return '—'
  if (isIntervalAutomation(automation)) {
    return `${automation.totalStories || 0} Stories every ${formatInterval(
      automation.intervalValue,
      automation.intervalUnit,
    )}`
  }
  return `${formatDuration(automation.durationDays)} · ${
    automation.dailyTimes?.join(', ') || '—'
  }`
}

export function todayLocalDate() {
  const date = new Date()
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

export function statusLabel(status) {
  const labels = {
    active: 'Active',
    paused: 'Paused',
    completed: 'Completed',
    pending: 'Scheduled',
    preparing: 'Preparing',
    ready: 'Ready',
    publishing: 'Publishing',
    published: 'Published',
    failed: 'Failed',
    missed: 'Missed',
    cancelled: 'Cancelled',
  }
  return labels[status] || String(status || 'Unknown')
}

export function statusClass(status) {
  if (status === 'active' || status === 'published') {
    return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
  }
  if (status === 'failed' || status === 'missed') {
    return 'border-red-500/30 bg-red-500/10 text-red-300'
  }
  if (status === 'preparing' || status === 'publishing' || status === 'ready') {
    return 'border-accent/30 bg-accent/10 text-accent'
  }
  if (status === 'paused' || status === 'cancelled') {
    return 'border-line bg-card text-muted'
  }
  if (status === 'completed') {
    return 'border-sky-500/30 bg-sky-500/10 text-sky-300'
  }
  return 'border-line bg-card text-muted'
}
