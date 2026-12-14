const StatsView = (() => {
  function connect({ readDayEntries, workdays, localDateKey, formatDate, formatDuration, setText, showLeaveBalances }) {
    const statsRange = document.getElementById('statsRange');
    const statsCustomRange = document.getElementById('statsCustomRange');
    const statsFrom = document.getElementById('statsFrom');
    const statsTo = document.getElementById('statsTo');
    const statsView = document.getElementById('statsView');
    let customStatsPeriod;

    statsRange.addEventListener('change', updateStatistics);
    statsCustomRange.addEventListener('input', () => statsTo.setCustomValidity(''));
    statsCustomRange.addEventListener('submit', event => {
      event.preventDefault();
      const today = localDateKey(new Date());
      const selected = Statistics.customPeriod(statsFrom.value, statsTo.value, today);
      if (!selected) {
        statsTo.setCustomValidity('Choose an end date on or after the start date and no later than today.');
        statsTo.reportValidity();
        return;
      }
      customStatsPeriod = selected;
      updateStatistics();
    });
    statsView.addEventListener('change', updateStatistics);
    if ('ResizeObserver' in window) {
      const chart = document.getElementById('analyticsChart');
      new ResizeObserver(() => { if (chart.clientWidth && statsView.value !== 'log') Charts.resize(); }).observe(chart);
    }
    document.fonts?.addEventListener?.('loadingdone', () => {
      if (!document.getElementById('stats-view').hidden) updateStatistics();
    });

    function statisticsDays(start, end, now) {
      return readDayEntries(Statistics.datesBetween(start, end), now).map(entry => ({
        ...entry, target: entry.analyticsTarget, state: Statistics.classify(entry, workdays())
      }));
    }

    function statisticsChart(period, days, now) {
      const trailing = Statistics.chartGrain(period) === 'day' && period.start > '0001-01-06'
        ? [...statisticsDays(Statistics.shiftDate(period.start, -6), Statistics.shiftDate(period.start, -1), now), ...days] : days;
      return Statistics.buckets(period, days, trailing);
    }

    function statsList(id, rows) {
      const items = rows.flatMap(([label, value]) => {
        const term = document.createElement('dt');
        const detail = document.createElement('dd');
        term.textContent = label;
        detail.textContent = value;
        return [term, detail];
      });
      document.getElementById(id).replaceChildren(...items);
    }

    function showAttendanceBreakdown(counts) {
      const segments = document.createDocumentFragment();
      const legend = document.createDocumentFragment();
      for (const [state, count] of Object.entries(counts)) {
        if (!count) continue;
        const segment = document.createElement('span');
        segment.dataset.attendance = state;
        segment.style.flexGrow = count;
        segments.append(segment);
        const label = document.createElement('li');
        label.dataset.attendance = state;
        label.textContent = `${Statistics.labels[state]} ${count}`;
        legend.append(label);
      }
      document.getElementById('statsAttendanceBar').replaceChildren(segments);
      document.getElementById('statsAttendanceLegend').replaceChildren(legend);
    }

    function showStatisticsDetails(period, current, previous) {
      const dateRange = (start, end) => start === end ? formatDate(start) : `${formatDate(start)} – ${formatDate(end)}`;
      setText(document.getElementById('statsPeriod'), dateRange(period.start, period.through));
      const delta = (a, b, format) => a === b ? 'No change' : `${a > b ? '+' : '−'}${format(Math.abs(a - b))}`;
      const points = value => `${(value * 100).toFixed(1).replace(/\.0$/, '')} pp`;
      setText(document.getElementById('statsComparisonNote'), previous
        ? `Compared with ${dateRange(period.previous.start, period.previous.end)}.`
        : 'There is no previous equivalent period.');
      statsList('statsComparison', previous ? [
        ['Total worked', delta(current.total, previous.total, formatDuration)],
        ['Overtime', delta(current.overtime, previous.overtime, formatDuration)],
        ['Target achievement', current.rate == null || previous.rate == null ? 'Not enough target data' : delta(current.rate, previous.rate, points)]
      ] : []);
      const datedHours = row => row ? `${formatDuration(row.total)} · ${formatDate(row.date)}` : '—';
      statsList('statsInsights', [
        ['Completed shifts', current.completed],
        ['Average daily working hours', current.average == null ? '—' : formatDuration(current.average)],
        ['Longest shift', datedHours(current.longest)], ['Shortest shift', datedHours(current.shortest)],
        ['Best week', current.bestWeek ? `${formatDuration(current.bestWeek.total)} · Week of ${formatDate(current.bestWeek.date)}` : '—'],
        ['Worst week', current.worstWeek ? `${formatDuration(current.worstWeek.total)} · Week of ${formatDate(current.worstWeek.date)}` : '—'],
        ['Highest overtime day', current.highestOvertime ? datedHours({ ...current.highestOvertime, total: current.highestOvertime.extra }) : '—'],
        ['Incomplete shifts', current.counts.incomplete], ['No-punch days', current.counts['no-punch']],
        ['Leave days', current.counts.leave + current.counts['half-leave'] * 0.5], ['Holidays', current.counts.holiday]
      ]);
    }

    function updateStatistics() {
      if (document.getElementById('stats-view').hidden) return;
      const now = new Date();
      const today = localDateKey(now);
      const range = statsRange.value;
      statsCustomRange.hidden = range !== 'custom';
      if (range === 'custom') {
        statsFrom.max = statsTo.max = today;
        if (!customStatsPeriod || customStatsPeriod.end > today) {
          statsFrom.value = today.slice(0, 7) + '-01';
          statsTo.value = today;
          statsTo.setCustomValidity('');
          customStatsPeriod = Statistics.customPeriod(statsFrom.value, statsTo.value, today);
        }
      }
      const first = range === 'all' ? [
        ...PunchlyStorage.getHistory().filter(record => record.kind === 'daily').map(record => record.date), ...Object.keys(PunchlyStorage.getDrafts())
      ].filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today && Number.isFinite(Date.parse(date))).sort()[0] || today : today;
      const period = range === 'custom' ? customStatsPeriod : Statistics.period(range, today, first);
      const days = statisticsDays(period.start, period.through, now);
      const current = Statistics.summarize(days);
      const previous = period.previous ? Statistics.summarize(statisticsDays(period.previous.start, period.previous.end, now)) : null;
      setText(document.getElementById('summaryHours'), formatDuration(current.total));
      setText(document.getElementById('summaryAverage'), current.average == null ? '—' : formatDuration(current.average));
      setText(document.getElementById('summaryOvertime'), formatDuration(current.overtime));
      setText(document.getElementById('summaryTargets'), current.rate === null ? '—' : `${Math.round(current.rate * 100)}%`);
      setText(document.getElementById('statsTargetCount'), current.eligible ? `${current.met} of ${current.eligible} shifts` : 'No eligible shifts');
      showAttendanceBreakdown(current.counts);
      showStatisticsDetails(period, current, previous);
      showLeaveBalances('stats', period.through.slice(0, 4));

      const log = statsView.value === 'log';
      const noRecords = !days.some(day => day.hasRecord || day.isDraft);
      const empty = !log && statsView.value !== 'pie' && noRecords;
      document.getElementById('emptyStats').hidden = !empty;
      document.getElementById('statsLog').hidden = !log;
      document.getElementById('chartExportArea').hidden = log || empty;
      if (log) {
        const fragment = document.createDocumentFragment();
        for (const day of [...days].reverse()) {
          const row = document.createElement('tr');
          for (const value of [formatDate(day.date), Statistics.labels[day.state], Statistics.isWorkedDay(day.state) ? formatDuration(day.total) : '—']) {
            row.insertCell().textContent = value;
          }
          fragment.append(row);
        }
        document.getElementById('statsLogRows').replaceChildren(fragment);
      } else if (!empty) {
        Charts.update(statisticsChart(period, days, now), statsView.value, formatDuration);
      }
    }

    return {
      update: updateStatistics, statisticsChart,
      setRange(range) { statsRange.value = range; },
      chartKind: () => statsView.value === 'log' ? 'bar' : statsView.value
    };
  }
  return { connect };
})();
