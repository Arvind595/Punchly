importScripts('../vendor/xlsx-0.20.3.mini.js', 'export-workbook.js');

self.onmessage = ({ data }) => {
  try {
    const bytes = writePunchlyWorkbook(XLSX, data);
    self.postMessage({ bytes }, bytes instanceof ArrayBuffer ? [bytes] : []);
  } catch {
    self.postMessage({ error: true });
  }
};
