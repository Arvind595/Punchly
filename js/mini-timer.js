const MiniTimer = (() => {
  const appearance = ['--app-font', '--bg-color', '--accent-color', '--primary-color', '--secondary-color'];

  function syncAppearance(page) {
    const source = document.documentElement;
    const root = page.documentElement;
    for (const key of ['theme', 'colorMode', 'font']) root.dataset[key] = source.dataset[key];
    for (const property of appearance) root.style.setProperty(property, source.style.getPropertyValue(property));
  }

  function countdown(result, elapsed, now) {
    if (!result.started || result.complete || result.error || result.targetOut === null || elapsed === null) return '—';
    const seconds = Math.max(0, (result.targetOut - elapsed) * 60 - now.getSeconds());
    return `${Math.floor(seconds / 3600)}h ${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}m ${String(seconds % 60).padStart(2, '0')}s`;
  }

  function timing(result, elapsed, now, dayOff) {
    if (dayOff) return { status: 'Day off', countdown: '—' };
    if (result.error) return { status: 'Check punches', countdown: '—' };
    if (result.complete) return { status: 'Completed', countdown: '—' };
    if (!result.started) return { status: 'Not started', countdown: '—' };
    if (result.lunchOpen) return { status: 'Lunch', countdown: countdown(result, elapsed, now) };
    if (result.target > 0 && result.total >= result.target) {
      const seconds = (result.total - result.target) * 60 + (result.timeline?.now != null ? now.getSeconds() : 0);
      const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
      return { status: seconds < 60 ? 'Target reached' : 'Overtime',
        countdown: '+' + parts.map(part => String(part).padStart(2, '0')).join(':') };
    }
    return { status: 'Working', countdown: countdown(result, elapsed, now) };
  }

  function connect({ desktop, snapshot, preferences, openMain }) {
    const button = document.getElementById('miniTimerToggle');
    const panel = document.getElementById('miniTimer');
    const closeButton = document.getElementById('miniTimerClose');
    const worked = document.getElementById('miniTimerWorked');
    const target = document.getElementById('miniTimerTarget');
    const counter = document.getElementById('miniTimerCountdown');
    const counterLabel = document.getElementById('miniTimerCounterLabel');
    const status = document.getElementById('miniTimerStatus');
    const note = document.getElementById('miniTimerNote');
    const home = panel.parentNode;
    let popup;
    let opening = false;
    let ticker;

    function refresh(now = new Date()) {
      if (panel.hidden) return;
      if (popup?.closed) { close(); return; }
      const settings = preferences();
      if (popup && !settings.miniTimerOnTop) dock();
      const data = snapshot(now);
      worked.textContent = data.worked;
      target.textContent = data.target;
      counter.textContent = data.countdown;
      counterLabel.textContent = data.countdown.startsWith('+') ? 'Overtime' : 'Time left';
      if (status.textContent !== data.status) status.textContent = data.status;
      note.textContent = popup ? data.note : [data.note, 'Floats inside Punchly.'].filter(Boolean).join(' ');
      panel.style.opacity = String(settings.miniTimerOpacity / 100);
      if (popup) syncAppearance(popup.document);
    }

    function dock() {
      const current = popup;
      popup = null;
      home.append(panel);
      current.close();
    }

    function hide() {
      clearInterval(ticker);
      ticker = null;
      home.append(panel);
      panel.hidden = true;
      button.setAttribute('aria-pressed', 'false');
    }

    function close() {
      const current = popup;
      popup = null;
      hide();
      if (current && !current.closed) current.close();
    }

    function showInWindow(pip) {
      const page = pip.document;
      page.title = 'Punchly mini timer';
      page.documentElement.dataset.miniTimerWindow = '';
      syncAppearance(page);
      const icon = page.createElement('link');
      icon.rel = 'icon';
      icon.href = document.getElementById('appIcon').href;
      const stylesheet = page.createElement('link');
      stylesheet.rel = 'stylesheet';
      stylesheet.href = document.getElementById('appStyles').href;
      stylesheet.setAttribute('blocking', 'render');
      stylesheet.addEventListener('error', () => {
        if (popup === pip) { dock(); refresh(); }
      }, { once: true });
      page.head.append(icon, stylesheet);
      page.body.append(panel);
      pip.addEventListener('pagehide', () => {
        if (popup !== pip) return;
        popup = null;
        hide();
      }, { once: true });
    }

    async function floatTimer() {
      if (popup || opening || panel.hidden || !desktop() || !preferences().miniTimerOnTop) return;
      const api = window.documentPictureInPicture;
      if (typeof api?.requestWindow !== 'function') return;
      opening = true;
      let pip;
      try {
        pip = await api.requestWindow({ width: 360, height: 182 });
      } catch (error) {
        // Show the timer within Punchly if the browser cannot open the window.
      } finally {
        opening = false;
      }
      if (panel.hidden || !desktop() || !preferences().miniTimerOnTop) { pip?.close(); return; }
      if (pip && !pip.closed) {
        try {
          showInWindow(pip);
          popup = pip;
        } catch (error) {
          home.append(panel);
          pip.close();
        }
      }
      refresh();
    }

    function applyOnTop() {
      refresh();
      // Request the window during the settings gesture, which grants browser activation.
      return floatTimer();
    }

    function show() {
      if (!panel.hidden) return;
      panel.hidden = false;
      button.setAttribute('aria-pressed', 'true');
      refresh();
      ticker = setInterval(() => refresh(), 1000);
    }

    button.addEventListener('click', () => {
      if (!desktop()) return;
      if (!panel.hidden) { close(); return; }
      show();
      return floatTimer();
    });

    closeButton.addEventListener('click', () => { close(); if (desktop()) button.focus(); });
    document.getElementById('miniTimerOpen').addEventListener('click', openMain);
    panel.addEventListener('click', event => { if (event.target instanceof Element && !event.target.closest('button')) openMain(); });
    window.addEventListener('pagehide', close);
    return { close, refresh, applyOnTop, show };
  }

  return { connect, countdown, timing };
})();
