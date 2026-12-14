declare const UiSounds: typeof import('../node_modules/.cache/punchly/src/ui-sounds')
interface Window {
  showPunchlyToast(message: string, cue?: string, undo?: () => void): void
  getExportRecords(): any[]
  getPdfExportRecords(): any[]
  getVisibleHistory(): any[]
  getExportChartKind(): string
  getExportChartData(records: any[], range?: any): any
  downloadBackup(): Promise<boolean>
  downloadRecoveryData(): Promise<boolean>
  downloadPunchlySettings(): Promise<void>
  createFolderBackup(): { content: string, name: string }
  requestFolderBackupPassword(): Promise<string | undefined>
  importBackupFile(input: HTMLInputElement, notify?: (message: string) => void): Promise<boolean>
  exportCalendarFile(year: string, today: string, workdays: number[], weekends?: boolean): Promise<void>
  exportHolidayCalendar(year: string): Promise<void>
  exportVisibleCSV: ReportExport
  exportVisiblePDF: ReportExport
  exportVisibleExcel: ReportExport
  exportChartPNG: ReportExport
  XLSX?: any
}
type ReportExport = (deliver?: any, signal?: AbortSignal, progress?: any, selection?: any) => Promise<unknown>

interface Navigator {
  standalone?: boolean
  userAgentData?: {
    platform: string
    mobile: boolean
    getHighEntropyValues?(hints: string[]): Promise<{ model?: string, platformVersion?: string }>
  }
}
interface Performance { memory?: { usedJSHeapSize: number } }
interface Window {
  documentPictureInPicture?: { requestWindow(options: { width: number, height: number }): Promise<Window> }
}
interface WindowEventMap {
  'punchly:storage-error': CustomEvent<string>
}
interface HTMLFormControlsCollection {
  year: HTMLInputElement
  minimumLunch: HTMLInputElement
  theme: HTMLSelectElement
  displayName: HTMLInputElement
}

interface ParentNode {
  querySelector(selector: 'button, input, a' | '[aria-current]' | '[aria-selected="true"]' | '[aria-pressed="true"]'): HTMLElement
  querySelector(selector: 'button[value="merge"]'): HTMLButtonElement
  querySelectorAll(selector: '.tab-nav [role="tab"]' | '.btn-now' | '[data-support]' | '[data-backup-encryption]'): NodeListOf<HTMLButtonElement>
  querySelectorAll(selector: '.tab-pane' | '[data-attendance]' | '[data-export-pane]' | '.ui-icon[data-icon]' | '[data-lunch-punch]'): NodeListOf<HTMLElement>
  querySelectorAll(selector: '[data-setup-step]'): NodeListOf<HTMLFieldSetElement>
}
