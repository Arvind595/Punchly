(() => {
  const punchFields = Shift.fields;
  const header = ['Date', 'Type', 'Title', 'Total minutes', 'Status', 'Morning in', 'Lunch out', 'Lunch return', 'Evening out', 'Notes', 'Schedule', 'Day type', 'Work target (minutes)', 'Lunch (minutes)', 'Lunch deducted (minutes)', 'Extra worked (minutes)', 'Leave type', 'Leave duration'];
  const auditHeader = [...punchFields.map(field => Audit.labels[field] + ' recorded (UTC)'), 'First logged (UTC)', 'Last changed (UTC)'];
  const includeChangeLogs = () => document.getElementById('exportChangeLogs').checked;
  const reportFont = '"Times New Roman", "Liberation Serif", "Noto Serif", serif';
  const exportAssets = document.currentScript?.dataset;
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
        const leave = PunchlyStorage.getHistory().filter(record => record.kind === 'daily' && record.mode === 'leave' &&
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
    /** @type {{heading?:string, date?:string, name?:string}[]} */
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
    ctx.font = `bold 30px ${reportFont}`;
    ctx.fillText(`Punchly · ${year} holiday calendar`, 32, 53);
    ctx.fillStyle = '#213858';
    ctx.font = `17px ${reportFont}`;
    ctx.fillText(`Approved by: ${approval?.by ?? 'Approval not recorded'}`, 32, 116, canvas.width - 64);
    ctx.fillText(`Approval date: ${approval ? Holidays.displayDate(approval.date) : '—'}`, 32, 140);
    rows.forEach(({ heading, date, name }, index) => {
      const x = 32 + columnWidth * Math.floor(index / maxRows);
      const y = 171 + 32 * (index % maxRows);
      ctx.fillStyle = heading ? '#213858' : '#273447';
      ctx.font = `${heading ? 'bold 19px' : '16px'} ${reportFont}`;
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
  function visibleRecords(pdf = false, selection) {
    const records = (pdf ? selection?.pdfRecords ?? window.getPdfExportRecords?.() : selection?.records)
      ?? window.getExportRecords?.() ?? window.getVisibleHistory?.() ?? [];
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
      const profile = PunchlyStorage.profileDetails(Object.fromEntries(new FormData(form)));
      if (!profile.displayName) { window.showPunchlyToast?.('Enter a display name for exports.', 'error'); return; }
      if (!PunchlyStorage.saveSettings({ ...PunchlyStorage.getSettings(), ...profile, profileNameSource: 'user' })) {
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
      const profile = PunchlyStorage.profileDetails(PunchlyStorage.getSettings());
      for (const [field, value] of Object.entries(profile)) form.elements[field].value = value;
      form.elements.displayName.value = '';
      return new Promise(done => {
        resolve = done;
        dialog.open();
      });
    };
  }
  async function chooseProfile() {
    const settings = PunchlyStorage.getSettings();
    if (!await Setup.isDeviceProfile(settings)) return PunchlyStorage.profileDetails(settings);
    if (!requestProfile) requestProfile = createProfilePrompt();
    return requestProfile();
  }
  function exportOutcome(respond, format, failed = '') {
    if (failed) window.showPunchlyToast?.(failed);
    respond(`export.${format}.${failed ? 'error' : 'success'}`);
  }
  function metadata(profile = PunchlyStorage.profileDetails(PunchlyStorage.getSettings())) {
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
      record.kind === 'daily' && Shift.leaveDays(record) ? LeaveBalances.categoryLabel(record.leaveType) : '',
      record.kind === 'daily' && Shift.leaveDays(record) ? LeaveBalances.durationLabel(Shift.leaveDays(record)) : '',
      ...(includeLogs ? [...punchFields.map(field => Audit.punchedAt(record.audit, field, record.punches?.[field])),
        record.audit?.createdAt || '', record.audit?.updatedAt || ''] : [])
    ]);
  }
  window.exportVisibleCSV = async (deliver = deliverFile, signal, progress = noProgress, selection) => {
    const includeLogs = includeChangeLogs();
    const profile = await chooseProfile();
    if (!profile) return;
    const respond = UiSounds.feedback();
    try {
      await progress(5, 'Collecting records…');
      const records = visibleRecords(false, selection);
      if (!records.length) return;
      const { workdays } = PunchlyStorage.getSettings();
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
        script.src = exportAssets.sheetJs;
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
    try { worker = new Worker(exportAssets.xlsxWorker); }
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

  window.exportVisibleExcel = async (deliver = deliverFile, signal, progress = noProgress, selection) => {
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
      const records = visibleRecords(false, selection);
      if (!records.length) return;
      const { workdays } = PunchlyStorage.getSettings();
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

  window.exportChartPNG = async (deliver = deliverFile, signal, progress = noProgress, selection) => {
    const includeLogs = includeChangeLogs();
    const profile = await chooseProfile();
    if (!profile) return;
    const respond = UiSounds.feedback();
    try {
      await progress(5, 'Collecting records…');
      const records = visibleRecords(false, selection);
      if (!records.length) return;
      const meta = metadata(profile);
      await progress(20, 'Drawing the chart…');
      const canvas = Charts.exportChart(window.getExportChartData?.(records, selection?.range) ?? records,
        window.getExportChartKind?.() || 'bar', [stamp(meta), ...employeeLines(meta)], reportFont);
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

  // The pages are images. Blank glyphs over each line make the text searchable, and ToUnicode covers every script.
  function pdfTextLayer() {
    const glyphs = new Map();
    const fonts = [];
    const hex = (value, digits) => value.toString(16).padStart(digits, '0');
    function glyph(character, width) {
      let found = glyphs.get(character);
      if (!found) {
        if (!fonts.length || fonts.at(-1).length === 255) fonts.push([]);
        const characters = fonts.at(-1);
        characters.push({ character, width: Math.round(width) });
        found = { font: fonts.length - 1, code: hex(characters.length, 2), width: Math.round(width) };
        glyphs.set(character, found);
      }
      return found;
    }
    function draw(ctx, value, x, baseline, size, pageHeight) {
      const characters = [...value].map(character => glyph(character, ctx.measureText(character).width / size * 1000));
      const natural = characters.reduce((sum, { width }) => sum + width, 0) * size / 1000;
      if (!natural) return '';
      const width = ctx.measureText(value).width;
      let content = `BT 1 0 0 1 ${x.toFixed(2)} ${(pageHeight - baseline).toFixed(2)} Tm ${(width / natural * 100).toFixed(2)} Tz\n`;
      for (let index = 0; index < characters.length;) {
        const { font } = characters[index];
        let codes = '';
        while (characters[index]?.font === font) codes += characters[index++].code;
        content += `/F${font} ${size} Tf <${codes}> Tj\n`;
      }
      return `${content}ET\n`;
    }
    function unicodeMap(characters) {
      const rows = characters.map(({ character }, index) => `<${hex(index + 1, 2)}> <${
        Array.from({ length: character.length }, (_, unit) => hex(character.charCodeAt(unit), 4)).join('')}>`);
      let map = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CMapType 2 def\n/CMapName /Punchly def\n' +
        '1 begincodespacerange\n<00> <ff>\nendcodespacerange\n';
      for (let first = 0; first < rows.length; first += 100) {
        const block = rows.slice(first, first + 100);
        map += `${block.length} beginbfchar\n${block.join('\n')}\nendbfchar\n`;
      }
      return `${map}endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n`;
    }
    return { fonts, draw, unicodeMap };
  }

  function pdfBlob(images, width, height, textLayer) {
    const encoder = new TextEncoder();
    const parts = [];
    const offsets = [0];
    let length = 0;
    function write(part) {
      const bytes = typeof part === 'string' ? encoder.encode(part) : part;
      parts.push(bytes);
      length += bytes.size ?? bytes.length;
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
    const blankGlyph = 3 + images.length * 3;
    const fontId = index => blankGlyph + 1 + index * 2;
    const fontResources = textLayer.fonts.map((_, index) => `/F${index} ${fontId(index)} 0 R`).join(' ');
    object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map(id => `${id} 0 R`).join(' ')}] >>`);
    for (const [index, { data, filter, text }] of images.entries()) {
      const page = pages[index];
      const drawing = 'q 595 0 0 842 0 0 cm /Im0 Do Q\n' + text;
      object(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${page + 2} 0 R >> /Font << ${fontResources} >> >> /Contents ${page + 1} 0 R >>`);
      object(page + 1, `<< /Length ${drawing.length} >>\nstream\n${drawing}endstream`);
      object(page + 2, `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 ${filter} /Length ${data.size} >>\nstream\n`, data, '\nendstream');
    }
    const stream = value => `<< /Length ${value.length} >>\nstream\n${value}endstream`;
    // The box gives viewers an area to highlight for search and selection.
    object(blankGlyph, stream('500 0 0 -250 500 1000 d1\n'));
    for (const [index, characters] of textLayer.fonts.entries()) {
      object(fontId(index), `<< /Type /Font /Subtype /Type3 /FontBBox [0 -250 1000 1000] /FontMatrix [.001 0 0 .001 0 0] /Resources << >>
/CharProcs << /blank ${blankGlyph} 0 R >> /Encoding << /Type /Encoding /Differences [1${' /blank'.repeat(characters.length)}] >>
/FirstChar 1 /LastChar ${characters.length} /Widths [${characters.map(({ width }) => width).join(' ')}] /ToUnicode ${fontId(index) + 1} 0 R >>`);
      object(fontId(index) + 1, stream(textLayer.unicodeMap(characters)));
    }
    const xref = length;
    write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    offsets.slice(1).forEach(offset => write(`${String(offset).padStart(10, '0')} 00000 n \n`));
    write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  async function pdfPageImage(canvas) {
    const encode = (format, quality) => new Promise(resolve => canvas.toBlob(resolve, format, quality));
    const png = await encode('image/png');
    if (png) {
      const bytes = new Uint8Array(await png.arrayBuffer());
      const chunks = new DataView(bytes.buffer);
      // Opaque RGB PNG rows can go directly into a PDF Flate stream with the PNG predictor.
      if (bytes[24] === 8 && bytes[25] === 2 && bytes[28] === 0 &&
          chunks.getUint32(16) === canvas.width && chunks.getUint32(20) === canvas.height) {
        const data = [];
        for (let offset = 8; offset + 12 <= bytes.length;) {
          const length = chunks.getUint32(offset);
          if (chunks.getUint32(offset + 4) === 0x49444154) data.push(bytes.subarray(offset + 8, offset + 8 + length));
          offset += length + 12;
        }
        if (data.length) return {
          data: new Blob(data),
          filter: `/Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns ${canvas.width} >>`
        };
      }
    }
    const jpeg = await encode('image/jpeg', .98);
    if (!jpeg) throw new Error('PDF page unavailable');
    return { data: jpeg, filter: '/Filter /DCTDecode' };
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
    else if (Shift.leaveDays(record)) labels.push(['Half-day leave', '#693291']);
    if (!complete) labels.push(['Incomplete shift', '#ad2538']);
    else if (record.targetMet || (record.targetMinutes > 0 && record.totalMinutes >= record.targetMinutes)) labels.push(['Target met', '#14532d']);
    else labels.push(['Below target']);
    if (Shift.isLateEntry(record, prefs.lateEntryTime)) labels.push(['Late entry', '#a34708']);
    if (record.extraMinutes > 0) labels.push(['Overtime', '#a51660']);
    if (Shift.isOverLunch(record, prefs.lunchLimit)) labels.push(['Over lunch limit', '#a34708']);
    return labels;
  }


  const leaveCodes = new Map([['casual', 'CL'], ['sick', 'SL'], ['earned', 'EL'], ['comp', 'CM'], ['', 'NA']]);

  async function pdfTimesheet(records, meta, includeLogs, progress, scope) {
    const canvas = document.createElement('canvas');
    const pageWidth = 595;
    const pageHeight = 842;
    canvas.width = 2480;
    canvas.height = 3508;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('PDF canvas unavailable');
    ctx.scale(canvas.width / pageWidth, canvas.height / pageHeight);
    const margin = 50;
    const lineWidth = pageWidth - 2 * margin;
    const pages = [];
    const textLayer = pdfTextLayer();
    let searchable = '';
    const ink = '#26243d';
    const muted = '#46465b';
    const accent = '#4938a5';
    const prefs = PunchlyStorage.getSettings();
    const marginTextSize = 9;
    const duration = minutes => Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm';
    const font = (size, bold) => (bold ? 'bold ' : '') + size + 'px ' + reportFont;

    const rows = records.map(record => {
      const { morningIn = record.in, lunchOut, lunchReturn, eveningOut = record.out } = record.punches ?? {};
      const start = Shift.parseTime(morningIn) === null ? '' : morningIn;
      const end = Shift.parseTime(eveningOut) === null ? '' : eveningOut;
      const punches = [start && 'In ' + start, lunchOut && 'Lunch out ' + lunchOut,
        lunchReturn && 'Lunch return ' + lunchReturn, end && 'Out ' + end].filter(Boolean);
      const complete = Boolean(start && end && record.entryStatus !== 'Draft · Check punches');
      // Scheduled holidays do not use leave, matching the balances and Statistics.
      const leave = record.kind === 'daily' && !Shift.calendarHoliday(record.date, prefs.workdays) ? Shift.leaveDays(record) : 0;
      const labels = pdfStatuses(record, prefs, punches.length > 0, complete);
      const code = leaveCodes.get(record.leaveType) ?? 'NA';
      if (leave) labels.push([code, '#693291']);
      return { record, punches, complete, labels, leave, code };
    });
    const leaveDays = new Map([...leaveCodes.values()].map(code => [code, 0]));
    let worked = 0, overtime = 0, completed = 0, unpunched = 0, incomplete = 0, holidays = 0, weekly = 0;
    let firstDate = records[0].date, lastDate = records[0].date;
    for (const { record, punches, complete, leave, code } of rows) {
      if (record.date < firstDate) firstDate = record.date;
      if (record.date > lastDate) lastDate = record.date;
      if (record.kind === 'weekly') weekly++;
      if (leave) leaveDays.set(code, leaveDays.get(code) + leave);
      if (record.kind === 'weekly' || (leave && record.mode === 'leave')) continue;
      if (Shift.isDayOff(record.mode) || (Shift.isSaturday(record.mode) && !punches.length)) holidays++;
      else if (!punches.length) unpunched++;
      else if (!complete) incomplete++;
      else {
        completed++;
        worked += Math.max(0, record.totalMinutes || 0);
        overtime += Math.max(0, record.extraMinutes || 0);
      }
    }

    let page, y;
    let continuedDate;
    function text(value, x, baseline, { size = 11, bold = false, color = muted, align = 'left' } = {}) {
      page.push(() => {
        ctx.font = font(size, bold);
        ctx.fillStyle = color;
        ctx.textAlign = /** @type {CanvasTextAlign} */ (align);
        const line = String(value);
        ctx.fillText(line, x, baseline);
        const shift = align === 'center' ? .5 : align === 'right' ? 1 : 0;
        searchable += textLayer.draw(ctx, line, x - ctx.measureText(line).width * shift, baseline, size, pageHeight);
      });
    }
    function rectangle(x, top, width, height, color) {
      page.push(() => {
        ctx.fillStyle = color;
        ctx.fillRect(x, top, width, height);
      });
    }
    function wrap(value, width, { size = 11, bold = false } = {}) {
      ctx.font = font(size, bold);
      const lines = [];
      for (const paragraph of String(value).split(/\r?\n/)) {
        let row = '';
        for (const word of paragraph.split(/\s+/).filter(Boolean)) {
          const next = row ? row + ' ' + word : word;
          if (ctx.measureText(next).width <= width) { row = next; continue; }
          if (row) lines.push(row);
          row = '';
          for (const char of word) {
            if (row && ctx.measureText(row + char).width > width) { lines.push(row); row = ''; }
            row += char;
          }
        }
        lines.push(row);
      }
      return lines;
    }
    function startPage(title, top, size) {
      page = [];
      pages.push(page);
      text(title, pageWidth / 2, top, { size, bold: true, color: ink, align: 'center' });
      const divider = top + (meta.employeeId ? 24 : 13);
      if (meta.employeeId) {
        text('Employee ID: ' + meta.employeeId, pageWidth - margin, top + 16, { size: marginTextSize, align: 'right' });
      }
      rectangle(margin, divider, lineWidth, 1, accent);
      y = divider + 22;
    }
    function recordLine(value, options = {}) {
      for (const row of wrap(value, lineWidth, options)) {
        ensureRoom(18);
        text(row, margin, y, options);
        y += 17;
      }
    }
    function ensureRoom(height) {
      if (y + height <= 775) return;
      startPage('Attendance details', 64, 23);
      if (continuedDate) recordLine(continuedDate + ' · continued', { bold: true, color: ink });
    }
    function statusLine(labels) {
      ctx.font = font(11, true);
      let x = margin;
      for (const [label, color] of labels) {
        const width = ctx.measureText(label).width;
        if (x + width > pageWidth - margin) { y += 17; x = margin; }
        ensureRoom(18);
        text(label, x, y, { bold: true, color });
        x += width + 13;
      }
      y += 17;
    }
    function labeledValue(label, value) {
      text(label, margin, y, { bold: true, color: ink });
      for (const row of wrap(value || '—', lineWidth - 100)) {
        text(row, margin + 100, y);
        y += 16;
      }
    }
    function section(label) {
      text(label, margin, y, { size: 14, bold: true, color: accent });
      y += 21;
    }

    await progress(12, 'Laying out timesheet pages…');
    startPage('Punchly Timesheet', 65, 20);
    section('Profile details');
    labeledValue('Name', meta.profileName);
    for (const [field, label] of employeeFields) {
      if (field !== 'employeeId') labeledValue(label, meta[field]);
    }

    y += 16;
    section('Report selection');
    if (scope) labeledValue('Filters', scope);
    labeledValue('Dates included', firstDate === lastDate ? firstDate : firstDate + ' to ' + lastDate);
    labeledValue('Exported', Audit.format(meta.exportedAt) + ' (' + meta.timeZone + ')');

    y += 16;
    section('Attendance summary');
    const totals = [
      ['Total worked', duration(worked)], ['Overtime', duration(overtime)], ['Completed shifts', completed],
      ['Incomplete shifts', incomplete], ['No punch', unpunched], ['Holidays', holidays]
    ];
    const column = lineWidth / 3;
    totals.forEach(([label, value], index) => {
      const x = margin + (index % 3) * column;
      const top = y + Math.floor(index / 3) * 51;
      rectangle(x, top, column - 7, 44, '#f1eef9');
      text(label, x + 10, top + 14);
      text(value, x + 10, top + 34, { size: 17, bold: true, color: ink });
    });
    y += 113;
    text(records.length + ' records in this export' + (weekly ? ' · ' + weekly + ' archived weekly reports' : ''), margin, y);
    text('Work and overtime totals cover completed daily shifts.', margin, y + 16);
    y += 47;
    section('Leave in this selection');
    for (const [type, code] of leaveCodes) {
      const days = leaveDays.get(code);
      labeledValue(code, LeaveBalances.categoryLabel(type) + ' · ' + days + (days === 1 ? ' day' : ' days'));
    }

    startPage('Attendance details', 64, 23);
    for (const [index, { record, punches, labels }] of rows.entries()) {
      continuedDate = undefined;
      ensureRoom(85);
      const title = record.title || (record.kind === 'weekly' ? 'Weekly report' : Shift.label(record.mode));
      recordLine(record.date + '  ·  ' + title, { size: 13, bold: true, color: ink });
      continuedDate = record.date;
      statusLine(labels);
      if (punches.length || record.kind === 'weekly') {
        recordLine(['Worked ' + duration(Math.max(0, record.totalMinutes || 0)), ...punches].join('  ·  '));
      }
      for (const row of record.schedule || []) {
        if (row.from || row.to) {
          const pause = row.break || row.breakDeduction;
          recordLine(row.day + ': ' + (row.from || '—') + ' to ' + (row.to || '—') + (pause ? ' · Break ' + pause : ''));
        }
      }
      if (record.notes) recordLine('User notes: ' + record.notes);
      if (includeLogs && record.audit?.events.length) {
        recordLine('Change log', { bold: true, color: ink });
        for (const [eventIndex, event] of record.audit.events.entries()) {
          recordLine(Audit.format(event.at) + ' · ' + event.changes.map(Audit.describe).join(' · '));
          if ((eventIndex + 1) % 16 === 0) await progress(12 + 52 * index / records.length, 'Laying out timesheet pages…');
        }
      }
      rectangle(margin, y - 3, lineWidth, .5, '#e1ddeb');
      y += 17;
      if ((index + 1) % 8 === 0 || index + 1 === records.length) {
        await progress(12 + 52 * (index + 1) / records.length, 'Laying out timesheet pages…');
      }
    }

    const images = [];
    for (const [index, content] of pages.entries()) {
      page = content;
      rectangle(margin, 788, lineWidth, .5, accent);
      text('Punchly v' + meta.appVersion, margin, 805, { size: marginTextSize });
      text('Page ' + (index + 1) + ' of ' + pages.length, pageWidth - margin, 805, { size: marginTextSize, align: 'right' });
      text(meta.reportSource, margin, 818, { size: marginTextSize });
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, pageWidth, pageHeight);
      searchable = '';
      content.forEach(draw => draw());
      images.push({ ...await pdfPageImage(canvas), text: searchable });
      await progress(64 + 31 * (index + 1) / pages.length, 'Rendering high-resolution pages…');
    }
    await progress(96, 'Assembling the PDF…');
    return pdfBlob(images, canvas.width, canvas.height, textLayer);
  }

  window.exportVisiblePDF = async (deliver = deliverFile, signal, progress = noProgress, selection) => {
    const includeLogs = includeChangeLogs();
    const profile = await chooseProfile();
    if (!profile) return;
    const respond = UiSounds.feedback();
    try {
      await progress(5, 'Collecting records and unpunched workdays…');
      const records = visibleRecords(true, selection);
      if (!records.length) return;
      const pdf = await pdfTimesheet(records, metadata(profile), includeLogs, progress, selection?.scope);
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
    const backup = PunchlyStorage.exportBackup();
    const data = { ...backup, settings: { ...backup.settings, ...profile }, ...metadata(profile) };
    PunchlyStorage.validateBackup(data);
    const content = JSON.stringify(data);
    if (new Blob([content]).size > BackupCrypto.maxBytes) {
      throw new Error('Backup exceeds the 10 MB restore limit. Export reports for safekeeping and reduce the profile photo size before retrying.');
    }
    return content;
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
      recorded = PunchlyStorage.markBackup();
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
    const content = backupContent(PunchlyStorage.profileDetails(PunchlyStorage.getSettings()));
    return { content, name: filename('automatic-backup', 'json') };
  };
  window.downloadRecoveryData = async () => {
    try {
      const delivered = await ExportDelivery.prepareReport(async (deliver, signal, progress) => {
        await progress(25, 'Preparing preserved records…');
        return deliver(JSON.stringify(PunchlyStorage.recoveryData(), null, 2), filename('recovery', 'json'), 'application/json');
      });
      if (delivered) {
        window.showPunchlyToast?.('Recovery data export started. Keep this file private.');
      }
      return Boolean(delivered);
    } catch (error) { window.showPunchlyToast?.('Could not export recovery data.', 'export.recovery.error'); return false; }
  };
  window.downloadPunchlySettings = async () => {
    const profile = await chooseProfile();
    if (!profile) return;
    try {
      const delivered = await ExportDelivery.prepareReport(async (deliver, signal, progress) => {
        await progress(25, 'Preparing saved preferences…');
        return deliver(JSON.stringify({ format: 'punchly-settings', version: 1, ...metadata(profile), settings: PunchlyStorage.getSettings() },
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
        PunchlyStorage.validateBackup(backup);
      } else if (file.size > BackupCrypto.maxBytes) throw new Error('Choose a Punchly JSON file of up to 10 MB.');
      if (backup?.format === 'punchly-settings') {
        if (!confirm('Apply these Punchly preferences? Your punches and time reports will be kept.')) return false;
        PunchlyStorage.importSettings(backup);
        window.dispatchEvent(new CustomEvent('punchly:settings-imported'));
        notify('Settings imported.');
        respond('import.settings.success');
        return true;
      }
      const mode = await chooseRestoreMode(PunchlyStorage.previewBackup(backup), respond);
      if (mode !== 'merge' && mode !== 'replace') { respond('import.cancel'); return false; }
      const count = PunchlyStorage.importBackup(backup, mode === 'merge');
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
      if (PunchlyStorage.diagnostics) window.dispatchEvent(new Event('punchly:storage-diagnostics'));
    }
  };
})();
