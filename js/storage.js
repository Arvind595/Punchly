const PunchlyStorage = (() => {
  const keys = { TODAY: 'punchly_today_state', DRAFTS: 'punchly_daily_drafts', HISTORY: 'punchly_history', SETTINGS: 'punchly_settings', WEEK: 'punchly_week_state' };
  const avatarOptions = [['fox', 'Fox'], ['whale', 'Whale'], ['fern', 'Fern'], ['coffee', 'Coffee'], ['orbit', 'Orbit'], ['initials', 'Initials']];
  const oldAvatars = new Map([['sun', 'fox'], ['moon', 'orbit'], ['bolt', 'coffee'], ['leaf', 'fern']]);
  const legacyWeekKey = 'timecard_calculator_history_v1';
  const migrationKey = 'punchly_legacy_weekly_migrated_v1';
  const resetKey = 'punchly_last_reset';
  const setupKey = 'punchly_setup_complete';
  const recoveryKey = 'punchly_restore_recovery_v1';
  const lastBackupKey = 'punchly_last_backup_export';
  const backupReminderKey = 'punchly_last_backup_reminder';
  const historyKeys = [keys.HISTORY, migrationKey, legacyWeekKey];
  const issues = new Map();
  let lastWriteFailure = '';
  let historyCache;
  let draftCache;
  if (typeof window !== 'undefined') window.addEventListener?.('storage', event => {
    if (event.key === null || event.key === keys.DRAFTS) draftCache = null;
    if (event.key === null || historyKeys.includes(event.key)) historyCache = null;
  });
  const profileLengths = { displayName: 48, employeeId: 40, employeeEmail: 254, role: 60, department: 60 };
  // BEGIN GENERATED DEFAULTS
  const defaults = {
    "theme": "light",
    "font": "manrope",
    "compactMode": true,
    "clockFormat": "12",
    "avatar": "fox",
    "displayName": "",
    "employeeId": "",
    "employeeEmail": "",
    "role": "",
    "department": "",
    "profilePhoto": "",
    "profileNameSource": "",
    "birthday": "",
    "targetShift": "08:20",
    "lateEntryTime": "09:30",
    "lunchLimit": 45,
    "minimumLunch": true,
    "workdays": [
      1,
      2,
      3,
      4,
      5,
      6
    ],
    "rounding": "none",
    "historyRange": "weekly",
    "leaveQuotas": {},
    "compOffExpiryDays": 0,
    "mobileHaptics": true,
    "websiteAnalytics": true,
    "punchAudio": true,
    "soundVolume": 70,
    "typingSounds": false,
    "miniTimerOnTop": true,
    "miniTimerOpacity": 100,
    "mobileTimerEnabled": false,
    "mobileTimerTarget": true,
    "mobileTimerOvertime": false,
    "reminderIn": "",
    "reminderLunchOut": "",
    "reminderLunchReturn": "",
    "reminderOut": "",
    "reminderTarget": false
  };
  // END GENERATED DEFAULTS

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) { issues.delete(key); return fallback; }
      const result = JSON.parse(raw);
      issues.delete(key);
      return result;
    } catch (error) {
      issues.set(key, 'Stored data could not be read or is not valid JSON.');
      console.warn(`Punchly could not read ${key}; using an empty value.`, error);
      return fallback;
    }
  }
  function write(key, value) {
    if (issues.has(key)) { lastWriteFailure = 'Saved data is damaged. Open Data & backups to download recovery data.'; return false; }
    try {
      localStorage.setItem(key, JSON.stringify(value));
      if (key === keys.DRAFTS) draftCache = null;
      if (historyKeys.includes(key)) historyCache = null;
      lastWriteFailure = '';
      return true;
    }
    catch (error) {
      console.error(`Punchly could not save ${key}.`, error);
      lastWriteFailure = error.name === 'QuotaExceededError' ? 'Browser storage is full. Export a backup and free space before saving.' : 'Browser storage is unavailable. Your changes could not be saved.';
      if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') window.dispatchEvent(new CustomEvent('punchly:storage-error', {
        detail: lastWriteFailure
      }));
      return false;
    }
  }
  function isoDate(value) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const parsed = value ? new Date(value) : new Date();
    const day = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  }
  const dateKey = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const time = value => value == null || value === '' || Shift.parseTime(value) !== null;
  const punches = value => object(value) && Shift.fields.every(field => time(value[field]));
  const validMode = mode => mode == null || ['full', 'half', 'leave', 'holiday', 'sat1', 'sat3'].includes(mode);
  const validLeave = value => (value.leaveDays == null || (value.mode === 'leave' && [0.5, 1].includes(value.leaveDays)) ||
      (value.mode === 'half' && value.leaveDays === 0.5)) &&
    (value.leaveType == null || ['', 'casual', 'sick', 'earned', 'comp'].includes(value.leaveType));
  const validDay = value => object(value) && validMode(value.mode) && validLeave(value) &&
    (value.workHoliday == null || typeof value.workHoliday === 'boolean') &&
    (value.notes == null || typeof value.notes === 'string') && Audit.valid(value.audit);
  const validDraft = value => validDay(value) && punches(value) && time(value.targetShift);
  const validMinutes = value => ['totalMinutes', 'targetMinutes', 'extraMinutes', 'lunchMinutes',
    'lunchLimitMinutes', 'lunchDeductionMinutes', 'baseTargetMinutes'].every(key =>
    value[key] == null || (Number.isFinite(value[key]) && value[key] >= 0));
  const validHistoryRecord = record => validDay(record) && typeof record.date === 'string' &&
    Number.isFinite(Date.parse(record.date)) && (!/^\d{4}-\d{2}-\d{2}$/.test(record.date) || dateKey(record.date)) &&
    (record.punches == null || punches(record.punches)) && validMinutes(record);

  function rejectSave(message) {
    lastWriteFailure = message;
    return false;
  }

  function normalizeHistory(persist = true, fresh = false) {
    if (persist && !fresh && historyCache) return historyCache.records;
    historyCache = null;
    const current = read(keys.HISTORY, []);
    if (!Array.isArray(current) || !current.every(validHistoryRecord)) {
      issues.set(keys.HISTORY, 'Saved history contains malformed records.');
      return [];
    }
    const dailyDates = new Set();
    const recordIds = new Set();
    if (current.some(record => {
      if (record.id && recordIds.has(record.id)) return true;
      if (record.id) recordIds.add(record.id);
      if (record.kind && record.kind !== 'daily' || !record.date) return false;
      const day = isoDate(record.date);
      if (dailyDates.has(day)) return true;
      dailyDates.add(day);
      return false;
    })) {
      issues.set(keys.HISTORY, 'Saved history contains duplicate dates or record IDs.');
      return [];
    }
    const history = Array.isArray(current) ? current.filter(record => record && typeof record === 'object').map((record, index) => {
      const totalMinutes = Number.isFinite(record.totalMinutes) ? record.totalMinutes : parseDuration(record.total);
      const targetMinutes = Number.isFinite(record.targetMinutes) ? record.targetMinutes : 500;
      const out = record.out === '--:--' ? '' : record.out;
      const kind = record.kind || 'daily';
      const date = isoDate(record.date);
      const id = record.id || availableId(`${kind}-${date}-${index}`, recordIds);
      recordIds.add(id);
      const normalized = { ...record, id, kind, date, out, totalMinutes, targetMinutes };
      if (kind !== 'daily') return normalized;
      const mode = Shift.normalizeMode(record.mode);
      if (Shift.isDayOff(mode)) return { ...normalized, mode, totalMinutes: 0, targetMinutes: 0, extraMinutes: 0, out: '', targetMet: false };
      return { ...normalized, mode, extraMinutes: targetMinutes > 0 ? Math.max(0, totalMinutes - targetMinutes) : 0,
        targetMet: Boolean(out) && targetMinutes > 0 && totalMinutes >= targetMinutes };
    }) : [];
    // Bring records saved by the original standalone weekly calculator into the main history.
    const migrationDone = read(migrationKey, false);
    const legacyWeekly = migrationDone ? [] : read(legacyWeekKey, []);
    if (Array.isArray(legacyWeekly)) legacyWeekly.filter(record => record && typeof record === 'object').forEach((record, index) => {
      const id = record.id || `legacy-week-${index}`;
      if (!history.some(item => item.id === id)) history.push({
        id, kind: 'weekly', date: isoDate(record.dateFormatted), title: record.header || 'Weekly time report',
        notes: record.notes || '', totalMinutes: Number(record.totalMinutes) || parseDuration(record.totalFormatted),
        schedule: Array.isArray(record.schedule) ? record.schedule : [], rounding: 'none', legacy: true
      });
    });
    if (persist && !issues.has(keys.HISTORY) && !issues.has(migrationKey) && !issues.has(legacyWeekKey)) {
      const saved = JSON.stringify(history) === JSON.stringify(current) || write(keys.HISTORY, history);
      if (!saved || (!migrationDone && !write(migrationKey, true))) return history;
      historyCache = { records: history, daily: dailyIndex(history) };
    }
    return history;
  }
  function dailyIndex(history) {
    return new Map(history.filter(record => record.kind === 'daily').map(record => [record.date, record]));
  }
  function parseDuration(value) {
    if (typeof value !== 'string') return 0;
    const match = value.match(/(\d+)\s*h\s*(\d+)\s*m/i);
    return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
  }
  function annualLeaveQuotas(quotas, year, workdays) {
    return LeaveBalances.withAnnualQuotas(quotas, year, (fromYear, toYear) => {
      const history = normalizeHistory();
      if (issues.has(keys.HISTORY)) return undefined;
      return LeaveBalances.usedEarnedLeave(history, fromYear, toYear, date => Shift.calendarHoliday(date, workdays));
    });
  }
  /** @param {{leaveYear?: string}} [options] */
  function getSettings({ leaveYear } = {}) {
    const saved = read(keys.SETTINGS, undefined);
    let value = saved === undefined ? {} : saved;
    if (!validSettings(value)) {
      issues.set(keys.SETTINGS, 'Saved settings are malformed.');
      value = {};
    }
    const settings = normalizeSettings(value);
    if (leaveYear) {
      const quotas = annualLeaveQuotas(settings.leaveQuotas, leaveYear, settings.workdays);
      if (quotas !== settings.leaveQuotas) {
        settings.leaveQuotas = quotas;
        if (saved && !issues.has(keys.SETTINGS)) write(keys.SETTINGS, settings);
      }
    }
    return settings;
  }
  function localUsageBytes() {
    try {
      const encoder = new TextEncoder();
      let size = 0;
      for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        if (key?.startsWith('punchly_') || key === legacyWeekKey) {
          size += encoder.encode(key).length + encoder.encode(localStorage.getItem(key) ?? '').length;
        }
      }
      return size;
    } catch {
      return null;
    }
  }
  function normalizeSettings(value) {
    const settings = /** @type {typeof defaults} */ (Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key, value?.[key] ?? fallback])));
    if (Shift.parseTime(settings.lateEntryTime) === null) settings.lateEntryTime = defaults.lateEntryTime;
    if (!validBirthday(settings.birthday)) settings.birthday = defaults.birthday;
    if (!validCompOffExpiry(settings.compOffExpiryDays)) settings.compOffExpiryDays = defaults.compOffExpiryDays;
    if (settings.leaveQuotas && Object.keys(settings.leaveQuotas).length) settings.leaveQuotas = LeaveBalances.normalizeQuotas(settings.leaveQuotas);
    else settings.leaveQuotas = {};
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(settings.targetShift) || settings.targetShift === '00:00') settings.targetShift = defaults.targetShift;
    if (!Number.isInteger(settings.lunchLimit) || settings.lunchLimit < 0 || settings.lunchLimit > 720) settings.lunchLimit = defaults.lunchLimit;
    settings.minimumLunch = settings.minimumLunch === true;
    if (!['none', '5', '15', '30'].includes(settings.rounding)) settings.rounding = defaults.rounding;
    if (!['24', '12'].includes(settings.clockFormat)) settings.clockFormat = defaults.clockFormat;
    if (!['weekly', 'monthly', 'yearly', 'all'].includes(settings.historyRange)) settings.historyRange = defaults.historyRange;
    if (!['system', 'manrope', 'arial', 'trebuchet', 'georgia', 'courier', 'playpen-sans', 'nunito', 'comic-neue',
      'itim', 'mali', 'delius', 'handlee', 'fredoka', 'sora', 'times-new-roman', 'calibri'].includes(settings.font)) settings.font = defaults.font;
    if (typeof settings.theme === 'string' && settings.theme.startsWith('wada-')) {
      settings.theme = ['wada-indigo', 'wada-pine', 'wada-violet'].includes(settings.theme) ? 'amoled' : 'light';
    }
    settings.avatar = oldAvatars.get(settings.avatar) ?? settings.avatar;
    if (!avatarOptions.some(([id]) => id === settings.avatar)) settings.avatar = defaults.avatar;
    if (typeof settings.profilePhoto !== 'string' || settings.profilePhoto.length > 200000 ||
        !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/i.test(settings.profilePhoto)) settings.profilePhoto = '';
    if (typeof settings.compactMode !== 'boolean') settings.compactMode = defaults.compactMode;
    if (!['', 'device', 'user'].includes(settings.profileNameSource)) settings.profileNameSource = '';
    settings.mobileHaptics = settings.mobileHaptics !== false;
    settings.websiteAnalytics = settings.websiteAnalytics !== false;
    settings.punchAudio = settings.punchAudio !== false;
    if (!Number.isInteger(settings.soundVolume) || settings.soundVolume < 0 || settings.soundVolume > 100) {
      settings.soundVolume = defaults.soundVolume;
    }
    settings.typingSounds = settings.typingSounds === true;
    settings.miniTimerOnTop = settings.miniTimerOnTop !== false;
    settings.miniTimerOpacity ??= defaults.miniTimerOpacity;
    settings.mobileTimerEnabled = settings.mobileTimerEnabled === true;
    settings.mobileTimerTarget = settings.mobileTimerTarget !== false;
    settings.mobileTimerOvertime = settings.mobileTimerOvertime === true;
    settings.reminderTarget = settings.reminderTarget === true;
    ['reminderIn', 'reminderLunchOut', 'reminderLunchReturn', 'reminderOut'].forEach(key => {
      if (Shift.parseTime(settings[key]) === null) settings[key] = '';
    });
    if (!Array.isArray(settings.workdays)) settings.workdays = defaults.workdays.slice();
    else settings.workdays = settings.workdays.filter(day => Number.isInteger(day) && day >= 0 && day <= 6);
    return { ...settings, ...profileDetails(settings) };
  }
  function profileDetails(data) {
    return Object.fromEntries(Object.entries(profileLengths).map(([field, max]) => [
      field, typeof data[field] === 'string' ? data[field].replace(/\s+/g, ' ').trim().slice(0, max) : ''
    ]));
  }

  function validBirthday(value) {
    if (typeof value !== 'string' || !/^\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`2000-${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(5, 10) === value;
  }
  function saveRecord(record) {
    if (!validHistoryRecord(record) || !time(record.in) || !(record.out === '--:--' || time(record.out)) ||
        (record.kind != null && !['daily', 'weekly'].includes(record.kind)) || (record.id != null && typeof record.id !== 'string')) {
      return rejectSave('This record has invalid fields and could not be saved.');
    }
    const history = normalizeHistory(true, true).slice();
    const kind = record.kind ?? 'daily';
    const date = isoDate(record.date);
    const next = { ...record, kind, date, id: record.id || `${kind}-${date}-${Date.now()}` };
    const index = history.findIndex(item => next.kind === 'daily'
      ? item.kind === 'daily' && item.date === next.date
      : item.kind === next.kind && item.id === next.id);
    if (index >= 0) next.id = history[index].id;
    next.id = availableId(next.id, new Set(history.filter((_, i) => i !== index).map(item => item.id)));
    if (index >= 0) history[index] = next; else history.push(next);
    return write(keys.HISTORY, history);
  }

  function getDrafts(fresh = false) {
    if (!fresh && draftCache) return draftCache;
    draftCache = null;
    const drafts = read(keys.DRAFTS, {});
    if (!object(drafts) || !Object.entries(drafts).every(([date, draft]) => dateKey(date) && validDraft(draft))) {
      issues.set(keys.DRAFTS, 'Saved drafts are malformed.');
      return {};
    }
    if (!issues.has(keys.DRAFTS)) {
      // Drafts are shared between views. Writers use a new map, never mutate cached data.
      for (const draft of Object.values(drafts)) Object.freeze(draft);
      draftCache = Object.freeze(drafts);
    }
    return drafts;
  }

  // Drop drafts that only repeat a saved record.
  function pruneDrafts(isCopy) {
    const drafts = getDrafts(true);
    const kept = Object.entries(drafts).filter(([date, draft]) => !isCopy(date, draft));
    return kept.length === Object.keys(drafts).length || write(keys.DRAFTS, Object.fromEntries(kept));
  }

  const validCompOffExpiry = value => Number.isInteger(value) && value >= 0 && value <= 3650;

  function saveDraft(date, draft) {
    if (!dateKey(date) || !validDraft(draft)) return rejectSave('This draft has invalid fields and could not be saved.');
    return write(keys.DRAFTS, { ...getDrafts(true), [date]: draft });
  }

  function validSettings(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    return Object.entries(value).every(([key, item]) => {
      if (!Object.hasOwn(defaults, key) || item == null) return true;
      if (key === 'workdays') return Array.isArray(item) && item.every(day => Number.isInteger(day) && day >= 0 && day <= 6);
      if (typeof item !== typeof defaults[key] || (typeof item === 'number' && !Number.isFinite(item))) return false;
      if (key === 'lunchLimit') return Number.isInteger(item) && item >= 0 && item <= 720;
      if (key === 'compOffExpiryDays') return validCompOffExpiry(item);
      if (key === 'soundVolume') return Number.isInteger(item) && item >= 0 && item <= 100;
      if (key === 'miniTimerOpacity') return Number.isInteger(item) && item >= 50 && item <= 100;
      if (key === 'targetShift') return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item) && item !== '00:00';
      if (key === 'lateEntryTime') return Shift.parseTime(item) !== null;
      return true;
    });
  }

  function validateBackup(data) {
    const schedule = value => Array.isArray(value) && value.every(row => object(row) &&
      ['from', 'to', 'break', 'breakDeduction'].every(key => row[key] == null || typeof row[key] === 'string'));
    const backupDay = value => validDraft(value) && (value.punches == null || punches(value.punches)) &&
      time(value.in) && (value.out === '--:--' || time(value.out));
    if (!object(data) || data.format !== 'punchly-backup' || data.version !== 1 || !Array.isArray(data.history) ||
        !data.history.every(record => backupDay(record) && typeof record.id === 'string' && record.id && dateKey(record.date) &&
          validMinutes(record) &&
          (record.minimumLunch == null || typeof record.minimumLunch === 'boolean') &&
          (record.kind === 'daily' || (record.kind === 'weekly' && schedule(record.schedule)))) ||
        (data.settings != null && !validSettings(data.settings)) || (data.today != null && !backupDay(data.today)) ||
        (data.week != null && (!object(data.week) || !schedule(data.week.rows))) ||
        (data.drafts != null && (!object(data.drafts) || !Object.entries(data.drafts).every(([key, draft]) =>
          dateKey(key) && backupDay(draft))))) {
      throw new Error('This file is not a supported Punchly backup.');
    }
    const dates = new Set();
    const ids = new Set();
    for (const record of data.history) {
      if (record.kind === 'daily' && dates.has(record.date)) throw new Error(`The backup contains duplicate attendance dates: ${record.date}.`);
      if (ids.has(record.id)) throw new Error(`The backup contains a duplicate record ID: ${record.id}.`);
      if (record.kind === 'daily') dates.add(record.date);
      ids.add(record.id);
    }
  }

  function importSettings(data) {
    if (data?.format !== 'punchly-settings' || data.version !== 1 || !data.settings ||
        !validSettings(data.settings)) throw new Error('This file is not a supported Punchly settings export.');
    restoreWithRecovery([[keys.SETTINGS, normalizeSettings(data.settings)]], 'settings');
  }

  function restoreKeys(entries, verify = false) {
    const previous = entries.map(([key]) => [key, localStorage.getItem(key)]);
    const changed = [];
    if (entries.some(([key]) => key === keys.DRAFTS)) draftCache = null;
    if (entries.some(([key]) => historyKeys.includes(key))) historyCache = null;
    try {
      entries.forEach(([key, value], index) => {
        if (value == null) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(value));
        changed.push(previous[index]);
      });
      if (verify) verifyReadback(entries.map(([key, value]) => [key, value == null ? null : JSON.stringify(value)]));
    } catch (error) {
      changed.forEach(([key]) => localStorage.removeItem(key));
      changed.forEach(([key, value]) => { if (value !== null) localStorage.setItem(key, value); });
      throw error;
    }
  }

  function punchState(date, fresh = false) {
    const history = normalizeHistory(true, fresh);
    const record = historyCache ? historyCache.daily.get(date) : history.find(item => item.kind === 'daily' && item.date === date);
    const draft = getDrafts(fresh)[date];
    return { record, draft };
  }

  function undoPunch(date, before, after) {
    const current = punchState(date, true);
    if (issues.has(keys.HISTORY) || issues.has(keys.DRAFTS)) throw new Error('Undo is unavailable while stored records need recovery.');
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (!same(current, after)) return false;
    const changes = [];
    if (!same(before.draft, after.draft)) {
      const drafts = { ...getDrafts() };
      if (before.draft) drafts[date] = before.draft;
      else delete drafts[date];
      changes.push([keys.DRAFTS, drafts]);
    }
    if (!same(before.record, after.record)) {
      const history = normalizeHistory().slice();
      const index = history.findIndex(item => item.kind === 'daily' && item.date === date);
      if (before.record && index >= 0) history[index] = before.record;
      else if (before.record) history.push(before.record);
      else if (index >= 0) history.splice(index, 1);
      changes.push([keys.HISTORY, history]);
    }
    if (changes.length) restoreKeys(changes);
    return true;
  }

  const recoveryKeys = [...Object.values(keys), migrationKey];
  function recoverySnapshot() {
    const raw = Object.fromEntries(recoveryKeys.map(key => [key, localStorage.getItem(key)]));
    return { format: 'punchly-recovery', version: 1, capturedAt: new Date().toISOString(), raw };
  }
  function beginRecovery() {
    if (localStorage.getItem(recoveryKey)) throw new Error('A previous recovery snapshot is still available. Restore or download it before importing again.');
    const snapshot = recoverySnapshot();
    try {
      const raw = JSON.stringify(snapshot);
      localStorage.setItem(recoveryKey, raw);
      verifyReadback([[recoveryKey, raw]]);
    }
    catch (error) {
      throw new Error(error.name === 'QuotaExceededError' ? 'Storage is full. Free space before importing so Punchly can create a recovery copy.' : 'Punchly could not create a recovery copy. Check browser storage access.');
    }
    return snapshot;
  }
  function applyRecovery(snapshot) {
    if (!snapshot || snapshot.format !== 'punchly-recovery' || snapshot.version !== 1 || !snapshot.raw ||
        !recoveryKeys.every(key => Object.hasOwn(snapshot.raw, key) && (snapshot.raw[key] === null || typeof snapshot.raw[key] === 'string'))) {
      throw new Error('The recovery copy is invalid.');
    }
    draftCache = null;
    historyCache = null;
    recoveryKeys.forEach(key => localStorage.removeItem(key));
    recoveryKeys.forEach(key => { if (snapshot.raw[key] !== null) localStorage.setItem(key, snapshot.raw[key]); });
    verifyReadback(recoveryKeys.map(key => [key, snapshot.raw[key]]));
    issues.clear();
  }
  function verifyReadback(entries) {
    if (entries.some(([key, expected]) => localStorage.getItem(key) !== expected)) {
      throw new Error('The browser did not retain the restored data.');
    }
  }
  function restoreWithRecovery(entries, description, verify = () => {}) {
    const snapshot = beginRecovery();
    try {
      restoreKeys(entries);
      verifyReadback(entries.map(([key, value]) => [key, value == null ? null : JSON.stringify(value)]));
      verify();
      entries.forEach(([key]) => issues.delete(key));
      localStorage.removeItem(recoveryKey);
    } catch (error) {
      console.warn(`Punchly ${description} restore could not be completed.`, error);
      let restored = false;
      try { applyRecovery(snapshot); localStorage.removeItem(recoveryKey); restored = true; } catch { /* Keep the recovery copy. */ }
      const reason = error.name === 'QuotaExceededError' ? 'Browser storage is full.' : `The browser could not save the ${description}.`;
      throw new Error(`${reason} ${restored ? 'Your original data was restored.' : 'Automatic recovery failed; download the recovery copy in Settings → Data & backups.'}`);
    }
  }
  function recoverPrevious() {
    const raw = localStorage.getItem(recoveryKey);
    if (!raw) throw new Error('No recovery copy is available.');
    try { applyRecovery(JSON.parse(raw)); localStorage.removeItem(recoveryKey); }
    catch (error) { throw new Error('Recovery could not be completed. The recovery copy is still available to download.'); }
  }
  function diagnostics() {
    normalizeHistory(false);
    getDrafts(true);
    getSettings();
    const today = read(keys.TODAY, null);
    const week = read(keys.WEEK, null);
    if (today !== null && (!today || typeof today !== 'object' || Array.isArray(today) ||
      (today.punches != null && (typeof today.punches !== 'object' || Array.isArray(today.punches))) ||
      Shift.fields.some(field => {
        const value = today.punches?.[field] ?? today[field];
        return value != null && value !== '' && Shift.parseTime(value) === null;
      }))) issues.set(keys.TODAY, 'Saved day data is malformed.');
    if (week !== null && (!week || typeof week !== 'object' || Array.isArray(week) || !Array.isArray(week.rows) ||
      week.rows.some(row => !row || typeof row !== 'object' || Array.isArray(row)))) issues.set(keys.WEEK, 'Saved weekly data is malformed.');
    let recovery = false;
    try { recovery = !!localStorage.getItem(recoveryKey); } catch (error) { issues.set(recoveryKey, 'Browser storage is unavailable.'); }
    return { issues: [...issues].map(([key, message]) => ({ key, message })), recovery };
  }
  function recoveryData() {
    const raw = localStorage.getItem(recoveryKey);
    if (!raw) return recoverySnapshot();
    try { return JSON.parse(raw); }
    catch (error) { return { ...recoverySnapshot(), damagedRecovery: raw }; }
  }
  function storedStamp(key) {
    try { return localStorage.getItem(key) || ''; } catch (error) { return ''; }
  }
  function markStamp(key, value) {
    try { localStorage.setItem(key, value); return true; } catch (error) { return false; }
  }

  const hasDayData = draft => Shift.hasPunches(draft?.punches ?? draft) ||
    Shift.isDayOff(draft?.mode) || draft?.workHoliday === true || (typeof draft?.notes === 'string' && Boolean(draft.notes.trim()));

  function hasBackupRecords() {
    return normalizeHistory().length > 0 || Object.values(getDrafts()).some(hasDayData) ||
      hasDayData(read(keys.TODAY, null)) || Boolean(read(keys.WEEK, null)?.rows?.length);
  }

  function deleteProfile() {
    const { avatar, profilePhoto, profileNameSource, birthday, ...settings } = getSettings();
    Object.keys(profileLengths).forEach(field => delete settings[field]);
    return write(keys.SETTINGS, settings);
  }

  function needsSetup() {
    const state = diagnostics();
    if (state.issues.length || state.recovery) return false;
    const history = read(keys.HISTORY, []);
    const legacy = read(legacyWeekKey, []);
    return !read(setupKey, false) && !read(keys.SETTINGS, null) && !read(keys.TODAY, null) &&
      !read(keys.WEEK, null) && !Object.keys(getDrafts()).length &&
      !(Array.isArray(history) && history.length) && !(Array.isArray(legacy) && legacy.length);
  }

  function finishSetup(settings) {
    try {
      restoreKeys([[keys.SETTINGS, normalizeSettings(settings)], [setupKey, true]]);
      return true;
    } catch (error) {
      console.warn('Punchly could not save initial setup.', error);
      return false;
    }
  }

  function reset() {
    const entries = [...Object.values(keys), setupKey, recoveryKey, legacyWeekKey, migrationKey, lastBackupKey, backupReminderKey,
      'punchly_seen_release', 'punchly_holiday_calendar_v1',
      'punchly_reminder_log', 'punchly_mobile_timer_alerts'].map(key => [key, null]);
    try {
      restoreKeys([...entries, [resetKey, new Date().toISOString()]], true);
      issues.clear();
      lastWriteFailure = '';
      return true;
    } catch (error) {
      console.warn('Punchly could not reset browser storage.', error);
      return false;
    }
  }

  function availableId(id, used) {
    let candidate = id;
    for (let suffix = 2; used.has(candidate); suffix++) candidate = `${id}-${suffix}`;
    return candidate;
  }

  function reconcileImportedRecord(record) {
    if (record.kind !== 'daily') return record;
    const mode = Shift.normalizeMode(record.mode);
    const punches = Shift.punchesForMode({
      ...record.punches, morningIn: record.punches?.morningIn || record.in,
      eveningOut: record.punches?.eveningOut || (record.out === '--:--' ? '' : record.out)
    }, mode);
    if (!Shift.isDayOff(mode) && !punches.eveningOut) return record;
    const baseTarget = record.baseTargetMinutes ?? (record.targetMinutes == null ? 500
      : mode === 'half' ? record.targetMinutes * 2 : record.targetMinutes);
    const result = Shift.measure({
      mode, punches, baseTarget, now: null,
      lunchLimit: record.lunchLimitMinutes ?? record.lunchDeductionMinutes ?? 0, minimumLunch: record.minimumLunch === true
    });
    if (result.error) throw new Error(`The backup has invalid punches on ${record.date}. ${result.error}`);
    return { ...record, mode, punches, in: punches.morningIn || '', out: punches.eveningOut || '',
      targetMinutes: result.target, totalMinutes: result.total, extraMinutes: result.extra,
      lunchMinutes: result.lunch, lunchDeductionMinutes: result.lunchDeduction,
      targetMet: result.complete && result.target > 0 && result.total >= result.target };
  }

  function importedDrafts(data, existing, retainedDates, history) {
    const drafts = { ...existing };
    for (const [date, draft] of Object.entries(data.drafts ?? {})) {
      if (Object.hasOwn(drafts, date) || retainedDates.has(date)) continue;
      const record = history.get(`daily:${date}`);
      if (record && (record.out || Shift.isDayOff(record.mode))) {
        // A saved shift can leave behind a copy of its draft. Keep explicitly newer pending edits.
        const savedAt = Date.parse(record.audit?.updatedAt);
        const editedAt = Date.parse(draft.audit?.updatedAt);
        if (!Number.isFinite(editedAt) || (Number.isFinite(savedAt) && editedAt <= savedAt)) continue;
      }
      drafts[date] = draft;
    }
    return drafts;
  }

  function protectedDates(records, drafts) {
    const dates = new Set(Object.keys(drafts));
    for (const record of records) if (record.kind === 'daily') dates.add(record.date);
    return dates;
  }

  function importBackup(data, merge = true) {
    validateBackup(data);
    const identity = record => record.kind === 'daily' ? `daily:${record.date}` : `weekly:${record.id}`;
    if (merge && diagnostics().issues.length) throw new Error('Existing stored data is damaged. Download recovery data or use Replace with a valid backup.');
    const existing = merge ? normalizeHistory(false) : [];
    const history = new Map(existing.map(record => [identity(record), record]));
    const usedIds = new Set(existing.map(record => record.id));
    const reservedIds = new Set([...usedIds, ...data.history.map(record => record.id)]);
    const localDrafts = merge ? getDrafts() : {};
    const retainedDates = protectedDates(existing, localDrafts);
    let added = 0;
    for (const record of data.history) {
      const key = identity(record);
      if (history.has(key) || (record.kind === 'daily' && retainedDates.has(record.date))) continue;
      // Weekly archive entries use the ID as their identity across backups.
      if (record.kind === 'weekly' && usedIds.has(record.id)) {
        throw new Error(`A weekly report ID is already used by another record: ${record.id}.`);
      }
      const id = usedIds.has(record.id) ? availableId(record.id, reservedIds) : record.id;
      usedIds.add(id);
      reservedIds.add(id);
      history.set(key, { ...reconcileImportedRecord(record), id });
      added++;
    }
    const drafts = importedDrafts(data, localDrafts, retainedDates, history);
    const entries = [
      [keys.HISTORY, [...history.values()]],
      [keys.DRAFTS, drafts],
      [keys.TODAY, (merge && read(keys.TODAY, null)) || data.today || null],
      [keys.WEEK, (merge && read(keys.WEEK, null)) || data.week || null],
      [migrationKey, true]
    ];
    if (!merge) entries.push([keys.SETTINGS, normalizeSettings(data.settings)]);
    restoreWithRecovery(entries, 'backup', () => {
      const restored = normalizeHistory(false);
      getDrafts();
      if (restored.length !== history.size || issues.has(keys.HISTORY) || issues.has(keys.DRAFTS)) {
        throw new Error('The restored attendance data could not be verified.');
      }
    });
    return added;
  }
  function duplicateDates(data) {
    validateBackup(data);
    const dates = protectedDates(normalizeHistory(false), getDrafts(true));
    return data.history.filter(record => record.kind === 'daily' && dates.has(record.date)).map(record => record.date);
  }
  function previewBackup(data) {
    validateBackup(data);
    const daily = data.history.filter(record => record.kind === 'daily');
    const weekly = data.history.filter(record => record.kind === 'weekly');
    const drafts = Object.entries(data.drafts ?? {});
    const existing = normalizeHistory(false);
    const existingDates = protectedDates(existing, getDrafts(true));
    const existingIds = new Map(existing.map(record => [record.id, record.kind]));
    const overlappingDates = [...new Set([...daily.map(record => record.date), ...drafts.map(([date]) => date)])]
      .filter(date => existingDates.has(date)).sort().reverse();
    const preserved = daily.filter(record => existingDates.has(record.date)).length +
      weekly.filter(record => existingIds.get(record.id) === 'weekly').length;
    const mergeBlocked = weekly.some(record => existingIds.get(record.id) === 'daily');
    const shifts = [...daily.map(record => [record.date, record]), ...drafts];
    if (typeof data.today?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.today.date)) shifts.push([data.today.date, data.today]);
    let latestPunch = null;
    for (const [date, record] of shifts) {
      const punches = { ...record, ...record.punches };
      punches.morningIn ||= record.in;
      punches.eveningOut ||= record.out;
      const { timeline } = Shift.measure({ mode: Shift.normalizeMode(record.mode), punches, baseTarget: 0, lunchLimit: 0, now: null });
      if (!timeline) continue;
      const minutes = timeline.eveningOut ?? timeline.lunchReturn ?? timeline.lunchOut ?? timeline.morningIn;
      const stamp = Date.parse(`${date}T00:00:00Z`) + minutes * 60000;
      if (Number.isFinite(stamp) && (latestPunch === null || stamp > latestPunch)) latestPunch = stamp;
    }
    return { shifts: daily.length, drafts: drafts.length, weekly: weekly.length,
      latestPunch, overlappingDates, preserved, added: data.history.length - preserved, mergeBlocked };
  }
  return {
    keys, resetKey, avatarOptions, profileDetails, validBirthday,
    getToday: () => read(keys.TODAY, null), saveToday: data => write(keys.TODAY, data),
    getDraft(date) { return getDrafts()[date] || null; },
    getDrafts,
    saveDraft, pruneDrafts,
    deleteDraft(date) { const drafts = { ...getDrafts(true) }; delete drafts[date]; return write(keys.DRAFTS, drafts); },
    getWeek: () => read(keys.WEEK, null), saveWeek: data => write(keys.WEEK, data),
    getHistory: () => normalizeHistory().slice(),
    getDaily(date) {
      const history = normalizeHistory();
      return historyCache ? historyCache.daily.get(date) : history.find(record => record.kind === 'daily' && record.date === date);
    },
    getDailyEntries(dates) {
      const history = normalizeHistory();
      const index = historyCache?.daily ?? dailyIndex(history);
      return new Map(dates.map(date => [date, index.get(date)]));
    },
    getSettings, annualLeaveQuotas, localUsageBytes, saveSettings: value => write(keys.SETTINGS, normalizeSettings(value)),
    saveRecord, punchState, undoPunch,
    deleteRecord(id) { return write(keys.HISTORY, normalizeHistory(true, true).filter(item => item.id !== id)); },
    exportBackup() {
      const state = diagnostics();
      if (state.issues.length || state.recovery) throw new Error('Stored data needs recovery. Download recovery data from Settings → Data & backups before exporting a normal backup.');
      return { format: 'punchly-backup', version: 1, exportedAt: new Date().toISOString(), settings: getSettings(), today: read(keys.TODAY, null), drafts: read(keys.DRAFTS, {}), week: read(keys.WEEK, null), history: normalizeHistory() };
    },
    validateBackup, previewBackup, importBackup, importSettings, needsSetup, finishSetup, deleteProfile, reset,
    diagnostics, recoveryData, recoverPrevious, duplicateDates, hasDayData, hasBackupRecords,
    lastBackup: () => storedStamp(lastBackupKey), markBackup: () => markStamp(lastBackupKey, new Date().toISOString()),
    lastBackupReminder: () => storedStamp(backupReminderKey), markBackupReminder: stamp => markStamp(backupReminderKey, stamp),
    lastError: () => lastWriteFailure
  };
})();
