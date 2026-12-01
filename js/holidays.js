const Holidays = (() => {
  const cacheKey = 'punchly_holiday_calendar_v1';
  const refreshInterval = 15 * 60000;
  const file = 'config/holidays.json';
  const maxLength = 262144;
  const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' });
  const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
  const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    value >= '0001-01-01' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  const validName = (value, limit) => typeof value === 'string' && value.trim().length > 0 &&
    value.length <= limit && !/[\r\n\t]/.test(value);

  function toISO(value, version) {
    if (version === 2) {
      if (typeof value !== 'string' || !/^\d{2}-\d{2}-\d{4}$/.test(value)) return null;
      value = value.split('-').reverse().join('-');
    }
    return validDate(value) ? value : null;
  }
  const displayDate = date => date.split('-').reverse().join('-');
  const weekday = date => weekdayFormat.format(new Date(`${date}T12:00:00Z`));
  const sceneAliases = new Map([
    ['makara-sankranti-pongal', 'makara-sankranti'], ['makar-sankranti', 'makara-sankranti'],
    ['pongal', 'makara-sankranti'], ['may-day', 'labour-day'], ['labor-day', 'labour-day'],
    ['dr-b-r-ambedkar-jayanti', 'ambedkar-jayanti'], ['maha-shivratri', 'maha-shivaratri'],
    ['dussehara', 'dussehra'], ['vijayadashami', 'dussehra'], ['vijayadashami-ayudha-pooja', 'dussehra'],
    ['diwali', 'deepavali'], ['eid-al-fitr', 'ramzan'], ['eid-al-adha', 'bakrid'],
    ['janmashtami', 'krishna-jayanti'], ['sri-krishna-janmashtami', 'krishna-jayanti'],
    ['1st-saturday-holiday', 'saturday'], ['3rd-saturday-holiday', 'saturday']
  ]);

  function sceneFor(scenes, name, period) {
    const label = String(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const folder = sceneAliases.get(label) || label;
    if (folder === 'birthday') return undefined;
    return Object.hasOwn(scenes, folder) ? scenes[folder]?.[period] : undefined;
  }

  function validate(data) {
    const version = data?.schemaVersion;
    if (![1, 2].includes(version) || !isObject(data.years)) throw new Error('Expected a supported holiday calendar with years.');
    const years = new Map();
    for (const [year, schedule] of Object.entries(data.years)) {
      if (!/^[1-9]\d{3}$/.test(year) || !isObject(schedule)) throw new Error(`Invalid holiday year: ${year}`);
      const { approval = null, holidays, optionalLeaves } = schedule;
      const approvedOn = toISO(approval?.date, version);
      if (approval !== null && (!isObject(approval) || !validName(approval.by, 100) || !approvedOn)) {
        throw new Error(`Invalid approval for ${year}.`);
      }
      const usedDates = new Set();
      const validateDates = entries => {
        if (!Array.isArray(entries)) throw new Error(`Missing date list for ${year}.`);
        const result = new Map();
        for (const entry of entries) {
          const date = toISO(entry?.date, version);
          if (!date || date.slice(0, 4) !== year || !validName(entry.name, 100) || usedDates.has(date)) {
            throw new Error(`Invalid or duplicate date in the ${year} calendar.`);
          }
          usedDates.add(date);
          result.set(date, entry.name.trim());
        }
        return new Map([...result].sort(([a], [b]) => a.localeCompare(b)));
      };
      years.set(year, { approval: approval && { by: approval.by, date: approvedOn },
        holidays: validateDates(holidays), optionalLeaves: validateDates(optionalLeaves) });
    }
    return years;
  }

  function connect(onChange) {
    let current;
    let pending;
    let lastCheck = 0;

    function apply(raw) {
      if (!raw || raw === current) return false;
      if (raw.length > maxLength) throw new Error('Holiday calendar is too large.');
      Shift.setHolidayCalendar(validate(JSON.parse(raw)));
      current = raw;
      return true;
    }

    try { apply(localStorage.getItem(cacheKey)); } catch {}
    if (!current && location.protocol === 'file:') {
      try { apply(document.getElementById('bundledHolidayCalendar')?.textContent); } catch {}
    }

    function refresh(force = false) {
      if (pending || !['http:', 'https:'].includes(location.protocol) ||
          (!force && Date.now() - lastCheck < refreshInterval)) return pending;
      lastCheck = Date.now();
      pending = (async () => {
        try {
          const response = await fetch(file, { cache: 'no-cache', signal: AbortSignal.timeout(5000) });
          const offline = response.headers.get('X-Punchly-Offline') === '1';
          if (response.ok && (!offline || !current) && apply(await response.text())) {
            if (!offline) try { localStorage.setItem(cacheKey, current); } catch {}
            onChange();
          }
        } catch {
          // Keep the last validated calendar when offline or when a new file is malformed.
        }
      })().finally(() => { pending = null; });
      return pending;
    }

    return { refresh };
  }

  return { validate, connect, displayDate, weekday, sceneFor };
})();
