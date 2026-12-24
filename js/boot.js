/* Start-up. Kept in its own file so the page can run under a strict
   Content-Security-Policy with no inline script. */
(function () {
  App.init();

  /* iOS will not play the rest-timer sound until the user has tapped once. */
  const unlock = () => { Beeper.unlock(); };
  document.addEventListener('touchend', unlock, { once: true });
  document.addEventListener('click', unlock, { once: true });

  /* Offline cache. Without it the app needs signal to open. */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => { /* works online regardless */ });
    });
  }

  /* Put transient view state back after a republish reloads the page. */
  const hot = window.claude && window.claude.hot;
  if (hot) {
    hot.snapshot(() => ({ view: App.view, stack: App.stack, entry: App.entry }));
    if (hot.ready) {
      hot.ready(data => {
        if (data && data.view && !App.locked) {
          App.view = data.view;
          App.stack = data.stack || [];
          App.entry = data.entry || App.entry;
          App.render();
        }
      });
    }
  }

  /* Home Screen prompt: Safari only, once, and never inside another page. */
  const embedded = window.top !== window.self;
  const standalone = embedded || window.navigator.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches;
  let dismissed = false;
  try { dismissed = localStorage.getItem('zeegym.installHint') === 'done'; } catch (e) { dismissed = false; }
  const hint = document.getElementById('install-hint');
  if (hint && !standalone && !dismissed) {
    hint.classList.remove('hidden');
    const button = document.getElementById('install-dismiss');
    if (button) {
      button.onclick = () => {
        hint.remove();
        try { localStorage.setItem('zeegym.installHint', 'done'); } catch (e) { /* ignore */ }
      };
    }
  }

  /* Keep the screen on during a workout, where the browser allows it. */
  let wakeLock = null;
  const requestWakeLock = async () => {
    if (!('wakeLock' in navigator)) return;
    try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { wakeLock = null; }
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Gym.canResume()) requestWakeLock();
  });
  if (Gym.canResume()) requestWakeLock();
})();
