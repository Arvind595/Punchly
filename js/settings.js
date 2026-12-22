const Preferences = (() => {
  const deviceTheme = { id: 'system', name: 'Match device', colors: ['#f7f7ff', '#6555e8', '#20213f'] };
  const lightThemes = [
    { id: 'light', name: 'Periwinkle', colors: ['#f7f7ff', '#5546cc', '#4938c7', '#7338a3'] },
    { id: 'ocean', name: 'Ocean', colors: ['#eef7ff', '#075eaa', '#1552ae', '#096e84'] },
    { id: 'mint', name: 'Mint', colors: ['#eef9f4', '#12674d', '#14634d', '#207663'] },
    { id: 'peach', name: 'Peach', colors: ['#fff4ed', '#a23d24', '#a33a32', '#9a4d1e'] },
    { id: 'berry', name: 'Berry', colors: ['#fff0f7', '#9f2861', '#962255', '#843093'] },
    { id: 'solar', name: 'Marigold', colors: ['#fff8e7', '#805007', '#825007', '#9d5419'] },
    { id: 'champagne', name: 'Champagne', colors: ['#f8eedc', '#80531c', '#76491a', '#a36724'] },
    { id: 'lavender', name: 'Lavender', colors: ['#f3edfc', '#68459c', '#5e3d8e', '#8053a4'] }
  ];
  const darkThemes = [
    { id: 'dark', name: 'Midnight', dark: true, colors: ['#17172a', '#bfb4ff', '#4537aa', '#703993'] },
    { id: 'lagoon', name: 'Lagoon', dark: true, colors: ['#102321', '#79dbc8', '#12665b', '#235a86'] },
    { id: 'ember', name: 'Ember', dark: true, colors: ['#281b20', '#ffa594', '#90343e', '#944421'] },
    { id: 'graphite', name: 'Graphite', dark: true, colors: ['#1b1c20', '#d4d8e4', '#424a64', '#545768'] },
    { id: 'forest', name: 'Forest', dark: true, colors: ['#101e15', '#a9dda5', '#235437', '#39714b'] }
  ];
  const amoledVariants = [
    { id: 'amoled', name: 'AMOLED Lavender', dark: true, colors: ['#000000', '#cabaff', '#352090', '#581f78'] },
    { id: 'amoled-blue', name: 'AMOLED Blue', dark: true, colors: ['#000000', '#98cfff', '#114778', '#234d90'] },
    { id: 'amoled-teal', name: 'AMOLED Teal', dark: true, colors: ['#000000', '#7de6d0', '#145c51', '#205776'] },
    { id: 'amoled-rose', name: 'AMOLED Rose', dark: true, colors: ['#000000', '#ffadcb', '#792949', '#672655'] },
    { id: 'amoled-amber', name: 'AMOLED Amber', dark: true, colors: ['#000000', '#ffd18b', '#754417', '#7a3428'] },
    { id: 'amoled-silver', name: 'AMOLED Silver', dark: true, colors: ['#000000', '#dce2ef', '#41495a', '#50495f'] }
  ];
  /** @type {[string, (typeof deviceTheme & { dark?: boolean })[]][]} */
  const themeGroups = [
    ['Device appearance', [deviceTheme]], ['Light themes', lightThemes], ['Dark themes', darkThemes],
    ['AMOLED themes', amoledVariants]
  ];
  const themes = themeGroups.flatMap(([, group]) => group);
  const fonts = [
    ['system', 'System', 'system-ui, -apple-system, "Segoe UI", Arial, sans-serif'],
    ['manrope', 'Manrope', 'Manrope, "Segoe UI", Arial, sans-serif'],
    ['arial', 'Arial', 'Arial, Helvetica, sans-serif'],
    ['trebuchet', 'Trebuchet MS', '"Trebuchet MS", Arial, sans-serif'],
    ['georgia', 'Georgia', 'Georgia, "Times New Roman", serif'],
    ['times-new-roman', 'Times New Roman', '"Times New Roman", "Liberation Serif", "Noto Serif", serif'],
    ['calibri', 'Calibri', 'Calibri, Carlito, "Segoe UI", Arial, sans-serif'],
    ['courier', 'Courier New', '"Courier New", Courier, monospace'],
    ['playpen-sans', 'Playpen Sans', '"Playpen Sans", "Segoe UI", Arial, sans-serif'],
    ['nunito', 'Nunito', 'Nunito, "Segoe UI", Arial, sans-serif'],
    ['comic-neue', 'Comic Neue', '"Comic Neue", "Segoe UI", Arial, sans-serif'],
    ['itim', 'Itim', 'Itim, "Segoe UI", Arial, sans-serif'],
    ['mali', 'Mali', 'Mali, "Segoe UI", Arial, sans-serif'],
    ['delius', 'Delius', 'Delius, "Segoe UI", Arial, sans-serif'],
    ['handlee', 'Handlee', 'Handlee, "Segoe UI", Arial, sans-serif'],
    ['fredoka', 'Fredoka', 'Fredoka, "Segoe UI", Arial, sans-serif'],
    ['sora', 'Sora', 'Sora, "Segoe UI", Arial, sans-serif']
  ];
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  const byId = /** @type {Document['getElementById']} */ (id => document.getElementById(id));

  function resolveTheme(id, prefersDark) {
    const theme = themes.find(option => option.id === id) || lightThemes[0];
    return theme === deviceTheme ? (prefersDark ? darkThemes[0] : lightThemes[0]) : theme;
  }

  function applyAppearance(settings, themeId = settings.theme) {
    const theme = resolveTheme(themeId, systemDark.matches);
    const [background, accent, primary, secondary] = theme.colors;
    const root = document.documentElement;
    root.dataset.theme = theme.id;
    root.dataset.colorMode = theme.dark ? 'dark' : 'light';
    root.dataset.compact = String(settings.compactMode);
    const font = fonts.find(option => option[0] === settings.font) || fonts[0];
    root.dataset.font = font[0];
    root.style.setProperty('--app-font', font[2]);
    root.style.setProperty('--bg-color', background);
    root.style.setProperty('--accent-color', accent);
    root.style.setProperty('--primary-color', primary);
    root.style.setProperty('--secondary-color', secondary);
    document.querySelector('meta[name="theme-color"]').content = background;
    applyBirthday(settings);
  }

  function isBirthday(settings, now) {
    const key = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return settings.birthday === key ||
      (settings.birthday === '02-29' && key === '02-28' && new Date(now.getFullYear(), 1, 29).getMonth() === 2);
  }

  function applyBirthday(settings, now = new Date()) {
    const enabled = isBirthday(settings, now);
    document.documentElement.toggleAttribute('data-birthday', enabled);
    const greeting = byId('birthdayGreeting');
    const name = settings.profileNameSource === 'user' ? settings.displayName : '';
    greeting.textContent = enabled ? (name ? `Happy birthday, ${name}!` : 'Happy birthday!') : '';
    greeting.hidden = !enabled;
  }

  function drawAvatar(node, avatar, initials, photo) {
    node.textContent = '';
    if (!photo && avatar === 'initials') {
      node.textContent = initials;
      return;
    }
    const image = document.createElement('img');
    image.src = photo || `assets/avatar-${avatar}.svg`;
    image.alt = '';
    image.width = image.height = 48;
    node.append(image);
  }

  function applyProfile(name, avatar, photo) {
    const displayName = typeof name === 'string' ? name.trim() : '';
    const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2)
      .map(word => Array.from(word)[0].toLocaleUpperCase()).join('') || 'P';
    ['headerInitials', 'profileInitials'].forEach(id => drawAvatar(byId(id), avatar, initials, photo));
    byId('headerProfileName').textContent = displayName || 'Profile';
  }

  function drawThemeTile(theme) {
    const label = document.createElement('label');
    label.className = 'theme-option';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'theme';
    input.value = theme.id;
    const tile = document.createElement('span');
    tile.className = 'theme-tile';
    const preview = document.createElement('span');
    preview.className = 'theme-preview';
    preview.setAttribute('aria-hidden', 'true');
    preview.style.setProperty('--swatch-bg', theme.colors[0]);
    preview.style.setProperty('--swatch-accent', theme.colors[1]);
    preview.style.setProperty('--swatch-secondary', theme.colors[3] || theme.colors[2]);
    preview.innerHTML = '<svg viewBox="0 0 100 30" preserveAspectRatio="none" focusable="false"><rect width="100" height="30" fill="var(--swatch-bg)"/><path d="M47 0H79L68 30H36Z" fill="var(--swatch-accent)"/><path d="M78 0H100V30H67Z" fill="var(--swatch-secondary)"/></svg>';
    const name = document.createElement('span');
    name.textContent = theme.name;
    tile.append(preview, name);
    label.append(input, tile);
    return label;
  }

  function connect(settings, { onChange, notify }) {
    const profileForm = byId('profileForm');
    const themeOptions = byId('themeOptions');
    const workdayOptions = byId('workdayOptions');
    const avatarOptions = byId('avatarOptions');
    const soundVolume = byId('soundVolume');
    const soundVolumeLabel = byId('soundVolumeLabel');
    const typingSounds = byId('typingSounds');
    const timerOnTop = byId('miniTimerOnTop');
    const timerOpacity = byId('miniTimerOpacity');
    const timerOpacityValue = byId('miniTimerOpacityValue');
    const lateEntryTime = byId('lateEntryTime');
    const quotaYear = byId('leaveQuotaYear');
    const compOffExpiry = byId('compOffExpiryDays');
    quotaYear.value = String(new Date().getFullYear());
    /** @type {[string, HTMLInputElement][]} */
    const quotaInputs = LeaveBalances.quotaTypes.map(type => [type, /** @type {HTMLInputElement} */ (byId(`leaveQuota${type[0].toUpperCase()}${type.slice(1)}`))]);
    function refreshQuotas() {
      const quotas = settings.leaveQuotas[quotaYear.value];
      for (const [type, input] of quotaInputs) input.value = quotas?.[type] ?? '';
    }
    quotaYear.addEventListener('change', refreshQuotas);
    byId('leaveQuotasForm').addEventListener('submit', event => {
      event.preventDefault();
      const year = quotaYear.value;
      if (!/^[1-9]\d{3}$/.test(year)) return;
      const entries = quotaInputs.filter(([, input]) => input.value !== '').map(([type, input]) => [type, input.valueAsNumber]);
      let leaveQuotas = { ...settings.leaveQuotas };
      const isCurrentYear = year === String(new Date().getFullYear());
      if (isCurrentYear || entries.length) leaveQuotas[year] = Object.fromEntries(entries);
      else delete leaveQuotas[year];
      if (isCurrentYear) leaveQuotas = PunchlyStorage.annualLeaveQuotas(leaveQuotas, year, settings.workdays);
      save({ leaveQuotas, compOffExpiryDays: compOffExpiry.valueAsNumber || 0 }, 'leave', 'Leave quotas saved.', 'settings.leave.save');
      refreshQuotas();
    });
    for (const [id, name, stack] of fonts) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = name;
      option.style.fontFamily = stack;
      byId('fontSelect').append(option);
    }
    for (const [id, name] of PunchlyStorage.avatarOptions) {
      const label = document.createElement('label');
      label.className = 'avatar-option';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'profile-icon';
      input.value = id;
      input.setAttribute('aria-label', name);
      label.title = name;
      const preview = document.createElement('span');
      preview.className = 'avatar';
      drawAvatar(preview, id, 'Aa');
      preview.setAttribute('aria-hidden', 'true');
      const caption = document.createElement('span');
      caption.className = 'avatar-caption';
      caption.textContent = name;
      caption.setAttribute('aria-hidden', 'true');
      label.append(input, preview, caption);
      avatarOptions.append(label);
    }
    for (const [name, choices] of themeGroups) {
      const group = document.createElement('fieldset');
      group.className = 'theme-section';
      const legend = document.createElement('legend');
      legend.textContent = name;
      const grid = document.createElement('div');
      grid.className = 'theme-grid';
      grid.append(...choices.map(drawThemeTile));
      group.append(legend, grid);
      themeOptions.append(group);
    }
    days.forEach((day, index) => {
      const label = document.createElement('label');
      label.className = 'weekday-option';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = String((index + 1) % 7);
      input.setAttribute('aria-label', day);
      const text = document.createElement('span');
      text.textContent = day.slice(0, 3);
      label.append(input, text);
      workdayOptions.append(label);
    });

    const themeInputs = [...themeOptions.querySelectorAll('input')];
    const workdayInputs = [...workdayOptions.querySelectorAll('input')];
    const avatarInputs = [...avatarOptions.querySelectorAll('input')];
    let checkedPhoto;
    let setupTheme;

    function refreshAppearance() {
      applyAppearance(settings, setupTheme);
    }

    function previewTheme(themeId) {
      if (setupTheme === themeId) return;
      setupTheme = themeId;
      refreshAppearance();
      onChange('appearance');
    }

    function refresh() {
      refreshAppearance();
      applyProfile(settings.displayName, settings.avatar, settings.profilePhoto);
      byId('profilePhotoRemove').hidden = !settings.profilePhoto;
      const photo = settings.profilePhoto;
      if (photo && photo !== checkedPhoto) {
        checkedPhoto = photo;
        AppTools.compactSavedPhoto(photo).then(compact => {
          if (compact === photo || settings.profilePhoto !== photo) return;
          const current = PunchlyStorage.getSettings();
          if (current.profilePhoto !== photo || !PunchlyStorage.saveSettings({ ...current, profilePhoto: compact })) return;
          checkedPhoto = settings.profilePhoto = compact;
          applyProfile(settings.displayName, settings.avatar, compact);
        }).catch(() => {});
      }
      for (const [name, value] of Object.entries(PunchlyStorage.profileDetails(settings))) profileForm.elements[name].value = value;
      const [month = '', day = ''] = settings.birthday.split('-');
      byId('birthdayMonth').value = month ? String(Number(month)) : '';
      byId('birthdayDay').value = day ? String(Number(day)) : '';
      refreshQuotas();
      compOffExpiry.value = settings.compOffExpiryDays;
      byId('fontSelect').value = settings.font;
      byId('compactMode').checked = settings.compactMode;
      byId('mobileHaptics').checked = settings.mobileHaptics;
      byId('websiteAnalytics').checked = settings.websiteAnalytics;
      refreshSoundControls();
      avatarInputs.find(input => input.value === settings.avatar).checked = true;
      byId('reminderIn').value = settings.reminderIn;
      byId('reminderLunchOut').value = settings.reminderLunchOut;
      byId('reminderLunchReturn').value = settings.reminderLunchReturn;
      byId('reminderOut').value = settings.reminderOut;
      byId('reminderTarget').checked = settings.reminderTarget;
      byId('mobileTimerEnabled').checked = settings.mobileTimerEnabled;
      byId('mobileTimerTarget').checked = settings.mobileTimerTarget;
      byId('mobileTimerOvertime').checked = settings.mobileTimerOvertime;
      timerOnTop.checked = settings.miniTimerOnTop;
      timerOpacity.value = settings.miniTimerOpacity;
      timerOpacityValue.value = `${settings.miniTimerOpacity}%`;
      byId('defaultTarget').value = settings.targetShift;
      lateEntryTime.value = settings.lateEntryTime;
      byId('lunchLimit').value = settings.lunchLimit;
      byId('minimumLunch').checked = settings.minimumLunch;

      byId('clockFormat').value = settings.clockFormat;
      byId('defaultRange').value = settings.historyRange;
      const selectedTheme = themeInputs.find(input => input.value === settings.theme) || themeInputs.find(input => input.value === lightThemes[0].id);
      selectedTheme.checked = true;
      workdayInputs.forEach(input => { input.checked = settings.workdays.includes(Number(input.value)); });
    }

    function refreshSoundControls() {
      byId('punchAudio').checked = settings.punchAudio;
      soundVolume.value = settings.soundVolume;
      soundVolumeLabel.value = `${settings.soundVolume}%`;
      soundVolume.disabled = typingSounds.disabled = !settings.punchAudio;
      typingSounds.checked = settings.typingSounds;
      UiSounds.sync(settings);
    }

    function save(changes, section, message, sound) {
      const next = { ...settings, ...changes };
      const changedHistoryDefault = next.historyRange !== settings.historyRange;
      if (!PunchlyStorage.saveSettings(next)) {
        refresh();
        notify(PunchlyStorage.lastError() || 'Browser storage is unavailable. Settings could not be saved.');
        UiSounds.play('settings.error');
        return;
      }
      Object.assign(settings, next);
      if (section === 'sound') refreshSoundControls();
      if (section === 'appearance') refreshAppearance();
      onChange(section, changedHistoryDefault);
      if (message) notify(message);
      UiSounds.play(sound);
    }

    themeOptions.addEventListener('change', event => {
      if (!(event.target instanceof HTMLInputElement)) return;
      save({ theme: event.target.value }, 'appearance', null, 'settings.theme');
    });
    const onSystemTheme = () => {
      if ((setupTheme ?? settings.theme) === 'system') {
        refreshAppearance();
        onChange('appearance');
      }
    };
    if (systemDark.addEventListener) systemDark.addEventListener('change', onSystemTheme);
    else if (systemDark.addListener) systemDark.addListener(onSystemTheme);
    byId('fontSelect').addEventListener('change', () => save({ font: byId('fontSelect').value }, 'appearance', null, 'settings.font'));
    const toggleCue = checked => checked ? 'settings.toggle.on' : 'settings.toggle.off';
    function connectToggle(input, setting, section) {
      input.addEventListener('change', () => save({ [setting]: input.checked }, section, null, toggleCue(input.checked)));
    }
    connectToggle(byId('compactMode'), 'compactMode', 'appearance');
    connectToggle(byId('mobileHaptics'), 'mobileHaptics', 'interaction');
    connectToggle(byId('websiteAnalytics'), 'websiteAnalytics', 'analytics');
    connectToggle(byId('punchAudio'), 'punchAudio', 'sound');
    connectToggle(typingSounds, 'typingSounds', 'sound');
    soundVolume.addEventListener('input', () => { soundVolumeLabel.value = `${soundVolume.value}%`; });
    soundVolume.addEventListener('change', () => save({ soundVolume: soundVolume.valueAsNumber }, 'sound', null, 'settings.volume'));
    byId('remindersForm').addEventListener('submit', event => {
      event.preventDefault();
      save({
        reminderIn: byId('reminderIn').value,
        reminderLunchOut: byId('reminderLunchOut').value,
        reminderLunchReturn: byId('reminderLunchReturn').value,
        reminderOut: byId('reminderOut').value,
        reminderTarget: byId('reminderTarget').checked,
        mobileTimerEnabled: byId('mobileTimerEnabled').checked,
        mobileTimerTarget: byId('mobileTimerTarget').checked,
        mobileTimerOvertime: byId('mobileTimerOvertime').checked
      }, 'reminders', 'Reminders saved.', 'settings.reminders.save');
    });
    function saveProfile(photo, message) {
      if (!profileForm.reportValidity()) return;
      const profile = PunchlyStorage.profileDetails(Object.fromEntries(new FormData(profileForm)));
      const month = byId('birthdayMonth').value;
      const day = byId('birthdayDay');
      const birthday = month || day.value ? `${month.padStart(2, '0')}-${day.value.padStart(2, '0')}` : '';
      if (birthday && !PunchlyStorage.validBirthday(birthday)) {
        day.setCustomValidity('Enter a valid birthday month and day, or leave both blank.');
        day.reportValidity();
        return;
      }
      save({
        ...profile, birthday,
        profileNameSource: profile.displayName !== settings.displayName ? (profile.displayName ? 'user' : '') : settings.profileNameSource,
        avatar: avatarInputs.find(input => input.checked).value,
        profilePhoto: photo
      }, 'profile', message, photo === '' && settings.profilePhoto ? 'photo.remove' :
        photo && photo !== settings.profilePhoto ? 'photo.save' : 'profile.save');
      applyProfile(settings.displayName, settings.avatar, settings.profilePhoto);
      applyBirthday(settings);
      byId('profilePhotoRemove').hidden = !settings.profilePhoto;
    }
    for (const id of ['birthdayMonth', 'birthdayDay']) {
      byId(id).addEventListener('input', () => byId('birthdayDay').setCustomValidity(''));
    }
    profileForm.addEventListener('submit', event => {
      event.preventDefault();
      const sameIcon = avatarInputs.find(input => input.checked).value === settings.avatar;
      saveProfile(sameIcon ? settings.profilePhoto : '', 'Profile saved.');
    });
    byId('profilePhotoRemove').addEventListener('click', () => saveProfile('', 'Profile photo removed.'));
    AppTools.connectPhoto(photo => saveProfile(photo, 'Profile photo saved.'), notify);
    timerOnTop.addEventListener('change', () => {
      save({ miniTimerOnTop: timerOnTop.checked }, 'miniTimerOnTop', null, toggleCue(timerOnTop.checked));
    });
    timerOpacity.addEventListener('input', () => { timerOpacityValue.value = `${timerOpacity.value}%`; });
    byId('miniTimerForm').addEventListener('submit', event => {
      event.preventDefault();
      save({ miniTimerOpacity: timerOpacity.valueAsNumber }, 'miniTimer', 'Mini timer opacity saved.', 'settings.miniTimer.save');
    });
    lateEntryTime.addEventListener('change', () => {
      if (lateEntryTime.validity.valid && lateEntryTime.value !== settings.lateEntryTime) {
        save({ lateEntryTime: lateEntryTime.value }, 'late-entry', 'Late entry cutoff saved.', 'settings.tracking.save');
      }
    });
    byId('trackingForm').addEventListener('submit', event => {
      event.preventDefault();
      save({
        targetShift: byId('defaultTarget').value,
        lateEntryTime: lateEntryTime.value,
        lunchLimit: byId('lunchLimit').valueAsNumber,
        minimumLunch: byId('minimumLunch').checked,

        clockFormat: byId('clockFormat').value,
        historyRange: byId('defaultRange').value,
        workdays: workdayInputs.filter(input => input.checked).map(input => Number(input.value))
      }, 'tracking', 'Tracking preferences saved.', 'settings.tracking.save');
    });
    refresh();
    function advanceQuotaYear(previousYear, year) {
      if (quotaYear.value === previousYear) quotaYear.value = year;
      refreshQuotas();
    }
    return { refresh, previewTheme, advanceQuotaYear };
  }

  return { days, themeGroups, fonts, resolveTheme, connect, applyBirthday, isBirthday };
})();
