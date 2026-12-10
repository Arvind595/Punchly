// @ts-check
const LeaveBalances = (() => {
  const labels = Object.freeze({ casual: 'Casual leave', sick: 'Sick leave', earned: 'Earned leave', comp: 'Comp-off' });
  const quotaTypes = /** @type {const} */ (['casual', 'sick', 'earned']);
  /** @param {string | undefined} type */
  const categoryLabel = type => type && Object.hasOwn(labels, type) ? labels[/** @type {keyof typeof labels} */ (type)] : 'Uncategorized';
  /** @param {number | undefined} days */
  const durationLabel = days => days === 0.5 ? 'Half day' : 'Full day';
  const dayMs = 86400000;
  /** @typedef {{date: string, mode?: string, leaveType?: string, leaveDays?: number, kind?: string, in?: string, out?: string,
   * punches?: {morningIn?: string, eveningOut?: string}, totalMinutes?: number, targetMinutes?: number, baseTargetMinutes?: number}} RecordDay */
  /** @param {number} balance */
  const balanceLabel = balance => balance < 0 ? `${-balance} over quota` : `${balance} remaining`;

  /** @param {unknown} value */
  function normalizeQuotas(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).flatMap(([year, quotas]) => {
      if (!/^[1-9]\d{3}$/.test(year) || !quotas || typeof quotas !== 'object') return [];
      const entries = quotaTypes.flatMap(type => {
        const days = quotas[type];
        const unitsPerDay = type === 'earned' ? 4 : 2;
        return typeof days === 'number' && Number.isInteger(days * unitsPerDay) && days >= 0 && days <= 366 ? [[type, days]] : [];
      });
      return entries.length ? [[year, Object.fromEntries(entries)]] : [];
    }));
  }

  /** @param {RecordDay} record */
  const leaveDuration = record => record.leaveDays === 0.5 ? 0.5 : 1;

  /** @param {RecordDay[]} records @param {string} fromYear @param {string} toYear
   * @param {(date: string) => unknown} isHoliday */
  function usedEarnedLeave(records, fromYear, toYear, isHoliday) {
    const start = `${fromYear}-01-01`;
    const end = `${toYear}-01-01`;
    return records.reduce((used, record) => {
      if (record.kind !== 'daily' || record.mode !== 'leave' || record.leaveType !== 'earned' ||
          record.date < start || record.date >= end || isHoliday(record.date)) return used;
      return used + leaveDuration(record);
    }, 0);
  }

  /** @param {Record<string, Record<string, number>>} quotas @param {string} year
   * @param {(fromYear: string, toYear: string) => number | undefined} usedEarned */
  function withAnnualQuotas(quotas, year, usedEarned) {
    const current = quotas[year];
    let earned = current?.earned;
    if (earned == null) {
      const previousYear = Object.keys(quotas).filter(key => key < year && quotas[key].earned != null).sort().at(-1);
      if (previousYear) {
        const used = usedEarned(previousYear, year);
        if (used != null) earned = Math.max(0, quotas[previousYear].earned - used);
      }
    }
    if (current?.casual != null && current.sick != null && current.earned === earned) return quotas;
    /** @type {Record<string, number>} */
    const annual = { casual: 6, sick: 6, ...current };
    if (earned != null) annual.earned = earned;
    return { ...quotas, [year]: annual };
  }

  /** @param {RecordDay} record */
  function compCredit(record) {
    if (!(record.in || record.punches?.morningIn) || !/^\d\d:\d\d$/.test(record.out || record.punches?.eveningOut || '')) return 0;
    const target = record.baseTargetMinutes ?? (record.targetMinutes ?? 0) * (record.mode === 'half' ? 2 : 1);
    const worked = record.totalMinutes ?? 0;
    if (target <= 0 || worked < Math.ceil(target / 2)) return 0;
    return worked >= target ? 1 : 0.5;
  }

  /** @param {string} year @param {RecordDay[]} records @param {Record<string, number>} quotas
   * @param {(date: string) => unknown} isHoliday @param {{today?: string, expiryDays?: number}} [policy] */
  function summarize(year, records, quotas, isHoliday, { today = `${year}-12-31`, expiryDays = 0 } = {}) {
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;
    const asOf = Date.parse(today < start ? start : today > end ? end : today);
    const used = { casual: 0, sick: 0, earned: 0, comp: 0 };
    /** @type {{expiresAt: number, days: number}[]} */
    const credits = [];
    let unclassified = 0;
    let earned = 0;
    let uncovered = 0;
    let firstAvailable = 0;
    const days = records.filter(record => record.kind === 'daily' && record.date <= end).sort((a, b) => a.date.localeCompare(b.date));
    for (const record of days) {
      const inYear = record.date >= start;
      const holiday = Boolean(isHoliday(record.date));
      const date = Date.parse(record.date);
      if (record.mode === 'leave') {
        if (holiday) continue;
        const duration = leaveDuration(record);
        if (inYear) {
          if (record.leaveType && Object.hasOwn(used, record.leaveType)) used[/** @type {keyof typeof used} */ (record.leaveType)] += duration;
          else unclassified += duration;
        }
        if (record.leaveType === 'comp') {
          let remaining = duration;
          for (; firstAvailable < credits.length; firstAvailable++) {
            const credit = credits[firstAvailable];
            if (date >= credit.expiresAt) continue;
            const taken = Math.min(remaining, credit.days);
            credit.days -= taken;
            remaining -= taken;
            if (!remaining) break;
          }
          if (inYear) uncovered += remaining;
        }
      } else if (holiday && record.date <= today) {
        const credit = compCredit(record);
        if (!credit) continue;
        credits.push({ days: credit, expiresAt: expiryDays > 0 ? date + expiryDays * dayMs : Infinity });
        if (inYear) earned += credit;
      }
    }
    const available = credits.reduce((sum, credit) => sum + (asOf < credit.expiresAt ? credit.days : 0), 0);
    const rows = quotaTypes.map(type => {
      const quota = quotas[type];
      return [labels[type], quota == null ? `${used[type]} used or reserved · No quota set`
        : `${balanceLabel(quota - used[type])} · ${used[type]} of ${quota} used or reserved`];
    });
    rows.push([labels.comp, `${available} remaining · ${earned} earned this year · ${used.comp} used or reserved${uncovered ? ` · ${uncovered} uncovered` : ''}`]);
    if (unclassified) rows.push(['Uncategorized leave', String(unclassified)]);
    return rows;
  }

  /** @param {'dates' | 'stats'} view @param {string} year @param {string[][]} rows */
  function render(view, year, rows) {
    const heading = document.getElementById(`${view}LeaveHeading`);
    if (heading) heading.textContent = `Leave balances · ${year}`;
    document.getElementById(`${view}LeaveBalances`)?.replaceChildren(...rows.flatMap(([label, value]) => {
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = value;
      return [term, detail];
    }));
  }

  return { labels, categoryLabel, durationLabel, quotaTypes, normalizeQuotas, withAnnualQuotas, usedEarnedLeave, summarize, render };
})();
