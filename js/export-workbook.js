function writePunchlyWorkbook(xlsx, { timesheetHeader, columns, rows, log }) {
  const sheet = xlsx.utils.aoa_to_sheet([...timesheetHeader, columns, ...rows]);
  rows.forEach(([date], index) => {
    if (typeof date === 'number') sheet[`A${timesheetHeader.length + index + 2}`].z = 'yyyy-mm-dd';
  });
  const range = xlsx.utils.decode_range(sheet['!ref']);
  range.s.r = timesheetHeader.length;
  sheet['!autofilter'] = { ref: xlsx.utils.encode_range(range) };
  sheet['!cols'] = columns.map((label, index) => ({ wch: Math.max([22, 28][index] ?? 14, label.length + 2) }));
  const workbook = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook, sheet, 'Timesheet');
  if (log) {
    const auditSheet = xlsx.utils.aoa_to_sheet(log);
    log.forEach(([date], index) => {
      if (index > 0 && typeof date === 'number') auditSheet[`A${index + 1}`].z = 'yyyy-mm-dd';
    });
    auditSheet['!autofilter'] = { ref: auditSheet['!ref'] };
    auditSheet['!cols'] = [14, 14, 24, 26, 20, 40, 40].map(wch => ({ wch }));
    xlsx.utils.book_append_sheet(workbook, auditSheet, 'Change log');
  }
  const data = xlsx.write(workbook, { bookType: 'xlsx', type: 'array' });
  // SheetJS CE writes its own default font. Both worksheets reference that font in styles.xml.
  const zip = xlsx.CFB.read(new Uint8Array(data), { type: 'array' });
  const styles = xlsx.CFB.find(zip, '/xl/styles.xml');
  const xml = new TextDecoder().decode(styles.content);
  const font = '<font><sz val="12"/><color theme="1"/><name val="Times New Roman"/><family val="1"/></font>';
  styles.content = new TextEncoder().encode(xml.replace(/<font>[^]*?<\/font>/, font));
  styles.size = styles.content.length;
  return xlsx.CFB.write(zip, { fileType: 'zip', type: 'array', compression: true });
}
