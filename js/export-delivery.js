const ExportDelivery = (() => {
  let controls;

  function connect() {
    const dialog = document.getElementById('exportDialog');
    const heading = document.getElementById('exportDialogHeading');
    const panes = [...dialog.querySelectorAll('[data-export-pane]')];
    const close = document.getElementById('closeExportDialog');
    const back = document.getElementById('backToExportFormats');
    const share = document.getElementById('shareExportFile');
    const download = document.getElementById('downloadExportFile');
    const status = document.getElementById('exportDeliveryStatus');
    const progressBar = document.getElementById('exportProgress');
    const percentage = document.getElementById('exportPercent');
    const progressStatus = document.getElementById('exportStatus');
    const headings = { format: 'Choose a format', prepare: 'Preparing your file', encryption: 'Encrypt this backup?',
      delivery: 'Your file is ready', done: 'Export started' };
    let stage, report, prepared, resolveChoice, sharing;
    let fromFormats = false;
    let closeValue = null;

    function settle(value) {
      const resolve = resolveChoice;
      resolveChoice = null;
      prepared = null;
      resolve?.(value);
    }
    function discardReport() {
      report?.abort();
      report = undefined;
    }
    function setProgress(value, message) {
      progressBar.value = value;
      percentage.textContent = `${value}%`;
      if (progressStatus.textContent !== message) progressStatus.textContent = message;
    }
    const modal = AppTools.modal('exportDialog', () => {
      // A native close event can arrive after the format chooser has reopened.
      if (dialog.hasAttribute('open')) return;
      discardReport();
      settle(closeValue);
      closeValue = null;
      stage = undefined;
      fromFormats = false;
      sharing = false;
    }, false);

    function show(step) {
      stage = step;
      heading.textContent = headings[step];
      back.hidden = !(fromFormats && step === 'delivery');
      close.setAttribute('aria-label', step === 'prepare' ? 'Cancel export' : 'Close export');
      dialog.dataset.exportStep = step;
      for (const pane of panes) pane.hidden = pane.dataset.exportPane !== step;
      modal.open(false);
      heading.focus();
    }

    function finish(choice) {
      document.getElementById('exportResult').textContent = choice === 'share'
        ? 'The file was handed to your device’s share sheet.' : 'Check your browser’s downloads for the file.';
      discardReport();
      show('done');
      settle(choice);
    }

    close.addEventListener('click', () => { if (!sharing) modal.close(); });
    dialog.addEventListener('cancel', event => { if (sharing) event.preventDefault(); });
    document.getElementById('finishExport').addEventListener('click', modal.close);
    back.addEventListener('click', () => {
      discardReport();
      settle(null);
      show('format');
    });
    download.addEventListener('click', () => {
      if (!prepared || sharing) return;
      try {
        const url = URL.createObjectURL(prepared.blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = prepared.name;
        link.hidden = true;
        document.body.append(link);
        try { link.click(); }
        finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
        finish('download');
      } catch {
        status.textContent = 'The download could not start. Try again.';
      }
    });
    share.addEventListener('click', async () => {
      if (!prepared?.shareData || sharing) return;
      sharing = close.disabled = back.disabled = download.disabled = share.disabled = true;
      status.textContent = '';
      try {
        await navigator.share(prepared.shareData);
        finish('share');
      } catch (error) {
        if (error?.name !== 'AbortError') status.textContent = 'The share sheet could not send this file. You can download it locally.';
      } finally {
        sharing = close.disabled = back.disabled = download.disabled = share.disabled = false;
        if (stage === 'delivery') share.focus();
      }
    });
    for (const button of dialog.querySelectorAll('[data-backup-encryption]')) {
      button.addEventListener('click', () => {
        closeValue = button.dataset.backupEncryption === 'on';
        modal.close();
      });
    }

    function offer(content, name, type) {
      if (dialog.hasAttribute('open') && stage !== 'prepare') return Promise.resolve(null);
      const blob = new Blob([content], { type });
      let shareData;
      if (typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && typeof File === 'function') {
        try {
          const files = [new File([blob], name, { type })];
          if (navigator.canShare({ files })) shareData = { files, title: name };
        } catch { /* A local download is available for every file. */ }
      }
      prepared = { blob, name, shareData };
      share.hidden = !shareData;
      document.getElementById('exportFilename').textContent = name;
      status.textContent = shareData ? '' : 'File sharing is unavailable for this file in this browser.';
      return new Promise(resolve => {
        resolveChoice = resolve;
        show('delivery');
      });
    }

    async function prepareReport(make) {
      if (dialog.hasAttribute('open') && stage !== 'format') return;
      fromFormats = stage === 'format';
      const current = report = new AbortController();
      let percent = 0;
      setProgress(percent, 'Getting export ready…');
      show('prepare');
      function checkActive() {
        if (!dialog.hasAttribute('open') || report !== current || current.signal.aborted) {
          current.abort();
          throw new Error('Export canceled');
        }
      }
      async function progress(value, message) {
        checkActive();
        percent = Math.max(percent, Math.min(100, Math.round(value)));
        setProgress(percent, message);
        // Return to the browser between batches so it can paint and handle Cancel.
        await new Promise(resolve => setTimeout(resolve, 0));
        checkActive();
      }
      try {
        return await make(async (...args) => {
          if (report !== current || current.signal.aborted) return null;
          await progress(100, 'File prepared.');
          return offer(...args);
        }, current.signal, progress);
      } catch (error) {
        if (!current.signal.aborted) throw error;
      } finally {
        if (report === current && stage === 'prepare') modal.close();
      }
    }

    return {
      offer,
      openReports() {
        if (dialog.hasAttribute('open')) return;
        discardReport();
        settle(null);
        show('format');
      },
      prepareReport,
      chooseEncryption(available) {
        if (dialog.hasAttribute('open')) return Promise.resolve(null);
        document.getElementById('encryptBackup').disabled = !available;
        document.getElementById('encryptionAvailability').hidden = available;
        return new Promise(resolve => {
          resolveChoice = resolve;
          show('encryption');
        });
      }
    };
  }

  const get = () => controls ??= connect();
  return {
    openReports: () => get().openReports(),
    prepareReport: make => get().prepareReport(make),
    offer: (content, name, type) => get().offer(content, name, type),
    chooseEncryption: available => get().chooseEncryption(available)
  };
})();
