const Setup = (() => {
  function legacyDeviceName() {
    const agent = navigator.userAgent;
    if (/\bAndroid\b/i.test(agent) || navigator.userAgentData?.platform === 'Android') {
      const model = /Android[^;)]*;\s*([^;)]+)/i.exec(agent)?.[1].split(/\s+Build\//i)[0].trim();
      return model && !/^(?:K|wv|Build\/.*|[a-z]{2}(?:[-_][a-z]{2})?)$/i.test(model) ? model : 'Android device';
    }
    if (/\biPhone\b/.test(agent)) return 'iPhone';
    if (/\biPad\b/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iPad';
    if (/\bWindows\b/.test(agent)) return 'Windows PC';
    if (/\bMacintosh\b/.test(agent)) return 'Mac';
    if (/\bCrOS\b/.test(agent)) return 'ChromeOS device';
    if (/\bLinux\b/.test(agent)) return 'Linux device';
    return 'This device';
  }

  async function defaultProfileName() {
    const hints = navigator.userAgentData;
    if (!hints?.getHighEntropyValues) return legacyDeviceName();
    let timer;
    try {
      const deadline = new Promise(resolve => { timer = setTimeout(resolve, 500); });
      const details = await Promise.race([hints.getHighEntropyValues(['model']), deadline]);
      const model = details?.model?.trim();
      if (model && model !== 'K') return model;
    } catch (error) { /* Use the available device description if hints are blocked. */ }
    finally { clearTimeout(timer); }
    return legacyDeviceName();
  }

  async function isDeviceProfile(settings) {
    const name = (settings.displayName || '').trim();
    if (!name || settings.profileNameSource === 'device') return true;
    if (settings.profileNameSource === 'user') return false;
    if (/^(?:Android device|iPhone|iPad|Windows PC|Mac|ChromeOS device|Linux device|This device)$/i.test(name)) return true;
    return name === await defaultProfileName();
  }

  function connect(settings, onDone, previewTheme) {
    const setupDialog = document.getElementById('setupDialog');
    const form = document.getElementById('setupForm');
    const skipConfirmation = document.getElementById('setupSkipPane');
    const keepSetup = document.getElementById('keepSetup');
    const confirmSetupSkip = document.getElementById('confirmSetupSkip');
    const steps = [...form.querySelectorAll('[data-setup-step]')];
    const heading = document.getElementById('setupHeading');
    const welcomeHeading = heading.textContent;
    const welcome = document.getElementById('setupWelcome');
    const position = document.getElementById('setupPosition');
    const back = document.getElementById('setupBack');
    const next = document.getElementById('setupContinue');
    const skip = document.getElementById('setupSkip');
    const restore = document.getElementById('setupRestore');
    const input = document.getElementById('setupBackup');
    const status = document.getElementById('setupBackupStatus');
    const complete = document.getElementById('setupComplete');
    const done = document.getElementById('setupDone');
    let index = -1;
    let finished = false;
    let restoring = false;

    const dialog = AppTools.modal('setupDialog', null, false);
    for (const [name, choices] of Preferences.themeGroups) {
      const group = document.createElement('optgroup');
      group.label = name;
      for (const theme of choices) group.append(new Option(theme.name, theme.id));
      form.elements.theme.append(group);
    }

    const fields = ['clockFormat', 'theme', 'targetShift', 'lunchLimit', ...Object.keys(PunchlyStorage.profileDetails(settings))];
    const quotaYear = new Date().getFullYear();
    document.getElementById('setupLeaveYear').textContent = String(quotaYear);
    const quotaFields = LeaveBalances.quotaTypes.map(type => [type, form.elements[type]]);

    function fill() {
      for (const field of fields) form.elements[field].value = settings[field];
      form.elements.minimumLunch.checked = settings.minimumLunch;
      const quotas = settings.leaveQuotas[quotaYear];
      for (const [type, field] of quotaFields) field.value = quotas?.[type] ?? '';
      if (!form.elements.theme.value) form.elements.theme.value = 'light';
      previewTheme();
    }

    function showStep() {
      skipConfirmation.hidden = true;
      form.hidden = false;
      setupDialog.removeAttribute('aria-describedby');
      for (const [number, step] of steps.entries()) {
        step.hidden = step.disabled = number !== index;
      }
      const isWelcome = index === -1;
      welcome.hidden = !isWelcome;
      position.hidden = isWelcome;
      position.textContent = isWelcome ? '' : `Step ${index + 1} of ${steps.length}`;
      heading.textContent = isWelcome ? welcomeHeading : steps[index].dataset.setupStep;
      back.hidden = isWelcome;
      next.textContent = isWelcome ? 'Get started' : index === 0 ? 'Continue setup' :
        index === steps.length - 1 ? 'Finish setup' : 'Continue';
      setupDialog.scrollTop = 0;
      heading.focus();
    }

    async function finish(changes) {
      if (finished || restoring) return;
      finished = true;
      const respond = UiSounds.feedback();
      const chosen = { ...settings, ...changes };
      if (!chosen.displayName) {
        back.disabled = next.disabled = skip.disabled = restore.disabled = true;
        const name = await defaultProfileName();
        chosen.displayName = PunchlyStorage.profileDetails({ displayName: name }).displayName;
        chosen.profileNameSource = 'device';
      } else if (changes.displayName && changes.displayName !== settings.displayName) {
        chosen.profileNameSource = 'user';
      }
      const saved = PunchlyStorage.finishSetup(chosen);
      previewTheme();
      onDone(chosen, saved, respond);
      form.hidden = position.hidden = skipConfirmation.hidden = true;
      complete.hidden = false;
      document.getElementById('setupCompleteIcon').hidden = !saved;
      setupDialog.setAttribute('data-complete', '');
      setupDialog.setAttribute('aria-describedby', 'setupCompleteMessage');
      heading.textContent = saved ? "You're all set!" : 'Ready for this session';
      document.getElementById('setupCompleteMessage').textContent = saved ? 'Welcome to Punchly.' : 'Your setup could not be saved. Check browser storage.';
      heading.focus();
    }

    function showSkipConfirmation() {
      if (restoring || finished) return;
      form.hidden = position.hidden = true;
      heading.textContent = 'Skip setup?';
      setupDialog.setAttribute('aria-describedby', 'setupSkipDescription');
      skipConfirmation.hidden = false;
      keepSetup.focus();
      UiSounds.play('setup.skip.open');
    }

    function resumeSetup() {
      if (finished) return;
      showStep();
      skip.focus();
      UiSounds.play('setup.skip.close');
    }

    function dismissSetup() {
      if (finished) {
        if (!complete.hidden) dialog.close();
        return;
      }
      if (skipConfirmation.hidden) showSkipConfirmation();
      else resumeSetup();
    }

    keepSetup.addEventListener('click', resumeSetup);
    done.addEventListener('click', () => dialog.close());
    confirmSetupSkip.addEventListener('click', () => {
      keepSetup.disabled = confirmSetupSkip.disabled = true;
      finish({ displayName: form.elements.displayName.value.trim() || settings.displayName });
    });
    restore.addEventListener('click', () => input.click());
    input.addEventListener('change', async () => {
      if (!input.files?.length) return;
      restoring = next.disabled = skip.disabled = restore.disabled = true;
      status.hidden = true;
      try {
        const imported = await window.importBackupFile(input, message => {
          status.textContent = message;
          status.hidden = false;
        });
        if (imported) fill();
      } finally {
        restoring = next.disabled = skip.disabled = restore.disabled = false;
      }
    });
    setupDialog.addEventListener('cancel', event => {
      event.preventDefault();
      dismissSetup();
    });
    setupDialog.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      dismissSetup();
    }, true);
    skip.addEventListener('click', showSkipConfirmation);
    form.elements.theme.addEventListener('change', () => previewTheme(form.elements.theme.value));
    back.addEventListener('click', () => {
      index--;
      showStep();
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (restoring || finished || !skipConfirmation.hidden) return;
      if (index < steps.length - 1) {
        index++;
        showStep();
        return;
      }
      const values = Object.fromEntries(fields.map(field => [field, form.elements[field].value]));
      const quotas = quotaFields.filter(([, field]) => field.value !== '').map(([type, field]) => [type, Number(field.value)]);
      const annualQuotas = { ...settings.leaveQuotas, [quotaYear]: Object.fromEntries(quotas) };
      const leaveQuotas = LeaveBalances.normalizeQuotas(PunchlyStorage.annualLeaveQuotas(annualQuotas, String(quotaYear), settings.workdays));
      finish({
        ...PunchlyStorage.profileDetails(values),
        clockFormat: values.clockFormat,
        theme: values.theme,
        targetShift: values.targetShift,
        lunchLimit: Number(values.lunchLimit),
        minimumLunch: form.elements.minimumLunch.checked,
        leaveQuotas
      });
    });

    return {
      open() {
        if (!PunchlyStorage.needsSetup()) return;
        fill();
        dialog.open();
        showStep();
      }
    };
  }

  return { connect, defaultProfileName, isDeviceProfile };
})();
