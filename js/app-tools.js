const AppTools = (() => {
  const byId = /** @type {Document['getElementById']} */ (id => document.getElementById(id));

  function modal(id, onClose, sound = true) {
    const dialog = /** @type {HTMLDialogElement} */ (byId(id));
    let previous;
    function finish() {
      previous?.focus();
      onClose?.();
    }
    function close() {
      if (dialog.close) dialog.close();
      else {
        dialog.removeAttribute('open');
        finish();
      }
    }
    function dismiss() {
      close();
      if (sound) UiSounds.play('dialog.close');
    }
    dialog.querySelector('[data-close]')?.addEventListener('click', dismiss);
    dialog.addEventListener('close', finish);
    dialog.addEventListener('keydown', event => {
      if (!dialog.showModal && event.key === 'Escape') dismiss();
    });
    dialog.addEventListener('cancel', () => { if (sound) UiSounds.play('dialog.close'); });
    return {
      close,
      open(withSound = sound) {
        if (dialog.hasAttribute('open')) return;
        previous = document.activeElement;
        if (dialog.showModal) dialog.showModal();
        else {
          dialog.setAttribute('open', '');
          dialog.querySelector('button, input, a')?.focus();
        }
        if (withSound) UiSounds.play('dialog.open');
      }
    };
  }

  function finishStartup() {
    byId('startupNotice').hidden = true;
    byId('startupScreen').hidden = true;
    document.documentElement.removeAttribute('data-app-starting');
  }

  function connectUpdates(version, notify, build = '') {
    const status = byId('connectionStatus');
    const button = byId('refreshPage');
    const notice = byId('updateReady');
    const message = byId('updateReadyMessage');
    const reload = byId('applyUpdate');
    const interval = 15 * 60000;
    const localFile = location.protocol === 'file:';
    const registration = 'serviceWorker' in navigator && window.isSecureContext && !localFile ?
      navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' }).catch(() => null) :
      Promise.resolve(null);
    let checkedAt = -Infinity;
    let request;
    let available;

    function display(state) {
      status.dataset.state = state;
      status.textContent = { checking: 'Checking connection…', online: 'Connected', offline: 'Offline' }[state];
    }

    function workerMatches(controller, next) {
      return new Promise(resolve => {
        const channel = new MessageChannel();
        function finish(release) {
          clearTimeout(timeout);
          channel.port1.close();
          resolve(next.build ? release?.version === next.version && release.build === next.build :
            release >= next.version);
        }
        const timeout = setTimeout(() => finish(null), 2000);
        channel.port1.onmessage = event => finish(event.data);
        controller.postMessage({ type: next.build ? 'punchly-build' : 'punchly-release' }, [channel.port2]);
      });
    }

    async function loadWorker(worker, next) {
      const manager = navigator.serviceWorker;
      if (!manager?.controller) return true;
      if (!worker) return false;
      const controller = manager.controller;
      if (await workerMatches(controller, next)) return true;
      let changed;
      let timeout;
      const ready = new Promise(resolve => {
        changed = () => resolve(manager.controller !== controller);
        manager.addEventListener('controllerchange', changed);
        timeout = setTimeout(() => resolve(false), 10000);
      });
      try {
        await worker.update();
        if (manager.controller !== controller ||
            ((worker.installing || worker.waiting || worker.active !== controller) && await ready)) {
          return await workerMatches(manager.controller, next);
        }
        return false;
      } catch {
        return false;
      } finally {
        clearTimeout(timeout);
        manager.removeEventListener('controllerchange', changed);
      }
    }

    async function check(manual = false) {
      if (request) return;
      if (!navigator.onLine) {
        display('offline');
        if (manual) notify('Offline. Your saved punches are available.');
        return 'offline';
      }
      if (localFile) {
        display('online');
        if (manual) notify('This is a local copy. Open the hosted app to check for updates.');
        return 'local';
      }
      checkedAt = Date.now();
      button.setAttribute('aria-busy', 'true');
      request = new AbortController();
      const timeout = setTimeout(() => request.abort(), 5000);
      try {
        const response = await fetch('version.json', { cache: 'no-cache', signal: request.signal });
        if (!response.ok) throw new Error('Punchly could not reach the app.');
        const { version: next, build: digest } = await response.json();
        if (digest !== undefined && (typeof digest !== 'string' || !/^[a-f0-9]{12}$/.test(digest))) throw new Error('Invalid build ID.');
        if (!Number.isSafeInteger(next) || next < 1) throw new Error('The response was not Punchly.');
        display('online');
        const hotfix = next === Number(version) && digest && build && digest !== build;
        available = next > Number(version) || hotfix ? { version: next, build: digest } : null;
        if (available) message.textContent = `Punchly v${next} is ready.`;
        notice.hidden = !available;
        if (available) return 'ready';
        if (manual) notify('Punchly is up to date.');
        return 'current';
      } catch (error) {
        display('offline');
        if (manual) notify('Offline. Punchly could not reach its update server.');
        return 'offline';
      } finally {
        clearTimeout(timeout);
        request = null;
        button.removeAttribute('aria-busy');
      }
    }

    function onReturn() {
      if (!document.hidden && Date.now() - checkedAt >= interval) check();
    }
    reload.addEventListener('click', async () => {
      if (!available || reload.disabled) return;
      const next = available;
      reload.disabled = true;
      try {
        if (!await loadWorker(await registration, next)) {
          notify('The update is still preparing. Try Reload again in a moment.');
          return;
        }
        if (document.querySelector('dialog[open]')) {
          notify('Finish the open dialog before reloading.');
          return;
        }
        try { sessionStorage.setItem(`punchly-update-${version}`, String(next.version)); } catch { /* optional */ }
        location.reload();
      } catch {
        notify('Could not prepare the update. Try Reload again.');
      } finally {
        reload.disabled = false;
      }
    });
    button.addEventListener('click', () => check(true));
    window.addEventListener('online', async () => {
      const wasOffline = status.dataset.state === 'offline';
      const respond = UiSounds.feedback();
      const result = await check();
      if (wasOffline && (result === 'current' || result === 'local' || result === 'ready')) respond('connection.online');
    });
    window.addEventListener('offline', () => {
      request?.abort();
      const wasOnline = status.dataset.state === 'online';
      display('offline');
      if (wasOnline) UiSounds.play('connection.offline');
    });
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('pageshow', onReturn);
    window.addEventListener('focus', onReturn);
    setInterval(onReturn, interval);
    display('checking');
    return check();
  }

  function releaseHighlights() {
    try { return JSON.parse(byId('bundledReleaseHighlights').textContent); }
    catch { return {}; }
  }

  async function showReleaseNotice(version, returning) {
    const key = 'punchly_seen_release';
    const seenRelease = () => {
      try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; }
    };
    const seen = seenRelease();
    if (seen >= Number(version)) return;

    let previous = seen || 0;
    if (!previous) {
      try {
        for (let i = 0; i < sessionStorage.length; i++) {
          const name = sessionStorage.key(i);
          const match = /^punchly-update-(\d+)$/.exec(name);
          if (match && sessionStorage.getItem(name) === String(version)) previous = Math.max(previous, Number(match[1]));
        }
      } catch { /* optional */ }
    }
    if (!previous && returning) {
      try {
        const versions = (await caches.keys()).map(name => Number(/^punchly-static-v(\d+)-/.exec(name)?.[1]));
        previous = Math.max(0, ...versions.filter(value => value < Number(version)));
      } catch { /* optional */ }
    }

    function acknowledge() {
      try { localStorage.setItem(key, String(Math.max(seenRelease(), Number(version)))); } catch { /* optional */ }
    }
    if (!returning || previous >= Number(version)) { acknowledge(); return; }

    const highlights = releaseHighlights();
    byId('releaseTransition').textContent = `${previous ? `V${previous}` : 'Previous version'} → V${version}`;
    const notes = byId('releaseNoticeNotes');
    notes.replaceChildren();
    const heading = document.createElement('h3');
    heading.textContent = `What’s new in v${version}`;
    notes.append(heading);
    const entries = highlights[version];
    const list = document.createElement(entries?.length ? 'ul' : 'p');
    if (entries?.length) {
      for (const value of entries) {
        const item = document.createElement('li');
        item.textContent = value;
        list.append(item);
      }
    } else list.textContent = 'See the full release history on GitHub.';
    notes.append(list);
    byId('releaseReadMore').href = `https://github.com/Arvind595/Punchly/blob/main/CHANGELOG.md#v${version}`;
    modal('releaseNoticeDialog', acknowledge, false).open(false);
  }

  function connectStorageProtection() {
    const manager = navigator.storage;
    const status = byId('storageProtectionStatus');
    const button = byId('requestStorageProtection');
    const available = window.isSecureContext && location.protocol !== 'file:' && typeof manager?.persist === 'function';
    let persistent = false;
    let requesting = false;
    let tried = false;

    function display() {
      button.hidden = !available || persistent;
      button.disabled = requesting;
      status.textContent = persistent ? 'Persistent storage is enabled for Punchly in this browser.' :
        requesting ? 'Requesting persistent storage…' :
        available ? (tried ? 'The browser is using best-effort storage. Keep regular backups.' : 'Punchly can ask the browser to keep its data when space runs low.') :
        'Storage protection is unavailable here. Use the hosted app and keep regular backups.';
    }

    async function request() {
      if (!available || persistent || requesting) return;
      tried = requesting = true;
      display();
      try { persistent = await manager.persist(); } catch { /* Browser permission remains unchanged. */ }
      requesting = false;
      display();
    }

    if (available && typeof manager.persisted === 'function') {
      Promise.resolve().then(() => manager.persisted()).then(result => {
        if (!tried) persistent = result;
        display();
      }).catch(() => {});
    }
    button.addEventListener('click', request);
    display();
  }

  function connectInvite(notify) {
    const dialog = modal('inviteDialog');
    const link = byId('inviteLink');
    const url = 'https://arvind595.github.io/Punchly/';
    async function invite() {
      if (navigator.share) {
        try {
          await navigator.share({ title: 'Punchly', text: 'Try Punchly, a private time tracker.', url });
          return;
        } catch (error) {
          if (error.name === 'AbortError') return;
        }
      }
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(url);
        notify('Install link copied. Share it with a friend.');
      } catch (error) {
        dialog.open();
        link.focus();
        link.select();
      }
    }
    byId('inviteFriend').addEventListener('click', invite);
    byId('headerInvite').addEventListener('click', invite);
  }

  function connectHelp(version) {
    const help = modal('helpDialog');
    const roadmap = releaseHighlights().roadmap;
    const upcoming = Array.isArray(roadmap) ? roadmap.filter(value => typeof value === 'string' && value.trim()) : [];
    for (const id of ['helpRoadmap', 'settingsRoadmap']) {
      const items = upcoming.map(value => {
        const item = document.createElement('li'); item.textContent = value; return item;
      });
      byId(`${id}List`).replaceChildren(...items);
      byId(id).hidden = !items.length;
    }
    byId('openHelp').addEventListener('click', () => help.open());
    byId('settingsHelp').addEventListener('click', () => help.open());
    const support = modal('supportDialog');
    const heading = byId('reportHeading');
    const message = byId('reportMessage');
    const include = byId('reportDiagnostics');
    const preview = byId('reportPreview');
    const email = byId('openReportEmail');
    let subject;
    let device = '';
    let selection = 0;

    function updateEmail() {
      const body = [message.value.trim(), include.checked && device].filter(Boolean).join('\n\n');
      email.href = `mailto:arvindne555@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    }

    document.querySelectorAll('[data-support]').forEach(button => button.addEventListener('click', () => {
      selection++;
      const issue = button.dataset.support === 'issue';
      subject = issue ? 'Punchly bug report' : 'Punchly feature request';
      heading.textContent = issue ? 'Report an issue' : 'Request a feature';
      message.placeholder = issue ? 'What happened? How can it be reproduced?' : 'What would you like to do in Punchly?';
      message.value = '';
      device = '';
      include.checked = false;
      preview.hidden = true;
      updateEmail();
      support.open();
    }));
    message.addEventListener('input', updateEmail);
    include.addEventListener('change', async () => {
      const current = ++selection;
      preview.hidden = !include.checked;
      if (!include.checked) { updateEmail(); return; }
      const userAgent = navigator.userAgentData;
      const lines = [
        `Punchly v${version} · ${document.documentElement.dataset.layout} layout`,
        `Browser: ${navigator.userAgent}`,
        `Viewport: ${innerWidth} × ${innerHeight} CSS pixels, DPR ${devicePixelRatio}`,
        `Screen: ${screen.width} × ${screen.height} CSS pixels`,
        `Language: ${navigator.language}`,
        `Standalone: ${matchMedia('(display-mode: standalone)').matches || navigator.standalone === true}`,
        `Connection: ${byId('connectionStatus').textContent}`
      ];
      if (userAgent?.platform) lines.push(`Platform: ${userAgent.platform}`);
      device = lines.join('\n');
      preview.textContent = device;
      updateEmail();
      try {
        const details = await userAgent?.getHighEntropyValues?.(['model', 'platformVersion']);
        if (current !== selection || !include.checked || !details) return;
        if (details.model) lines.push(`Device model: ${details.model}`);
        if (details.platformVersion) lines.push(`OS version: ${details.platformVersion}`);
        device = lines.join('\n');
        preview.textContent = device;
        updateEmail();
      } catch (error) { /* optional browser hints */ }
    });
  }

  async function validatePhotoFile(file) {
    const types = ['image/jpeg', 'image/png', 'image/webp'];
    if (!types.includes(file.type)) throw new Error('Choose a JPEG, PNG, or WebP image.');
    if (!file.size || file.size > 5 * 1024 * 1024) throw new Error('Choose an image of up to 5 MB.');
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const jpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => header[index] === byte);
    const webp = String.fromCharCode(...header.slice(0, 4)) === 'RIFF' && String.fromCharCode(...header.slice(8, 12)) === 'WEBP';
    if (!(file.type === 'image/jpeg' && jpeg || file.type === 'image/png' && png || file.type === 'image/webp' && webp)) {
      throw new Error('The image file does not match its format.');
    }
  }

  // The largest avatar is 50 CSS pixels. Store a 2x thumbnail with a 6 KiB data URL budget.
  const photoSize = 100;
  const photoBudget = 6 * 1024;

  function encodePhoto(source, left, top, side) {
    const thumbnail = document.createElement('canvas');
    const context = thumbnail.getContext('2d');
    for (const size of [Math.min(photoSize, side), 80, 64]) {
      thumbnail.width = thumbnail.height = Math.max(1, Math.floor(Math.min(size, side)));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, thumbnail.width, thumbnail.height);
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, left, top, side, side, 0, 0, thumbnail.width, thumbnail.height);
      for (const quality of [.8, .65, .5, .35]) {
        const photo = thumbnail.toDataURL('image/jpeg', quality);
        if (photo.startsWith('data:image/jpeg;base64,') && photo.length <= photoBudget) return photo;
      }
    }
    throw new Error('This browser could not create a small profile photo.');
  }

  async function compactSavedPhoto(photo) {
    const image = new Image();
    image.src = photo;
    await image.decode();
    if (image.naturalWidth <= photoSize && image.naturalHeight <= photoSize && photo.length <= photoBudget) return photo;
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const compact = encodePhoto(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side);
    return compact.length < photo.length ? compact : photo;
  }

  function connectPhoto(onCrop, notify) {
    const crop = modal('photoDialog');
    const fileInput = byId('profilePhotoFile');
    const canvas = byId('photoCrop');
    const zoom = byId('photoZoom');
    const x = byId('photoX');
    const y = byId('photoY');
    const size = canvas.width;
    let image;
    let selection = 0;

    function render() {
      const context = canvas.getContext('2d');
      const side = Math.min(image.naturalWidth, image.naturalHeight) * 100 / Number(zoom.value);
      x.disabled = image.naturalWidth === side;
      y.disabled = image.naturalHeight === side;
      const left = (image.naturalWidth - side) * Number(x.value) / 100;
      const top = (image.naturalHeight - side) * Number(y.value) / 100;
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, size, size);
      context.drawImage(image, left, top, side, side, 0, 0, size, size);
    }

    byId('profilePhotoChoose').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      const current = ++selection;
      const respond = UiSounds.feedback();
      try { await validatePhotoFile(file); }
      catch (error) { if (current === selection) { notify(error.message || 'Could not read this image.'); respond('photo.error'); } return; }
      if (current !== selection) return;
      const url = URL.createObjectURL(file);
      const next = new Image();
      next.onload = () => {
        URL.revokeObjectURL(url);
        if (current !== selection) return;
        if (!next.naturalWidth || !next.naturalHeight || next.naturalWidth > 8192 || next.naturalHeight > 8192 || next.naturalWidth * next.naturalHeight > 16000000) {
          notify('Image dimensions are too large. Choose an image up to 16 megapixels.');
          respond('photo.error');
          return;
        }
        image = next;
        zoom.value = '100';
        x.value = y.value = '50';
        render();
        crop.open(false);
        respond('photo.crop.open');
      };
      next.onerror = () => {
        URL.revokeObjectURL(url);
        if (current !== selection) return;
        notify('Choose a JPEG, PNG, or WebP image that this browser can open.');
        respond('photo.error');
      };
      next.src = url;
    });
    [zoom, x, y].forEach(input => input.addEventListener('input', render));
    byId('applyPhoto').addEventListener('click', () => {
      try {
        onCrop(encodePhoto(canvas, 0, 0, size));
        crop.close();
      } catch (error) {
        notify(error.message);
        UiSounds.play('photo.error');
      }
    });
  }

  function connectReset({ onProfileDeleted, onReset, disconnectFolder }) {
    const confirmDialog = modal('resetDialog');
    const dialog = byId('resetDialog');
    const form = byId('resetForm');
    const status = byId('resetStatus');
    const confirm = byId('confirmReset');
    const phrase = byId('resetPhrase');
    const finalActions = byId('resetFinalActions');
    const apply = byId('applyReset');
    const cancel = byId('cancelFullReset');
    let resetAll;

    function open(all) {
      resetAll = all;
      const recovery = all && PunchlyStorage.diagnostics().recovery;
      byId('resetBackupLabel').textContent = recovery ? 'Download recovery copy' : 'Export backup';
      const action = all ? 'Reset Punchly' : 'Delete profile';
      byId('resetHeading').textContent = action + '?';
      byId('resetDescription').textContent = all ?
        'This erases your profile, preferences, punches, drafts, reports, and change logs from this browser.' +
        (recovery ? ' Your pending recovery copy will also be erased. Download it first to keep it.' : '') :
        'This removes your name, employee details, and profile picture from this browser. Your punches, reports, and other preferences are kept.';
      byId('resetPhraseField').hidden = phrase.disabled = !all;
      phrase.value = '';
      confirm.textContent = all ? 'Continue' : action;
      status.hidden = true;
      confirm.disabled = false;
      apply.disabled = false;
      form.hidden = false;
      finalActions.hidden = true;
      confirmDialog.open();
    }

    function showWriteError(button) {
      status.textContent = 'Browser storage is unavailable. The changes could not be saved.';
      status.hidden = false;
      button.disabled = false;
      UiSounds.play('reset.error');
    }

    byId('deleteProfile').addEventListener('click', () => open(false));
    byId('resetApp').addEventListener('click', () => open(true));
    byId('resetBackup').addEventListener('click', async () => {
      try {
        const recovery = resetAll && PunchlyStorage.diagnostics().recovery;
        const downloaded = await (recovery ? window.downloadRecoveryData() : window.downloadBackup());
        if (!downloaded) return;
        status.textContent = 'Verify the backup is saved before continuing.';
      } catch (error) {
        status.textContent = 'The backup could not be exported.';
      }
      status.hidden = false;
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!dialog.hasAttribute('open') || form.hidden) return;
      if (resetAll) {
        if (phrase.value !== 'CONFIRM') return;
        byId('resetHeading').textContent = 'Reset Punchly now?';
        byId('resetDescription').textContent = 'Permanently erase Punchly’s records and settings from this browser?';
        status.hidden = true;
        form.hidden = true;
        finalActions.hidden = false;
        cancel.focus();
        return;
      }
      confirm.disabled = true;
      if (!PunchlyStorage.deleteProfile()) { showWriteError(confirm); return; }
      confirmDialog.close();
      onProfileDeleted();
      UiSounds.play('profile.delete');
    });
    cancel.addEventListener('click', () => {
      confirmDialog.close();
      UiSounds.play('reset.cancel');
    });
    apply.addEventListener('click', async () => {
      if (!dialog.hasAttribute('open') || !resetAll || finalActions.hidden || phrase.value !== 'CONFIRM') return;
      if (apply.disabled) return;
      apply.disabled = cancel.disabled = true;
      try {
        await disconnectFolder();
      } catch {
        status.textContent = 'Reset stopped. Could not disconnect the backup folder. Try again.';
        status.hidden = false;
        apply.disabled = false;
        return;
      } finally {
        cancel.disabled = false;
      }
      if (!dialog.hasAttribute('open') || finalActions.hidden || phrase.value !== 'CONFIRM') return;
      if (!PunchlyStorage.reset()) { showWriteError(apply); return; }
      confirmDialog.close();
      onReset();
    });
  }

  return { modal, finishStartup, connectUpdates, showReleaseNotice, connectStorageProtection, connectHelp, connectInvite, connectPhoto, validatePhotoFile, compactSavedPhoto, connectReset };
})();
