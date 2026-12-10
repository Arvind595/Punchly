// The release generator keeps these imports in sync with the deployed files.
importScripts('../vendor/xlsx-0.20.3.mini.js?v=0cb353f830d7', './export-workbook.js?v=4c99475fa260');

self.onmessage = ({ data }) => {
  try {
    const bytes = writePunchlyWorkbook(XLSX, data);
    self.postMessage({ bytes }, bytes instanceof ArrayBuffer ? [bytes] : []);
  } catch {
    self.postMessage({ error: true });
  }
};
