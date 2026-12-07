(() => {
  const punchFields = Shift.fields;
  const header = ['Date', 'Type', 'Title', 'Total minutes', 'Status', 'Morning in', 'Lunch out', 'Lunch return', 'Evening out', 'Notes', 'Schedule', 'Day type', 'Work target (minutes)', 'Lunch (minutes)', 'Lunch deducted (minutes)', 'Extra worked (minutes)', 'Leave type', 'Leave duration'];
  const auditHeader = [...punchFields.map(field => Audit.labels[field] + ' recorded (UTC)'), 'First logged (UTC)', 'Last changed (UTC)'];
  const includeChangeLogs = () => document.getElementById('exportChangeLogs').checked;
  const employeeFields = [
    ['employeeId', 'Employee ID'], ['employeeEmail', 'Employee email'], ['role', 'Role'], ['department', 'Department']
  ];
  const reportSource = 'Self-reported local records. Punchly does not authenticate punches or change logs.';
  const metaLabels = ['Profile name', 'Punchly version', 'Exported at (UTC)', 'Export time zone', ...employeeFields.map(([, label]) => label), 'Record source'];
  let sheetJs;
  let requestProfile;
  let backupExporting = false;
  const noProgress = () => {};
  function filename(field, extension) {
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const version = document.querySelector('meta[name="punchly-release"]').content;
    return `Punchly_v${version}_${field}_${date}.${extension}`;
  }
  const deliverFile = (content, name, type) => ExportDelivery.offer(content, name, type);
  window.exportCalendarFile = async (year, today, workdays, includeWeekends = false) => {
    try {
      await ExportDelivery.prepareReport(async (deliver, signal, progress) => {
        await progress(15, 'Collecting holidays and reserved leave…');
        const { holidays } = Shift.holidaysForYear(year);
        const named = [...holidays].map(([date, name]) => ({ date, name, kind: 'holiday' }));
        const weekends = includeWeekends ? CalendarFile.weekends(year, !workdays.includes(0), holidays.keys()) : [];
        const leave = Storage.getHistory().filter(record => record.kind === 'daily' && record.mode === 'leave' &&
          record.date > today && record.date.startsWith(`${year}-`) && !Shift.calendarHoliday(record.date, workdays))
          .map(({ date, leaveDays }) => ({
            date, name: leaveDays === 0.5 ? 'Reserved half-day leave' : 'Reserved leave', kind: 'leave', halfDay: leaveDays === 0.5
          }));
        await progress(75, 'Writing the calendar file…');
        await deliver(CalendarFile.build([...named, ...weekends, ...leave]), filename(`calendar-${year}`, 'ics'), 'text/calendar');
      });
    } catch {
      window.showPunchlyToast?.('The calendar could not be exported.', 'export.calendar.error');
    }
  };
  async function holidayImage(year, deliver, progress) {
    await progress(15, 'Drawing the holiday calendar…');
    const { approval, holidays, optionalLeaves } = Shift.holidaysForYear(year);
    const rows = [
      { heading: 'Holidays' },
      ...Array.from(holidays, ([date, name]) => ({ date, name })),
      ...(!holidays.size ? [{ name: 'No holidays listed' }] : []),
      { heading: 'Optional leave' },
      ...Array.from(optionalLeaves, ([date, name]) => ({ date, name })),
      ...(!optionalLeaves.size ? [{ name: 'No optional leave listed' }] : [])
    ];
    const canvas = document.createElement('canvas');
    const maxRows = 48;
    const columns = Math.ceil(rows.length / maxRows);
    const columnWidth = columns === 1 ? 720 : 530;
    canvas.width = 64 + columns * columnWidth;
    canvas.height = 156 + 32 * Math.min(rows.length, maxRows);
    const ctx = canvas.getContext('2d');
    if (!ctx) { window.showPunchlyToast?.('This browser could not draw the holiday calendar.', 'export.holidayImage.error'); return; }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#213858';
    ctx.fillRect(0, 0, canvas.width, 88);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`Punchly · ${year} holiday calendar`, 32, 53);
    ctx.fillStyle = '#213858';
    ctx.font = '17px sans-serif';
    ctx.fillText(`Approved by: ${approval?.by ?? 'Approval not recorded'}`, 32, 116, canvas.width - 64);
    ctx.fillText(`Approval date: ${approval ? Holidays.displayDate(approval.date) : '—'}`, 32, 140);
    rows.forEach(({ heading, date, name }, index) => {
      const x = 32 + columnWidth * Math.floor(index / maxRows);
      const y = 171 + 32 * (index % maxRows);
      ctx.fillStyle = heading ? '#213858' : '#273447';
      ctx.font = heading ? 'bold 19px sans-serif' : '16px sans-serif';
      if (date) {
        ctx.fillText(Holidays.displayDate(date), x, y);
        ctx.fillText(Holidays.weekday(date), x + 110, y, 100);
      }
      ctx.fillText(heading ?? name, x + (date ? 225 : 0), y, columnWidth - (date ? 245 : 20));
    });
    await progress(65, 'Encoding the calendar image…');
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG unavailable');
    await deliver(blob, filename(`holidays_${year}`, 'png'), 'image/png');
  }
  window.exportHolidayCalendar = async year => {
    try { await ExportDelivery.prepareReport((deliver, signal, progress) => holidayImage(year, deliver, progress)); }
    catch { window.showPunchlyToast?.('The holiday calendar PNG could not be created.', 'export.holidayImage.error'); }
  };
  function csvCell(value) {
    let text = String(value ?? '');
    if (/^[\s]*[=+@\-]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }
  function visibleRecords(pdf = false) {
    const records = (pdf ? window.getPdfExportRecords?.() : undefined) ?? window.getExportRecords?.() ?? window.getVisibleHistory?.() ?? [];
    if (!records.length) window.showPunchlyToast?.('There are no records in this date range to export.', 'export.empty');
    return records;
  }
  function createProfilePrompt() {
    const form = document.getElementById('exportProfileForm');
    let resolve;
    let answer;
    const dialog = AppTools.modal('exportProfileDialog', () => {
      const done = resolve;
      resolve = null;
      done?.(answer);
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const profile = Storage.profileDetails(Object.fromEntries(new FormData(form)));
      if (!profile.displayName) { window.showPunchlyToast?.('Enter a display name for exports.', 'error'); return; }
      if (!Storage.saveSettings({ ...Storage.getSettings(), ...profile, profileNameSource: 'user' })) {
        window.showPunchlyToast?.('Could not save the profile. Check browser storage.', 'error');
        return;
      }
      answer = profile;
      window.dispatchEvent(new Event('punchly:profile-updated'));
      dialog.close();
    });
    return () => {
      if (resolve) return Promise.resolve(null);
      answer = null;
      const profile = Storage.profileDetails(Storage.getSettings());
      for (const [field, value] of Object.entries(profile)) form.elements[field].value = value;
      form.elements.displayName.value = '';
      return new Promise(done => {
        resolve = done;
        dialog.open();
      });
    };
  }
  async function chooseProfile() {
    const settings = Storage.getSettings();
    if (!await Setup.isDeviceProfile(settings)) return Storage.profileDetails(settings);
    if (!requestProfile) requestProfile = createProfilePrompt();
    return requestProfile();
  }
  function exportOutcome(respond, format, failed = '') {
    if (failed) window.showPunchlyToast?.(failed);
    respond(`export.${format}.${failed ? 'error' : 'success'}`);
  }
  function metadata(profile = Storage.profileDetails(Storage.getSettings())) {
    const { displayName, ...employee } = profile;
    const profileName = displayName || 'Unnamed profile';
    const appVersion = document.querySelector('meta[name="punchly-release"]').content;
    const exportedAt = new Date().toISOString();
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local time';
    return { profileName, appVersion, exportedAt, timeZone, ...employee, reportSource };
  }
  function metaValues(meta) {
    return [meta.profileName, `v${meta.appVersion}`, meta.exportedAt, meta.timeZone,
      ...employeeFields.map(([field]) => meta[field]), meta.reportSource];
  }
  function stamp(meta) {
    return `${meta.profileName} · Punchly v${meta.appVersion} · ${Audit.format(meta.exportedAt)} (${meta.timeZone})`;
  }
  function employeeLines(meta) {
    return [...employeeFields.filter(([field]) => meta[field]).map(([field, label]) => `${label} · ${meta[field]}`),
      meta.reportSource];
  }

  function recordRows(records, includeLogs, workdays) {
    return records.map(record => [
      record.date, record.kind === 'weekly' ? 'Weekly' : 'Daily', record.title || '', record.totalMinutes || 0,
      Shift.recordStatus(record, workdays),
      record.punches?.morningIn || record.in || '', record.punches?.lunchOut || '', record.punches?.lunchReturn || '', record.punches?.eveningOut || record.out || '',
      record.notes ? `User notes: ${record.notes}` : '', record.schedule ? JSON.stringify(record.schedule) : '',
      record.kind === 'daily' ? Shift.label(record.mode) : '',
      record.kind === 'daily' ? record.targetMinutes : '',
      record.lunchMinutes ?? '', record.lunchDeductionMinutes ?? record.lunchMinutes ?? '', record.extraMinutes ?? '',
      record.kind === 'daily' && record.mode === 'leave' ? LeaveBalances.categoryLabel(record.leaveType) : '',
      record.kind === 'daily' && record.mode === 'leave' ? LeaveBalances.durationLabel(record.leaveDays) : '',
      ...(includeLogs ? [...punchFields.map(field => Audit.punchedAt(record.audit, field, record.punches?.[field])),
        record.audit?.createdAt || '', record.audit?.updatedAt || ''] : [])
    ]);
  }
  window.exportVisibleCSV = async (deliver = deliverFile, signal, progress = noProgress) => {
    const includeLogs = includeChangeLogs();
    const profile = await chooseProfile();
    if (!profile) return;
    const respond = UiSounds.feedback();
    try {
      await progress(5, 'Collecting records…');
      const records = visibleRecords();
      if (!records.length) return;
      const { workdays } = Storage.getSettings();
      const meta = metaValues(metadata(profile));
      const lines = [[...header, ...(includeLogs ? [...auditHeader, 'Change log (JSON)'] : []), ...metaLabels].map(csvCell).join(',')];
      await reportBatches(records, progress, 12, 92, 'Writing CSV rows…', batch => {
        recordRows(batch, includeLogs, workdays).forEach((row, index) => {
          const audit = batch[index].audit;
          const values = [...row, ...(includeLogs ? [audit ? JSON.stringify(audit.events) : ''] : []), ...meta];
          lines.push(values.map(csvCell).join(','));
        });
      });
      await progress(96, 'Assembling the CSV file…');
      if (!await deliver(lines.join('\r\n'), filename('history', 'csv'), 'text/csv')) return;
    } catch {
      if (!signal?.aborted) exportOutcome(respond, 'csv', 'The CSV file could not be created.');
      return;
    }
    exportOutcome(respond, 'csv');
  };

  async function reportBatches(records, progress, start, end, message, process) {
    const size = 80;
    await progress(start, message);
    for (let first = 0; first < records.length; first += size) {
      const batch = records.slice(first, first + size);
      process(batch);
      await progress(start + (end - start) * (first + batch.length) / records.length, message);
    }
  }
  function loadSheetJs() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!sheetJs) {
      sheetJs = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'vendor/xlsx-0.20.3.mini.js';
        const timeout = setTimeout(fail, 8000);
        function fail() {
          clearTimeout(timeout);
          script.remove();
          reject(new Error('SheetJS did not load.'));
        }
        script.onload = () => {
          if (!window.XLSX) { fail(); return; }
          clearTimeout(timeout);
          resolve(window.XLSX);
        };
        script.onerror = fail;
        document.head.append(script);
      }).catch(error => { sheetJs = undefined; throw error; });
    }
    return sheetJs;
  }
  function excelDate(value) {
    const time = Date.parse(value);
    const epoch = Date.UTC(1899, 11, 31);
    if (!Number.isFinite(time) || time < epoch) return value;
    // Excel's 1900 calendar reserves serial 60 for its fictitious February 29.
    return (time - epoch) / 86400000 + Number(time >= Date.UTC(1900, 2, 1));
  }
  function writeWorkbookInWorker(data, signal) {
    if (!window.Worker || window.location.protocol === 'file:' || signal?.aborted) return null;
    let worker;
    try { worker = new Worker('js/export-xlsx-worker.js'); }
    catch { return null; }
    return new Promise((resolve, reject) => {
      function finish(callback, value) {
        worker.terminate();
        signal?.removeEventListener('abort', cancel);
        callback(value);
      }
      function cancel() { finish(resolve, null); }
      signal?.addEventListener('abort', cancel, { once: true });
      worker.onmessage = ({ data }) => {
        if (data.error) finish(reject, new Error('Workbook generation failed.'));
        else finish(resolve, data.bytes);
      };
      worker.onerror = () => finish(resolve, null);
      try { worker.postMessage(data); }
      catch { finish(resolve, null); }
    });
  }

  window.exportVisibleExcel = async (deliver = deliverFile, signal, progress = noProgress) => {
    const includeLogs = includeChangeLogs();
    const profile = await chooseProfile();
    if (!profile || signal?.aborted) return;
    const meta = metadata(profile);
    const respond = UiSounds.feedback();
    const status = document.getElementById('exportStatus');
    const stopLoading = UiSounds.startLoading(status);
    signal?.addEventListener('abort', stopLoading, { once: true });
    let bytes;
    try {
      await progress(5, 'Collecting records…');
      const records = visibleRecords();
      if (!records.length) return;
      const { workdays } = Storage.getSettings();
      const columns = [...header, ...(includeLogs ? auditHeader : [])];
      const rows = [];
      const log = includeLogs ? [['Shift date', 'Record type', 'Record title', 'Recorded at (UTC)', 'Field', 'Previous value', 'New value']] : null;
      const values = metaValues(meta);
      const timesheetHeader = [['Punchly timesheet'], ...metaLabels.map((label, index) => [label, values[index] || '']), []];
      await reportBatches(records, progress, 12, 80, 'Writing spreadsheet rows…', batch => {
        for (const row of recordRows(batch, includeLogs, workdays)) {
          row[0] = excelDate(row[0]);
          rows.push(row);
        }
        if (log) {
          for (const record of batch) {
            for (const event of record.audit?.events || []) {
              for (const change of event.changes) {
                log.push([excelDate(record.date), record.kind, record.title || '', event.at,
                  Audit.labels[change.field], change.from, change.to]);
              }
            }
          }
        }
      });
      await progress(86, 'Creating the Excel workbook…');
      const data = { timesheetHeader, columns, rows, log };
      bytes = await writeWorkbookInWorker(data, signal);
      if (signal?.aborted) return;
      if (!bytes) {
        const xlsx = await loadSheetJs();
        if (signal?.aborted) return;
        bytes = writePunchlyWorkbook(xlsx, data);
      }
    } catch { /* Report a failed workbook below. */ }
    finally {
      signal?.removeEventListener('abort', stopLoading);
      stopLoading();
    }
    if (signal?.aborted) return;
    try {
      if (!bytes) throw new Error('Workbook unavailable');
      if (await deliver(bytes, filename('history', 'xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')) exportOutcome(respond, 'excel');
    } catch { exportOutcome(respond, 'excel', 'The Excel file could not be created.'); }
  };
  async function pngWithMetadata(canvas, data, progress) {
    const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!image) throw new Error('PNG unavailable');
    const png = new Uint8Array(await image.arrayBuffer());
    const encoder = new TextEncoder();
    const keyword = encoder.encode('Punchly Export');
    const value = encoder.encode(JSON.stringify(data));
    // An uncompressed iTXt chunk stores UTF-8 metadata without changing the chart pixels.
    const chunk = new Uint8Array(12 + keyword.length + 5 + value.length);
    const numbers = new DataView(chunk.buffer);
    numbers.setUint32(0, chunk.length - 12);
    chunk.set(encoder.encode('iTXt'), 4);
    chunk.set(keyword, 8);
    chunk.set(value, 8 + keyword.length + 5);
    let crc = 0xffffffff;
    const dataEnd = chunk.length - 4;
    for (let offset = 4; offset < dataEnd; offset += 65536) {
      const end = Math.min(offset + 65536, dataEnd);
      for (let i = offset; i < end; i++) {
        crc ^= chunk[i];
        for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
      }
      await progress(75 + 20 * end / dataEnd, 'Adding export details…');
    }
    numbers.setUint32(chunk.length - 4, crc ^ 0xffffffff);
    return new Blob([png.subarray(0, png.length - 12), chunk, png.subarray(png.length - 12)], { type: 'image/png' });
  }

  window.exportChartPNG = async (deliver = deliverFile, signal, progress = noProgress) => {
    const includeLogs = includeChangeLogs();
    const profile = await chooseProfile();
    if (!profile) return;
    const respond = UiSounds.feedback();
    try {
      await progress(5, 'Collecting records…');
      const records = visibleRecords();
      if (!records.length) return;
      const meta = metadata(profile);
      await progress(20, 'Drawing the chart…');
      const canvas = Charts.exportChart(window.getExportChartData?.(records) ?? records, window.getExportChartKind?.() || 'bar', [stamp(meta), ...employeeLines(meta)]);
      const changeLog = includeLogs ? records.filter(record => record.audit).map(({ date, kind, title, audit }) => ({ date, kind, title, audit })) : undefined;
      await progress(55, 'Encoding the chart image…');
      const blob = await pngWithMetadata(canvas, { ...meta, ...(includeLogs ? { changeLog } : {}) }, progress);
      if (!await deliver(blob, filename('chart', 'png'), 'image/png')) return;
    } catch {
      if (!signal?.aborted) exportOutcome(respond, 'png', 'The chart image could not be created.');
      return;
    }
    exportOutcome(respond, 'png');
  };

  function pdfBlob(images, width, height) {
    const encoder = new TextEncoder();
    const parts = [];
    const offsets = [0];
    let length = 0;
    function write(part) {
      const bytes = typeof part === 'string' ? encoder.encode(part) : part;
      parts.push(bytes);
      length += bytes.length;
    }
    function object(id, ...contents) {
      offsets[id] = length;
      write(`${id} 0 obj\n`);
      contents.forEach(write);
      write('\nendobj\n');
    }
    write('%PDF-1.4\n');
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    const pages = images.map((_, i) => 3 + i * 3);
    object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map(id => `${id} 0 R`).join(' ')}] >>`);
    for (const [index, jpeg] of images.entries()) {
      const page = pages[index];
      const drawing = 'q 595 0 0 842 0 0 cm /Im0 Do Q\n';
      object(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${page + 2} 0 R >> >> /Contents ${page + 1} 0 R >>`);
      object(page + 1, `<< /Length ${drawing.length} >>\nstream\n${drawing}endstream`);
      object(page + 2, `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream');
    }
    const xref = length;
    write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    offsets.slice(1).forEach(offset => write(`${String(offset).padStart(10, '0')} 00000 n \n`));
    write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  function pdfStatuses(record, prefs, hasPunches, complete) {
    const holidayColor = '#1b52ad';
    if (record.kind === 'weekly') return [[Shift.recordStatus(record, prefs.workdays)]];
    if (record.mode === 'leave') return [[record.leaveDays === 0.5 ? 'Half-day leave' : 'Leave taken', '#693291']];
    if (record.mode === 'holiday' || Shift.isSaturday(record.mode) && !hasPunches) {
      return [[Shift.nationalHoliday(record.date) || (record.mode === 'holiday' ? 'Holiday' : `${Shift.label(record.mode)} holiday`), holidayColor]];
    }
    if (!hasPunches) return [['No punch']];
    const labels = [];
    if (Shift.calendarHoliday(record.date, prefs.workdays)) labels.push(['Worked on holiday', holidayColor]);
    if (!complete) labels.push(['Incomplete shift', '#ad2538']);
    else if (record.targetMet || (record.targetMinutes > 0 && record.totalMinutes >= record.targetMinutes)) labels.push(['Target met', '#14532d']);
    else labels.push(['Below target']);
    if (Shift.isLateEntry(record, prefs.lateEntryTime)) labels.push(['Late entry', '#a34708']);
    if (record.extraMinutes > 0) labels.push(['Overtime', '#a51660']);
    if (Shift.isOverLunch(record, prefs.lunchLimit)) labels.push(['Over lunch limit', '#a34708']);
    return labels;
  }

  async function pdfTimesheet(records, meta, includeLogs, progress) {
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 1415;
    const ctx = canvas.getContext('2d');
    const margin = 48;
    const lineWidth = canvas.width - margin * 2;
    const pages = [];
    const prefs = Storage.getSettings();
    let y;
    function startPage() {
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#26243d'; ctx.font = 'bold 36px sans-serif';
      ctx.fillText('Punchly timesheet', margin, 75);
      ctx.font = '19px sans-serif';
      ctx.fillText(`Page ${pages.length + 1}  ·  ${records.length} ${records.length === 1 ? 'record' : 'records'}`, margin, 108);
      ctx.fillText(stamp(meta), margin, 138, lineWidth);
      y = 182;
      const employee = employeeLines(meta);
      employee.forEach((detail, index) => ctx.fillText(detail, margin, 166 + index * 24, lineWidth));
      y += employee.length * 24;
    }
    function finishPage() {
      const bytes = atob(canvas.toDataURL('image/jpeg', .88).split(',')[1]);
      pages.push(Uint8Array.from(bytes, char => char.charCodeAt(0)));
    }
    function ensureRoom(height) {
      if (y + height < canvas.height - 42) return;
      finishPage();
      startPage();
    }
    function line(text, bold = false) {
      ensureRoom(28);
      ctx.fillStyle = bold ? '#26243d' : '#46465b';
      ctx.font = bold ? 'bold 21px sans-serif' : '19px sans-serif';
      ctx.fillText(text, margin, y, lineWidth);
      y += 28;
    }
    function notes(text) {
      ctx.font = '19px sans-serif';
      for (const paragraph of String(text).split(/\r?\n/)) {
        let row = '';
        for (const word of paragraph.split(/\s+/)) {
          const next = row ? `${row} ${word}` : word;
          if (row && ctx.measureText(next).width > lineWidth) { line(row); row = word; }
          else row = next;
        }
        if (row) line(row);
      }
    }
    function statuses(labels) {
      ensureRoom(28);
      ctx.font = 'bold 19px sans-serif';
      let x = margin;
      for (const [label, color = '#46465b'] of labels) {
        const width = ctx.measureText(label).width;
        if (x > margin && x + width > margin + lineWidth) {
          y += 28;
          ensureRoom(28);
          x = margin;
          ctx.font = 'bold 19px sans-serif';
        }
        ctx.fillStyle = color;
        ctx.fillText(label, x, y, margin + lineWidth - x);
        x += width + 28;
      }
      y += 28;
    }
    startPage();
    const duration = minutes => `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
    await progress(12, 'Laying out timesheet pages…');
    for (const [index, record] of records.entries()) {
      ensureRoom(108);
      const { morningIn = record.in, lunchOut, lunchReturn, eveningOut = record.out } = record.punches ?? {};
      const start = Shift.parseTime(morningIn) === null ? '' : morningIn;
      const end = Shift.parseTime(eveningOut) === null ? '' : eveningOut;
      line(`${record.date}  ·  ${record.title || (record.kind === 'weekly' ? 'Weekly report' : Shift.label(record.mode))}`, true);
      const punches = [start && `In ${start}`, lunchOut && `Lunch out ${lunchOut}`, lunchReturn && `Lunch return ${lunchReturn}`, end && `Out ${end}`].filter(Boolean);
      statuses(pdfStatuses(record, prefs, punches.length > 0, Boolean(start && end && record.entryStatus !== 'Draft · Check punches')));
      if (punches.length || record.kind === 'weekly') line([`Worked ${duration(Math.max(0, record.totalMinutes || 0))}`, ...punches].join('  ·  '));
      for (const row of record.schedule || []) {
        if (row.from || row.to) line(`${row.day}: ${row.from || '—'} to ${row.to || '—'}${row.break || row.breakDeduction ? ` · Break ${row.break || row.breakDeduction}` : ''}`);
      }
      if (record.notes) notes(`User notes: ${record.notes}`);
      if (includeLogs && record.audit?.events.length) {
        line('Change log', true);
        for (const [eventIndex, event] of record.audit.events.entries()) {
          notes(`${Audit.format(event.at)} · ${event.changes.map(Audit.describe).join(' · ')}`);
          if ((eventIndex + 1) % 16 === 0) await progress(12 + 80 * index / records.length, 'Laying out timesheet pages…');
        }
      }
      y += 18;
      if ((index + 1) % 8 === 0 || index + 1 === records.length) {
        await progress(12 + 80 * (index + 1) / records.length, 'Laying out timesheet pages…');
      }
    }
    finishPage();
    await progress(96, 'Assembling the PDF…');
    return pdfBlob(pages, canvas.width, canvas.height);
  }

  window.exportVisiblePDF = async (deliver = deliverFile, signal, progress = noProgress) => {
    const includeLogs = includeChangeLogs();
    const profile = await chooseProfile();
    if (!profile) return;
    const respond = UiSounds.feedback();
    try {
      await progress(5, 'Collecting records and unpunched workdays…');
      const records = visibleRecords(true);
      if (!records.length) return;
      const pdf = await pdfTimesheet(records, metadata(profile), includeLogs, progress);
      if (!await deliver(pdf, filename('timesheet', 'pdf'), 'application/pdf')) return;
    } catch {
      if (!signal?.aborted) exportOutcome(respond, 'pdf', 'The PDF could not be created.');
      return;
    }
    exportOutcome(respond, 'pdf');
  };
  function backupPassword(encrypting, folder = false) {
    const dialog = document.getElementById('backupPasswordDialog');
    if (dialog.open) return Promise.resolve(undefined);
    const form = document.getElementById('backupPasswordForm');
    const input = document.getElementById('backupPassword');
    const repeat = document.getElementById('backupPasswordRepeat');
    form.reset();
    repeat.setCustomValidity('');
    document.getElementById('backupPasswordHeading').textContent = folder ? 'Protect your folder backups' :
      encrypting ? 'Protect your backup' : 'Unlock backup';
    document.getElementById('backupPasswordHelp').textContent = encrypting
      ? 'Use a strong password of at least eight characters. Keep it somewhere safe; you need it to restore this file.'
      : 'Enter the password used to export this backup.';
    document.getElementById('backupPasswordRepeatField').hidden = !encrypting;
    document.getElementById('backupPasswordContinue').textContent = folder ? 'Set password' :
      encrypting ? 'Export backup' : 'Unlock backup';
    input.minLength = encrypting ? 8 : 1;
    input.autocomplete = encrypting ? 'new-password' : 'current-password';
    repeat.required = encrypting;
    return new Promise(resolve => {
      let password;
      const controller = new AbortController();
      const { signal } = controller;
      form.addEventListener('input', () => repeat.setCustomValidity(''), { signal });
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (encrypting && input.value !== repeat.value) {
          repeat.setCustomValidity('Enter the same password again.');
          repeat.reportValidity();
          return;
        }
        password = input.value;
        dialog.close();
      }, { signal });
      dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close(), { signal });
      dialog.addEventListener('close', () => {
        form.reset();
        controller.abort();
        resolve(password);
      }, { once: true });
      dialog.showModal();
    });
  }
  window.requestFolderBackupPassword = () => backupPassword(true, true);
  function backupContent(profile = {}) {
    const backup = Storage.exportBackup();
    const data = { ...backup, settings: { ...backup.settings, ...profile }, ...metadata(profile) };
    Storage.validateBackup(data);
    return JSON.stringify(data, null, 2);
  }
  async function exportBackup() {
    const encrypted = await ExportDelivery.chooseEncryption(BackupCrypto.available() &&
      typeof document.getElementById('backupPasswordDialog').showModal === 'function');
    if (encrypted === null) return false;
    const profile = await chooseProfile();
    if (!profile) return false;
    const respond = UiSounds.feedback();
    const format = encrypted ? 'encryptedBackup' : 'backup';
    let recorded = true;
    try {
      const password = encrypted ? await backupPassword(true) : null;
      if (encrypted && !password) return false;
      const delivered = await ExportDelivery.prepareReport(async (deliver, signal, progress) => {
        await progress(15, 'Collecting and validating backup data…');
        let content = backupContent(profile);
        if (encrypted) {
          await progress(65, 'Encrypting the backup…');
          content = await BackupCrypto.encrypt(content, password);
        }
        return deliver(content, filename(encrypted ? 'encrypted-backup' : 'backup', 'json'), 'application/json');
      });
      if (!delivered) return false;
      recorded = Storage.markBackup();
      window.dispatchEvent(new Event('punchly:backup-exported'));
    } catch (error) { exportOutcome(respond, format, error.message || 'The backup could not be downloaded.'); throw error; }
    exportOutcome(respond, format);
    if (!recorded) window.showPunchlyToast?.('Backup export started, but its timestamp could not be saved.');
    return true;
  }
  window.downloadBackup = async () => {
    if (backupExporting) return false;
    backupExporting = true;
    try { return await exportBackup(); }
    finally { backupExporting = false; }
  };
  window.createFolderBackup = () => {
    const content = backupContent(Storage.profileDetails(Storage.getSettings()));
    if (new Blob([content]).size > 10 * 1024 * 1024) throw new Error('This backup exceeds the 10 MB restore limit.');
    return { content, name: filename('automatic-backup', 'json') };
  };
  window.downloadRecoveryData = async () => {
    try {
      const delivered = await ExportDelivery.prepareReport(async (deliver, signal, progress) => {
        await progress(25, 'Preparing preserved records…');
        return deliver(JSON.stringify(Storage.recoveryData(), null, 2), filename('recovery', 'json'), 'application/json');
      });
      if (delivered) {
        window.showPunchlyToast?.('Recovery data export started. Keep this file private.');
      }
    } catch (error) { window.showPunchlyToast?.('Could not export recovery data.', 'export.recovery.error'); }
  };
  window.downloadPunchlySettings = async () => {
    const profile = await chooseProfile();
    if (!profile) return;
    try {
      const delivered = await ExportDelivery.prepareReport(async (deliver, signal, progress) => {
        await progress(25, 'Preparing saved preferences…');
        return deliver(JSON.stringify({ format: 'punchly-settings', version: 1, ...metadata(profile), settings: Storage.getSettings() },
          null, 2), filename('settings', 'json'), 'application/json');
      });
      if (!delivered) return;
    } catch (error) { exportOutcome(UiSounds.play, 'settings', 'The settings file could not be created.'); return; }
    exportOutcome(UiSounds.play, 'settings');
  };
  function chooseRestoreMode(preview, respond) {
    const dialog = document.getElementById('restoreDialog');
    const quantity = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
    const format = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
    const calendarDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
    const { overlappingDates: dates, mergeBlocked } = preview;
    const examples = dates.slice(0, 4).map(date => calendarDate.format(new Date(`${date}T00:00:00Z`))).join(', ');
    const conflicts = dates.length ? `${dates.length} attendance ${dates.length === 1 ? 'date already exists' : 'dates already exist'} (${examples}${dates.length > 4 ? ', …' : ''}). Merge keeps existing shifts and local drafts on those dates when they overlap.` : '';
    const summary = [
      `This backup contains ${quantity(preview.shifts, 'saved shift')}, ${quantity(preview.drafts, 'draft')}, and ${quantity(preview.weekly, 'weekly report')}.`,
      preview.latestPunch === null ? 'No punches are recorded in this backup.' : `Latest punch on ${format.format(preview.latestPunch)}.`,
      mergeBlocked ? 'Merge is unavailable because a weekly report ID matches an existing daily record.' :
        `Merge adds ${quantity(preview.added, 'saved record')} and keeps ${quantity(preview.preserved, 'existing matching record')}.`,
      conflicts
    ].filter(Boolean).join('\n');
    if (typeof dialog.showModal !== 'function') {
      const choice = prompt(`${summary}\nType ${mergeBlocked ? 'REPLACE to restore the backup' : 'MERGE to keep existing data or REPLACE to restore the backup'}.`)?.trim().toLowerCase();
      return Promise.resolve(mergeBlocked && choice === 'merge' ? 'cancel' : choice);
    }
    document.getElementById('restorePreview').textContent = summary;
    dialog.querySelector('button[value="merge"]').disabled = mergeBlocked;
    return new Promise(resolve => {
      dialog.returnValue = 'cancel';
      dialog.showModal();
      respond('import.preview.open');
      dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true });
    });
  }
  function readBackupFile(file) {
    if (file.size > BackupCrypto.maxFileBytes) throw new Error('This file is too large to be a supported Punchly backup.');
    if (typeof file.text === 'function') return file.text();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('The backup file could not be read.'));
      reader.readAsText(file);
    });
  }
  window.importBackupFile = async (input, notify = message => window.showPunchlyToast?.(message)) => {
    const file = input.files?.[0]; if (!file) return false;
    const respond = UiSounds.feedback();
    try {
      let backup = JSON.parse(await readBackupFile(file));
      if (backup?.format === BackupCrypto.format) {
        if (!BackupCrypto.available()) throw new Error('Open Punchly on HTTPS or localhost to unlock encrypted backups.');
        const password = await backupPassword(false);
        if (!password) return false;
        backup = JSON.parse(await BackupCrypto.decrypt(backup, password));
        Storage.validateBackup(backup);
      } else if (file.size > BackupCrypto.maxBytes) throw new Error('Choose a Punchly JSON file of up to 10 MB.');
      if (backup?.format === 'punchly-settings') {
        if (!confirm('Apply these Punchly preferences? Your punches and time reports will be kept.')) return false;
        Storage.importSettings(backup);
        window.dispatchEvent(new CustomEvent('punchly:settings-imported'));
        notify('Settings imported.');
        respond('import.settings.success');
        return true;
      }
      const mode = await chooseRestoreMode(Storage.previewBackup(backup), respond);
      if (mode !== 'merge' && mode !== 'replace') { respond('import.cancel'); return false; }
      const count = Storage.importBackup(backup, mode === 'merge');
      window.dispatchEvent(new CustomEvent('punchly:backup-imported'));
      notify(`${mode === 'replace' ? 'Backup restored.' : 'Backup merged.'} ${count} ${count === 1 ? 'record' : 'records'} added.`);
      respond('import.backup.success');
      return true;
    } catch (error) {
      notify(error instanceof SyntaxError ? 'This file is not valid JSON.' : error.message || 'Could not import that backup file.');
      respond('import.error');
      return false;
    }
    finally {
      input.value = '';
      if (Storage.diagnostics) window.dispatchEvent(new Event('punchly:storage-diagnostics'));
    }
  };
})();
