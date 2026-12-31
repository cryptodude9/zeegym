/* Router, screens and all event wiring. */

const App = {
  view: { name: 'home', params: {} },
  stack: [],
  pendingFeeling: null,
  entry: { weight: 0, reps: 0, rir: 2 },

  locked: false,
  pinEntry: '',
  pinMode: 'digits',
  pinError: '',

  init() {
    this.watchKeyboard();
    document.body.addEventListener('click', this.onClick.bind(this));
    document.body.addEventListener('input', this.onInput.bind(this));
    document.body.addEventListener('change', this.onChange.bind(this));
    document.body.addEventListener('submit', event => event.preventDefault());
    window.addEventListener('pageshow', () => { if (!this.locked) this.render(); });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !this.locked) this.render();
    });
    AutoLock.watch();

    if (Vault.state() === 'encrypted') {
      this.showLockScreen();
      return;
    }
    this.start();
  },

  start() {
    Store.load(this.pendingState || null);
    this.pendingState = null;
    this.locked = false;
    if (!Store.profile.onboardingComplete) this.view = { name: 'onboarding', params: {} };
    Gym.startTicking();
    this.render();
  },

  showLockScreen() {
    this.locked = true;
    this.pinEntry = '';
    this.pinError = '';
    this.renderLock();
  },

  renderLock() {
    const cooldown = Vault.cooldownRemaining();
    const dots = this.pinMode === 'digits'
      ? `<div class="pin-dots">${Array.from({ length: Math.max(6, this.pinEntry.length) },
          (_, i) => `<span class="${i < this.pinEntry.length ? 'on' : ''}"></span>`).join('')}</div>`
      : `<input type="password" id="pass-input" inputmode="text" autocomplete="off"
           placeholder="Passphrase" value="${esc(this.pinEntry)}">`;
    const keys = ['1','2','3','4','5','6','7','8','9','','0','⌫'];

    document.getElementById('app').innerHTML = `
      <div class="lock-screen">
        <div class="lock-inner">
          <div class="lock-mark">🔒</div>
          <h1>ZeeGym</h1>
          <p class="muted">${cooldown > 0
            ? 'Too many wrong tries. Wait ' + cooldown + ' seconds.'
            : 'Enter your PIN to unlock.'}</p>
          ${dots}
          ${this.pinError ? `<p class="warn small">${esc(this.pinError)}</p>` : ''}
          ${this.pinMode === 'digits' ? `
            <div class="keypad">
              ${keys.map(k => k === ''
                ? '<span></span>'
                : `<button class="key" data-action="${k === '⌫' ? 'pin-back' : 'pin-digit'}"
                     data-value="${k === '⌫' ? '' : k}">${k}</button>`).join('')}
            </div>` : ''}
          <button class="btn primary" data-action="pin-submit" ${cooldown > 0 ? 'disabled' : ''}>Unlock</button>
          <button class="link muted" data-action="pin-mode">
            ${this.pinMode === 'digits' ? 'I used a passphrase' : 'Use the keypad'}
          </button>
          <p class="muted tiny lock-note">Your data is encrypted on this phone. There is no way to recover it
            without the PIN — not by me, not by anyone.</p>
        </div>
      </div>`;
    const field = document.getElementById('pass-input');
    if (field) { field.oninput = () => { this.pinEntry = field.value; }; field.focus(); }
  },

  async attemptUnlock() {
    if (!this.pinEntry) return;
    this.pinError = '';
    const result = await Vault.unlock(this.pinEntry);
    if (result.ok) {
      this.pendingState = result.state;
      this.pinEntry = '';
      this.start();
      return;
    }
    this.pinEntry = '';
    if (result.reason === 'cooldown') {
      this.pinError = 'Locked for ' + result.seconds + ' seconds.';
      setTimeout(() => this.renderLock(), 1000);
    } else {
      this.pinError = 'Wrong PIN. ' + (result.left || 0) + ' tries before a pause.';
      haptic([60, 60, 60]);
    }
    this.renderLock();
  },

  /* ---- navigation ---- */

  navigate(name, params) {
    if (this.view.name === 'pelvic' && name !== 'pelvic') PelvicTrainer.abandon();
    this.stack.push(this.view);
    this.view = { name, params: params || {} };
    window.scrollTo(0, 0);
    this.render();
  },

  back() {
    this.view = this.stack.pop() || { name: 'home', params: {} };
    window.scrollTo(0, 0);
    this.render();
  },

  setTab(name) {
    if (this.view.name === 'pelvic') PelvicTrainer.abandon();
    this.stack = [];
    this.view = { name, params: {} };
    window.scrollTo(0, 0);
    this.render();
  },

  isTab(name) { return ['home', 'workout', 'progress', 'activity', 'nutrition'].includes(name); },

  render() {
    Figures.stopAll();
    const name = this.view.name;
    if (name === 'gym' && Gym.state && Gym.state.phase === 'exercise') this.primeSetEntry();
    const screen = this.screens[name];
    const body = screen ? screen.call(this, this.view.params) : '<div class="pad">Not found</div>';
    const showChrome = name !== 'gym' && name !== 'onboarding';

    document.getElementById('app').innerHTML = `
      ${showChrome ? this.topBar() : (name === 'gym' ? this.gymBar() : '')}
      <main class="${showChrome ? 'with-chrome' : 'bare'}">${body}</main>
      ${showChrome ? this.tabBar() : ''}`;

    Figures.mount(document.getElementById('app'));
    this.afterRender();
  },

  afterRender() {
    const search = document.getElementById('library-search');
    if (search) search.oninput = () => this.renderLibraryResults(search.value);
    const swapSearch = document.getElementById('swap-search');
    if (swapSearch) {
      swapSearch.oninput = () => {
        const results = document.getElementById('swap-results');
        const text = swapSearch.value.trim().toLowerCase();
        if (!text) { results.innerHTML = ''; return; }
        results.innerHTML = DATA.exercises.filter(x => x.name.toLowerCase().includes(text))
          .map(x => `<button class="list-row" data-action="do-swap" data-id="${esc(x.id)}">
            <div class="grow"><strong>${esc(x.name)}</strong></div><span class="accent">→</span></button>`).join('');
      };
    }
  },

  topBar() {
    const titles = { home: 'Home', workout: 'Workout', progress: 'Progress',
                     activity: 'Activity', nutrition: 'Nutrition', profile: 'Profile' };
    let title = titles[this.view.name] || this.view.params.title || '';
    if (!title && this.view.name === 'exercise') title = Store.exerciseName(this.view.params.id);
    if (!title && this.view.name === 'template') {
      const t = Store.template(this.view.params.id);
      title = t ? t.name : '';
    }
    const canBack = this.stack.length > 0;
    return `
      <header class="topbar">
        ${canBack ? '<button class="icon-btn" data-action="back">‹</button>' : '<span class="spacer"></span>'}
        <h1>${esc(title)}</h1>
        ${this.view.name === 'home'
          ? '<button class="icon-btn" data-action="nav" data-screen="profile">☰</button>'
          : '<span class="spacer"></span>'}
      </header>`;
  },

  gymBar() {
    const phase = Gym.state ? Gym.state.phase : null;
    const showPause = phase && phase !== 'overview' && phase !== 'finished';
    return `
      <header class="topbar">
        ${showPause ? '<button class="link" data-action="gym-pause">Pause</button>' : '<span class="spacer"></span>'}
        <h1>${esc(Gym.state ? Gym.state.title : 'Workout')}</h1>
        <span class="spacer"></span>
      </header>`;
  },

  tabBar() {
    const tabs = [['home', 'Home', '⌂'], ['workout', 'Workout', '🏋'], ['progress', 'Progress', '📈'],
                  ['activity', 'Activity', '🚶'], ['nutrition', 'Food', '🍽']];
    const root = this.stack.length ? (this.stack[0].name) : this.view.name;
    return `<nav class="tabbar">${tabs.map(([id, label, icon]) => `
      <button class="tab${root === id ? ' on' : ''}" data-action="tab" data-tab="${id}">
        <span class="tab-icon">${icon}</span><span>${label}</span>
      </button>`).join('')}</nav>`;
  },

  /* ---- modal ---- */

  modal(html) {
    const node = document.createElement('div');
    node.className = 'overlay';
    node.innerHTML = `<div class="sheet"><button class="sheet-close" data-action="close-modal">✕</button>${html}</div>`;
    node.addEventListener('click', event => { if (event.target === node) node.remove(); });
    document.body.appendChild(node);
    this.afterRender();
    return node;
  },

  closeModal() { $$('.overlay').forEach(n => n.remove()); },

  toast(message) {
    const node = document.createElement('div');
    node.className = 'toast';
    node.textContent = message;
    document.body.appendChild(node);
    setTimeout(() => node.remove(), 2600);
  },

  /* ---- live timer refresh without a full re-render ---- */

  /* The on-screen keyboard: get the fixed furniture out of the way, and put
     the field the user tapped where they can actually see it. */
  watchKeyboard() {
    const typable = el => el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) &&
      !/^(checkbox|radio|button|submit|file|range)$/.test(el.type || '');

    document.addEventListener('focusin', event => {
      if (!typable(event.target)) return;
      document.body.classList.add('keyboard-open');
      /* iOS animates the keyboard in; scrolling before it settles lands short. */
      const bring = () => {
        try { event.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        catch (e) { event.target.scrollIntoView(); }
      };
      setTimeout(bring, 120);
      setTimeout(bring, 420);
    });

    document.addEventListener('focusout', () => {
      /* Moving between two fields fires focusout before focusin. */
      setTimeout(() => {
        if (!typable(document.activeElement)) document.body.classList.remove('keyboard-open');
      }, 60);
    });

    const vv = window.visualViewport;
    if (vv) {
      const measure = () => {
        const hidden = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
        document.documentElement.style.setProperty('--kb', Math.round(hidden) + 'px');
        if (hidden < 80) document.body.classList.remove('keyboard-open');
      };
      vv.addEventListener('resize', measure);
      vv.addEventListener('scroll', measure);
    }
  },

  refreshGymTimers() {
    const s = Gym.state;
    if (!s) return;
    const elapsed = document.getElementById('gym-elapsed');
    if (elapsed) elapsed.textContent = '⏱ ' + fmtDuration(Gym.elapsedSeconds());
    const remaining = document.getElementById('gym-remaining');
    if (remaining) remaining.textContent = '⌛ ~' + Math.max(0, Math.round(Gym.remainingSeconds() / 60)) + ' min left';

    const stepTimer = document.getElementById('step-timer');
    if (stepTimer && s.timer) {
      const left = Gym.timerRemaining();
      stepTimer.textContent = fmtDuration(left);
      const stateNode = document.getElementById('step-timer-state');
      if (stateNode) stateNode.textContent = left <= 0 ? 'done' : (Gym.timerPaused() ? 'paused' : 'running');
    }

    if (s.phase === 'resting') {
      const left = Gym.restRemaining();
      const text = document.getElementById('rest-remaining');
      const ring = document.getElementById('rest-ring');
      const state = document.getElementById('rest-state');
      if (text) text.textContent = fmtDuration(left);
      if (ring) {
        const circumference = 2 * Math.PI * 92;
        const fraction = s.restTotal ? 1 - left / s.restTotal : 0;
        ring.setAttribute('stroke-dashoffset', circumference * (1 - fraction));
        if (left <= 0) ring.setAttribute('stroke', ACCENT);
      }
      if (state) state.textContent = Gym.restPausedNow() ? 'paused' : (left <= 0 ? 'go' : 'remaining');
      if (left <= 0 && !s.endOfExercise) {
        const eyebrow = document.querySelector('.center-stack .eyebrow');
        if (eyebrow && !eyebrow.classList.contains('accent')) {
          eyebrow.classList.add('accent');
          eyebrow.classList.remove('muted');
          eyebrow.textContent = 'GO';
          const skip = document.querySelector('[data-action="rest-skip"]');
          if (skip) skip.textContent = 'START SET ' + (s.setIndex + 1);
        }
      }
    }
  },

  refreshPelvic() {
    const t = PelvicTrainer;
    if (!t.state || t.state.done) return;
    const count = document.getElementById('pelvic-count');
    if (!count) return;
    const squeezing = t.state.phase === 'squeeze' && t.state.block !== 'gap';
    count.textContent = Math.ceil(t.remaining());
    const label = document.getElementById('pelvic-label');
    if (label) label.textContent = t.label();
    const sub = document.getElementById('pelvic-sub');
    if (sub) sub.textContent = t.subLabel();
    const eyebrow = document.querySelector('.center-stack .eyebrow');
    if (eyebrow) {
      eyebrow.textContent = t.counter();
      eyebrow.classList.toggle('accent', squeezing);
      eyebrow.classList.toggle('muted', !squeezing);
    }
    const ring = document.getElementById('pelvic-ring');
    if (ring) {
      const circumference = 2 * Math.PI * 92;
      const fraction = squeezing ? t.progress() : 1 - t.progress();
      ring.setAttribute('stroke-dashoffset', circumference * (1 - fraction));
      ring.setAttribute('stroke', squeezing ? ACCENT : ACCENT2);
    }
  },

  /* Set the dials once per set, then leave them alone so taps are not undone. */
  primeSetEntry(force) {
    const s = Gym.state;
    const e = Gym.current();
    if (!e) return;
    const token = e.uid + ':' + s.setIndex;
    if (!force && this.entryFor === token) return;
    this.entryFor = token;
    this.entry = {
      reps: e.prescription.repHigh,
      rir: parseInt(e.prescription.rirTarget, 10) || 2
    };
  },

  /* ---- events ---- */

  onClick(event) {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.getAttribute('data-action');
    const id = target.getAttribute('data-id');
    const value = target.getAttribute('data-value');
    const delta = parseFloat(target.getAttribute('data-delta'));

    switch (action) {
      case 'pin-digit':
        if (this.pinEntry.length < 32) { this.pinEntry += value; haptic(6); this.renderLock(); }
        break;
      case 'pin-back':
        this.pinEntry = this.pinEntry.slice(0, -1);
        this.renderLock();
        break;
      case 'pin-mode':
        this.pinMode = this.pinMode === 'digits' ? 'pass' : 'digits';
        this.pinEntry = '';
        this.renderLock();
        break;
      case 'pin-submit': this.attemptUnlock(); break;
      case 'lock-now':
        if (Vault.isOn) { Vault.lock(); this.showLockScreen(); }
        break;
      case 'lock-setup': this.lockSetupSheet(); break;
      case 'lock-save': this.saveLock(); break;
      case 'lock-off': this.lockOffSheet(); break;
      case 'lock-off-confirm': this.turnLockOff(); break;
      case 'autolock': {
        Vault.setAutoLockMinutes(parseInt(value, 10));
        this.render();
        this.toast('Auto-lock updated');
        break;
      }

      case 'pelvic-start': PelvicTrainer.start(Store.profile.pelvicHold); this.render(); break;
      case 'pelvic-pause': PelvicTrainer.togglePause(); break;
      case 'pelvic-stop':
        this.confirmModal('Stop this session? Nothing is logged unless you finish it.', 'Stop',
                          () => { PelvicTrainer.abandon(); this.render(); }, true);
        break;
      case 'pelvic-rate': PelvicTrainer.rateAndClose(value); this.render(); break;

      case 'tab': this.setTab(target.getAttribute('data-tab')); break;
      case 'back': this.back(); break;
      case 'nav': this.navigate(target.getAttribute('data-screen'), { id, title: target.getAttribute('data-title') }); break;
      case 'close-modal': this.closeModal(); break;
      case 'confirm-yes': {
        const fn = this.pendingConfirm;
        this.pendingConfirm = null;
        this.closeModal();
        if (fn) fn();
        break;
      }
      case 'number-save': {
        const node = document.getElementById('number-input');
        const parsed = parseFloat((node.value || '').replace(',', '.'));
        const fn = this.pendingNumber;
        this.pendingNumber = null;
        this.closeModal();
        if (fn && !isNaN(parsed)) fn(parsed);
        break;
      }
      case 'open-exercise': this.closeModal(); this.navigate('exercise', { id, title: Store.exerciseName(id) }); break;

      /* workout start */
      case 'gym-back':
        Gym.goBack();
        break;

      case 'gym-resume':
        Gym.resumeExercise(parseInt(el.dataset.value, 10));
        break;

      case 'gym-add-back':
        if (!Gym.addBackExercise(el.dataset.value)) this.toast('That exercise could not be added');
        break;

      case 'start-workout': {
        const template = Store.template(id);
        if (!template) break;
        const launch = () => {
          Gym.build(template);
          Gym.startTicking();
          this.stack = [];
          this.view = { name: 'gym', params: {} };
          this.render();
        };
        if (Gym.canResume()) {
          this.confirmModal('You have a session in progress. Start a new one and discard it?',
                            'Discard and start', launch, true);
        } else {
          launch();
        }
        break;
      }
      case 'resume-workout':
        this.stack = [];
        this.view = { name: 'gym', params: {} };
        Gym.startTicking();
        this.render();
        break;

      /* gym mode */
      case 'gym-begin': Gym.begin(); break;
      case 'gym-budget': {
        const template = Store.template(Gym.state.templateID);
        const budget = value === '' ? null : parseInt(value, 10);
        Gym.build(template, { budget });
        this.render();
        break;
      }
      case 'warmup-toggle': Gym.toggleWarmupItem(value); break;
      case 'warmup-detail': {
        const item = Gym.warmupItems().find(i => i.key === value);
        if (!item) break;
        const first = Gym.state.exercises[0];
        const firstKit = first ? kitFor(first.exerciseID) : null;
        const name = item.firstExercise && first
          ? first.displayName + ' — ' + item.name.split('— ')[1] : item.name;
        const where = item.firstExercise && firstKit
          ? (firstKit.machine || firstKit.kit) + ' · ' + firstKit.zone
          : [item.machine || item.kit, item.where].filter(Boolean).join(' · ');
        this.modal(`
          <div class="sheet-body">
            <h2>${esc(name)}</h2>
            ${where ? `<p class="muted small">${esc(where)}</p>` : ''}
            <p>${esc(item.detail)}</p>
            ${item.reps ? `<p class="muted small">${esc(item.reps)}</p>` : ''}
            ${item.seconds ? `<button class="btn ghost" data-action="start-timer" data-value="${item.seconds}"
               data-label="${esc(name)}">Start ${timerLabel(item.seconds)} timer</button>` : ''}
            <button class="btn ghost" data-action="close-modal">Close</button>
          </div>`);
        break;
      }
      case 'warmup-info':
        this.modal(`
          <div class="sheet-body">
            <h2>Why warm up</h2>
            <p>Three parts, in this order: <strong>raise</strong> your temperature so the muscle is
              pliable, <strong>mobilise</strong> the joints you are about to load, then
              <strong>rehearse</strong> the first lift with light weight so the heavy sets are not the
              first time your body sees the movement.</p>
            <p class="muted small">Tap any line for the detail. Tap the time to run a countdown. Skipping it
              now and then is survivable; skipping it always is how shoulders and lower backs get hurt.</p>
            <button class="btn ghost" data-action="close-modal">Close</button>
          </div>`);
        break;
      case 'warmup-done': Gym.finishWarmup(false); break;
      case 'warmup-skip':
        this.confirmModal('Skip the warm-up? Cold muscles are the most common way people hurt themselves in a gym.',
                          'Skip it anyway', () => Gym.finishWarmup(true), true);
        break;
      case 'start-timer':
        this.closeModal();
        Gym.startTimer('step', parseInt(value, 10), target.getAttribute('data-label') || 'Timer');
        break;
      case 'timer-toggle': Gym.toggleTimer(); break;
      case 'timer-stop': Gym.stopTimer(); break;
      case 'wrap-toggle': Gym.toggleWrapItem(value); break;
      case 'massage-pick': Gym.setMassage(value || null, 10); break;
      case 'wrap-done': {
        const on = document.getElementById('wrap-cardio-on');
        if (on && on.checked) {
          const num = id => {
            const node = document.getElementById(id);
            const parsed = parseFloat(((node && node.value) || '').replace(',', '.'));
            return isNaN(parsed) ? null : parsed;
          };
          Gym.state.cardio = {
            modality: document.getElementById('wrap-cardio-type').value,
            minutes: parseInt(document.getElementById('wrap-cardio-minutes').value, 10) || 0,
            distanceKm: num('wrap-cardio-km'), speedKmh: num('wrap-cardio-speed'),
            inclinePercent: num('wrap-cardio-incline'), averageHeartRate: num('wrap-cardio-hr'),
            calories: null
          };
        } else {
          Gym.state.cardio = null;
        }
        Store.save();
        Gym.toSummary();
        break;
      }
      case 'gym-later': Gym.doLater(); break;
      case 'end-early': this.endEarlySheet(); break;
      case 'end-early-reason': this.closeModal(); Gym.endEarly(value); break;
      case 'gym-close': this.setTab('home'); break;
      case 'gym-weight':
        Gym.adjustWeight(delta > 0 ? 1 : -1);
        break;
      case 'gym-weight-type': {
        const e = Gym.current();
        this.numberModal('Weight in kg', 'Use this if the machine you are on has a different stack.',
                         fmtNumber(e.workingWeight), v => Gym.setWeight(v));
        break;
      }
      case 'exercise-info': this.exerciseInfoSheet(); break;
      case 'gym-reset-weight': Gym.resetWeight(); break;
      case 'gym-start-set': Gym.startSet(); break;
      case 'gym-skip-set': Gym.skipSet(); break;
      case 'gym-back-to-exercise': Gym.endRest(); break;
      case 'gym-swap': this.modal(GymScreens.swapSheet()); break;
      case 'do-swap': Gym.substitute(id); this.closeModal(); break;
      case 'gym-pause': this.pauseSheet(); break;
      case 'leave-workout': this.closeModal(); this.setTab('home'); break;
      case 'end-keep': Gym.abandon(true); this.closeModal(); this.setTab('home'); this.toast('Saved what you completed'); break;
      case 'end-discard': Gym.abandon(false); this.closeModal(); this.setTab('home'); break;


      case 'entry-reps': {
        this.entry.reps = Math.max(0, this.entry.reps + delta);
        const node = document.getElementById('entry-reps');
        if (node) node.textContent = this.entry.reps;
        haptic(6);
        break;
      }
      case 'entry-rir': {
        this.entry.rir = parseInt(value, 10);
        $$('.rir-line .choice').forEach(b => b.classList.toggle('on', b.getAttribute('data-value') === value));
        haptic(6);
        break;
      }
      case 'entry-done': {
        if (this.entry.reps <= 0) { this.toast('Set the reps first'); break; }
        this.entryFor = null;
        Gym.completeSet(Gym.current().workingWeight, this.entry.reps, this.entry.rir, '');
        break;
      }

      case 'rest-add': Gym.addRest(15); break;
      case 'rest-toggle': Gym.restPausedNow() ? Gym.resumeRest() : Gym.pauseRest(); break;
      case 'rest-skip': Gym.endRest(); break;

      case 'pick-feeling': {
        this.pendingFeeling = value;
        $$('.feel-row .choice').forEach(b => b.classList.toggle('on', b.getAttribute('data-value') === value));
        const button = document.getElementById('next-exercise');
        if (button) button.disabled = false;
        const hint = document.getElementById('feel-hint');
        if (hint) {
          hint.textContent = value === 'pain'
            ? 'Noted. This movement stops being recommended and you will get an alternative.'
            : GymScreens.rirNote(this.entry.rir);
        }
        haptic(6);
        break;
      }
      case 'complete-exercise': {
        if (!this.pendingFeeling) break;
        Gym.completeExercise(this.pendingFeeling, '');
        this.pendingFeeling = null;
        this.entryFor = null;
        break;
      }

      case 'pick-rating': {
        Gym.state.rating = parseInt(value, 10);
        Store.save();
        $$('#rating-row .choice').forEach(b => b.classList.toggle('on', b.getAttribute('data-value') === value));
        break;
      }
      case 'finish-workout': this.finishWorkout(); break;

      /* home + logging */
      case 'log-weight': this.weightSheet(); break;
      case 'save-weight': {
        const input = document.getElementById('weight-input');
        const weight = parseFloat((input.value || '').replace(',', '.'));
        if (!isNaN(weight)) {
          Store.addMeasurement({ date: new Date().toISOString(), weightKg: weight });
          this.toast('Weight logged');
        }
        this.closeModal();
        this.render();
        break;
      }
      case 'dismiss-question': Store.dismissQuestion(id); this.render(); break;
      case 'bar-sheet': this.barSheet(); break;
      case 'set-bar': Store.applyBarWeight(parseFloat(value)); this.closeModal(); this.render();
        this.toast('Bench history updated'); break;

      case 'water': Store.addWater(parseInt(value, 10)); this.render(); break;
      case 'quick-meal': {
        const food = DATA.foods[parseInt(value, 10)];
        if (food) {
          Store.addMeal({ name: food.name + ' (' + food.portion + ')', proteinG: food.proteinG, calories: food.calories });
          this.toast('Added ' + food.proteinG + ' g protein');
          this.render();
        }
        break;
      }
      case 'quick-idea': {
        const idea = DATA.mealIdeas[parseInt(value, 10)];
        if (idea) {
          Store.addMeal({ name: idea.name, proteinG: idea.proteinG, calories: idea.calories });
          this.render();
        }
        break;
      }
      case 'remove-meal': Store.removeMeal(id); this.render(); break;
      case 'meal-sheet': this.mealSheet(); break;
      case 'save-meal': {
        const name = document.getElementById('meal-name').value.trim();
        const protein = parseFloat(document.getElementById('meal-protein').value) || 0;
        const calories = parseInt(document.getElementById('meal-calories').value, 10);
        if (name) Store.addMeal({ name, proteinG: protein, calories: isNaN(calories) ? null : calories });
        this.closeModal();
        this.render();
        break;
      }

      case 'steps-sheet': this.stepsSheet(); break;
      case 'save-steps': {
        const steps = parseInt(document.getElementById('steps-input').value, 10);
        if (!isNaN(steps)) Store.setSteps(steps);
        this.closeModal();
        this.render();
        break;
      }
      case 'mobility-done': Store.markMobilityDone(id); this.toast('Routine logged'); this.render(); break;

      case 'measure-sheet': this.measurementSheet(); break;
      case 'save-measure': {
        const num = elementID => {
          const raw = (document.getElementById(elementID).value || '').replace(',', '.');
          const value = parseFloat(raw);
          return isNaN(value) ? null : value;
        };
        const measurement = { date: new Date().toISOString(), weightKg: num('m-weight'),
          waistCm: num('m-waist'), chestCm: num('m-chest'), armCm: num('m-arm'),
          thighCm: num('m-thigh'), bodyFatPercent: num('m-fat') };
        if (Object.keys(measurement).some(k => k !== 'date' && measurement[k] !== null)) {
          Store.addMeasurement(measurement);
          this.toast('Measurements saved');
        }
        this.closeModal();
        this.render();
        break;
      }

      case 'recovery-sheet': this.recoverySheet(); break;
      case 'save-recovery': {
        const pick = group => {
          const on = document.querySelector('#' + group + ' .choice.on');
          return on ? parseInt(on.getAttribute('data-value'), 10) : 3;
        };
        Store.addRecovery({ date: new Date().toISOString(),
          sleepHours: parseFloat(document.getElementById('r-sleep').value),
          energy: pick('r-energy'), soreness: pick('r-soreness'), fatigue: pick('r-fatigue'), note: '' });
        this.closeModal();
        this.render();
        this.toast('Recovery logged');
        break;
      }
      case 'pick-scale': {
        const row = target.closest('.choice-row');
        $$('.choice', row).forEach(b => b.classList.toggle('on', b === target));
        this.updateReadinessPreview();
        break;
      }

      case 'cardio-sheet': this.cardioSheet(); break;
      case 'save-cardio': {
        const minutes = parseInt(document.getElementById('c-minutes').value, 10) || 0;
        const num = elementID => {
          const value = parseFloat((document.getElementById(elementID).value || '').replace(',', '.'));
          return isNaN(value) ? null : value;
        };
        Store.addSession({ id: uid(), date: new Date().toISOString(), templateID: null,
          title: 'Cardio', exercises: [], durationMinutes: minutes, historical: false,
          cardio: { modality: document.getElementById('c-type').value, minutes,
                    distanceKm: num('c-km'), speedKmh: num('c-speed'),
                    inclinePercent: num('c-incline'), averageHeartRate: num('c-hr'), calories: null } });
        this.closeModal();
        this.render();
        break;
      }

      case 'delete-session':
        this.confirmModal('Delete this session? This cannot be undone.', 'Delete',
                          () => { Store.deleteSession(id); this.back(); }, true);
        break;

      case 'weekly-target':
        Store.setWeeklyTarget(parseInt(el.dataset.value, 10));
        haptic();
        this.render();
        break;

      case 'rotation-start':
        Store.setNextTemplate(el.dataset.value);
        haptic();
        this.render();
        break;


      case 'export': this.exportBackup(); break;
      case 'copy-backup': {
        const node = document.getElementById('backup-text');
        if (node && navigator.clipboard) {
          navigator.clipboard.writeText(node.value)
            .then(() => this.toast('Backup copied'))
            .catch(() => { node.select(); this.toast('Select all and copy'); });
        } else if (node) { node.select(); }
        break;
      }
      case 'paste-restore': this.pasteRestore(); break;
      case 'do-restore': {
        const node = document.getElementById('restore-text');
        if (node && Store.import(node.value.trim())) {
          this.closeModal();
          this.toast('Backup restored');
          this.setTab('home');
        } else {
          this.toast('That text could not be read');
        }
        break;
      }
      case 'import': document.getElementById('import-file').click(); break;
      case 'reset-all':
        this.confirmModal('Erase every workout, measurement and photo? Your previous gym records will be re-imported.',
                          'Erase everything', () => { Store.reset(); this.setTab('home'); }, true);
        break;
      case 'finish-onboarding': this.finishOnboarding(); break;
      case 'add-photo': document.getElementById('photo-file').click(); break;
      case 'delete-photo': PhotoDB.remove(id).then(() => this.render()); break;
      default: break;
    }
  },

  onInput(event) {
    if (event.target.id === 'r-sleep') {
      const label = document.getElementById('r-sleep-value');
      if (label) label.textContent = parseFloat(event.target.value).toFixed(1) + ' h';
      this.updateReadinessPreview();
    }
    if (event.target.id === 'o-weight') {
      const weight = parseFloat(event.target.value) || 77;
      const protein = document.getElementById('o-protein');
      if (protein) protein.textContent = Math.round(weight * 1.8 / 5) * 5 + ' g protein · ' +
        Math.round(weight * 35 / 100) * 100 + ' ml water';
    }
  },

  onChange(event) {
    /* Profile fields save as you change them. */
    const bind = event.target.getAttribute && event.target.getAttribute('data-bind');
    if (bind) {
      const raw = event.target.value;
      const numeric = ['age', 'heightCm', 'currentWeightKg', 'targetWeightKg',
                       'proteinGoalG', 'waterGoalML', 'stepGoal', 'calorieTarget'];
      if (numeric.includes(bind)) {
        const value = parseFloat((raw || '').replace(',', '.'));
        Store.profile[bind] = isNaN(value) ? (bind === 'targetWeightKg' ? null : Store.profile[bind]) : value;
        if (bind === 'currentWeightKg' && !isNaN(value)) {
          Store.addMeasurement({ date: new Date().toISOString(), weightKg: value });
        }
      } else {
        Store.profile[bind] = raw;
      }
      Store.save();
      return;
    }
    const check = event.target.getAttribute && event.target.getAttribute('data-bind-check');
    if (check) {
      Store.profile[check] = event.target.checked;
      Store.save();
      this.render();
      return;
    }
    if (event.target.id === 'strength-pick') {
      this.view.params.exerciseID = event.target.value;
      this.render();
      return;
    }
    if (event.target.id === 'photo-pose') { this.fillPhotos(); return; }
    if (event.target.id === 'wrap-cardio-on') {
      const fields = document.getElementById('wrap-cardio-fields');
      if (fields) fields.classList.toggle('hidden', !event.target.checked);
    }
    if (event.target.id === 'import-file' && event.target.files[0]) {
      const reader = new FileReader();
      reader.onload = () => {
        if (Store.import(reader.result)) { this.toast('Backup restored'); this.setTab('home'); }
        else this.toast('That file could not be read');
      };
      reader.readAsText(event.target.files[0]);
    }
    if (event.target.id === 'photo-file' && event.target.files[0]) {
      const pose = (document.getElementById('photo-pose') || {}).value || 'Front';
      const reader = new FileReader();
      reader.onload = () => {
        PhotoDB.put({ id: uid(), date: new Date().toISOString(), pose, data: reader.result })
          .then(() => this.render());
      };
      reader.readAsDataURL(event.target.files[0]);
    }
  },

  updateReadinessPreview() {
    const node = document.getElementById('readiness-preview');
    if (!node) return;
    const pick = group => {
      const on = document.querySelector('#' + group + ' .choice.on');
      return on ? parseInt(on.getAttribute('data-value'), 10) : 3;
    };
    const score = readiness({ sleepHours: parseFloat(document.getElementById('r-sleep').value),
      energy: pick('r-energy'), soreness: pick('r-soreness'), fatigue: pick('r-fatigue') });
    node.textContent = score + '/100';
  },

  finishWorkout() {
    const s = Gym.state;
    const note = document.getElementById('session-note');
    s.note = note ? note.value.trim() : '';
    Store.save();
    Gym.finish();
    this.setTab('home');
    this.toast('Workout saved');
  },

  exportBackup() {
    const text = Store.export();
    try {
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'zeegym-backup-' + dayKey(new Date()) + '.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) { /* some browsers block downloads; the copy below still works */ }

    this.modal(`
      <div class="sheet-body">
        <h2>Backup</h2>
        <p class="muted small">If a file did not download, copy this text and keep it somewhere safe.
          Paste it back with “Restore from a backup”.</p>
        <textarea id="backup-text" rows="6" readonly>${esc(text)}</textarea>
        <button class="btn primary" data-action="copy-backup">Copy to clipboard</button>
        <button class="btn ghost" data-action="paste-restore">Paste a backup instead</button>
      </div>`);
  },

  pasteRestore() {
    this.closeModal();
    this.modal(`
      <div class="sheet-body">
        <h2>Restore from text</h2>
        <p class="muted small">Paste a backup you copied earlier.</p>
        <textarea id="restore-text" rows="6" placeholder="Paste here"></textarea>
        <button class="btn primary" data-action="do-restore">Restore</button>
      </div>`);
  },

  finishOnboarding() {
    const value = (elementID, fallback) => {
      const node = document.getElementById(elementID);
      if (!node) return fallback;
      const parsed = parseFloat((node.value || '').replace(',', '.'));
      return isNaN(parsed) ? fallback : parsed;
    };
    const profile = Store.profile;
    profile.name = (document.getElementById('o-name').value || 'Zaheer').trim();
    profile.age = value('o-age', 25);
    profile.heightCm = value('o-height', 180);
    profile.currentWeightKg = value('o-weight', 77);
    profile.startWeightKg = profile.currentWeightKg;
    const target = document.getElementById('o-target').value.trim();
    profile.targetWeightKg = target ? parseFloat(target.replace(',', '.')) : null;
    profile.experience = document.getElementById('o-experience').value;
    profile.injuries = document.getElementById('o-injuries').value.trim();
    profile.medicalNotes = document.getElementById('o-medical').value.trim();
    profile.gymName = document.getElementById('o-gym').value.trim() || 'Basic-Fit';
    profile.dailyActivityNote = document.getElementById('o-activity').value;
    profile.dislikedExercises = document.getElementById('o-disliked').value
      .split(',').map(s => s.trim()).filter(Boolean);
    profile.preferredCardio = $$('#o-cardio input:checked').map(i => i.value);
    profile.proteinGoalG = Math.round(profile.currentWeightKg * 1.8 / 5) * 5;
    profile.waterGoalML = Math.round(profile.currentWeightKg * 35 / 100) * 100;
    profile.onboardingComplete = true;
    Store.addMeasurement({ date: new Date().toISOString(), weightKg: profile.currentWeightKg });
    Store.save();
    this.setTab('home');
  },

  /* ---- sheets ---- */

  confirmModal(message, label, onYes, danger) {
    this.pendingConfirm = onYes;
    this.modal(`
      <div class="sheet-body">
        <h2>${esc(message)}</h2>
        <button class="btn ${danger ? 'danger-btn' : 'primary'}" data-action="confirm-yes">${esc(label)}</button>
        <button class="btn ghost" data-action="close-modal">Cancel</button>
      </div>`);
  },

  numberModal(title, hint, value, onSave) {
    this.pendingNumber = onSave;
    this.modal(`
      <div class="sheet-body">
        <h2>${esc(title)}</h2>
        ${hint ? `<p class="muted small">${esc(hint)}</p>` : ''}
        <input type="number" inputmode="decimal" id="number-input" value="${esc(value)}">
        <button class="btn primary" data-action="number-save">Save</button>
      </div>`);
    setTimeout(() => { const node = document.getElementById('number-input'); if (node) node.select(); }, 60);
  },

  pauseSheet() {
    this.modal(`
      <div class="sheet-body">
        <h2>Pause or end this workout?</h2>
        <p class="muted">Leaving saves your progress — you can pick up exactly where you stopped.
          Ending now keeps the sets you have already completed.</p>
        <button class="btn ghost" data-action="leave-workout">Leave and resume later</button>
        <button class="btn ghost" data-action="end-early">Finish early — go to cooldown</button>
        ${Gym.completedSets() > 0 ? '<button class="btn warn-btn" data-action="end-keep">End now and keep what I did</button>' : ''}
        <button class="btn danger-btn" data-action="end-discard">Discard this workout</button>
        <button class="btn ghost" data-action="close-modal">Carry on</button>
      </div>`);
  },

  lockSetupSheet() {
    const changing = Vault.isOn;
    this.modal(`
      <div class="sheet-body">
        <h2>${changing ? 'Change your PIN' : 'Turn on the app lock'}</h2>
        <p class="muted small">Everything ZeeGym stores — training history, weight, measurements, notes and
          progress photos — gets encrypted with a key made from your PIN. Without the PIN it is unreadable,
          even through Safari's developer tools.</p>
        <label>New PIN (6 digits or more, or a passphrase)
          <input type="password" inputmode="numeric" id="lock-pin1" autocomplete="new-password"></label>
        <label>Type it again
          <input type="password" inputmode="numeric" id="lock-pin2" autocomplete="new-password"></label>
        <div class="card warn-card">
          <p class="small"><strong>There is no recovery.</strong> Forget it and the data is gone — I cannot
            reset it and neither can anyone else. Export a backup first if you have months of history.</p>
        </div>
        <p class="muted tiny">A six-digit PIN stops someone who picks up your phone. It will not stop someone
          who copies the encrypted data off the phone and attacks it at leisure — for that, use a passphrase
          of a few words.</p>
        <button class="btn primary" data-action="lock-save">${changing ? 'Change PIN' : 'Turn on the lock'}</button>
      </div>`);
  },

  async saveLock() {
    const first = (document.getElementById('lock-pin1') || {}).value || '';
    const second = (document.getElementById('lock-pin2') || {}).value || '';
    if (first.length < 6) { this.toast('Use at least 6 characters'); return; }
    if (first !== second) { this.toast('The two entries do not match'); return; }
    if (!Vault.available()) { this.toast('This browser cannot encrypt data'); return; }
    try {
      if (Vault.isOn && Vault.isUnlocked) {
        await Vault.changeSecret(first, Store.state);
      } else {
        await Vault.enable(first, Store.state, 5);
      }
      this.closeModal();
      this.render();
      this.toast('App lock is on');
    } catch (e) {
      this.toast('Could not turn the lock on');
    }
  },

  lockOffSheet() {
    this.modal(`
      <div class="sheet-body">
        <h2>Turn the lock off?</h2>
        <p class="muted small">Your data goes back to being stored unencrypted on this phone. Anyone who
          picks up the unlocked phone can open the app and read it.</p>
        <button class="btn danger-btn" data-action="lock-off-confirm">Turn it off</button>
        <button class="btn ghost" data-action="close-modal">Keep it on</button>
      </div>`);
  },

  async turnLockOff() {
    try {
      await Vault.disable(Store.state);
      this.closeModal();
      this.render();
      this.toast('App lock is off');
    } catch (e) {
      this.toast('Could not turn the lock off');
    }
  },

  /* Everything that used to crowd the lifting screen. */
  exerciseInfoSheet() {
    const e = Gym.current();
    if (!e) return;
    const def = Store.exercise(e.exerciseID);
    const tech = Store.technique(e.exerciseID);
    const kit = kitFor(e.exerciseID);
    const last = Store.lastPerformance(e.exerciseID, Gym.state.sessionID);

    this.modal(`
      <div class="sheet-body">
        <h2>${esc(def.name)}</h2>

        ${kit ? `<p class="muted small">${esc(kit.machine || 'No machine — ' + kit.kit)} · ${esc(kit.zone)}
          ${kit.varies ? '<br><span class="warn">' + esc(kit.varies) + '</span>' : ''}</p>` : ''}

        ${tech ? `<div class="card accent-card"><p><strong>${esc(tech.keyCue)}</strong></p></div>` : ''}

        <div class="card">${muscleMapHTML(def)}</div>

        <div class="card">
          <h3>Today</h3>
          <p>${e.prescription.sets} × ${repRange(e.prescription)} reps · ${e.prescription.restSeconds}s rest ·
            leave ${esc(e.prescription.rirTarget)} in reserve</p>
          <p class="muted small">${esc(e.recommendationReason)}</p>
          ${last ? `<p class="muted small">Last time: ${esc(Store.summaryLine(last.log))}</p>` : ''}
        </div>

        ${tech ? `<div class="card">
          <h3>Grip</h3><p>${esc(tech.grip)}</p>
          <h3>Angles</h3><ul class="bullets">${tech.angles.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
          ${tech.footPosition ? `<h3>Feet</h3><p>${esc(tech.footPosition)}</p>` : ''}
          ${tech.machineSetup ? `<h3>Set-up</h3><p>${esc(tech.machineSetup)}</p>` : ''}
        </div>` : ''}

        <div class="card">
          <h3>Avoid</h3>
          <ul class="bullets danger-bullets">${def.mistakes.map(m => `<li>${esc(m)}</li>`).join('')}</ul>
          <h3>Breathing</h3><p>${esc(def.breathing)}</p>
        </div>

        <div class="card">
          <h3>If it is busy or too hard</h3>
          <ul class="bullets">${def.alternatives.concat(def.easier).map(a => `<li>${esc(a)}</li>`).join('')}</ul>
        </div>

        ${kit && kit.load === 'stack'
          ? `<p class="muted tiny">Weights step through the stack in your club — 15 lb plates, 4.5 kg to 134 kg.
             If this machine has a different stack, tap the weight and type the number.</p>` : ''}

        <button class="btn ghost" data-action="close-modal">Close</button>
      </div>`);
  },

  endEarlySheet() {
    this.closeModal();
    const left = Gym.remainingExerciseIDs();
    const reasons = [
      ['gymClosing', 'The gym is closing'],
      ['outOfTime', 'I have run out of time'],
      ['tired', 'I am too tired today'],
      ['injury', 'Something hurts'],
      ['other', 'Another reason']
    ];
    this.modal(`
      <div class="sheet-body">
        <h2>Finish early</h2>
        <p class="muted small">${left.length
          ? 'You still have ' + left.length + ' exercise' + (left.length === 1 ? '' : 's') +
            ' untouched: ' + esc(left.map(id => Store.exerciseName(id)).join(', ')) +
            '. They will be first in the queue next time.'
          : 'Everything has at least one set logged.'}</p>
        <p class="muted small">Why are you stopping? It changes what I suggest next session.</p>
        ${reasons.map(([id, label]) =>
          `<button class="btn ghost" data-action="end-early-reason" data-value="${id}">${label}</button>`).join('')}
        <button class="btn ghost" data-action="close-modal">Cancel</button>
      </div>`);
  },

  weightSheet() {
    this.modal(`
      <div class="sheet-body">
        <h2>Log today's weight</h2>
        <p class="muted small">Weigh yourself in the morning, after the toilet and before eating.</p>
        <input type="number" inputmode="decimal" id="weight-input" value="${fmtNumber(Store.profile.currentWeightKg)}">
        <button class="btn primary" data-action="save-weight">Save</button>
      </div>`);
    setTimeout(() => { const node = document.getElementById('weight-input'); if (node) node.select(); }, 60);
  },

  barSheet() {
    const option = (weight, title, detail) => `
      <button class="list-row" data-action="set-bar" data-value="${weight}">
        <div class="grow"><strong>${fmtWeight(weight)} — ${esc(title)}</strong>
          <span class="muted tiny">${esc(detail)}</span></div><span class="accent">›</span>
      </button>`;
    this.modal(`
      <div class="sheet-body">
        <h2>Bar weight</h2>
        <p class="muted">Your bench history says 7.5 kg per side. The total depends entirely on the bar,
          and Basic-Fit stocks more than one kind. Check the bar, then pick it here.</p>
        ${option(20, 'Standard Olympic bar', '2.2 m, thick sleeves — total 35 kg')}
        ${option(15, "Women's Olympic bar", '2.0 m, thinner grip — total 30 kg')}
        ${option(10, 'Short / studio bar', '1.2–1.5 m — total 25 kg')}
        ${option(7, 'Fixed or EZ bar', 'Curved or short straight — total 22 kg')}
        <p class="muted tiny">Most bars have the weight stamped on the end. If not, ask at the desk — do not
          guess, because a 10 kg error changes every future recommendation.</p>
      </div>`);
  },

  mealSheet() {
    this.modal(`
      <div class="sheet-body">
        <h2>Add meal</h2>
        <label>What did you eat?<input type="text" id="meal-name" placeholder="e.g. chicken and rice"></label>
        <div class="field-row">
          <label>Protein (g)<input type="number" inputmode="decimal" id="meal-protein" value="30"></label>
          <label>Calories<input type="number" inputmode="numeric" id="meal-calories" placeholder="optional"></label>
        </div>
        <button class="btn primary" data-action="save-meal">Add</button>
      </div>`);
  },

  stepsSheet() {
    this.modal(`
      <div class="sheet-body">
        <h2>Steps today</h2>
        <p class="muted small">Copy the number from the Health app on your phone.</p>
        <input type="number" inputmode="numeric" id="steps-input" value="${Store.activityDay().steps}">
        <button class="btn primary" data-action="save-steps">Save</button>
      </div>`);
  },

  measurementSheet() {
    const field = (elementID, label, unit, hint) => `
      <label>${label} <span class="muted tiny">${unit}</span>
        <input type="number" inputmode="decimal" id="${elementID}" placeholder="—">
        ${hint ? `<span class="muted tiny">${esc(hint)}</span>` : ''}</label>`;
    this.modal(`
      <div class="sheet-body">
        <h2>Add measurements</h2>
        ${field('m-weight', 'Weight', 'kg')}
        ${field('m-waist', 'Waist', 'cm', 'At the navel, relaxed, after breathing out normally')}
        ${field('m-chest', 'Chest', 'cm', 'Across the nipple line, arms relaxed')}
        ${field('m-arm', 'Arm', 'cm', 'Mid-bicep — just be consistent')}
        ${field('m-thigh', 'Thigh', 'cm', 'Mid-thigh, standing relaxed')}
        ${field('m-fat', 'Body fat', '%', 'Optional, and scales are rough at best')}
        <button class="btn primary" data-action="save-measure">Save</button>
      </div>`);
  },

  recoverySheet() {
    const scale = (group, label, low, high, preset) => `
      <div class="card">
        <strong>${label}</strong>
        <div class="choice-row" id="${group}">
          ${[1, 2, 3, 4, 5].map(v => `<button class="choice${v === preset ? ' on' : ''}" data-action="pick-scale" data-value="${v}">${v}</button>`).join('')}
        </div>
        <div class="row space muted tiny"><span>${low}</span><span>${high}</span></div>
      </div>`;
    this.modal(`
      <div class="sheet-body">
        <h2>Recovery</h2>
        <div class="card">
          <div class="row space"><strong>Sleep</strong><span class="accent" id="r-sleep-value">7.0 h</span></div>
          <input type="range" id="r-sleep" min="3" max="11" step="0.5" value="7">
        </div>
        ${scale('r-energy', 'Energy', 'Flat', 'Great', 3)}
        ${scale('r-soreness', 'Muscle soreness', 'None', 'Very sore', 2)}
        ${scale('r-fatigue', 'General fatigue', 'Fresh', 'Wiped out', 2)}
        <div class="card row space"><strong>Readiness</strong><span class="accent strong" id="readiness-preview">—</span></div>
        <button class="btn primary" data-action="save-recovery">Save</button>
      </div>`);
    this.updateReadinessPreview();
  },

  cardioSheet() {
    this.modal(`
      <div class="sheet-body">
        <h2>Log cardio</h2>
        <label>Type<select id="c-type">
          ${['Incline treadmill walk', 'Treadmill run', 'Cycling', 'Elliptical', 'Walking outside', 'Other']
            .map(m => `<option>${m}</option>`).join('')}
        </select></label>
        <div class="field-row">
          <label>Minutes<input type="number" inputmode="numeric" id="c-minutes" value="15"></label>
          <label>km<input type="number" inputmode="decimal" id="c-km" placeholder="—"></label>
        </div>
        <div class="field-row">
          <label>km/h<input type="number" inputmode="decimal" id="c-speed" placeholder="—"></label>
          <label>Incline %<input type="number" inputmode="decimal" id="c-incline" placeholder="—"></label>
          <label>Avg HR<input type="number" inputmode="numeric" id="c-hr" placeholder="—"></label>
        </div>
        <button class="btn primary" data-action="save-cardio">Save</button>
      </div>`);
  },

  renderLibraryResults(text) {
    const node = document.getElementById('library-results');
    if (!node) return;
    const needle = (text || '').trim().toLowerCase();
    const list = needle ? DATA.exercises.filter(e => e.name.toLowerCase().includes(needle)) : DATA.exercises;
    node.innerHTML = list.map(e => `
      <button class="list-row" data-action="open-exercise" data-id="${esc(e.id)}">
        <div class="grow"><strong>${esc(e.name)}</strong>
          <span class="muted tiny">${e.primary.map(m => MUSCLE_LABEL[m]).join(', ')} · ${e.equipment.map(q => EQUIPMENT_LABEL[q]).join(', ')}</span>
        </div><span class="muted">›</span></button>`).join('');
  },

  screens: {}
};
