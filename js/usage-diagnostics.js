const UsageDiagnostics = (() => {
  const unavailable = 'Unavailable in this browser';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });

  function bytesLabel(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return unavailable;
    let unit = 0;
    while (bytes >= 1000 && unit < units.length - 1) {
      bytes /= 1000;
      unit++;
    }
    return `${number.format(bytes)} ${units[unit]}`;
  }

  function connect() {
    const byId = /** @type {Document['getElementById']} */ (id => document.getElementById(id));
    const settingsView = byId('settings-view');
    const about = byId('aboutHeading').closest('details');
    const backups = byId('dataHeading').closest('details');
    const isOpen = details => !document.hidden && !settingsView.hidden && details.open;
    const show = (id, value) => {
      const element = byId(id);
      if (element.textContent !== value) element.textContent = value;
    };
    let device;
    let storageRequest;
    let startedAt = null;
    let foregroundMs = 0;
    let longTaskMs = 0;
    let memorySum = 0;
    let memorySamples = 0;
    let ticker;

    function recordTasks(entries) {
      for (const entry of entries) {
        if (entry.name === 'self') longTaskMs += entry.duration;
      }
    }
    const observer = typeof PerformanceObserver === 'function' && PerformanceObserver.supportedEntryTypes?.includes('longtask')
      ? new PerformanceObserver(list => recordTasks(list.getEntries())) : null;

    function renderUsage() {
      if (!isOpen(about)) return;
      const elapsed = foregroundMs + (startedAt === null ? 0 : performance.now() - startedAt);
      show('diagnosticMemory', memorySamples ? bytesLabel(memorySum / memorySamples) : unavailable);
      show('diagnosticCpu', !observer ? unavailable : elapsed < 1000 ? 'Measuring…' : percent.format(Math.min(1, longTaskMs / elapsed)));
    }

    function refreshStorage() {
      show('savedDataUsage', bytesLabel(PunchlyStorage.localUsageBytes()));
      if (storageRequest) return;
      storageRequest = Promise.resolve().then(() => navigator.storage?.estimate?.())
        .then(estimate => show('siteStorageUsage', bytesLabel(estimate?.usage)), () => show('siteStorageUsage', unavailable))
        .finally(() => { storageRequest = null; });
    }

    function refreshPanels() {
      if (isOpen(backups)) refreshStorage();
      if (!isOpen(about)) return;
      device ??= Setup.defaultProfileName().then(value => show('diagnosticDevice', value), () => show('diagnosticDevice', unavailable));
      renderUsage();
    }

    function sample() {
      const heap = performance.memory?.usedJSHeapSize;
      if (Number.isFinite(heap) && heap > 0) {
        memorySum += heap;
        memorySamples++;
      }
      refreshPanels();
    }

    function followVisibility() {
      if (document.hidden && startedAt !== null) {
        if (observer) {
          recordTasks(observer.takeRecords());
          observer.disconnect();
        }
        foregroundMs += performance.now() - startedAt;
        startedAt = null;
        clearInterval(ticker);
      } else if (!document.hidden && startedAt === null) {
        startedAt = performance.now();
        observer?.observe({ type: 'longtask' });
        sample();
        ticker = setInterval(sample, 5000);
      }
    }

    document.addEventListener('visibilitychange', followVisibility);
    window.addEventListener('punchly:settings-opened', refreshPanels);
    window.addEventListener('punchly:backup-imported', refreshPanels);
    window.addEventListener('punchly:settings-imported', refreshPanels);
    window.addEventListener('storage', refreshPanels);
    backups.addEventListener('toggle', refreshPanels);
    about.addEventListener('toggle', refreshPanels);
    followVisibility();
  }

  return { connect };
})();
