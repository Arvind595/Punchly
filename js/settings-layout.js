// @ts-check
const SettingsLayout = (() => {
  /** @param {MediaQueryList} handheld @param {() => void} closeTimer @param {() => void} closeTabMenu */
  function connect(handheld, closeTimer, closeTabMenu) {
    const settingsFolds = [...document.querySelectorAll('details')].filter(panel => panel.classList.contains('settings-fold'));
    const navigation = document.getElementById('settingsNavigation');
    let selected = settingsFolds[0];
    const sectionButtons = settingsFolds.map((panel, index) => {
      panel.id ||= `settings-section-${index + 1}`;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn-text';
      button.textContent = panel.querySelector('summary')?.textContent ?? '';
      button.setAttribute('aria-controls', panel.id);
      button.addEventListener('click', () => select(panel));
      navigation?.append(button);
      return button;
    });
    function refresh() {
      if (selected?.hidden) selected = settingsFolds.find(panel => !panel.hidden) ?? selected;
      settingsFolds.forEach((panel, index) => {
        const active = panel === selected;
        panel.toggleAttribute('data-settings-current', active);
        if (!handheld.matches) panel.open = active;
        sectionButtons[index].hidden = panel.hidden;
        sectionButtons[index].setAttribute('aria-current', String(active));
      });
    }
    /** @param {HTMLDetailsElement} panel */
    function select(panel) {
      selected = panel;
      if (handheld.matches) panel.open = true;
      refresh();
      if (document.getElementById('settings-view')?.hidden === false) {
        window.dispatchEvent(new Event('punchly:settings-opened'));
      }
    }
    function syncLayout() {
      const mobile = handheld.matches;
      document.documentElement.dataset.layout = mobile ? 'mobile' : 'desktop';
      if (mobile) settingsFolds.forEach(panel => { panel.open = false; });
      refresh();
      if (mobile) closeTimer();
      closeTabMenu();
    }
    syncLayout();
    if (handheld.addEventListener) handheld.addEventListener('change', syncLayout);
    else if (handheld.addListener) handheld.addListener(syncLayout);

    settingsFolds.forEach(panel => panel.addEventListener('toggle', () => {
      if (!handheld.matches || !panel.open) return;
      settingsFolds.forEach(other => { if (other !== panel) other.open = false; });
    }));

    const summaryToggle = document.getElementById('mobileSummaryToggle');
    summaryToggle?.addEventListener('click', () => {
      const expanded = document.getElementById('shiftSummary')?.classList.toggle('mobile-expanded') ?? false;
      summaryToggle.setAttribute('aria-expanded', String(expanded));
    });
    return { select, refresh };
  }

  return { connect };
})();
