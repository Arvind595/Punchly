import type { CueName, PackName } from 'uisfx'

type SoundOptions = {
  cue: CueName | null
  volume?: number
  playbackRate?: number
  cooldownMs?: number
}
type Sound = CueName | SoundOptions | null
type SoundOverride = CueName | Partial<SoundOptions> | null

// Use a UISFX cue name, an object with playback options, or null to mute an event.
const events = {
  'navigation.tab': { cue: 'select', volume: 0.12, cooldownMs: 110 },
  'navigation.more.open': 'open',
  'navigation.more.close': 'close',
  'dialog.open': 'open',
  'dialog.close': 'close',
  'calendar.month': 'select',
  'punch.morningIn': 'checkpoint',
  'punch.lunchOut': 'checkpoint',
  'punch.lunchReturn': 'checkpoint',
  'punch.eveningOut': 'checkpoint',
  'punch.error': 'error',
  'shift.save': 'success',
  'shift.clear': 'delete',
  'leave.reserve': 'success',
  'leave.cancel': 'delete',
  'history.delete': 'delete',
  'settings.theme': 'select',
  'settings.font': 'select',
  'settings.toggle.on': 'toggle-on',
  'settings.toggle.off': 'toggle-off',
  'settings.volume': 'volume-change',
  'settings.tracking.save': 'success',
  'settings.leave.save': 'success',
  'settings.reminders.save': 'success',
  'settings.miniTimer.save': 'success',
  'settings.error': 'error',
  'profile.save': 'success',
  'profile.delete': 'delete',
  'photo.crop.open': 'open',
  'photo.save': 'success',
  'photo.remove': 'delete',
  'photo.error': 'error',
  'reset.cancel': 'close',
  'reset.error': 'error',
  'setup.complete': 'complete',
  'setup.error': 'error',
  'setup.skip.open': 'open',
  'setup.skip.close': 'close',
  'reminder.alert': { cue: 'notification', cooldownMs: 2000 },
  'notification.allowed': 'success',
  'notification.denied': 'blocked',
  'notification.error': 'error',
  'androidTimer.posted': 'success',
  'androidTimer.blocked': 'blocked',
  'androidTimer.error': 'error',
  'connection.online': { cue: 'connect', cooldownMs: 1200 },
  'connection.offline': { cue: 'disconnect', cooldownMs: 1200 },
  'export.csv.success': 'success',
  'export.csv.error': 'error',
  'export.excel.success': 'success',
  'export.excel.error': 'error',
  'export.excel.loading': 'loading',
  'export.png.success': 'success',
  'export.png.error': 'error',
  'export.pdf.success': 'success',
  'export.pdf.error': 'error',
  'export.backup.success': 'success',
  'export.backup.error': 'error',
  'export.encryptedBackup.success': 'success',
  'export.encryptedBackup.error': 'error',
  'export.settings.success': 'success',
  'export.settings.error': 'error',
  'export.calendar.error': 'error',
  'export.holidayImage.error': 'error',
  'export.recovery.error': 'error',
  'export.empty': 'blocked',
  'import.preview.open': 'open',
  'import.cancel': 'cancel',
  'import.settings.success': 'success',
  'import.backup.success': 'success',
  'import.error': 'error',
  typing: { cue: 'typing', volume: 0.035 },
  blocked: 'blocked',
  error: 'error',
} satisfies Record<string, Sound>

export type SoundEvent = keyof typeof events
export type DayPeriod = 'morning' | 'afternoon' | 'evening' | 'night'

type Season = {
  month: number
  day: number
  pack: PackName
  events: Partial<Record<SoundEvent, SoundOverride>>
}

export const soundConfig: {
  pack: PackName
  gain: number
  punchRates: Record<DayPeriod, number>
  events: Record<SoundEvent, Sound>
  seasons: Record<string, Season>
} = {
  pack: 'zen',
  gain: 1.5,
  // These multiply each punch event’s playbackRate. Use 1 for the original speed.
  punchRates: { morning: 1.08, afternoon: 1, evening: 0.94, night: 0.86 },
  events,
  seasons: {
    christmas: {
      month: 12,
      day: 25,
      pack: 'glass',
      events: {}, // Example: { 'punch.morningIn': { cue: 'reward', volume: 0.18 } }
    },
    newYear: {
      month: 1,
      day: 1,
      pack: 'dreamy',
      events: {},
    },
  },
}
