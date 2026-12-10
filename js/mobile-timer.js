const MobileTimerNotifications = (() => {
  const tag = 'punchly-mini-timer';
  const logKey = 'punchly_mobile_timer_alerts';

  function connect(settings) {
    const android = /Android/i.test(navigator.userAgentData?.platform || '') || /Android/i.test(navigator.userAgent);
    const supported = android && window.isSecureContext && window.location?.protocol !== 'file:' &&
      'Notification' in window && Boolean(navigator.serviceWorker);
    document.getElementById('androidTimerOptions').hidden = !android;
    let previousKey = '';
    let postedShift = '';
    let log;
    let queued;
    let updating;
    let checkedEmpty = false;

    function getLog(shift) {
      let saved;
      try { saved = JSON.parse(localStorage.getItem(logKey)); } catch {}
      const remembered = log?.shift === shift ? log : { shift };
      log = saved?.shift === shift ? { ...remembered, ...saved } : remembered;
      return log;
    }

    async function render(registration, data, force) {
      if (!settings.mobileTimerEnabled || !data?.active || Notification.permission !== 'granted') {
        if (!checkedEmpty) {
          for (const item of await registration.getNotifications({ tag })) item.close();
          checkedEmpty = true;
        }
        postedShift = previousKey = '';
        return false;
      }
      checkedEmpty = false;
      const sent = getLog(data.shift);
      const target = settings.mobileTimerTarget && data.targetReached && !sent.target;
      const overtime = settings.mobileTimerOvertime && data.status === 'Overtime' && !sent.overtime;
      const alert = overtime || target;
      const key = JSON.stringify([data.shift, data.status, data.morningIn, data.target]);
      if (!force && !alert && postedShift === data.shift) {
        const visible = (await registration.getNotifications({ tag })).length > 0;
        if (!visible || key === previousKey) return visible;
      }
      const title = overtime ? 'Punchly · Overtime started' : target ? 'Punchly · Target out reached' : 'Punchly mini timer';
      const body = [data.status, data.morningIn && `Morning in ${data.morningIn}`,
        data.target !== '—' && `Target out ${data.target}`].filter(Boolean).join(' · ');
      await registration.showNotification(title, {
        body, tag, icon: 'assets/icon-192.png', timestamp: data.updatedAt, requireInteraction: true,
        silent: !alert, renotify: alert, data: { openMiniTimer: true }
      });
      previousKey = key;
      postedShift = data.shift;
      if (alert) {
        if (target) sent.target = true;
        if (overtime) sent.overtime = true;
        try { localStorage.setItem(logKey, JSON.stringify(sent)); } catch {}
      }
      return true;
    }

    function update(data, force = false) {
      if (!supported) return Promise.resolve(false);
      queued = { data, force: force || Boolean(queued?.force) };
      if (updating) return updating;
      updating = (async () => {
        try {
          const registration = await navigator.serviceWorker.getRegistration();
          if (!registration?.active) return false;
          let visible = false;
          while (queued) {
            const current = queued;
            queued = undefined;
            if (navigator.locks?.request) {
              visible = await navigator.locks.request(logKey, () => render(registration, current.data, current.force));
            } else {
              visible = await render(registration, current.data, current.force);
            }
          }
          return visible;
        } catch {
          return false;
        }
      })().finally(() => { updating = null; });
      return updating;
    }

    return { android, supported, update };
  }

  return { connect };
})();
