import { getCue } from 'uisfx'
import {
  soundConfig,
  type DayPeriod,
  type SoundEvent,
} from '../config/ui-sounds'

type Season = (typeof soundConfig.seasons)[string]
const seasons = Object.values(soundConfig.seasons)

export function localSeason(date = new Date()) {
  return seasons.find(
    ({ month, day }) => month === date.getMonth() + 1 && day === date.getDate(),
  )
}

export function resolveSound(
  event: SoundEvent,
  season?: Season,
  period?: DayPeriod,
) {
  if (!Object.prototype.hasOwnProperty.call(soundConfig.events, event))
    return null
  const base = soundConfig.events[event]
  const override = season?.events[event]
  const options = {
    ...(typeof base === 'object' && base !== null ? base : { cue: base }),
    ...(typeof override === 'string' || override === null
      ? { cue: override }
      : override),
  }
  if (!options.cue) return null
  const cue = getCue(options.cue)
  const volume = Math.min(
    1,
    (options.volume ?? cue.defaultVolume) * soundConfig.gain,
  )
  if (volume <= 0) return null

  const loop = event === 'export.excel.loading' && cue.loop === true
  return {
    pack: season?.pack ?? soundConfig.pack,
    cue: options.cue,
    options: {
      volume,
      playbackRate: Math.max(
        0.25,
        Math.min(
          4,
          (options.playbackRate ?? 1) *
            (period ? soundConfig.punchRates[period] : 1),
        ),
      ),
      cooldownMs: event === 'typing' ? 0 : options.cooldownMs,
      retrigger:
        event === 'typing' || (cue.loop && !loop)
          ? ('overlap' as const)
          : undefined,
      loop,
    },
  }
}
