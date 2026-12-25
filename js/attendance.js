const Attendance = (() => {
  const labels = {
    completed: 'Completed workday', 'no-punch': 'No punch', leave: 'Leave', holiday: 'Holiday',
    sat1: '1st Saturday', sat3: '3rd Saturday', half: 'Half day', upcoming: 'Upcoming',
    incomplete: 'Incomplete shift', draft: 'Draft', optional: 'Optional leave', 'day-off': 'Day off', untracked: 'Before your first record'
  };
  const asDate = date => new Date(`${date}T12:00:00`);
  const byId = /** @type {Document['getElementById']} */ (id => document.getElementById(id));
  const monthTitle = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
  const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'short' });
  const fullDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const compactDate = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: '2-digit', year: 'numeric' });

  function stateFor(date, today, entry, workdays) {
    const saturday = Shift.saturdayMode(date);
    if (entry?.mode === 'leave' || entry?.mode === 'holiday') return entry.mode;
    const sundayHoliday = Shift.isSundayHoliday(date, workdays);
    const hasPunches = Shift.hasPunches(entry?.punches);
    if (!hasPunches && Shift.nationalHoliday(date)) return 'holiday';
    if (!hasPunches && !sundayHoliday && !saturday && Shift.optionalLeave(date)) return 'optional';
    if (date > today) return sundayHoliday ? 'holiday' : saturday || 'upcoming';
    if (entry?.mode === 'half' && hasPunches) return 'half';
    if (saturday) return saturday;
    if (!hasPunches) return sundayHoliday ? 'holiday' : Shift.emptyDayState(date, workdays, entry?.untracked);
    if (entry?.isDraft) return 'draft';
    if (entry?.complete) return 'completed';
    return 'incomplete';
  }

  function connectMonthPicker({ currentMonth, selectMonth, selectToday }) {
    const trigger = byId('calendarMonthButton');
    const title = byId('calendarPickerTitle');
    const yearPane = byId('calendarYearPane');
    const monthPane = byId('calendarMonthPane');
    const years = byId('calendarYearGrid');
    const months = byId('calendarMonthGrid');
    const previous = byId('calendarPrevDecade');
    const next = byId('calendarNextDecade');
    const jump = byId('calendarYearJump');
    let decade;
    const picker = AppTools.modal('calendarPicker', () => {
      trigger.setAttribute('aria-expanded', 'false');
      trigger.focus();
    });

    function choice(label, current, select) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn-secondary';
      button.textContent = label;
      if (current) button.setAttribute('aria-current', 'true');
      button.addEventListener('click', select);
      return button;
    }

    function showYears() {
      monthPane.hidden = true;
      yearPane.hidden = false;
      title.textContent = 'Select year';
      const first = Math.max(1, decade);
      const last = decade + 9;
      const shownYear = Number(currentMonth().slice(0, 4));
      byId('calendarDecade').textContent = `${first}–${last}`;
      previous.disabled = decade === 0;
      next.disabled = decade === 9990;
      const options = [];
      for (let year = first; year <= last; year++) {
        options.push(choice(year, year === shownYear, () => showMonths(year)));
      }
      years.replaceChildren(...options);
    }

    function showMonths(year) {
      decade = Math.floor(year / 10) * 10;
      yearPane.hidden = true;
      monthPane.hidden = false;
      title.textContent = `Select month · ${year}`;
      const options = Array.from({ length: 12 }, (_, index) => {
        const id = `${String(year).padStart(4, '0')}-${String(index + 1).padStart(2, '0')}`;
        const button = choice(monthLabel.format(asDate(`${id}-01`)), id === currentMonth(), () => {
          const changed = id !== currentMonth();
          selectMonth(id);
          picker.close();
          if (changed) UiSounds.play('calendar.month');
        });
        button.setAttribute('aria-label', monthTitle.format(asDate(`${id}-01`)));
        return button;
      });
      months.replaceChildren(...options);
      (months.querySelector('[aria-current]') || options[0]).focus();
    }

    trigger.addEventListener('click', () => {
      decade = Math.floor(Number(currentMonth().slice(0, 4)) / 10) * 10;
      jump.reset();
      showYears();
      picker.open();
      years.querySelector('[aria-current]')?.focus();
      trigger.setAttribute('aria-expanded', 'true');
    });
    previous.addEventListener('click', () => { decade -= 10; showYears(); });
    next.addEventListener('click', () => { decade += 10; showYears(); });
    jump.addEventListener('submit', event => {
      event.preventDefault();
      showMonths(jump.elements.year.valueAsNumber);
    });
    byId('calendarPickerBack').addEventListener('click', () => {
      showYears();
      (years.querySelector('[aria-current]') || years.querySelector('button'))?.focus();
    });
    byId('calendarToday').addEventListener('click', () => {
      selectToday();
      picker.close();
    });
  }

  function connect({ todayKey, localDateKey, entriesFor, workdays, openDay, describePunches, reserveLeave, cancelLeave, leaveBalances }) {
    const grid = byId('calendarDays');
    const legend = [...byId('calendarAttendanceLegend').querySelectorAll('[data-attendance]')];
    const next = byId('calendarNext');
    const previous = byId('calendarPrevious');
    const edit = byId('calendarEdit');
    const leaveForm = byId('calendarLeaveForm');
    const leaveNotes = byId('calendarLeaveNotes');
    const leaveType = byId('calendarLeaveType');
    const leaveDays = byId('calendarLeaveDays');
    const leaveButton = byId('calendarReserveLeave');
    const cancelButton = byId('calendarCancelLeave');
    let month;
    let selected;
    let entries;
    let renderedGrid = '';
    let renderedHolidays = '';

    function refreshHolidayList(year) {
      const { holidays, optionalLeaves } = Shift.holidaysForYear(year);
      /** @type {[HTMLUListElement, [string, string][]][]} */
      const lists = [[byId('calendarHolidayList'), [...holidays]], [byId('calendarOptionalList'), [...optionalLeaves]]];
      const key = JSON.stringify([year, ...lists.map(([, dates]) => dates)]);
      if (key === renderedHolidays) return;
      renderedHolidays = key;
      byId('calendarHolidayHeading').textContent = `Holidays · ${year}`;
      byId('exportHolidayCalendarLabel').textContent = `Export ${year} holiday calendar (PNG)`;
      for (const [list, dates] of lists) {
        const items = dates.map(([date, name]) => {
          const item = document.createElement('li');
          const time = document.createElement('time');
          time.dateTime = date;
          time.textContent = Holidays.displayDate(date);
          const day = document.createElement('small');
          day.className = 'holiday-weekday';
          day.textContent = Holidays.weekday(date);
          time.append(' ', day);
          const label = document.createElement('span');
          label.textContent = name;
          item.append(time, label);
          return item;
        });
        if (!items.length) {
          const empty = document.createElement('li');
          empty.textContent = 'None listed';
          items.push(empty);
        }
        list.replaceChildren(...items);
      }
    }

    function showSelection() {
      const today = todayKey();
      const entry = entries.get(selected);
      const status = stateFor(selected, today, entry, workdays());
      const future = selected > today;
      const reserved = future && entry?.hasRecord && entry.mode === 'leave';
      const holiday = Shift.calendarHoliday(selected, workdays());
      const worked = Shift.hasPunches(entry?.punches);
      const detail = holiday && worked ? ` · Worked on holiday · ${holiday}` :
        holiday && status === 'holiday' ? ` · ${holiday}` :
        status === 'optional' ? ` · ${Shift.optionalLeave(selected)}` :
        Shift.isSaturday(status) ? (worked ? ' · Worked' : ' · Scheduled holiday') : '';
      const date = asDate(selected);
      const parts = Object.fromEntries(compactDate.formatToParts(date).map(({ type, value }) => [type, value]));
      byId('calendarSelectedDate').textContent = fullDate.format(date);
      byId('calendarSelectedDateCompact').textContent = `${parts.weekday}, ${parts.day}-${parts.month}-${parts.year}`;
      const leaveLabel = entry?.leaveDays === 0.5 ? 'Half-day leave' : 'Leave';
      const statusLabel = status === 'leave' ? `${leaveLabel}${reserved ? ' reserved' : ''}` :
        entry?.mode === 'half' && Shift.leaveDays(entry) ? `${labels[status]} · Half-day leave` : labels[status];
      byId('calendarSelectedStatus').textContent = ` · ${statusLabel}${detail}`;
      const punches = entry?.mode ? describePunches(entry).join(' · ') : '';
      const punchLine = byId('calendarPunches');
      punchLine.hidden = !punches;
      punchLine.textContent = punches;
      const note = byId('calendarNotes');
      note.hidden = !entry?.notes;
      note.textContent = entry?.notes || '';
      edit.hidden = future;
      edit.lastChild.textContent = entry?.mode ? 'Open shift' : 'Log shift';
      leaveForm.hidden = !future || Boolean(holiday) || entry?.isDraft || (entry?.hasRecord && !reserved);
      cancelButton.hidden = !reserved || entry?.isDraft;
      if (!leaveForm.hidden) {
        leaveNotes.value = reserved ? entry.notes : '';
        leaveType.value = reserved ? entry.leaveType : '';
        leaveDays.value = reserved && entry.leaveDays === 0.5 ? '0.5' : '1';
        leaveButton.textContent = reserved ? 'Update reservation' : 'Reserve leave';
      }
      grid.querySelectorAll('button').forEach(button => {
        const active = button.dataset.date === selected;
        button.setAttribute('aria-pressed', String(active));
        button.tabIndex = active ? 0 : -1;
      });
    }

    function refresh() {
      const today = todayKey();
      const currentMonth = today.slice(0, 7);
      if (!month) month = currentMonth;
      if (selected?.slice(0, 7) !== month) selected = currentMonth === month ? today : `${month}-01`;
      const first = asDate(`${month}-01`);
      const last = new Date(first);
      last.setMonth(last.getMonth() + 1, 0);
      const dates = Array.from({ length: last.getDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
      entries = new Map(entriesFor(dates).map(entry => [entry.date, entry]));
      byId('calendarMonth').textContent = monthTitle.format(first);
      refreshHolidayList(month.slice(0, 4));
      leaveBalances(month.slice(0, 4));
      previous.disabled = month === '0001-01';
      next.disabled = month === '9999-12';
      const scheduled = workdays();
      const states = dates.map(date => stateFor(date, today, entries.get(date), scheduled));
      const gridKey = JSON.stringify([month, today, states]);
      if (gridKey === renderedGrid) { showSelection(); return; }
      const monthStates = new Set(states);
      legend.forEach(item => item.toggleAttribute('data-month-status', monthStates.has(item.dataset.attendance)));

      const fragment = document.createDocumentFragment();
      for (let i = 0; i < (first.getDay() + 6) % 7; i++) {
        const spacer = document.createElement('span');
        spacer.setAttribute('aria-hidden', 'true');
        fragment.append(spacer);
      }
      for (const [index, date] of dates.entries()) {
        const status = states[index];
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'calendar-day';
        button.dataset.date = date;
        button.dataset.attendance = status;
        button.textContent = String(Number(date.slice(8)));
        const label = date > today && status === 'leave' ? 'Leave reserved' : labels[status];
        button.setAttribute('aria-label', `${fullDate.format(asDate(date))}, ${label}`);
        if (date === today) button.setAttribute('aria-current', 'date');
        button.addEventListener('click', () => { selected = date; showSelection(); });
        fragment.append(button);
      }
      grid.replaceChildren(fragment);
      renderedGrid = gridKey;
      showSelection();
    }

    function moveMonth(offset) {
      const first = asDate(`${month}-01`);
      first.setMonth(first.getMonth() + offset);
      month = localDateKey(first).slice(0, 7);
      refresh();
    }

    previous.addEventListener('click', () => moveMonth(-1));
    next.addEventListener('click', () => moveMonth(1));
    connectMonthPicker({
      currentMonth: () => month,
      selectMonth(value) {
        month = value;
        refresh();
      },
      selectToday() {
        selected = todayKey();
        month = selected.slice(0, 7);
        refresh();
      }
    });
    edit.addEventListener('click', () => { if (selected && selected <= todayKey()) openDay(selected); });
    byId('exportHolidayCalendar').addEventListener('click', () => window.exportHolidayCalendar(month.slice(0, 4)));
    byId('exportCalendarFile').addEventListener('click', () =>
      window.exportCalendarFile(month.slice(0, 4), todayKey(), workdays(), byId('calendarExportWeekends').checked));
    leaveForm.addEventListener('submit', event => {
      event.preventDefault();
      if (reserveLeave(selected, leaveNotes.value.trim(), leaveType.value, Number(leaveDays.value))) refresh();
    });
    cancelButton.addEventListener('click', () => {
      if (confirm('Cancel this leave reservation?') && cancelLeave(selected)) refresh();
    });
    grid.addEventListener('keydown', event => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
      if (!step || !(event.target instanceof HTMLElement) || !event.target.matches('.calendar-day')) return;
      event.preventDefault();
      const date = asDate(event.target.dataset.date);
      date.setDate(date.getDate() + step);
      if (date.getFullYear() < 1 || date.getFullYear() > 9999) return;
      selected = localDateKey(date);
      if (selected.slice(0, 7) !== month) {
        month = selected.slice(0, 7);
        refresh();
      } else {
        showSelection();
      }
      grid.querySelector('[aria-pressed="true"]')?.focus();
    });
    return { refresh };
  }

  return { connect, stateFor, labels };
})();
