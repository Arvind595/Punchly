const TodayForm = (() => {
  function connect({ todayView, currentDay, dayInputs, selectedDay, shiftMode, dayLeaveType, dayLeaveDays, dayHalfLeave, shiftTarget, dayNotes,
    settings, logInput, toMinutes, formatClock, readPunches, setText, measureDay, displayClock, formatDuration,
    formatDate, offsetDate, lunchPolicy }) {
    function renderDayHeading() {
      const date = new Date(`${selectedDay()}T12:00:00`);
      document.getElementById('todayDate').textContent = date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
      document.getElementById('todayHeading').textContent = selectedDay() === currentDay() ? "Today's shift" : 'Shift details';
    }

    function loadDayFields(draft, record) {
      const date = selectedDay();
      const saturday = Shift.saturdayMode(date);
      let mode = logInput(date, record, draft).mode;
      if (Shift.isSaturday(mode) && mode !== saturday) mode = saturday || 'full';
      for (const option of shiftMode.options) {
        if (Shift.isSaturday(option.value)) option.disabled = option.hidden = option.value !== saturday;
      }
      const recordTarget = record?.baseTargetMinutes ?? (record?.mode === 'half' ? record?.targetMinutes * 2 : record?.targetMinutes);
      const savedTarget = draft?.targetShift || (recordTarget > 0 ? formatClock(recordTarget) : '');
      shiftMode.value = mode;
      dayLeaveType.value = draft?.leaveType ?? record?.leaveType ?? '';
      dayLeaveDays.value = (draft?.leaveDays ?? record?.leaveDays) === 0.5 ? '0.5' : '1';
      // A half-day leave keeps its category when the day type changes to a worked half day.
      const leave = draft?.mode ? draft : record;
      dayHalfLeave.value = leave?.leaveDays === 0.5 ? leave.leaveType ?? '' : 'none';
      const hasShiftTarget = toMinutes(savedTarget) > 0;
      shiftTarget.value = hasShiftTarget ? savedTarget : settings.targetShift;
      dayNotes.value = Shift.holidayNotes(draft?.notes ?? record?.notes, date);

      const punches = draft || record?.punches || { morningIn: record?.in, eveningOut: record?.out };
      dayInputs.forEach(input => { input.value = punches[input.id] || ''; });
      syncSaturdayNote();
      return hasShiftTarget;
    }

    function renderDay(now = new Date()) {
      const mode = shiftMode.value;
      const dayOff = Shift.isHoliday(mode, readPunches());
      const holiday = mode !== 'leave' && Shift.calendarHoliday(selectedDay(), settings.workdays);
      const holidayView = dayOff && holiday;
      todayView.dataset.dayOff = String(dayOff);
      const half = mode === 'half';
      document.getElementById('punchDetails').hidden = dayOff;
      document.getElementById('workHolidayBtn').hidden = !holidayView;
      document.getElementById('dayLeaveFields').hidden = mode !== 'leave';
      document.getElementById('dayHalfLeaveField').hidden = !half || Boolean(holiday);
      document.querySelectorAll('[data-lunch-punch]').forEach(group => { group.hidden = half; });
      setText(document.getElementById('punchInLabel'), half ? 'Start punch' : 'Morning in');
      setText(document.getElementById('punchOutLabel'), half ? 'End punch' : 'Evening out');
      setText(document.getElementById('targetHelp'), half ? 'Half days use half the full day target and two punches.' : 'Lunch is excluded from worked time.');
      setText(document.getElementById('saveDayBtn'), dayOff ? 'Save day' : 'Save shift');
      document.getElementById('clearDayBtn').hidden = dayOff;

      const result = measureDay(now);
      todayView.dataset.hasExtra = String(result.extra > 0);
      const validation = document.getElementById('todayValidation');
      const problem = result.error || (!dayOff && result.target <= 0 ? 'Set a work target greater than zero.' : '');
      validation.hidden = !problem;
      setText(validation, problem);

      document.getElementById('workSummary').hidden = dayOff;
      setText(document.getElementById('targetOutLabel'), holidayView ? 'Holiday' : dayOff ? 'Day type' : 'Target out time');
      const extraDays = result.targetOut === null ? 0 : Math.floor(result.targetOut / 1440);
      const clockOut = result.targetOut === null ? '--:--' : `${displayClock(result.targetOut)}${extraDays ? ` +${extraDays}d` : ''}`;
      setText(document.getElementById('targetOutDisplay'), holidayView ? holiday : dayOff ? Shift.label(mode) : clockOut);
      const hint = document.getElementById('targetOutHint');
      hint.hidden = !result.estimatedLunch;
      setText(hint, 'Estimate until lunch is recorded');
      const overnight = document.getElementById('overnightNote');
      overnight.hidden = !result.endDayOffset;
      setText(overnight, result.endDayOffset ? `Clock-out is on ${formatDate(offsetDate(selectedDay(), result.endDayOffset))} (next day).` : '');

      const remaining = Math.max(0, result.target - result.total);
      setText(document.getElementById('netTargetDisplay'), formatDuration(result.target));
      setText(document.getElementById('totalWorkedDisplay'), formatDuration(result.total));
      setText(document.getElementById('remainingDisplay'), formatDuration(remaining));
      setText(document.getElementById('extraWorkedDisplay'), formatDuration(result.extra));
      const percent = result.target > 0 ? Math.min(100, Math.round(result.total / result.target * 100)) : 0;
      document.getElementById('shiftProgressBar').style.width = `${percent}%`;
      document.querySelector('.progress-container').setAttribute('aria-valuenow', String(percent));

      let status = 'Add your first punch to get started.';
      if (dayOff) status = holidayView ? 'No punches scheduled.' : 'This day has no work target or punches.';
      else if (problem) status = 'Check the shift details to continue.';
      else if (result.started && !remaining) status = 'Work target reached.';
      else if (result.complete) status = 'Shift complete. Below target.';
      else if (result.started) status = `${formatDuration(remaining)} left to reach your target.`;
      setText(document.getElementById('todayStatus'), status);

      const lunch = document.getElementById('lunchStatus');
      const savedRecord = PunchlyStorage.getDaily(selectedDay());
      const policy = lunchPolicy(savedRecord);
      const showMinimum = policy.minimumLunch && mode !== 'half' && result.started;
      lunch.hidden = result.lunch === null && !showMinimum;
      if (!lunch.hidden) {
        const overLimit = Math.max(0, (result.lunch ?? 0) - policy.lunchLimit);
        const limitMessage = overLimit ? ` · ${overLimit} min over limit` : '';
        lunch.classList.toggle('lunch-over-limit', overLimit > 0);
        const actual = result.lunch === null ? 'No lunch recorded' : `Lunch${result.lunchOpen ? ' so far' : ''}: ${result.lunch} min / ${policy.lunchLimit} min${limitMessage}`;
        const deducted = showMinimum ? ` · ${result.lunchDeduction} min ${result.lunchOpen ? 'deducted so far' : 'deducted'}` : '';
        setText(lunch, actual + deducted);
      }
    }

    function syncSaturdayNote() {
      const worked = !Shift.isDayOff(shiftMode.value) && Shift.parseTime(readPunches().morningIn) !== null;
      const notes = Shift.saturdayNotes(dayNotes.value, selectedDay(), worked);
      if (dayNotes.value !== notes) dayNotes.value = notes;
    }

    return { renderDay, renderDayHeading, loadDayFields, syncSaturdayNote };
  }
  return { connect };
})();
