document.addEventListener('DOMContentLoaded', () => {
  const dayFields = Shift.fields;
  const dayInputs = dayFields.map(id => /** @type {HTMLInputElement} */ (document.getElementById(id)));
  const settings = PunchlyStorage.getSettings();
  UiSounds.connect(settings);
  const manualPunchSounds = new Map();
  const workDate = document.getElementById('workDate');
  const shiftMode = document.getElementById('shiftMode');
  const dayLeaveType = document.getElementById('dayLeaveType');
  const dayLeaveDays = document.getElementById('dayLeaveDays');
  const dayHalfLeave = document.getElementById('dayHalfLeave');
  const firstPunchPane = document.getElementById('firstPunchDialog');
  const firstPunchMode = document.getElementById('firstPunchMode');
  const firstPunchLeaveDays = document.getElementById('firstPunchLeaveDays');
  const firstPunchHalfLeave = document.getElementById('firstPunchHalfLeave');
  const firstPunchSubmit = document.getElementById('firstPunchSubmit');
  const shiftTarget = document.getElementById('targetShift');
  const dayNotes = document.getElementById('dayNotes');
  const historyRange = document.getElementById('timeRangeFilter');
  const exportRange = document.getElementById('exportRange');
  const exportCustomRange = document.getElementById('exportCustomRange');
  const exportFrom = document.getElementById('exportFrom');
  const exportTo = document.getElementById('exportTo');
  const todayView = document.getElementById('today-view');
  const compactDetails = document.getElementById('compactDetails');
  const compactDetailsLabel = document.getElementById('compactDetailsLabel');
  const tabs = [...document.querySelectorAll('.tab-nav [role="tab"]')];
  const tabDock = document.getElementById('tabDock');
  const moreTabs = document.getElementById('moreTabs');
  const extraTabs = document.getElementById('extraTabs');
  const handheld = window.matchMedia('(max-width: 680px), (max-width: 1024px) and (hover: none) and (pointer: coarse)');
  let todayKey = localDateKey(new Date());
  let lastRenderedMinute = null;
  let lastDayLogs = '';
  let hasShiftTarget = false;
  let loadedDay;
  let loadedForm = '';
  let miniTimer;
  let pendingFirstPunch;
  let customExportPeriod;
  let undoUntil = 0;
  let undoMessage = '';
  let pendingToast;
  let toastTimer;

  const { renderDay, renderDayHeading, loadDayFields, syncSaturdayNote } = TodayForm.connect({
    todayView, currentDay: () => todayKey, dayInputs, selectedDay, shiftMode, dayLeaveType, dayLeaveDays, dayHalfLeave, shiftTarget, dayNotes,
    settings, logInput, toMinutes, formatClock, readPunches, setText, measureDay, displayClock, formatDuration,
    formatDate, offsetDate, lunchPolicy
  });
  const stats = StatsView.connect({ readDayEntries, trackedSince, workdays: () => settings.workdays, localDateKey,
    formatDate, formatDuration, setText, showLeaveBalances });
  const { update: updateStatistics, statisticsChart } = stats;
  const { filteredHistory, update: updateHistory } = HistoryView.connect({
    historyRange, historyRecords, localDateKey, formatDate, formatDuration, settings, updateExport, openDailyLog,
    loadDailyRecord, deleteRecord: deleteHistoryRecord
  });
  const holidayFeed = Holidays.connect(() => {
    const date = selectedDay();
    if (!PunchlyStorage.getDaily(date) && !PunchlyStorage.getDraft(date) && !Shift.hasPunches(readPunches())) {
      restoreToday();
      renderDay();
    }
    if (!document.getElementById('calendar-view').hidden) attendance.refresh();
    refreshDayLogs();
    refreshGuided();
    updateHistory();
    updateStatistics();
  });
  settings.leaveQuotas = PunchlyStorage.getSettings({ leaveYear: todayKey.slice(0, 4) }).leaveQuotas;
  const version = document.querySelector('meta[name="punchly-release"]').content;
  document.getElementById('appVersion').textContent = `v${version}`;
  document.title = `Punchly v${version} | Time Tracker`;

  Icons.init();
  const emptyScene = JSON.parse(document.getElementById('bundledHolidayScenes').textContent).sunday?.evening;
  if (emptyScene) document.documentElement.style.setProperty('--empty-scene', `url("${new URL(emptyScene, document.baseURI).href}")`);
  const settingsSections = SettingsLayout.connect(handheld, () => miniTimer?.close(), () => setTabMenu(false));
  AppTools.connectStorageProtection();
  AppTools.connectHelp(version);
  AppTools.connectInvite(toast);
  const dayTypeDialog = AppTools.modal('firstPunchDialog', () => {
    if (firstPunchPane.hasAttribute('open')) return;
    pendingFirstPunch = null;
    if (document.activeElement === document.body && !document.getElementById('punch-view').hidden) {
      document.getElementById('guidedEdit').focus();
    }
  });
  const preferences = Preferences.connect(settings, { notify: toast, onChange: applyPreferences });
  const folderBackups = FolderBackups.connect(window.createFolderBackup, window.requestFolderBackupPassword, () => {
    PunchlyStorage.markBackup();
    window.dispatchEvent(new Event('punchly:backup-exported'));
  });
  AppTools.connectReset({
    onProfileDeleted() {
      Object.assign(settings, PunchlyStorage.getSettings({ leaveYear: todayKey.slice(0, 4) }));
      preferences.refresh();
      toast('Profile deleted.');
    },
    disconnectFolder: folderBackups.clear,
    onReset: reopenAfterReset
  });
  const reminders = Reminders.connect(settings);
  const mobileTimerNotifications = MobileTimerNotifications.connect(settings);
  document.getElementById('miniTimerToggle').hidden = mobileTimerNotifications.android;
  document.getElementById('desktopTimerSettings').hidden = mobileTimerNotifications.android;
  settingsSections.refresh();
  const attendance = Attendance.connect({
    todayKey: () => localDateKey(new Date()), localDateKey, entriesFor: readDayEntries, workdays: () => settings.workdays,
    openDay: openDailyLog, describePunches, reserveLeave, cancelLeave,
    leaveBalances: year => showLeaveBalances('dates', year)
  });
  const androidTimerButton = document.getElementById('mobileMiniTimerToggle');
  androidTimerButton.hidden = !mobileTimerNotifications.android;
  androidTimerButton.addEventListener('click', enableAndroidTimer);
  navigator.serviceWorker?.addEventListener('message', event => {
    if (event.data?.type === 'open-mini-timer') openPunchFromNotification();
  });
  navigator.serviceWorker?.addEventListener('controllerchange', () => syncMobileTimer());
  window.addEventListener('punchly:notification-permission', () => syncMobileTimer());
  miniTimer = MiniTimer.connect({
    desktop: () => !handheld.matches && !mobileTimerNotifications.android, snapshot: timerSnapshot, preferences: () => settings,
    openMain() {
      window.focus();
      activateTab(document.getElementById('tab-punch'));
      const next = document.getElementById('guidedNext');
      (next.hidden ? document.getElementById('guidedEdit') : next).focus();
    }
  });
  const guidedPunch = GuidedPunch.connect({
    getShift: guidedShift,
    isBirthday: now => Preferences.isBirthday(settings, now),
    recordPunch(date, field, now) {
      if (field !== 'morningIn' || !requestFirstPunch(date, now)) recordGuidedPunch(date, field, now);
    },
    save: saveGuidedShift, edit: openDailyLog,
    formatDate, displayTime: displayClock, formatDuration
  });
  connectMobileHaptics();
  historyRange.value = settings.historyRange;
  stats.setRange(settings.historyRange);
  PunchlyStorage.pruneDrafts(isDraftCopy);
  workDate.min = Shift.minDate;
  workDate.max = todayKey;
  workDate.value = todayKey;
  restoreToday();
  scheduleTrackingRefresh();
  function refreshAfterResume() {
    if (!document.hidden) refreshTracking(new Date(), true);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) syncMobileTimer();
    else refreshAfterResume();
  });
  document.addEventListener('resume', refreshAfterResume);
  window.addEventListener('pageshow', refreshAfterResume);
  window.addEventListener('focus', refreshAfterResume);
  window.addEventListener('storage', event => {
    if (event.key === PunchlyStorage.resetKey && event.newValue) {
      reopenAfterReset();
      return;
    }
    if (event.key === PunchlyStorage.keys.SETTINGS) {
      const wasWorkingSunday = settings.workdays.includes(0);
      Object.assign(settings, PunchlyStorage.getSettings({ leaveYear: todayKey.slice(0, 4) }));
      preferences.refresh();
      if (wasWorkingSunday !== settings.workdays.includes(0)) refreshScheduledDay();
      updateHistory();
      updateStatistics();
      syncMobileTimer();
    }
    if (!event.key || Object.values(PunchlyStorage.keys).includes(event.key)) refreshStorageStatus();
    if (!event.key || [PunchlyStorage.keys.DRAFTS, PunchlyStorage.keys.HISTORY, PunchlyStorage.keys.TODAY].includes(event.key)) {
      reloadChangedDay();
      refreshDayLogs();
      refreshGuided();
      updateStatistics();
      syncMobileTimer();
    }
  });
  updateHistory();
  connectInstall();
  const setup = Setup.connect(settings, (chosen, saved, respond) => {
    Object.assign(settings, chosen);
    preferences.refresh();
    applyPreferences('tracking');
    if (!saved) toast('Setup choices are available for this session. Browser storage is unavailable.');
    respond(saved ? 'setup.complete' : 'setup.error');
  }, preferences.previewTheme);

  // Show another tab's changes unless this form holds something that is not saved yet.
  function reloadChangedDay() {
    if (pendingFirstPunch || workDate.value !== loadedDay.date || formState() !== loadedForm) return;
    const { record, draft } = PunchlyStorage.punchState(loadedDay.date, true);
    if (JSON.stringify([record, draft]) === JSON.stringify([loadedDay.record, loadedDay.draft])) return;
    restoreToday();
    renderDay();
  }

  function reopenAfterReset() {
    UiSounds.silence();
    const home = new URL(location.href);
    home.hash = 'punch-view';
    history.replaceState(null, '', home.href);
    location.reload();
  }

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const fromMenu = handheld.matches && extraTabs.contains(tab);
      activateTab(tab);
      if (fromMenu) moreTabs.focus();
    });
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const choices = visibleTabs();
      const index = choices.indexOf(tab);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? choices.length - 1 :
        (index + (event.key === 'ArrowRight' ? 1 : choices.length - 1)) % choices.length;
      choices[next].focus();
      activateTab(choices[next], true, true);
    });
  });
  function visibleTabs() {
    return tabs.filter(tab => !handheld.matches || moreTabs.getAttribute('aria-expanded') === 'true' || !extraTabs.contains(tab));
  }
  function updateTabFocus() {
    const selected = tabs.find(tab => tab.getAttribute('aria-selected') === 'true');
    const choices = visibleTabs();
    const tabStop = choices.includes(selected) ? selected : choices[0];
    tabs.forEach(tab => { tab.tabIndex = tab === tabStop ? 0 : -1; });
    const extraActive = selected && extraTabs.contains(selected);
    moreTabs.classList.toggle('active', Boolean(extraActive));
    moreTabs.setAttribute('aria-label', extraActive ? `More tabs, ${selected.textContent.trim()} selected` : 'More tabs');
  }
  function setTabMenu(open) {
    tabDock.classList.toggle('open-tabs', open);
    moreTabs.setAttribute('aria-expanded', String(open));
    updateTabFocus();
  }
  moreTabs.addEventListener('click', () => {
    const open = moreTabs.getAttribute('aria-expanded') !== 'true';
    setTabMenu(open);
    UiSounds.play(open ? 'navigation.more.open' : 'navigation.more.close');
    if (open) (extraTabs.querySelector('[aria-selected="true"]') || extraTabs.querySelector('button')).focus();
  });
  document.addEventListener('click', event => {
    if (event.target instanceof Node && !tabDock.contains(event.target) && moreTabs.getAttribute('aria-expanded') === 'true') setTabMenu(false);
  });
  tabDock.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || moreTabs.getAttribute('aria-expanded') !== 'true') return;
    setTabMenu(false);
    moreTabs.focus();
    UiSounds.play('navigation.more.close');
  });
  function activateTab(tab, updateLocation = true, keepMenu = false, withSound = updateLocation) {
    const changed = tab.getAttribute('aria-selected') !== 'true';
    if (changed) UiSounds.leaveView();
    tabs.forEach(item => { const active = item === tab; item.classList.toggle('active', active); item.setAttribute('aria-selected', String(active)); });
    if (keepMenu) updateTabFocus(); else setTabMenu(false);
    document.querySelectorAll('.tab-pane').forEach(pane => { const active = pane.id === tab.dataset.target; pane.classList.toggle('active', active); pane.hidden = !active; });
    if (updateLocation) history.replaceState(null, '', `#${tab.dataset.target}`);
    if (changed) window.scrollTo(0, 0);
    if (tab.dataset.target === 'punch-view') refreshGuided();
    if (tab.dataset.target === 'history-view') updateHistory();
    if (tab.dataset.target === 'weekly-view') refreshDayLogs();
    if (tab.dataset.target === 'calendar-view') attendance.refresh();
    if (tab.dataset.target === 'stats-view') updateStatistics();
    if (tab.dataset.target === 'export-view') updateExport();
    if (tab.dataset.target === 'settings-view') window.dispatchEvent(new Event('punchly:settings-opened'));
    if (changed && withSound) UiSounds.play('navigation.tab');
  }

  function openLinkedTab() {
    if (location.hash === '#mini-timer') { openPunchFromNotification(); return; }
    const tab = tabs.find(item => `#${item.dataset.target}` === location.hash);
    activateTab(tab || tabs[0], false);
  }
  function openPunchFromNotification() {
    activateTab(document.getElementById('tab-punch'), true, false, false);
    syncMobileTimer();
  }
  async function enableAndroidTimer() {
    if (!mobileTimerNotifications.supported) {
      toast(location.protocol === 'file:' ? 'Open the hosted Punchly app on Android to use notification timers.' :
        'This Android browser does not support the notification timer.', 'androidTimer.blocked');
      return;
    }
    androidTimerButton.disabled = true;
    try {
      const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
      if (permission !== 'granted') {
        toast('Allow Punchly notifications in your browser to use the timer.', 'androidTimer.blocked');
        return;
      }
      if (!settings.mobileTimerEnabled) {
        if (!PunchlyStorage.saveSettings({ ...PunchlyStorage.getSettings(), mobileTimerEnabled: true })) {
          toast(PunchlyStorage.lastError() || 'Could not save the timer setting.', 'androidTimer.error');
          return;
        }
        settings.mobileTimerEnabled = true;
        document.getElementById('mobileTimerEnabled').checked = true;
      }
      const snapshot = timerSnapshot(new Date(), true);
      if (!snapshot.active) {
        toast('Notification timer enabled. It will appear after you punch in.');
        return;
      }
      const visible = await mobileTimerNotifications.update(snapshot, true);
      toast(visible ? 'Timer posted to Android notifications.' : 'Could not post the timer. Check Android and browser notification settings.',
        visible ? 'androidTimer.posted' : 'androidTimer.blocked');
    } catch {
      toast('Could not enable the Android notification timer.', 'androidTimer.error');
    } finally {
      androidTimerButton.disabled = false;
    }
  }
  window.addEventListener('hashchange', openLinkedTab);
  openLinkedTab();
  document.querySelector('.brand').addEventListener('click', event => {
    event.preventDefault();
    activateTab(tabs[0]);
  });
  document.getElementById('openSettings').addEventListener('click', () => {
    activateTab(document.getElementById('tab-settings'));
    const heading = document.getElementById('profileHeading');
    const profile = heading.closest('details');
    settingsSections.select(profile);
    (handheld.matches ? profile.querySelector('summary') : heading).focus();
  });

  function connectMobileHaptics() {
    const touch = window.matchMedia('(any-pointer: coarse)');
    document.addEventListener('click', event => {
      if (!settings.mobileHaptics || !handheld.matches || typeof navigator.vibrate !== 'function' ||
          (event.pointerType !== 'touch' && !touch.matches)) return;
      if (event.target instanceof Element && event.target.closest('.tab-btn, .btn-now, .btn-primary, .calendar-day')) navigator.vibrate(12);
    });
  }

  function applyPreferences(section, changedHistoryDefault = true) {
    if (section === 'miniTimerOnTop') {
      miniTimer.applyOnTop();
      return;
    }
    if (section === 'late-entry') {
      updateHistory();
      return;
    }
    if (section === 'tracking') {
      if (!hasShiftTarget && !dayInputs.some(input => input.value)) shiftTarget.value = settings.targetShift;
      if (changedHistoryDefault) historyRange.value = settings.historyRange;
      refreshScheduledDay();
      refreshDayLogs();
    }
    if (section === 'tracking' || section === 'reminders') {
      runReminders(new Date(), false, false);
      syncMobileTimer();
    }
    if (section === 'appearance' || section === 'tracking') updateHistory();
    if (section === 'appearance' || section === 'tracking') updateStatistics();
    if (section === 'leave') updateStatistics();
    refreshGuided();
    miniTimer.refresh();
  }
  function refreshScheduledDay() {
    if (!Shift.hasPunches(readPunches())) restoreToday();
    renderDay();
    refreshGuided();
    if (!document.getElementById('calendar-view').hidden) attendance.refresh();
  }
  // The current time belongs to today, or to a shift from yesterday that is still open.
  function acceptsCurrentTime(date, now) {
    if (date === localDateKey(now)) return true;
    const punches = readPunches();
    const start = Shift.parseTime(punches.morningIn);
    const elapsed = nowMinutesForDay(now, date);
    return date === yesterdayKey(now) && start !== null && !punches.eveningOut &&
      !Shift.isDayOff(shiftMode.value) && elapsed !== null && elapsed - start < 1440;
  }
  function punchNow(field) {
    if (guidedPunch.isGuarded()) return;
    const now = new Date();
    if (!acceptsCurrentTime(selectedDay(), now)) {
      toast('Now records the current time. Type the time for a past date.', 'blocked');
      return;
    }
    if (field === 'morningIn' && requestFirstPunch(selectedDay(), now)) return;
    if (Shift.isHoliday(shiftMode.value, readPunches()) || (shiftMode.value === 'half' && (field === 'lunchOut' || field === 'lunchReturn'))) {
      toast('This punch is unavailable for the selected day type.', 'blocked');
      return;
    }
    const input = /** @type {HTMLInputElement} */ (document.getElementById(field));
    const previous = input.value;
    const date = selectedDay();
    const before = PunchlyStorage.punchState(date, true);
    input.value = formatClock(now.getHours() * 60 + now.getMinutes());
    manualPunchSounds.delete(input);
    if (!updateDayDraft(now)) { restoreToday(); renderDay(now); UiSounds.play('punch.error'); return; }
    if (previous === input.value) return;
    if (measureDay(now).error) UiSounds.play('punch.error');
    else UiSounds.punch(field, Shift.dayPeriod(now));
    guidedPunch.guard();
    offerPunchUndo(date, field, input.value, before, input);
  }
  document.querySelectorAll('.btn-now').forEach((button, index) => {
    button.setAttribute('aria-keyshortcuts', `Alt+${index + 1}`);
    button.addEventListener('click', () => punchNow(button.dataset.target));
  });
  document.addEventListener('keydown', event => {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat ||
        document.querySelector('dialog[open]') || (event.target instanceof Element && event.target.closest('input, textarea, select'))) return;
    const digit = event.key.match(/^[1-4]$/)?.[0] || /^Digit([1-4])$/.exec(event.code)?.[1];
    // Alt with the number pad types special characters on Windows.
    if (!digit || event.code.startsWith('Numpad')) return;
    event.preventDefault();
    if (!acceptsCurrentTime(selectedDay(), new Date())) {
      workDate.value = todayKey;
      restoreToday();
    }
    activateTab(document.getElementById('tab-today'), true, false, false);
    const field = dayFields[Number(digit) - 1];
    punchNow(field);
  });
  compactDetails.addEventListener('click', () => {
    const expanded = todayView.classList.toggle('show-shift-details');
    compactDetails.setAttribute('aria-expanded', String(expanded));
    compactDetailsLabel.textContent = expanded ? 'Hide shift details' : 'Show shift details';
  });
  dayInputs.forEach((input, index) => {
    input.addEventListener('input', () => {
      const now = new Date();
      if (input.id === 'morningIn' && readPunchShift(selectedDay(), now).firstPunch) {
        manualPunchSounds.delete(input);
        return;
      }
      const saved = updateDayDraft(now);
      if (Shift.parseTime(input.value) !== null) {
        manualPunchSounds.set(input, { value: input.value, valid: saved && !measureDay(now).error });
      }
      else manualPunchSounds.delete(input);
    });
    input.addEventListener('change', () => {
      if (input.id === 'morningIn' && Shift.parseTime(input.value) !== null &&
          requestFirstPunch(selectedDay(), new Date(), input.value)) return;
      const pending = manualPunchSounds.get(input);
      if (pending?.value === input.value) {
        if (pending.valid) UiSounds.punch(dayFields[index], Shift.dayPeriod(new Date()));
        else UiSounds.play('punch.error');
      }
      manualPunchSounds.delete(input);
    });
  });
  firstPunchMode.addEventListener('change', updateFirstPunchAction);
  document.getElementById('firstPunchForm').addEventListener('submit', event => {
    event.preventDefault();
    if (!pendingFirstPunch) return;
    const { date, enteredTime } = pendingFirstPunch;
    const mode = firstPunchMode.value;
    pendingFirstPunch = null;
    dayTypeDialog.close();
    const now = new Date();
    if (!readPunchShift(date, now).firstPunch) {
      refreshTracking();
      toast('The shift has changed. Review today’s punches and try again.', 'blocked');
      return;
    }
    if (Shift.isHoliday(mode, {})) {
      selectPunchDate(date);
      shiftMode.value = mode;
      if (mode === 'leave') dayLeaveDays.value = firstPunchLeaveDays.value;
      saveDay(now);
    } else recordGuidedPunch(date, 'morningIn', now, mode, enteredTime, firstPunchHalfLeave.value);
  });
  workDate.addEventListener('change', () => {
    const today = localDateKey(new Date());
    // Setting the limit resets a partly typed date, so change it only when the day does.
    if (workDate.max !== today) workDate.max = today;
    // Browsers report 0002, 0020 and 0202 while someone types 2026. Leaving the field checks the final value.
    if (workDate.value && workDate.value < Shift.minDate) return;
    if (workDate.value > today) {
      workDate.value = today;
      toast('Choose today or an earlier shift start date.', 'error');
    }
    restoreToday();
    renderDay();
  });
  workDate.addEventListener('blur', () => {
    if (!workDate.value || workDate.value >= Shift.minDate || workDate.value === loadedDay.date) return;
    workDate.value = loadedDay.date;
    renderDay();
    toast('Choose a date from 1 January 2000 onward.', 'error');
  });
  shiftMode.addEventListener('change', () => updateDayDraft());
  dayLeaveType.addEventListener('change', () => updateDayDraft());
  dayLeaveDays.addEventListener('change', () => updateDayDraft());
  dayHalfLeave.addEventListener('change', () => updateDayDraft());
  dayNotes.addEventListener('input', () => { saveDayDraft(readPunches(), new Date(), true); });
  shiftTarget.addEventListener('input', () => {
    hasShiftTarget = shiftTarget.value !== settings.targetShift;
    updateDayDraft();
  });
  document.getElementById('saveDayBtn').addEventListener('click', () => saveDay());
  document.getElementById('workHolidayBtn').addEventListener('click', () => {
    const now = new Date();
    if (requestFirstPunch(selectedDay(), now)) return;
    // For a past date, open the editor without stamping the current time.
    shiftMode.value = 'full';
    if (saveDayDraft(readPunches(), now, false, true)) {
      renderDay(now);
      document.getElementById('morningIn').focus();
    } else {
      restoreToday();
      renderDay(now);
    }
  });
  document.getElementById('clearDayBtn').addEventListener('click', () => {
    const hadPunches = dayInputs.some(input => input.value);
    manualPunchSounds.clear();
    dayInputs.forEach(input => { input.value = ''; });
    if (Shift.calendarHoliday(selectedDay(), settings.workdays)) shiftMode.value = logInput(selectedDay()).mode;
    if (updateDayDraft()) toast('Punches cleared.', hadPunches ? 'shift.clear' : null);
    else UiSounds.play('error');
  });
  exportRange.addEventListener('change', updateExport);
  exportCustomRange.addEventListener('input', () => exportTo.setCustomValidity(''));
  exportCustomRange.addEventListener('submit', event => {
    event.preventDefault();
    const period = Statistics.customPeriod(exportFrom.value, exportTo.value, localDateKey(new Date()));
    if (!period) {
      exportTo.setCustomValidity('Choose an end date on or after the start date and no later than today.');
      exportTo.reportValidity();
      return;
    }
    customExportPeriod = period;
    updateExport();
  });
  window.getExportRecords = exportRecords;
  window.getPdfExportRecords = () => exportRecords(undefined, true);
  window.getExportChartKind = stats.chartKind;
  window.getExportChartData = (records, range = reportRange()) => {
    const now = new Date();
    const today = localDateKey(now);
    const daily = records.filter(record => record.kind === 'daily');
    const first = daily.reduce((oldest, record) => record.date < oldest ? record.date : oldest, today);
    const period = range === 'custom' ? customExportPeriod : Statistics.period(range, today, first);
    const days = daily.map(record => logEntry(record.date, record, null, now))
      .map(entry => ({ ...entry, state: Statistics.classify(entry, settings.workdays) }));
    return range === 'custom' ? Statistics.buckets(period, days) : statisticsChart(period, days, now);
  };

  function reportRange() {
    return exportRange.value === 'history' ? historyRange.value : exportRange.value;
  }
  const reportFormats = {
    exportExcel: window.exportVisibleExcel, exportCSV: window.exportVisibleCSV,
    exportChartPNG: window.exportChartPNG, exportPDF: window.exportVisiblePDF
  };
  let reportSelection;
  function openReportDialog(fromHistory) {
    const records = fromHistory ? filteredHistory(new Date()) : exportRecords();
    const canExportPdf = records.length > 0 || (!fromHistory && exportRecords(undefined, true).length > 0);
    if (!canExportPdf) {
      toast('There are no records in this date range to export.', 'export.empty');
      return;
    }
    const usesHistory = fromHistory || exportRange.value === 'history';
    const range = fromHistory ? historyRange.value : reportRange();
    const rangeControl = usesHistory ? historyRange : exportRange;
    const scope = [range === 'custom' && customExportPeriod ? `${customExportPeriod.start} to ${customExportPeriod.end}`
      : rangeControl.selectedOptions[0]?.textContent];
    if (usesHistory) {
      const type = document.getElementById('historyFilter');
      if (type.value !== 'all') scope.push(type.selectedOptions[0]?.textContent);
      const query = document.getElementById('historySearch').value.trim();
      if (query) scope.push(`Search: ${query.length > 120 ? query.slice(0, 120) + '…' : query}`);
    }
    reportSelection = { records, pdfRecords: fromHistory ? records : undefined, range, scope: scope.filter(Boolean).join(' · ') };
    for (const id of Object.keys(reportFormats)) {
      /** @type {HTMLButtonElement} */ (document.getElementById(id)).disabled = id === 'exportPDF' ? !canExportPdf : !records.length;
    }
    ExportDelivery.openReports();
  }
  document.getElementById('exportStart').addEventListener('click', () => openReportDialog(false));
  document.getElementById('exportFilteredHistory').addEventListener('click', () => openReportDialog(true));
  for (const [id, make] of Object.entries(reportFormats)) {
    document.getElementById(id).addEventListener('click', () => {
      const selection = reportSelection;
      ExportDelivery.prepareReport((deliver, signal, progress) => make(deliver, signal, progress, selection))
        .catch(() => toast('The file could not be prepared.', 'error'));
    });
  }
  document.getElementById('backupExport').addEventListener('click', () => window.downloadBackup().catch(() => {}));
  document.getElementById('settingsExport').addEventListener('click', () => window.downloadPunchlySettings?.());
  document.getElementById('backupImportBtn').addEventListener('click', () => document.getElementById('backupImport').click());
  document.getElementById('backupImport').addEventListener('change', () => window.importBackupFile?.(document.getElementById('backupImport')));
  function refreshStorageStatus() {
    const state = PunchlyStorage.diagnostics();
    const show = state.issues.length > 0 || state.recovery;
    document.getElementById('storageAlert').hidden = !show;
    document.getElementById('storageDiagnostics').hidden = !show;
    document.getElementById('restoreRecovery').hidden = !state.recovery;
    document.getElementById('storageDiagnosticMessage').textContent = [
      ...state.issues.map(issue => `${issue.key}: ${issue.message}`),
      state.recovery ? 'A pre-import recovery copy is available. Download it before restoring if you need another copy.' : '',
      state.issues.length ? 'The original stored data has been preserved. Download recovery data before making changes.' : ''
    ].filter(Boolean).join(' ');
    const timestamp = PunchlyStorage.lastBackup();
    document.getElementById('lastBackupStatus').textContent = timestamp && Number.isFinite(Date.parse(timestamp))
      ? `Last backup export recorded: ${new Date(timestamp).toLocaleString()}. Check your backup location for the file.`
      : 'No backup export recorded on this device.';
  }
  document.getElementById('downloadRecovery').addEventListener('click', () => window.downloadRecoveryData());
  document.getElementById('restoreRecovery').addEventListener('click', () => {
    if (!confirm('Restore the saved pre-import data? Current records and settings will be replaced.')) return;
    try {
      PunchlyStorage.recoverPrevious();
      window.dispatchEvent(new Event('punchly:backup-imported'));
      toast('Recovery copy restored.');
    } catch (error) { toast(error.message, 'error'); }
    refreshStorageStatus();
  });
  window.addEventListener('punchly:backup-exported', refreshStorageStatus);
  window.addEventListener('punchly:storage-diagnostics', refreshStorageStatus);
  window.addEventListener('punchly:storage-error', event => toast(event.detail, 'error'));
  refreshStorageStatus();
  window.addEventListener('punchly:profile-updated', () => {
    Object.assign(settings, PunchlyStorage.getSettings());
    preferences.refresh();
  });
  window.addEventListener('punchly:backup-imported', () => {
    Object.assign(settings, PunchlyStorage.getSettings({ leaveYear: todayKey.slice(0, 4) }));
    preferences.refresh();
    historyRange.value = settings.historyRange;
    stats.setRange(settings.historyRange);
    restoreToday(); renderDay(); updateHistory(); refreshDayLogs(); miniTimer.refresh(); refreshGuided(); updateStatistics();
    reminders.checkBackup(new Date());
  });
  window.addEventListener('punchly:settings-imported', () => {
    Object.assign(settings, PunchlyStorage.getSettings({ leaveYear: todayKey.slice(0, 4) }));
    preferences.refresh();
    applyPreferences('tracking');
    stats.setRange(settings.historyRange);
    updateStatistics();
  });
  function connectInstall() {
    const buttons = [document.getElementById('installApp'), document.getElementById('setupInstall')];
    const notes = ['installNote', 'setupInstallNote'].map(id => document.getElementById(id));
    const needsHostedApp = location.protocol === 'file:' || !window.isSecureContext;
    const hostedApp = 'https://arvind595.github.io/Punchly/';
    let installPrompt;
    let prompting = false;
    let showInstallHint = false;
    let installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    function refreshInstall() {
      buttons.forEach(button => {
        button.disabled = installed || prompting;
        if (needsHostedApp) button.setAttribute('aria-label', 'Install Punchly (opens the web app in a new tab)');
      });
      let message = '';
      if (installed) message = 'Punchly is installed.';
      else if (showInstallHint && !installPrompt) message = 'In your browser menu, choose Install app or Add to Home Screen.';
      notes.forEach(note => {
        note.hidden = !message;
        note.textContent = message;
      });
    }
    window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault();
      installPrompt = event;
      refreshInstall();
    });
    buttons.forEach(button => button.addEventListener('click', async () => {
      if (installed || prompting) return;
      if (needsHostedApp) {
        window.open(hostedApp, '_blank', 'noopener');
        return;
      }
      if (!installPrompt) {
        showInstallHint = true;
        refreshInstall();
        return;
      }
      const prompt = installPrompt;
      installPrompt = null;
      prompting = true;
      showInstallHint = false;
      refreshInstall();
      try { await prompt.prompt(); }
      catch (error) { showInstallHint = true; }
      finally {
        prompting = false;
        refreshInstall();
      }
    }));
    window.addEventListener('appinstalled', () => {
      installed = true;
      refreshInstall();
    });
    refreshInstall();
  }

  function scheduleTrackingRefresh() {
    refreshTracking();
    setTimeout(scheduleTrackingRefresh, 60000 - (Date.now() % 60000));
  }

  function refreshTracking(now = new Date(), resumed = false) {
    if (!document.hidden) holidayFeed.refresh();
    reminders.checkBackup(now);
    const nextDay = localDateKey(now);
    if (nextDay !== todayKey) {
      const previousYear = todayKey.slice(0, 4);
      const year = nextDay.slice(0, 4);
      if (year !== previousYear) {
        settings.leaveQuotas = PunchlyStorage.getSettings({ leaveYear: year }).leaveQuotas;
        preferences.advanceQuotaYear(previousYear, year);
      }
      const wasToday = workDate.value === todayKey;
      const [, , , end] = dayInputs;
      const active = !Shift.isDayOff(shiftMode.value) && dayInputs[0].value && !end.value;
      todayKey = nextDay;
      workDate.max = todayKey;
      if (wasToday && !active) {
        workDate.value = todayKey;
        restoreToday();
      } else {
        renderDayHeading();
      }
      updateHistory();
      if (!document.getElementById('calendar-view').hidden) attendance.refresh();
      updateStatistics();
    }

    const minute = Math.floor(now.getTime() / 60000);
    if (resumed || minute !== lastRenderedMinute) {
      lastRenderedMinute = minute;
      Preferences.applyBirthday(settings, now);
      renderDay(now);
      refreshDayLogs(now);
      runReminders(now);
      syncMobileTimer(now);
      miniTimer.refresh(now);
      refreshGuided(now);
    }
  }

  function refreshGuided(now) {
    if (!document.getElementById('punch-view').hidden) guidedPunch.refresh(now);
  }

  function readPunchShift(date, now) {
    const record = PunchlyStorage.getDaily(date);
    const draft = PunchlyStorage.getDraft(date) || (!record && legacyDraftOn(date, PunchlyStorage.getToday()));
    const input = logInput(date, record, draft);
    const elapsed = nowMinutesForDay(now, date);
    const result = Shift.measure({ ...input, now: elapsed });
    const saved = Boolean(record && (!draft || matchingDraft(record, draft)));
    const firstPunch = date === localDateKey(now) && !Shift.hasPunches(input.punches) &&
      (!saved || !Shift.isHoliday(input.mode, input.punches) || (input.holiday && input.mode !== 'leave') || input.leaveDays === 0.5);
    return { ...input, date, result, saved, elapsed, firstPunch, audit: draft?.audit ?? record?.audit };
  }

  function guidedShift(now) {
    const current = readPunchShift(localDateKey(now), now);
    if (Shift.hasPunches(current.punches)) return current;
    const previous = readPunchShift(yesterdayKey(now), now);
    if (Shift.continuesOvernight(previous, previous.elapsed)) return { ...previous, overnight: true };
    return current;
  }

  function selectPunchDate(date) {
    workDate.max = localDateKey(new Date());
    workDate.value = date;
    restoreToday();
  }

  function updateFirstPunchAction() {
    firstPunchSubmit.textContent = Shift.isHoliday(firstPunchMode.value, {}) ? 'Save day' : 'Punch in';
    document.getElementById('firstPunchLeaveField').hidden = firstPunchMode.value !== 'leave';
    document.getElementById('firstPunchHalfLeaveField').hidden = firstPunchMode.value !== 'half' ||
      Boolean(Shift.calendarHoliday(localDateKey(new Date()), settings.workdays));
  }

  function requestFirstPunch(date, now, enteredTime) {
    if (firstPunchPane.hasAttribute('open')) return true;
    if (date !== localDateKey(now)) return false;
    const shift = readPunchShift(date, now);
    if (!shift.firstPunch) return false;
    const workingHoliday = shift.holiday && shift.mode !== 'leave';
    const halfLeave = shift.leaveDays === 0.5;
    firstPunchMode.value = workingHoliday || Shift.isSaturday(shift.mode) ? 'full' : halfLeave ? 'half' : shift.mode;
    firstPunchLeaveDays.value = halfLeave ? '0.5' : '1';
    firstPunchHalfLeave.value = halfLeave ? shift.leaveType : 'none';
    setText(document.getElementById('firstPunchHeading'), workingHoliday ? 'Working this holiday?' : 'What type of day is today?');
    setText(document.getElementById('firstPunchDate'), [formatDate(date), shift.holiday].filter(Boolean).join(' · '));
    if (enteredTime) restoreToday();
    pendingFirstPunch = { date, enteredTime };
    updateFirstPunchAction();
    dayTypeDialog.open();
    firstPunchMode.focus();
    return true;
  }

  function recordGuidedPunch(date, field, now, mode, enteredTime, halfLeave = 'none') {
    const before = PunchlyStorage.punchState(date);
    selectPunchDate(date);
    if (mode) {
      shiftMode.value = mode;
      dayHalfLeave.value = halfLeave;
    }
    const input = /** @type {HTMLInputElement} */ (document.getElementById(field));
    if (input.value || Shift.isDayOff(shiftMode.value)) return;
    const elapsed = nowMinutesForDay(now, date);
    let last = null;
    for (const punch of Object.values(Shift.punchesForMode(readPunches(), shiftMode.value))) {
      const value = Shift.parseTime(punch);
      if (value === null) continue;
      const absolute = Math.floor((last ?? 0) / 1440) * 1440 + value;
      last = last !== null && absolute < last ? absolute + 1440 : absolute;
    }
    if (elapsed === null || (last !== null && elapsed < last)) {
      toast('The current time is earlier than your previous punch. Check the times in Today.', 'punch.error');
      return;
    }
    input.value = enteredTime || formatClock(now.getHours() * 60 + now.getMinutes());
    const result = measureDay(now);
    if (result.error) {
      input.value = '';
      renderDay(now);
      toast(result.error, 'punch.error');
      return;
    }
    if (!updateDayDraft(now)) {
      restoreToday();
      renderDay(now);
      UiSounds.play('punch.error');
      return;
    }
    guidedPunch.guard();
    const saved = field !== 'eveningOut' || saveDay(now, true);
    if (field !== 'eveningOut') UiSounds.punch(field, Shift.dayPeriod(now));
    offerPunchUndo(date, field, input.value, before, document.getElementById('guidedNext'),
      saved ? '' : 'Checkout kept as a draft. History could not be saved.');
  }

  function saveGuidedShift(date) {
    selectPunchDate(date);
    saveDay();
  }

  function selectedDay() {
    return workDate.value || todayKey;
  }

  function offsetDate(date, days) {
    const result = new Date(`${date}T12:00:00`);
    result.setDate(result.getDate() + days);
    return localDateKey(result);
  }

  function lunchPolicy(record) {
    // Completed records retain the rule and limit used when they were saved.
    return record?.out ? {
      lunchLimit: record.lunchLimitMinutes ?? settings.lunchLimit,
      minimumLunch: record.minimumLunch === true
    } : { lunchLimit: settings.lunchLimit, minimumLunch: settings.minimumLunch };
  }

  function logInput(date, record, draft) {
    const source = draft || record?.punches || { morningIn: record?.in, eveningOut: record?.out === '--:--' ? '' : record?.out };
    const holiday = Shift.calendarHoliday(date, settings.workdays);
    const savedMode = draft?.mode ?? record?.mode;
    const scheduled = Shift.nationalHoliday(date) ? 'holiday' : Shift.saturdayMode(date) || 'holiday';
    const workingHoliday = draft?.workHoliday === true && (savedMode === 'full' || savedMode === 'half');
    const mode = Shift.normalizeMode(holiday && savedMode !== 'leave' && !workingHoliday && !Shift.hasPunches(source) ? scheduled : savedMode);
    const punches = Shift.punchesForMode(source, mode);
    // A draft states its own leave, so a removed half-day leave must not come back from the saved record.
    const halfLeave = mode === 'half' && Shift.leaveDays(draft?.mode ? draft : record) === 0.5;
    const savedTarget = record?.baseTargetMinutes ?? (record?.mode === 'half' ? record.targetMinutes * 2 : record?.targetMinutes);
    return {
      mode, punches, holiday, ...lunchPolicy(record),
      leaveType: mode === 'leave' || halfLeave ? draft?.leaveType ?? record?.leaveType ?? '' : '',
      leaveDays: halfLeave ? 0.5 : mode === 'leave' ? draft?.leaveDays ?? record?.leaveDays ?? 1 : undefined,
      baseTarget: toMinutes(draft?.targetShift) || savedTarget || toMinutes(settings.targetShift),
      notes: Shift.holidayNotes(draft?.notes ?? record?.notes, date).trim()
    };
  }

  function matchingDraft(record, draft) {
    if (!draft) return false;
    const saved = logInput(record.date, record);
    const current = logInput(record.date, record, draft);
    return saved.mode === current.mode && saved.notes === current.notes &&
      saved.leaveType === current.leaveType && saved.leaveDays === current.leaveDays &&
      JSON.stringify(record.audit ?? null) === JSON.stringify(draft.audit ?? record.audit ?? null) &&
      (Shift.isDayOff(saved.mode) || (saved.baseTarget === current.baseTarget &&
        dayFields.every(field => saved.punches[field] === current.punches[field])));
  }

  function isDraftCopy(date, draft) {
    const record = PunchlyStorage.getDaily(date);
    // Keep drafts that still hold punches the saved day type hides.
    return Boolean(record && matchingDraft(record, draft) &&
      dayFields.every(field => !draft[field] || draft[field] === record.punches?.[field]));
  }

  function legacyDraftOn(date, legacy) {
    if (legacy?.date === date || legacy?.date === new Date(`${date}T12:00:00`).toLocaleDateString()) {
      return legacy.punches || legacy;
    }
    return null;
  }

  function logEntry(date, record, draft, now) {
    const draftInput = draft && logInput(date, record, draft);
    const hasDraft = draftInput && (draft.audit || draft.workHoliday || draftInput.mode !== 'full' || draftInput.notes ||
      Object.values(draftInput.punches).some(Boolean));
    const isDraft = Boolean(hasDraft && (!record || !matchingDraft(record, draft)));
    if (!record && !isDraft) {
      const input = logInput(date);
      if (input.holiday) return { date, mode: input.mode, status: input.holiday, notes: Shift.nationalHoliday(date) || '', total: null };
      return { date, mode: null, status: 'No entry', total: null };
    }

    const entry = isDraft ? draftInput : logInput(date, record);
    const result = Shift.measure({ ...entry, now: nowMinutesForDay(now, date) });
    const dayOff = Shift.isHoliday(entry.mode, entry.punches);
    entry.notes = Shift.saturdayNotes(entry.notes, date, Shift.parseTime(entry.punches.morningIn) !== null);
    const status = isDraft
      ? (result.error ? 'Draft · Check punches' : dayOff ? `Draft · ${Shift.label(entry.mode)}` : 'Draft')
      : Shift.recordStatus(record, settings.workdays);
    const live = isDraft || !record?.out;
    const total = dayOff || (live && result.error) ? null : live ? result.total : record.totalMinutes;
    return { date, ...entry, status, total, target: result.target, analyticsTarget: isDraft ? result.target : record.targetMinutes,
      lunch: live ? result.lunch : record.lunchMinutes,
      lunchDeduction: live ? result.lunchDeduction : record.lunchDeductionMinutes,
      extra: live ? result.extra : record.extraMinutes, isDraft, complete: result.complete, endDayOffset: result.endDayOffset,
      hasRecord: Boolean(record), audit: isDraft ? draft.audit ?? record?.audit : record?.audit };
  }

  // The first day with a record or a draft that holds something. Days before it are not missed punches.
  function trackedSince(today) {
    const drafts = Object.entries(PunchlyStorage.getDrafts()).filter(([, draft]) => PunchlyStorage.hasDayData(draft));
    return [...PunchlyStorage.getHistory().filter(record => record.kind === 'daily').map(record => record.date), ...drafts.map(([date]) => date)]
      .reduce((first, date) => date >= Shift.minDate && date < first ? date : first, today);
  }

  function readDayEntries(days, now = new Date()) {
    const records = PunchlyStorage.getDailyEntries(days);
    const drafts = PunchlyStorage.getDrafts();
    const legacy = PunchlyStorage.getToday();
    const since = trackedSince(localDateKey(now));
    return days.map(date => {
      const record = records.get(date);
      const entry = logEntry(date, record, drafts[date] || (!record && legacyDraftOn(date, legacy)), now);
      return date < since ? { ...entry, untracked: true } : entry;
    });
  }

  function refreshDayLogs(now = new Date()) {
    if (document.getElementById('weekly-view').hidden) return;
    const today = localDateKey(now);
    const length = (now.getDay() + 6) % 7 + 1;
    const dates = Array.from({ length: 7 + length }, (_, index) => offsetDate(today, index - 6 - length));
    const entries = readDayEntries(dates, now);
    const key = JSON.stringify([entries, settings.clockFormat]);
    if (key === lastDayLogs) return;
    lastDayLogs = key;
    drawWeekLog('weekLog', entries.slice(7), today);
    drawWeekLog('lastWeekLog', entries.slice(0, 7), today);
  }

  function drawWeekLog(id, week, today) {
    drawDayLog(document.getElementById(id + 'Rows'), week, today);
    setText(document.getElementById(id + 'Range'), `${formatDate(week[0].date)} – ${formatDate(week.at(-1).date)}`);
    const total = week.reduce((minutes, entry) => minutes + (entry.total || 0), 0);
    setText(document.getElementById(id + 'Total'), formatDuration(total));
  }

  function describePunches(entry) {
    const punch = value => {
      const minutes = Shift.parseTime(value);
      return minutes === null ? '' : displayClock(minutes);
    };
    const start = punch(entry.punches?.morningIn);
    const end = punch(entry.punches?.eveningOut);
    const times = [];
    if (start) times.push(`In ${start}`);
    const lunch = [punch(entry.punches?.lunchOut), punch(entry.punches?.lunchReturn)].filter(Boolean);
    if (lunch.length) times.push(`Lunch ${lunch.join('–')}`);
    if (end) times.push(`Out ${end}${entry.endDayOffset ? ' (+1 day)' : ''}`);
    return times;
  }

  function openDailyLog(date) {
    if (date > localDateKey(new Date())) return;
    workDate.value = date;
    restoreToday();
    renderDay();
    activateTab(document.getElementById('tab-today'));
    document.getElementById('todayHeading').focus();
    window.scrollTo(0, 0);
  }

  function leaveRecord(date) {
    return PunchlyStorage.getDaily(date);
  }

  function reserveLeave(date, notes, leaveType, leaveDays) {
    const now = new Date();
    if (date <= localDateKey(now)) return false;
    if (Shift.calendarHoliday(date, settings.workdays)) {
      toast('There is no leave to reserve on a scheduled holiday.', 'blocked');
      return false;
    }
    const existing = leaveRecord(date);
    if (PunchlyStorage.getDraft(date) || (existing && existing.mode !== 'leave')) {
      toast('This date already has an entry.', 'blocked');
      return false;
    }
    const before = logInput(date, existing);
    const mode = 'leave';
    notes = Shift.holidayNotes(notes, date);
    const audit = Audit.track(existing?.audit, { mode: before.mode, notes: before.notes, ...Audit.leaveFields(before) },
      { mode, notes, ...Audit.leaveFields({ mode, leaveType, leaveDays }) }, now);
    const saved = PunchlyStorage.saveRecord({
      id: existing?.id || `daily-${date}`, kind: 'daily', date, mode, notes, leaveType, leaveDays, audit,
      punches: {}, in: '', out: '', totalMinutes: 0, targetMinutes: 0, extraMinutes: 0, targetMet: false
    });
    toast(saved ? 'Leave reservation saved.' : PunchlyStorage.lastError() || 'Could not save the leave reservation.', saved ? 'leave.reserve' : 'error');
    return saved;
  }

  function cancelLeave(date) {
    if (date <= localDateKey(new Date())) return false;
    const existing = leaveRecord(date);
    if (existing?.mode !== 'leave' || PunchlyStorage.getDraft(date)) return false;
    const removed = PunchlyStorage.deleteRecord(existing.id);
    toast(removed ? 'Leave reservation canceled.' : 'Could not cancel the leave reservation.', removed ? 'leave.cancel' : 'error');
    return removed;
  }

  function drawDayLog(list, entries, today) {
    const focusedDate = document.activeElement instanceof HTMLElement && list.contains(document.activeElement) ? document.activeElement.dataset.date : null;
    const fragment = document.createDocumentFragment();
    let toRefocus;
    for (const entry of entries) {
      const row = document.createElement('li');
      const details = document.createElement('div');
      const day = document.createElement('strong');
      day.textContent = entry.date === today ? 'Today' :
        new Date(`${entry.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' });
      const date = document.createElement('time');
      date.dateTime = entry.date;
      date.textContent = new Date(`${entry.date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const title = document.createElement('div');
      title.className = 'log-date';
      title.append(day, date);
      details.append(title);
      const line = document.createElement('p');
      line.className = 'help-text log-detail';
      const times = describePunches(entry);
      const status = entry.mode === 'half' ? `Half day · ${entry.status}` : entry.status;
      line.textContent = [times.join(' · '), status].filter(Boolean).join(' · ');
      details.append(line);
      if (entry.notes) {
        const notes = document.createElement('p');
        notes.className = 'help-text log-detail';
        notes.textContent = entry.notes;
        details.append(notes);
      }
      const actions = document.createElement('div');
      actions.className = 'log-actions';
      if (entry.total !== null) {
        const total = document.createElement('strong');
        total.textContent = formatDuration(entry.total);
        actions.append(total);
      }
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'btn-text';
      edit.dataset.date = entry.date;
      edit.textContent = entry.status === 'No entry' ? 'Log' : 'Edit';
      edit.setAttribute('aria-label', `${edit.textContent} shift for ${formatDate(entry.date)}`);
      edit.addEventListener('click', () => openDailyLog(entry.date));
      if (entry.date === focusedDate) toRefocus = edit;
      actions.append(edit);
      row.append(details, actions);
      fragment.append(row);
    }
    list.replaceChildren(fragment);
    toRefocus?.focus({ preventScroll: true });
  }

  function restoreToday() {
    manualPunchSounds.clear();
    const date = selectedDay();
    const { draft, record } = PunchlyStorage.punchState(date);
    loadedDay = { date, record, draft };
    hasShiftTarget = loadDayFields(draft || (!record && legacyDraftOn(date, PunchlyStorage.getToday())), record);
    renderDayHeading();
    loadedForm = formState();
  }

  function formState() {
    return JSON.stringify([...dayInputs, shiftMode, dayLeaveType, dayLeaveDays, dayHalfLeave, shiftTarget, dayNotes].map(input => input.value));
  }

  function leaveChoice() {
    if (shiftMode.value === 'leave') return { leaveType: dayLeaveType.value, leaveDays: Number(dayLeaveDays.value) };
    if (shiftMode.value !== 'half' || dayHalfLeave.value === 'none' || Shift.calendarHoliday(selectedDay(), settings.workdays)) return {};
    return { leaveType: dayHalfLeave.value, leaveDays: 0.5 };
  }

  function readPunches() {
    return Object.fromEntries(dayInputs.map(input => [input.id, input.value]));
  }

  function nowMinutesForDay(now, date) {
    const daysSinceShift = (Date.parse(localDateKey(now)) - Date.parse(date)) / 86400000;
    return daysSinceShift === 0 || daysSinceShift === 1
      ? daysSinceShift * 1440 + now.getHours() * 60 + now.getMinutes()
      : null;
  }

  function measureDay(now = new Date(), punches = readPunches()) {
    const record = PunchlyStorage.getDaily(selectedDay());
    return Shift.measure({
      mode: shiftMode.value, punches, baseTarget: toMinutes(shiftTarget.value),
      ...lunchPolicy(record), now: nowMinutesForDay(now, selectedDay())
    });
  }

  function yesterdayKey(now) {
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    return localDateKey(yesterday);
  }

  function dayForReminder(date, stored = false) {
    if (!stored && date === selectedDay()) {
      const record = PunchlyStorage.getDaily(date);
      return { date, mode: shiftMode.value, punches: readPunches(), baseTarget: toMinutes(shiftTarget.value), ...lunchPolicy(record) };
    }
    const record = PunchlyStorage.getDaily(date);
    const draft = PunchlyStorage.getDraft(date) || (!record && legacyDraftOn(date, PunchlyStorage.getToday()));
    return { date, ...logInput(date, record, draft) };
  }

  function timerSnapshot(now, stored = false) {
    const today = localDateKey(now);
    let shift = dayForReminder(today, stored);
    const measure = day => Shift.measure({ ...day, now: nowMinutesForDay(now, day.date) });
    let result = measure(shift);
    if (!shift.punches.morningIn) {
      const previous = dayForReminder(yesterdayKey(now), stored);
      if (Shift.continuesOvernight(previous, nowMinutesForDay(now, previous.date))) {
        shift = previous;
        result = measure(previous);
      }
    }
    const nextDay = result.targetOut !== null && result.targetOut >= 1440 ? ' +1d' : '';
    const elapsed = nowMinutesForDay(now, shift.date);
    const attendance = Statistics.classify(shift, settings.workdays);
    const timing = MiniTimer.timing(result, elapsed, now, ['day-off', 'holiday', 'leave', 'half-leave'].includes(attendance));
    return {
      active: result.started && !result.complete && !result.error && result.timeline?.now != null,
      shift: `${shift.date}:${shift.punches.morningIn}`,
      updatedAt: now.getTime(),
      targetReached: result.target > 0 && result.total >= result.target && !result.lunchOpen,
      morningIn: result.started ? displayClock(Shift.parseTime(shift.punches.morningIn)) : '',
      target: result.targetOut === null ? '—' : `${displayClock(result.targetOut)}${nextDay}`,
      ...timing,
      worked: formatDuration(result.total),
      note: result.error || (Shift.isDayOff(shift.mode) ? Shift.label(shift.mode) :
        shift.date !== today ? `Overnight shift · ${formatDate(shift.date)}` : '')
    };
  }

  function syncMobileTimer(now = new Date()) {
    if (mobileTimerNotifications.supported) {
      const active = settings.mobileTimerEnabled && Notification.permission === 'granted';
      return mobileTimerNotifications.update(active ? timerSnapshot(now, true) : null);
    }
  }

  function runReminders(now, justEdited = false, audible = !justEdited) {
    if (![settings.reminderIn, settings.reminderLunchOut, settings.reminderLunchReturn, settings.reminderOut, settings.reminderTarget].some(Boolean)) return;
    const date = localDateKey(now);
    const today = dayForReminder(date);
    let activeShift = today;
    if (!today.punches.morningIn) activeShift = dayForReminder(yesterdayKey(now));
    const elapsed = nowMinutesForDay(now, activeShift.date);
    const start = Shift.parseTime(activeShift.punches.morningIn);
    const completed = Boolean(activeShift.punches.eveningOut);
    const includeCompleted = justEdited && activeShift.date === selectedDay();
    if (Shift.isDayOff(activeShift.mode) || start === null || elapsed === null || elapsed < start ||
        elapsed - start >= 1440 || (completed && !includeCompleted) ||
        (activeShift.date !== date && !completed && !Shift.continuesOvernight(activeShift, elapsed))) {
      activeShift = null;
    } else {
      Object.assign(activeShift, { result: Shift.measure({ ...activeShift, now: elapsed }) });
    }
    const mobileTarget = mobileTimerNotifications.supported && navigator.serviceWorker.controller &&
      settings.mobileTimerEnabled && settings.mobileTimerTarget && Notification.permission === 'granted';
    reminders.check(now, date, today, activeShift, audible, mobileTarget);
  }

  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function saveDayDraft(punches = readPunches(), now = new Date(), editingNotes = false, workHoliday = false) {
    const date = workDate.value;
    if (!date || date > localDateKey(new Date())) return false;
    if (date < Shift.minDate) {
      toast('Choose a date from 1 January 2000 onward.');
      return false;
    }
    const draftTarget = (hasShiftTarget || Object.values(punches).some(Boolean)) && toMinutes(shiftTarget.value) > 0
      ? shiftTarget.value : '';
    const { record, draft } = PunchlyStorage.punchState(date, true);
    if (loadedDay?.date === date &&
        (JSON.stringify(record) !== JSON.stringify(loadedDay.record) || JSON.stringify(draft) !== JSON.stringify(loadedDay.draft))) {
      restoreToday();
      renderDay(now);
      toast('This shift changed in another tab. The latest punches are shown. Try your edit again.', 'error');
      return false;
    }
    const previous = draft || (!record && legacyDraftOn(date, PunchlyStorage.getToday()));
    const before = logInput(date, record, previous);
    /** @type {{targetShift:string, mode:string, notes:string, workHoliday?:boolean, leaveType?:string, leaveDays?:number, audit?:ReturnType<typeof Audit.track>}} */
    const next = {
      ...punches, targetShift: draftTarget, mode: shiftMode.value, notes: dayNotes.value
    };
    if ((workHoliday || previous?.workHoliday === true) && ['full', 'half'].includes(next.mode)) next.workHoliday = true;
    Object.assign(next, leaveChoice());
    const snapshot = input => ({ ...Object.fromEntries(dayFields.map(field => [field, input.punches[field]])),
      mode: input.mode, target: input.baseTarget, notes: input.notes, ...Audit.leaveFields(input) });
    next.audit = Audit.track(previous?.audit ?? record?.audit, snapshot(before),
      snapshot(logInput(date, record, next)), now, editingNotes);
    const ok = PunchlyStorage.saveDraft(date, next);
    if (!ok) toast(PunchlyStorage.lastError() || 'Could not save the draft to browser storage.');
    else {
      loadedDay = { date, record, draft: next };
      loadedForm = formState();
      refreshDayLogs(now);
      if (!document.getElementById('calendar-view').hidden) attendance.refresh();
    }
    miniTimer.refresh();
    refreshGuided();
    return ok;
  }

  function updateDayDraft(now = new Date()) {
    syncSaturdayNote();
    renderDay(now);
    const saved = saveDayDraft(readPunches(), now);
    runReminders(now, true);
    syncMobileTimer(now);
    return saved;
  }

  function saveDay(now = new Date(), punch = false) {
    workDate.max = localDateKey(now);
    if (!workDate.reportValidity()) { UiSounds.play('error'); return; }
    const mode = shiftMode.value;
    const punches = Shift.punchesForMode(readPunches(), mode);
    syncSaturdayNote();
    const result = measureDay(now, punches);
    if (result.error) return toast(result.error, 'error');
    if (!Shift.isHoliday(mode, punches)) {
      if (result.target <= 0) return toast('Set a work target greater than zero.', 'error');
      if (!result.started) return toast('Add a start punch before saving.', 'error');
    }

    const date = selectedDay();
    const policy = lunchPolicy(PunchlyStorage.getDaily(date));
    if (!saveDayDraft(readPunches(), now)) { UiSounds.play('error'); return; }
    const record = {
      id: `daily-${date}`, kind: 'daily', date, mode, punches,
      in: punches.morningIn || '', out: punches.eveningOut || '', notes: Shift.holidayNotes(dayNotes.value, date).trim(),
      baseTargetMinutes: toMinutes(shiftTarget.value), targetMinutes: result.target,
      totalMinutes: result.total, extraMinutes: result.extra, lunchMinutes: result.lunch, lunchDeductionMinutes: result.lunchDeduction,
      lunchLimitMinutes: policy.lunchLimit, minimumLunch: policy.minimumLunch,
      targetMet: result.complete && result.total >= result.target, audit: PunchlyStorage.getDraft(date)?.audit,
      ...leaveChoice()
    };
    if (!PunchlyStorage.saveRecord(record)) return toast(PunchlyStorage.lastError() || 'Could not save. Browser storage may be full or unavailable.', 'error');
    PunchlyStorage.pruneDrafts((day, draft) => day === date && isDraftCopy(day, draft));
    loadedDay = { date, ...PunchlyStorage.punchState(date) };
    renderDay(now);
    updateHistory();
    refreshDayLogs(now);
    refreshGuided(now);
    if (punch) UiSounds.punch('eveningOut', Shift.dayPeriod(now));
    else {
      if (Shift.isDayOff(mode)) toast(`${Shift.label(mode)} saved.`);
      else if (Shift.isSaturday(mode) && !Shift.hasPunches(punches)) toast(`${Shift.label(mode)} holiday saved.`);
      else toast('Shift saved.');
      UiSounds.play('shift.save');
    }
    return true;
  }

  function rangeStart(range, now) {
    const date = new Date(now);
    if (range === 'weekly') date.setDate(date.getDate() - (date.getDay() + 6) % 7);
    else if (range === 'monthly') date.setDate(1);
    else if (range === 'yearly') date.setMonth(0, 1);
    return localDateKey(date);
  }

  function inRange(all, range, now) {
    const today = localDateKey(now);
    const start = rangeStart(range, now);
    return all.filter(record => record.date <= today && (range === 'all' || record.date >= start));
  }

  function periodEntries(all, range, now) {
    const today = localDateKey(now);
    const start = periodStart(range, now);
    const dates = [];
    for (let date = start; date <= today; date = offsetDate(date, 1)) dates.push(date);
    return readDayEntries(dates, now);
  }

  function periodStart(range, now) {
    return range === 'all' ? trackedSince(rangeStart('yearly', now)) : rangeStart(range, now);
  }

  function entryRecord(entry, type, status) {
    return {
      id: `derived-${entry.date}`, kind: 'daily', date: entry.date, derived: true, hasDraft: entry.isDraft === true, mode: type,
      entryStatus: status, notes: entry.notes, leaveType: entry.leaveType, leaveDays: entry.leaveDays,
      totalMinutes: entry.total ?? 0, targetMinutes: entry.target ?? 0,
      lunchMinutes: entry.lunch, lunchDeductionMinutes: entry.lunchDeduction, lunchLimitMinutes: entry.lunchLimit,
      minimumLunch: entry.minimumLunch, extraMinutes: entry.extra, punches: entry.punches,
      in: entry.punches?.morningIn || '', out: entry.punches?.eveningOut || '', audit: entry.audit
    };
  }

  function historyRecords(all, now, range, filter, includeUnpunched = false) {
    const records = withDailyEntries(inRange(all, range, now), range, now);
    if (includeUnpunched && (filter === 'all' || filter === 'no-punch')) {
      const days = withUnpunchedWorkdays(records, range, now);
      if (filter === 'all') return days;
      return days.filter(record => record.kind === 'daily' && (record.mode === 'full' || record.mode === 'half') &&
        Shift.parseTime(record.in) === null && Shift.parseTime(record.out) === null && !Shift.hasPunches(record.punches));
    }
    if (filter === 'all') return records;
    if (filter === 'leave') return records.filter(record => record.kind === 'daily' && Shift.leaveDays(record));
    if (filter === 'late') return records.filter(record => Shift.isLateEntry(record, settings.lateEntryTime));
    if (filter === 'overtime') return records.filter(record => record.kind === 'daily' && record.extraMinutes > 0);
    if (filter === 'over-lunch') return records.filter(record => Shift.isOverLunch(record, settings.lunchLimit));

    const today = localDateKey(now);
    const byDate = new Map(records.filter(record => record.kind === 'daily').map(record => [record.date, record]));
    return periodEntries(all, range, now).flatMap(entry => {
      const state = Attendance.stateFor(entry.date, today, entry, settings.workdays);
      const punches = Shift.hasPunches(entry.punches);
      if (filter === 'no-punch' && state === 'no-punch') return [entryRecord(entry, entry.mode || 'full', 'No punch')];
      if (filter === 'holiday' && (state === 'holiday' || Shift.isSaturday(state) && !punches)) {
        const saved = !entry.isDraft && byDate.get(entry.date);
        return [saved || entryRecord(entry, state, Attendance.labels[state] + (Shift.isSaturday(state) ? ' holiday' : ''))];
      }
      if (filter === 'incomplete' && punches && !entry.complete) {
        return [!entry.isDraft && byDate.get(entry.date) || entryRecord(entry, entry.mode, 'Incomplete shift')];
      }
      return [];
    });
  }

  function showLeaveBalances(view, year) {
    const rows = LeaveBalances.summarize(year, PunchlyStorage.getHistory(), settings.leaveQuotas[year] ?? {},
      date => Shift.calendarHoliday(date, settings.workdays),
      { today: localDateKey(new Date()), expiryDays: settings.compOffExpiryDays });
    LeaveBalances.render(view, year, rows);
  }

  function exportRecords(visibleHistory, includeUnpunched = false) {
    const now = new Date();
    if (exportRange.value === 'history') return !includeUnpunched && Array.isArray(visibleHistory) ? visibleHistory : filteredHistory(now, includeUnpunched);
    const range = exportRange.value;
    const history = PunchlyStorage.getHistory();
    const selection = range === 'custom' ? customExportPeriod : null;
    const records = selection ? history.filter(record => record.date >= selection.start && record.date <= selection.end) : inRange(history, range, now);
    const daily = withDailyEntries(records, range, now, selection);
    return (includeUnpunched ? withUnpunchedWorkdays(daily, range, now, selection) : daily).sort((a, b) => b.date.localeCompare(a.date));
  }

  function withUnpunchedWorkdays(records, range, now, selection) {
    const end = selection?.end ?? localDateKey(now);
    const requested = selection?.start ?? periodStart(range, now);
    const since = trackedSince(localDateKey(now));
    const start = requested < since ? since : requested;
    const loggedDays = new Set(records.filter(record => record.kind === 'daily').map(record => record.date));
    const unpunched = [];
    for (let date = start; date <= end; date = offsetDate(date, 1)) {
      if (loggedDays.has(date) || !settings.workdays.includes(new Date(`${date}T12:00:00`).getDay()) ||
          Shift.calendarHoliday(date, settings.workdays)) continue;
      unpunched.push(entryRecord({ date }, 'full', 'No punch'));
    }
    return [...records, ...unpunched];
  }

  function withDailyEntries(records, range, now, selection) {
    const through = selection?.end ?? localDateKey(now);
    const draftDates = Object.keys(PunchlyStorage.getDrafts());
    const start = selection?.start ?? periodStart(range, now);
    const dates = new Set(draftDates.filter(date => date <= through && (date >= start || (range === 'all' && !selection))));
    records.filter(record => record.kind === 'daily' && !record.out && Shift.hasPunches(record.punches))
      .forEach(record => dates.add(record.date));
    const holidays = Shift.nationalHolidayDates(start, through);
    holidays.forEach(date => dates.add(date));
    const entries = readDayEntries([...dates], now).filter(entry => entry.isDraft || (entry.hasRecord && !entry.complete && Shift.hasPunches(entry.punches)) ||
      (entry.mode === 'holiday' && Shift.nationalHoliday(entry.date)));
    const byDate = new Map(entries.map(entry => [entry.date, entry]));
    const saved = records.map(record => {
      if (record.kind !== 'daily') return record;
      const entry = byDate.get(record.date);
      byDate.delete(record.date);
      if (entry?.isDraft) return { ...record, ...entryRecord(entry, entry.mode, entry.status),
        id: record.id, derived: false, hasDraft: true };
      if (entry && !entry.complete && Shift.hasPunches(entry.punches)) return { ...record,
        ...entryRecord(entry, entry.mode, entry.status), id: record.id, derived: false };
      const notes = Shift.holidayNotes(record.notes, record.date);
      return notes === record.notes ? record : { ...record, notes };
    });
    return [...saved, ...Array.from(byDate.values(), entry => entryRecord(entry, entry.mode, entry.status))];
  }

  function updateExport(visibleHistory) {
    const custom = exportRange.value === 'custom';
    exportCustomRange.hidden = !custom;
    if (custom) {
      const today = localDateKey(new Date());
      exportFrom.max = exportTo.max = today;
      if (!customExportPeriod || customExportPeriod.end > today) {
        exportFrom.value = today.slice(0, 7) + '-01';
        exportTo.value = today;
        exportTo.setCustomValidity('');
        customExportPeriod = Statistics.customPeriod(exportFrom.value, exportTo.value, today);
      }
    }
    const count = exportRecords(visibleHistory).length;
    if (Array.isArray(visibleHistory)) document.getElementById('exportFilteredHistory').disabled = !visibleHistory.length;
    const pdfOnly = !count && exportRecords(undefined, true).length > 0;
    setText(document.getElementById('exportCount'), pdfOnly ? 'Unpunched workdays are available in the PDF timesheet.' :
      `${count} ${count === 1 ? 'record' : 'records'} ready to export.`);
    document.getElementById('exportStart').disabled = !count && !pdfOnly;
  }

  function deleteHistoryRecord(record) {
    const { date } = record;
    const daily = record.kind === 'daily';
    const before = daily ? PunchlyStorage.punchState(date, true) : null;
    const weekly = daily ? null : PunchlyStorage.getHistory().find(item => item.id === record.id);
    const legacy = PunchlyStorage.getToday();
    // A derived row is a draft on its own. Any saved record for the date stays.
    if (!(record.derived ? PunchlyStorage.deleteDraft(date) : PunchlyStorage.deleteRecord(record.id))) {
      toast(PunchlyStorage.lastError() || 'Could not delete the record.', 'error');
      return;
    }
    let clearedLegacy = false;
    if (daily) {
      if (!record.derived && (record.hasDraft || matchingDraft(record, before.draft))) PunchlyStorage.deleteDraft(date);
      const old = legacyDraftOn(date, legacy);
      if (old && (record.derived || matchingDraft(record, old))) clearedLegacy = PunchlyStorage.saveToday(null);
    }
    const after = daily ? PunchlyStorage.punchState(date) : null;
    refreshChangedDay(date);
    toast(record.derived ? 'Draft deleted.' : 'Record deleted.', 'history.delete', () => {
      let restored = false;
      try {
        restored = daily ? PunchlyStorage.undoPunch(date, before, after) :
          !PunchlyStorage.getHistory().some(item => item.id === weekly.id) && PunchlyStorage.saveRecord(weekly);
        if (restored && clearedLegacy) PunchlyStorage.saveToday(legacy);
      } catch { /* Report the failure below. */ }
      refreshChangedDay(date);
      toast(restored ? 'Record restored.' : 'Could not restore the record. It may have changed since.', restored ? null : 'error');
      focusActiveTab();
    });
  }

  function refreshChangedDay(date) {
    if (selectedDay() === date) { restoreToday(); renderDay(); }
    updateHistory();
    refreshDayLogs();
    if (!document.getElementById('calendar-view').hidden) attendance.refresh();
    updateStatistics();
    refreshGuided();
    miniTimer.refresh();
    syncMobileTimer();
  }

  function focusActiveTab() {
    const activeTab = visibleTabs().find(tab => tab.getAttribute('aria-selected') === 'true');
    (activeTab || moreTabs).focus();
  }

  function loadDailyRecord(record) {
    if (record.date > localDateKey(new Date())) return toast('This shift start date is still in the future.');
    workDate.value = record.date;
    restoreToday();
    renderDay();
    activateTab(document.getElementById('tab-today'));
    toast(`Loaded ${formatDate(record.date)}. Save to update that record.`);
  }
  function offerPunchUndo(date, field, value, before, focus, message = '') {
    const after = PunchlyStorage.punchState(date);
    toast(message || `${Audit.labels[field]} saved at ${displayClock(Shift.parseTime(value))}.`, null, () => {
      try {
        if (!PunchlyStorage.undoPunch(date, before, after)) {
          toast('This shift changed after the punch. Review it in Today.', 'blocked');
          return;
        }
      } catch (error) {
        toast('Could not undo the punch. Review the shift in Today.', 'error');
        return;
      }
      guidedPunch.guard();
      refreshChangedDay(date);
      toast(`${Audit.labels[field]} undone.`);
      if (!focus.disabled && !focus.closest('[hidden]')) {
        focus.focus();
      } else focusActiveTab();
    });
  }

  function toast(message, cue, undo) {
    if (cue) UiSounds.play(cue);
    if (!undo && Date.now() < undoUntil) {
      // Add the message to the reversible action, and repeat it later if that toast is about to close.
      setText(document.getElementById('toastMessage'), `${undoMessage} ${message}`);
      pendingToast = undoUntil - Date.now() < 3200 ? message : null;
      return;
    }
    pendingToast = null;
    undoMessage = message;
    undoUntil = undo ? Date.now() + 12000 : 0;
    const el = document.getElementById('toast');
    const action = document.getElementById('toastUndo');
    setText(document.getElementById('toastMessage'), message);
    action.hidden = !undo;
    action.onclick = undo ? () => {
      const valid = Date.now() < undoUntil;
      dismissToast();
      if (valid) undo();
    } : null;
    el.classList.toggle('has-action', Boolean(undo));
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(dismissToast, undo ? 12000 : 3200);
  }
  function dismissToast() {
    clearTimeout(toastTimer);
    undoUntil = 0;
    document.getElementById('toast').classList.remove('visible', 'has-action');
    const action = document.getElementById('toastUndo');
    action.hidden = true;
    action.onclick = null;
    if (pendingToast) toast(pendingToast);
  }
  document.addEventListener('visibilitychange', () => {
    if (undoUntil && Date.now() >= undoUntil) dismissToast();
  });
  window.showPunchlyToast = toast;
  function toMinutes(value) { return Shift.parseTime(value) ?? 0; }
  function formatClock(minutes) { minutes = ((minutes % 1440) + 1440) % 1440; return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`; }
  function displayClock(minutes) {
    if (settings.clockFormat !== '12') return formatClock(minutes);
    const hour = Math.floor(minutes / 60) % 24;
    return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
  }
  function formatDuration(minutes) { minutes = Math.max(0, Math.floor(minutes || 0)); return `${Math.floor(minutes / 60)}h ${minutes % 60}m`; }
  function localDateKey(date) { return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
  function formatDate(date) { return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); }
  document.documentElement.setAttribute('data-app-ready', '');
  holidayFeed.refresh();
  window.addEventListener('online', () => holidayFeed.refresh(true));
  document.getElementById('refreshPage').addEventListener('click', () => holidayFeed.refresh(true));
  AppTools.finishStartup();
  requestAnimationFrame(() => {
    window.setTimeout(() => AppTools.connectUpdates(version, toast, document.querySelector('meta[name="punchly-build"]').content), 0);
    window.setTimeout(() => UsageDiagnostics.connect(), 0);
  });
  const returning = !PunchlyStorage.needsSetup();
  AppTools.showReleaseNotice(version, returning);
  if (!returning) setup.open();
});
