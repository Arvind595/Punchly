const AppTools = (() => {
  const byId = id => document.getElementById(id);

  function modal(id, onClose, sound = true) {
    const dialog = byId(id);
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
      if (sound) UiSounds.play('close');
    }
    dialog.querySelector('[data-close]')?.addEventListener('click', dismiss);
    dialog.addEventListener('close', finish);
    dialog.addEventListener('keydown', event => {
      if (!dialog.showModal && event.key === 'Escape') dismiss();
    });
    dialog.addEventListener('cancel', () => { if (sound) UiSounds.play('close'); });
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
        if (withSound) UiSounds.play('open');
      }
    };
  }

  function connectStartup(version) {
    const screen = byId('startupScreen');
    const profile = byId('startupProfile');
    const update = byId('startupUpdate');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const minVisible = reducedMotion ? 0 : 600;
    byId('startupVersion').textContent = `v${version}`;

    function profileReady(displayName) {
      profile.textContent = displayName ? `Profile ready · ${displayName}` : 'Local profile ready';
      profile.dataset.state = 'done';
      update.dataset.state = 'active';
      update.hidden = false;
    }

    function finish(initialUpdate, onReveal) {
      function revealApp() {
        byId('startupNotice').hidden = true;
        screen.hidden = true;
        document.documentElement.removeAttribute('data-app-starting');
        onReveal?.();
      }

      // Continue checking in the background if the update server is slow.
      const deadline = window.setTimeout(revealApp, 1200);
      initialUpdate.then(result => {
        if (screen.hidden) return;
        if (result === 'updating') {
          update.textContent = 'Opening the updated version…';
          return;
        }
        update.textContent = {
          current: 'Latest version checked',
          offline: 'Opening offline',
          local: 'Opening local copy'
        }[result] || 'Opening Punchly';
        update.dataset.state = result === 'offline' ? 'offline' : 'done';
        window.clearTimeout(deadline);
        const elapsed = performance.now() - Number(screen.dataset.startedAt);
        window.setTimeout(revealApp, Math.max(0, minVisible - elapsed));
      });
    }

    return { profileReady, finish };
  }

  function connectUpdates(version, dateKey, notify) {
    const status = byId('connectionStatus');
    const button = byId('refreshPage');
    const localFile = location.protocol === 'file:';
    const registration = 'serviceWorker' in navigator && window.isSecureContext && !localFile ?
      navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' }).catch(() => null) :
      Promise.resolve(null);
    let checkedDay;
    let pending;
    let request;
    let triedRelease;

    function display(state) {
      status.dataset.state = state;
      status.textContent = { checking: 'Checking connection…', online: 'Connected', offline: 'Offline' }[state];
    }

    async function loadWorker(worker, controller) {
      const manager = navigator.serviceWorker;
      if (!controller || manager.controller !== controller) return true;
      if (!worker) return false;
      let changed;
      let timeout;
      const ready = new Promise(resolve => {
        changed = () => resolve(manager.controller !== controller);
        manager.addEventListener('controllerchange', changed);
        timeout = setTimeout(() => resolve(false), 10000);
      });
      try {
        await worker.update();
        if (manager.controller !== controller) return true;
        if (worker.installing || worker.waiting || worker.active !== controller) return await ready;
        return false;
      } catch {
        return false;
      } finally {
        clearTimeout(timeout);
        manager.removeEventListener('controllerchange', changed);
      }
    }

    async function check(manual = false) {
      if (pending) return;
      if (!navigator.onLine) {
        display('offline');
        if (manual) notify('Offline. Your saved punches are available.');
        return 'offline';
      }
      if (localFile) {
        display('online');
        if (manual) location.reload();
        return 'local';
      }
      pending = true;
      button.setAttribute('aria-busy', 'true');
      const day = dateKey(new Date());
      const controller = navigator.serviceWorker?.controller;
      request = new AbortController();
      const timeout = setTimeout(() => request.abort(), 5000);
      try {
        const response = await fetch('index.html', { cache: 'no-store', signal: request.signal });
        if (!response.ok) throw new Error('Punchly could not reach the app.');
        const html = await response.text();
        const next = /<meta name="punchly-release" content="(\d+)">/.exec(html)?.[1];
        if (!next) throw new Error('The response was not Punchly.');
        display('online');
        const daily = day !== checkedDay;
        const newer = Number(next) > Number(version) && triedRelease !== next;
        const editing = Boolean(document.querySelector('dialog[open]'));
        if (!newer || !editing) checkedDay = day;
        if (!newer && (manual || daily)) {
          registration.then(worker => worker?.update()).catch(() => {});
        }
        if (newer && !editing && !hasReloaded(next)) {
          if (!await loadWorker(await registration, controller) || document.querySelector('dialog[open]')) {
            if (manual) notify('The new version is preparing. Punchly will check again shortly.');
            return 'current';
          }
          triedRelease = next;
          try { sessionStorage.setItem(`punchly-update-${version}`, next); } catch { /* optional */ }
          location.reload();
          return 'updating';
        }
        if (manual && !newer) {
          location.reload();
          return 'updating';
        }
        return 'current';
      } catch (error) {
        display('offline');
        if (manual) notify('Offline. Punchly could not reach its update server.');
        return 'offline';
      } finally {
        clearTimeout(timeout);
        request = null;
        pending = false;
        button.removeAttribute('aria-busy');
      }
    }

    function hasReloaded(next) {
      try { return sessionStorage.getItem(`punchly-update-${version}`) === next; }
      catch (error) { return false; }
    }

    function onReturn() {
      if (!document.hidden && (checkedDay !== dateKey(new Date()) || status.dataset.state !== 'online')) check();
    }
    button.addEventListener('click', () => check(true));
    window.addEventListener('online', async () => {
      const wasOffline = status.dataset.state === 'offline';
      const respond = UiSounds.feedback();
      const result = await check();
      if (wasOffline && (result === 'current' || result === 'local')) respond('connect', { cooldownMs: 1200 });
    });
    window.addEventListener('offline', () => {
      request?.abort();
      const wasOnline = status.dataset.state === 'online';
      display('offline');
      if (wasOnline) UiSounds.play('disconnect', { cooldownMs: 1200 });
    });
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('pageshow', onReturn);
    window.addEventListener('focus', onReturn);
    setInterval(() => { if (!document.hidden) check(); }, 60000);
    display('checking');
    return check();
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

    let highlights = {};
    try { highlights = JSON.parse(byId('bundledReleaseHighlights').textContent); } catch { /* use the history link */ }
    byId('releaseTransition').textContent = `${previous ? `V${previous}` : 'Previous version'} → V${version}`;
    const notes = byId('releaseNoticeNotes');
    notes.replaceChildren();
    for (const [release, label] of [[version, `What’s new in v${version}`], [previous, previous ? `Previously in v${previous}` : 'Previous release']]) {
      const heading = document.createElement('h3');
      heading.textContent = label;
      notes.append(heading);
      const entries = highlights[release];
      const list = document.createElement(entries?.length ? 'ul' : 'p');
      if (entries?.length) {
        for (const value of entries) {
          const item = document.createElement('li');
          item.textContent = value;
          list.append(item);
        }
      } else list.textContent = 'See the full release history on GitHub.';
      notes.append(list);
    }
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
    document.addEventListener('click', function onFirstClick(event) {
      if (!event.isTrusted) return;
      document.removeEventListener('click', onFirstClick);
      if (!tried && event.target !== button) request();
    });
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
    byId('openHelp').addEventListener('click', help.open);
    byId('settingsHelp').addEventListener('click', help.open);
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
      catch (error) { if (current === selection) { notify(error.message || 'Could not read this image.'); respond('error'); } return; }
      if (current !== selection) return;
      const url = URL.createObjectURL(file);
      const next = new Image();
      next.onload = () => {
        URL.revokeObjectURL(url);
        if (current !== selection) return;
        if (!next.naturalWidth || !next.naturalHeight || next.naturalWidth > 8192 || next.naturalHeight > 8192 || next.naturalWidth * next.naturalHeight > 16000000) {
          notify('Image dimensions are too large. Choose an image up to 16 megapixels.');
          respond('error');
          return;
        }
        image = next;
        zoom.value = '100';
        x.value = y.value = '50';
        render();
        crop.open(false);
        respond('open');
      };
      next.onerror = () => {
        URL.revokeObjectURL(url);
        if (current !== selection) return;
        notify('Choose a JPEG, PNG, or WebP image that this browser can open.');
        respond('error');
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
        UiSounds.play('error');
      }
    });
  }

  function connectReset({ onProfileDeleted, onReset }) {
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
      const action = all ? 'Reset Punchly' : 'Delete profile';
      byId('resetHeading').textContent = action + '?';
      byId('resetDescription').textContent = all ?
        'This erases your profile, preferences, punches, drafts, reports, and change logs from this browser.' :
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
      UiSounds.play('error');
    }

    byId('deleteProfile').addEventListener('click', () => open(false));
    byId('resetApp').addEventListener('click', () => open(true));
    byId('resetBackup').addEventListener('click', async () => {
      try {
        if (!await window.downloadBackup()) return;
        status.textContent = 'Check that the backup is in your downloads before continuing.';
      } catch (error) {
        status.textContent = 'The backup could not be downloaded.';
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
      if (!Storage.deleteProfile()) { showWriteError(confirm); return; }
      confirmDialog.close();
      onProfileDeleted();
      UiSounds.play('delete');
    });
    cancel.addEventListener('click', () => {
      confirmDialog.close();
      UiSounds.play('close');
    });
    apply.addEventListener('click', () => {
      if (!dialog.hasAttribute('open') || !resetAll || finalActions.hidden || phrase.value !== 'CONFIRM') return;
      apply.disabled = true;
      if (!Storage.reset()) { showWriteError(apply); return; }
      confirmDialog.close();
      onReset();
    });
  }

  return { modal, connectStartup, connectUpdates, showReleaseNotice, connectStorageProtection, connectHelp, connectInvite, connectPhoto, validatePhotoFile, compactSavedPhoto, connectReset };
})();
