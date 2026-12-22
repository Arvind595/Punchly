const HistoryView = (() => {
  function connect({ historyRange, historyRecords, localDateKey, formatDate, formatDuration, settings, updateExport, openDailyLog, loadDailyRecord, deleteRecord }) {
    const historySearch = document.getElementById('historySearch');
    const historyFilter = document.getElementById('historyFilter');
    const more = document.getElementById('historyMore');
    const pageSize = 100;
    let lastHistoryRender = '';
    let lastFilters = '';
    let shown = pageSize;

    historyRange.addEventListener('change', updateHistory);
    historySearch.addEventListener('input', () => updateHistory());
    historyFilter.addEventListener('change', updateHistory);
    more.addEventListener('click', () => {
      const next = shown;
      shown += pageSize;
      updateHistory();
      if (more.hidden) document.getElementById('historyTableBody').children[next]?.querySelector('button')?.focus();
    });

    function changeLog(audit) {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      details.className = 'audit-log';
      summary.textContent = 'Change log';
      details.append(summary);
      Audit.show(details, audit);
      summary.textContent = 'Change log';
      return details;
    }

    function weeklyArchive(record) {
      const details = document.createElement('details');
      details.className = 'audit-log';
      const summary = document.createElement('summary');
      summary.textContent = 'View saved report';
      details.append(summary);
      if (record.notes) {
        const notes = document.createElement('p');
        notes.textContent = record.notes;
        details.append(notes);
      }
      const schedule = document.createElement('ul');
      (record.schedule || []).forEach((row, index) => {
        if (!row.from && !row.to) return;
        const line = document.createElement('li');
        const pause = row.break || row.breakDeduction;
        line.textContent = `${row.day || Preferences.days[index] || 'Shift'} · ${row.from || '—'}–${row.to || '—'}${pause ? ` · Break ${pause}` : ''}`;
        schedule.append(line);
      });
      if (schedule.childElementCount) details.append(schedule);
      return details;
    }

    function filteredHistory(now, includeUnpunched = false) {
      const query = historySearch.value.trim().toLocaleLowerCase();
      return historyRecords(PunchlyStorage.getHistory(), now, historyRange.value, historyFilter.value, includeUnpunched).filter(record => {
        if (!query) return true;
        const [year, month, day] = record.date.split('-');
        const numericDate = new Date(`${record.date}T12:00:00`).toLocaleDateString();
        return [record.date, formatDate(record.date), numericDate, `${day}/${month}/${year}`, record.notes, record.title]
          .some(value => String(value ?? '').toLocaleLowerCase().includes(query));
      }).sort((a, b) => b.date.localeCompare(a.date));
    }

    function updateHistory() {
      if (document.getElementById('history-view').hidden && document.getElementById('export-view').hidden) {
        window.getVisibleHistory = () => filteredHistory(new Date());
        return;
      }
      const now = new Date();
      const today = localDateKey(now);
      const visible = filteredHistory(now);
      window.getVisibleHistory = () => visible;
      if (document.getElementById('history-view').hidden) { updateExport(visible); return; }
      const filters = JSON.stringify([historyRange.value, historySearch.value, historyFilter.value]);
      if (filters !== lastFilters) shown = pageSize;
      lastFilters = filters;
      const renderKey = JSON.stringify([visible, shown, today, settings.clockFormat, settings.lateEntryTime, historySearch.value, historyFilter.value]);
      if (renderKey === lastHistoryRender) { updateExport(visible); return; }
      lastHistoryRender = renderKey;
      const body = document.getElementById('historyTableBody'); body.replaceChildren();
      const empty = document.getElementById('emptyHistory');
      empty.hidden = visible.length > 0;
      empty.textContent = historySearch.value.trim() || historyFilter.value !== 'all' ? 'No records match these filters.' : 'No records in this date range yet.';
      more.hidden = visible.length <= shown;
      more.textContent = `Show more · ${Math.min(shown, visible.length)} of ${visible.length} records`;
      visible.slice(0, shown).forEach(record => {
        const tr = document.createElement('tr');
        tr.setAttribute('role', 'row');
        const date = document.createElement('td'); date.textContent = formatDate(record.date); tr.append(date);
        const label = document.createElement('td');
        label.textContent = record.kind === 'weekly' ? `Weekly: ${record.title || 'Time report'}` : Shift.label(record.mode);
        if (record.kind === 'daily' && record.notes) {
          const notes = document.createElement('p');
          notes.className = 'history-notes';
          notes.textContent = record.notes;
          label.append(notes);
        }
        if (record.kind === 'daily' && record.minimumLunch && record.lunchDeductionMinutes != null) {
          const lunch = document.createElement('p');
          lunch.className = 'history-notes';
          lunch.textContent = `${record.lunchMinutes == null ? 'No lunch recorded' : `Lunch ${record.lunchMinutes} min`} · ${record.lunchDeductionMinutes} min deducted`;
          label.append(lunch);
        }
        if (record.kind === 'weekly' && (record.notes || record.schedule?.length)) label.append(weeklyArchive(record));
        if (record.audit) label.append(changeLog(record.audit));
        tr.append(label);
        const amount = document.createElement('td');
        amount.textContent = Shift.isHoliday(record.mode, record.punches) || record.entryStatus === 'No punch' ? '—' : formatDuration(record.totalMinutes || 0);
        tr.append(amount);
        const status = document.createElement('td');
        const summary = Shift.recordStatus(record, settings.workdays);
        status.textContent = Shift.isLateEntry(record, settings.lateEntryTime) ? `Late entry · ${summary}` : summary;
        tr.append(status);
        const actions = document.createElement('td'); actions.className = 'action-cell';
        const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'btn-text icon-button';
        edit.append(Icons.make('edit'), 'Edit');
        edit.addEventListener('click', () => {
          if (record.derived) openDailyLog(record.date);
          else loadDailyRecord(record);
        });
        const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'btn-text icon-button danger';
        remove.append(Icons.make('delete'), 'Delete');
        remove.addEventListener('click', () => {
          deleteRecord(record);
        });
        if (record.kind === 'daily' && record.date <= today) actions.append(edit);
        if (!record.derived || record.hasDraft) actions.append(remove);
        tr.append(actions);
        Array.from(tr.cells).forEach(cell => cell.setAttribute('role', 'cell'));
        body.append(tr);
      });
      updateExport(visible);
    }
    return { filteredHistory, update: updateHistory };
  }
  return { connect };
})();
