// @ts-check
const CalendarFile = (() => {
  const encoder = new TextEncoder();
  /** @typedef {{date: string, name: string, kind: 'holiday' | 'leave' | 'weekend', halfDay?: boolean, rule?: string, excluded?: string[]}} CalendarEvent */
  /** @param {string} value */
  const escapeText = value => value.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
  /** @param {string} line */
  function fold(line) {
    let result = '';
    let width = 0;
    for (const character of line) {
      const bytes = encoder.encode(character).length;
      if (width + bytes > 75) {
        result += '\r\n ';
        width = 1;
      }
      result += character;
      width += bytes;
    }
    return result;
  }

  /** @param {string} year @param {boolean} sundayOff @param {Iterable<string>} namedDates @returns {CalendarEvent[]} */
  function weekends(year, sundayOff, namedDates) {
    const start = new Date(`${year}-01-01T00:00:00Z`);
    const compactDate = (/** @type {Date} */ value) => value.toISOString().slice(0, 10);
    const first = (/** @type {number} */ weekday) => {
      const date = new Date(start);
      date.setUTCDate(1 + (weekday - start.getUTCDay() + 7) % 7);
      return compactDate(date);
    };
    const saturday = [];
    const sunday = [];
    for (const date of namedDates) {
      const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
      const day = Number(date.slice(8));
      if (weekday === 0) sunday.push(date);
      if (weekday === 6 && (day <= 7 || (day >= 15 && day <= 21))) saturday.push(date);
    }
    const until = `UNTIL=${year}1231`;
    /** @type {CalendarEvent[]} */
    const result = [{ date: first(6), kind: 'weekend', name: 'First and third Saturday holidays',
      rule: `FREQ=MONTHLY;BYDAY=1SA,3SA;${until}`, excluded: saturday }];
    if (sundayOff) result.push({ date: first(0), kind: 'weekend', name: 'Sunday',
      rule: `FREQ=WEEKLY;BYDAY=SU;${until}`, excluded: sunday });
    return result;
  }

  /** @param {CalendarEvent[]} events @param {Date} [created] */
  function build(events, created = new Date()) {
    const stamp = created.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z';
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Punchly//Calendar export//EN', 'CALSCALE:GREGORIAN'];
    for (const event of events) {
      const date = event.date.replace(/-/g, '');
      if (!/^\d{8}$/.test(date)) continue;
      const uid = event.kind === 'weekend' ? (event.rule?.startsWith('FREQ=WEEKLY') ? 'sunday' : 'saturday') : event.kind;
      lines.push('BEGIN:VEVENT', `UID:punchly-${uid}-${date}@arvind595.github.io`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${date}`, 'DURATION:P1D', `SUMMARY:${escapeText(event.name)}`,
        `TRANSP:${event.kind === 'leave' && !event.halfDay ? 'OPAQUE' : 'TRANSPARENT'}`);
      if (event.rule) lines.push(`RRULE:${event.rule}`);
      if (event.excluded?.length) lines.push(`EXDATE;VALUE=DATE:${event.excluded.map(value => value.replace(/-/g, '')).join(',')}`);
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR', '');
    return lines.map(fold).join('\r\n');
  }

  return { build, weekends };
})();
